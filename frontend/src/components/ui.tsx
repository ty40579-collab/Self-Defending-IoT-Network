/**
 * components/ui.tsx
 * ------------------------------------------------------------
 * Shared instrument-panel primitives. All text passes through
 * React (no dangerouslySetInnerHTML), so untrusted backend
 * strings are rendered as text nodes only.
 */

import { useEffect, useRef, type ReactNode } from "react";
import { AlertTriangle, Info, CheckCircle2, XCircle, X } from "lucide-react";
import { useApp } from "@/core/store";

/* ---------------- Panel ---------------- */

export function Panel({
  idx,
  title,
  right,
  children,
  className = "",
  bodyClass = "p-4",
  ticked = true,
}: {
  idx?: string;
  title?: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
  ticked?: boolean;
}) {
  return (
    <section className={`panel ${ticked ? "ticked" : ""} relative ${className}`}>
      {(title || right) && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
          <div className="flex items-baseline gap-2.5 min-w-0">
            {idx && <span className="idx shrink-0">{idx}</span>}
            {title && (
              <h2 className="font-display text-[12px] font-bold uppercase tracking-[0.16em] text-ink truncate">
                {title}
              </h2>
            )}
          </div>
          {right && <div className="flex items-center gap-2 shrink-0">{right}</div>}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

/* ---------------- Data source badge ---------------- */

export function SourceBadge({ isDemo }: { isDemo: boolean }) {
  return isDemo ? (
    <span className="chip chip-demo" title="Backend not reachable — demonstration dataset">
      Demo data
    </span>
  ) : (
    <span className="chip chip-ok" title="Response received from the backend">
      Live
    </span>
  );
}

/* ---------------- Status chip ---------------- */

const TONE_CLASS: Record<string, string> = {
  ok: "chip-ok",
  warn: "chip-warn",
  bad: "chip-bad",
  info: "chip-info",
  muted: "chip-muted",
};

export function Chip({
  tone = "muted",
  children,
  title,
}: {
  tone?: keyof typeof TONE_CLASS | string;
  children: ReactNode;
  title?: string;
}) {
  return (
    <span className={`chip ${TONE_CLASS[tone] ?? "chip-muted"}`} title={title}>
      {children}
    </span>
  );
}

export function SeverityChip({ severity }: { severity: string }) {
  const cls =
    severity === "critical"
      ? "chip-critical"
      : severity === "high"
        ? "chip-high"
        : severity === "medium"
          ? "chip-medium"
          : severity === "low"
            ? "chip-low"
            : "chip-info";
  return <span className={`chip ${cls}`}>{severity}</span>;
}

export function Dot({ color, pulse = false }: { color: string; pulse?: boolean }) {
  return (
    <span
      className={`dot ${pulse ? "dot-live" : ""}`}
      style={{ background: color, boxShadow: pulse ? undefined : `0 0 8px ${color}66` }}
      aria-hidden
    />
  );
}

/* ---------------- Key/value row ---------------- */

export function Field({
  k,
  v,
  mono = true,
}: {
  k: string;
  v: ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line/70 py-2 last:border-0">
      <span className="label pt-0.5">{k}</span>
      <span
        className={`${mono ? "num" : ""} text-right text-[12.5px] text-ink break-words max-w-[62%]`}
      >
        {v}
      </span>
    </div>
  );
}

/* ---------------- Stat block ---------------- */

export function Stat({
  label,
  value,
  sub,
  tone = "ink",
  idx,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "ink" | "cyan" | "red" | "amber" | "violet" | "emerald" | "faint";
  idx?: string;
}) {
  const color =
    tone === "cyan"
      ? "text-cyan"
      : tone === "red"
        ? "text-red"
        : tone === "amber"
          ? "text-amber"
          : tone === "violet"
            ? "text-violet"
            : tone === "emerald"
              ? "text-emerald"
              : tone === "faint"
                ? "text-faint"
                : "text-ink";
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2">
        {idx && <span className="idx">{idx}</span>}
        <span className="label truncate">{label}</span>
      </div>
      <div className={`kpi-value mt-1.5 text-[30px] ${color} truncate`}>{value}</div>
      {sub && <div className="mt-1 text-[11.5px] text-faint">{sub}</div>}
    </div>
  );
}

/* ---------------- States ---------------- */

export function LoadingBlock({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-2.5" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="skeleton h-9 w-full"
          style={{ opacity: 1 - i * 0.16 }}
        />
      ))}
    </div>
  );
}

