/**
 * components/Shell.tsx
 * ------------------------------------------------------------
 * Application chrome: instrument rail (01–10), top command bar,
 * connection state, simulation switch, mobile drawer, toasts.
 */

import { useEffect, useState, type ReactNode } from "react";
import {
  BrainCircuit,
  Cpu,
  Database,
  HeartPulse,
  LayoutDashboard,
  Menu,
  Radar,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldOff,
  Terminal,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { APP, PAGES, type PageId } from "@/core/config";
import { useApp } from "@/core/store";
import { Toasts } from "./ui";

const ICONS: Record<PageId, ReactNode> = {
  command: <LayoutDashboard size={15} strokeWidth={1.6} />,
  monitoring: <Radar size={15} strokeWidth={1.6} />,
  threats: <ShieldAlert size={15} strokeWidth={1.6} />,
  devices: <Cpu size={15} strokeWidth={1.6} />,
  defence: <ShieldOff size={15} strokeWidth={1.6} />,
  recovery: <RotateCcw size={15} strokeWidth={1.6} />,
  events: <Terminal size={15} strokeWidth={1.6} />,
  health: <HeartPulse size={15} strokeWidth={1.6} />,
  intelligence: <BrainCircuit size={15} strokeWidth={1.6} />,
  dataset: <Database size={15} strokeWidth={1.6} />,
};

/** Project mark — hexagonal plot plate with a shield cut. */
export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M24 2.5 43.5 13.6v22.2L24 46.9 4.5 35.8V13.6L24 2.5Z"
        stroke="#38e1e8"
        strokeWidth="1.6"
        fill="rgba(56,225,232,0.06)"
      />
      <path
        d="M24 10.5 35 16.4v11.9c0 6.4-4.6 9.9-11 12.2-6.4-2.3-11-5.8-11-12.2V16.4L24 10.5Z"
        stroke="#8fb6ff"
        strokeWidth="1.3"
        fill="rgba(143,182,255,0.05)"
      />
      <path
        d="M18.5 24.4l4 4 7.2-8"
        stroke="#38e1e8"
        strokeWidth="2"
        strokeLinecap="square"
      />
      <circle cx="24" cy="6.6" r="1.7" fill="#38e1e8" />
      <circle cx="8.4" cy="37.6" r="1.4" fill="#7b6cff" />
      <circle cx="39.6" cy="37.6" r="1.4" fill="#ff4d8f" />
    </svg>
  );
}

function Clock() {
  const [t, setT] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setT(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <span className="num hidden text-[11.5px] tracking-[0.1em] text-dim xl:inline">
      {t.toISOString().slice(11, 19)} UTC
    </span>
  );
}

function ConnectionPill() {
  const { backend, backendBase, lastCheck, recheck } = useApp();
  const label =
    backend === "online"
      ? "Backend online"
      : backend === "offline"
        ? "Backend offline"
        : "Probing…";
  const tone =
    backend === "online"
      ? "text-emerald border-emerald/45"
      : backend === "offline"
        ? "text-red border-red/45"
        : "text-amber border-amber/45";
  return (
    <button
      onClick={recheck}
      className={`flex items-center gap-2 border bg-abyss px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] transition hover:border-cyan/60 ${tone}`}
      title={`API base: ${backendBase}${
        lastCheck ? ` · last probe ${new Date(lastCheck).toLocaleTimeString()}` : ""
      } — click to re-probe`}
    >
      {backend === "offline" ? <WifiOff size={12} /> : <Wifi size={12} />}
      <span className="hidden sm:inline">{label}</span>
      <span className="sm:hidden">{backend === "online" ? "ON" : backend === "offline" ? "OFF" : "…"}</span>
    </button>
  );
}

