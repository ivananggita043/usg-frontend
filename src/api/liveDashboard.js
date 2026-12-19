import { useEffect, useState } from "react";

/* Data dashboard Live Monitoring.
   SAMPLE: semua angka di sini data tiruan yang stabil per tanggal dan section.
   Saat endpoint /visitor/... atau /public tersambung, ganti isi fungsi get* dengan fetch
   (bentuk hasilnya jangan diubah) lalu set IS_SAMPLE = false. */
export const IS_SAMPLE = true;
export const REFRESH_MS = 30000;

export const SECTION_OPTIONS = [
  ["cutting", "Cutting"],
  ["sewing", "Sewing"],
  ["washing", "After Wash"],
  ["finishing", "Finishing"],
  ["packing", "Packing"],
  ["final", "Final Inspection"],
];

// pilihan untuk dropdown: semua section + tiap section
export const SELECT_OPTIONS = [["all", "All Sections"], ...SECTION_OPTIONS];

/* Target defect rate (%) per section.
   Hijau  : defect rate <= target
   Kuning : di atas target sampai batas atas (warnTo)
   Merah  : di atas batas atas
   Section tanpa target (null) ditampilkan netral. Ubah angka di sini bila target berubah. */
export const TARGETS = {
  cutting: { target: 0.5, warnTo: 1 },
  sewing: { target: 5, warnTo: 7 },
  washing: { target: 10, warnTo: 15 },
  finishing: { target: 0.5, warnTo: 7 },
  packing: { target: 0, warnTo: 0 },
  final: { target: 1, warnTo: 8 },
};
export const toneAt = (rate, target, warnTo) => {
  if (rate == null) return "none";
  if (target == null) return "none";
  if (rate <= target) return "good";
  if (rate <= warnTo) return "warn";
  return "bad";
};
export const toneFor = (section, rate) => {
  const t = TARGETS[section];
  return t ? toneAt(rate, t.target, t.warnTo) : "none";
};

