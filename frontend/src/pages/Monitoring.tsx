/**
 * pages/Monitoring.tsx — module 02
 * Live network monitoring: interactive topology, per-device
 * telemetry readouts, connection state and recent activity.
 */

import { useMemo, useState } from "react";
import { Search, Radar as RadarIcon } from "lucide-react";
import { NetworkCanvas } from "@/components/NetworkCanvas";
import { Body, PageHeader } from "@/components/PageHeader";
import { Sparkline } from "@/components/charts";
import {
  Chip,
  Dot,
  EmptyState,
  Field,
  LoadingBlock,
  Panel,
  SourceBadge,
  Stat,
} from "@/components/ui";
import { useResource } from "@/core/useResource";
import {
  fetchDevices,
  fetchEvents,
  fetchMonitoringDevice,
  fetchMonitoringSummary,
  type ApiResult,
} from "@/core/api";
import { DEMO_DEVICES, DEMO_EVENTS, DEMO_MONITORING } from "@/data/sample";
import {
  STATE_COLOR,
  STATE_LABEL,
  formatTime,
  int,
  orDash,
  relative,
} from "@/core/format";
import type { SceneNode } from "@/three/NetworkScene";

function uidFromHash(): string | null {
  const m = window.location.hash.match(/[?&]uid=([^&]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

const STATES = ["all", "online", "inactive", "isolated", "recovering", "unknown"] as const;

export default function Monitoring() {
  const [selected, setSelected] = useState<string | null>(() => uidFromHash());
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState<(typeof STATES)[number]>("all");

  const devices = useResource(fetchDevices, DEMO_DEVICES, []);
  const summary = useResource(fetchMonitoringSummary, DEMO_MONITORING.summary, []);
  const events = useResource((signal) => fetchEvents({}, signal), DEMO_EVENTS, []);

  const detail = useResource<Record<string, any>>(
    async (signal) => {
      if (!selected) {
        return { ok: true, data: {}, status: 0, route: "(no device selected)" } as ApiResult<
          Record<string, any>
        >;
      }
      return fetchMonitoringDevice(selected, signal);
    },
    selected ? ((DEMO_MONITORING.devices[selected] ?? null) as Record<string, any> | null) : null,
    [selected],
  );

  const list = devices.data ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return list.filter((d) => {
      const matchesQ =
        !q ||
        d.uid.toLowerCase().includes(q) ||
        (d.name ?? "").toLowerCase().includes(q) ||
        (d.type ?? "").toLowerCase().includes(q);
      const matchesS = stateFilter === "all" || d.state === stateFilter;
      return matchesQ && matchesS;
    });
  }, [list, query, stateFilter]);

  const nodes: SceneNode[] = useMemo(
    () =>
      list.map((d) => ({
        uid: d.uid,
        label: d.name ?? d.uid,
        state: d.state,
      })),
    [list],
  );

  const sel = list.find((d) => d.uid === selected) ?? null;
  const detailData = (detail.data ?? {}) as Record<string, any>;
  const deviceEvents = selected
    ? (events.data ?? []).filter((e) => e.deviceUid === selected)
    : [];

  const s = (summary.data ?? {}) as Record<string, any>;

  return (
    <>
      <PageHeader
        idx="02"
        kicker="live network monitoring"
        title="Every node, every link, one plot"
        description="Select a device in the list or click a node in the 3D topology to open its monitoring record: connection state, last contact and the telemetry fields the backend actually reports."
        actions={
          <>
            <SourceBadge isDemo={devices.isDemo} />
            <span className="source-strip text-faint">
              {filtered.length} of {list.length} nodes shown
            </span>
          </>
        }
      />

      <Body>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* topology */}
          <Panel
            idx="01"
            title="Network topology"
            className="lg:col-span-8"
            bodyClass="p-0"
            right={
              <span className="source-strip text-faint">
                drag orbit · scroll zoom
              </span>
            }
          >
            <NetworkCanvas
              nodes={nodes}
              selected={selected}
              onSelect={(uid) => setSelected(uid)}
              height={420}
              compact
            />
            <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
              <div className="relative min-w-[190px] flex-1">
                <Search
                  size={13}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint"
                />
                <input
                  className="input !pl-8"
                  placeholder="search uid, name or type"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Search devices"
                />
              </div>
              <select
                className="select w-auto min-w-[150px]"
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value as (typeof STATES)[number])}
                aria-label="Filter by connection state"
              >
                {STATES.map((st) => (
                  <option key={st} value={st}>
                    state: {st}
                  </option>
                ))}
              </select>
              <div className="radar ml-auto hidden h-16 w-16 sm:block" aria-hidden>
                <span className="radar-ring" style={{ width: 44, height: 44 }} />
                <span className="radar-ring" style={{ width: 22, height: 22 }} />
              </div>
            </div>
            <p className="border-t border-line px-4 py-2 text-[11px] text-faint">
              The radar sweep is an orientation aid only — no RF, GPS or signal data is reported
              by the backend.
            </p>
          </Panel>

          {/* device list + detail */}
          <div className="space-y-4 lg:col-span-4">
            <Panel
              idx="02"
              title="Device activity"
              right={<SourceBadge isDemo={devices.isDemo} />}
              bodyClass="p-0"
            >
              <ul className="scroll-y max-h-[268px] divide-y divide-line">
                {filtered.length === 0 && (
                  <li>
                    <EmptyState
                      title="No devices match"
                      body="Adjust the search term or state filter."
                    />
                  </li>
                )}
                {filtered.map((d) => {
                  const active = d.uid === selected;
                  return (
                    <li key={d.uid}>
                      <button
                        onClick={() => setSelected(d.uid)}
                        data-selected={active}
                        className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-cyan/[0.06]"
                        style={
                          active
                            ? { background: "rgba(56,225,232,0.09)", boxShadow: "inset 2px 0 0 #38e1e8" }
                            : undefined
                        }
                      >
                        <Dot color={STATE_COLOR[d.state]} pulse={d.state === "online"} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12.5px] text-ink">
                            {d.name ?? d.uid}
                          </span>
                          <span className="num block truncate text-[10.5px] text-faint">
                            {d.uid} · {relative(d.lastSeen)}
                          </span>
                        </span>
                        <span
                          className="shrink-0 font-mono text-[9.5px] uppercase tracking-[0.12em]"
                          style={{ color: STATE_COLOR[d.state] }}
                        >
                          {STATE_LABEL[d.state]}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Panel>

            <Panel
              idx="03"
              title={sel ? (sel.name ?? sel.uid) : "Device monitor"}
              right={sel && <SourceBadge isDemo={detail.isDemo} />}
              bodyClass="p-4"
            >
              {!sel ? (
                <EmptyState
                  title="No device selected"
                  body="Pick a node in the plot or an entry in the list to load its monitoring record from /api/monitoring/devices/<uid>."
                  icon={<RadarIcon size={22} strokeWidth={1.4} />}
                />
              ) : detail.isLoading ? (
                <LoadingBlock rows={5} />
              ) : (
                <>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span
                      className="chip"
                      style={{
                        color: STATE_COLOR[sel.state],
                        borderColor: `${STATE_COLOR[sel.state]}66`,
                      }}
                    >
                      {STATE_LABEL[sel.state]}
                    </span>
                    <span className="num text-[10.5px] text-faint">{sel.uid}</span>
                  </div>
                  <Field k="Connection" v={orDash(detailData.connection ?? sel.statusRaw)} />
                  <Field k="Last contact" v={`${relative(sel.lastSeen)} · ${formatTime(sel.lastSeen)}`} />
                  <Field
                    k="Publish interval"
                    v={
                      detailData.publish_interval_s == null ? (
                        <span className="text-faint">Not measured</span>
                      ) : (
                        `${orDash(detailData.publish_interval_s)} s`
                      )
                    }
                  />
                  <Field
                    k="Samples in window"
                    v={
                      detailData.sample_count == null ? (
                        <span className="text-faint">Not reported</span>
                      ) : (
                        int(detailData.sample_count)
                      )
                    }
                  />
                  <Field k="Address" v={orDash(sel.ip)} />
                  <div className="mt-3">
                    <p className="label mb-2">telemetry series</p>
                    <Sparkline
                      values={Array.isArray(detailData.telemetry) ? detailData.telemetry : null}
                      label="payload bytes per message"
                      height={72}
                      color="#8fb6ff"
                      emptyText="No telemetry payload-size history reported"
                    />
                  </div>
                </>
              )}
            </Panel>
          </div>
        </div>

        {/* monitoring summary */}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          <Panel idx="04" title="Active" bodyClass="p-4">
            <Stat label="online nodes" value={int(s.active)} tone="emerald" />
          </Panel>
          <Panel idx="05" title="Inactive" bodyClass="p-4">
            <Stat label="offline nodes" value={int(s.inactive)} tone="faint" />
          </Panel>
          <Panel idx="06" title="Isolated" bodyClass="p-4">
            <Stat label="firewalled" value={int(s.isolated)} tone="red" />
          </Panel>
          <Panel idx="07" title="Recovering" bodyClass="p-4">
            <Stat label="re-admission" value={int(s.recovering)} tone="violet" />
          </Panel>
          <Panel idx="08" title="Unknown" bodyClass="p-4">
            <Stat label="state not reported" value={int(s.unknown)} tone="amber" />
          </Panel>
          <Panel
            idx="09"
            title="Messages"
            bodyClass="p-4"
            right={<SourceBadge isDemo={summary.isDemo} />}
          >
            <Stat
              label="in window"
              value={
                s.message_count == null ? (
                  <span className="text-[15px] font-semibold text-faint">Not measured</span>
                ) : (
                  int(s.message_count)
                )
              }
              sub={`window ${orDash(s.window_minutes)} min`}
            />
          </Panel>
        </div>

        {/* recent activity */}
        <Panel
          idx="10"
          title={selected ? `Recent activity · ${sel?.name ?? selected}` : "Recent device activity"}
          right={
            <>
              <Chip tone="muted">{selected ? "filtered by device" : "all devices"}</Chip>
              <SourceBadge isDemo={events.isDemo} />
            </>
          }
        >
          {events.isLoading ? (
            <LoadingBlock rows={3} />
          ) : (selected ? deviceEvents : events.data ?? []).length === 0 ? (
            <EmptyState
              title="No events for this device"
              body="The backend returned no event rows for the current selection."
            />
          ) : (
            <ul className="divide-y divide-line">
              {(selected ? deviceEvents : (events.data ?? []).slice(0, 8)).map((e) => (
                <li key={e.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2.5">
                  <span className="num w-[74px] shrink-0 text-[11px] text-faint">
                    {formatTime(e.ts)}
                  </span>
                  <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-cyan">
                    {orDash(e.type)}
                  </span>
                  <span className="min-w-0 flex-1 text-[12.5px] text-dim">
                    {orDash(e.message)}
                  </span>
                  <span className="num text-[10.5px] text-faint">{orDash(e.deviceUid)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </Body>
    </>
  );
}
