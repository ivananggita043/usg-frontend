import { apiFetch } from "./client.js";

// section yang punya data produktivitas per line (Cutting dan Final tidak ada)
export const PERF_SECTIONS = ["sewing", "washing", "finishing", "packing"];

const num = (v) => (v == null || Number.isNaN(Number(v)) ? 0 : Number(v));

/**
 * Performa per line untuk satu rentang tanggal (admin, section = section admin).
 * GET /admin/dashboard/line-productivity?startDate&endDate
 * Backend menolak endDate di masa depan, jadi pemanggil harus memotong ke hari ini.
 * rate = achievementRate (%) atau null kalau target 0 (mis. Packing tanpa target per jam)
 * trend = tren harian seluruh line (untuk grafik garis Weekly dan Monthly)
 */
export async function fetchPerformance({ start, end, signal }) {
  const d = await apiFetch(`/admin/dashboard/line-productivity?startDate=${start}&endDate=${end}`, { signal });

  const lines = (Array.isArray(d?.lines) ? d.lines : []).map((l) => ({
    id: l.lineId,
    name: String(l.lineName ?? l.lineId ?? "-"),
    actual: num(l.actualQuantity),
    target: Math.round(num(l.targetQuantity)),
    rate: l.achievementRate == null ? null : num(l.achievementRate),
    operators: num(l.totalOperators),
    inspections: num(l.totalInspections),
    hours: num(l.effectiveHours),
  }));

  const trend = (Array.isArray(d?.dailyTrends) ? d.dailyTrends : [])
    .map((t) => ({
      date: String(t.date).slice(0, 10),
      rate: t.achievementRate == null ? null : num(t.achievementRate),
      actual: num(t.actualQuantity),
      target: Math.round(num(t.targetQuantity)),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  return {
    avg: d?.overallAchievementRate == null ? null : num(d.overallAchievementRate),
    actual: num(d?.totalActualQuantity),
    target: Math.round(num(d?.totalTargetQuantity)),
    lines,
    trend,
  };
}

/* ---------- Super admin: performa per section ---------- */

// urutan tetap, sama dengan backend (getAllSectionPeriodSummary)
export const SUPER_SECTIONS = ["sewing", "washing", "finishing", "packing"];
// di bawah angka ini section dianggap "not on target"
export const ON_TARGET = 60;

const ROOT = "/super-admin/management/productivity";

/**
 * Performa semua section untuk satu rentang tanggal (super admin).
 * - Avg perf.  : GET /all/summary/period/total
 *                (backend: output Sewing + Washing + Finishing dibagi target keempat section,
 *                 jadi target Packing tetap masuk pembagi)
 * - Per section: GET /{SECTION}/daily/summary/period/total
 * - Tren harian per section (hanya Weekly/Monthly): GET /{SECTION}/daily/summary/period
 * Backend menolak endDate di masa depan, jadi pemanggil harus memotong ke hari ini.
 */
export async function fetchSectionsPerformance({ start, end, withTrend, signal }) {
  const qs = `startDate=${start}&endDate=${end}`;
  const [all, ...totals] = await Promise.all([
    apiFetch(`${ROOT}/all/summary/period/total?${qs}`, { signal }),
    ...SUPER_SECTIONS.map((s) => apiFetch(`${ROOT}/${s.toUpperCase()}/daily/summary/period/total?${qs}`, { signal })),
  ]);

  // tren hanya pelengkap grafik: kalau gagal, halaman tetap tampil
  const trends = withTrend
    ? await Promise.all(
        SUPER_SECTIONS.map((s) =>
          apiFetch(`${ROOT}/${s.toUpperCase()}/daily/summary/period?${qs}`, { signal })
            .then((l) => (Array.isArray(l) ? l : []))
            .catch((e) => {
              if (e?.name === "AbortError") throw e;
              return [];
            }),
        ),
      )
    : SUPER_SECTIONS.map(() => []);

  const sections = SUPER_SECTIONS.map((key, i) => {
    const t = totals[i] ?? {};
    const target = Math.round(num(t.totalTargetQuantity));
    return {
      key,
      actual: num(t.totalInspectedQuantity),
      target,
      rate: target > 0 ? num(t.productivityRate) : null, // null = belum ada data/target
      remaining: num(t.remainingQuantity),
      operators: num(t.totalOperators),
      operatorDays: num(t.completedOperatorDays),
      trend: trends[i]
        .map((d) => ({
          date: String(d.date).slice(0, 10),
          rate: num(d.totalTargetQuantity) > 0 ? num(d.productivityRate) : null,
        }))
        .sort((a, b) => a.date.localeCompare(b.date)),
    };
  });

  const allTarget = Math.round(num(all?.totalTargetQuantity));
  return {
    avg: allTarget > 0 ? num(all.productivityRate) : null,
    sections,
  };
}