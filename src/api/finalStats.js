import { useEffect, useState } from "react";
import { apiFetch } from "./client.js";

const PRE = "/final/inspections";
const INL = "/final/inline-inspections";
const MAX_PAGES = 30; // 30 x 100 = 3000 data inline per bulan (batas pengaman)

const pct = (a, b) => (b ? +((a / b) * 100).toFixed(1) : 0);
const pad = (n) => String(n).padStart(2, "0");

// "YYYY-MM" -> { year, month, start, end }
export function monthRange(ym) {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return { year: y, month: m, start: `${y}-${pad(m)}-01`, end: `${y}-${pad(m)}-${pad(last)}` };
}

const INLINE_LABEL = { INLINE_SEWING: "INLINE SEWING", INLINE_FINISHING: "INLINE FINISHING" };

// hitung hasil inline dari daftar (backend belum punya laporan inline)
async function loadInline(start, end, signal) {
  let page = 0;
  let last = false;
  const rows = [];
  while (!last && page < MAX_PAGES) {
    const p = await apiFetch(
      `${INL}/paginated?startDate=${start}&endDate=${end}&size=100&page=${page}`,
      { signal },
    );
    rows.push(...(p?.content ?? []));
    last = p?.last ?? (p?.content ?? []).length < 100;
    page += 1;
  }
  const by = new Map();
  const total = { pass: 0, reject: 0, none: 0 };
  rows.forEach((r) => {
    const k = r.inspectionResult === "PASS" ? "pass" : r.inspectionResult === "REJECT" ? "reject" : "none";
    total[k] += 1;
    const name = INLINE_LABEL[r.purpose] ?? r.purpose ?? "-";
    const cur = by.get(name) ?? { name, pass: 0, reject: 0, none: 0 };
    cur[k] += 1;
    by.set(name, cur);
  });
  return { ...total, count: rows.length, truncated: !last, groups: [...by.values()] };
}

export function useFinalStats(ym) {
  const [st, setSt] = useState({ pre: null, inline: null, loading: true, error: "" });

  useEffect(() => {
    const ctrl = new AbortController();
    const { year, month, start, end } = monthRange(ym);
    setSt((s) => ({ ...s, loading: true, error: "" }));
    Promise.all([
      apiFetch(`${PRE}/reports/monthly?year=${year}&month=${month}`, { signal: ctrl.signal }),
      loadInline(start, end, ctrl.signal).catch((e) => {
        if (e?.name === "AbortError") throw e;
        return { failed: e.message || "Failed to load inline data." };
      }),
    ])
      .then(([rep, inline]) =>
        setSt({
          pre: {
            pass: rep.totalRelease ?? 0,
            reject: rep.totalReject ?? 0,
            none: rep.totalPendingResult ?? 0,
            count: rep.totalInspections ?? 0,
            groups: (rep.purposeSummaries ?? []).map((p) => ({
              name: p.purposeLabel ?? p.purpose,
              pass: p.totalRelease ?? 0,
              reject: p.totalReject ?? 0,
              none: p.totalPendingResult ?? 0,
            })),
          },
          inline,
          loading: false,
          error: "",
        }),
      )
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setSt((s) => ({ ...s, loading: false, error: e.message || "Failed to load statistics." }));
      });
    return () => ctrl.abort();
  }, [ym]);

  return st;
}

export const passRate = (g) => pct(g.pass, g.pass + g.reject);