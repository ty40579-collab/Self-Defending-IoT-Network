/**
 * data/sample.ts
 * ------------------------------------------------------------
 * DEMONSTRATION DATASET.
 *
 * This is NOT backend data. It exists so the interface can be
 * evaluated when the Flask service is not running, and it is
 * labelled as demo everywhere it is rendered (see `isDemo`
 * badges). Nothing here should ever be mistaken for a live
 * measurement: counts are derived from the device list below,
 * telemetry series are illustrative placeholders, and threat
 * records are examples of the shape Isolation Forest / MAD
 * output is expected to take.
 *
 * When the backend is reachable these objects are ignored
 * completely — every page prefers the API response.
 */

import type { DeviceRec, EventRec, ProtectionRec, ThreatRec } from "@/core/api";
import { normalizeDevice, normalizeEvent, normalizeProtection, normalizeThreat } from "@/core/api";

const now = Date.now();
const min = (m: number) => new Date(now - m * 60_000).toISOString();
const hrs = (h: number) => new Date(now - h * 3_600_000).toISOString();

function dev(
  device_uid: string,
  name: string,
  type: string,
  status: string,
  last_seen_min: number,
  ip: string,
  location: string,
  firmware: string,
): DeviceRec {
  return normalizeDevice({
    device_uid,
    name,
    type,
    status,
    last_seen: min(last_seen_min),
    ip,
    location,
    firmware,
    protocol: "mqtt",
    qos: 1,
  })!;
}

export const DEMO_DEVICES: DeviceRec[] = [
  dev("gw-core-001", "Edge Coordinator", "gateway", "online", 0, "10.20.0.2", "Comms room", "2.4.1"),
  dev("cam-north-01", "North Perimeter Camera", "camera", "online", 1, "10.20.0.11", "North gate", "1.9.7"),
  dev("cam-bay-02", "Loading Bay Camera", "camera", "online", 2, "10.20.0.12", "Loading bay", "1.9.7"),
  dev("env-lab-03", "Laboratory Environment Sensor", "sensor", "online", 3, "10.20.0.21", "Lab 3", "0.8.2"),
  dev("light-corridor-a", "Corridor Lighting Cluster", "actuator", "online", 4, "10.20.0.31", "Corridor A", "3.1.0"),
  dev("lock-main-01", "Main Entry Smart Lock", "access", "online", 2, "10.20.0.41", "Main entry", "4.0.3"),
  dev("hvac-02", "HVAC Thermostat", "climate", "online", 6, "10.20.0.52", "Plant room", "2.2.9"),
  dev("air-node-07", "Air Quality Node", "sensor", "inactive", 62, "10.20.0.27", "Workshop", "0.8.2"),
  dev("router-edge-02", "Edge Router", "network", "online", 1, "10.20.0.1", "Comms room", "7.5.4"),
  dev("meter-sub-04", "Substation Power Meter", "meter", "isolated", 34, "10.20.0.64", "Substation", "1.4.2"),
  dev("pump-line-02", "Line 2 Coolant Pump", "actuator", "recovering", 12, "10.20.0.72", "Line 2", "5.0.1"),
  dev("badge-reader-1", "Reception Badge Reader", "access", "online", 5, "10.20.0.43", "Reception", "4.0.3"),
];

