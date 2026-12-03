/**
 * pages/Intelligence.tsx — module 09
 * Intelligence & baseline management. Baseline creation,
 * anomaly detection and threat assessment are three different
 * operations and are presented as such.
 */

import { useState } from "react";
import { FlaskConical, ScanSearch, Gavel } from "lucide-react";
import { Body, PageHeader } from "@/components/PageHeader";
import { BarList } from "@/components/charts";
import {
  Chip,
  ConfirmDialog,
  Dot,
  EmptyState,
  ErrorState,
  Field,
  LoadingBlock,
  Panel,
  SeverityChip,
  SourceBadge,
  Stat,
} from "@/components/ui";
import { useResource } from "@/core/useResource";
import {
  createBaseline,
  fetchDevices,
  fetchDeviceThreatDetails,
  fetchIntelligenceSummary,
  type DeviceThreatDetails,
} from "@/core/api";
import { DEMO_DEVICES, DEMO_INTELLIGENCE, DEMO_THREATS } from "@/data/sample";
import { formatDate, fixed, int, orDash, relative } from "@/core/format";
import { useApp } from "@/core/store";
import plate from "@/assets/plot-plate.jpg";

type Phase = "idle" | "pending" | "confirmed" | "simulated" | "failed";

export default function Intelligence() {
  const devices = useResource(fetchDevices, DEMO_DEVICES, []);
  const summary = useResource(fetchIntelligenceSummary, DEMO_INTELLIGENCE, []);
  const { simulation, notify } = useApp();

  const [target, setTarget] = useState<string | null>(null);
  const [dialog, setDialog] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  const threats = useResource<DeviceThreatDetails>(
    async (signal) => {
      if (!target) return { ok: true, data: { device: {}, baseline: null, assessments: [] }, status: 0, route: "(no device selected)" };
      return fetchDeviceThreatDetails(target, signal);
    },
    target ? {
      device: {},
      baseline: (() => {
        const item = DEMO_INTELLIGENCE.baselines.find((b) => b.uid === target);
        return item && item.status === "ready" ? { sampleCount: item.samples, modelVersion: item.method, trainedAt: item.updatedAt } : null;
      })(),
      assessments: DEMO_THREATS.filter((t) => t.deviceUid === target),
    } : null,
    [target],
  );

  const s = (summary.data ?? {}) as Record<string, any>;
  // The backend summary reports a count of trained baselines, not a per-device list.
  // Per-device baseline details arrive inside /threats for a selected device.
  const trainedBaselineCount = Number(s.trained_baselines ?? (summary.isDemo ? DEMO_INTELLIGENCE.summary.baselined : 0));
  const baselines: Array<{
    uid: string;
    status?: string;
    samples?: number | null;
    updatedAt?: unknown;
    method?: string;
  }> = summary.isDemo ? DEMO_INTELLIGENCE.baselines : [];

  const deviceList = devices.data ?? [];



  const runBaseline = async () => {
    if (!target) return;
    setPending(true);
    setPhase("pending");
    setMessage("Sending baseline request…");
    const res = await createBaseline(target);
    setPending(false);

    if (res.ok) {
      setPhase("confirmed");
      setMessage(
        `The backend accepted the baseline operation for ${target}. Response fields: ${
          Object.keys((res.data as Record<string, unknown>) ?? {}).join(", ") || "(empty body)"
        }.`,
      );
      notify({ tone: "ok", title: "Baseline updated", body: target });
      summary.refetch();
      threats.refetch();
      setDialog(false);
      return;
    }

    if (simulation && (res.error.kind === "network" || res.error.kind === "timeout")) {
      setPhase("simulated");
      setMessage(
        `Backend unreachable (${res.error.message}). A SIMULATED baseline request was recorded locally — no model was refitted and no baseline changed.`,
      );
      notify({ tone: "warn", title: "Simulated, not confirmed", body: target });
      setDialog(false);
      return;
    }

    setPhase("failed");
    setMessage(
      `${res.error.message}. The baseline was NOT created or updated — detection continues against the previous baseline.`,
    );
    notify({ tone: "error", title: "Baseline not updated", body: res.error.message });
    setDialog(false);
  };

  const targetDevice = deviceList.find((d) => d.uid === target) ?? null;
  const targetBaseline = threats.data?.baseline ? {
    uid: target ?? "",
    status: "trained",
    samples: threats.data.baseline.sampleCount,
    updatedAt: threats.data.baseline.trainedAt,
    method: threats.data.baseline.modelVersion,
  } : (summary.isDemo ? baselines.find((b) => b.uid === target) ?? null : null);

  const concepts = [
    {
      idx: "a",
      icon: <FlaskConical size={16} strokeWidth={1.6} />,
      title: "Baseline creation",
      route: "POST /intelligence/devices/<uid>/baseline",
      body: "Fits the device's normal behaviour model from recent samples. Changes what is considered normal — it does not judge anything.",
      tone: "#38e1e8",
    },
    {
      idx: "b",
      icon: <ScanSearch size={16} strokeWidth={1.6} />,
      title: "Anomaly detection",
      route: "Isolation Forest + Median Absolute Deviation",
      body: "Scores incoming telemetry against the baseline. Produces a score or deviation — no severity, no decision.",
      tone: "#8fb6ff",
    },
    {
      idx: "c",
      icon: <Gavel size={16} strokeWidth={1.6} />,
      title: "Threat assessment",
      route: "assessment stage",
      body: "Turns detection output into a severity and an affected device. Isolation still requires an operator to press the button.",
      tone: "#f5b544",
    },
  ];

  return (
    <>
      <PageHeader
        idx="09"
        kicker="intelligence & baselines"
        title="What the model believes is normal"
        description="Baseline management for the Isolation Forest and MAD pipeline: which devices have a baseline, how many samples it was fitted on, and what the detector has raised since."
        actions={
          <>
            <SourceBadge isDemo={summary.isDemo} />
            <Chip tone="muted">manual baseline operations</Chip>
          </>
        }
      >
        <img
          src={plate}
          alt=""
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[42%] object-cover opacity-[0.35] [mask-image:linear-gradient(to_left,black_10%,transparent_90%)] lg:block"
        />
      </PageHeader>

      <Body>
        {summary.status === "error" && (
          <ErrorState message={summary.error?.message} onRetry={summary.refetch} />
        )}

        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          <Panel idx="01" title="Baselined" bodyClass="p-4">
            <Stat label="devices" value={int(s.baselined)} tone="cyan" />
          </Panel>
          <Panel idx="02" title="Fleet" bodyClass="p-4">
            <Stat label="registered devices" value={int(s.total_devices ?? deviceList.length)} />
          </Panel>
          <Panel idx="03" title="Window" bodyClass="p-4">
            <Stat label="samples per fit" value={int(s.window_samples)} tone="ink" />
          </Panel>
          <Panel idx="04" title="Contamination" bodyClass="p-4">
            <Stat label="isolation forest" value={orDash(s.if_contamination)} tone="amber" />
          </Panel>
          <Panel idx="05" title="MAD threshold" bodyClass="p-4">
            <Stat label="deviation cut-off" value={orDash(s.mad_threshold)} tone="violet" />
          </Panel>
          <Panel idx="06" title="Last fit" bodyClass="p-4">
            <Stat label="model refresh" value={relative(s.last_fit)} tone="faint" />
          </Panel>
        </div>

        {/* three operations */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {concepts.map((c) => (
            <Panel key={c.idx} idx={c.idx} title={c.title}>
              <div className="flex items-start gap-3">
                <span style={{ color: c.tone }}>{c.icon}</span>
                <div>
                  <p className="text-[12.5px] leading-relaxed text-dim">{c.body}</p>
                  <p className="num mt-2.5 break-all text-[10.5px] uppercase tracking-[0.1em] text-faint">
                    {c.route}
                  </p>
                </div>
              </div>
            </Panel>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* baseline table */}
          <Panel
            idx="07"
            title="Device baselines"
            className="lg:col-span-7"
            right={
              <>
                <Chip tone="muted">{trainedBaselineCount} trained</Chip>
                <SourceBadge isDemo={summary.isDemo} />
              </>
            }
            bodyClass="p-0"
          >
            {summary.isLoading ? (
              <div className="p-4">
                <LoadingBlock rows={5} />
              </div>
            ) : baselines.length === 0 ? (
              <EmptyState
                title={trainedBaselineCount > 0 ? "Baseline count reported" : "No trained baselines reported"}
                body={trainedBaselineCount > 0
                  ? `${trainedBaselineCount} device baseline(s) are stored by the backend. Select a device and inspect its threat details to view its individual baseline metadata.`
                  : "Train a baseline after collecting at least 20 valid telemetry samples from a known-normal period."}
              />
            ) : (
              <div className="scroll-y max-h-[460px] overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Device</th>
                      <th>Status</th>
                      <th>Samples</th>
                      <th>Method</th>
                      <th>Updated</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {baselines.map((b) => {
                      const dev = deviceList.find((d) => d.uid === b.uid);
                      const ready = ["ready", "ok", "trained", "active"].includes(
                        String(b.status ?? "").toLowerCase(),
                      );
                      const on = target === b.uid;
                      return (
                        <tr
                          key={b.uid}
                          data-selected={on}
                          className="cursor-pointer"
                          onClick={() => setTarget(b.uid)}
                        >
                          <td>
                            <span className="flex items-center gap-2">
                              <Dot color={ready ? "#35d399" : "#f5b544"} />
                              <span className="text-ink">{dev?.name ?? b.uid}</span>
                            </span>
                            <span className="num ml-6 block text-[10.5px] text-faint">{b.uid}</span>
                          </td>
                          <td>
                            <Chip tone={ready ? "ok" : "warn"}>{orDash(b.status)}</Chip>
                          </td>
                          <td className="num text-dim">
                            {b.samples == null ? <span className="text-faint">—</span> : int(b.samples)}
                          </td>
                          <td className="num text-[11.5px] text-faint">{orDash(b.method)}</td>
                          <td className="num text-[11.5px] text-faint">
                            {b.updatedAt ? relative(b.updatedAt) : "never"}
                          </td>
                          <td className="text-right">
                            <button
                              className="btn !py-1.5"
                              onClick={(e) => {
                                e.stopPropagation();
                                setTarget(b.uid);
                                setDialog(true);
                              }}
                            >
                              fit
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <div className="border-t border-line px-4 py-3">
              <p className="label mb-2">reported intelligence totals</p>
              <BarList
                rows={[
                  { key: "baselines", label: "Trained device baselines", value: Number.isFinite(trainedBaselineCount) ? trainedBaselineCount : null, color: "#35d399" },
                  { key: "assessed", label: "Devices assessed", value: Number.isFinite(Number(s.assessed_devices)) ? Number(s.assessed_devices) : null, color: "#8fb6ff" },
                ]}
              />
            </div>
          </Panel>

          {/* device intelligence */}
          <div className="space-y-4 lg:col-span-5">
            <Panel
              idx="08"
              title="Device intelligence"
              right={target && <SourceBadge isDemo={threats.isDemo} />}
            >
              <label className="block">
                <span className="label">select device</span>
                <select
                  className="select mt-1.5"
                  value={target ?? ""}
                  onChange={(e) => setTarget(e.target.value || null)}
                >
                  <option value="">none selected…</option>
                  {deviceList.map((d) => (
                    <option key={d.uid} value={d.uid}>
                      {d.name ?? d.uid}
                    </option>
                  ))}
                </select>
              </label>

              {!target ? (
                <div className="mt-3">
                  <EmptyState
                    title="No device selected"
                    body="Choose a device to load its baseline record and threat history."
                  />
                </div>
              ) : (
                <div className="mt-3 space-y-0">
                  <Field k="Device UID" v={<span className="text-[11.5px]">{target}</span>} />
                  <Field k="Baseline status" v={orDash(targetBaseline?.status ?? "not in summary")} />
                  <Field
                    k="Samples"
                    v={
                      targetBaseline?.samples == null ? (
                        <span className="text-faint">Not reported</span>
                      ) : (
                        int(targetBaseline.samples)
                      )
                    }
                  />
                  <Field k="Last fit" v={targetBaseline?.updatedAt ? formatDate(targetBaseline.updatedAt) : "Never"} />
                  <Field k="Model" v={orDash(targetBaseline?.method ?? "isolation_forest + mad")} />

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      className="btn btn-primary"
                      onClick={() => setDialog(true)}
                      title="POST /api/intelligence/devices/<uid>/baseline"
                    >
                      create / update baseline
                    </button>
                    <a
                      className="btn btn-ghost"
                      href={`#/threats`}
                      title="Threat history for detection output"
                    >
                      detection output
                    </a>
                  </div>
                </div>
              )}

              {phase !== "idle" && (
                <div
                  className="mt-4 border p-3.5"
                  role="status"
                  aria-live="polite"
                  style={{
                    borderColor:
                      phase === "confirmed"
                        ? "rgba(53,211,153,0.45)"
                        : phase === "simulated"
                          ? "rgba(123,108,255,0.5)"
                          : phase === "failed"
                            ? "rgba(255,90,90,0.5)"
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
                      ? "Backend accepted"
                      : phase === "simulated"
                        ? "Simulated — not confirmed"
                        : phase === "failed"
                          ? "Not updated"
                          : "Working…"}
                  </p>
                  <p className="mt-2 break-words text-[12.5px] leading-relaxed text-dim">
                    {message}
                  </p>
                </div>
              )}
            </Panel>

            <Panel idx="09" title="Threat history" right={<SourceBadge isDemo={threats.isDemo} />}>
              {!target ? (
                <EmptyState title="No device selected" body="Threats load per device." />
              ) : threats.isLoading ? (
                <LoadingBlock rows={3} />
              ) : (threats.data?.assessments ?? []).length === 0 ? (
                <EmptyState
                  title="No threats recorded"
                  body="The backend returned no detection records for this device."
                />
              ) : (
                <ul className="divide-y divide-line">
                  {(threats.data?.assessments ?? []).map((t) => (
                    <li key={t.id} className="py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <SeverityChip severity={t.severity} />
                        <Chip tone="muted">{orDash(t.method)}</Chip>
                        <span className="num text-[10.5px] text-faint">{formatDate(t.ts)}</span>
                      </div>
                      <p className="mt-1.5 text-[12.5px] text-dim">{orDash(t.description)}</p>
                      <p className="num mt-1 text-[11px] text-faint">
                        score {t.score == null ? "not reported" : fixed(t.score, 3)} · deviation{" "}
                        {t.deviation == null ? "not reported" : fixed(t.deviation, 2)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      </Body>

      <ConfirmDialog
        open={dialog}
        title="Fit baseline"
        tone="primary"
        busy={pending}
        confirmLabel="run baseline"
        onCancel={() => setDialog(false)}
        onConfirm={runBaseline}
        body={
          <div className="space-y-3">
            <p>
              Create or refresh the baseline for{" "}
              <strong className="text-ink">{targetDevice?.name ?? target}</strong>? This refits the
              model on recent samples. It does not isolate anything and does not change threat
              scores retroactively.
            </p>
            <div className="inset p-3">
              <Field k="Device UID" v={<span className="text-[11.5px]">{orDash(target)}</span>} />
              <Field k="Current baseline" v={orDash(targetBaseline?.status ?? "not reported")} />
              <Field k="Samples now" v={targetBaseline?.samples == null ? "Not reported" : int(targetBaseline.samples)} />
            </div>
            <p className="text-[11.5px] text-faint">
              Success is reported only when the backend accepts the request.
            </p>
          </div>
        }
      />
    </>
  );
}