export function EmptyState({
  title = "No data available",
  body,
  icon,
}: {
  title?: string;
  body?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <div className="text-faint">{icon ?? <Info size={22} strokeWidth={1.5} />}</div>
      <p className="font-display text-[12px] uppercase tracking-[0.16em] text-dim">
        {title}
      </p>
      {body && <p className="max-w-sm text-[12.5px] leading-relaxed text-faint">{body}</p>}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
  hint,
}: {
  message?: string;
  onRetry?: () => void;
  hint?: string;
}) {
  return (
    <div className="flex flex-col items-start gap-3 border border-red/35 bg-red/[0.06] p-4">
      <div className="flex items-center gap-2 text-red">
        <AlertTriangle size={15} strokeWidth={2} />
        <span className="font-display text-[11.5px] uppercase tracking-[0.16em]">
          Service unavailable
        </span>
      </div>
      <p className="text-[12.5px] leading-relaxed text-dim">
        {message ?? "The backend did not respond."}
      </p>
      {hint && <p className="text-[11.5px] text-faint">{hint}</p>}
      {onRetry && (
        <button className="btn btn-ghost" onClick={onRetry}>
          Retry request
        </button>
      )}
    </div>
  );
}

/* ---------------- Confirmation dialog ---------------- */

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  tone = "danger",
  busy = false,
  error,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  tone?: "danger" | "primary";
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    document.addEventListener("keydown", onKey);
    const t = window.setTimeout(() => ref.current?.focus(), 30);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(t);
    };
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-void/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        ref={ref}
        tabIndex={-1}
        className="panel ticked w-full max-w-lg outline-none"
      >
        <header className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="idx">confirm</span>
            <h2 className="font-display text-[13px] font-bold uppercase tracking-[0.16em]">
              {title}
            </h2>
          </div>
          <button
            className="btn btn-ghost !px-2 !py-1"
            onClick={onCancel}
            disabled={busy}
            aria-label="Close dialog"
          >
            <X size={14} />
          </button>
        </header>
        <div className="space-y-3 p-4 text-[13px] leading-relaxed text-dim">{body}</div>
        {error && (
          <div className="mx-4 mb-4 border border-red/40 bg-red/[0.07] p-3 text-[12.5px] text-red">
            {error}
          </div>
        )}
        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3">
          <button className="btn btn-ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button
            className={`btn ${tone === "danger" ? "btn-danger" : "btn-primary"}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </footer>
      </div>
    </div>
  );
}

/* ---------------- Toasts ---------------- */

const TOAST_ICON = {
  ok: <CheckCircle2 size={14} />,
  error: <XCircle size={14} />,
  warn: <AlertTriangle size={14} />,
  info: <Info size={14} />,
};

const TOAST_TONE = {
  ok: "border-emerald/45 text-emerald",
  error: "border-red/45 text-red",
  warn: "border-amber/45 text-amber",
  info: "border-cyan/40 text-cyan",
};

export function Toasts() {
  const { toasts, dismiss } = useApp();
  if (!toasts.length) return null;
  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2"
      role="status"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto border bg-panel2 p-3 shadow-2xl ${TOAST_TONE[t.tone]}`}
        >
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5">{TOAST_ICON[t.tone]}</span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-[11.5px] font-bold uppercase tracking-[0.14em] text-ink">
                {t.title}
              </p>
              {t.body && (
                <p className="mt-1 break-words text-[12px] leading-relaxed text-dim">
                  {t.body}
                </p>
              )}
            </div>
            <button
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-faint transition hover:text-ink"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
