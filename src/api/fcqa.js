import { fetchFinalHistoryPage } from "./finalHistory.js";

const SIZE = 100;
const MAX_PAGES = 20; // batas pengaman: 20 x 100 = 2000 data per jenis

// semua baris satu jenis (pre | inline) pada rentang tanggal
async function loadTab(tab, start, end, signal) {
  const rows = [];
  let page = 0;
  let total = Infinity;
  while (rows.length < total && page < MAX_PAGES) {
    const r = await fetchFinalHistoryPage({ tab, page, size: SIZE, startDate: start, endDate: end }, signal);
    rows.push(...r.rows);
    total = r.total;
    if (r.rows.length < SIZE) break;
    page += 1;
  }
  return { rows, truncated: rows.length < total };
}

/**
 * FCQA = semua inspeksi Final (PRE & FINAL + IN LINE) pada satu rentang tanggal.
 * PRE & FINAL wajib berhasil. IN LINE hanya pelengkap: kalau gagal, halaman tetap tampil
 * dan pesan kegagalannya dikembalikan di inlineError.
 */
export async function fetchFcqa({ start, end, signal }) {
  const [pre, inline] = await Promise.all([
    loadTab("pre", start, end, signal),
    loadTab("inline", start, end, signal).catch((e) => {
      if (e?.name === "AbortError") throw e;
      return { rows: [], truncated: false, failed: e?.message || "Failed to load inline data." };
    }),
  ]);
  const rows = [...pre.rows, ...inline.rows].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return { rows, truncated: pre.truncated || inline.truncated, inlineError: inline.failed ?? "" };
}