export const DEMO_EVENTS: EventRec[] = [
  normalizeEvent({ id: 1041, ts: min(2), type: "TELEMETRY_RECEIVED", severity: "info", device_uid: "cam-north-01", message: "Telemetry batch accepted by collector" }),
  normalizeEvent({ id: 1040, ts: min(6), type: "ANOMALY_DETECTED", severity: "high", device_uid: "meter-sub-04", message: "Isolation Forest flagged deviation from learned traffic profile" }),
  normalizeEvent({ id: 1039, ts: min(7), type: "THREAT_ASSESSED", severity: "high", device_uid: "meter-sub-04", message: "Threat assessment raised to high; operator confirmation required before isolation" }),
  normalizeEvent({ id: 1038, ts: min(9), type: "DEVICE_ISOLATED", severity: "critical", device_uid: "meter-sub-04", message: "nftables rule applied — device isolated from the network" }),
  normalizeEvent({ id: 1037, ts: min(12), type: "RECOVERY_STARTED", severity: "info", device_uid: "pump-line-02", message: "Recovery sequence started after isolation release" }),
  normalizeEvent({ id: 1036, ts: min(18), type: "MAD_DEVIATION", severity: "medium", device_uid: "env-lab-03", message: "Median Absolute Deviation exceeded configured threshold" }),
  normalizeEvent({ id: 1035, ts: min(24), type: "BASELINE_UPDATED", severity: "info", device_uid: "light-corridor-a", message: "Baseline rebuilt from 500 recent samples" }),
  normalizeEvent({ id: 1034, ts: min(31), type: "DEVICE_SEEN", severity: "info", device_uid: "badge-reader-1", message: "Device marked seen by coordinator" }),
  normalizeEvent({ id: 1033, ts: min(44), type: "ANOMALY_DETECTED", severity: "medium", device_uid: "pump-line-02", message: "Repeated irregular publish interval observed" }),
  normalizeEvent({ id: 1032, ts: min(58), type: "FIREWALL_RULE_APPLIED", severity: "high", device_uid: "meter-sub-04", message: "Isolation rule inserted into nftables ruleset" }),
  normalizeEvent({ id: 1031, ts: min(76), type: "DEVICE_REGISTERED", severity: "info", device_uid: "air-node-07", message: "Device registered with the coordinator" }),
  normalizeEvent({ id: 1030, ts: min(95), type: "MQTT_DISCONNECT", severity: "medium", device_uid: "air-node-07", message: "Subscriber connection dropped; no telemetry since" }),
  normalizeEvent({ id: 1029, ts: min(120), type: "HEALTH_CHECK", severity: "info", device_uid: "", message: "Scheduled subsystem health check completed" }),
  normalizeEvent({ id: 1028, ts: min(160), type: "THREAT_CLEARED", severity: "low", device_uid: "cam-bay-02", message: "Device returned to expected behaviour profile" }),
  normalizeEvent({ id: 1027, ts: min(210), type: "ISOLATION_RELEASED", severity: "medium", device_uid: "pump-line-02", message: "Isolation released by operator; recovery verification pending" }),
  normalizeEvent({ id: 1026, ts: hrs(6), type: "SESSION_START", severity: "info", device_uid: "", message: "Coordinator process started" }),
].filter((e): e is EventRec => !!e);

export const DEMO_THREATS: ThreatRec[] = [
  normalizeThreat({ id: "thr-51", ts: min(7), device_uid: "meter-sub-04", severity: "high", method: "isolation_forest", score: 0.681, description: "Publish-rate and payload-size distribution diverged from learned baseline" }),
  normalizeThreat({ id: "thr-50", ts: min(18), device_uid: "env-lab-03", severity: "medium", method: "mad", deviation: 4.7, description: "Sample median absolute deviation exceeded threshold" }),
  normalizeThreat({ id: "thr-49", ts: min(44), device_uid: "pump-line-02", severity: "medium", method: "isolation_forest", score: 0.542, description: "Irregular inter-message interval cluster isolated by the estimator" }),
  normalizeThreat({ id: "thr-48", ts: min(150), device_uid: "cam-bay-02", severity: "low", method: "mad", deviation: 3.1, description: "Single-sample deviation, resolved on the next window" }),
  normalizeThreat({ id: "thr-47", ts: hrs(5), device_uid: "air-node-07", severity: "medium", method: "mad", deviation: 5.4, description: "Silence window produced an out-of-range gap statistic" }),
  normalizeThreat({ id: "thr-46", ts: hrs(9), device_uid: "light-corridor-a", severity: "low", method: "isolation_forest", score: 0.417, description: "Short-lived burst inside tolerance after baseline refresh" }),
].filter((t): t is ThreatRec => !!t && typeof (t as ThreatRec).method === "string");

export const DEMO_PROTECTION: ProtectionRec[] = [
  normalizeProtection({ id: 88, ts: min(9), device_uid: "meter-sub-04", action: "isolate", result: "applied", reason: "High-severity anomaly confirmed by operator", source: "operator" }),
  normalizeProtection({ id: 87, ts: min(58), device_uid: "meter-sub-04", action: "isolate", result: "applied", reason: "Manual isolation from defence console", source: "operator" }),
  normalizeProtection({ id: 86, ts: min(210), device_uid: "pump-line-02", action: "release", result: "applied", reason: "Behaviour returned within threshold", source: "operator" }),
  normalizeProtection({ id: 85, ts: min(230), device_uid: "pump-line-02", action: "isolate", result: "applied", reason: "Repeated irregular publish interval", source: "operator" }),
  normalizeProtection({ id: 84, ts: hrs(7), device_uid: "cam-bay-02", action: "release", result: "applied", reason: "Verification passed", source: "operator" }),
].filter((p): p is ProtectionRec => !!p);

/** Illustrative telemetry series — NOT a measurement. Demo only. */
export const DEMO_ACTIVITY: number[] = [
  42, 47, 45, 51, 63, 58, 55, 61, 74, 69, 66, 72, 81, 77, 71, 68, 74, 88, 92, 85,
  79, 73, 70, 76,
];

