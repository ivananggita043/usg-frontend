import { useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "./client.js";
import { fetchMyInspections, loadDefectTypes } from "./inspections.js";
import { loadSession } from "../auth/session.js";
import { fetchMyCuttingInspections } from "./cutting.js";
import { PREFIX } from "./inspections.js";

const isSuper = () => loadSession()?.user?.role === "super_admin";

// admin: section otomatis dari akun. super admin: path berbeda + parameter section.
export function fetchInspectionDaily(section, date, signal) {
  const base = isSuper() ? "/superadmin/inspection/reports" : "/admin/inspection/reports";
  const q = `date=${date}${isSuper() ? `&section=${section.toUpperCase()}` : ""}`;
  return apiFetch(`${base}/daily?${q}`, { signal });
}

const normName = (s) => String(s ?? "").trim().toUpperCase().replace(/\s+/g, " ");
const catOf = (d) => d.category ?? d.categoryName ?? d.defectCategory ?? "";
const niceCat = (c) =>
  String(c).replace(/^DEFECT_/, "").replace(/_/g, " ").toLowerCase()
    .replace(/^\w/, (x) => x.toUpperCase());

// Gabungkan defect bernama sama (area berbeda), lalu ambil teratas.
// "OTHER" tetap terpisah per kategori.
const topByName = (list, limit) => {
  const m = new Map();
  list.forEach((d) => {
    const name = String(d.defectTypeName ?? "").trim();
    if (!name || !(d.totalDefects > 0)) return;
    const isOther = normName(name) === "OTHER" || normName(name) === "OTHERS";
    const cat = isOther ? catOf(d) : "";
    const key = `${normName(name)}|${cat}`;
    const cur = m.get(key) ?? {
      name: isOther && cat ? `${name} (${niceCat(cat)})` : name,
      count: 0,
    };
    cur.count += d.totalDefects;
    m.set(key, cur);
  });
  return [...m.values()].sort((a, b) => b.count - a.count).slice(0, limit);
};

// laporan backend -> bentuk dashboard admin: { overview, lines, topDefects }
export function adaptInspectionDay(rep) {
  const insp = rep?.totalQuantityInspect ?? 0;
  const def = rep?.totalDefects ?? 0;
  return {
    overview: {
      inspections: rep?.totalInspection ?? 0,
      defect: def,
      passRate: insp ? +(100 - (def / insp) * 100).toFixed(1) : 0,
      total: insp,
    },
    lines: [...(rep?.lineSummaries ?? [])]
      .sort((a, b) => String(a.lineName).localeCompare(String(b.lineName), undefined, { numeric: true }))
      .map((l) => ({
        name: l.lineName,
        pct: l.totalQuantityInspect
          ? Math.round(100 - (l.totalDefects / l.totalQuantityInspect) * 100)
          : 0,
      })),
    topDefects: topByName(rep?.defectSummaries ?? [], 3),
    washingTypes: (rep?.washingTypeSummaries ?? []).map((w) => ({
      name: w.washingType === "BULK" ? "Bulk" : "Repair",
      inspections: w.totalInspections,
      qty: w.totalQuantityInspect,
      defects: w.totalDefects,
      pct: w.totalQuantityInspect
        ? Math.round(100 - (w.totalDefects / w.totalQuantityInspect) * 100)
        : 0,
    })),
    overall: (rep?.defectSummaries ?? []).map((d) => ({
      name: d.defectTypeName,
      area: d.areaName,
      count: d.totalDefects,
    })),
  };
}

export function useInspectionDay(section, date, enabled) {
  const [state, setState] = useState({ data: null, loading: enabled, error: "" });

  useEffect(() => {
    if (!enabled) return;
    const ctrl = new AbortController();
    setState((s) => ({ ...s, loading: true, error: "" }));
    fetchInspectionDaily(section, date, ctrl.signal)
      .then((rep) => setState({ data: adaptInspectionDay(rep), loading: false, error: "" }))
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setState({ data: null, loading: false, error: e.message || "Failed to load data." });
      });
    return () => ctrl.abort();
  }, [section, date, enabled]);

  return state;
}

/* ---------- buyer & style: persentase dan top 3 defect ---------- */
const pad2 = (n) => String(n).padStart(2, "0");
const localISO = (d) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const key = (s) => String(s ?? "").trim().toUpperCase();
const nice = (c) => String(c ?? "").replace(/^DEFECT_/, "").replace(/_/g, " ");

