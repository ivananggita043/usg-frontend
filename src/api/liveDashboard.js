import { useEffect, useRef, useState } from "react";
import { apiFetch, DATA_CHANGED } from "./client.js";

/* Data dashboard Live Monitoring: data asli dari endpoint publik /visitor/... (tanpa login).
   Sumber:
   - Pass rate per section (Sewing, Washing, Finishing, Packing), line Sewing:
       GET /visitor/inspection/reports/daily?date=
   - Cutting:  GET /visitor/cutting-reports/daily?date  dan  /analytics?startDate&endDate
   - Final:    GET /visitor/final/inspections/all  (dihitung per tanggal di browser)
   - Trend dan Top 3 defect:  GET /visitor/dashboard/inspection-summary?startDate&endDate&section=
   - Per jam dan Top 3 defect tiap line:  GET /visitor/inspection/reports/daily/line?date&lineId=
   Active QC belum punya endpoint, jadi tetap data contoh (diberi tanda). */
export const IS_SAMPLE = false;
export const REFRESH_MS = 30 * 60 * 1000; // cadangan: maksimal 30 menit sekali (hemat egress Supabase)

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


/* ---------- alat bantu ---------- */
const TZ = "Asia/Jakarta";
const todayISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: TZ });
const addDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const r1 = (n) => Math.round(n * 10) / 10;
const r2 = (n) => Math.round(n * 100) / 100;
// defect rate dua desimal supaya cacat kecil (mis. Packing) tidak terbulat jadi 0 dan tetap dinilai
const rateOf = (defects, inspected) => (inspected > 0 ? r2((defects / inspected) * 100) : 0);
const pctChange = (a, b) => (b ? r1(((a - b) / b) * 100) : 0);
const keyOf = (s) => String(s ?? "").trim().toUpperCase();

// nama area untuk ditampilkan; kosong kalau defect tidak punya area
const areaText = (s) => {
  const t = String(s ?? "").replace(/_/g, " ").trim();
  if (!t || /^(tanpa area|no area|other|-)$/i.test(t)) return "";
  return t.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
};

// angka contoh yang stabil (hanya untuk Active QC yang belum punya endpoint)
const hash = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};
const sampleQc = (date) => 54 + (hash(`qc|${date}`) % 6);

/* ---------- permintaan ke server: tanpa token, dengan cache singkat ---------- */
const get = (path) => apiFetch(path, { auth: false });
const store = new Map();
const cached = (key, ttl, load) => {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.p;
  const p = load();
  store.set(key, { at: Date.now(), p });
  p.catch(() => {
    if (store.get(key)?.p === p) store.delete(key);
  });
  return p;
};
// hari ini disegarkan sering; tanggal lampau tidak berubah lagi
const ttlFor = (date, live = 20000) => (date >= todayISO() ? live : 600000);
const soft = (p) => p.catch(() => null); // sumber pelengkap boleh gagal tanpa merusak halaman

const dailyRep = (date) => cached(`d|${date}`, ttlFor(date), () => get(`/visitor/inspection/reports/daily?date=${date}`));
const lineRep = (date, id) =>
  cached(`l|${date}|${id}`, ttlFor(date, 55000), () =>
    get(`/visitor/inspection/reports/daily/line?date=${date}&lineId=${encodeURIComponent(id)}`),
  );
const cutRep = (date) => cached(`c|${date}`, ttlFor(date), () => get(`/visitor/cutting-reports/daily?date=${date}`));
const cutSeries = (a, b) =>
  cached(`ca|${a}|${b}`, ttlFor(b), () => get(`/visitor/cutting-reports/analytics?startDate=${a}&endDate=${b}`));
const finalList = () => cached("f", 20000, () => get("/visitor/final/inspections/all"));
const summary = (a, b, section) =>
  cached(`s|${a}|${b}|${section}`, ttlFor(b), () =>
    get(
      `/visitor/dashboard/inspection-summary?startDate=${a}&endDate=${b}${section && section !== "all" ? `&section=${section.toUpperCase()}` : ""
      }`,
    ),
  );

