/**
 * pages/Health.tsx — module 08
 * System health. Components the backend does not mention are
 * reported as UNKNOWN — never as healthy.
 */

import { RefreshCw } from "lucide-react";
import { Body, PageHeader } from "@/components/PageHeader";
import { RingGauge } from "@/components/charts";
import {
  Chip,
  Dot,
  EmptyState,
  ErrorState,
  Field,
  LoadingBlock,
  Panel,
  SourceBadge,
} from "@/components/ui";
import { useResource } from "@/core/useResource";
import { fetchHealth } from "@/core/api";
import { DEMO_HEALTH } from "@/data/sample";
import {
  HEALTH_COLOR,
  HEALTH_LABEL,
  formatTime,
  int,
  orDash,
  relative,
  type HealthState,
} from "@/core/format";

const INDEX: Record<HealthState, number | null> = {
  healthy: 1,
  degraded: 0.55,
  error: 0,
  unknown: null,
};

export default function Health() {
  const health = useResource(fetchHealth, DEMO_HEALTH, [], 30000);

  const components = health.data?.components ?? [];
  const reported = components.filter((c) => c.reported);
  const overall = health.data?.overall;

  const values = components.map((c) => INDEX[c.status]).filter((v): v is number => v !== null);
  const index = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const unknownCount = components.filter((c) => c.status === "unknown").length;

  const indexColor =
    index === null ? "#6c819a" : index > 0.85 ? "#35d399" : index > 0.5 ? "#f5b544" : "#ff5a5a";

  return (
    <>
      <PageHeader
        idx="08"
        kicker="system health"
        title="Six components, no optimistic guesses"
        description="Flask, SQLite, the MQTT collector, the intelligence pipeline, the protection subsystem and the nftables integration. Anything the health payload does not mention stays unknown."
        actions={
          <>
            <SourceBadge isDemo={health.isDemo} />
            <button className="btn" onClick={health.refetch}>
              <RefreshCw size={14} /> refresh
            </button>
            <Chip tone="muted">auto-refresh 30 s</Chip>
          </>
        }
      />

      <Body>
        {health.status === "error" && (
          <ErrorState
            message={health.error?.message}
            onRetry={health.refetch}
            hint="No demonstration dataset is attached to /api/health."
          />
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Panel
            idx="01"
            title="Health summary"
            className="lg:col-span-4"
            right={<SourceBadge isDemo={health.isDemo} />}
          >
            <div className="flex flex-col items-center gap-4 py-2">
              <RingGauge
                value={index}
                color={indexColor}
                label="component availability"
                caption={
                  index === null
                    ? "no component states reported"
                    : `derived from ${values.length} reported state(s)`
                }
              />
              <div className="grid w-full grid-cols-3 gap-3 border-t border-line pt-4 text-center">
                <div>
                  <p className="kpi-value text-[22px] text-emerald">
                    {components.filter((c) => c.status === "healthy").length}
                  </p>
                  <p className="label mt-1">healthy</p>
                </div>
                <div>
                  <p className="kpi-value text-[22px] text-amber">
                    {components.filter((c) => c.status === "degraded").length}
                  </p>
                  <p className="label mt-1">degraded</p>
                </div>
                <div>
                  <p className="kpi-value text-[22px] text-faint">{unknownCount}</p>
                  <p className="label mt-1">unknown</p>
                </div>
              </div>
              <Field
                k="Overall state"
                v={
                  overall ? (
                    <span className="flex items-center justify-end gap-2">
                      <Dot color={HEALTH_COLOR[overall]} />
                      {HEALTH_LABEL[overall]}
                    </span>
                  ) : (
                    <span className="text-faint">Not reported</span>
                  )
                }
              />
              <Field k="Last check" v={`${relative(health.data?.checkedAt)} · ${formatTime(health.data?.checkedAt)}`} />
              <Field k="Components reported" v={`${reported.length} / ${components.length}`} />
            </div>
          </Panel>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-8">
            {health.isLoading ? (
              <div className="sm:col-span-2">
                <LoadingBlock rows={6} />
              </div>
            ) : components.length === 0 ? (
              <div className="sm:col-span-2">
                <EmptyState
                  title="No components in payload"
                  body="The backend did not return a recognisable health structure. The adapter's component aliases may need updating — see INTEGRATION.md."
                />
              </div>
            ) : (
              components.map((c, i) => (
                <Panel
                  key={c.key}
                  idx={`0${i + 2}`}
                  title={c.label}
                  right={
                    <>
                      {!c.reported && <Chip tone="muted">not reported</Chip>}
                      <span
                        className="chip"
                        style={{
                          color: HEALTH_COLOR[c.status],
                          borderColor: `${HEALTH_COLOR[c.status]}66`,
                        }}
                      >
                        {HEALTH_LABEL[c.status]}
                      </span>
                    </>
                  }
                >
                  <div className="flex items-start gap-3">
                    <span className="mt-1.5">
                      <Dot
                        color={HEALTH_COLOR[c.status]}
                        pulse={c.status === "healthy"}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] leading-relaxed text-dim">
                        {c.detail ?? (
                          <span className="text-faint">
                            {c.reported
                              ? "No detail field in the payload"
                              : "Component absent from the payload — status unknown"}
                          </span>
                        )}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-x-6 gap-y-1.5">
                        <span className="label">
                          latency{" "}
                          <span className="num text-dim">
                            {c.latencyMs != null ? `${int(c.latencyMs)} ms` : "not measured"}
                          </span>
                        </span>
                        <span className="label">
                          last check{" "}
                          <span className="num text-dim">{relative(c.lastCheck)}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                </Panel>
              ))
            )}
          </div>
        </div>

        <Panel
          idx="09"
          title="Error information"
          right={<Chip tone="muted">as reported</Chip>}
        >
          {health.error ? (
            <div className="space-y-2">
              <p className="font-mono text-[11.5px] uppercase tracking-[0.12em] text-red">
                {health.error.kind} · {orDash(health.error.status)} · {health.error.route}
              </p>
              <p className="text-[12.5px] text-dim">{health.error.message}</p>
              <p className="text-[11.5px] text-faint">
                Reachability is re-probed every 30 seconds and from the status pill in the top bar.
              </p>
            </div>
          ) : (
            <p className="text-[12.5px] text-dim">
              No transport error. Component-level failures, if any, are listed on the cards above
              exactly as the backend reports them.
            </p>
          )}
        </Panel>
      </Body>
    </>
  );
}
