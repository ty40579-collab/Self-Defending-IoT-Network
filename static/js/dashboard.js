import * as THREE from "/static/vendor/three.module.js";

const $ = (id) => document.getElementById(id);

const API = {
    dashboard: "/api/dashboard",
    devices: "/api/devices",
    monitoring: "/api/monitoring/summary",
    intelligence: "/api/intelligence/summary"
};

const number = (value) =>
    Number.isFinite(Number(value)) ? Number(value).toLocaleString() : "—";

const dateText = (value) => {
    if (!value) return "Never";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Unknown" : date.toLocaleString();
};

const bytesText = (value) => {
    const bytes = Number(value);
    if (!Number.isFinite(bytes) || bytes < 0) return "—";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
    return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
};

async function getJSON(url) {
    const response = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store"
    });
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    return response.json();
}

/* ---------- 3D network topology ---------- */

let scene;
let camera;
let renderer;
let topologyGroup;
let gatewayMesh;
let gatewayRing;
let gatewayAura;
let pointerTiltX = 0;
let pointerTiltY = 0;
let raycaster;
let pointer;
let deviceMeshes = [];
let deviceByMesh = new Map();
let resizeObserver;
let selectedDeviceUid = null;
let threeReady = false;

const statusColors = {
    active: 0x32d99b,
    recovering: 0xffb547,
    isolated: 0xff5368,
    inactive: 0x718096,
    registered: 0x718096
};

function initTopology() {
    const canvas = $("networkTopology");
    if (!canvas) return false;

    try {
        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
        camera.position.set(0, 5.5, 10.5);
        camera.lookAt(0, 0, 0);

        renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: true,
            alpha: true
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setClearColor(0x000000, 0);

        scene.add(new THREE.AmbientLight(0x91b8d8, 1.8));

        const keyLight = new THREE.PointLight(0x37c8ff, 35, 30);
        keyLight.position.set(2, 5, 4);
        scene.add(keyLight);

        const grid = new THREE.GridHelper(12, 24, 0x24516a, 0x183246);
        grid.position.y = -1.15;
        grid.material.transparent = true;
        grid.material.opacity = 0.34;
        scene.add(grid);

        topologyGroup = new THREE.Group();
        scene.add(topologyGroup);

        gatewayMesh = new THREE.Mesh(
            new THREE.IcosahedronGeometry(0.55, 2),
            new THREE.MeshStandardMaterial({
                color: 0x24c9f4,
                emissive: 0x087baf,
                emissiveIntensity: 1.2,
                metalness: 0.55,
                roughness: 0.25
            })
        );
        gatewayMesh.userData.kind = "gateway";
        topologyGroup.add(gatewayMesh);

        gatewayRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.88, 0.018, 8, 72),
            new THREE.MeshBasicMaterial({
                color: 0x24c9f4,
                transparent: true,
                opacity: 0.75
            })
        );
        gatewayRing.rotation.x = Math.PI / 2;
        gatewayRing.userData.kind = "gateway-ring";
        topologyGroup.add(gatewayRing);

        gatewayAura = new THREE.Mesh(
            new THREE.TorusGeometry(1.22, 0.012, 8, 96),
            new THREE.MeshBasicMaterial({
                color: 0x4c91ff, transparent: true, opacity: 0.32
            })
        );
        gatewayAura.rotation.set(Math.PI / 2, 0.25, 0);
        gatewayAura.userData.kind = "gateway-aura";
        topologyGroup.add(gatewayAura);

        raycaster = new THREE.Raycaster();
        pointer = new THREE.Vector2();

        canvas.addEventListener("click", onTopologyClick);
        canvas.addEventListener("pointermove", (event) => {
            const rect = canvas.getBoundingClientRect();
            pointerTiltX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
            pointerTiltY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
        });
        canvas.addEventListener("pointerleave", () => {
            pointerTiltX = 0;
            pointerTiltY = 0;
        });
        canvas.addEventListener("wheel", (event) => {
            event.preventDefault();
            camera.position.z = THREE.MathUtils.clamp(
                camera.position.z + event.deltaY * 0.004, 7.5, 16.5
            );
            camera.lookAt(0, 0, 0);
        }, { passive: false });
        canvas.style.cursor = "grab";
        resizeObserver = new ResizeObserver(resizeTopology);
        resizeObserver.observe(canvas.parentElement);
        resizeTopology();

        threeReady = true;
        $("topologyFallback").hidden = true;
        $("topologyState").textContent = "3D VIEW READY";
        return true;
    } catch (error) {
        console.error("3D topology unavailable:", error);
        $("topologyState").textContent = "3D UNAVAILABLE";
        $("topologyFallback").hidden = false;
        $("topologyFallback").querySelector("strong").textContent =
            "3D view unavailable";
        $("topologyFallback").querySelector("span:last-child").textContent =
            "The live device registry remains available below.";
        return false;
    }
}

function resizeTopology() {
    if (!renderer || !camera) return;
    const canvas = $("networkTopology");
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
}

