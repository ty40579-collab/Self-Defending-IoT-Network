/**
 * pages/CommandCentre.tsx — module 01
 * The plot: a live 3D network stage with edge-anchored HUD
 * readouts, then the operational summary grid.
 */

import { useMemo, useState } from "react";
import { NetworkCanvas } from "@/components/NetworkCanvas";
import { Body } from "@/components/PageHeader";
import { BarList, SeverityBars, Sparkline } from "@/components/charts";
import { Chip, Dot, ErrorState, Field, LoadingBlock, Panel, SourceBadge, Stat } from "@/components/ui";
import { useResource } from "@/core/useResource";
import { useApp } from "@/core/store";
import {
  fetchDashboard,
  fetchDevices,
  fetchEvents,
  fetchHealth,
  fetchIntelligenceSummary,
  fetchProtectionStatus,
  type DeviceRec,
} from "@/core/api";
import {
  DEMO_DASHBOARD,
  DEMO_DEVICES,
  DEMO_HEALTH,
  DEMO_INTELLIGENCE,
  DEMO_THREATS,
} from "@/data/sample";
import {
  HEALTH_COLOR,
  HEALTH_LABEL,
  STATE_COLOR,
  STATE_LABEL,
  formatTime,
  int,
  orDash,
  relative,
  type HealthState,
} from "@/core/format";
import type { SceneNode } from "@/three/NetworkScene";
import type { Severity } from "@/core/format";
import heroPlate from "@/assets/hero-hall.jpg";

function countsOf(devices: DeviceRec[]) {
  const by = (s: string) => devices.filter((d) => d.state === s).length;
  return {
    registered: devices.length,
    active: by("online"),
    inactive: by("inactive"),
    isolated: by("isolated"),
    recovering: by("recovering"),
    unknown: by("unknown"),
  };
}

