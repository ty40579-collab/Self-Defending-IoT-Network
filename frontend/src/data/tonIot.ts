/**
 * TON-IoT Network dataset adapter.
 *
 * Loads a bounded preview from the Hugging Face dataset viewer API,
 * or parses a user-selected CSV export of the same dataset.
 * These are labelled research network-flow records, NOT live traffic
 * and NOT the application's Isolation Forest/MAD output.
 */
export interface TonIotFlow {
  rowId: number;
  srcIp: string;
  srcPort: number | null;
  dstIp: string;
  dstPort: number | null;
  protocol: string;
  service: string;
  duration: number | null;
  srcBytes: number | null;
  dstBytes: number | null;
  srcPackets: number | null;
  dstPackets: number | null;
  connectionState: string;
  label: number;
  attackType: string;
  raw: Record<string, unknown>;
}

export interface TonIotDataset {
  rows: TonIotFlow[];
  totalLoaded: number;
  source: "Hugging Face dataset viewer" | "Uploaded CSV";
  loadedAt: string;
}

const DATASET_ID = "codymlewis/TON_IoT_network";
const VIEWER_URL = "https://datasets-server.huggingface.co/rows";
let previewCache: TonIotDataset | null = null;
let previewPromise: Promise<TonIotDataset> | null = null;

function str(value: unknown, fallback = "—"): string {
  return value === undefined || value === null || value === "" ? fallback : String(value);
}
function num(value: unknown): number | null {
  if (value === undefined || value === null || value === "" || value === "-") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function normalize(row: Record<string, unknown>, rowId: number): TonIotFlow {
  const type = str(row.type, Number(row.label) === 0 ? "normal" : "unknown").toLowerCase();
  return {
    rowId,
    srcIp: str(row.src_ip),
    srcPort: num(row.src_port),
    dstIp: str(row.dst_ip),
    dstPort: num(row.dst_port),
    protocol: str(row.proto, "unknown").toUpperCase(),
    service: str(row.service, "unknown"),
    duration: num(row.duration),
    srcBytes: num(row.src_bytes),
    dstBytes: num(row.dst_bytes),
    srcPackets: num(row.src_pkts),
    dstPackets: num(row.dst_pkts),
    connectionState: str(row.conn_state, "unknown"),
    label: Number(row.label) === 0 ? 0 : 1,
    attackType: type,
    raw: row,
  };
}

export function loadTonIotPreview(signal?: AbortSignal): Promise<TonIotDataset> {
  if (previewCache) return Promise.resolve(previewCache);
  if (previewPromise) return previewPromise;
  previewPromise = (async () => {
  const rows: TonIotFlow[] = [];
  const pageSize = 100;
  const pages = 10;
  for (let page = 0; page < pages; page += 1) {
    const url = new URL(VIEWER_URL);
    url.searchParams.set("dataset", DATASET_ID);
    url.searchParams.set("config", "default");
    url.searchParams.set("split", "train");
    url.searchParams.set("offset", String(page * pageSize));
    url.searchParams.set("length", String(pageSize));
    const response = await fetch(url, { signal, headers: { Accept: "application/json" } });
    if (!response.ok) {
      throw new Error(`Dataset service returned HTTP ${response.status}. You can upload the TON-IoT CSV instead.`);
    }
    const payload = await response.json() as { rows?: Array<{ row?: Record<string, unknown>; row_idx?: number }> };
    const batch = (payload.rows ?? []).map((entry, index) =>
      normalize(entry.row ?? {}, Number(entry.row_idx ?? page * pageSize + index)),
    );
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  if (!rows.length) throw new Error("The dataset service returned no rows.");
  return {
    rows,
    totalLoaded: rows.length,
    source: "Hugging Face dataset viewer",
    loadedAt: new Date().toISOString(),
  };
  })().then((result) => { previewCache = result; return result; }).finally(() => { previewPromise = null; });
  return previewPromise;
}

/** Small RFC-4180-style parser for CSV uploads (quoted commas/newlines supported). */
function parseCsv(text: string): string[][] {
  const records: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell.replace(/\r$/, "")); records.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell.length || row.length) { row.push(cell.replace(/\r$/, "")); records.push(row); }
  return records;
}

export async function parseTonIotCsv(file: File): Promise<TonIotDataset> {
  const text = await file.text();
  const matrix = parseCsv(text);
  if (matrix.length < 2) throw new Error("The selected CSV has no data rows.");
  const headers = matrix[0].map((h) => h.trim().replace(/^\uFEFF/, ""));
  const required = ["src_ip", "dst_ip", "proto", "label", "type"];
  const missing = required.filter((name) => !headers.includes(name));
  if (missing.length) throw new Error(`This does not look like the TON-IoT network CSV. Missing columns: ${missing.join(", ")}.`);
  const rows = matrix.slice(1).filter((r) => r.some((v) => v !== "")).map((values, index) => {
    const raw: Record<string, unknown> = {};
    headers.forEach((header, i) => { raw[header] = values[i] ?? ""; });
    return normalize(raw, index);
  });
  if (!rows.length) throw new Error("The selected CSV contains no usable records.");
  return { rows, totalLoaded: rows.length, source: "Uploaded CSV", loadedAt: new Date().toISOString() };
}

export const TON_IOT_SOURCE = "https://research.unsw.edu.au/projects/toniot-datasets";
export const TON_IOT_MIRROR = "https://huggingface.co/datasets/codymlewis/TON_IoT_network";
