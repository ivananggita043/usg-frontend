import { useEffect, useState } from "react";
import { fetchMyInspections, loadDefectTypes } from "./inspections.js";
import { SECTIONS, hourSlots } from "../config/sections.js";

/* Statistik section inspeksi (sewing, washing, finishing, packing).
   Data diunduh sekali, lalu semua angka dihitung di frontend. */

const pad2 = (n) => String(n).padStart(2, "0");
const isoOfDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const rateOf = (d, i) => (i ? +((d / i) * 100).toFixed(1) : 0);
const nice = (c) => String(c ?? "").replace(/^DEFECT_/, "").replace(/_/g, " ");

// "10.00 – 11.00" -> 10
const hourOfSlot = (slot) => {
  const m = /^(\d{1,2})[.:]/.exec(slot ?? "");
  return m ? Number(m[1]) : null;
};

// nama defect; "OTHER" tetap terpisah per kategori
function defectName(t) {
  const name = (t?.name ?? "Defect").trim();
  const other = /^OTHERS?$/i.test(name);
  return {
    key: other ? `${name.toUpperCase()}|${t?.category ?? ""}` : name.toUpperCase(),
    label: other && t?.category ? `${name} (${nice(t.category)})` : name,
  };
}

const addDefects = (map, x, typesById) =>
  (x.defects ?? []).forEach((d) => {
    const { key, label } = defectName(typesById[d.defectTypeId]);
    const cur = map.get(key) ?? { name: label, count: 0 };
    cur.count += d.quantity || 0;
    map.set(key, cur);
  });

const topOf = (map, limit) =>
  [...map.values()].sort((a, b) => b.count - a.count).slice(0, limit);

// unduh sekali: daftar inspeksi section + daftar defect type
export function useInspectionStatsData(section, enabled) {
  const [state, setState] = useState({ list: null, types: {}, loading: enabled, error: "" });

  useEffect(() => {
    if (!enabled) return;
    const ctrl = new AbortController();
    setState({ list: null, types: {}, loading: true, error: "" });
    Promise.all([
      fetchMyInspections(section, ctrl.signal),
      loadDefectTypes().catch(() => []),
    ])
      .then(([list, types]) =>
        setState({
          list,
          types: Object.fromEntries(types.map((t) => [t.id, t])),
          loading: false,
          error: "",
        }),
      )
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setState({
          list: null,
          types: {},
          loading: false,
          error: e.message || "Failed to load statistics.",
        });
      });
    return () => ctrl.abort();
  }, [section, enabled]);

  return state;
}

// semua inspeksi pada rentang tanggal -> kumpulan agregat
function collect(list, typesById, endISO, days) {
  const [y, m, d] = endISO.split("-").map(Number);
  const dates = [];
  for (let k = days - 1; k >= 0; k--) dates.push(isoOfDate(new Date(y, m - 1, d - k)));
  const idx = Object.fromEntries(dates.map((iso, i) => [iso, i]));

  const day = dates.map(() => ({ checks: 0, insp: 0, def: 0 }));
  const hours = new Map(hourSlots().map((h) => [h, { checks: 0, insp: 0, def: 0 }]));
  const lines = new Map();
  const types = new Map();
  list.forEach((x) => {
    if (!x.inspectionDate) return;
    const i = idx[x.inspectionDate];
    if (i === undefined) return;
    const insp = x.inspectQuantity || 0;
    const def = x.totalDefect || 0;

    day[i].checks += 1;
    day[i].insp += insp;
    day[i].def += def;

    const h = hours.get(hourOfSlot(x.inspectionTimeSlot));
    if (h) {
      h.checks += 1;
      h.insp += insp;
      h.def += def;
    }

    const ln = (x.lineName || "-").trim();
    const l = lines.get(ln.toUpperCase()) ?? { name: ln, checks: 0, insp: 0, def: 0, types: new Map() };
    l.checks += 1;
    l.insp += insp;
    l.def += def;
    addDefects(l.types, x, typesById);
    lines.set(ln.toUpperCase(), l);

    addDefects(types, x, typesById);
  });

  return { dates, day, hours, lines, types };
}

// bentuk sama dengan fungsi mock di halaman Statistics
export function buildInspectionStats(list, typesById, endISO, days, section) {
  const { dates, day, hours, lines, types } = collect(list, typesById, endISO, days);
  const sum = (k) => day.reduce((a, r) => a + r[k], 0);
  const insp = sum("insp");
  const def = sum("def");

  const typeList = [...types.values()].sort((a, b) => b.count - a.count);
  const typeTotal = typeList.reduce((a, b) => a + b.count, 0);
  let cum = 0;

  return {
    trend: {
      dates,
      series: [
        {
          section,
          name: SECTIONS[section]?.label ?? section,
          values: day.map((r) => rateOf(r.def, r.insp)),
        },
      ],
      totals: { inspections: sum("checks"), pieces: insp, defects: def, rate: rateOf(def, insp) },
    },
    hourly: {
      applicable: SECTIONS[section]?.frequency === "hourly",
      hours: [...hours.entries()].map(([hour, h]) => ({
        hour,
        inspections: h.checks,
        defects: h.def,
        rate: rateOf(h.def, h.insp),
      })),
    },
    defects: {
      total: typeTotal,
      rows: typeList.slice(0, 8).map((r) => {
        cum += r.count;
        return {
          ...r,
          share: typeTotal ? +((r.count / typeTotal) * 100).toFixed(1) : 0,
          cum: typeTotal ? Math.round((cum / typeTotal) * 100) : 0,
        };
      }),
    },
    lines: {
      kind: "line",
      rows: [...lines.values()]
        .map((l) => ({ name: l.name, rate: rateOf(l.def, l.insp), inspections: l.checks }))
        .sort((a, b) => b.rate - a.rate),
    },
    volume: { dates, values: day.map((r) => r.insp) }, // total pcs yang diinspeksi per hari
  };
}

