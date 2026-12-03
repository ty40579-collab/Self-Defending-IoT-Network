/**
 * core/config.ts
 * ------------------------------------------------------------
 * Central application configuration. Nothing secret belongs here:
 * this file is shipped to the browser, so it must never hold
 * API tokens, database credentials or private keys.
 *
 * To point the frontend at the Flask backend, set VITE_API_BASE
 * at build time, e.g.
 *     VITE_API_BASE=http://127.0.0.1:5000 npm run dev
 * or leave it empty to call the same origin that served the page
 * (correct when Flask serves the built frontend itself).
 */

export const APP = {
  name: "Self-Defending IoT Network",
  shortName: "SDN-IOT",
  version: "1.1.0",
  subsystem: "Monitoring · Intelligence · Protection · Recovery",
} as const;

/** Base URL for every backend request (no trailing slash). */
export const API_BASE: string = (import.meta.env?.VITE_API_BASE ?? "").replace(
  /\/+$/,
  "",
);

/** Per-request timeout in milliseconds before the UI reports a timeout. */
export const REQUEST_TIMEOUT_MS = 8000;

/** How often the shell re-checks backend reachability, ms. */
export const HEALTH_POLL_MS = 30000;

/** Route table — see api.ts for the adapter bound to each route. */
export const ROUTES = {
  dashboard: "/api/dashboard",
  health: "/api/health",
  devices: "/api/devices",
  device: (uid: string) => `/api/devices/${encodeURIComponent(uid)}`,
  deviceStatus: (uid: string) => `/api/devices/${encodeURIComponent(uid)}/status`,
  deviceSeen: (uid: string) => `/api/devices/${encodeURIComponent(uid)}/seen`,
  protectionStatus: "/api/protection/status",
  protectionHistory: (uid: string) =>
    `/api/protection/devices/${encodeURIComponent(uid)}/history`,
  isolate: (uid: string) =>
    `/api/protection/devices/${encodeURIComponent(uid)}/isolate`,
  release: (uid: string) =>
    `/api/protection/devices/${encodeURIComponent(uid)}/release`,
  recovery: (uid: string) =>
    `/api/protection/devices/${encodeURIComponent(uid)}/recovery`,
  recover: (uid: string) =>
    `/api/protection/devices/${encodeURIComponent(uid)}/recover`,
  events: "/api/system/events",
  monitoringSummary: "/api/monitoring/summary",
  monitoringDevice: (uid: string) =>
    `/api/monitoring/devices/${encodeURIComponent(uid)}`,
  intelligenceSummary: "/api/intelligence/summary",
  baseline: (uid: string) =>
    `/api/intelligence/devices/${encodeURIComponent(uid)}/baseline`,
  threats: (uid: string) =>
    `/api/intelligence/devices/${encodeURIComponent(uid)}/threats`,
} as const;

/** UI-only routing (hash based, so the build works from any path). */
export const PAGES = [
  { id: "command", idx: "01", label: "Command Centre", path: "#/" },
  { id: "monitoring", idx: "02", label: "Live Monitoring", path: "#/monitoring" },
  { id: "threats", idx: "03", label: "Threat Intelligence", path: "#/threats" },
  { id: "devices", idx: "04", label: "Device Management", path: "#/devices" },
  { id: "defence", idx: "05", label: "Network Defence", path: "#/defence" },
  { id: "recovery", idx: "06", label: "Device Recovery", path: "#/recovery" },
  { id: "events", idx: "07", label: "Event Console", path: "#/events" },
  { id: "health", idx: "08", label: "System Health", path: "#/health" },
  { id: "intelligence", idx: "09", label: "Intelligence", path: "#/intelligence" },
  { id: "dataset", idx: "10", label: "Traffic Dataset", path: "#/dataset" },
] as const;

export type PageId = (typeof PAGES)[number]["id"];
