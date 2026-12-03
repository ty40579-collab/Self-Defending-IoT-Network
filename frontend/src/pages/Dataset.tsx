import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, Download, FileUp, RefreshCw, Search, ShieldAlert, X } from "lucide-react";
import { Body, PageHeader } from "@/components/PageHeader";
import { Chip, Panel, Stat } from "@/components/ui";
import { loadTonIotPreview, parseTonIotCsv, TON_IOT_MIRROR, TON_IOT_SOURCE, type TonIotDataset, type TonIotFlow } from "@/data/tonIot";

type SortKey = "rowId" | "duration" | "bytes" | "srcPackets" | "dstPackets";
const PAGE_SIZE = 20;
const fmt = (n: number | null) => n === null ? "—" : new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n);
const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export default function DatasetPage() {
  const [dataset, setDataset] = useState<TonIotDataset | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [label, setLabel] = useState("all");
  const [attack, setAttack] = useState("all");
  const [protocol, setProtocol] = useState("all");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "rowId", desc: false });
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<TonIotFlow | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const importPreview = async () => {
    setBusy(true); setError("");
    try {
      const controller = new AbortController();
      const result = await loadTonIotPreview(controller.signal);
      setDataset(result); setPage(0); setSelected(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the dataset.");
    } finally { setBusy(false); }
  };

  useEffect(() => { void importPreview(); }, []);

  const importFile = async (file?: File) => {
    if (!file) return;
    setBusy(true); setError("");
    try {
      const result = await parseTonIotCsv(file);
      setDataset(result); setPage(0); setSelected(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read the CSV.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const types = useMemo(() => [...new Set((dataset?.rows ?? []).map(r => r.attackType))].sort(), [dataset]);
  const protocols = useMemo(() => [...new Set((dataset?.rows ?? []).map(r => r.protocol))].sort(), [dataset]);
  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return (dataset?.rows ?? []).filter(r => {
      const textMatch = !query || [r.srcIp, r.dstIp, r.attackType, r.protocol, r.service, r.connectionState].some(v => v.toLowerCase().includes(query));
      return textMatch && (label === "all" || String(r.label) === label) && (attack === "all" || r.attackType === attack) && (protocol === "all" || r.protocol === protocol);
    }).sort((a, b) => {
      const av = sort.key === "bytes" ? (a.srcBytes ?? 0) + (a.dstBytes ?? 0) : (a[sort.key] ?? 0);
      const bv = sort.key === "bytes" ? (b.srcBytes ?? 0) + (b.dstBytes ?? 0) : (b[sort.key] ?? 0);
      return (Number(av) - Number(bv)) * (sort.desc ? -1 : 1);
    });
  }, [dataset, q, label, attack, protocol, sort]);
  const normal = (dataset?.rows ?? []).filter(r => r.label === 0).length;
  const malicious = (dataset?.rows ?? []).filter(r => r.label === 1).length;
  const totalBytes = (dataset?.rows ?? []).reduce((sum, r) => sum + (r.srcBytes ?? 0) + (r.dstBytes ?? 0), 0);
  const attacks = useMemo(() => types.map(type => ({ type, count: (dataset?.rows ?? []).filter(r => r.attackType === type).length })).sort((a,b) => b.count-a.count), [types, dataset]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const exportCsv = () => {
    const headers = ["row_id","src_ip","src_port","dst_ip","dst_port","protocol","service","duration_s","src_bytes","dst_bytes","src_packets","dst_packets","connection_state","label","attack_type"];
    const lines = filtered.map(r => [r.rowId,r.srcIp,r.srcPort,r.dstIp,r.dstPort,r.protocol,r.service,r.duration,r.srcBytes,r.dstBytes,r.srcPackets,r.dstPackets,r.connectionState,r.label,r.attackType].map(csvCell).join(","));
    const blob = new Blob([[headers.join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a");
    a.href = url; a.download = "ton-iot-filtered-flows.csv"; a.click(); URL.revokeObjectURL(url);
  };
  const reset = () => { setQ(""); setLabel("all"); setAttack("all"); setProtocol("all"); setPage(0); };

  return <>
    <PageHeader idx="10" kicker="research data / network flows" title="TON-IoT traffic dataset" description="Explore labelled IoT/IIoT network-flow records. This is a research dataset view, not live telemetry from your deployed network." actions={
      <>
        <Chip tone="info">Research dataset</Chip>
        <button className="btn btn-primary" onClick={importPreview} disabled={busy}><RefreshCw size={13} className={busy ? "animate-spin" : ""}/>{busy ? " importing…" : " import preview"}</button>
        <button className="btn" onClick={() => fileRef.current?.click()} disabled={busy}><FileUp size={13}/> upload CSV</button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={e => void importFile(e.target.files?.[0])}/>
      </>
    } />
    <Body>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[12px] text-dim">Source: <a className="text-cyan underline underline-offset-2" href={TON_IOT_SOURCE} target="_blank" rel="noreferrer">UNSW TON-IoT project</a> · <a className="text-cyan underline underline-offset-2" href={TON_IOT_MIRROR} target="_blank" rel="noreferrer">dataset viewer</a> · <a className="text-cyan underline underline-offset-2" href="https://huggingface.co/datasets/codymlewis/TON_IoT_network/resolve/main/train_test_network.csv" target="_blank" rel="noreferrer">download full CSV</a></div>
        {dataset && <div className="flex items-center gap-2"><Chip tone="ok">{dataset.source}</Chip><span className="num text-[10px] text-faint">{new Date(dataset.loadedAt).toLocaleString()}</span></div>}
      </div>
      {error && <div className="panel border-amber/40 p-4 text-[12px] text-amber" role="alert">{error}</div>}
      {!dataset ? <Panel title="Import a labelled IoT security dataset" idx="01">
        <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-center">
          <div><p className="text-sm text-ink">Load a 1,000-flow preview directly from the Hugging Face dataset viewer, or upload the full <code>train_test_network.csv</code> file.</p><p className="mt-2 text-xs leading-relaxed text-dim">TON-IoT includes normal and labelled attack traffic from an IoT/IIoT testbed. The imported rows power the filters, summaries, charts, table, row inspector and CSV export on this page.</p></div>
          <div className="flex flex-wrap gap-2"><button className="btn btn-primary" onClick={importPreview} disabled={busy}><RefreshCw size={13}/>{busy ? " importing…" : " import 1,000 rows"}</button><button className="btn" onClick={() => fileRef.current?.click()}><FileUp size={13}/> choose CSV</button></div>
        </div>
      </Panel> : <>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Panel idx="01" title="Imported flows"><Stat label="rows loaded" value={fmt(dataset.totalLoaded)} tone="cyan" sub="from selected dataset subset"/></Panel>
          <Panel idx="02" title="Labelled attacks"><Stat label="label = 1" value={fmt(malicious)} tone="red" sub={`${dataset.totalLoaded ? (malicious/dataset.totalLoaded*100).toFixed(1) : "0.0"}% of imported rows`}/></Panel>
          <Panel idx="03" title="Normal traffic"><Stat label="label = 0" value={fmt(normal)} tone="emerald" sub={`${dataset.totalLoaded ? (normal/dataset.totalLoaded*100).toFixed(1) : "0.0"}% of imported rows`}/></Panel>
          <Panel idx="04" title="Transferred bytes"><Stat label="src + dst bytes" value={fmt(totalBytes)} tone="violet" sub="sum of available flow byte fields"/></Panel>
        </div>
        <div className="grid gap-4 xl:grid-cols-12">
          <Panel idx="05" title="Attack type distribution" className="xl:col-span-5">
            {attacks.map(item => <div key={item.type} className="mb-3 last:mb-0"><div className="mb-1 flex justify-between text-[11px]"><span className="uppercase tracking-wider text-ink">{item.type}</span><span className="num text-dim">{fmt(item.count)}</span></div><div className="h-2 overflow-hidden rounded-full bg-panel2"><div className="h-full rounded-full bg-cyan" style={{ width: `${malicious ? Math.min(100, item.count / dataset.totalLoaded * 100) : 0}%` }}/></div></div>)}
          </Panel>
          <Panel idx="06" title="Label and protocol mix" className="xl:col-span-7">
            <div className="grid gap-4 sm:grid-cols-2">
              <div><div className="label mb-3">Traffic label</div><div className="flex h-4 overflow-hidden rounded-full bg-panel2"><div className="bg-emerald" style={{width:`${dataset.totalLoaded ? normal/dataset.totalLoaded*100 : 0}%`}}/><div className="bg-red" style={{width:`${dataset.totalLoaded ? malicious/dataset.totalLoaded*100 : 0}%`}}/></div><div className="mt-2 flex justify-between text-[11px]"><span className="text-emerald">Normal {fmt(normal)}</span><span className="text-red">Attack {fmt(malicious)}</span></div></div>
              <div><div className="label mb-2">Protocols</div><div className="flex flex-wrap gap-2">{protocols.map(p => <Chip key={p} tone="info">{p} · {dataset.rows.filter(r=>r.protocol===p).length}</Chip>)}</div></div>
            </div>
          </Panel>
        </div>
        <Panel idx="07" title="Flow explorer" right={<><span className="source-strip text-faint">{fmt(filtered.length)} matching rows</span><button className="btn btn-small" onClick={exportCsv} disabled={!filtered.length}><Download size={12}/> export filtered CSV</button></> } bodyClass="p-0">
          <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
            <div className="relative min-w-[190px] flex-1"><Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint"/><input className="input !pl-8" placeholder="search IP, attack, protocol…" value={q} onChange={e=>{setQ(e.target.value);setPage(0)}} aria-label="Search flow rows"/></div>
            <select className="select w-auto" value={label} onChange={e=>{setLabel(e.target.value);setPage(0)}}><option value="all">label: all</option><option value="0">normal</option><option value="1">attack</option></select>
            <select className="select w-auto" value={attack} onChange={e=>{setAttack(e.target.value);setPage(0)}}><option value="all">attack type: all</option>{types.map(t=><option key={t} value={t}>{t}</option>)}</select>
            <select className="select w-auto" value={sort.key} onChange={e=>setSort({key:e.target.value as SortKey,desc:sort.desc})}><option value="rowId">sort: row</option><option value="duration">sort: duration</option><option value="bytes">sort: bytes</option><option value="srcPackets">sort: source packets</option><option value="dstPackets">sort: destination packets</option></select>
            <button className="btn btn-small" onClick={()=>setSort(s=>({...s,desc:!s.desc}))}>{sort.desc ? "descending" : "ascending"}</button>
            <select className="select w-auto" value={protocol} onChange={e=>{setProtocol(e.target.value);setPage(0)}}><option value="all">protocol: all</option>{protocols.map(p=><option key={p} value={p}>{p}</option>)}</select>
            <button className="btn btn-small" onClick={reset}><X size={12}/> reset</button>
          </div>
          <div className="overflow-x-auto"><table className="tbl min-w-[850px]"><thead><tr><th>row</th><th>source</th><th>destination</th><th>protocol</th><th>duration</th><th>bytes</th><th>label / type</th></tr></thead><tbody>{visible.map(r=><tr key={r.rowId} onClick={()=>setSelected(r)} className={`cursor-pointer ${selected?.rowId===r.rowId ? "bg-cyan/5" : ""}`}><td className="num">{r.rowId}</td><td className="num">{r.srcIp}:{r.srcPort ?? "—"}</td><td className="num">{r.dstIp}:{r.dstPort ?? "—"}</td><td>{r.protocol}</td><td className="num">{fmt(r.duration)} s</td><td className="num">{fmt((r.srcBytes ?? 0)+(r.dstBytes ?? 0))}</td><td><Chip tone={r.label ? "bad" : "ok"}>{r.label ? r.attackType : "normal"}</Chip></td></tr>)}</tbody></table></div>
          <div className="flex items-center justify-between gap-3 border-t border-line p-3 text-[11px]"><span className="text-dim">Showing {filtered.length ? page*PAGE_SIZE+1 : 0}–{Math.min((page+1)*PAGE_SIZE,filtered.length)} of {filtered.length}</span><div className="flex gap-2"><button className="btn btn-small" disabled={page===0} onClick={()=>setPage(p=>p-1)}>previous</button><span className="num self-center text-dim">{page+1} / {pages}</span><button className="btn btn-small" disabled={page+1>=pages} onClick={()=>setPage(p=>p+1)}>next</button></div></div>
        </Panel>
        {selected && <Panel idx="08" title={`Selected flow · row ${selected.rowId}`} right={<button className="btn btn-small" onClick={()=>setSelected(null)}><X size={12}/> close</button>}>
          <div className="grid gap-x-8 md:grid-cols-2">{Object.entries({ "Source IP":selected.srcIp,"Source port":selected.srcPort,"Destination IP":selected.dstIp,"Destination port":selected.dstPort,"Protocol":selected.protocol,"Service":selected.service,"Duration (s)":selected.duration,"Source bytes":selected.srcBytes,"Destination bytes":selected.dstBytes,"Source packets":selected.srcPackets,"Destination packets":selected.dstPackets,"Connection state":selected.connectionState,"Binary label":selected.label,"Attack type":selected.attackType }).map(([k,v])=><div key={k} className="flex justify-between gap-4 border-b border-line/60 py-2 text-[11px]"><span className="label">{k}</span><span className="num text-ink">{v === null || v === undefined ? "—" : String(v)}</span></div>)}</div>
        </Panel>}
      </>}
      <Panel idx="09" title="Dataset provenance and interpretation">
        <div className="flex items-start gap-3"><ShieldAlert size={17} className="mt-0.5 shrink-0 text-amber"/><div className="text-[11px] leading-relaxed text-dim">TON-IoT is a research testbed dataset from UNSW Canberra. A row is a labelled network flow, not an individual device's current operational state. The dataset's attack labels are ground-truth labels for research; they are not detections produced by this project's Isolation Forest/MAD pipeline. No firewall isolation, device recovery or live-network action is performed from this dataset page.</div></div>
        <div className="mt-3 flex items-center gap-2 text-[10px] text-faint"><Activity size={12}/> For academic/research use. Cite the TON-IoT dataset and its associated publications as specified by UNSW.</div>
      </Panel>
    </Body>
  </>;
}