const newAgg = () => ({ inspections: 0, qty: 0, defects: 0, d: new Map() });

function addTo(a, x, typesById) {
  a.inspections += 1;
  a.qty += x.inspectQuantity ?? 0;
  a.defects += x.totalDefect ?? 0;
  (x.defects ?? []).forEach((d) => {
    const t = typesById[d.defectTypeId];
    const name = (t?.name ?? "Defect").trim();
    const other = /^OTHERS?$/i.test(name); // OTHER tetap terpisah per kategori
    // area ikut dihitung: tipe sama di area berbeda dipisah (mis. NECK/COLLAR · BROKEN STITCH)
    const area = (t?.areaName || (other ? "" : nice(t?.category)) || "").trim();
    const k = `${key(area)}|${other ? `${key(name)}|${t?.category ?? ""}` : key(name)}`;
    const label = other && t?.category ? `${name} (${nice(t.category)})` : name;
    const cur = a.d.get(k) ?? { name: label, area, count: 0 };
    cur.count += d.quantity;
    a.d.set(k, cur);
  });
}

const finish = (name, a, extra = {}) => ({
  name,
  ...extra,
  inspections: a.inspections,
  qty: a.qty,
  defects: a.defects,
  rate: a.qty ? +((a.defects / a.qty) * 100).toFixed(1) : 0,
  delta: 0,
  topDefects: [...a.d.values()].sort((x, y) => y.count - x.count).slice(0, 3),
  allDefects: [...a.d.values()].sort((x, y) => y.count - x.count), // semua defect (area, jenis, jumlah)
});

// daftar inspeksi -> [{ name, rate, topDefects, styles: [...] }] untuk satu tanggal
export function buildBuyerStyle(list, typesById, iso) {
  const buyers = new Map();
  list
    .filter((x) => x.inspectionDate === iso)
    .forEach((x) => {
      const bk = key(x.buyerName);
      const b = buyers.get(bk) ?? { name: x.buyerName, agg: newAgg(), styles: new Map() };
      addTo(b.agg, x, typesById);
      const sk = key(x.styleCode);
      const s = b.styles.get(sk) ?? { name: x.styleCode, agg: newAgg() };
      addTo(s.agg, x, typesById);
      b.styles.set(sk, s);
      buyers.set(bk, b);
    });

  return [...buyers.values()].map((b) => ({
    ...finish(b.name, b.agg),
    styles: [...b.styles.values()].map((s) => finish(s.name, s.agg)),
  }));
}

// cutting: tiap item style dijadikan satu "inspeksi" supaya bisa dihitung dengan buildBuyerStyle
function flattenCutting(list) {
  const types = {};
  const flat = [];
  list.forEach((c) => {
    (c.items ?? []).forEach((it) => {
      if (it.defectTypeId)
        types[it.defectTypeId] = { id: it.defectTypeId, name: it.defectTypeName || "Defect", category: "" };
      flat.push({
        createdAt: c.createdAt,
        inspectionDate: c.inspectionDate,
        buyerName: it.buyerName,
        styleCode: it.styleCode,
        inspectQuantity: it.quantityInspect ?? 0,
        totalDefect: it.quantityDefect ?? 0,
        defect:
          it.defectTypeId && it.quantityDefect
            ? [{ defectTypeId: it.defectTypeId, quantity: it.quantityDefect }]
            : [],
      });
    });
  });
  return { flat, types };
}

export function useBuyerStyleDay(section, date, enabled, refreshKey = 0) {
  const [raw, setRaw] = useState({ list: null, types: {}, error: "" });
  const secRef = useRef(null);

  useEffect(() => {
    if (!enabled) return;
    const ctrl = new AbortController();
    // reset tampilan hanya saat ganti section; refresh berkala berjalan diam-diam
    if (secRef.current !== section) {
      secRef.current = section;
      setRaw({ list: null, types: {}, error: "" });
    }

    const isCut = section === "cutting";
    Promise.all([
      isCut ? fetchMyCuttingInspections(ctrl.signal) : fetchMyInspections(section, ctrl.signal),
      isCut ? Promise.resolve([]) : loadDefectTypes().catch(() => []),
    ])
      .then(([list, types]) => {
        if (isCut) {
          const f = flattenCutting(list);
          setRaw({ list: f.flat, types: f.types, error: "" });
        } else {
          setRaw({
            list,
            types: Object.fromEntries(types.map((t) => [t.id, t])),
            error: "",
          });
        }
      })
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setRaw((r) => (r.list ? r : { list: null, types: {}, error: e.message || "Failed to load data." }));
      });
    return () => ctrl.abort();
  }, [section, enabled, refreshKey]);

  const data = useMemo(
    () => (raw.list ? buildBuyerStyle(raw.list, raw.types, date) : null),
    [raw, date],
  );
  return { data, loading: enabled && raw.list === null && !raw.error, error: raw.error };
}

