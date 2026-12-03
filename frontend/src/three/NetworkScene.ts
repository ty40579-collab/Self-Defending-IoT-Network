/**
 * three/NetworkScene.ts
 * ------------------------------------------------------------
 * The Command Centre plot: a hexagonal gateway core with two
 * counter-rotating security rings, device nodes standing on a
 * fog-faded graticule, luminous packets travelling the links,
 * and a hover reticle that snaps to a node.
 *
 * Design rules honoured here:
 *  - no traffic is drawn to isolated devices (no packets),
 *  - everything is disposed on rebuild and on unmount,
 *  - the loop pauses when the tab is hidden,
 *  - prefers-reduced-motion renders one static frame,
 *  - WebGL failure throws so the caller can show the fallback.
 */

import * as THREE from "three";
import type { DeviceState } from "@/core/format";
import { STATE_COLOR, hashSeed } from "@/core/format";

export interface SceneNode {
  uid: string;
  label: string;
  state: DeviceState;
  kind?: "gateway" | "device";
}

export interface HoverInfo {
  uid: string;
  x: number;
  y: number;
}

interface Callbacks {
  onSelect: (uid: string | null) => void;
  onHover: (info: HoverInfo | null) => void;
}

const BG = 0x05070c;

interface LinkHandle {
  curve: THREE.QuadraticBezierCurve3;
  packet: THREE.Mesh | null;
  line: THREE.Line;
  speed: number;
  offset: number;
}

export class NetworkScene {
  private container: HTMLElement;
  private cb: Callbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2(-2, -2);

  private gateway = new THREE.Group();
  private ringA?: THREE.Mesh;
  private ringB?: THREE.Mesh;
  private deviceGroup = new THREE.Group();
  private linkGroup = new THREE.Group();
  private particleField?: THREE.Points;
  private graticule?: THREE.LineSegments;

  private meshes: THREE.Mesh[] = [];
  private links: LinkHandle[] = [];
  private nodes: SceneNode[] = [];
  private selected: string | null = null;
  private hovered: string | null = null;

  // camera orbit state
  private theta = 0.62;
  private phi = 1.06;
  private radius = 13.4;
  private tTheta = 0.62;
  private tPhi = 1.06;
  private tRadius = 13.4;
  private dragging = false;
  private moved = 0;
  private lastX = 0;
  private lastY = 0;
  private autoRotate: boolean;

  private raf = 0;
  private ro?: ResizeObserver;
  private disposed = false;
  private reduced: boolean;
  private elapsed = 0;

  constructor(container: HTMLElement, cb: Callbacks, reducedMotion = false) {
    this.container = container;
    this.cb = cb;
    this.reduced = reducedMotion;
    this.autoRotate = !reducedMotion;

    const w = container.clientWidth || 800;
    const h = container.clientHeight || 520;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(w, h, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.cursor = "grab";
    this.renderer.domElement.setAttribute(
      "aria-label",
      "Interactive three dimensional network plot",
    );
    container.appendChild(this.renderer.domElement);

    // No opaque background: the canvas stays transparent so the stage's
    // plate photograph and graticule show through behind the plot.
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(BG, 0.052);

    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 120);
    this.updateCamera();

    this.buildLights();
    this.buildGraticule();
    this.buildGateway();
    this.buildParticles();
    this.buildDevices([]);

    this.bindEvents();
    this.observeResize();
    this.startLoop();
  }

  /* ------------------------------------------------------------ build */

