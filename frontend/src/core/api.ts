/**
 * core/api.ts
 * ------------------------------------------------------------
 * The single boundary between this frontend and the Flask backend.
 *
 * ASSUMPTIONS — these MUST be verified against the real backend
 * during integration (see INTEGRATION.md at the project root):
 *
 *  1. All routes listed in config.ts/ROUTES are correct and are
 *     served with JSON bodies (the route inventory is known, the
 *     response schemas are not).
 *  2. Collection-shaped payloads may arrive either as a bare JSON
 *     array or wrapped under one of the common keys handled by
 *     `asArray` / `asObject`. If the backend uses another wrapper,
 *     change ONLY the key lists below — no UI component touches raw
 *     payloads.
 *  3. Timestamps may be ISO 8601 or SQLite "YYYY-MM-DD HH:MM:SS";
 *     both are parsed in format.ts.
 *  4. Field names in the `pick` calls are best guesses derived from
 *     the project description (device_uid, severity, status …).
 *     Where a field is absent the normaliser leaves it undefined and
 *     the UI renders an explicit "Not reported" state — it never
 *     substitutes a value.
 *  5. Protection endpoints (isolate / release / recover / baseline)
 *     are treated as confirmed ONLY when the HTTP response is ok
 *     AND the body does not explicitly report failure.
 *
 * No credentials, tokens or database access live here.
 */

import { API_BASE, REQUEST_TIMEOUT_MS, ROUTES } from "./config";
import type { DeviceState, HealthState, Severity } from "./format";
import { normDeviceState, normHealth, normSeverity } from "./format";

/* ------------------------------------------------------------------ */
/* Transport                                                            */
/* ------------------------------------------------------------------ */

export type ApiErrorKind =
  | "network"
  | "timeout"
  | "http"
  | "parse"
  | "aborted"
  | "unsupported";

export interface ApiError {
  kind: ApiErrorKind;
  message: string;
  route: string;
  status?: number;
}

export type ApiResult<T> =
  | { ok: true; data: T; status: number; route: string }
  | { ok: false; error: ApiError };

let operatorToken = "";

/** Set only in memory for this browser tab; never persisted or bundled. */
export function setOperatorToken(token: string) {
  operatorToken = token.trim();
}

export function hasOperatorToken() {
  return operatorToken.length > 0;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  timeoutMs?: number;
  signal?: AbortSignal;
  requiresOperator?: boolean;
}

