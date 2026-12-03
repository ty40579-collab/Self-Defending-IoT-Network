/**
 * components/charts.tsx
 * ------------------------------------------------------------
 * Bespoke SVG instruments — no chart library, so nothing looks
 * off-the-shelf. Every chart renders an explicit empty state
 * when the backend has not supplied a series; it never draws a
 * line from invented numbers.
 */

import { useId } from "react";
import {
  SEVERITY_COLOR,
  formatTime,
  int,
  isBlank,
  type Severity,
} from "@/core/format";

/* ---------------- Sparkline / area series ---------------- */

export function Sparkline({
  values,
  height = 96,
  color = "#38e1e8",
  label,
  emptyText = "No series reported by the backend",
}: {
  values?: number[] | null;
  height?: number;
  color?: string;
  label?: string;
  emptyText?: string;
}) {
  const gid = useId().replace(/:/g, "");
  if (!values || values.length < 2 || values.some((v) => !Number.isFinite(v))) {
    return (
      <div
        className="flex items-center justify-center border border-dashed border-line text-center text-[11.5px] text-faint"
        style={{ height }}
      >
        {emptyText}
      </div>
    );
  }
  const w = 600;
  const h = height;
  const pad = 6;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => {
    const x = pad + (i * (w - pad * 2)) / (values.length - 1);
    const y = h - pad - ((v - min) / span) * (h - pad * 2);
    return [x, y] as const;
  });
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${pts[pts.length - 1][0].toFixed(1)},${h} L${pts[0][0].toFixed(1)},${h} Z`;

  return (
    <div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        width="100%"
        height={height}
        preserveAspectRatio="none"
        role="img"
        aria-label={label ?? "Activity series"}
      >
        <defs>
          <linearGradient id={`g${gid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.32" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line
            key={f}
            x1="0"
            x2={w}
            y1={h * f}
            y2={h * f}
            stroke="#17222f"
            strokeWidth="1"
          />
        ))}
        <path d={area} fill={`url(#g${gid})`} />
        <path
          d={line}
          fill="none"
          stroke={color}
          strokeWidth="1.75"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        <circle
          cx={pts[pts.length - 1][0]}
          cy={pts[pts.length - 1][1]}
          r="3"
          fill={color}
        />
      </svg>
      <div className="mt-1.5 flex items-center justify-between">
        <span className="label">{label}</span>
        <span className="num text-[11px] text-faint">
          min {int(min)} · max {int(max)}
        </span>
      </div>
    </div>
  );
}

/* ---------------- Severity distribution ---------------- */

const ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];