function renderTopology(devices) {
    if (!threeReady) return;

    for (const child of [...topologyGroup.children]) {
        if (
            child.userData.kind === "gateway" ||
            child.userData.kind === "gateway-ring" ||
            child.userData.kind === "gateway-aura"
        ) continue;
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
            if (Array.isArray(child.material)) {
                child.material.forEach((material) => material.dispose());
            } else {
                child.material.dispose();
            }
        }
        topologyGroup.remove(child);
    }

    deviceMeshes = [];
    deviceByMesh.clear();

    const count = devices.length;
    const radius = count <= 1 ? 2.8 : Math.min(4.1, 2.5 + count * 0.18);

    devices.forEach((device, index) => {
        const angle = (index / Math.max(count, 1)) * Math.PI * 2;
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        const color = statusColors[String(device.status || "").toLowerCase()]
            ?? statusColors.inactive;

        const lineGeometry = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(x, 0, z)
        ]);
        const line = new THREE.Line(
            lineGeometry,
            new THREE.LineBasicMaterial({
                color,
                transparent: true,
                opacity: 0.52
            })
        );
        topologyGroup.add(line);

        const mesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.22, 24, 24),
            new THREE.MeshStandardMaterial({
                color,
                emissive: color,
                emissiveIntensity: 0.38,
                metalness: 0.35,
                roughness: 0.3
            })
        );
        mesh.position.set(x, 0, z);
        mesh.userData.kind = "device";
        mesh.userData.deviceUid = device.device_uid;
        mesh.userData.deviceName = device.name || device.device_uid;
        topologyGroup.add(mesh);

        const halo = new THREE.Mesh(
            new THREE.TorusGeometry(0.34, 0.012, 6, 32),
            new THREE.MeshBasicMaterial({
                color, transparent: true, opacity: 0.48
            })
        );
        halo.position.set(x, 0, z);
        halo.rotation.x = Math.PI / 2;
        halo.userData.kind = "device-halo";
        topologyGroup.add(halo);

        deviceMeshes.push(mesh);
        deviceByMesh.set(mesh, device);
    });

    $("topologyState").textContent =
        `${count} REGISTERED ENDPOINT${count === 1 ? "" : "S"}`;

    renderer.render(scene, camera);
}

function onTopologyClick(event) {
    if (!renderer || !camera) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    const hits = raycaster.intersectObjects(deviceMeshes, false);
    if (!hits.length) return;

    const device = deviceByMesh.get(hits[0].object);
    if (!device) return;
    selectedDeviceUid = device.device_uid;
    showSelectedDevice(device);
}

function showSelectedDevice(device) {
    deviceMeshes.forEach((mesh) => {
        const selected = mesh.userData.deviceUid === device.device_uid;
        mesh.material.emissiveIntensity = selected ? 0.95 : 0.38;
        mesh.scale.setScalar(selected ? 1.18 : 1);
    });
    const details = [
        device.name || device.device_uid,
        `ID: ${device.device_uid}`,
        `Status: ${device.status || "Unknown"}`,
        `IP: ${device.ip_address || "Not registered"}`,
        `Type: ${device.device_type || "Unknown"}`,
        `Trust: ${device.trusted ? "Trusted" : "Untrusted"}`
    ];
    $("deviceSummary").textContent = details.join("  •  ");
}

/* ---------- Device registry ---------- */

function renderDeviceList(devices) {
    const container = $("dashboardDeviceList");
    container.replaceChildren();

    $("metricDevices").textContent = number(devices.length);
    $("metricDeviceFoot").textContent =
        `${devices.filter((d) => d.status === "active").length} currently marked active`;
    $("deviceSummary").textContent =
        `${devices.length} device record${devices.length === 1 ? "" : "s"} in the registry`;

    if (!devices.length) {
        const empty = document.createElement("p");
        empty.className = "empty-state";
        empty.textContent = "No devices are registered.";
        container.append(empty);
        return;
    }

    devices.forEach((device) => {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "device-list-item";
        item.setAttribute("aria-label", `Show ${device.name || device.device_uid}`);

        const main = document.createElement("span");
        main.className = "device-list-main";

        const name = document.createElement("strong");
        name.textContent = device.name || device.device_uid;

        const meta = document.createElement("small");
        meta.textContent =
            `${device.ip_address || "No IP"} · ${device.device_type || "Unknown type"}`;

        const state = document.createElement("span");
        state.className = `device-status status-${String(device.status || "unknown").toLowerCase()}`;
        state.textContent = String(device.status || "unknown").toUpperCase();

        main.append(name, meta);
        item.append(main, state);
        item.addEventListener("click", () => {
            selectedDeviceUid = device.device_uid;
            showSelectedDevice(device);
        });
        container.append(item);
    });
}

/* ---------- Dashboard data ---------- */