/** Low-level fetch with timeout + JSON handling. Never throws. */
export async function request<T = unknown>(
  route: string,
  opts: RequestOptions = {},
): Promise<ApiResult<T>> {
  const url = `${API_BASE}${route}`;
  const controller = new AbortController();
  const timeout = window.setTimeout(
    () => controller.abort(),
    opts.timeoutMs ?? REQUEST_TIMEOUT_MS,
  );
  if (opts.signal) {
    if (opts.signal.aborted) controller.abort();
    else
      opts.signal.addEventListener("abort", () => controller.abort(), {
        once: true,
      });
  }

  try {
    const res = await fetch(url, {
      method: opts.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(opts.body !== undefined
          ? { "Content-Type": "application/json" }
          : {}),
        ...(opts.requiresOperator && operatorToken
          ? { Authorization: `Bearer ${operatorToken}` }
          : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
      credentials: "same-origin",
      cache: "no-store",
    });

    const text = await res.text();
    if (!res.ok) {
      let detail = "";
      try {
        const payload = JSON.parse(text);
        if (isRecord(payload)) {
          detail = String(payload.error ?? payload.message ?? "");
          const recovery = isRecord(payload.recovery) ? payload.recovery : null;
          if (recovery && Array.isArray(recovery.reasons) && recovery.reasons.length) {
            detail = recovery.reasons.map(String).join("; ");
          }
        }
      } catch { /* keep the HTTP status when the body is not JSON */ }
      return {
        ok: false,
        error: {
          kind: "http",
          status: res.status,
          route,
          message: detail || `HTTP ${res.status} ${res.statusText || ""}`.trim(),
        },
      };
    }


    if (text.trim() === "") return { ok: true, data: {} as T, status: res.status, route };

    try {
      return { ok: true, data: JSON.parse(text) as T, status: res.status, route };
    } catch {
      return {
        ok: false,
        error: {
          kind: "parse",
          route,
          status: res.status,
          message: "Response was not valid JSON",
        },
      };
    }
  } catch (err) {
    const aborted =
      (err as Error)?.name === "AbortError" || (err as Error)?.name === "TimeoutError";
    const callerAborted = opts.signal?.aborted === true;
    return {
      ok: false,
      error: {
        kind: callerAborted && !aborted ? "aborted" : aborted ? "timeout" : "network",
        route,
        message: callerAborted
          ? "Request cancelled"
          : aborted
            ? `Timed out after ${opts.timeoutMs ?? REQUEST_TIMEOUT_MS} ms`
            : (err as Error)?.message || "Service unreachable",
      },
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

/* ------------------------------------------------------------------ */
/* Tolerant payload helpers (assumption #2)                             */
/* ------------------------------------------------------------------ */

const WRAP_KEYS = [
  "data",
  "items",
  "results",
  "rows",
  "records",
  "devices",
  "events",
  "entries",
  "list",
  "threats",
  "history",
];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Accept a bare array or a wrapped collection. */
export function asArray(payload: unknown, keys: string[] = WRAP_KEYS): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (isRecord(payload)) {
    for (const k of keys) {
      if (Array.isArray(payload[k])) return payload[k] as unknown[];
    }
    for (const v of Object.values(payload)) {
      if (Array.isArray(v)) return v;
      if (isRecord(v)) {
        const inner = asArray(v, keys);
        if (inner.length) return inner;
      }
    }
  }
  return [];
}

/** Accept a bare object or the first plausible nested object. */
export function asObject(
  payload: unknown,
  keys: string[] = ["data", "summary", "result", "payload"],
): Record<string, unknown> {
  if (isRecord(payload)) {
    for (const k of keys) {
      if (isRecord(payload[k])) return payload[k] as Record<string, unknown>;
    }
    return payload;
  }
  return {};
}

/** First defined value among candidate keys. */
export function pick<T = unknown>(
  src: Record<string, unknown> | undefined | null,
  keys: string[],
): T | undefined {
  if (!src) return undefined;
  for (const k of keys) {
    const v = src[k];
    if (v !== undefined && v !== null && v !== "") return v as T;
  }
  return undefined;
}

/* ------------------------------------------------------------------ */
/* Domain models consumed by the UI                                    */
/* ------------------------------------------------------------------ */

export interface DeviceRec {
  uid: string;
  name?: string;
  type?: string;
  statusRaw?: string;
  state: DeviceState;
  lastSeen?: unknown;
  ip?: string;
  trusted?: boolean;
  /** Fields the backend sent that the UI does not model explicitly. */
  extra: Array<{ key: string; value: string }>;
  raw: Record<string, unknown>;
}

export interface EventRec {
  id: string;
  ts?: unknown;
  type?: string;
  severity: Severity;
  deviceUid?: string;
  message?: string;
  raw: Record<string, unknown>;
}

export interface ThreatRec {
  id: string;
  ts?: unknown;
  deviceUid?: string;
  severity: Severity;
  method?: string;
  score?: number | null;
  deviation?: number | null;
  description?: string;
  raw: Record<string, unknown>;
}

export interface ProtectionRec {
  id: string;
  ts?: unknown;
  deviceUid?: string;
  action: string;
  result?: string;
  reason?: string;
  source?: string;
  raw: Record<string, unknown>;
}

export interface HealthComponent {
  key: string;
  label: string;
  status: HealthState;
  reported: boolean;
  detail?: string;
  latencyMs?: number | null;
  lastCheck?: unknown;
}

export interface BaselineRec {
  uid: string;
  status?: string;
  samples?: number | null;
  updatedAt?: unknown;
  raw: Record<string, unknown>;
}

/* ------------------------------------------------------------------ */
/* Normalisers — the ONLY place raw fields become UI models             */
/* ------------------------------------------------------------------ */

const MODELED_DEVICE_KEYS = [
  "device_uid",
  "uid",
  "id",
  "name",
  "device_name",
  "type",
  "device_type",
  "status",
  "state",
  "last_seen",
  "lastSeen",
  "ip",
  "ip_address",
];

/** ASSUMPTION: device identity lives under device_uid | uid | id. */
export function normalizeDevice(raw: unknown): DeviceRec | null {
  if (!isRecord(raw)) return null;
  const uid = pick<string>(raw, ["device_uid", "uid", "id"]);
  if (!uid) return null;
  const statusRaw = pick<string>(raw, ["status", "state", "lifecycle_status"]);
  const extra = Object.entries(raw)
    .filter(([k]) => !MODELED_DEVICE_KEYS.includes(k))
    .slice(0, 24)
    .map(([key, value]) => ({
      key,
      value:
        typeof value === "object" && value !== null
          ? JSON.stringify(value)
          : String(value),
    }));
  return {
    uid: String(uid),
    name: pick<string>(raw, ["name", "device_name", "label"]),
    type: pick<string>(raw, ["type", "device_type", "kind", "category"]),
    statusRaw,
    state: normDeviceState(statusRaw),
    lastSeen: pick(raw, ["last_seen_at", "last_seen", "lastSeen", "seen_at", "updated_at"]),
    ip: pick<string>(raw, ["ip", "ip_address", "address"]),
    trusted: raw.trusted === true || raw.trusted === 1,
    extra,
    raw,
  };
}

/** ASSUMPTION: event identity/timestamp under id|event_id and ts|timestamp|created_at. */
export function normalizeEvent(raw: unknown): EventRec | null {
  if (!isRecord(raw)) return null;
  const id =
    pick<string>(raw, ["id", "event_id", "_id"]) ??
    `${pick<string>(raw, ["type", "event_type"]) ?? "evt"}-${JSON.stringify(raw).length}`;
  return {
    id: String(id),
    ts: pick(raw, ["ts", "timestamp", "created_at", "time", "occurred_at"]),
    type: pick<string>(raw, ["type", "event_type", "category", "kind"]),
    severity: normSeverity(pick(raw, ["severity", "level", "priority"])),
    deviceUid: pick<string>(raw, ["device_uid", "device_id", "uid"]),
    message: pick<string>(raw, ["message", "description", "detail", "msg"]),
    raw,
  };
}

/** ASSUMPTION: detection method reported as method|detector|model (isolation_forest / mad). */
export function normalizeThreat(raw: unknown): ThreatRec | null {
  if (!isRecord(raw)) return null;
  const id = pick<string>(raw, ["id", "threat_id", "event_id"]) ?? `thr-${JSON.stringify(raw).length}`;
  const scoreRaw = pick(raw, ["score", "anomaly_score", "if_score", "isolation_score"]);
  const devRaw = pick(raw, ["deviation", "mad_deviation", "zscore", "z_score", "mad_score"]);
  const asNum = (v: unknown): number | null => {
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)))
      return Number(v);
    return null;
  };
  return {
    id: String(id),
    ts: pick(raw, ["ts", "timestamp", "created_at", "detected_at", "assessed_at"]),
    deviceUid: pick<string>(raw, ["device_uid", "device_id", "uid"]),
    severity: normSeverity(pick(raw, ["severity", "level", "threat_level"])),
    method: pick<string>(raw, ["method", "detector", "model", "technique", "model_version"]),
    score: asNum(scoreRaw),
    deviation: asNum(devRaw),
    description: Array.isArray(raw.reasons)
      ? raw.reasons.map(String).join("; ")
      : pick<string>(raw, ["description", "message", "reason", "detail", "model_version"]),
    raw,
  };
}

