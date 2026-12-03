# Self-Defending IoT Network — integrated frontend guide

This folder contains the React 19 + Vite + Tailwind v4 + Three.js website, including ten modules and the TON-IoT research dataset explorer. The API adapter has been aligned with the Flask API in the `phase4/automated-network-protection` backend branch.

## What is integrated

| Website module | Backend source | What it displays |
|---|---|---|
| Command Centre | `/api/dashboard`, `/api/devices`, `/api/health`, `/api/intelligence/summary`, `/api/system/events` | Registered devices, actual lifecycle states, health checks, threat assessment totals, audit events and 3D device view |
| Live Monitoring | `/api/devices`, `/api/monitoring/summary`, `/api/monitoring/devices/<uid>` | MQTT message counts, bytes, last-seen times and recorded payload-size history |
| Threat Intelligence | `/api/intelligence/summary`, `/api/intelligence/devices/<uid>/threats` | Isolation Forest/MAD assessments, scores, severity and evidence |
| Device Management | `/api/devices`, `/api/devices/<uid>`, `/api/devices/<uid>/seen` | Device inventory, registration and last-seen update |
| Network Defence | `/api/protection/status`, `/api/protection/devices/<uid>/history`, isolate/release routes | Protection configuration, active isolation count and confirmed action history |
| Device Recovery | `/api/protection/devices/<uid>/recovery`, `/recover` | Recovery eligibility checks and confirmed completion |
| Event Console | `/api/system/events` | Persistent event log, filtered in the browser |
| System Health | `/api/health` | Database, registry, event log and alert-store checks; unreported services remain unknown |
| Intelligence | `/api/intelligence/summary`, baseline and per-device threat routes | Number of trained baselines, assessments and per-device baseline operations |
| Traffic Dataset | TON-IoT dataset viewer API or a user-selected TON-IoT CSV | Research flow exploration, filtering and export; never treated as live MQTT telemetry |

## Important backend contract

- Device registration requires `device_uid` and `name`. Optional backend fields include `device_type`, `ip_address`, `mac_address`, `communication_type`, `endpoint`, `trusted`, and `metadata`. The frontend maps its visible `type` field to `device_type`.
- Device statuses are `registered`, `active`, `inactive`, `isolated`, and `recovering`. The frontend never attempts to set `isolated` or `recovering` through the generic status endpoint.
- The events endpoint accepts `limit` and `device_uid`; text and severity filters are applied client-side.
- Monitoring detail returns `{device, statistics, messages}`. The adapter maps real `payload_bytes` values into the payload-size sparkline; it does not invent a telemetry metric.
- Intelligence summary returns `assessments`, `anomalies`, `assessed_devices`, `trained_baselines`, and `anomalies_by_severity`. It does not return a per-device baseline list. The UI therefore reports the aggregate baseline count and shows per-device details only when the per-device API provides them.
- Per-device threat results are `{device, baseline, assessments}`. The frontend reads the `assessments` array.
- Recovery status returns `eligible`, `checks`, `reasons`, `required_assessments`, and `observations_found`. Eligibility is not the same as completed recovery. Completion is confirmed only when the backend returns `completed: true`.

## Protection API authentication

The Flask backend requires `Authorization: Bearer <IOT_ENFORCEMENT_API_TOKEN>` for protection status, history, isolation, release, and recovery endpoints.

The website has an **Operator key** control in the top bar. Paste the already-configured backend token there when you need to inspect or operate protection endpoints. The token is held only in JavaScript memory for the current tab: it is not written to local storage, session storage, cookies, source files, or build output. Reloading the page clears it. Never paste a production token into a public computer or share a screenshot containing it.

The token is not supplied by the website and cannot be inferred from the repository. If the backend has no configured token, its protection API correctly returns an error and the website does not claim an action succeeded.

## Safety and truthfulness

- No automatic isolation is triggered by the website.
- Isolation, release, and recovery require an explicit operator action and confirmation dialog.
- A protection action is displayed as confirmed only after the protected backend endpoint returns success.
- Local simulation entries are offered only for transport failures (network/timeout), never for backend authorization, validation, or policy refusals.
- The website never changes firewall rules directly. Only the backend's `protection_manager` and `network_firewall` can do that.
- A device cannot be manually assigned `isolated` or `recovering` through the generic device status API.
- The TON-IoT dataset is research/testbed data. Its labels are not live detections from this project's MQTT pipeline. Dataset actions do not isolate devices or change firewall state.
- If the backend is unavailable, sample records are explicitly labelled **DEMO DATA**. A demo record is never reported as a live device or a backend-confirmed action.
- The 3D view is a visual device map, not a packet capture or a measured physical topology. Device positions are generated for visual clarity.

## Run in development

Install the exact dependencies from `package-lock.json`, then run the Vite development server. The default proxy target is `http://127.0.0.1:5000`.

```bash
npm ci
npm run dev
```

If Flask is on another host, set `VITE_DEV_PROXY_TARGET` to the Flask host address before starting Vite. Do not put the bearer token in a `VITE_` variable.

## Build and serve from Flask

```bash
npm ci
npm run build
```

The Vite configuration uses `vite-plugin-singlefile`, so the output is a single self-contained `dist/index.html`. For a same-origin production deployment, place the generated file in a Flask-served static location and add a `/console/` route that serves it. Keep the existing `/` legacy dashboard route intact until the new console has been verified.

Example route to add to the existing Flask app after building:

```python
from flask import send_from_directory

@app.route("/console/")
def console_home():
    return send_from_directory("static/console", "index.html")
```

Copy `dist/index.html` to `static/console/index.html`. Then open `/console/`; API calls remain same-origin and do not require CORS. If you host the website separately from Flask, configure a narrow trusted-origin CORS policy on Flask instead of `*`, and set `VITE_API_BASE` to the backend origin at build time.

## Dataset import

The Dataset module first attempts to load a bounded 1,000-row preview from the Hugging Face dataset viewer. It also supports a local `train_test_network.csv` upload, with validation of the expected TON-IoT network columns. The imported records remain in browser memory and can be filtered and exported as CSV. They are not inserted into SQLite or MQTT telemetry and are not used to train the live per-device Isolation Forest baseline.

Dataset references:
- UNSW project: https://research.unsw.edu.au/projects/toniot-datasets
- Hugging Face mirror: https://huggingface.co/datasets/codymlewis/TON_IoT_network
- Network CSV: https://huggingface.co/datasets/codymlewis/TON_IoT_network/resolve/main/train_test_network.csv

## Verification checklist

- Confirm `/api/health` and `/api/devices` are reachable from the browser.
- Confirm live pages show `LIVE`; disconnected pages show `DEMO DATA`.
- Confirm the operator key is required for protection status/history and protection operations.
- Confirm an invalid key produces the backend's authentication error and no firewall change.
- Confirm isolation/release are only shown as confirmed after backend success.
- Confirm recovery stays pending until the backend reports successful eligibility checks and `completed: true`.
- Confirm dataset rows are labelled research data and do not create backend telemetry or firewall actions.

Build verification is not included in this source package; run `npm ci && npm run build` in an environment with package-registry access before deploying.