  private buildLights() {
    const amb = new THREE.AmbientLight(0x8fb6ff, 0.45);
    this.scene.add(amb);
    const key = new THREE.DirectionalLight(0xdfeeff, 1.15);
    key.position.set(-6, 9, 5);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x38e1e8, 0.5);
    rim.position.set(7, -3, -6);
    this.scene.add(rim);
    const core = new THREE.PointLight(0x38e1e8, 22, 16, 2);
    core.position.set(0, 0.4, 0);
    this.scene.add(core);
  }

  private buildGraticule() {
    const pts: number[] = [];
    const segs = 96;
    for (let r = 2.4; r <= 10.4; r += 2) {
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        pts.push(Math.cos(a0) * r, -1.75, Math.sin(a0) * r);
        pts.push(Math.cos(a1) * r, -1.75, Math.sin(a1) * r);
      }
    }
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push(Math.cos(a) * 2.4, -1.75, Math.sin(a) * 2.4);
      pts.push(Math.cos(a) * 10.4, -1.75, Math.sin(a) * 10.4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0x14233a,
      transparent: true,
      opacity: 0.7,
    });
    this.graticule = new THREE.LineSegments(geo, mat);
    this.scene.add(this.graticule);
  }

  private buildGateway() {
    const coreGeo = new THREE.IcosahedronGeometry(0.66, 1);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x0b1622,
      emissive: 0x38e1e8,
      emissiveIntensity: 0.75,
      flatShading: true,
      metalness: 0.6,
      roughness: 0.35,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    this.gateway.add(core);

    const shellGeo = new THREE.IcosahedronGeometry(1.02, 0);
    const shellMat = new THREE.MeshBasicMaterial({
      color: 0x38e1e8,
      wireframe: true,
      transparent: true,
      opacity: 0.3,
    });
    this.gateway.add(new THREE.Mesh(shellGeo, shellMat));

    const ringGeo = new THREE.TorusGeometry(1.6, 0.012, 6, 140);
    const ringMatA = new THREE.MeshBasicMaterial({
      color: 0x38e1e8,
      transparent: true,
      opacity: 0.75,
    });
    const ringMatB = new THREE.MeshBasicMaterial({
      color: 0x8fb6ff,
      transparent: true,
      opacity: 0.5,
    });
    this.ringA = new THREE.Mesh(ringGeo, ringMatA);
    this.ringA.rotation.x = Math.PI / 2.1;
    this.gateway.add(this.ringA);
    this.ringB = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.008, 6, 140), ringMatB);
    this.ringB.rotation.x = Math.PI / 1.65;
    this.ringB.rotation.y = Math.PI / 5;
    this.gateway.add(this.ringB);

    this.gateway.position.y = 0.15;
    this.scene.add(this.gateway);
  }

  private buildParticles() {
    const count = 340;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 7 + Math.random() * 7;
      const a = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.5) * 9;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(a) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x8fb6ff,
      size: 0.055,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.particleField = new THREE.Points(geo, mat);
    this.scene.add(this.particleField);
  }

  /** Full rebuild of device nodes + links (called when data changes). */
  setNodes(nodes: SceneNode[]) {
    this.nodes = nodes;
    this.buildDevices(nodes);
    if (this.reduced) this.renderOnce();
  }

  setSelected(uid: string | null) {
    this.selected = uid;
    this.applyEmphasis();
    if (this.reduced) this.renderOnce();
  }

  private disposeGroup(group: THREE.Group) {
    for (const child of [...group.children]) {
      group.remove(child);
      const anyChild = child as THREE.Mesh & THREE.Line & THREE.Points;
      anyChild.geometry?.dispose?.();
      const mat = anyChild.material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose?.();
    }
  }

  private buildDevices(nodes: SceneNode[]) {
    this.disposeGroup(this.deviceGroup);
    this.disposeGroup(this.linkGroup);
    this.meshes = [];
    this.links = [];
    const devices = nodes.filter((n) => (n.kind ?? "device") === "device");

    const octa = new THREE.OctahedronGeometry(0.3, 0);
    const wireGeo = new THREE.OctahedronGeometry(0.46, 0);
    const haloGeo = new THREE.TorusGeometry(0.62, 0.008, 5, 64);
    const packetGeo = new THREE.SphereGeometry(0.055, 8, 8);

    devices.forEach((node, i) => {
      const seed = hashSeed(node.uid);
      const angle = (i / Math.max(devices.length, 1)) * Math.PI * 2 + (seed % 100) / 100;
      const radius = 4.6 + ((seed >> 3) % 40) / 22;
      const y = -0.9 + ((seed >> 7) % 100) / 62;
      const pos = new THREE.Vector3(
        Math.cos(angle) * radius,
        y,
        Math.sin(angle) * radius,
      );

      const color = new THREE.Color(STATE_COLOR[node.state]);
      const mat = new THREE.MeshStandardMaterial({
        color: 0x0c141d,
        emissive: color,
        emissiveIntensity: node.state === "online" ? 0.85 : 0.5,
        metalness: 0.4,
        roughness: 0.4,
        flatShading: true,
      });
      const mesh = new THREE.Mesh(octa.clone(), mat);
      mesh.position.copy(pos);
      mesh.userData.uid = node.uid;
      mesh.userData.baseScale = 1;
      this.deviceGroup.add(mesh);
      this.meshes.push(mesh);

      const wire = new THREE.Mesh(
        wireGeo.clone(),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: node.state === "isolated" ? 0.55 : 0.32,
          wireframe: true,
        }),
      );
      wire.position.copy(pos);
      wire.userData.uid = node.uid;
      this.deviceGroup.add(wire);
      mesh.userData.wire = wire;

      const halo = new THREE.Mesh(
        haloGeo.clone(),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.3,
        }),
      );
      halo.position.copy(pos);
      halo.rotation.x = Math.PI / 2;
      this.deviceGroup.add(halo);
      mesh.userData.halo = halo;

      // link: gateway → node with a raised midpoint
      const start = new THREE.Vector3(0, 0.15, 0);
      const mid = start.clone().lerp(pos, 0.5);
      mid.y += 1.15;
      const curve = new THREE.QuadraticBezierCurve3(start, mid, pos);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(56));
      const lineMat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: node.state === "isolated" ? 0.16 : 0.32,
      });
      const line = new THREE.Line(lineGeo, lineMat);
      this.linkGroup.add(line);

      // packets only flow where traffic is plausible
      let packet: THREE.Mesh | null = null;
      if (node.state === "online" || node.state === "recovering") {
        packet = new THREE.Mesh(
          packetGeo.clone(),
          new THREE.MeshBasicMaterial({
            color: node.state === "recovering" ? 0x7b6cff : 0x9ff6ff,
            transparent: true,
            opacity: 0.95,
          }),
        );
        this.linkGroup.add(packet);
      }

      this.links.push({
        curve,
        packet,
        line,
        speed: 0.16 + ((seed >> 5) % 60) / 340,
        offset: ((seed >> 11) % 100) / 100,
      });
    });

    this.applyEmphasis();
  }

  /** Hover / selection emphasis — reticle scale + emissive boost. */
  private applyEmphasis() {
    for (const mesh of this.meshes) {
      const uid = String(mesh.userData.uid);
      const wire = mesh.userData.wire as THREE.Mesh | undefined;
      const halo = mesh.userData.halo as THREE.Mesh | undefined;
      const isSel = this.selected === uid;
      const isHov = this.hovered === uid;
      const target = isSel ? 1.7 : isHov ? 1.35 : 1;
      mesh.scale.setScalar(target);
      if (wire) wire.scale.setScalar(target);
      if (halo) {
        halo.scale.setScalar(isSel ? 1.5 : isHov ? 1.2 : 1);
        (halo.material as THREE.MeshBasicMaterial).opacity = isSel ? 0.85 : 0.3;
      }
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = isSel ? 1.7 : isHov ? 1.3 : 0.8;
    }
  }

  /* ------------------------------------------------------------ events */

  private bindEvents() {
    const el = this.renderer.domElement;

    el.addEventListener("pointermove", (e) => {
      const rect = el.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (this.dragging) {
        const dx = e.clientX - this.lastX;
        const dy = e.clientY - this.lastY;
        this.moved += Math.abs(dx) + Math.abs(dy);
        this.tTheta -= dx * 0.006;
        this.tPhi = Math.min(1.55, Math.max(0.35, this.tPhi - dy * 0.005));
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        this.autoRotate = false;
        el.style.cursor = "grabbing";
      } else {
        this.pick();
      }
    });

    el.addEventListener("pointerdown", (e) => {
      this.dragging = true;
      this.moved = 0;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      el.setPointerCapture?.(e.pointerId);
      el.style.cursor = "grabbing";
    });

    el.addEventListener("pointerup", (e) => {
      this.dragging = false;
      el.style.cursor = "grab";
      if (this.moved < 6) {
        this.pick();
        this.cb.onSelect(this.hovered);
      }
      el.releasePointerCapture?.(e.pointerId);
    });

    el.addEventListener("pointerleave", () => {
      this.dragging = false;
      this.pointer.set(-2, -2);
      if (this.hovered) {
        this.hovered = null;
        this.applyEmphasis();
        this.cb.onHover(null);
      }
    });

    el.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.tRadius = Math.min(22, Math.max(7, this.tRadius + e.deltaY * 0.012));
        this.autoRotate = false;
      },
      { passive: false },
    );
  }

  private pick() {
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.meshes, false);
    const uid = hits.length ? String(hits[0].object.userData.uid) : null;
    if (uid !== this.hovered) {
      this.hovered = uid;
      this.applyEmphasis();
      const el = this.renderer.domElement;
      const rect = el.getBoundingClientRect();
      if (uid) {
        const node = this.nodes.find((n) => n.uid === uid);
        const screen = hits[0].point.clone().project(this.camera);
        this.cb.onHover({
          uid,
          x: rect.left + ((screen.x + 1) / 2) * rect.width,
          y: rect.top + ((1 - screen.y) / 2) * rect.height,
          ...(node ? {} : {}),
        });
      } else {
        this.cb.onHover(null);
      }
      if (!this.reduced) this.renderOnce();
    }
  }

  private observeResize() {
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.container);
  }

  private resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.reduced) this.renderOnce();
  }

  private updateCamera() {
    const s = Math.sin(this.phi);
    this.camera.position.set(
      this.radius * s * Math.sin(this.theta),
      this.radius * Math.cos(this.phi) + 1.4,
      this.radius * s * Math.cos(this.theta),
    );
    this.camera.lookAt(0, 0, 0);
  }

  private startLoop() {
    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
      } else if (!this.disposed && !this.raf && !this.reduced) {
        this.clock.getDelta();
        this.raf = requestAnimationFrame(this.tick);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    if (this.reduced) {
      this.renderOnce();
      this.raf = 0;
    } else {
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  private tick = () => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;

    if (this.autoRotate) this.tTheta += dt * 0.055;

    this.theta += (this.tTheta - this.theta) * 0.075;
    this.phi += (this.tPhi - this.phi) * 0.075;
    this.radius += (this.tRadius - this.radius) * 0.08;
    this.updateCamera();

    if (this.ringA) this.ringA.rotation.z += dt * 0.5;
    if (this.ringB) this.ringB.rotation.z -= dt * 0.32;
    this.gateway.rotation.y += dt * 0.12;
    if (this.particleField) this.particleField.rotation.y += dt * 0.014;

    for (const link of this.links) {
      if (!link.packet) continue;
      const t = (this.elapsed * link.speed + link.offset) % 1;
      link.packet.position.copy(link.curve.getPoint(t));
      const mat = link.packet.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.35 + Math.sin(t * Math.PI) * 0.6;
    }

    for (const mesh of this.meshes) {
      mesh.rotation.y += dt * 0.4;
      const wire = mesh.userData.wire as THREE.Mesh | undefined;
      if (wire) wire.rotation.y -= dt * 0.25;
    }

    this.pick();
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.tick);
  };

  private renderOnce() {
    this.updateCamera();
    this.renderer.render(this.scene, this.camera);
  }

  /* ------------------------------------------------------------ teardown */

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ro?.disconnect();

    this.disposeGroup(this.deviceGroup);
    this.disposeGroup(this.linkGroup);
    this.disposeGroup(this.gateway);

    const free = (obj?: THREE.Object3D | null) => {
      if (!obj) return;
      obj.traverse((child) => {
        const c = child as THREE.Mesh;
        c.geometry?.dispose?.();
        const mat = c.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat?.dispose?.();
      });
      this.scene.remove(obj);
    };
    free(this.graticule);
    free(this.particleField);

    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