function SimSwitch() {
  const { simulation, setSimulation } = useApp();
  return (
    <button
      onClick={() => setSimulation(!simulation)}
      aria-pressed={simulation}
      title="Simulation mode: local protection actions are recorded as SIMULATED, never as backend-confirmed."
      className={`flex items-center gap-2 border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] transition ${
        simulation
          ? "border-violet/60 bg-violet/15 text-violet"
          : "border-line bg-abyss text-faint hover:text-dim"
      }`}
    >
      <span
        className={`dot ${simulation ? "" : ""}`}
        style={{ background: simulation ? "#7b6cff" : "#3f5165" }}
      />
      Sim {simulation ? "on" : "off"}
    </button>
  );
}

function RailNav({
  pageId,
  onNavigate,
}: {
  pageId: PageId;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Primary" className="flex flex-col py-3">
      {PAGES.map((p) => {
        const active = p.id === pageId;
        return (
          <a
            key={p.id}
            href={p.path}
            data-active={active}
            onClick={onNavigate}
            className="rail-link"
            aria-current={active ? "page" : undefined}
          >
            <span className="rail-idx">{p.idx}</span>
            <span className="flex h-5 w-5 items-center justify-center text-cyan/85">
              {ICONS[p.id]}
            </span>
            <span className="truncate">{p.label}</span>
          </a>
        );
      })}
    </nav>
  );
}