// membatasi permintaan yang berjalan bersamaan
async function pool(items, size, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next;
        next += 1;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

const SEC_KEYS = ["sewing", "washing", "finishing", "packing"];
const isInspSection = (s) => SEC_KEYS.includes(s);

// Final: jumlah pcs diperiksa, defect, dan nama defect pada satu tanggal
function finalDay(list, date) {
  let inspected = 0;
  let defects = 0;
  const names = new Map();
  (list ?? []).forEach((f) => {
    if (String(f.inspectionDate).slice(0, 10) !== date) return;
    inspected += f.totalInspected ?? 0;
    defects += f.totalDefect ?? 0;
    (f.defects ?? []).forEach((d) => {
      const name = String(d.defectName ?? "Defect").trim();
      const area = areaText(d.defectAreaName);
      const k = `${keyOf(name)}|${keyOf(area)}`;
      const cur = names.get(k) ?? { name, area, count: 0 };
      cur.count += d.quantity ?? 0;
      names.set(k, cur);
    });
  });
  return { inspected, defects, names: [...names.values()] };
}

async function daySnapshot(date) {
  const [sewing, washing, finishing, packing, cut, fin] = await Promise.all([
    summary(date, date, "sewing"),
    summary(date, date, "washing"),
    summary(date, date, "finishing"),
    summary(date, date, "packing"),
    soft(cutRep(date)),
    soft(finalList()),
  ]);

  const by = {};

  // Data empat section reguler dari Inspection Dashboard
  const inspectionSections = {
    sewing,
    washing,
    finishing,
    packing,
  };

  Object.entries(inspectionSections).forEach(([section, response]) => {
    const period = response?.periodComparison?.currentPeriod;

    if (period) {
      by[section] = {
        inspected: period.totalQuantityInspect ?? 0,
        defects: period.totalDefects ?? 0,
      };
    }
  });

  // Cutting tetap dari Cutting Daily Report
  if (cut) {
    by.cutting = {
      inspected: cut.totalQuantityInspect ?? 0,
      defects: cut.totalDefects ?? 0,
    };
  }

  // Final tetap dihitung dari Final Inspection List
  if (fin) {
    const f = finalDay(fin, date);
    by.final = {
      inspected: f.inspected,
      defects: f.defects,
    };
  }

  return by;
}

/* ---------- ringkasan: kartu angka + gauge Quality Pass Rate ---------- */
const gaugeOf = ([key, name], by) => {
  const t = TARGETS[key];
  const x = by[key];
  const base = { key, name, target: t ? t.target : null, warnTo: t ? t.warnTo : null };
  if (!x || x.inspected <= 0) {
    return { ...base, inspected: 0, defects: 0, defectRate: 0, passRate: 0, tone: "none", noData: true };
  }
  const defectRate = rateOf(x.defects, x.inspected);
  return {
    ...base,
    inspected: x.inspected,
    defects: x.defects,
    defectRate,
    passRate: r1(100 - defectRate),
    tone: toneAt(defectRate, base.target, base.warnTo),
    noData: false,
  };
};
const totalsOf = (by) =>
  Object.values(by).reduce((n, x) => ({ inspected: n.inspected + x.inspected, defects: n.defects + x.defects }), {
    inspected: 0,
    defects: 0,
  });

async function loadSummary(date) {
  const [cur, prev] = await Promise.all([daySnapshot(date), soft(daySnapshot(addDays(date, -1)))]);
  const gauges = SECTION_OPTIONS.map((o) => gaugeOf(o, cur));

  const t = totalsOf(cur);
  const p = prev ? totalsOf(prev) : null;
  const passNow = t.inspected ? r1(100 - (t.defects / t.inspected) * 100) : null;
  const passOld = p && p.inspected ? r1(100 - (p.defects / p.inspected) * 100) : null;

  const f = cur.final;
  const fp = prev?.final;
  const oqlNow = f && f.inspected > 0 ? rateOf(f.defects, f.inspected) : null;
  const oqlOld = fp && fp.inspected > 0 ? rateOf(fp.defects, fp.inspected) : null;
  const tf = TARGETS.final;

  return {
    gauges,
    overview: {
      passRate: { value: passNow, delta: passNow != null && passOld != null ? r1(passNow - passOld) : 0 },
      defects: { value: t.defects, delta: p ? pctChange(t.defects, p.defects) : 0 },
      activeQc: { value: sampleQc(date), delta: 0, sample: true },
      // OQL = defect yang ditemukan di Final / total pcs yang diinspeksi di Final
      oql: {
        value: oqlNow,
        defects: f?.defects ?? 0,
        inspected: f?.inspected ?? 0,
        delta: oqlNow != null && oqlOld != null ? r1(oqlNow - oqlOld) : 0,
        tone: oqlNow == null ? "none" : toneAt(oqlNow, tf.target, tf.warnTo),
      },
    },
  };
}

/* ---------- Trend defect: 14 hari terakhir ---------- */
async function loadTrend(section, date) {
  const start = addDays(date, -13);
  const days = Array.from({ length: 14 }, (_, i) => addDays(start, i));
  const part = new Map(days.map((d) => [d, { q: 0, d: 0 }]));
  const add = (day, q, d) => {
    const cell = part.get(String(day).slice(0, 10));
    if (!cell) return;
    cell.q += Number(q) || 0;
    cell.d += Number(d) || 0;
  };
  const only = (s) => section === s; // sumber utama: kalau gagal, seluruh grafik gagal

  const [sum, cut, fin] = await Promise.all([
    section === "all" || isInspSection(section) ? summary(start, date, section) : null,
    section === "all" || only("cutting") ? (only("cutting") ? cutSeries(start, date) : soft(cutSeries(start, date))) : null,
    section === "all" || only("final") ? (only("final") ? finalList() : soft(finalList())) : null,
  ]);

  (sum?.inspectionTrend ?? []).forEach((x) => add(x.date, x.totalQuantityInspect, 0));
  (sum?.defectTrend ?? []).forEach((x) => add(x.date, 0, x.totalDefects));
  (cut?.totalInspectChart ?? []).forEach((x) => add(x.date, x.value, 0));
  (cut?.totalDefectChart ?? []).forEach((x) => add(x.date, 0, x.value));
  (fin ?? []).forEach((f) => add(f.inspectionDate, f.totalInspected, f.totalDefect));

  return days.map((d) => ({ date: d, rate: rateOf(part.get(d).d, part.get(d).q) }));
}

/* ---------- Defect rate per jam (hanya section yang dicek per jam) ---------- */
export const HOURLY_OPTIONS = [
  ["all", "All hourly sections"],
  ["sewing", "Sewing"],
  ["washing", "After Wash"],
  ["finishing", "Finishing"],
];
const HOURLY_KEYS = ["sewing", "washing", "finishing"];

async function loadHourly(section, date) {
  const secs = section === "all" ? HOURLY_KEYS : [section];
  const rep = await dailyRep(date);
  const lines = (rep?.lineSummaries ?? []).filter((l) => secs.includes(String(l.section).toLowerCase()));
  const reps = await pool(lines, 6, (l) => soft(lineRep(date, l.lineId)));
  if (lines.length > 0 && reps.every((r) => r == null)) throw new Error("Hourly data is unavailable.");

  const acc = Object.fromEntries(secs.map((s) => [s, Array.from({ length: 24 }, () => ({ q: 0, d: 0 }))]));
  reps.forEach((r, i) => {
    const sec = String(lines[i].section).toLowerCase();
    (r?.timeSlotSummaries ?? []).forEach((ts) => {
      const h = parseInt(ts.inspectionTimeSlot, 10); // "07:00-08:00" -> 7
      if (!(h >= 0 && h < 24)) return;
      acc[sec][h].q += ts.totalQuantityInspect ?? 0;
      acc[sec][h].d += ts.totalDefects ?? 0;
    });
  });

  // Untuk "all": target tiap jam = rata-rata target section, dibobot jumlah pcs diperiksa jam itu.
  return Array.from({ length: 24 }, (_, hour) => {
    const parts = secs.map((s) => ({ ...acc[s][hour], t: TARGETS[s] }));
    const inspected = parts.reduce((n, x) => n + x.q, 0);
    const defects = parts.reduce((n, x) => n + x.d, 0);
    const blend = (f) =>
      inspected ? parts.reduce((n, x) => n + x.t[f] * x.q, 0) / inspected : TARGETS[secs[0]][f];
    return {
      hour,
      inspected,
      defects,
      rate: inspected ? rateOf(defects, inspected) : null,
      target: secs.length === 1 ? TARGETS[secs[0]].target : r1(blend("target")),
      warnTo: secs.length === 1 ? TARGETS[secs[0]].warnTo : r1(blend("warnTo")),
    };
  });
}

/* ---------- Top 3 defect ---------- */
const top3 = (map, total) =>
  [...map.values()]
    .filter((d) => d.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((d) => ({ ...d, share: total ? r1((d.count / total) * 100) : 0 }));
const mergeInto = (map, name, count, area = "") => {
  const k = `${keyOf(name)}|${keyOf(area)}`;
  const cur = map.get(k) ?? { name: String(name).trim(), area, count: 0 };
  cur.count += count;
  map.set(k, cur);
};
const cutNames = (rep) => {
  const m = new Map();
  (rep?.processSummaries ?? []).forEach((p) =>
    (p.detailRows ?? []).forEach((r) => {
      if (r.defectTypeName && r.quantityDefect > 0)
        mergeInto(m, r.defectTypeName, r.quantityDefect, areaText(p.processCheck));
    }),
  );
  return m;
};

async function loadTop(section, date) {
  if (isInspSection(section)) {
    const s = await summary(date, date, section);
    return (s?.topDefects ?? []).slice(0, 3).map((d) => ({
      name: d.defectName,
      area: areaText(d.area),
      count: d.totalDefects,
      share: r1(d.percentage ?? 0),
    }));
  }
  if (section === "cutting") {
    const rep = await cutRep(date);
    return top3(cutNames(rep), rep?.totalDefects ?? 0);
  }
  if (section === "final") {
    const f = finalDay(await finalList(), date);
    return top3(new Map(f.names.map((n) => [`${keyOf(n.name)}|${keyOf(n.area)}`, n])), f.defects);
  }
  // all: gabungan semua section (Sewing, Washing, Finishing, Packing, Cutting, Final)
  const [sum, cut, fin, snap] = await Promise.all([
    summary(date, date, "all"),
    soft(cutRep(date)),
    soft(finalList()),
    daySnapshot(date),
  ]);
  const m = new Map();
  (sum?.topDefects ?? []).forEach((d) => mergeInto(m, d.defectName, d.totalDefects, areaText(d.area)));
  cutNames(cut).forEach((v) => mergeInto(m, v.name, v.count, v.area));
  finalDay(fin, date).names.forEach((v) => mergeInto(m, v.name, v.count, v.area));
  return top3(m, totalsOf(snap).defects);
}

/* ---------- Semua line Sewing; top 3 defect tiap line diambil saat line dibuka ---------- */
async function loadSewingLines(date) {
  const rep = await dailyRep(date);
  return (rep?.lineSummaries ?? [])
    .filter((l) => String(l.section).toUpperCase() === "SEWING")
    .map((l) => ({
      lineId: l.lineId,
      name: l.lineName,
      inspected: l.totalQuantityInspect ?? 0,
      defects: l.totalDefects ?? 0,
      rate: rateOf(l.totalDefects ?? 0, l.totalQuantityInspect ?? 0),
    }))
    .sort((a, b) => b.rate - a.rate || a.name.localeCompare(b.name, "en", { numeric: true }));
}

async function loadLineTop(date, lineId) {
  const r = await lineRep(date, lineId);
  const total = (r?.defectSummaries ?? []).reduce((n, d) => n + (d.totalDefects ?? 0), 0);
  return (r?.defectSummaries ?? [])
    .filter((d) => d.totalDefects > 0)
    .sort((a, b) => b.totalDefects - a.totalDefects)
    .slice(0, 3)
    .map((d) => ({ name: d.defectTypeName, area: areaText(d.areaName ?? d.defectAreaName ?? d.area), count: d.totalDefects, share: total ? r1((d.totalDefects / total) * 100) : 0 }));
}

/* ---------- hook: ambil data, simpan hasil terakhir saat penyegaran gagal ---------- */
function useLive(deps, load, tick = 0) {
  const key = JSON.stringify(deps);
  const [st, setSt] = useState({ key, data: null, error: "" });
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    let off = false;
    loadRef
      .current()
      .then((data) => {
        if (!off) setSt({ key, data, error: "" });
      })
      .catch((e) => {
        if (off) return;
        setSt((s) => ({ key, data: s.key === key ? s.data : null, error: e?.message || "Failed to load data." }));
      });
    return () => {
      off = true;
    };
  }, [key, tick]);
  const fresh = st.key === key;
  const data = fresh ? st.data : null;
  const error = fresh ? st.error : "";
  return { data, error, loading: data == null && !error };
}

