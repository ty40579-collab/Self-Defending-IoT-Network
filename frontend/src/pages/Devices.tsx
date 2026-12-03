/**
 * pages/Devices.tsx — module 04
 * Device inventory: dense mono table, search / filter / sort,
 * inspector drawer, registration through POST /api/devices.
 */

import { useMemo, useState } from "react";
import { Plus, Search, Radio } from "lucide-react";
import { Body, PageHeader } from "@/components/PageHeader";
import {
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
  createDevice,
  fetchDevices,
  markDeviceSeen,
  type DeviceRec,
} from "@/core/api";
import { DEMO_DEVICES } from "@/data/sample";
import {
  STATE_COLOR,
  STATE_LABEL,
  formatTime,
  orDash,
  relative,
} from "@/core/format";
import { useApp } from "@/core/store";
import plate from "@/assets/devices-still.jpg";

type SortKey = "name" | "lastSeen" | "state" | "type";

export default function Devices() {
  const devices = useResource(fetchDevices, DEMO_DEVICES, []);
  const { notify, simulation } = useApp();

  const [q, setQ] = useState("");
  const [stateF, setStateF] = useState("all");
  const [typeF, setTypeF] = useState("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({
    key: "name",
    dir: 1,
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [regOpen, setRegOpen] = useState(false);
  const [reg, setReg] = useState({ device_uid: "", name: "", type: "" });
  const [regBusy, setRegBusy] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [seenBusy, setSeenBusy] = useState(false);

  const list = devices.data ?? [];

  const types = useMemo(
    () => [...new Set(list.map((d) => d.type).filter(Boolean))].sort() as string[],
    [list],
  );

  const rows = useMemo(() => {
    const query = q.trim().toLowerCase();
    const rank: Record<string, number> = {
      isolated: 0,
      recovering: 1,
      unknown: 2,
      registered: 3,
      inactive: 4,
      online: 5,
    };
    return list
      .filter((d) => {
        const okQ =
          !query ||
          d.uid.toLowerCase().includes(query) ||
          (d.name ?? "").toLowerCase().includes(query) ||
          (d.ip ?? "").toLowerCase().includes(query) ||
          (d.type ?? "").toLowerCase().includes(query);
        const okS = stateF === "all" || d.state === stateF;
        const okT = typeF === "all" || d.type === typeF;
        return okQ && okS && okT;
      })
      .sort((a, b) => {
        const dir = sort.dir;
        if (sort.key === "lastSeen") {
          const av = a.lastSeen ? new Date(String(a.lastSeen)).getTime() : 0;
          const bv = b.lastSeen ? new Date(String(b.lastSeen)).getTime() : 0;
          return (av - bv) * dir;
        }
        if (sort.key === "state") return (rank[a.state] - rank[b.state]) * dir;
        const av = String(sort.key === "name" ? a.name ?? a.uid : a.type ?? "").toLowerCase();
        const bv = String(sort.key === "name" ? b.name ?? b.uid : b.type ?? "").toLowerCase();
        return av.localeCompare(bv) * dir;
      });
  }, [list, q, stateF, typeF, sort]);

  const sel: DeviceRec | null = list.find((d) => d.uid === selected) ?? null;
  const counts = {
    registered: list.length,
    online: list.filter((d) => d.state === "online").length,
    isolated: list.filter((d) => d.state === "isolated").length,
    unknown: list.filter((d) => d.state === "unknown").length,
  };

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: 1 }));

  const submitRegistration = async () => {
    if (!reg.device_uid.trim() || !reg.name.trim()) {
      setRegError("Both device identifier and device name are required by the backend.");
      return;
    }
    setRegBusy(true);
    setRegError(null);
    const res = await createDevice({
      device_uid: reg.device_uid.trim(),
      name: reg.name.trim(),
      ...(reg.type.trim() ? { device_type: reg.type.trim() } : {}),
    });
    setRegBusy(false);
    if (res.ok) {
      notify({
        tone: "ok",
        title: "Device registered",
        body: `${reg.device_uid.trim()} was accepted by the backend.`,
      });
      setRegOpen(false);
      setReg({ device_uid: "", name: "", type: "" });
      devices.refetch();
    } else {
      setRegError(
        `${res.error.message} — the device was NOT registered. Nothing was sent to the network.`,
      );
    }
  };

  const markSeen = async () => {
    if (!sel) return;
    setSeenBusy(true);
    const res = await markDeviceSeen(sel.uid);
    setSeenBusy(false);
    if (res.ok) {
      notify({ tone: "ok", title: "Seen recorded", body: `Backend acknowledged ${sel.uid}.` });
      devices.refetch();
    } else {
      notify({
        tone: "error",
        title: "Not recorded",
        body: `${res.error.message} — no change was made.`,
      });
    }
  };

  return (
    <>
      <PageHeader
        idx="04"
        kicker="device management"
        title="The inventory, unvarnished"
        description="Every registered device with the identifiers, lifecycle state and last-contact time the backend reports. Registration writes through POST /api/devices and is only reported as done when the response says so."
        actions={
          <>
            <SourceBadge isDemo={devices.isDemo} />
            <button className="btn btn-primary" onClick={() => setRegOpen(true)}>
              <Plus size={14} /> register device
            </button>
          </>
        }
      >
        <img
          src={plate}
          alt=""
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[46%] object-cover opacity-[0.42] [mask-image:linear-gradient(to_left,black_5%,transparent_92%)] lg:block"
        />
      </PageHeader>

      <Body>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Panel idx="01" title="Registered" bodyClass="p-4">
            <Stat label="total devices" value={counts.registered} tone="cyan" />
          </Panel>
          <Panel idx="02" title="Active" bodyClass="p-4">
            <Stat label="online" value={counts.online} tone="emerald" />
          </Panel>
          <Panel idx="03" title="Isolated" bodyClass="p-4">
            <Stat label="firewalled" value={counts.isolated} tone="red" />
          </Panel>
          <Panel idx="04" title="Unclassified" bodyClass="p-4">
            <Stat label="state unknown" value={counts.unknown} tone="amber" />
          </Panel>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <Panel
            idx="05"
            title="Device inventory"
            className="xl:col-span-8"
            right={
              <>
                <span className="source-strip text-faint">{rows.length} rows</span>
                <SourceBadge isDemo={devices.isDemo} />
              </>
            }
            bodyClass="p-0"
          >
            <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
              <div className="relative min-w-[200px] flex-1">
                <Search
                  size={13}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint"
                />
                <input
                  className="input !pl-8"
                  placeholder="search uid, name, address, type"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  aria-label="Search devices"
                />
              </div>
              <select
                className="select w-auto min-w-[140px]"
                value={stateF}
                onChange={(e) => setStateF(e.target.value)}
                aria-label="Filter by state"
              >
                {["all", "registered", "online", "inactive", "isolated", "recovering", "unknown"].map((s) => (
                  <option key={s} value={s}>
                    state: {s}
                  </option>
                ))}
              </select>
              <select
                className="select w-auto min-w-[140px]"
                value={typeF}
                onChange={(e) => setTypeF(e.target.value)}
                aria-label="Filter by type"
              >
                <option value="all">type: all</option>
                {types.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {devices.isLoading ? (
              <div className="p-4">
                <LoadingBlock rows={6} />
              </div>
            ) : devices.status === "error" ? (
              <div className="p-4">
                <ErrorState
                  message={devices.error?.message}
                  onRetry={devices.refetch}
                  hint="No demonstration dataset is attached."
                />
              </div>
            ) : rows.length === 0 ? (
              <EmptyState
                title="No devices match"
                body="Clear the filters, or register a device to populate the inventory."
              />
            ) : (
              <div className="scroll-y max-h-[560px] overflow-x-auto">
                <table className="tbl">
                  <thead>
                    <tr>
                      {(
                        [
                          ["state", "State"],
                          ["name", "Device"],
                          ["type", "Type"],
                          ["lastSeen", "Last seen"],
                        ] as Array<[SortKey, string]>
                      ).map(([key, label]) => (
                        <th key={key}>
                          <button
                            onClick={() => toggleSort(key)}
                            className="flex items-center gap-1.5 uppercase tracking-[0.16em] transition hover:text-cyan"
                          >
                            {label}
                            <span className={sort.key === key ? "text-cyan" : "text-[#33445a]"}>
                              {sort.key === key ? (sort.dir === 1 ? "▲" : "▼") : "▽"}
                            </span>
                          </button>
                        </th>
                      ))}
                      <th>Identifier</th>
                      <th>Address</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((d) => (
                      <tr
                        key={d.uid}
                        data-selected={d.uid === selected}
                        onClick={() => setSelected(d.uid)}
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelected(d.uid);
                          }
                        }}
                        className="cursor-pointer"
                      >
                        <td>
                          <span className="flex items-center gap-2">
                            <Dot color={STATE_COLOR[d.state]} pulse={d.state === "online"} />
                            <span
                              className="font-mono text-[10px] uppercase tracking-[0.12em]"
                              style={{ color: STATE_COLOR[d.state] }}
                            >
                              {STATE_LABEL[d.state]}
                            </span>
                          </span>
                        </td>
                        <td className="text-ink">{d.name ?? <span className="text-faint">Unnamed</span>}</td>
                        <td className="text-dim">{orDash(d.type)}</td>
                        <td className="num text-dim">
                          {relative(d.lastSeen)}
                          <span className="ml-2 text-faint">{formatTime(d.lastSeen)}</span>
                        </td>
                        <td className="num text-[11.5px] text-faint">{d.uid}</td>
                        <td className="num text-[11.5px] text-faint">{orDash(d.ip)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>

          {/* inspector */}
          <div className="space-y-4 xl:col-span-4">
            <Panel
              idx="06"
              title={sel ? "Device inspector" : "Inspector"}
              right={sel && <SourceBadge isDemo={devices.isDemo} />}
            >
              {!sel ? (
                <EmptyState
                  title="No device selected"
                  body="Select a row to open the full record, including fields the backend reports that this UI does not model."
                  icon={<Radio size={22} strokeWidth={1.4} />}
                />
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
                  <Field k="Name" v={orDash(sel.name)} />
                  <Field k="Type" v={orDash(sel.type)} />
                  <Field k="Raw status" v={orDash(sel.statusRaw)} />
                  <Field k="Address" v={orDash(sel.ip)} />
                  <Field k="Last seen" v={`${relative(sel.lastSeen)} · ${formatTime(sel.lastSeen)}`} />
                  <Field k="Recorded fields" v={`${sel.extra.length} additional`} />

                  {sel.extra.length > 0 && (
                    <div className="inset mt-3 scroll-y max-h-[168px] p-3">
                      <dl className="space-y-1.5">
                        {sel.extra.map((x) => (
                          <div key={x.key} className="flex items-start justify-between gap-3">
                            <dt className="font-mono text-[10.5px] uppercase tracking-[0.1em] text-faint">
                              {x.key}
                            </dt>
                            <dd className="num max-w-[60%] break-all text-right text-[11.5px] text-dim">
                              {x.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      className="btn"
                      disabled={seenBusy}
                      onClick={markSeen}
                      title="POST /api/devices/<uid>/seen"
                    >
                      {seenBusy ? "sending…" : "mark seen"}
                    </button>
                    <a
                      className="btn btn-ghost"
                      href={`#/monitoring?uid=${encodeURIComponent(sel.uid)}`}
                    >
                      monitoring record
                    </a>
                    <a className="btn btn-ghost" href={`#/defence?uid=${encodeURIComponent(sel.uid)}`}>
                      defence
                    </a>
                  </div>
                  <p className="mt-3 text-[11.5px] leading-relaxed text-faint">
                    Status changes are written by the backend only
                    (PATCH /api/devices/&lt;uid&gt;/status). This interface does not rewrite
                    lifecycle state locally{simulation ? ", even in simulation mode" : ""}.
                  </p>
                </>
              )}
            </Panel>
          </div>
        </div>
      </Body>

      <ConfirmDialog
        open={regOpen}
        title="Register device"
        tone="primary"
        busy={regBusy}
        error={regError}
        confirmLabel="send to backend"
        onCancel={() => {
          setRegOpen(false);
          setRegError(null);
        }}
        onConfirm={submitRegistration}
        body={
          <div className="space-y-3">
            <p>
              The identifier must be unique. The device will not appear in the network until the
              backend accepts the record.
            </p>
            <label className="block">
              <span className="label">device_uid *</span>
              <input
                className="input mt-1.5"
                value={reg.device_uid}
                onChange={(e) => setReg({ ...reg, device_uid: e.target.value })}
                placeholder="e.g. cam-yard-03"
                autoFocus
              />
            </label>
            <label className="block">
              <span className="label">name *</span>
              <input
                className="input mt-1.5"
                value={reg.name}
                onChange={(e) => setReg({ ...reg, name: e.target.value })}
                placeholder="e.g. Yard Camera"
              />
            </label>
            <label className="block">
              <span className="label">type</span>
              <input
                className="input mt-1.5"
                value={reg.type}
                onChange={(e) => setReg({ ...reg, type: e.target.value })}
                placeholder="e.g. camera"
              />
            </label>
            {!regError && (
              <p className="text-[11.5px] text-faint">
                Backend unreachable? The dialog will report the failure and nothing will be
                created.
              </p>
            )}
          </div>
        }
      />
    </>
  );
}