async function refreshDashboard() {
    const button = $("refreshDashboard");
    button.disabled = true;
    $("dashboardUpdated").textContent = "Refreshing gateway data...";

    const results = await Promise.allSettled([
        getJSON(API.dashboard),
        getJSON(API.devices),
        getJSON(API.monitoring),
        getJSON(API.intelligence)
    ]);

    const [dashboardResult, devicesResult, monitoringResult, intelligenceResult] = results;
    const failures = results.filter((result) => result.status === "rejected");

    if (dashboardResult.status === "fulfilled") {
        const data = dashboardResult.value;
        $("metricThreats").textContent = number(data.detected_threats);
        $("metricCritical").textContent = number(data.critical_threats);
        $("metricIsolations").textContent = number(data.isolations);
        $("protectionStatusText").textContent =
            data.security_status || "Status unavailable";
        $("protectionStatusDetail").textContent =
            data.security_status_detail || "No protection details supplied by the API.";
        $("automaticIsolationStatus").textContent =
            data.automatic_isolation_enabled ? "Enabled" : "Disabled";
    } else {
        $("protectionStatusText").textContent = "Dashboard API unavailable";
        $("protectionStatusDetail").textContent =
            "Could not retrieve the gateway protection summary.";
    }

    let devices = [];
    if (devicesResult.status === "fulfilled") {
        devices = Array.isArray(devicesResult.value.devices)
            ? devicesResult.value.devices : [];
        renderDeviceList(devices);
        renderTopology(devices);

        if (selectedDeviceUid) {
            const selected = devices.find((d) => d.device_uid === selectedDeviceUid);
            if (selected) showSelectedDevice(selected);
        }
    } else {
        $("metricDevices").textContent = "—";
        $("metricDeviceFoot").textContent = "Device registry API unavailable";
        $("dashboardDeviceList").textContent = "Could not load registered devices.";
        $("topologyState").textContent = "REGISTRY UNAVAILABLE";
    }

    if (monitoringResult.status === "fulfilled") {
        const data = monitoringResult.value;
        const monitoredDevices = Array.isArray(data.devices) ? data.devices : [];
        const messages = Number(data.total_messages) || 0;
        const totalBytes = monitoredDevices.reduce(
            (sum, device) => sum + (Number(device.total_bytes) || 0), 0
        );
        const latestSeen = data.last_received_at ||
            monitoredDevices.map((d) => d.last_seen_at).filter(Boolean).sort().at(-1);

        $("telemetryMessages").textContent = number(messages);
        $("telemetryBytes").textContent = bytesText(totalBytes);
        $("telemetryLastSeen").textContent = dateText(latestSeen);
        $("telemetryState").textContent = messages > 0
            ? `${number(messages)} telemetry messages recorded across ${number(data.monitored_devices)} monitored devices.`
            : "No telemetry messages have been received yet. The device registry is separate from live telemetry.";
    } else {
        $("telemetryState").textContent = "Monitoring API unavailable.";
    }

    if (intelligenceResult.status === "fulfilled") {
        const data = intelligenceResult.value;
        $("intelligenceAssessments").textContent = number(data.assessments);
        $("intelligenceAnomalies").textContent = number(data.anomalies);
        $("intelligenceBaselines").textContent = number(data.trained_baselines);
        $("intelligenceDevices").textContent = number(data.assessed_devices);
        $("intelligenceNote").textContent = Number(data.assessments) > 0
            ? "Counts reflect assessments recorded by the detection engine."
            : "No device assessments have been recorded yet. Zero anomalies does not mean the network has been security-tested.";
    } else {
        $("intelligenceNote").textContent = "Threat intelligence API unavailable.";
    }

    const now = new Date().toLocaleTimeString();
    $("dashboardUpdated").textContent = failures.length
        ? `Updated ${now} · ${failures.length} API request(s) failed`
        : `Last updated ${now}`;

    button.disabled = false;
}

function startDashboard() {
    if (!initTopology()) {
        $("topologyState").textContent = "2D FALLBACK";
    }

    $("refreshDashboard").addEventListener("click", refreshDashboard);
    refreshDashboard();

    window.setInterval(() => {
        if (!document.hidden) refreshDashboard();
    }, 20000);

    if (window.matchMedia("(prefers-reduced-motion: no-preference)").matches) {
        const animate = () => {
            if (renderer && topologyGroup) {
                const t = performance.now() * 0.001;
                topologyGroup.rotation.y += 0.00018;
                topologyGroup.rotation.x +=
                    (pointerTiltY * 0.035 - topologyGroup.rotation.x) * 0.025;
                if (gatewayMesh) {
                    gatewayMesh.rotation.y += 0.004;
                    gatewayMesh.rotation.x += 0.0012;
                    const pulse = 1 + Math.sin(t * 1.6) * 0.025;
                    gatewayMesh.scale.setScalar(pulse);
                }
                if (gatewayRing) gatewayRing.rotation.z += 0.0025;
                if (gatewayAura) gatewayAura.rotation.z -= 0.0011;
                topologyGroup.children.forEach((child) => {
                    if (child.userData.kind === "device-halo") {
                        child.rotation.z += 0.0018;
                    }
                });
                renderer.render(scene, camera);
            }
            window.requestAnimationFrame(animate);
        };
        animate();
    }
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startDashboard, { once: true });
} else {
    startDashboard();
}
