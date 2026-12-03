/**
 * pages/Events.tsx — module 07
 * Security event console: filterable table, severity filters,
 * expandable raw payloads, timeline strip.
 */

import { Fragment, useMemo, useState } from "react";
import { ChevronRight, Search, Terminal } from "lucide-react";
import { Body, PageHeader } from "@/components/PageHeader";
import { SeverityBars, TimelinePlot, type TimelinePoint } from "@/components/charts";
import {
  Chip,
  EmptyState,
  ErrorState,
  LoadingBlock,
  Panel,
  SeverityChip,
  SourceBadge,
  Stat,
} from "@/components/ui";
import { useResource } from "@/core/useResource";
import { fetchEvents } from "@/core/api";
import { DEMO_EVENTS } from "@/data/sample";
import { SEVERITY_COLOR, formatTime, orDash, type Severity } from "@/core/format";

const SEVERITIES: Array<Severity | "all"> = [
  "all",
  "critical",
  "high",
  "medium",
  "low",
  "info",
];

export default function Events() {
  const events = useResource((signal) => fetchEvents({}, signal), DEMO_EVENTS, []);
  const [q, setQ] = useState("");
  const [severity, setSeverity] = useState<Severity | "all">("all");
  const [type, setType] = useState("all");
  const [device, setDevice] = useState("all");
  const [expanded, setExpanded] = useState<string | null>(null);

  const all = events.data ?? [];

  const types = useMemo(
    () => [...new Set(all.map((e) => e.type).filter(Boolean))].sort() as string[],
    [all],
  );
  const deviceIds = useMemo(
    () => [...new Set(all.map((e) => e.deviceUid).filter(Boolean))].sort() as string[],
    [all],
  );

  const rows = useMemo(() => {
    const query = q.trim().toLowerCase();
    return all.filter((e) => {
      if (severity !== "all" && e.severity !== severity) return false;
      if (type !== "all" && e.type !== type) return false;
      if (device !== "all" && e.deviceUid !== device) return false;
      if (!query) return true;
      return (
        (e.message ?? "").toLowerCase().includes(query) ||
        (e.type ?? "").toLowerCase().includes(query) ||
        (e.deviceUid ?? "").toLowerCase().includes(query) ||
        e.id.toLowerCase().includes(query)
      );
    });
  }, [all, q, severity, type, device]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      info: 0,
    };
    all.forEach((e) => {
      c[e.severity] = (c[e.severity] ?? 0) + 1;
    });
    return c as Partial<Record<Severity, number>>;
  }, [all]);

  const points: TimelinePoint[] = useMemo(
    () =>
      rows
        .filter((e) => e.ts)
        .slice(0, 60)
        .map((e) => ({
          id: e.id,
          ts: e.ts,
          severity: e.severity,
          label: `${e.type ?? "event"} ${e.deviceUid ?? ""}`.trim(),
        })),
    [rows],
  );

  const active = rows.find((e) => e.id === expanded) ?? null;

  return (
    <>
      <PageHeader
        idx="07"
        kicker="security event console"
        title="Everything the system wrote down"
        description="System and security events exactly as the backend records them: timestamps, type, severity, related device and description. Expand a row to inspect the untouched payload."
        actions={
          <>
            <SourceBadge isDemo={events.isDemo} />
            <Chip tone="muted">{rows.length} / {all.length} events</Chip>
          </>
        }
      />

      <Body>
        {events.status === "error" && (
          <ErrorState
            message={events.error?.message}
            onRetry={events.refetch}
            hint="No demonstration dataset is attached to this route."
          />
        )}

        <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
          <Panel idx="01" title="Total" bodyClass="p-4">
            <Stat label="events returned" value={all.length} tone="cyan" />
          </Panel>
          {(["critical", "high", "medium"] as const).map((s, i) => (
            <Panel key={s} idx={`0${i + 2}`} title={s} bodyClass="p-4">
              <Stat
                label="count"
                value={counts[s] ?? 0}
                tone={s === "critical" ? "red" : s === "high" ? "amber" : "ink"}
              />
            </Panel>
          ))}
          <Panel idx="05" title="Low / info" bodyClass="p-4">
            <Stat
              label="count"
              value={(counts.low ?? 0) + (counts.info ?? 0)}
              tone="faint"
            />
          </Panel>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Panel
            idx="06"
            title="Event timeline"
            className="lg:col-span-8"
            right={<SourceBadge isDemo={events.isDemo} />}
          >
            {events.isLoading ? (
              <LoadingBlock rows={3} />
            ) : (
              <TimelinePlot
                points={points}
                activeId={active?.id}
                onSelect={(id) => setExpanded((cur) => (cur === id ? null : id))}
              />
            )}
          </Panel>
          <Panel idx="07" title="Severity mix" className="lg:col-span-4">
            <SeverityBars
              counts={counts}
              onSelect={(s) => setSeverity(s)}
              active={severity === "all" ? null : severity}
            />
            <p className="mt-3 border-t border-line pt-3 text-[11.5px] text-faint">
              Click a severity to filter the console below.
            </p>
          </Panel>
        </div>

        <Panel
          idx="08"
          title="Console"
          right={
            <>
              <Chip tone="muted">client-side filtering</Chip>
              <SourceBadge isDemo={events.isDemo} />
            </>
          }
          bodyClass="p-0"
        >
          <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
            <div className="relative min-w-[210px] flex-1">
              <Search
                size={13}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint"
              />
              <input
                className="input !pl-8"
                placeholder="search message, type, device, id"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Search events"
              />
            </div>
            <select
              className="select w-auto min-w-[150px]"
              value={type}
              onChange={(e) => setType(e.target.value)}
              aria-label="Filter by event type"
            >
              <option value="all">type: all</option>
              {types.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <select
              className="select w-auto min-w-[160px]"
              value={device}
              onChange={(e) => setDevice(e.target.value)}
              aria-label="Filter by device"
            >
              <option value="all">device: all</option>
              {deviceIds.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-1.5">
              {SEVERITIES.map((s) => (
                <button
                  key={s}
                  onClick={() => setSeverity(s)}
                  aria-pressed={severity === s}
                  className={`chip transition ${
                    severity === s ? "!border-cyan/70 !text-cyan" : "hover:border-linehi"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {events.isLoading ? (
            <div className="p-4">
              <LoadingBlock rows={6} />
            </div>
          ) : rows.length === 0 ? (
            <EmptyState
              title="No events match"
              body="The backend returned no rows for the current filter combination."
              icon={<Terminal size={22} strokeWidth={1.4} />}
            />
          ) : (
            <div className="scroll-y max-h-[620px] overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th className="w-8" />
                    <th>Timestamp</th>
                    <th>Type</th>
                    <th>Severity</th>
                    <th>Device</th>
                    <th>Description</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((e) => {
                    const open = expanded === e.id;
                    return (
                      <Fragment key={e.id}>
                        <tr
                          data-selected={open}
                          className="cursor-pointer"
                          tabIndex={0}
                          onClick={() => setExpanded(open ? null : e.id)}
                          onKeyDown={(ev) => {
                            if (ev.key === "Enter" || ev.key === " ") {
                              ev.preventDefault();
                              setExpanded(open ? null : e.id);
                            }
                          }}
                        >
                          <td>
                            <ChevronRight
                              size={14}
                              className={`transition-transform ${open ? "rotate-90 text-cyan" : "text-faint"}`}
                            />
                          </td>
                          <td className="num whitespace-nowrap text-dim">{formatTime(e.ts)}</td>
                          <td className="whitespace-nowrap">
                            <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-cyan">
                              {orDash(e.type)}
                            </span>
                          </td>
                          <td>
                            <SeverityChip severity={e.severity} />
                          </td>
                          <td className="num whitespace-nowrap text-[11.5px] text-faint">
                            {orDash(e.deviceUid)}
                          </td>
                          <td className="text-dim">{orDash(e.message)}</td>
                        </tr>
                        {open && (
                          <tr>
                            <td colSpan={6} className="!bg-abyss !p-0">
                              <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
                                <div>
                                  <p className="label mb-2">recorded fields</p>
                                  <dl className="space-y-1.5">
                                    {Object.entries(e.raw).map(([k, v]) => (
                                      <div key={k} className="flex items-start justify-between gap-3">
                                        <dt className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-faint">
                                          {k}
                                        </dt>
                                        <dd className="num max-w-[62%] break-all text-right text-[11.5px] text-dim">
                                          {typeof v === "object" ? JSON.stringify(v) : String(v)}
                                        </dd>
                                      </div>
                                    ))}
                                  </dl>
                                </div>
                                <div>
                                  <p className="label mb-2">severity reference</p>
                                  <div className="flex items-center gap-3">
                                    <span
                                      className="h-10 w-1"
                                      style={{ background: SEVERITY_COLOR[e.severity] }}
                                    />
                                    <div>
                                      <p className="font-display text-[13px] font-bold uppercase tracking-[0.14em]">
                                        {e.severity}
                                      </p>
                                      <p className="text-[11.5px] text-faint">
                                        assigned by the backend, not by this interface
                                      </p>
                                    </div>
                                  </div>
                                  <p className="mt-4 text-[11.5px] leading-relaxed text-faint">
                                    Event identifiers: <span className="num">{e.id}</span> · full
                                    timestamp {orDash(String(e.ts ?? ""))}
                                  </p>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </Body>
    </>
  );
}