export const useSummary = (date, tick) => useLive(["sum", date], () => loadSummary(date), tick);
export const useTrend = (section, date, tick) => useLive(["tr", section, date], () => loadTrend(section, date), tick);
export const useHourly = (section, date, tick) => useLive(["hr", section, date], () => loadHourly(section, date), tick);
export const useTop = (section, date, tick) => useLive(["tp", section, date], () => loadTop(section, date), tick);
export const useSewingLines = (date, tick) => useLive(["sl", date], () => loadSewingLines(date), tick);
export const useLineTop = (date, lineId) => useLive(["lt", date, lineId], () => loadLineTop(date, lineId), 0);

/* ---------- penyegaran otomatis ---------- */
export function useLiveTick(ms = REFRESH_MS) {
  const [state, setState] = useState(() => ({ tick: 0, updatedAt: new Date() }));
  useEffect(() => {
    let last = Date.now();
    const bump = () => {
      last = Date.now();
      setState((s) => ({ tick: s.tick + 1, updatedAt: new Date() }));
    };
    // cadangan berkala (tab yang tidak dilihat dilewati)
    const t = setInterval(() => {
      if (!document.hidden) bump();
    }, ms);
    // segarkan setiap ada input, edit, atau hapus data
    const onChange = () => bump();
    // kembali ke tab setelah lama: segarkan bila data sudah terlalu lama
    const onVisible = () => {
      if (!document.hidden && Date.now() - last >= ms) bump();
    };
    window.addEventListener(DATA_CHANGED, onChange);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      window.removeEventListener(DATA_CHANGED, onChange);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [ms]);
  return state;
}