/** ASSUMPTION: protection entries carry action isolate|release and a result/status. */
export function normalizeProtection(raw: unknown): ProtectionRec | null {
  if (!isRecord(raw)) return null;
  const id = pick<string>(raw, ["id", "event_id", "action_id"]) ?? `pr-${JSON.stringify(raw).length}`;
  return {
    id: String(id),
    ts: pick(raw, ["ts", "timestamp", "created_at", "acted_at"]),
    deviceUid: pick<string>(raw, ["device_uid", "device_id", "uid"]),
    action: String(
      pick<string>(raw, ["action", "operation", "event_type"]) ?? "unknown",
    ).toLowerCase(),
    result: pick<string>(raw, ["result", "status", "outcome"]),
    reason: pick<string>(raw, ["reason", "message", "detail"]),
    source: pick<string>(raw, ["source", "actor", "trigger", "backend"]),
    raw,
  };
}

/**
 * ASSUMPTION: /api/health returns components either as an object keyed
 * by component name, or as an array of {name,status,...}. Anything the
 * backend does not mention is reported as `reported:false / unknown`
 * so an unknown component can never be displayed as healthy.
 */
const COMPONENT_ALIASES: Array<{ key: string; label: string; keys: string[] }> = [
  { key: "flask", label: "Flask backend", keys: ["flask", "backend", "app", "web"] },
  { key: "database", label: "SQLite database", keys: ["database", "db", "sqlite"] },
  { key: "registry", label: "Device registry", keys: ["registry", "devices"] },
  { key: "event_log", label: "Audit event log", keys: ["event_log", "events", "audit"] },
  { key: "alerts", label: "Alert store", keys: ["alerts", "alert"] },
  { key: "mqtt", label: "MQTT collector", keys: ["mqtt", "collector", "paho", "mqtt_collector"] },
  { key: "intelligence", label: "Intelligence subsystem", keys: ["intelligence", "anomaly", "ml", "isolation_forest"] },
  { key: "protection", label: "Protection subsystem", keys: ["protection", "defence", "defense", "isolation"] },
  { key: "firewall", label: "nftables firewall", keys: ["firewall", "nftables", "nft"] },
];