export function SeverityBars({
  counts,
  onSelect,
  active,
}: {
  counts: Partial<Record<Severity, number>>;
  onSelect?: (s: Severity) => void;
  active?: Severity | null;
}) {
  const total = ORDER.reduce((s, k) => s + (counts[k] ?? 0), 0);
  if (total === 0) {
    return (
      <p className="py-6 text-center text-[11.5px] text-faint">
        No threats recorded in this window
      </p>
    );
  }
  const max = Math.max(...ORDER.map((k) => counts[k] ?? 0), 1);
  return (
    <ul className="space-y-2">
      {ORDER.map((s) => {
        const v = counts[s] ?? 0;
        const pct = (v / max) * 100;
        const isActive = active === s;
        return (
          <li key={s}>
            <button
              type="button"
              onClick={() => onSelect?.(s)}
              className="group flex w-full items-center gap-3 text-left"
              aria-pressed={isActive}
            >
              <span
                className="w-[68px] shrink-0 font-mono text-[10px] uppercase tracking-[0.14em]"
                style={{
                  color: isActive ? SEVERITY_COLOR[s] : "#6c819a",
                }}
              >
                {s}
              </span>
              <span className="relative h-3.5 flex-1 bg-abyss">
                <span
                  className="absolute inset-y-0 left-0 transition-all duration-500"
                  style={{
                    width: `${pct}%`,
                    background: SEVERITY_COLOR[s],
                    opacity: isActive ? 0.95 : 0.6,
                  }}
                />
              </span>
              <span className="num w-6 text-right text-[12px] text-dim">{v}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------------- Threat timeline ---------------- */

export interface TimelinePoint {
  id: string;
  ts?: unknown;
  severity: Severity;
  label: string;
}

export function TimelinePlot({
  points,
  activeId,
  onSelect,
}: {
  points: TimelinePoint[];
  activeId?: string | null;
  onSelect?: (id: string) => void;
}) {
  if (!points.length) {
    return (
      <p className="py-8 text-center text-[11.5px] text-faint">
        No timeline data available
      </p>
    );
  }
  const dated = points
    .map((p) => ({ p, t: p.ts ? new Date(String(p.ts).replace(" ", "T")).getTime() : NaN }))
    .filter((x) => Number.isFinite(x.t));
  if (!dated.length) {
    return (
      <p className="py-8 text-center text-[11.5px] text-faint">
        Threat records carry no parseable timestamps
      </p>
    );
  }
  const minT = Math.min(...dated.map((d) => d.t));
  const maxT = Math.max(...dated.map((d) => d.t));
  const span = maxT - minT || 1;

  return (
    <div className="relative py-6">
      <div className="relative h-px w-full bg-linehi">
        {dated.map(({ p, t }) => {
          const x = ((t - minT) / span) * 100;
          const active = activeId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelect?.(p.id)}
              title={`${p.label} — ${formatTime(p.ts)}`}
              aria-label={`${p.label} at ${formatTime(p.ts)}`}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform duration-200 hover:scale-150"
              style={{
                left: `${Math.min(99, Math.max(1, x))}%`,
                top: 0,
                width: active ? 14 : 10,
                height: active ? 14 : 10,
                background: SEVERITY_COLOR[p.severity],
                boxShadow: active
                  ? `0 0 0 4px ${SEVERITY_COLOR[p.severity]}33, 0 0 14px ${SEVERITY_COLOR[p.severity]}`
                  : `0 0 8px ${SEVERITY_COLOR[p.severity]}66`,
              }}
            />
          );
        })}
      </div>
      <div className="mt-4 flex items-center justify-between">
        <span className="num text-[10.5px] text-faint">{formatTime(dated[0].p.ts)}</span>
        <span className="label">threat timeline</span>
        <span className="num text-[10.5px] text-faint">
          {formatTime(dated[dated.length - 1].p.ts)}
        </span>
      </div>
    </div>
  );
}

/* ---------------- Ring gauge ---------------- */

export function RingGauge({
  value,
  label,
  color = "#38e1e8",
  size = 132,
  caption,
}: {
  value: number | null | undefined;
  label: string;
  color?: string;
  size?: number;
  caption?: string;
}) {
  const r = 54;
  const c = 2 * Math.PI * r;
  const pct = value === null || value === undefined || !Number.isFinite(value)
    ? null
    : Math.min(1, Math.max(0, value));
  return (
    <div className="flex flex-col items-center gap-2">
      <svg width={size} height={size} viewBox="0 0 132 132" role="img" aria-label={label}>
        <circle cx="66" cy="66" r={r} fill="none" stroke="#17222f" strokeWidth="9" />
        <circle
          cx="66"
          cy="66"
          r={r}
          fill="none"
          stroke="#0d141d"
          strokeWidth="9"
          strokeDasharray="2 6"
        />
        {pct !== null && (
          <circle
            cx="66"
            cy="66"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="9"
            strokeLinecap="butt"
            strokeDasharray={`${(pct * c).toFixed(1)} ${c.toFixed(1)}`}
            transform="rotate(-90 66 66)"
            style={{ transition: "stroke-dasharray .8s cubic-bezier(.22,1,.36,1)" }}
          />
        )}
        <text
          x="66"
          y="62"
          textAnchor="middle"
          className="num"
          fontSize="26"
          fill={pct !== null ? color : "#6c819a"}
          fontFamily="Archivo, sans-serif"
          fontWeight="800"
        >
          {pct !== null ? `${Math.round(pct * 100)}%` : "—"}
        </text>
        <text
          x="66"
          y="82"
          textAnchor="middle"
          fontSize="9"
          fill="#6c819a"
          letterSpacing="2"
          fontFamily="IBM Plex Mono, monospace"
        >
          {pct === null ? "NOT MEASURED" : "INDEX"}
        </text>
      </svg>
      <span className="label">{label}</span>
      {caption && <span className="text-[11px] text-faint">{caption}</span>}
    </div>
  );
}

/* ---------------- Compact bar list ---------------- */

export function BarList({
  rows,
}: {
  rows: Array<{ key: string; label: string; value: number | null; color?: string }>;
}) {
  const max = Math.max(...rows.map((r) => r.value ?? 0), 1);
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
          <span className="truncate text-[12.5px] text-dim">{r.label}</span>
          <span className="num text-[12px] text-ink">
            {isBlank(r.value) ? "—" : int(r.value)}
          </span>
          <span className="col-span-2 h-1.5 bg-abyss">
            <span
              className="block h-full transition-all duration-500"
              style={{
                width: r.value === null ? "0%" : `${(r.value / max) * 100}%`,
                background: r.color ?? "#38e1e8",
              }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}