export function Shell({
  pageId,
  children,
}: {
  pageId: PageId;
  children: ReactNode;
}) {
  const { backend, simulation, recheck, operatorTokenSet, updateOperatorToken } = useApp();
  const [drawer, setDrawer] = useState(false);
  const [tokenOpen, setTokenOpen] = useState(false);
  const [tokenDraft, setTokenDraft] = useState("");
  const page = PAGES.find((p) => p.id === pageId)!;

  useEffect(() => {
    setDrawer(false);
  }, [pageId]);

  return (
    <div className="flex min-h-screen bg-void">
      {/* ---------------- instrument rail ---------------- */}
      <aside className="rail fixed inset-y-0 left-0 z-40 hidden lg:flex lg:flex-col">
        <a
          href="#/"
          className="flex items-center gap-3 border-b border-line px-4 py-4"
          aria-label="Self-Defending IoT Network home"
        >
          <BrandMark />
          <span className="min-w-0">
            <span className="block font-display text-[13px] font-extrabold uppercase leading-none tracking-[0.06em] text-ink">
              Self-Defending
            </span>
            <span className="mt-1 block font-mono text-[9.5px] uppercase tracking-[0.3em] text-cyan">
              IoT Network
            </span>
          </span>
        </a>

        <div className="border-b border-line px-4 py-2.5">
          <span className="label">navigation · 10 modules</span>
        </div>

        <div className="flex-1 overflow-y-auto">
          <RailNav pageId={pageId} />
        </div>

        <div className="flex items-end justify-between gap-2 border-t border-line px-4 py-4">
          <div>
            <p className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-faint">
              build {APP.version}
            </p>
            <p className="mt-1 font-mono text-[9.5px] uppercase tracking-[0.18em] text-faint">
              {APP.shortName}
            </p>
          </div>
          <span className="wordmark h-24">Plot Table</span>
        </div>
      </aside>

      {/* ---------------- main column ---------------- */}
      <div className="main-col flex w-full flex-col lg:ml-[var(--rail-w)]">
        <header className="sticky top-0 z-30 border-b border-line bg-void/92 backdrop-blur-md">
          <div className="flex items-center gap-3 px-4 py-2.5 sm:px-6">
            <button
              className="btn btn-ghost !px-2.5 !py-2 lg:hidden"
              onClick={() => setDrawer(true)}
              aria-label="Open navigation"
            >
              <Menu size={16} />
            </button>

            <div className="flex min-w-0 items-baseline gap-2.5">
              <span className="idx shrink-0">{page.idx}</span>
              <h1 className="truncate font-display text-[13px] font-extrabold uppercase tracking-[0.14em] text-ink">
                {page.label}
              </h1>
              <span className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-faint md:inline">
                / {APP.shortName}
              </span>
            </div>

            <div className="ml-auto flex items-center gap-2">
              <Clock />
              <button
                className={`border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] ${operatorTokenSet ? "border-emerald/45 text-emerald" : "border-amber/45 text-amber"}`}
                onClick={() => setTokenOpen((v) => !v)}
                title="Protection API bearer token is held in this tab's memory only"
              >
                {operatorTokenSet ? "Operator key set" : "Operator key"}
              </button>
              <SimSwitch />
              <ConnectionPill />
              <button
                className="btn btn-ghost !px-2.5 !py-2"
                onClick={recheck}
                aria-label="Refresh backend status"
                title="Re-probe /api/health"
              >
                <RefreshCw size={14} />
              </button>
            </div>
          </div>

          {tokenOpen && (
            <form
              className="flex flex-wrap items-center gap-2 border-t border-line bg-panel px-4 py-2 sm:px-6"
              onSubmit={(e) => { e.preventDefault(); updateOperatorToken(tokenDraft); setTokenDraft(""); setTokenOpen(false); }}
            >
              <label htmlFor="operator-token" className="source-strip text-faint">Bearer token · tab memory only</label>
              <input id="operator-token" type="password" autoComplete="off" value={tokenDraft} onChange={(e) => setTokenDraft(e.target.value)} placeholder="Paste IOT_ENFORCEMENT_API_TOKEN" className="input min-w-[220px] max-w-[420px] flex-1" />
              <button className="btn btn-primary" type="submit">Set key</button>
              <button className="btn btn-ghost" type="button" onClick={() => { updateOperatorToken(""); setTokenDraft(""); setTokenOpen(false); }}>Clear</button>
              <span className="source-strip text-faint">Never saved to local storage or sent except to protected API routes.</span>
            </form>
          )}

          {backend === "offline" && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-amber/30 bg-amber/[0.07] px-4 py-2 sm:px-6">
              <span className="source-strip text-amber">
                Backend unreachable — demonstration dataset shown
              </span>
              <span className="source-strip text-faint">
                protection actions cannot be confirmed while disconnected
              </span>
              <button
                className="ml-auto font-mono text-[10px] uppercase tracking-[0.14em] text-cyan underline underline-offset-4 hover:text-ink"
                onClick={recheck}
              >
                retry
              </button>
            </div>
          )}
        </header>

        <main id="main" className="flex-1">
          <div key={pageId} className="rise">
            {children}
          </div>
        </main>

        <footer className="border-t border-line px-4 py-5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint">
              {APP.name} · {APP.subsystem}
            </p>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint">
              {simulation ? "simulation mode enabled" : "no automatic isolation · backend-confirmed actions only"}
            </p>
          </div>
        </footer>
      </div>

      {/* ---------------- mobile drawer ---------------- */}
      {drawer && (
        <div
          className="fixed inset-0 z-50 bg-void/85 backdrop-blur-sm lg:hidden"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDrawer(false);
          }}
        >
          <div className="rail slide-in flex h-full w-[278px] flex-col">
            <div className="flex items-center justify-between border-b border-line px-4 py-4">
              <div className="flex items-center gap-3">
                <BrandMark size={26} />
                <span className="font-display text-[12px] font-extrabold uppercase tracking-[0.1em]">
                  SDN-IOT
                </span>
              </div>
              <button
                className="btn btn-ghost !px-2 !py-1"
                onClick={() => setDrawer(false)}
                aria-label="Close navigation"
              >
                <X size={15} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <RailNav pageId={pageId} onNavigate={() => setDrawer(false)} />
            </div>
            <div className="border-t border-line px-4 py-4">
              <p className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-faint">
                build {APP.version}
              </p>
            </div>
          </div>
        </div>
      )}

      <Toasts />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:border focus:border-cyan focus:bg-void focus:px-3 focus:py-2 focus:font-mono focus:text-[11px] focus:uppercase focus:tracking-[0.14em]"
      >
        Skip to content
      </a>
    </div>
  );
}
