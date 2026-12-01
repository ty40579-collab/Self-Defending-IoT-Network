(() => {
"use strict";
const $ = (id) => document.getElementById(id);
const set = (id, value) => { const el = $(id); if (el) el.textContent = value ?? "—"; };
const fmt = (value) => Number.isFinite(Number(value)) ? Number(value).toLocaleString() : "—";
const date = (value) => {
  if (!value) return "Never";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "Unknown" : d.toLocaleString();
};
const bytes = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1073741824) return `${(n / 1048576).toFixed(2)} MB`;
  return `${(n / 1073741824).toFixed(2)} GB`;
};
async function get(url) {
  try {
    const r = await fetch(url, {method:"GET", headers:{Accept:"application/json"}, cache:"no-store"});
    if (!r.ok) throw new Error(`${r.status}`);
    return await r.json();
  } catch (e) {
    console.warn("Operations data unavailable:", url, e);
    return null;
  }
}
function table(id, records, empty, columns) {
  const body = $(id);
  if (!body) return;
  body.replaceChildren();
  if (!records || !records.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = columns;
    td.textContent = empty;
    tr.append(td);
    body.append(tr);
    return;
  }
  records.forEach((record) => {
    const tr = document.createElement("tr");
    record.forEach((value) => {
      const td = document.createElement("td");
      td.textContent = value == null || value === "" ? "—" : String(value);
      tr.append(td);
    });
    body.append(tr);
  });
}
async function start() {
  const root = document.querySelector("[data-ops-page]");
  if (!root) return;
  const page = root.dataset.opsPage;
  const [dashboard, deviceData, monitoring, intelligence] = await Promise.all([
    get("/api/dashboard"), get("/api/devices"),
    get("/api/monitoring/summary"), get("/api/intelligence/summary")
  ]);
  const devices = Array.isArray(deviceData?.devices) ? deviceData.devices : [];
  const monitored = Array.isArray(monitoring?.devices) ? monitoring.devices : [];
  const intel = intelligence || {};
  const iso = dashboard?.automatic_isolation_enabled ? "Enabled" : "Disabled";
  if (page === "monitoring") {
    set("opMonMessages", fmt(monitoring?.total_messages));
    set("opMonDevices", fmt(monitoring?.monitored_devices));
    set("opMonLast", date(monitoring?.last_received_at));
    table("opMonitoringRows", monitored.map(d => [
      d.name || d.device_uid, d.status, fmt(d.message_count),
      bytes(d.total_bytes), date(d.last_seen_at)
    ]), "No telemetry records are available.", 5);
  }
  if (page === "traffic") {
    const totalBytes = monitored.reduce((sum,d) => sum + (Number(d.total_bytes) || 0), 0);
    set("opTrafficMessages", fmt(monitoring?.total_messages));
    set("opTrafficBytes", bytes(totalBytes));
    set("opTrafficDevices", fmt(monitoring?.monitored_devices));
    set("opTrafficLast", monitoring ? `Last telemetry: ${date(monitoring.last_received_at)}` : "Monitoring API unavailable.");
  }
  if (page === "devices") {
    set("opDeviceCount", deviceData ? fmt(devices.length) : "Unavailable");
    table("opDeviceRows", devices.map(d => [
      d.name || d.device_uid, d.device_uid, d.ip_address,
      d.device_type, d.status, d.trusted ? "Trusted" : "Untrusted",
      d.communication_type
    ]), deviceData ? "No devices are registered." : "Device registry API unavailable.", 7);
  }
  if (page === "threats") {
    set("opThreatAssessments", fmt(intel.assessments));
    set("opThreatAnomalies", fmt(intel.anomalies));
    set("opThreatBaselines", fmt(intel.trained_baselines));
    set("opThreatDevices", fmt(intel.assessed_devices));
    const severity = intel.anomalies_by_severity || {};
    table("opThreatSeverity", ["Critical","High","Medium","Low"].map(k => [k, fmt(severity[k] || 0)]),
      intelligence ? "No severity records." : "Intelligence API unavailable.", 2);
  }
  if (page === "response") {
    set("opResponseStatus", dashboard?.security_status || "Gateway status unavailable");
    set("opResponseDetail", dashboard?.security_status_detail || "Could not retrieve protection details.");
    set("opResponseAuto", iso);
    set("opResponseIsolations", fmt(dashboard?.isolations));
  }
  if (page === "model") {
    set("opModelAssessments", fmt(intel.assessments));
    set("opModelAnomalies", fmt(intel.anomalies));
    set("opModelBaselines", fmt(intel.trained_baselines));
    set("opModelDevices", fmt(intel.assessed_devices));
  }
  if (page === "settings") {
    set("opSettingsProtection", dashboard?.security_status || "Gateway status unavailable");
    set("opSettingsAuto", iso);
    set("opSettingsIsolations", fmt(dashboard?.isolations));
  }
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, {once:true});
else start();
})();