import { apiFetch } from "./client.js";
import { fetchFinalDefects } from "./finalLookup.js";

const PRE = "/final/inspections";
const INL = "/final/inline-inspections";
const SIZE = 100;
const MAX_PAGES = 20; // batas pengaman: 20 x 100 = 2000 data per jenis

const q = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== "" && v != null)).toString();

async function loadPages(base, start, end, signal) {
  const items = [];
  let page = 0;
  let total = Infinity;
  while (items.length < total && page < MAX_PAGES) {
    const d = await apiFetch(`${base}/paginated?${q({ page, size: SIZE, startDate: start, endDate: end })}`, { signal });
    const got = Array.isArray(d?.content) ? d.content : [];
    items.push(...got);
    total = d?.page?.totalElements ?? d?.totalElements ?? got.length;
    if (got.length < SIZE) break;
    page += 1;
  }
  return { items, truncated: items.length < total };
}

// kalau /paginated gagal (500), pakai /all lalu saring tanggalnya di sini
async function loadPre(start, end, signal) {
  try {
    return await loadPages(PRE, start, end, signal);
  } catch (e) {
    if (e?.status !== 500) throw e;
    const all = await apiFetch(`${PRE}/all`, { signal });
    const list = Array.isArray(all) ? all : (all?.content ?? []);
    const items = list.filter((x) => x.inspectionDate >= start && x.inspectionDate <= end);
    return { items, truncated: false };
  }
}

/**
 * Data mentah statistik Final pada satu rentang tanggal.
 * PRE & FINAL wajib berhasil. IN LINE dan daftar kategori defect hanya pelengkap.
 */
export async function fetchFinalStatistics({ start, end, signal }) {
  const [pre, inline, cats] = await Promise.all([
    loadPre(start, end, signal),
    loadPages(INL, start, end, signal).catch((e) => {
      if (e?.name === "AbortError") throw e;
      return { items: [], truncated: false, failed: e?.message || "Failed to load in-line data." };
    }),
    fetchFinalDefects(signal).catch((e) => {
      if (e?.name === "AbortError") throw e;
      return null;
    }),
  ]);
  return {
    pre: pre.items,
    inline: inline.items,
    catOf: new Map((cats ?? []).map((d) => [d.id, d.category])),
    truncated: pre.truncated || inline.truncated,
    inlineError: inline.failed ?? "",
    categoryMissing: cats == null,
  };
}