export function normalizeHealth(payload: unknown): {
  components: HealthComponent[];
  overall?: HealthState;
  checkedAt?: unknown;
} {
  const envelope = asObject(payload);
  const root = isRecord(envelope.checks) ? envelope.checks : envelope;
  const listRaw = asArray(root, ["components", "services", "items"]);
  const components: HealthComponent[] = [];
  const consumed = new Set<string>();

  const push = (
    key: string,
    label: string,
    value: unknown,
    reported: boolean,
    extra?: Record<string, unknown>,
  ) => {
    components.push({
      key,
      label,
      status: reported ? normHealth(value) : "unknown",
      reported,
      detail:
        typeof value === "string"
          ? value
          : pick<string>(extra ?? {}, ["message", "detail", "info"]),
      latencyMs:
        typeof value === "object" && value !== null
          ? (pick<number>(value as Record<string, unknown>, [
              "latency_ms",
              "latency",
              "response_ms",
              "ms",
            ]) ?? null)
          : null,
      lastCheck: pick(extra ?? {}, ["last_check", "checked_at", "updated_at"]),
    });
  };

  if (listRaw.length) {
    for (const item of listRaw) {
      if (!isRecord(item)) continue;
      const name = String(pick<string>(item, ["name", "key", "component", "id"]) ?? "");
      const alias = COMPONENT_ALIASES.find((a) =>
        a.keys.some((k) => name.toLowerCase().includes(k)),
      );
      const key = alias?.key ?? name;
      if (!key || consumed.has(key)) continue;
      consumed.add(key);
      push(
        key,
        alias?.label ?? name,
        pick(item, ["status", "state", "health"]),
        true,
        item,
      );
    }
  }

  for (const alias of COMPONENT_ALIASES) {
    if (consumed.has(alias.key)) continue;
    const foundKey = alias.keys.find((k) => k in root);
    if (foundKey) {
      const v = root[foundKey];
      if (isRecord(v)) {
        push(alias.key, alias.label, pick(v, ["status", "state", "health"]), true, v);
      } else {
        push(alias.key, alias.label, v, true, root);
      }
      consumed.add(alias.key);
    } else {
      push(alias.key, alias.label, undefined, false);
    }
  }

  const overallRaw = pick(envelope, ["status", "overall", "health", "state"]);
  const overall = overallRaw ? normHealth(overallRaw) : undefined;
  return {
    components,
    overall,
    checkedAt: pick(envelope, ["checked_at", "timestamp", "ts", "last_check"]),
  };
}

/* ------------------------------------------------------------------ */
/* Endpoint adapters — one function per known backend route             */
/* ------------------------------------------------------------------ */

export async function fetchDashboard(signal?: AbortSignal) {
  const r = await request<unknown>(ROUTES.dashboard, { signal });
  if (!r.ok) return r;
  return { ...r, data: asObject(r.data) };
}

export async function fetchHealth(signal?: AbortSignal) {
  const r = await request<unknown>(ROUTES.health, { signal });
  if (!r.ok) return r;
  return { ...r, data: normalizeHealth(r.data) };
}

export async function fetchDevices(signal?: AbortSignal) {
  const r = await request<unknown>(ROUTES.devices, { signal });
  if (!r.ok) return r;
  return { ...r, data: asArray(r.data, ["devices", "items", "data"]).map(normalizeDevice).filter((d): d is DeviceRec => !!d) };
}

export async function fetchDevice(uid: string, signal?: AbortSignal) {
  const r = await request<unknown>(ROUTES.device(uid), { signal });
  if (!r.ok) return r;
  return { ...r, data: normalizeDevice(asObject(r.data, ["device", "data", "result"])) };
}

