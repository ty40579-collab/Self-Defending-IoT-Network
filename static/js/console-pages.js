(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const fmt = n => Number(n || 0).toLocaleString();

  async function getJSON(url) {
    const r = await fetch(url, {headers:{Accept:"application/json"},cache:"no-store"});
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  }

  function set(id, value) {
    const el = $(id);
    if (el) el.textContent = String(value ?? "—");
  }

  function rows(id, items) {
    const el = $(id);
    if (!el) return;
    el.replaceChildren();
    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "nd-empty";
      empty.textContent = "No records available yet.";
      el.appendChild(empty);
      return;
    }
    items.forEach(([name, detail]) => {
      const row = document.createElement("div");
      row.className = "nd-row";
      const a = document.createElement("strong");
      a.textContent = name;
      const b = document.createElement("span");
      b.textContent = detail;
      row.append(a,b);
      el.appendChild(row);
    });
  }

  async function monitoring() {
    try {
      const d = await getJSON("/api/monitoring/summary");
      const devices = Array.isArray(d.devices) ? d.devices : [];
      const totalBytes = devices.reduce((n,x)=>n+Number(x.total_bytes||0),0);
      set("monMessages",fmt(d.total_messages));
      set("monDevices",fmt(d.monitored_devices));
      set("monBytes",`${(totalBytes/1024).toFixed(1)} KB`);
      set("monLastSeen",`Last received: ${d.last_received_at || "Never"}`);
      set("monState",Number(d.total_messages)>0?"TELEMETRY RECEIVED":"NO TELEMETRY RECEIVED");
      rows("monDeviceList",devices.map(x=>[
        x.name||x.device_uid||"Unknown device",
        `${fmt(x.message_count)} messages · ${x.last_seen_at||"Never seen"}`
      ]));
    } catch(e) { set("monState","MONITORING API UNAVAILABLE"); }
  }

  async function traffic() {
    try {
      const d=await getJSON("/api/monitoring/summary");
      const devices=Array.isArray(d.devices)?d.devices:[];
      const bytes=devices.reduce((n,x)=>n+Number(x.total_bytes||0),0);
      set("trafficMessages",fmt(d.total_messages));
      set("trafficBytes",`${(bytes/1024).toFixed(1)} KB`);
      set("trafficLast",d.last_received_at||"Never");
      set("trafficState",Number(d.total_messages)>0?"LIVE TELEMETRY PRESENT":"WAITING FOR FIRST TELEMETRY");
    } catch(e) { set("trafficState","MONITORING API UNAVAILABLE"); }
  }

  async function intelligence(prefix) {
    try {
      const d=await getJSON("/api/intelligence/summary");
      set(prefix+"Assessments",fmt(d.assessments));
      set(prefix+"Anomalies",fmt(d.anomalies));
      set(prefix+"Devices",fmt(d.assessed_devices));
      set(prefix+"Baselines",fmt(d.trained_baselines));
      if(prefix==="th") {
        set("threatState",`${fmt(d.assessments)} ASSESSMENTS RECORDED`);
        set("threatNote",Number(d.assessments)>0?
          "Review device-level context before taking action.":
          "No assessments recorded yet. Zero anomalies is not proof of a threat-free network.");
      }
      if(prefix==="model") {
        set("modelState",`${fmt(d.trained_baselines)} BASELINES TRAINED`);
        set("modelNote",`${fmt(d.assessed_devices)} devices assessed across ${fmt(d.assessments)} recorded assessments.`);
      }
    } catch(e) {
      set(prefix==="th"?"threatState":"modelState","INTELLIGENCE API UNAVAILABLE");
    }
  }

  async function devices() {
    try {
      const d=await getJSON("/api/devices");
      const list=Array.isArray(d.devices)?d.devices:[];
      set("deviceTotal",fmt(list.length));
      set("deviceActive",fmt(list.filter(x=>x.status==="active").length));
      set("deviceIsolated",fmt(list.filter(x=>x.status==="isolated").length));
      set("devicePageState",`${list.length} REGISTERED ENDPOINTS`);
      const body=$("deviceTable");
      if(!body)return;
      body.replaceChildren();
      list.forEach(x=>{
        const tr=document.createElement("tr");
        [x.name||x.device_uid||"Unknown",x.ip_address||x.ip||"—",
         x.device_type||x.type||"—",x.trusted?"Trusted":"Untrusted",
         x.status||"Unknown"].forEach(v=>{
          const td=document.createElement("td");
          td.textContent=String(v);
          tr.appendChild(td);
        });
        body.appendChild(tr);
      });
      if(!list.length){
        const tr=document.createElement("tr"),td=document.createElement("td");
        td.colSpan=5;td.textContent="No registered devices.";tr.appendChild(td);body.appendChild(tr);
      }
    } catch(e) { set("devicePageState","DEVICE REGISTRY UNAVAILABLE"); }
  }

  async function protection() {
    try {
      const d=await getJSON("/api/dashboard");
      set("responseStatus",d.security_status||"Protection status unavailable");
      set("responseDetail",d.security_status_detail||"No additional detail supplied.");
      set("responseAuto",d.automatic_isolation_enabled?"Enabled":"Disabled");
      set("responseBadge",d.automatic_isolation_enabled?
        "AUTOMATIC ISOLATION ENABLED":"AUTOMATIC ISOLATION DISABLED");
      set("settingsProtection",d.security_status||"Protection status unavailable");
      set("settingsAuto",`Automatic isolation: ${d.automatic_isolation_enabled?"Enabled":"Disabled"}`);
    } catch(e) {
      set("responseStatus","Protection API unavailable");
      set("responseDetail","Could not retrieve protection posture.");
      set("settingsProtection","Protection status unavailable.");
    }
  }

  document.addEventListener("DOMContentLoaded",()=>{
    if($("monMessages")) monitoring();
    if($("trafficMessages")) traffic();
    if($("thAssessments")) intelligence("th");
    if($("modelAssessments")) intelligence("model");
    if($("deviceTable")) devices();
    if($("responseStatus")||$("settingsProtection")) protection();
  });
})();
