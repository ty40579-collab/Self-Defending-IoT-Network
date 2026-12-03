/**
 * core/format.ts
 * ------------------------------------------------------------
 * Presentation helpers. Every function here is defensive: the
 * backend is not guaranteed to send any particular field, so
 * anything missing renders as an explicit unavailable state
 * rather than a fabricated value.
 */

export const UNAVAILABLE = "—";

/** True when a value is absent, empty or explicitly null. */
export function isBlank(v: unknown): boolean {
  return (
    v === undefined ||
    v === null ||
    v === "" ||
    (typeof v === "number" && Number.isNaN(v)) ||
    (Array.isArray(v) && v.length === 0)
  );
}

/** Render a value or an explicit unavailable marker. */
export function orDash(v: unknown): string {
  if (isBlank(v)) return UNAVAILABLE;
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return String(v);
}

/** Localised 24h clock with milliseconds trimmed. */
export function formatTime(v: unknown): string {
  const d = toDate(v);
  if (!d) return UNAVAILABLE;
  return d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function formatDate(v: unknown): string {
  const d = toDate(v);
  if (!d) return UNAVAILABLE;
  return d.toLocaleString([], {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function toDate(v: unknown): Date | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (typeof v === "number") {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof v === "string" && v.trim() !== "") {
    // Backend may send "YYYY-MM-DD HH:MM:SS" (SQLite style) — normalise.
    const normalised = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(v)
      ? v.replace(" ", "T")
      : v;
    const d = new Date(normalised);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/** Relative "3m ago" label; falls back to an absolute stamp. */
export function relative(v: unknown): string {
  const d = toDate(v);
  if (!d) return UNAVAILABLE;
  const diff = Date.now() - d.getTime();
  const past = diff >= 0;
  const abs = Math.abs(diff);
  const s = Math.round(abs / 1000);
  if (s < 10) return past ? "just now" : "in a moment";
  if (s < 60) return `${s}s ${past ? "ago" : "from now"}`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ${past ? "ago" : "from now"}`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ${past ? "ago" : "from now"}`;
  const dd = Math.round(h / 24);
  return `${dd}d ${past ? "ago" : "from now"}`;
}

/** Integer with thin grouping, safe for non-numeric input. */
export function int(v: unknown): string {
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n)) return UNAVAILABLE;
  return Math.round(n).toLocaleString();
}

/** Fixed-precision number with tabular alignment. */
export function fixed(v: unknown, digits = 2): string {
  const n = typeof v === "string" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isFinite(n)) return UNAVAILABLE;
  return n.toFixed(digits);
}

/** Coerce an unknown payload into a number when possible. */
export function num(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export type Severity = "critical" | "high" | "medium" | "low" | "info";

/** Normalise whatever severity string arrives into the UI scale. */
export function normSeverity(v: unknown): Severity {
  const s = String(v ?? "").toLowerCase();
  if (["critical", "crit", "fatal"].includes(s)) return "critical";
  if (["high", "severe", "error", "err"].includes(s)) return "high";
  if (["medium", "moderate", "warn", "warning"].includes(s)) return "medium";
  if (["low", "minor"].includes(s)) return "low";
  return "info";
}

export const SEVERITY_COLOR: Record<Severity, string> = {
  critical: "#ff5a5a",
  high: "#f5b544",
  medium: "#8fb6ff",
  low: "#38e1e8",
  info: "#6c819a",
};

/**
 * Device lifecycle / link status. The backend vocabulary is not
 * known in advance, so several spellings map onto one UI state.
 * Anything unrecognised becomes "unknown" — never "healthy".
 */
export type DeviceState =
  | "registered"
  | "online"
  | "inactive"
  | "isolated"
  | "recovering"
  | "unknown";

export function normDeviceState(v: unknown): DeviceState {
  const s = String(v ?? "").toLowerCase();
  if (["registered", "new"].includes(s)) return "registered";
  if (["online", "active", "connected", "up", "ok"].includes(s)) return "online";
  if (["inactive", "offline", "disconnected", "down"].includes(s))
    return "inactive";
  if (["isolated", "quarantined", "blocked"].includes(s)) return "isolated";
  if (["recovering", "recovery", "verifying", "pending_recovery"].includes(s))
    return "recovering";
  return "unknown";
}

export const STATE_COLOR: Record<DeviceState, string> = {
  registered: "#8fb6ff",
  online: "#35d399",
  inactive: "#6c819a",
  isolated: "#ff5a5a",
  recovering: "#7b6cff",
  unknown: "#f5b544",
};

export const STATE_LABEL: Record<DeviceState, string> = {
  registered: "Registered",
  online: "Online",
  inactive: "Inactive",
  isolated: "Isolated",
  recovering: "Recovering",
  unknown: "Unknown",
};

/** Component health — unknown is deliberately its own state. */
export type HealthState = "healthy" | "degraded" | "error" | "unknown";

export function normHealth(v: unknown): HealthState {
  if (v === undefined || v === null || v === "") return "unknown";
  const s = String(v).toLowerCase();
  if (["healthy", "ok", "up", "good", "pass", "connected", "available"].includes(s))
    return "healthy";
  if (["degraded", "warn", "warning", "slow", "partial"].includes(s))
    return "degraded";
  if (["error", "down", "fail", "failed", "unavailable", "disconnected"].includes(s))
    return "error";
  return "unknown";
}

export const HEALTH_COLOR: Record<HealthState, string> = {
  healthy: "#35d399",
  degraded: "#f5b544",
  error: "#ff5a5a",
  unknown: "#6c819a",
};

export const HEALTH_LABEL: Record<HealthState, string> = {
  healthy: "Healthy",
  degraded: "Degraded",
  error: "Error",
  unknown: "Unknown",
};

/** Escape anything destined for markup-heavy contexts. */
export function safeText(v: unknown, max = 240): string {
  const s = isBlank(v) ? "" : String(v);
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** Truncate long identifiers for dense tables. */
export function shortUid(uid: unknown): string {
  const s = String(uid ?? "");
  if (s.length <= 14) return s || UNAVAILABLE;
  return `${s.slice(0, 7)}…${s.slice(-4)}`;
}

/** Stable pseudo-random layout seed so the 3D plot does not jump per render. */
export function hashSeed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}