/** Maps the UI type field onto the backend device_type contract. */
export async function createDevice(payload: Record<string, unknown>) {
  const body = { ...payload };
  if (body.type !== undefined && body.device_type === undefined) {
    body.device_type = body.type;
    delete body.type;
  }
  const r = await request<unknown>(ROUTES.devices, { method: "POST", body });
  if (!r.ok) return r;
  return { ...r, data: normalizeDevice(asObject(r.data, ["device", "data", "result"])) };
}

/** Backend lifecycle updates use exactly { status: "..." }. */
export async function patchDeviceStatus(uid: string, status: string) {
  return request<unknown>(ROUTES.deviceStatus(uid), {
    method: "PATCH",
    body: { status },
  });
}

export async function markDeviceSeen(uid: string) {
  return request<unknown>(ROUTES.deviceSeen(uid), { method: "POST", body: {} });
}

export async function fetchProtectionStatus(signal?: AbortSignal) {
  const r = await request<unknown>(ROUTES.protectionStatus, { signal, requiresOperator: true });
  if (!r.ok) return r;
  const root = asObject(r.data);
  return {
    ...r,
    data: {
      status: root.enabled === true ? "enabled" : root.enabled === false ? "disabled" : "unknown",
      firewall: pick<string>(root, ["firewall", "nftables", "firewall_status"]),
      ruleCount: pick<number>(root, ["rules", "rule_count", "active_rules"]),
      totalActions: pick<number>(root, ["total_actions"]),
      isolatedCount: pick<number>(root, ["active_isolations", "isolated", "isolated_count", "count"]),
      checkedAt: pick(root, ["checked_at", "timestamp", "ts"]),
      raw: root,
    },
  };
}

export async function fetchProtectionHistory(uid: string, signal?: AbortSignal) {
  const r = await request<unknown>(ROUTES.protectionHistory(uid), { signal, requiresOperator: true });
  if (!r.ok) return r;
  return { ...r, data: asArray(r.data, ["history", "items", "events"]).map(normalizeProtection).filter((x): x is ProtectionRec => !!x) };
}

/**
 * ISOLATION — confirmed only when HTTP is ok and the body does not
 * explicitly say otherwise. Never called automatically by the UI.
 */
export async function isolateDevice(uid: string, reason?: string) {
  const r = await request<unknown>(ROUTES.isolate(uid), {
    method: "POST",
    requiresOperator: true,
    body: reason ? { reason } : {},
  });
  if (!r.ok) return r;
  const root = asObject(r.data);
  const explicitFail = ["error", "failed", "failure", "denied"].includes(
    String(pick(root, ["result", "status", "success"]) ?? "").toLowerCase(),
  );
  if (explicitFail) {
    return {
      ok: false as const,
      error: {
        kind: "http" as ApiErrorKind,
        route: ROUTES.isolate(uid),
        message: String(pick(root, ["message", "detail", "error"]) ?? "Backend reported failure"),
      },
    };
  }
  return { ...r, data: root };
}

export async function releaseDevice(uid: string, reason?: string) {
  const r = await request<unknown>(ROUTES.release(uid), {
    method: "POST",
    requiresOperator: true,
    body: reason ? { reason } : {},
  });
  if (!r.ok) return r;
  return { ...r, data: asObject(r.data) };
}

export async function fetchRecovery(uid: string, signal?: AbortSignal) {
  const r = await request<unknown>(ROUTES.recovery(uid), { signal, requiresOperator: true });
  if (!r.ok) return r;
  const root = asObject(r.data);
  return {
    ...r,
    data: {
      status: root.eligible === true ? "eligible" : root.eligible === false ? "not eligible" : pick<string>(root, ["status", "state", "phase"]),
      verified: pick<boolean>(root, ["verified", "recovered", "success"]),
      eligible: pick<boolean>(root, ["eligible"]),
      reason: Array.isArray(root.reasons) ? root.reasons.join("; ") : pick<string>(root, ["reason", "message", "detail"]),
      steps: isRecord(root.checks) ? Object.entries(root.checks).map(([label, value]) => ({ label: label.replaceAll("_", " "), status: value === true ? "done" : "failed" })) : asArray(root, ["steps", "checks", "progress"]).map((s) =>
        isRecord(s)
          ? {
              label: String(pick<string>(s, ["label", "name", "step"]) ?? "step"),
              status: String(pick<string>(s, ["status", "state"]) ?? "unknown"),
            }
          : { label: String(s), status: "unknown" },
      ),
      updatedAt: pick(root, ["updated_at", "timestamp", "ts"]),
      raw: root,
    },
  };
}