export const DEMO_HEALTH = {
  components: [
    { key: "flask", label: "Flask backend", status: "healthy" as const, reported: true, detail: "Responding to /api/health", latencyMs: 14 },
    { key: "database", label: "SQLite database", status: "healthy" as const, reported: true, detail: "Read/write checks passed", latencyMs: 3 },
    { key: "mqtt", label: "MQTT collector", status: "degraded" as const, reported: true, detail: "1 subscriber reconnect in the last hour", latencyMs: 118 },
    { key: "intelligence", label: "Intelligence subsystem", status: "healthy" as const, reported: true, detail: "Isolation Forest + MAD pipeline ready" },
    { key: "protection", label: "Protection subsystem", status: "healthy" as const, reported: true, detail: "Isolation / release handlers armed (manual trigger only)" },
    { key: "firewall", label: "nftables firewall", status: "unknown" as const, reported: false, detail: "No firewall status field in this payload" },
  ],
  overall: "degraded" as const,
  checkedAt: min(1),
};

export const DEMO_MONITORING = {
  summary: {
    raw: {} as Record<string, unknown>,
    active: DEMO_DEVICES.filter((d) => d.state === "online").length,
    inactive: DEMO_DEVICES.filter((d) => d.state === "inactive").length,
    isolated: DEMO_DEVICES.filter((d) => d.state === "isolated").length,
    recovering: DEMO_DEVICES.filter((d) => d.state === "recovering").length,
    unknown: DEMO_DEVICES.filter((d) => d.state === "unknown").length,
    window_minutes: 60,
    message_count: null as number | null, // never invented — "Not measured"
  },
  devices: Object.fromEntries(
    DEMO_DEVICES.map((d) => [
      d.uid,
      {
        connection: d.statusRaw,
        last_seen: d.lastSeen,
        publish_interval_s: null as number | null,
        sample_count: null as number | null,
        telemetry: [] as Array<{ ts: string; value: number }>,
        note: "Per-device telemetry requires /api/monitoring/devices/<uid>",
      },
    ]),
  ),
};

export const DEMO_INTELLIGENCE = {
  raw: {} as Record<string, unknown>,
  summary: {
    baselined: DEMO_DEVICES.filter((d) => d.uid !== "air-node-07" && d.uid !== "meter-sub-04").length,
    total_devices: DEMO_DEVICES.length,
    window_samples: 500,
    if_contamination: 0.08,
    mad_threshold: 3.5,
    open_threats: DEMO_THREATS.length,
    last_fit: min(40),
  },
  baselines: DEMO_DEVICES.map((d) => ({
    uid: d.uid,
    status: d.uid === "air-node-07" ? "missing" : "ready",
    samples: d.uid === "air-node-07" ? 0 : 500,
    updatedAt: d.uid === "air-node-07" ? null : min(40),
    method: "isolation_forest + mad",
  })),
};

export const DEMO_RECOVERY: Record<
  string,
  { status: string; verified: boolean | null; reason?: string; steps: Array<{ label: string; status: string }> }
> = {
  "pump-line-02": {
    status: "verifying",
    verified: null,
    reason: "Awaiting a clean telemetry window before the device is re-admitted",
    steps: [
      { label: "Isolation released", status: "done" },
      { label: "Telemetry window collected", status: "running" },
      { label: "Behaviour within baseline", status: "pending" },
      { label: "Re-admitted to network", status: "pending" },
    ],
  },
};

export const DEMO_DASHBOARD = {
  counts: {
    registered: DEMO_DEVICES.length,
    active: DEMO_DEVICES.filter((d) => d.state === "online").length,
    inactive: DEMO_DEVICES.filter((d) => d.state === "inactive").length,
    isolated: DEMO_DEVICES.filter((d) => d.state === "isolated").length,
    recovering: DEMO_DEVICES.filter((d) => d.state === "recovering").length,
  },
  activity: DEMO_ACTIVITY,
  activity_label: "telemetry messages / minute (illustrative)",
  recent_events: DEMO_EVENTS.slice(0, 8),
  threat_summary: {
    total: DEMO_THREATS.length,
    by_severity: {
      critical: DEMO_THREATS.filter((t) => t.severity === "critical").length,
      high: DEMO_THREATS.filter((t) => t.severity === "high").length,
      medium: DEMO_THREATS.filter((t) => t.severity === "medium").length,
      low: DEMO_THREATS.filter((t) => t.severity === "low").length,
      info: DEMO_THREATS.filter((t) => t.severity === "info").length,
    },
    open: DEMO_THREATS.filter((t) => t.severity === "high" || t.severity === "critical")
      .length,
    methods: ["isolation_forest", "mad"],
  },
  protection: {
    status: "ready",
    firewall: undefined as string | undefined,
    ruleCount: undefined as number | undefined,
    isolatedCount: DEMO_DEVICES.filter((d) => d.state === "isolated").length,
    checkedAt: min(1),
    raw: { status: "ready", isolated_count: 1 } as Record<string, unknown>,
  },
};