// top 3 defect untuk tiap line -> bentuk sama dengan statsLineDefects()
export function buildLineDefects(list, typesById, endISO, days) {
  const { lines } = collect(list, typesById, endISO, days);
  return [...lines.values()]
    .map((l) => ({
      name: l.name,
      inspections: l.checks,
      defects: l.def,
      rate: rateOf(l.def, l.insp),
      top: topOf(l.types, 3),
    }))
    .sort((a, b) => b.rate - a.rate || b.inspections - a.inspections);
}

// defect rate per line per jam pada satu tanggal (heatmap hourly)
export function buildLineHourly(list, typesById, dateISO) {
  const lines = new Map();
  const used = new Set();
  list.forEach((x) => {
    if (x.inspectionDate !== dateISO) return;
    const h = hourOfSlot(x.inspectionTimeSlot);
    if (h === null) return;
    const ln = (x.lineName || "-").trim();
    const l = lines.get(ln.toUpperCase()) ?? { name: ln, cells: new Map() };
    const c = l.cells.get(h) ?? { checks: 0, insp: 0, def: 0, types: new Map() };
    c.checks += 1;
    c.insp += x.inspectQuantity || 0;
    c.def += x.totalDefect || 0;
    addDefects(c.types, x, typesById);
    l.cells.set(h, c);
    lines.set(ln.toUpperCase(), l);
    used.add(h);
  });
  if (!used.size) return { hours: [], lines: [] };
  const lo = Math.min(...used);
  const hi = Math.max(...used);
  const hours = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const rows = [...lines.values()]
    .map((l) => {
      const cells = hours.map((hour) => {
        const c = l.cells.get(hour);
        return c
          ? {
              hour,
              inspections: c.checks,
              defects: c.def,
              rate: rateOf(c.def, c.insp),
              top: topOf(c.types, 3),
            }
          : { hour, inspections: 0, defects: 0, rate: null, top: [] };
      });
      const tIns = [...l.cells.values()].reduce((a, c) => a + c.insp, 0);
      const tDef = [...l.cells.values()].reduce((a, c) => a + c.def, 0);
      return { name: l.name, cells, rate: rateOf(tDef, tIns) };
    })
    .sort((a, b) =>
      String(a.name).localeCompare(String(b.name), undefined, { numeric: true }),
    );
  return { hours, lines: rows };
}

export function buildBuyerStyleStats(list, typesById, endISO, days) {
  const [y, m, d] = endISO.split("-").map(Number);
  const dates = [];
  for (let k = days - 1; k >= 0; k--) dates.push(isoOfDate(new Date(y, m - 1, d - k)));
  const idx = Object.fromEntries(dates.map((iso, i) => [iso, i]));
  const zeros = () => Array(days).fill(0);
  const norm = (s) => String(s ?? "").trim().toUpperCase();

  const styleMap = new Map(); // "BUYER|STYLE" -> agregat
  list.forEach((x) => {
    if (!x.inspectionDate) return;
    const i = idx[x.inspectionDate];
    if (i === undefined) return;
    const k = `${norm(x.buyerName)}|${norm(x.styleCode)}`;
    const o = styleMap.get(k) ?? {
      buyer: x.buyerName,
      style: x.styleCode,
      chk: zeros(), // jumlah pengecekan
      qty: zeros(), // pcs yang diperiksa
      def: zeros(), // pcs defect
      types: new Map(),
    };
    o.chk[i] += 1;
    o.qty[i] += x.inspectQuantity || 0;
    o.def[i] += x.totalDefect || 0;
    addDefects(o.types, x, typesById);
    styleMap.set(k, o);
  });

  const sum = (a) => a.reduce((p, q) => p + q, 0);
  const add = (group, f) => group.reduce((a, o) => a.map((v, i) => v + o[f][i]), zeros());

  const pack = (name, group, extra = {}) => {
    const chk = add(group, "chk");
    const qty = add(group, "qty");
    const def = add(group, "def");
    const types = new Map();
    group.forEach((o) =>
      o.types.forEach((t, key) => {
        const cur = types.get(key) ?? { name: t.name, count: 0 };
        cur.count += t.count;
        types.set(key, cur);
      }),
    );
    const defects = sum(def);
    return {
      name,
      inspections: sum(chk),
      defects,
      rate: rateOf(defects, sum(qty)),
      series: qty.map((n, i) => (n ? rateOf(def[i], n) : null)),
      topDefects: topOf(types, 5),
      ...extra,
    };
  };

  const items = [...styleMap.values()];
  const styles = items.map((o) => pack(o.style, [o], { buyer: o.buyer }));
  const buyers = [...new Set(items.map((o) => norm(o.buyer)))].map((bk) => {
    const group = items.filter((o) => norm(o.buyer) === bk);
    const buyerName = group[0].buyer;
    return pack(buyerName, group, {
      styles: group.map((o) => pack(o.style, [o], { buyer: buyerName })),
    });
  });

  return { dates, buyers, styles };
}