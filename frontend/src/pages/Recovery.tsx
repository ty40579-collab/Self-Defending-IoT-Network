/**
 * pages/Recovery.tsx — module 06
 * Device recovery: what the backend says is pending, what it
 * confirms as verified, and what it refuses to confirm.
 */

import { useMemo, useState } from "react";
import { RotateCcw, ShieldCheck } from "lucide-react";
import { Body, PageHeader } from "@/components/PageHeader";
import {
  Chip,
  ConfirmDialog,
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
  fetchProtectionHistory,
  fetchRecovery,
  recoverDevice,
} from "@/core/api";
import { DEMO_DEVICES, DEMO_PROTECTION, DEMO_RECOVERY } from "@/data/sample";
import { STATE_COLOR, STATE_LABEL, formatDate, orDash, relative } from "@/core/format";
import { useApp } from "@/core/store";

type Phase = "idle" | "pending" | "confirmed" | "unverified" | "simulated" | "failed";

const STEP_COLOR: Record<string, string> = {
  done: "#35d399",
  running: "#38e1e8",
  pending: "#3f5165",
  failed: "#ff5a5a",
};

export default function Recovery() {
  const devices = useResource(fetchDevices, DEMO_DEVICES, []);
  const { simulation, notify, operatorTokenSet } = useApp();
  const list = devices.data ?? [];

  const needing = useMemo(
    () => list.filter((d) => d.state === "recovering" || d.state === "isolated"),
    [list],
  );

  const [target, setTarget] = useState<string | null>(needing[0]?.uid ?? null);
  const effectiveTarget = target ?? needing[0]?.uid ?? null;

  const recovery = useResource<any>(
    async (signal) => {
      if (!effectiveTarget) {
        return { ok: true, data: {}, status: 0, route: "(no device selected)" };
      }
      return fetchRecovery(effectiveTarget, signal);
    },
    effectiveTarget
      ? (DEMO_RECOVERY[effectiveTarget] ?? {
          status: "unknown",
          verified: null,
          reason: "No recovery record in the demonstration dataset",
          steps: [],
        })
      : null,
    [effectiveTarget, operatorTokenSet],
  );

  const history = useResource(
    async (signal) => {
      if (!effectiveTarget) return { ok: true, data: [], status: 0, route: "(none)" };
      return fetchProtectionHistory(effectiveTarget, signal);
    },
    effectiveTarget
      ? DEMO_PROTECTION.filter((p) => p.deviceUid === effectiveTarget)
      : null,
    [effectiveTarget, operatorTokenSet],
  );

  const [dialog, setDialog] = useState(false);
  const [pending, setPending] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState("");

  const rec = (recovery.data ?? {}) as Record<string, any>;
  const device = list.find((d) => d.uid === effectiveTarget) ?? null;

  const steps: Array<{ label: string; status: string }> = Array.isArray(rec.steps)
    ? rec.steps
    : [];

  const verified: boolean | null =
    rec.verified === true ? true : rec.verified === false ? false : null;

  const runRecovery = async () => {
    if (!effectiveTarget) return;
    setPending(true);
    setPhase("pending");
    setMessage("Waiting for the backend…");
    const res = await recoverDevice(effectiveTarget);
    setPending(false);

    if (res.ok) {
      const body = (res.data ?? {}) as Record<string, any>;
      const confirmed =
        body.completed === true || body.verified === true ||
        ["recovered", "verified", "success", "ok", "passed"].includes(
          String(body.status ?? body.result ?? "").toLowerCase(),
        );
      if (confirmed) {
        setPhase("confirmed");
        setMessage(
          `The backend confirmed recovery for ${effectiveTarget} after its health checks passed. The device lifecycle was updated to active.`,
        );
        notify({ tone: "ok", title: "Recovery confirmed", body: effectiveTarget });
      } else {
        setPhase("unverified");
        setMessage(
          `The backend did not complete recovery for ${effectiveTarget}. Eligibility: ${orDash(body.recovery?.eligible ?? body.status ?? body.result)}. Review the recovery checks; the device is not treated as recovered.`,
        );
        notify({ tone: "warn", title: "Not yet verified", body: effectiveTarget });
      }
      recovery.refetch();
      history.refetch();
      devices.refetch();
      setDialog(false);
      return;
    }

    if (simulation && (res.error.kind === "network" || res.error.kind === "timeout")) {
      setPhase("simulated");
      setMessage(
        `Backend unreachable (${res.error.message}). A SIMULATED recovery request was recorded locally. The device is NOT considered recovered — no backend verification exists.`,
      );
      notify({ tone: "warn", title: "Simulated, not confirmed", body: effectiveTarget });
      setDialog(false);
      return;
    }

    setPhase("failed");
    setMessage(
      `${res.error.message}. The recovery request was not accepted — verification did not run and the device state is unchanged.`,
    );
    notify({ tone: "error", title: "Recovery not confirmed", body: res.error.message });
    setDialog(false);
  };

  return (
    <>
      <PageHeader
        idx="06"
        kicker="device recovery"
        title="Re-admission must be earned"
        description="Recovery is a backend decision. This page shows the steps the backend reports, waits for an explicit verification result, and never describes a device as recovered on the strength of a button press."
        actions={
          <>
            <SourceBadge isDemo={recovery.isDemo || devices.isDemo} />
            <Chip tone="muted">{needing.length} device(s) awaiting recovery</Chip>
          </>
        }
      />

      <Body>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Panel idx="01" title="Awaiting recovery" bodyClass="p-4">
            <Stat label="isolated or recovering" value={needing.length} tone="violet" />
          </Panel>
          <Panel idx="02" title="Verification" bodyClass="p-4">
            <Stat
              label="backend verdict"
              value={
                verified === true ? (
                  <span className="text-[26px] text-emerald">Verified</span>
                ) : verified === false ? (
                  <span className="text-[26px] text-red">Failed</span>
                ) : (
                  <span className="text-[15px] font-semibold text-faint">Not verified</span>
                )
              }
              sub={orDash(rec.reason)}
            />
          </Panel>
          <Panel idx="03" title="Recovery phase" bodyClass="p-4">
            <Stat
              label="reported status"
              value={<span className="text-[22px]">{orDash(rec.status)}</span>}
              tone="cyan"
              sub={`updated ${relative(rec.updatedAt)}`}
            />
          </Panel>
          <Panel idx="04" title="Steps" bodyClass="p-4">
            <Stat
              label="checks reported"
              value={steps.length ? `${steps.filter((s) => s.status === "done").length}/${steps.length}` : "—"}
              tone="amber"
              sub={steps.length ? "from the backend" : "no steps in payload"}
            />
          </Panel>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* queue */}
          <Panel
            idx="05"
            title="Devices requiring recovery"
            className="lg:col-span-4"
            right={<SourceBadge isDemo={devices.isDemo} />}
            bodyClass="p-0"
          >
            {needing.length === 0 ? (
              <EmptyState
                title="Queue is empty"
                body="No device is currently isolated or recovering according to the backend."
                icon={<ShieldCheck size={22} strokeWidth={1.4} />}
              />
            ) : (
              <ul className="divide-y divide-line">
                {needing.map((d) => {
                  const on = d.uid === effectiveTarget;
                  return (
                    <li key={d.uid}>
                      <button
                        onClick={() => setTarget(d.uid)}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-cyan/[0.06]"
                        style={
                          on
                            ? { background: "rgba(56,225,232,0.09)", boxShadow: "inset 2px 0 0 #38e1e8" }
                            : undefined
                        }
                      >
                        <Dot color={STATE_COLOR[d.state]} pulse />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12.5px] text-ink">
                            {d.name ?? d.uid}
                          </span>
                          <span className="num block truncate text-[10.5px] text-faint">
                            {d.uid} · {relative(d.lastSeen)}
                          </span>
                        </span>
                        <span
                          className="font-mono text-[9.5px] uppercase tracking-[0.12em]"
                          style={{ color: STATE_COLOR[d.state] }}
                        >
                          {STATE_LABEL[d.state]}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="border-t border-line px-4 py-3">
              <p className="label mb-1.5">or inspect any device</p>
              <select
                className="select"
                value={effectiveTarget ?? ""}
                onChange={(e) => setTarget(e.target.value || null)}
              >
                <option value="">select…</option>
                {list.map((d) => (
                  <option key={d.uid} value={d.uid}>
                    {d.name ?? d.uid}
                  </option>
                ))}
              </select>
            </div>
          </Panel>

          {/* verification */}
          <Panel
            idx="06"
            title="Recovery verification"
            className="lg:col-span-8"
            right={
              <>
                {device && (
                  <Chip
                    tone={
                      device.state === "recovering"
                        ? "warn"
                        : device.state === "isolated"
                          ? "bad"
                          : "ok"
                    }
                  >
                    {STATE_LABEL[device.state]}
                  </Chip>
                )}
                <SourceBadge isDemo={recovery.isDemo} />
              </>
            }
          >
            {!effectiveTarget ? (
              <EmptyState
                title="Nothing to verify"
                body="No device is awaiting recovery."
                icon={<RotateCcw size={22} strokeWidth={1.4} />}
              />
            ) : recovery.isLoading ? (
              <LoadingBlock rows={5} />
            ) : (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="num text-[11px] text-faint">{effectiveTarget}</span>
                    <Chip
                      tone={
                        verified === true ? "ok" : verified === false ? "bad" : "muted"
                      }
                    >
                      {verified === true
                        ? "backend verified"
                        : verified === false
                          ? "verification failed"
                          : "awaiting verification"}
                    </Chip>
                  </div>
                  <Field k="Phase" v={orDash(rec.status)} />
                  <Field k="Verified" v={verified === null ? <span className="text-faint">Not reported</span> : verified ? "Yes" : "No"} />
                  <Field k="Reason" v={<span className="text-[12px]">{orDash(rec.reason)}</span>} />
                  <Field k="Last update" v={formatDate(rec.updatedAt)} />
                  <Field k="Device state" v={STATE_LABEL[device?.state ?? "unknown"]} />

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      className="btn btn-primary"
                      disabled={pending}
                      onClick={() => setDialog(true)}
                    >
                      <RotateCcw size={14} /> run recovery
                    </button>
                    <button className="btn btn-ghost" onClick={recovery.refetch}>
                      re-read record
                    </button>
                  </div>
                  <p className="mt-3 text-[11.5px] leading-relaxed text-faint">
                    POST /api/protection/devices/&lt;uid&gt;/recover. A device returns to the
                    network only after the backend reports verification.
                  </p>
                </div>

                <div>
                  <p className="label mb-3">verification steps</p>
                  {steps.length === 0 ? (
                    <EmptyState
                      title="No steps reported"
                      body="The recovery payload did not include a step list."
                    />
                  ) : (
                    <ol className="space-y-2.5">
                      {steps.map((s, i) => (
                        <li key={`${s.label}-${i}`} className="flex items-start gap-3">
                          <span className="relative flex h-5 w-5 flex-none items-center justify-center">
                            <span
                              className={`h-2.5 w-2.5 ${s.status === "running" ? "blink" : ""}`}
                              style={{ background: STEP_COLOR[s.status] ?? "#3f5165" }}
                            />
                          </span>
                          <span className="min-w-0 flex-1 border-b border-line pb-2.5">
                            <span className="block text-[12.5px] text-ink">{s.label}</span>
                            <span
                              className="font-mono text-[10px] uppercase tracking-[0.14em]"
                              style={{ color: STEP_COLOR[s.status] ?? "#6c819a" }}
                            >
                              {s.status}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>
            )}

            {phase !== "idle" && (
              <div
                className="mt-5 border p-3.5"
                role="status"
                aria-live="polite"
                style={{
                  borderColor:
                    phase === "confirmed"
                      ? "rgba(53,211,153,0.45)"
                      : phase === "simulated"
                        ? "rgba(123,108,255,0.5)"
                        : phase === "failed" || phase === "unverified"
                          ? "rgba(245,181,68,0.5)"
                          : "rgba(56,225,232,0.4)",
                  background:
                    phase === "confirmed"
                      ? "rgba(53,211,153,0.07)"
                      : phase === "simulated"
                        ? "rgba(123,108,255,0.09)"
                        : "rgba(56,225,232,0.05)",
                }}
              >
                <p className="font-display text-[12px] font-bold uppercase tracking-[0.14em]">
                  {phase === "confirmed"
                    ? "Recovery confirmed by backend"
                    : phase === "unverified"
                      ? "Accepted, but not verified"
                      : phase === "simulated"
                        ? "Simulated — not confirmed"
                        : phase === "failed"
                          ? "Recovery not applied"
                          : "Working…"}
                </p>
                <p className="mt-2 text-[12.5px] leading-relaxed text-dim">{message}</p>
              </div>
            )}
          </Panel>
        </div>

        {/* history */}
        <Panel
          idx="07"
          title="Recovery & protection history"
          right={
            <>
              <Chip tone="muted">{effectiveTarget ?? "no device"}</Chip>
              <SourceBadge isDemo={history.isDemo} />
            </>
          }
        >
          {history.isLoading ? (
            <LoadingBlock rows={3} />
          ) : (history.data ?? []).length === 0 ? (
            <EmptyState
              title="No history"
              body="No isolation, release or recovery entries exist for this device."
            />
          ) : (
            <ol className="relative ml-1 border-l border-line pl-5">
              {(history.data ?? []).map((p) => (
                <li key={p.id} className="relative pb-5 last:pb-0">
                  <span
                    className="absolute -left-[27px] top-1.5 h-2.5 w-2.5 border border-panel"
                    style={{
                      background:
                        p.action === "isolate"
                          ? "#ff5a5a"
                          : p.action === "release"
                            ? "#35d399"
                            : "#7b6cff",
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-[11.5px] font-bold uppercase tracking-[0.14em]">
                      {p.action}
                    </span>
                    <Chip tone="muted">{orDash(p.result)}</Chip>
                    <span className="num text-[10.5px] text-faint">{formatDate(p.ts)}</span>
                  </div>
                  <p className="mt-1 text-[12.5px] text-dim">{orDash(p.reason)}</p>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </Body>

      <ConfirmDialog
        open={dialog}
        title="Run recovery"
        tone="primary"
        busy={pending}
        confirmLabel="request recovery"
        onCancel={() => setDialog(false)}
        onConfirm={runRecovery}
        body={
          <div className="space-y-3">
            <p>
              Request recovery for <strong className="text-ink">{device?.name ?? effectiveTarget}</strong>?
              The backend will run its verification checks and decide whether the device may be
              re-admitted.
            </p>
            <div className="inset p-3">
              <Field k="Device UID" v={<span className="text-[11.5px]">{orDash(effectiveTarget)}</span>} />
              <Field k="Current phase" v={orDash(rec.status)} />
              <Field k="Verified" v={verified === null ? "Not reported" : verified ? "Yes" : "No"} />
            </div>
            <p className="text-[11.5px] text-faint">
              This interface will not mark the device recovered unless the response says so.
            </p>
          </div>
        }
      />
    </>
  );
}
