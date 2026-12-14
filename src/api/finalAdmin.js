import { useEffect, useState } from "react";
import { apiFetch } from "./client.js";

const PRE = "/final/inspections";
const INL = "/final/inline-inspections";

const pct = (a, b) => (b ? +((a / b) * 100).toFixed(1) : 0);

// ubah respons backend jadi bentuk siap tampil
export function shapeReport(r) {
  const decided = (r.totalRelease ?? 0) + (r.totalReject ?? 0);
  return {
    range: [r.startDate, r.endDate],
    inspections: r.totalInspections ?? 0,
    inspected: r.totalInspected ?? 0,
    defects: r.totalDefects ?? 0,
    major: r.totalMajor ?? 0,
    minor: r.totalMinor ?? 0,
    release: r.totalRelease ?? 0,
    reject: r.totalReject ?? 0,
    pending: r.totalPendingResult ?? 0,
    releaseRate: pct(r.totalRelease ?? 0, decided),
    defectRate: pct(r.totalDefects ?? 0, r.totalInspected ?? 0),
    purposes: (r.purposeSummaries ?? []).map((p) => ({
      name: p.purposeLabel ?? p.purpose,
      inspections: p.totalInspections,
      defects: p.totalDefects,
      release: p.totalRelease,
      reject: p.totalReject,
      pending: p.totalPendingResult,
    })),
    buyers: (r.buyerSummaries ?? [])
      .map((b) => ({
        name: b.buyerName,
        inspections: b.totalInspections,
        inspected: b.totalInspected,
        defects: b.totalDefects,
        rate: pct(b.totalDefects, b.totalInspected),
        release: b.totalRelease,
        reject: b.totalReject,
      }))
      .sort((a, b) => b.inspections - a.inspections),
  };
}

export function useFinalAdmin(date) {
  const [st, setSt] = useState({ data: null, inlineCount: 0, loading: true, error: "" });

  useEffect(() => {
    const ctrl = new AbortController();
    setSt((s) => ({ ...s, loading: true, error: "" }));
    const qs = `startDate=${date}&endDate=${date}&size=1&page=0`;
    Promise.all([
      apiFetch(`${PRE}/reports/daily?date=${date}`, { signal: ctrl.signal }),
      apiFetch(`${INL}/paginated?${qs}`, { signal: ctrl.signal }).catch((e) => {
        if (e?.name === "AbortError") throw e;
        return null; // jumlah inline gagal dimuat: dashboard tetap tampil
      }),
    ])
      .then(([rep, inl]) =>
        setSt({
          data: shapeReport(rep),
          inlineCount: inl ? (inl?.page?.totalElements ?? inl?.totalElements ?? 0) : null,
          loading: false,
          error: "",
        }),
      )
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setSt((s) => ({ ...s, loading: false, error: e.message || "Failed to load data." }));
      });
    return () => ctrl.abort();
  }, [date]);

  return st;
}