/* ---------- rincian harian per line (sewing): top defect, per jam, daftar inspeksi ---------- */
const hourOf = (slot) => {
  const m = /^(\d{1,2})[.:]/.exec(slot ?? "");
  return m ? Number(m[1]) : null;
};
const rateOf = (d, q) => (q ? +((d / q) * 100).toFixed(1) : 0);

// 3 defect teratas seluruh section pada satu tanggal (dengan area)
export function topOfDay(list, typesById, iso) {
  const a = newAgg();
  list.filter((x) => x.inspectionDate === iso).forEach((x) => addTo(a, x, typesById));
  return finish("", a).topDefects;
}

export function buildLineDay(list, typesById, iso, section = "sewing") {
  const rows = list
    .filter((x) => x.inspectionDate === iso)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const lines = new Map();
  const used = new Set();
  rows.forEach((x) => {
    const name = String(x.lineName || "-").trim();
    const k = key(name);
    const l = lines.get(k) ?? { name, agg: newAgg(), cells: new Map() };
    addTo(l.agg, x, typesById);
    const h = hourOf(x.inspectionTimeSlot) ?? new Date(x.createdAt).getHours();
    const c = l.cells.get(h) ?? newAgg();
    addTo(c, x, typesById);
    l.cells.set(h, c);
    used.add(h);
    lines.set(k, l);
  });

  const hours = used.size
    ? Array.from(
      { length: Math.max(...used) - Math.min(...used) + 1 },
      (_, i) => Math.min(...used) + i,
    )
    : [];

  const byLine = [...lines.values()]
    .map((l) => ({
      ...finish(l.name, l.agg),
      cells: hours.map((hour) => {
        const c = l.cells.get(hour);
        return c
          ? { hour, ...finish("", c) }
          : { hour, inspections: 0, qty: 0, defects: 0, rate: null, topDefects: [] };
      }),
    }))
    .sort((a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true }));

  const checks = rows.map((x) => {
    const t = new Date(x.createdAt);
    return {
      key: x.id,
      id: `${PREFIX[section] ?? "INS"}-${String(x.id).slice(0, 4).toUpperCase()}`,
      line: String(x.lineName || "-").trim(),
      time: `${pad2(t.getHours())}.${pad2(t.getMinutes())}`,
      buyer: x.buyerName || "-",
      style: x.styleCode || "-",
      qty: x.inspectQuantity || 0,
      defects: x.totalDefect || 0,
    };
  });

  return { lines: byLine, hours, checks };
}

// semua defect pada satu tanggal: [{ name, area, count }] (area terpisah)
export function buildOverallDefects(list, typesById, iso) {
  const a = newAgg();
  list.filter((x) => x.inspectionDate === iso).forEach((x) => addTo(a, x, typesById));
  return [...a.d.values()].sort((x, y) => y.count - x.count);
}

// daftar inspeksi section + jenis defect, diunduh sekali; dihitung ulang per tanggal
export function useInspectionDayDetail(section, date, enabled) {
  const [raw, setRaw] = useState({ list: null, types: {}, error: "" });

  useEffect(() => {
    if (!enabled) return;
    const ctrl = new AbortController();
    setRaw({ list: null, types: {}, error: "" });
    Promise.all([
      fetchMyInspections(section, ctrl.signal),
      loadDefectTypes().catch(() => []),
    ])
      .then(([list, types]) =>
        setRaw({ list, types: Object.fromEntries(types.map((t) => [t.id, t])), error: "" }),
      )
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setRaw({ list: null, types: {}, error: e.message || "Failed to load details." });
      });
    return () => ctrl.abort();
  }, [section, enabled]);

  const data = useMemo(
    () =>
      raw.list
        ? {
          ...buildLineDay(raw.list, raw.types, date, section),
          buyers: buildBuyerStyle(raw.list, raw.types, date),
          overall: buildOverallDefects(raw.list, raw.types, date),
          top: topOfDay(raw.list, raw.types, date),
        }
        : null,
    [raw, date, section],
  );
  return { data, loading: enabled && raw.list === null && !raw.error, error: raw.error };
}
