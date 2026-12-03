/**
 * pages/Defence.tsx — module 05
 * Network defence. Isolation and release are operator-triggered
 * and are reported as successful ONLY when the backend confirms
 * them. Simulation mode labels local records as SIMULATED.
 */

import { useEffect, useMemo, useState } from "react";
import { ShieldOff, ShieldCheck, ShieldAlert } from "lucide-react";
import { Body, PageHeader } from "@/components/PageHeader";
import {
  Chip,
  ConfirmDialog,
  Dot,
  EmptyState,
  ErrorState,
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
  fetchProtectionStatus,
  isolateDevice,
  releaseDevice,
  type ProtectionRec,
} from "@/core/api";
import { DEMO_DEVICES, DEMO_PROTECTION } from "@/data/sample";
import {
  STATE_COLOR,
  STATE_LABEL,
  formatDate,
  orDash,
  relative,
} from "@/core/format";
import { useApp } from "@/core/store";

type Phase = "idle" | "pending" | "confirmed" | "simulated" | "failed";

interface ActionResult {
  phase: Phase;
  title: string;
  body: string;
}

const EMPTY: ActionResult = { phase: "idle", title: "", body: "" };

export default function Defence() {
  const devices = useResource(fetchDevices, DEMO_DEVICES, []);
  const { simulation, notify, operatorTokenSet } = useApp();
  const status = useResource(fetchProtectionStatus, DEMO_DASHBOARD_PROTECTION(), [operatorTokenSet]);

  const initialUid = useMemo(() => {
    const m = window.location.hash.match(/[?&]uid=([^&]+)/);
    return m ? decodeURIComponent(m[1]) : null;
  }, []);

  const [target, setTarget] = useState<string | null>(initialUid);
  const [dialog, setDialog] = useState<"isolate" | "release" | null>(null);
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<ActionResult>(EMPTY);
  const [pending, setPending] = useState(false);
  const [simLog, setSimLog] = useState<ProtectionRec[]>([]);

  const list = devices.data ?? [];
  const isolated = list.filter((d) => d.state === "isolated");
  // The backend permits isolation only for active or inactive devices.
  const eligible = list.filter((d) => !d.trusted && (d.state === "online" || d.state === "inactive"));

  const history = useResource<ProtectionRec[]>(
    async (signal) => {
      if (!target) return { ok: true, data: [], status: 0, route: "(no device selected)" };
      return fetchProtectionHistory(target, signal);
    },
    target ? DEMO_PROTECTION.filter((p) => p.deviceUid === target) : null,
    [target, operatorTokenSet],
  );

  useEffect(() => {
    setResult(EMPTY);
  }, [target]);

  const records: ProtectionRec[] = useMemo(
    () => [...(history.data ?? []), ...simLog.filter((s) => s.deviceUid === target)],
    [history.data, simLog, target],
  );

  const execute = async () => {
    if (!target) return;
    setPending(true);
    setResult({ phase: "pending", title: "Contacting backend", body: "…" });
    const res =
      dialog === "isolate"
        ? await isolateDevice(target, reason.trim() || undefined)
        : await releaseDevice(target, reason.trim() || undefined);
    setPending(false);

    if (res.ok) {
      setResult({
        phase: "confirmed",
        title: dialog === "isolate" ? "Isolation confirmed" : "Release confirmed",
        body: `The backend accepted the ${dialog} request for ${target} at ${new Date().toLocaleTimeString()}. Firewall state is re-read from /api/protection/status.`,
      });
      notify({
        tone: "ok",
        title: dialog === "isolate" ? "Isolated (backend confirmed)" : "Released (backend confirmed)",
        body: target,
      });
      setDialog(null);
      setReason("");
      devices.refetch();
      status.refetch();
      history.refetch();
      return;
    }

    // Backend did not confirm — allow a clearly-labelled simulation record.
    if (simulation && (res.error.kind === "network" || res.error.kind === "timeout")) {
      setSimLog((log) => [
        {
          id: `sim-${Date.now()}`,
          ts: new Date().toISOString(),
          deviceUid: target,
          action: dialog === "isolate" ? "isolate" : "release",
          result: "simulated",
          reason: reason.trim() || "no reason supplied",
          source: "simulation",
          raw: { simulated: true, backend_error: res.error.message },
        },
        ...log,
      ]);
      setResult({
        phase: "simulated",
        title: `${dialog === "isolate" ? "Isolation" : "Release"} SIMULATED`,
        body: `Backend unreachable (${res.error.message}). A local SIMULATED record was written and is labelled as such. The firewall was NOT changed — no backend confirmation exists.`,
      });
      notify({
        tone: "warn",
        title: "Simulated, not confirmed",
        body: `${target} — firewall unchanged`,
      });
      setDialog(null);
      return;
    }

    setResult({
      phase: "failed",
      title: `${dialog === "isolate" ? "Isolation" : "Release"} NOT applied`,
      body: `${res.error.message}. The backend did not confirm the operation, so the network state is unchanged. Nothing was applied to nftables.`,
    });
    notify({ tone: "error", title: "Action not confirmed", body: res.error.message });
    setDialog(null);
  };

  const protStatus = (status.data ?? {}) as Record<string, any>;
  const targetDevice = list.find((d) => d.uid === target) ?? null;

  return (
    <>
      <PageHeader
        idx="05"
        kicker="network defence"
        title="Isolation is an order, not a click"
        description="Every protection action here is manual, confirmed by a dialog and reported honestly: green only after the backend says so, violet when simulation records a local entry, red when nothing was applied."
        actions={
          <>
            <SourceBadge isDemo={status.isDemo || devices.isDemo} />
            <Chip tone={simulation ? "warn" : "muted"}>
              simulation {simulation ? "enabled" : "disabled"}
            </Chip>
          </>
        }
      />

      <Body>
        {status.status === "error" && (
          <ErrorState message={status.error?.message} onRetry={status.refetch} />
        )}

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Panel idx="01" title="Subsystem" bodyClass="p-4">
            <Stat
              label="protection status"
              value={
                <span className="text-[22px]">{orDash(protStatus.status)}</span>
              }
              tone={protStatus.status === "enabled" ? "emerald" : "amber"}
              sub={status.isDemo ? "demo payload" : "from /api/protection/status"}
            />
          </Panel>
          <Panel idx="02" title="Isolated devices" bodyClass="p-4">
            <Stat label="currently isolated" value={isolated.length} tone="red" />
          </Panel>
          <Panel idx="03" title="Firewall rules" bodyClass="p-4">
            <Stat
              label="active nftables rules"
              value={
                protStatus.ruleCount == null ? (
                  <span className="text-[15px] font-semibold text-faint">Not reported</span>
                ) : (
                  orDash(protStatus.ruleCount)
                )
              }
              tone="cyan"
            />
          </Panel>
          <Panel idx="04" title="Firewall state" bodyClass="p-4">
            <Stat
              label="nftables"
              value={
                protStatus.firewall == null ? (
                  <span className="text-[15px] font-semibold text-faint">Not reported</span>
                ) : (
                  <span className="text-[22px]">{orDash(protStatus.firewall)}</span>
                )
              }
              tone="amber"
              sub={`checked ${relative(protStatus.checkedAt)}`}
            />
          </Panel>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* action console */}
          <Panel
            idx="05"
            title="Protection console"
            className="lg:col-span-7"
            right={<Chip tone="muted">manual trigger only</Chip>}
          >
            <div className="space-y-4">
              <label className="block">
                <span className="label">target device</span>
                <select
                  className="select mt-1.5"
                  value={target ?? ""}
                  onChange={(e) => setTarget(e.target.value || null)}
                >
                  <option value="">select a device…</option>
                  {list.map((d) => (
                    <option key={d.uid} value={d.uid}>
                      {d.name ?? d.uid} — {STATE_LABEL[d.state]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="label">reason (recorded with the action)</span>
                <input
                  className="input mt-1.5"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. high-severity anomaly confirmed by operator"
                />
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  className="btn btn-danger"
                  disabled={!targetDevice || !eligible.some((d) => d.uid === target) || pending}
                  onClick={() => setDialog("isolate")}
                >
                  <ShieldOff size={14} /> isolate device
                </button>
                <button
                  className="btn btn-primary"
                  disabled={!targetDevice || targetDevice.state !== "isolated" || pending}
                  onClick={() => setDialog("release")}
                  title="Only devices the backend reports as isolated can be released"
                >
                  <ShieldCheck size={14} /> release device
                </button>
                <button className="btn btn-ghost" onClick={() => status.refetch()}>
                  re-read status
                </button>
              </div>

              {result.phase !== "idle" && (
                <div
                  className="border p-3.5"
                  style={{
                    borderColor:
                      result.phase === "confirmed"
                        ? "rgba(53,211,153,0.45)"
                        : result.phase === "simulated"
                          ? "rgba(123,108,255,0.5)"
                          : result.phase === "failed"
                            ? "rgba(255,90,90,0.5)"
                            : "rgba(56,225,232,0.4)",
                    background:
                      result.phase === "confirmed"
                        ? "rgba(53,211,153,0.07)"
                        : result.phase === "simulated"
                          ? "rgba(123,108,255,0.09)"
                          : result.phase === "failed"
                            ? "rgba(255,90,90,0.07)"
                            : "rgba(56,225,232,0.05)",
                  }}
                  role="status"
                  aria-live="polite"
                >
                  <div className="flex items-center gap-2.5">
                    <Dot
                      color={
                        result.phase === "confirmed"
                          ? "#35d399"
                          : result.phase === "simulated"
                            ? "#7b6cff"
                            : result.phase === "failed"
                              ? "#ff5a5a"
                              : "#38e1e8"
                      }
                      pulse={result.phase === "pending"}
                    />
                    <p className="font-display text-[12px] font-bold uppercase tracking-[0.14em]">
                      {result.title}
                    </p>
                  </div>
                  <p className="mt-2 text-[12.5px] leading-relaxed text-dim">{result.body}</p>
                  {result.phase === "simulated" && (
                    <p className="mt-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-violet">
                      simulated · not backend confirmed · firewall unchanged
                    </p>
                  )}
                </div>
              )}

              <p className="border-t border-line pt-3 text-[11.5px] leading-relaxed text-faint">
                The frontend never isolates automatically. A confirmation dialog precedes every
                call, and success is only displayed when /api/protection/devices/&lt;uid&gt;/isolate
                (or /release) answers successfully.
              </p>
            </div>
          </Panel>

          {/* isolated devices */}
          <Panel
            idx="06"
            title="Affected devices"
            className="lg:col-span-5"
            right={<SourceBadge isDemo={devices.isDemo} />}
            bodyClass="p-0"
          >
            {isolated.length === 0 ? (
              <EmptyState
                title="No device is isolated"
                body="The backend reports zero isolated devices. Other devices continue to operate normally."
                icon={<ShieldCheck size={22} strokeWidth={1.4} />}
              />
            ) : (
              <ul className="divide-y divide-line">
                {isolated.map((d) => (
                  <li key={d.uid} className="flex items-center gap-3 px-4 py-3">
                    <span className="h-8 w-1 shrink-0 bg-red" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] text-ink">
                        {d.name ?? d.uid}
                      </span>
                      <span className="num block truncate text-[10.5px] text-faint">
                        {d.uid} · last contact {relative(d.lastSeen)}
                      </span>
                    </span>
                    <button
                      className="btn !py-1.5"
                      onClick={() => {
                        setTarget(d.uid);
                        setDialog("release");
                      }}
                    >
                      release
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="border-t border-line px-4 py-3">
              <p className="label mb-2">all device states</p>
              <div className="flex flex-wrap gap-1.5">
                {list.map((d) => (
                  <button
                    key={d.uid}
                    onClick={() => setTarget(d.uid)}
                    title={`${d.name ?? d.uid} — ${STATE_LABEL[d.state]}`}
                    className="chip transition hover:border-cyan/60"
                    style={{ color: STATE_COLOR[d.state] }}
                  >
                    {d.uid}
                  </button>
                ))}
              </div>
            </div>
          </Panel>
        </div>

        {/* history */}
        <Panel
          idx="07"
          title={target ? `Protection history · ${targetDevice?.name ?? target}` : "Protection history"}
          right={
            <>
              <Chip tone="muted">{target ? "device scoped" : "select a device"}</Chip>
              <SourceBadge isDemo={history.isDemo} />
            </>
          }
        >
          {!target ? (
            <EmptyState
              title="No device selected"
              body="Pick a target above to load /api/protection/devices/<uid>/history."
              icon={<ShieldAlert size={22} strokeWidth={1.4} />}
            />
          ) : history.isLoading ? (
            <LoadingBlock rows={4} />
          ) : records.length === 0 ? (
            <EmptyState
              title="No protection records"
              body="The backend returned no isolation or release entries for this device."
            />
          ) : (
            <ol className="relative ml-1 border-l border-line pl-5">
              {records.map((p) => {
                const simulated = p.result === "simulated" || p.source === "simulation";
                return (
                  <li key={p.id} className="relative pb-5 last:pb-0">
                    <span
                      className="absolute -left-[27px] top-1.5 h-2.5 w-2.5 border"
                      style={{
                        background: simulated
                          ? "#7b6cff"
                          : p.action.includes("release")
                            ? "#35d399"
                            : "#ff5a5a",
                        borderColor: "#0a1017",
                      }}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-[11.5px] font-bold uppercase tracking-[0.14em]">
                        {p.action === "isolate"
                          ? "Isolation applied"
                          : p.action === "release"
                            ? "Isolation released"
                            : p.action}
                      </span>
                      <Chip tone={simulated ? "warn" : "muted"}>
                        {simulated ? "simulated" : orDash(p.result)}
                      </Chip>
                      <span className="num text-[10.5px] text-faint">{formatDate(p.ts)}</span>
                    </div>
                    <p className="mt-1 text-[12.5px] text-dim">{orDash(p.reason)}</p>
                    <p className="num mt-0.5 text-[10.5px] text-faint">
                      source {orDash(p.source)} · device {orDash(p.deviceUid)}
                    </p>
                  </li>
                );
              })}
            </ol>
          )}
        </Panel>
      </Body>

      <ConfirmDialog
        open={dialog !== null}
        title={dialog === "isolate" ? "Confirm isolation" : "Confirm release"}
        tone={dialog === "isolate" ? "danger" : "primary"}
        busy={pending}
        confirmLabel={dialog === "isolate" ? "isolate now" : "release now"}
        onCancel={() => setDialog(null)}
        onConfirm={execute}
        body={
          <div className="space-y-3">
            <p>
              {dialog === "isolate" ? (
                <>
                  Isolate <strong className="text-ink">{targetDevice?.name ?? target}</strong> from
                  the network? The backend will apply a firewall rule for this device only; all
                  other devices keep operating normally.
                </>
              ) : (
                <>
                  Release <strong className="text-ink">{targetDevice?.name ?? target}</strong> from
                  isolation? Recovery verification remains a separate step in Device Recovery.
                </>
              )}
            </p>
            <div className="inset p-3">
              <Field k="Device UID" v={<span className="text-[11.5px]">{orDash(target)}</span>} />
              <Field k="Current state" v={STATE_LABEL[targetDevice?.state ?? "unknown"]} />
              <Field k="Reason" v={reason.trim() || "—"} />
            </div>
            <p className="text-[11.5px] text-faint">
              The operation succeeds only if the backend responds positively. A failure is reported
              as a failure.
            </p>
          </div>
        }
      />
    </>
  );
}

/** Demo payload for /api/protection/status, shaped like the adapter output. */
function DEMO_DASHBOARD_PROTECTION() {
  return {
    status: "ready",
    firewall: undefined as string | undefined,
    ruleCount: undefined as number | undefined,
    isolatedCount: DEMO_DEVICES.filter((d) => d.state === "isolated").length,
    checkedAt: new Date().toISOString(),
    raw: { status: "ready", isolated_count: 1 } as Record<string, unknown>,
  };
}