/** RECOVERY — confirmation semantics identical to isolateDevice. */
export async function recoverDevice(uid: string) {
  const r = await request<unknown>(ROUTES.recover(uid), { method: "POST", body: {}, requiresOperator: true });
  if (!r.ok) return r;
  const root = asObject(r.data);
  return { ...r, data: root };
}

export async function fetchEvents(
  params: { deviceUid?: string; severity?: string; q?: string; limit?: number } = {},
  signal?: AbortSignal,
) {
  const qs = new URLSearchParams();
  if (params.deviceUid) qs.set("device_uid", params.deviceUid);
  if (params.severity) qs.set("severity", params.severity);
  if (params.q) qs.set("q", params.q);
  if (params.limit) qs.set("limit", String(params.limit));
  const route = qs.toString() ? `${ROUTES.events}?${qs}` : ROUTES.events;
  const r = await request<unknown>(route, { signal });
  if (!r.ok) return r;
  return { ...r, data: asArray(r.data, ["events", "items", "data"]).map(normalizeEvent).filter((e): e is EventRec => !!e) };
}

export async function fetchMonitoringSummary(signal?: AbortSignal) {
  const r = await request<unknown>(ROUTES.monitoringSummary, { signal });
  if (!r.ok) return r;
  const root = asObject(r.data);
  return { ...r, data: { ...root, raw: root } };
}

export async function fetchMonitoringDevice(uid: string, signal?: AbortSignal) {
  const r = await request<unknown>(ROUTES.monitoringDevice(uid), { signal });
  if (!r.ok) return r;
  const root = asObject(r.data);
  const device = asObject(root.device);
  const statistics = asObject(root.statistics);
  const messages = asArray(root, ["messages", "telemetry", "items"]);
  return {
    ...r,
    data: {
      ...device,
      ...statistics,
      sample_count: statistics.message_count,
      connection: device.status,
      telemetry: messages
        .map((entry) => isRecord(entry) ? Number(entry.payload_bytes) : NaN)
        .filter((value) => Number.isFinite(value)),
      raw: root,
    },
  };
}

export async function fetchIntelligenceSummary(signal?: AbortSignal) {
  const r = await request<unknown>(ROUTES.intelligenceSummary, { signal });
  if (!r.ok) return r;
  const root = asObject(r.data);
  return { ...r, data: { ...root, raw: root } };
}

/** BASELINE — creates or refreshes a device baseline. Never auto-fired. */
export async function createBaseline(uid: string) {
  const r = await request<unknown>(ROUTES.baseline(uid), { method: "POST", body: {} });
  if (!r.ok) return r;
  return { ...r, data: asObject(r.data) };
}

export interface DeviceThreatDetails {
  device: Record<string, unknown>;
  baseline: {
    sampleCount: number | null;
    modelVersion?: string;
    trainedAt?: unknown;
  } | null;
  assessments: ThreatRec[];
}

export async function fetchDeviceThreatDetails(uid: string, signal?: AbortSignal) {
  const r = await request<unknown>(ROUTES.threats(uid), { signal });
  if (!r.ok) return r;
  const root = asObject(r.data);
  const baselineRaw = isRecord(root.baseline) ? root.baseline : null;
  return {
    ...r,
    data: {
      device: asObject(root.device),
      baseline: baselineRaw ? {
        sampleCount: pick<number>(baselineRaw, ["sample_count", "samples"] ) ?? null,
        modelVersion: pick<string>(baselineRaw, ["model_version", "method"]),
        trainedAt: pick(baselineRaw, ["trained_at", "updated_at"]),
      } : null,
      assessments: asArray(root, ["assessments", "threats", "items", "data"])
        .filter((entry) => isRecord(entry) && entry.anomaly === true)
        .map(normalizeThreat)
        .filter((t): t is ThreatRec => !!t),
    } as DeviceThreatDetails,
  };
}

export async function fetchDeviceThreats(uid: string, signal?: AbortSignal) {
  const r = await fetchDeviceThreatDetails(uid, signal);
  if (!r.ok) return r;
  return { ...r, data: r.data.assessments };
}

/** Health probe used by the shell to decide live vs. disconnected. */
export async function probe(signal?: AbortSignal) {
  const r = await request<unknown>(ROUTES.health, {
    signal,
    timeoutMs: 4000,
  });
  return r.ok;
}
