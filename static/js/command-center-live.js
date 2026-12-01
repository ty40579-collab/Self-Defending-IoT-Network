"use strict";

(() => {
  const $ = (selector) => document.querySelector(selector);
  const byId = (id) => document.getElementById(id);

  const API = {
    dashboard: "/api/dashboard",
    devices: "/api/devices",
    monitoring: "/api/monitoring/summary",
    intelligence: "/api/intelligence/summary",
    events: "/api/system/events",
    health: "/api/health"
  };

  let devices = [];
  let telemetry = [];
  let selectedDevice = null;
  let simulationCount = 0;
  let chartValues = [];
  let chartFrame = null;

  const safe = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;",
      '"': "&quot;", "'": "&#39;"
    })[c]);

  const number = (value) =>
    Number(value || 0).toLocaleString();

  async function getJSON(url) {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store"
    });
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    return response.json();
  }

  function setText(id, value) {
    const el = byId(id);
    if (el) el.textContent = value;
  }

  function addFeed(severity, message, time) {
    const feed = byId("feed");
    if (!feed) return;

    const row = document.createElement("div");
    row.className = "row " + severity;
    const ts = document.createElement("span");
    const sev = document.createElement("span");
    const msg = document.createElement("span");

    ts.className = "ts";
    sev.className = "sev";
    msg.className = "msg";

    ts.textContent = time
      ? new Date(time).toLocaleTimeString()
      : new Date().toLocaleTimeString();

    sev.textContent = severity.toUpperCase();
    msg.textContent = message;

    row.append(ts, sev, msg);
    feed.prepend(row);

    while (feed.children.length > 60) {
      feed.lastElementChild.remove();
    }
  }

  function renderMetrics(dashboard, intelligence, monitoring) {
    const total = devices.length;
    const isolated = devices.filter(d => d.status === "isolated").length;
    const anomalies = Number(intelligence.anomalies || 0);
    const alerts = Number(dashboard.detected_threats || 0);
    const baselines = Number(intelligence.trained_baselines || 0);

    const stats = document.querySelectorAll(".hero-stats .hs");

    if (stats[0]) {
      stats[0].querySelector("b").textContent = number(total);
      stats[0].querySelector("span").textContent = "REGISTERED DEVICES";
    }
    if (stats[1]) {
      stats[1].querySelector("b").textContent = number(anomalies);
      stats[1].querySelector("span").textContent = "DETECTED ANOMALIES";
    }
    if (stats[2]) {
      stats[2].querySelector("b").textContent = number(isolated);
      stats[2].querySelector("span").textContent = "ISOLATED DEVICES";
    }
    if (stats[3]) {
      stats[3].querySelector("b").textContent = number(baselines);
      stats[3].querySelector("span").textContent = "TRAINED BASELINES";
    }

    setText("cBlocked", number(alerts));
    setText("cBad", number(isolated));
    setText("hpct", total ? `${Math.round((total-isolated)/total*100)}%` : "—");

    const bar = document.querySelector("#hbar i");
    if (bar) bar.style.width = total
      ? `${Math.round((total-isolated)/total*100)}%`
      : "0%";

    const health = byId("hbar");
    if (health) health.classList.toggle(
      "warn", total > 0 && isolated / total >= 0.2
    );

    const responseLabel = document.querySelector(".hero-stats .hs:nth-child(4) span");
    if (responseLabel) responseLabel.textContent = "TRAINED BASELINES";

    const simHint = document.querySelector("#sim .hint");
    if (simHint) {
      simHint.textContent =
        "LOCAL DEMONSTRATION ONLY. Simulated attacks do not send traffic, change device status, or invoke firewall operations.";
    }

    const deviceHint = document.querySelector("#devices .hint");
    if (deviceHint) {
      deviceHint.textContent =
        "Live device registry. Select a device to inspect its recorded details.";
    }

    const totalNodes = document.querySelector("#hero .lead");
    if (totalNodes) {
      totalNodes.textContent =
        "Live gateway visibility for registered IoT devices, recorded telemetry, anomaly assessments and network protection status.";
    }
  }

  function renderThreatIntel(intelligence, events) {
    const severity = intelligence.anomalies_by_severity || {};
    setText("threatTotal", number(intelligence.anomalies || 0));
    setText("threatCritical", number(severity.critical || 0));
    setText("threatHigh", number(severity.high || 0));
    setText("threatMedium", number(severity.medium || 0));
    setText("threatLow", number(severity.low || 0));

    const container = byId("threatEvents");
    if (!container) return;
    container.replaceChildren();

    const anomalies = events.filter(event =>
      String(event.event_type || "").toLowerCase() ===
      "intelligence.anomaly_detected"
    );

    if (!anomalies.length) {
      const empty = document.createElement("p");
      empty.className = "threat-empty";
      empty.textContent = "No anomaly events have been recorded.";
      container.appendChild(empty);
      return;
    }

    anomalies.slice(0, 12).forEach(event => {
      const item = document.createElement("div");
      item.className = "threat-event";

      const heading = document.createElement("strong");
      heading.textContent =
        `${String(event.severity || "warning").toUpperCase()} · ` +
        (event.device_uid || "Unknown device");

      const message = document.createElement("div");
      message.textContent = event.message || "Anomaly detected";

      const time = document.createElement("small");
      time.textContent = event.created_at
        ? new Date(event.created_at).toLocaleString()
        : "Time unavailable";

      item.append(heading, message, time);
      container.appendChild(item);
    });
  }

  function renderDevices() {
    const grid = byId("devGrid");
    if (!grid) return;
    grid.replaceChildren();

    if (!devices.length) {
      const empty = document.createElement("p");
      empty.className = "hint";
      empty.textContent = "No devices are registered yet.";
      grid.appendChild(empty);
      return;
    }

    devices.forEach((device) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "dev";
      card.style.textAlign = "left";
      card.style.cursor = "pointer";

      const status = String(device.status || "unknown").toLowerCase();
      if (status === "isolated") card.classList.add("iso");

      const id = document.createElement("div");
      id.className = "id";
      id.textContent = device.device_uid || "Unknown device";

      const type = document.createElement("div");
      type.className = "type";
      type.textContent = device.name || device.device_type || "IoT device";

      const state = document.createElement("div");
      state.className = "st";
      state.textContent = status.toUpperCase();

      const lastSeen = document.createElement("small");
      lastSeen.textContent = device.last_seen_at
        ? `Last seen: ${new Date(device.last_seen_at).toLocaleString()}`
        : "No recorded heartbeat";

      card.append(id, type, state, lastSeen);

      card.addEventListener("click", () => showDevice(device));
      grid.appendChild(card);
    });
  }

  async function showDevice(device) {
    selectedDevice = device;

    const term = byId("term");
    if (!term) return;

    term.replaceChildren();

    const lines = [
      "DEVICE REGISTRY RECORD",
      `Device ID: ${device.device_uid}`,
      `Name: ${device.name || "—"}`,
      `Type: ${device.device_type || "—"}`,
      `Status: ${device.status || "unknown"}`,
      `IP address: ${device.ip_address || "Not supplied"}`,
      `Communication: ${device.communication_type || "—"}`,
      `Trusted: ${device.trusted ? "Yes" : "No"}`,
      `Last seen: ${device.last_seen_at || "Never"}`,
      "Inspection is read-only. No network action was performed."
    ];

    lines.forEach(line => {
      const div = document.createElement("div");
      div.textContent = line;
      term.appendChild(div);
    });

    const loading = document.createElement("div");
    loading.textContent = "Loading recorded threat assessments...";
    term.appendChild(loading);

    try {
      const result = await getJSON(
        `/api/intelligence/devices/${encodeURIComponent(device.device_uid)}/threats?limit=10`
      );

      // Do not let a slow response overwrite a newer device selection.
      if (!selectedDevice || selectedDevice.device_uid !== device.device_uid) return;
      loading.remove();

      const baseline = result.baseline;
      const assessments = Array.isArray(result.assessments)
        ? result.assessments : [];

      const details = [
        "THREAT INTELLIGENCE",
        `Baseline: ${baseline ? "TRAINED" : "NOT TRAINED"}`,
        baseline
          ? `Baseline samples: ${baseline.sample_count}`
          : "At least 20 valid telemetry samples are required to train a baseline.",
        baseline ? `Model: ${baseline.model_version}` : "",
        baseline ? `Trained at: ${baseline.trained_at}` : "",
        `Recorded assessments: ${assessments.length}`
      ].filter(Boolean);

      details.forEach(value => {
        const div = document.createElement("div");
        div.textContent = value;
        term.appendChild(div);
      });

      if (!assessments.length) {
        const empty = document.createElement("div");
        empty.textContent = "No threat assessments have been recorded for this device.";
        term.appendChild(empty);
      }

      assessments.forEach(assessment => {
        const item = document.createElement("div");
        const reasons = Array.isArray(assessment.reasons)
          ? assessment.reasons.join(", ") : "No explanation recorded";

        item.textContent =
          `${assessment.anomaly ? "ANOMALY" : "NORMAL"} · ` +
          `${String(assessment.severity || "low").toUpperCase()} · ` +
          `Score ${Number(assessment.anomaly_score || 0).toFixed(2)}/100 · ` +
          `Confidence ${(Number(assessment.confidence || 0) * 100).toFixed(1)}% · ` +
          `${assessment.assessed_at || "Time unavailable"} · ` +
          `Reasons: ${reasons}`;

        term.appendChild(item);
      });

      term.scrollTop = term.scrollHeight;
    } catch (error) {
      if (!selectedDevice || selectedDevice.device_uid !== device.device_uid) return;
      loading.textContent = "Threat assessment history is currently unavailable.";
      console.warn("Device threat history unavailable:", error);
    }
  }

  function renderEvents(events) {
    const feed = byId("feed");
    if (feed) feed.replaceChildren();

    if (!events.length) {
      addFeed("info", "No recorded system events yet.");
      return;
    }

    events.slice().reverse().forEach(event => {
      const severity = String(event.severity || "info").toLowerCase();
      addFeed(
        severity,
        `${event.event_type || "system"}: ${event.message || ""}` +
          (event.device_uid ? ` [${event.device_uid}]` : ""),
        event.created_at
      );
    });
  }

  function drawChart() {
    const canvas = byId("chart");
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(rect.width * ratio);
    canvas.height = Math.floor(rect.height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    const w = rect.width;
    const h = rect.height;
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(0,240,255,.12)";
    ctx.lineWidth = 1;

    for (let i = 1; i < 5; i++) {
      const y = h * i / 5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const values = chartValues.slice(-60);
    if (!values.length) {
      ctx.fillStyle = "#6f86a8";
      ctx.font = "13px sans-serif";
      ctx.fillText("Waiting for recorded MQTT telemetry...", 12, 24);
      return;
    }

    const max = Math.max(1, ...values);
    const points = values.map((v, i) => [
      values.length === 1 ? w / 2 : i / (values.length - 1) * w,
      h - (v / max) * (h * 0.85)
    ]);

    ctx.beginPath();
    points.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });

    ctx.strokeStyle = "#00f0ff";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();

    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, "rgba(0,240,255,.25)");
    gradient.addColorStop(1, "rgba(0,240,255,0)");
    ctx.fillStyle = gradient;
    ctx.fill();
  }

  async function loadTelemetry() {
    const summary = await getJSON(API.monitoring);
    telemetry = [];

    const monitored = Array.isArray(summary.devices) ? summary.devices : [];
    const targets = monitored.slice(0, 12);

    for (const device of targets) {
      if (!device.device_uid) continue;
      try {
        const detail = await getJSON(
          `/api/monitoring/devices/${encodeURIComponent(device.device_uid)}?limit=30`
        );
        const messages = Array.isArray(detail.messages) ? detail.messages : [];

        messages.slice().reverse().forEach(message => {
          telemetry.push({
            device_uid: device.device_uid,
            received_at: message.received_at,
            payload_bytes: Number(message.payload_bytes || 0)
          });
        });
      } catch (error) {
        console.warn("Could not load device telemetry", device.device_uid, error);
      }
    }

    chartValues = telemetry.map(item => item.payload_bytes);
    drawChart();

    const title = document.querySelector("#chart")?.parentElement?.querySelector(".panel-title");
    if (title) title.textContent = "RECORDED MQTT PAYLOAD SIZE (BYTES)";
  }

  async function refresh() {
    const results = await Promise.allSettled([
      getJSON(API.dashboard),
      getJSON(API.devices),
      getJSON(API.intelligence),
      getJSON(API.events + "?limit=60"),
      getJSON(API.health),
      getJSON(API.monitoring)
    ]);

    const get = (i) => {
      if (results[i].status === "rejected") {
        console.error("Dashboard API error:", results[i].reason);
        return null;
      }
      return results[i].value;
    };

    const dashboard = get(0);
    const deviceData = get(1);
    const intelligence = get(2);
    const eventData = get(3);
    const health = get(4);
    const monitoring = get(5);

    if (deviceData) {
      devices = Array.isArray(deviceData.devices) ? deviceData.devices : [];
      renderDevices();
    }

    if (dashboard && intelligence && monitoring) {
      renderMetrics(dashboard, intelligence, monitoring);
    }

    if (eventData) {
      const events = Array.isArray(eventData.events) ? eventData.events : [];
      renderEvents(events);
      if (intelligence) renderThreatIntel(intelligence, events);
    } else if (intelligence) {
      renderThreatIntel(intelligence, []);
    }

    if (health) {
      const status = health.status || "unknown";
      const tag = document.querySelector("#monitor .live");
      if (tag) {
        tag.textContent = status === "ok"
          ? "● GATEWAY HEALTHY"
          : "● GATEWAY DEGRADED";
      }
    }

    const nav = byId("nav");
    if (nav) nav.classList.toggle("scrolled", window.scrollY > 30);

    const boot = byId("loader");
    if (boot) boot.style.display = "none";

    const term = byId("term");
    if (term && !term.children.length) {
      const line = document.createElement("div");
      line.textContent = "Live gateway connection established. Select a registered device to inspect it, or run the local simulator.";
      term.appendChild(line);
    }

    const title = document.querySelector("#chart")?.parentElement?.querySelector(".panel-title");
    if (title && monitoring) {
      title.textContent =
        `RECORDED MQTT PAYLOAD SIZE · ${number(monitoring.total_messages)} MESSAGES`;
    }

    await loadTelemetry().catch(error => {
      console.warn("Telemetry chart unavailable:", error);
      chartValues = [];
      drawChart();
    });

    const updated = new Date().toLocaleTimeString();
    document.title = "SD-IOT | Live Command Center";
    const footer = document.querySelector("footer");
    if (footer) {
      footer.textContent =
        `SELF-DEFENDING IOT NETWORK · LIVE BACKEND DATA · LAST REFRESH ${updated}`;
    }
  }

  // Safe local-only simulator: it never calls a protection or device API.
  const attackTypes = [
    "PORT SCAN",
    "BRUTE FORCE",
    "MQTT FLOOD",
    "SUSPICIOUS FIRMWARE"
  ];
  let selectedAttack = 0;

  function setupSimulator() {
    const chips = byId("chips");
    const term = byId("term");

    if (chips) {
      chips.replaceChildren();
      attackTypes.forEach((attack, index) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "chip" + (index === 0 ? " on" : "");
        chip.textContent = attack;
        chip.addEventListener("click", () => {
          selectedAttack = index;
          [...chips.children].forEach((el, i) =>
            el.classList.toggle("on", i === index)
          );
        });
        chips.appendChild(chip);
      });
    }

    if (term) {
      term.replaceChildren();
      const note = document.createElement("div");
      note.textContent =
        "SIMULATION MODE ONLY. No packets are sent and no real device is modified.";
      term.appendChild(note);
    }

    const toggle = byId("autoToggle");
    if (toggle) {
      toggle.checked = true;
      toggle.addEventListener("change", () => {
        if (term) {
          const line = document.createElement("div");
          line.textContent =
            `Demo response visualization ${toggle.checked ? "enabled" : "disabled"}. This does not change gateway protection settings.`;
          term.appendChild(line);
        }
      });
    }

    const launch = byId("launch");
    if (launch) {
      launch.addEventListener("click", () => {
        simulationCount++;
        const name = devices.length
          ? devices[(simulationCount - 1) % devices.length].device_uid
          : "DEMO-NODE";

        const lines = [
          `SIMULATION #${simulationCount}: ${attackTypes[selectedAttack]}`,
          `Target: ${name}`,
          "DEMO: suspicious activity detected.",
          toggle?.checked
            ? "DEMO: response pipeline visualized. No real isolation performed."
            : "DEMO: automated response visualization disabled.",
          "SIMULATION COMPLETE — backend device state unchanged."
        ];

        if (term) {
          lines.forEach(value => {
            const line = document.createElement("div");
            line.textContent = value;
            term.appendChild(line);
          });
          term.scrollTop = term.scrollHeight;
        }

        addFeed("info", `LOCAL DEMO: ${attackTypes[selectedAttack]} against ${name}`);
      });
    }

    const restore = byId("restore");
    if (restore) {
      restore.addEventListener("click", () => {
        if (term) {
          term.replaceChildren();
          const line = document.createElement("div");
          line.textContent =
            "Local simulator display reset. Real device registry and firewall state were not changed.";
          term.appendChild(line);
        }
      });
    }
  }

  function setupVisuals() {
    window.addEventListener("scroll", () => {
      const nav = byId("nav");
      if (nav) nav.classList.toggle("scrolled", window.scrollY > 30);
    }, { passive: true });

    window.addEventListener("resize", drawChart);

    const cursor = $(".cursor");
    if (cursor) {
      window.addEventListener("pointermove", event => {
        cursor.style.left = `${event.clientX - 16}px`;
        cursor.style.top = `${event.clientY - 16}px`;
      }, { passive: true });
    }

    document.querySelectorAll('a[href^="#"]').forEach(link => {
      link.addEventListener("click", event => {
        const target = document.querySelector(link.getAttribute("href"));
        if (target) {
          event.preventDefault();
          target.scrollIntoView({ behavior: "smooth" });
        }
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    setupVisuals();
    setupSimulator();

    refresh().catch(error => {
      console.error("Dashboard initialization failed:", error);
      const loader = byId("loader");
      if (loader) loader.style.display = "none";
      addFeed("error", "Gateway API connection failed. Check Flask service and browser network access.");
    });

    // Refresh only read-only API data. No automated protection action is called.
    window.setInterval(() => {
      refresh().catch(error => console.error("Dashboard refresh failed:", error));
    }, 15000);
  });
})();