/* ---------- angka acak yang stabil ---------- */
const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};
const rng = (seed) => {
  let a = hash(String(seed));
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const addDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const r1 = (n) => Math.round(n * 10) / 10;

/* ---------- End to End Inspection ---------- */
const overviewOf = (date) => {
  const r = rng(`ov|${date}`);
  const total = 900 + Math.round(r() * 700);
  const pass = r1(96.5 + r() * 2.5);
  return { total, pass, defects: Math.round(total * (1 - pass / 100) * 3), qc: 54 + Math.round(r() * 5) };
};
const pctChange = (a, b) => (b ? r1(((a - b) / b) * 100) : 0);

export function getOverview(date) {
  const now = overviewOf(date);
  const old = overviewOf(addDays(date, -1));
  return {
    total: { value: now.total, delta: pctChange(now.total, old.total) },
    passRate: { value: now.pass, delta: r1(now.pass - old.pass) },
    defects: { value: now.defects, delta: pctChange(now.defects, old.defects) },
    activeQc: { value: now.qc, delta: pctChange(now.qc, old.qc), sample: true },
  };
}

/* ---------- Quality Pass Rate per section: pass rate = 100 - defect rate ---------- */
export function getGauges(date) {
  return SECTION_OPTIONS.map(([key, name]) => {
    const r = rng(`g|${key}|${date}`);
    const t = TARGETS[key];
    const inspected = 3000 + Math.round(r() * 3200);
    let rate;
    if (key === "packing") rate = r() < 0.4 ? 0 : 0.1 + r() * 0.5;
    else if (!t) rate = 0.5 + r() * 2.5;
    else {
      const lo = t.target * 0.5;
      rate = lo + (t.warnTo * 1.15 - lo) * r() ** 1.7;
    }
    const defects = Math.round((inspected * rate) / 100);
    const defectRate = r1((defects / inspected) * 100);
    return {
      key,
      name,
      inspected,
      defects,
      defectRate,
      passRate: r1(100 - defectRate),
      target: t ? t.target : null,
      warnTo: t ? t.warnTo : null,
      tone: toneAt(defectRate, t?.target ?? null, t?.warnTo ?? null),
    };
  });
}

/* ---------- Trend defect: 14 hari terakhir ---------- */
export function getTrend(section, date) {
  const r = rng(`tr|${section}`);
  let v = 2 + r() * 3;
  return Array.from({ length: 14 }, (_, i) => {
    v = Math.min(9, Math.max(0.6, v + (r() - 0.5) * 2.2));
    return { date: addDays(date, i - 13), rate: r1(v) };
  });
}

/* ---------- Defect rate per jam (hanya section yang dicek per jam) ---------- */
export const HOURLY_OPTIONS = [
  ["all", "All hourly sections"],
  ["sewing", "Sewing"],
  ["washing", "After Wash"],
  ["finishing", "Finishing"],
];
const HOURLY_KEYS = ["sewing", "washing", "finishing"];
const hourRow = (key, date, hour, nowHour) => {
  const t = TARGETS[key];
  const empty = { hour, inspected: 0, defects: 0, rate: null, target: t.target, warnTo: t.warnTo };
  // jam kerja tiruan 06.00 - 22.00; jam yang belum berjalan hari ini kosong
  if (hour < 6 || hour > 22 || (nowHour != null && hour > nowHour)) return empty;
  const r = rng(`hr|${key}|${date}|${hour}`);
  const inspected = 90 + Math.round(r() * 160);
  const factor = 0.6 + 0.35 * Math.sin(hour / 3 + (hash(key) % 5)) + (r() - 0.5) * 0.8;
  const rate = Math.max(0.3, t.target * factor);
  const defects = Math.round((inspected * rate) / 100);
  return { ...empty, inspected, defects, rate: r1((defects / inspected) * 100) };
};
// nowHour: jam sekarang (WIB) bila tanggalnya hari ini, selain itu null
// Untuk "all", target tiap jam adalah rata-rata target section, dibobot jumlah pcs diperiksa jam itu.
export function getHourly(section, date, nowHour) {
  return Array.from({ length: 24 }, (_, hour) => {
    if (section !== "all") return hourRow(section, date, hour, nowHour);
    const parts = HOURLY_KEYS.map((k) => hourRow(k, date, hour, nowHour));
    const inspected = parts.reduce((n, x) => n + x.inspected, 0);
    const defects = parts.reduce((n, x) => n + x.defects, 0);
    const blend = (f) => (inspected ? parts.reduce((n, x) => n + x[f] * x.inspected, 0) / inspected : TARGETS.sewing[f === "target" ? "target" : "warnTo"]);
    return {
      hour,
      inspected,
      defects,
      rate: inspected ? r1((defects / inspected) * 100) : null,
      target: r1(blend("target")),
      warnTo: r1(blend("warnTo")),
    };
  });
}

/* ---------- Top 3 defect ---------- */
const DEFECTS = {
  cutting: ["Pattern not same", "Wrong size", "Fabric hole", "Bowing", "Shading"],
  sewing: ["Skip stitch", "Open seam", "Broken stitch", "Puckering", "Uneven hem"],
  washing: ["Stain", "Color variation", "Shrinkage", "Hole after wash", "Whiskering"],
  finishing: ["Loose thread", "Stain", "Wrong label", "Crease", "Missing button"],
  packing: ["Wrong carton mark", "Missing polybag", "Wrong sticker", "Torn polybag", "Wrong qty"],
  final: ["Measurement off", "Loose thread", "Stain", "Wrong trim", "Crease"],
};
export function getTopDefects(section, date) {
  const r = rng(`td|${section}|${date}`);
  const names = section === "all" ? [...new Set(Object.values(DEFECTS).flat())] : DEFECTS[section];
  const rows = names
    .map((name) => ({ name, count: 2 + Math.round(r() * (section === "all" ? 120 : 38)) }))
    .sort((a, b) => b.count - a.count);
  const total = rows.reduce((n, d) => n + d.count, 0);
  return rows.slice(0, 3).map((d) => ({ ...d, share: r1((d.count / total) * 100) }));
}

/* ---------- Semua line Sewing, defect rate tertinggi dulu; tiap line membawa top 3 defect-nya ---------- */
export function getSewingLines(date) {
  const rows = Array.from({ length: 12 }, (_, i) => {
    const name = `Line ${String(i + 1).padStart(2, "0")}`;
    const r = rng(`ln|${name}|${date}`);
    const inspected = 380 + Math.round(r() * 520);
    const defects = Math.round((inspected * TARGETS.sewing.target * (0.3 + r() * 1.5)) / 100);
    const counts = DEFECTS.sewing
      .map((d) => ({ name: d, w: 0.2 + r() }))
      .sort((a, b) => b.w - a.w);
    const sum = counts.reduce((n, d) => n + d.w, 0);
    const topDefects = counts.slice(0, 3).map((d) => {
      const count = Math.max(1, Math.round((defects * d.w) / sum));
      return { name: d.name, count, share: defects ? r1((count / defects) * 100) : 0 };
    });
    return { name, inspected, defects, rate: r1((defects / inspected) * 100), topDefects };
  });
  return rows.sort((a, b) => b.rate - a.rate);
}

/* ---------- penyegaran otomatis ---------- */
export function useLiveTick(ms = REFRESH_MS) {
  const [state, setState] = useState(() => ({ tick: 0, updatedAt: new Date() }));
  useEffect(() => {
    const t = setInterval(() => setState((s) => ({ tick: s.tick + 1, updatedAt: new Date() })), ms);
    return () => clearInterval(t);
  }, [ms]);
  return state;
}