export default function CommandCentre() {
  const dash = useResource(fetchDashboard, DEMO_DASHBOARD, [], 10_000);
  const devices = useResource(fetchDevices, DEMO_DEVICES, [], 10_000);
  const health = useResource(fetchHealth, DEMO_HEALTH, [], 30_000);
  const intel = useResource(fetchIntelligenceSummary, DEMO_INTELLIGENCE, [], 15_000);
  const { operatorTokenSet } = useApp();
  const prot = useResource(fetchProtectionStatus, DEMO_DASHBOARD.protection, [operatorTokenSet], 30_000);
  const events = useResource((signal) => fetchEvents({ limit: 12 }, signal), DEMO_DASHBOARD.recent_events, [], 15_000);
  const [selected, setSelected] = useState<string | null>(null);

  const isDemo = dash.isDemo || devices.isDemo;
  const deviceList = devices.data ?? [];
  const counts = useMemo(() => {
    const d = (dash.data as Record<string, unknown>)?.counts as
      | Record<string, number>
      | undefined;
    if (d && typeof d.registered === "number") {
      return {
        registered: d.registered,
        active: d.active ?? 0,
        inactive: d.inactive ?? 0,
        isolated: d.isolated ?? 0,
        recovering: d.recovering ?? 0,
        unknown: d.unknown ?? 0,
      };
    }
    return countsOf(deviceList);
  }, [dash.data, deviceList]);

  const nodes: SceneNode[] = useMemo(
    () =>
      deviceList.map((d) => ({
        uid: d.uid,
        label: d.name ?? d.uid,
        state: d.state,
      })),
    [deviceList],
  );

  const sel = deviceList.find((d) => d.uid === selected) ?? null;
  const intelRaw = (intel.data as Record<string, any>) ?? {};
  const threatSummary = intelRaw;
  const severityCounts: Partial<Record<Severity, number>> =
    threatSummary?.anomalies_by_severity ??
    (intel.isDemo ? DEMO_DASHBOARD.threat_summary.by_severity : {});
  const recentEvents = events.data ?? [];

  const activity: number[] | null =
    (dash.data as Record<string, any>)?.activity ?? (isDemo ? DEMO_DASHBOARD.activity : null);

  const components = health.data?.components ?? [];
  const overall: HealthState = health.data?.overall ?? "unknown";

  const protectionRaw = (prot.data as Record<string, any>)?.raw ?? {};

  return (
    <>
      {/* ================= 3D STAGE ================= */}
      <section className="stage relative">
        <div className="relative h-[clamp(400px,62vh,640px)]">
          {/* material layer: dark equipment hall, kept far back */}
          <img
            src={heroPlate}
            alt=""
            aria-hidden
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.34] [mask-image:radial-gradient(75%_75%_at_50%_45%,black,transparent)]"
          />
          <div
            className="graticule pointer-events-none absolute inset-0 opacity-45"
            aria-hidden
          />
          <NetworkCanvas
            nodes={nodes}
            selected={selected}
            onSelect={setSelected}
            height="100%"
          />

          {/* edge-anchored readouts */}
          <div className="pointer-events-none absolute left-4 top-4 z-10 hidden sm:block">
            <div className="flex items-center gap-2">
              <span className="idx">plot / network</span>
              <SourceBadge isDemo={isDemo} />
            </div>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-faint">
              gateway coordinator · mqtt fabric
            </p>
          </div>

          <div className="pointer-events-none absolute right-4 top-4 z-10 hidden gap-6 text-right md:flex">
            <div>
              <p className="label">registered</p>
              <p className="kpi-value mt-1 text-[34px] text-ink">{int(counts.registered)}</p>
            </div>
            <div>
              <p className="label">active</p>
              <p className="kpi-value mt-1 text-[34px] text-emerald">{int(counts.active)}</p>
            </div>
            <div>
              <p className="label">isolated</p>
              <p className="kpi-value mt-1 text-[34px] text-red">{int(counts.isolated)}</p>
            </div>
            <div>
              <p className="label">recovering</p>
              <p className="kpi-value mt-1 text-[34px] text-violet">
                {int(counts.recovering)}
              </p>
            </div>
          </div>

          {/* selected device readout */}
          {sel && (
            <div className="pointer-events-auto absolute bottom-4 left-1/2 z-20 w-[min(560px,calc(100%_-_2rem))] -translate-x-1/2">
              <div className="panel ticked bg-panel/95 backdrop-blur-md">
                <header className="flex items-center justify-between border-b border-line px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Dot color={STATE_COLOR[sel.state]} pulse={sel.state === "online"} />
                    <span className="truncate font-display text-[12px] font-bold uppercase tracking-[0.12em]">
                      {sel.name ?? sel.uid}
                    </span>
                  </div>
                  <span
                    className="chip shrink-0"
                    style={{
                      color: STATE_COLOR[sel.state],
                      borderColor: `${STATE_COLOR[sel.state]}66`,
                    }}
                  >
                    {STATE_LABEL[sel.state]}
                  </span>
                </header>
                <div className="grid grid-cols-2 gap-x-5 px-3 py-1 sm:grid-cols-3">
                  <Field k="Device UID" v={<span className="text-[11.5px]">{sel.uid}</span>} />
                  <Field k="Type" v={orDash(sel.type)} />
                  <Field k="Last seen" v={relative(sel.lastSeen)} />
                </div>
                <footer className="flex items-center justify-between gap-2 border-t border-line px-3 py-2">
                  <span className="label">
                    {sel.ip ? `addr ${sel.ip}` : "address not reported"}
                  </span>
                  <span className="flex gap-2">
                    <a className="btn btn-ghost !py-1.5" href={`#/monitoring?uid=${encodeURIComponent(sel.uid)}`}>
                      inspect
                    </a>
                    <button className="btn !py-1.5" onClick={() => setSelected(null)}>
                      clear
                    </button>
                  </span>
                </footer>
              </div>
            </div>
          )}
        </div>

        {/* mobile counters strip */}
        <div className="grid grid-cols-4 border-t border-line bg-abyss md:hidden">
          {[
            ["active", counts.active, "text-emerald"],
            ["inactive", counts.inactive, "text-faint"],
            ["isolated", counts.isolated, "text-red"],
            ["recovering", counts.recovering, "text-violet"],
          ].map(([k, v, c]) => (
            <div key={k as string} className="border-r border-line px-2 py-2.5 text-center last:border-0">
              <p className="label">{k as string}</p>
              <p className={`kpi-value mt-1 text-[20px] ${c as string}`}>{int(v as number)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ================= EVENT TICKER ================= */}
      {recentEvents.length > 0 && (
        <div
          className="overflow-hidden border-b border-line bg-abyss py-2"
          aria-hidden="true"
        >
          <div className="ticker-track flex w-max gap-10 whitespace-nowrap">
            {[...recentEvents, ...recentEvents].map((e: any, i: number) => (
              <span
                key={i}
                className="flex items-center gap-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint"
              >
                <span className="text-cyan">{formatTime(e.ts ?? e.timestamp)}</span>
                <span className="text-dim">{orDash(e.type)}</span>
                <span>{orDash(e.device_uid ?? e.deviceUid)}</span>
                <span className="text-[#2b3c50]">◆</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* ================= SUMMARY GRID ================= */}
      <Body>
        {dash.status === "error" && (
          <ErrorState
            message={dash.error?.message}
            onRetry={dash.refetch}
            hint="No demonstration dataset is attached to this route."
          />
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* 01 network health */}
          <Panel
            idx="01"
            title="Network health"
            className="lg:col-span-4"
            right={<SourceBadge isDemo={isDemo} />}
          >
            <div className="grid grid-cols-2 gap-x-5 gap-y-4">
              <Stat label="Registered" value={int(counts.registered)} idx="a" />
              <Stat label="Active" value={int(counts.active)} tone="emerald" idx="b" />
              <Stat label="Inactive" value={int(counts.inactive)} tone="faint" idx="c" />
              <Stat label="Isolated" value={int(counts.isolated)} tone="red" idx="d" />
              <Stat label="Recovering" value={int(counts.recovering)} tone="violet" idx="e" />
              <Stat
                label="Unknown state"
                value={int(counts.unknown ?? 0)}
                tone="amber"
                sub="not reported"
                idx="f"
              />
            </div>
            <div className="mt-4 border-t border-line pt-3">
              <Field
                k="System state"
                v={
                  <span className="flex items-center justify-end gap-2">
                    <Dot color={HEALTH_COLOR[overall]} />
                    {HEALTH_LABEL[overall]}
                  </span>
                }
              />
              <Field
                k="Backend checked"
                v={relative(health.data?.checkedAt)}
              />
            </div>
          </Panel>

          {/* 02 threat summary */}
          <Panel
            idx="02"
            title="Threat summary"
            className="lg:col-span-4"
            right={<SourceBadge isDemo={intel.isDemo} />}
          >
            <div className="mb-3 flex items-end gap-6">
              <div>
                <p className="label">detected anomalies</p>
                <p
                  className={`kpi-value mt-1 text-[34px] ${
                    (threatSummary?.anomalies ?? 0) > 0 ? "text-amber" : "text-emerald"
                  }`}
                >
                  {int(threatSummary?.anomalies ?? (intel.isDemo ? DEMO_DASHBOARD.threat_summary.open : 0))}
                </p>
              </div>
              <div>
                <p className="label">total detected</p>
                <p className="kpi-value mt-1 text-[34px] text-ink">
                  {int(threatSummary?.assessments ?? (intel.isDemo ? DEMO_THREATS.length : 0))}
                </p>
              </div>
            </div>
            <SeverityBars counts={severityCounts} />
            <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
              <Chip tone="info" title="Detection techniques reported by the backend">
                methods: Isolation Forest + MAD
              </Chip>
              <Chip tone="muted">window: backend defined</Chip>
            </div>
          </Panel>

          {/* 03 activity */}
          <Panel
            idx="03"
            title="Network activity"
            className="lg:col-span-4"
            right={<SourceBadge isDemo={isDemo} />}
          >
            <Sparkline
              values={activity}
              label={
                (dash.data as Record<string, any>)?.activity_label ??
                "telemetry messages / window"
              }
              color="#38e1e8"
            />
            <p className="mt-3 border-t border-line pt-3 text-[11.5px] leading-relaxed text-faint">
              Counts are MQTT telemetry messages accepted by the collector — not bytes and not
              packets. The backend reports this series; when it does not, the panel states so.
            </p>
          </Panel>

          {/* 04 recent events */}
          <Panel
            idx="04"
            title="Recent security events"
            className="lg:col-span-7"
            right={
              <a className="btn btn-ghost !py-1.5" href="#/events">
                open console
              </a>
            }
          >
            {recentEvents.length === 0 ? (
              <LoadingBlock rows={3} />
            ) : (
              <ul className="divide-y divide-line">
                {recentEvents.slice(0, 7).map((e: any, i: number) => (
                  <li key={e.id ?? i} className="flex items-start gap-3 py-2.5">
                    <span className="num shrink-0 text-[11px] text-faint">
                      {formatTime(e.ts ?? e.timestamp)}
                    </span>
                    <span
                      className="mt-1.5 h-1.5 w-1.5 shrink-0"
                      style={{
                        background:
                          e.severity === "critical"
                            ? "#ff5a5a"
                            : e.severity === "high"
                              ? "#f5b544"
                              : e.severity === "medium"
                                ? "#8fb6ff"
                                : "#38e1e8",
                      }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-mono text-[11px] uppercase tracking-[0.1em] text-cyan">
                        {orDash(e.type)}
                      </span>
                      <span className="block break-words text-[12.5px] text-dim">
                        {orDash(e.message ?? e.description)}
                      </span>
                    </span>
                    <span className="num hidden shrink-0 text-[11px] text-faint sm:block">
                      {orDash(e.device_uid ?? e.deviceUid)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          {/* 05 backend health */}
          <Panel
            idx="05"
            title="Backend health"
            className="lg:col-span-5"
            right={<SourceBadge isDemo={health.isDemo} />}
          >
            <ul className="space-y-2.5">
              {components.map((c) => (
                <li key={c.key} className="flex items-center gap-3">
                  <Dot color={HEALTH_COLOR[c.status]} pulse={c.status === "healthy"} />
                  <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink">
                    {c.label}
                  </span>
                  {!c.reported && (
                    <Chip tone="muted" title="Component not mentioned in the health payload">
                      not reported
                    </Chip>
                  )}
                  <span className="num text-[11px] text-faint">
                    {c.latencyMs != null ? `${c.latencyMs} ms` : "—"}
                  </span>
                  <span
                    className="w-[68px] text-right font-mono text-[10px] uppercase tracking-[0.12em]"
                    style={{ color: HEALTH_COLOR[c.status] }}
                  >
                    {HEALTH_LABEL[c.status]}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 border-t border-line pt-3 text-[11.5px] text-faint">
              Components absent from the payload are shown as unknown, never as healthy.
            </p>
          </Panel>

          {/* 06 subsystems */}
          <Panel
            idx="06"
            title="Intelligence & protection subsystems"
            className="lg:col-span-12"
            right={<SourceBadge isDemo={intel.isDemo || prot.isDemo} />}
          >
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <p className="label mb-2">intelligence</p>
                <BarList
                  rows={[
                    {
                      key: "b",
                      label: "Devices with a baseline",
                      value: intelRaw?.trained_baselines != null ? Number(intelRaw.trained_baselines) : (intel.isDemo ? Number(DEMO_INTELLIGENCE.summary.baselined) : null),
                      color: "#38e1e8",
                    },
                    {
                      key: "t",
                      label: "Threat records",
                      value: intelRaw?.assessments != null ? Number(intelRaw.assessments) : (intel.isDemo ? DEMO_THREATS.length : null),
                      color: "#f5b544",
                    },
                    {
                      key: "s",
                      label: "Samples per fit",
                      value: isDemo ? Number(DEMO_INTELLIGENCE.summary.window_samples) : null,
                      color: "#8fb6ff",
                    },
                  ]}
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  <Chip tone="info">
                    contamination {orDash(intelRaw?.if_contamination)}
                  </Chip>
                  <Chip tone="info">MAD threshold {isDemo ? "4.0" : "4.0 MAD"}</Chip>
                </div>
              </div>
              <div>
                <p className="label mb-2">protection</p>
                <div className="space-y-0">
                  <Field
                    k="Subsystem status"
                    v={orDash((prot.data as Record<string, any>)?.status)}
                  />
                  <Field
                    k="Devices isolated"
                    v={int((prot.data as Record<string, any>)?.isolatedCount)}
                  />
                  <Field
                    k="Firewall rules active"
                    v={orDash((prot.data as Record<string, any>)?.ruleCount)}
                  />
                  <Field
                    k="Firewall state"
                    v={orDash((prot.data as Record<string, any>)?.firewall)}
                  />
                  <Field k="Last enforcement check" v={relative((prot.data as Record<string, any>)?.checkedAt)} />
                </div>
                <p className="mt-2 text-[11.5px] text-faint">
                  Isolation and release are operator-triggered only; the frontend never fires them
                  on its own. Raw payload:{" "}
                  <span className="num text-[11px] text-dim">
                    {Object.keys(protectionRaw).length} keys
                  </span>
                </p>
              </div>
            </div>
          </Panel>
        </div>
      </Body>
    </>
  );
}
