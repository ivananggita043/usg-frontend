import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "./client.js";
import { FINAL_PURPOSES } from "../config/final.js";

const PRE = "/final/inspections";
const INL = "/final/inline-inspections";

const PURPOSE_LABEL = Object.fromEntries(FINAL_PURPOSES.map((p) => [p.value, p.label]));
const inlinePurpose = (p) => String(p ?? "").replace("_", " ");
const code = (id) => String(id ?? "").replace(/-/g, "").slice(0, 5).toUpperCase();

const q = (params) => {
  const s = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => v !== "" && v != null && s.set(k, v));
  return s.toString();
};

// bentuk Page Spring -> { items, total }
const readPage = (p) => ({
  items: Array.isArray(p?.content) ? p.content : [],
  total: p?.page?.totalElements ?? p?.totalElements ?? 0,
});

/* ---------- satu baris seragam untuk History & dashboard ---------- */
export function preRow(x) {
  const reject = x.inspectionResult === "SHIPMENT_REJECT";

  const style = [
    x.styleCode,
    ...(x.styles ?? []).flatMap((s) => [
      s.styleCode,
      s.code,
      s.styleName,
      s.name,
    ]),
  ]
    .filter((v) => v != null && String(v).trim() !== "")
    .map((v) => String(v).trim());

  return {
    key: x.id,
    tab: "pre",
    id: x.poNumber?.trim() ? `PO ${x.poNumber.trim()}` : `FIN-${code(x.id)}`,
    date: x.inspectionDate,
    buyer: x.buyerName ?? "-",
    style: [...new Set(style)].join(", ") || "-",
    title: PURPOSE_LABEL[x.purpose] ?? x.purposeLabel ?? x.purpose,
    po: "",
    qty: x.totalInspected ?? 0,
    defect: x.totalDefect ?? 0,
    result: x.inspectionResult
      ? reject ? "Reject" : "Release"
      : "No result",
    bad: reject,
  };
}
export function inlineRow(x) {
  const reject = x.inspectionResult === "REJECT";
  return {
    key: x.id,
    tab: "inline",
    id: `INL-${code(x.id)}`,
    date: x.inspectionDate,
    buyer: x.buyerName ?? "-",
    style: x.styleCode ?? "-",
    title: `${inlinePurpose(x.purpose)} · ${x.lineName ?? "-"}`,
    po: "",
    qty: x.totalQtyInspect ?? 0,
    defect: null, // daftar inline dari backend tidak membawa total defect
    result: x.inspectionResult === "PASS" ? "Pass" : reject ? "Reject" : "No result",
    bad: reject,
  };
}

/* ---------- halaman History: satu tab, satu halaman ---------- */
// Cadangan untuk PRE & FINAL: kalau /paginated error 500 (query backend dengan parameter null),
// ambil /all lalu filter tanggal, cari, dan potong halaman di sisi aplikasi.
// Hasil /all disimpan 30 detik supaya pindah halaman tidak memanggil ulang.
let allCache = { at: 0, rows: null };
async function fetchAllPre(signal) {
  if (allCache.rows && Date.now() - allCache.at < 30_000) return allCache.rows;
  const data = await apiFetch(`${PRE}/all`, { signal });
  allCache = { at: Date.now(), rows: Array.isArray(data) ? data : [] };
  return allCache.rows;
}

async function preFallbackPage({ page, size, startDate, endDate, keyword }, signal) {
  const kw = String(keyword ?? "").trim().toLowerCase();
  const hay = (x) =>
    [x.poNumber, x.buyerName, x.styleCode, ...(x.styles ?? []).map((st) => st.styleCode)]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
  const list = (await fetchAllPre(signal))
    .filter((x) => (!startDate || x.inspectionDate >= startDate) && (!endDate || x.inspectionDate <= endDate))
    .filter((x) => !kw || hay(x).includes(kw))
    .sort((a, b) => String(b.createdAt ?? b.inspectionDate).localeCompare(String(a.createdAt ?? a.inspectionDate)));
  return { rows: list.slice(page * size, page * size + size).map(preRow), total: list.length };
}

// tab: "pre" | "inline". page mulai dari 0.
export async function fetchFinalHistoryPage(params, signal) {
  const { tab, page, size, startDate, endDate, keyword } = params;
  const base = tab === "inline" ? INL : PRE;
  try {
    const data = await apiFetch(
      `${base}/paginated?${q({ page, size, startDate, endDate, keyword })}`,
      { signal },
    );
    const { items, total } = readPage(data);
    return { rows: items.map(tab === "inline" ? inlineRow : preRow), total };
  } catch (e) {
    if (tab === "inline" || e?.name === "AbortError" || e?.status !== 500) throw e;
    return preFallbackPage(params, signal);
  }
}

// detail lengkap untuk halaman Detail
export const fetchPreById = (id, signal) => apiFetch(`${PRE}/${encodeURIComponent(id)}`, { signal });
export const fetchInlineById = (id, signal) => apiFetch(`${INL}/${encodeURIComponent(id)}`, { signal });

/* ---------- dashboard QC Final: semua check pada satu tanggal ---------- */
export function useFinalDay(enabled, iso) {
  const [st, setSt] = useState({ rows: [], loading: enabled, error: "" });

  useEffect(() => {
    if (!enabled) return;
    const ctrl = new AbortController();
    setSt((s) => ({ ...s, loading: true, error: "" }));
    const qs = q({ startDate: iso, endDate: iso, size: 100, page: 0 });
    Promise.all([
      fetchFinalHistoryPage({ tab: "pre", page: 0, size: 100, startDate: iso, endDate: iso }, ctrl.signal).then((r) => r.rows),
      apiFetch(`${INL}/paginated?${qs}`, { signal: ctrl.signal }).then((p) => readPage(p).items.map(inlineRow)),
    ])
      .then(([a, b]) => setSt({ rows: [...a, ...b], loading: false, error: "" }))
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setSt((s) => ({ ...s, loading: false, error: e.message || "Failed to load data." }));
      });
    return () => ctrl.abort();
  }, [enabled, iso]);

  return st;
}

// bentuk sama dengan userDay() di mock: { summary, checks }
export function finalUserDay(rows) {
  const qty = rows.reduce((s, r) => s + r.qty, 0);
  const defect = rows.reduce((s, r) => s + (r.defect ?? 0), 0);
  const withDefect = rows.filter((r) => r.defect != null);
  const base = withDefect.reduce((s, r) => s + r.qty, 0);
  return {
    summary: {
      inspections: rows.length,
      defect,
      defectPct: base ? +((defect / base) * 100).toFixed(1) : 0,
      qty,
    },
    checks: rows.map((r) => ({
      id: r.id,
      time: "",
      status: r.result,
      style: r.style,
      qty: r.qty,
      process: r.title,
      buyer: r.buyer,
    })),
  };
}

export const useFinalChecks = (rows) => useMemo(() => finalUserDay(rows), [rows]);