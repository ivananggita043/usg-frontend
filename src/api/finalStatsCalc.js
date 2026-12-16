// Hitungan statistik Final dari daftar inspeksi (tanpa React dan tanpa jaringan, supaya mudah dites).
//  pre    = item /final/inspections (FinalInspectionResponse)
//  inline = item /final/inline-inspections/paginated (tanpa daftar defect)

const num = (v) => Number(v) || 0;
const rate = (a, b) => (b > 0 ? (a / b) * 100 : 0);

export const catLabel = (c) => {
  const t = String(c || "OTHER").replace(/_/g, " ").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

const purposeLabel = (p) =>
  String(p ?? "-").replace(/_PERCENT$/, "").replace(/_(\d+)$/, " $1%").replace(/_/g, " ");

const preNorm = (x) => ({
  tab: "pre",
  date: x.inspectionDate,
  buyer: x.buyerName || "-",
  style: x.styleCode || x.styles?.[0]?.styleCode || "-",
  po: String(x.poNumber ?? "").trim(),
  result: x.inspectionResult === "SHIPMENT_RELEASE" ? "good" : x.inspectionResult === "SHIPMENT_REJECT" ? "bad" : "none",
  qty: num(x.totalInspected),
  defect: num(x.totalDefect),
  major: num(x.totalMajor),
  minor: num(x.totalMinor),
  aql: x.aqlLevel != null ? String(x.aqlLevel) : "-",
  purpose: x.purposeLabel || purposeLabel(x.purpose),
  defects: Array.isArray(x.defects) ? x.defects : [],
});

const inlineNorm = (x) => ({
  tab: "inline",
  date: x.inspectionDate,
  buyer: x.buyerName || "-",
  style: x.styleCode || "-",
  po: "",
  result: x.inspectionResult === "PASS" ? "good" : x.inspectionResult === "REJECT" ? "bad" : "none",
  qty: num(x.totalQtyInspect),
  defect: 0,
  major: 0,
  minor: 0,
  aql: "",
  purpose: String(x.purpose ?? "-").replace(/_/g, " "),
  defects: [],
});

const addDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

function bump(map, key, init) {
  let v = map.get(key);
  if (!v) { v = init(); map.set(key, v); }
  return v;
}

const tally = (o, r) => { o.checks += 1; o[r.result === "good" ? "good" : r.result === "bad" ? "bad" : "none"] += 1; };

/**
 * type: "all" | "pre" | "inline"; start/end: "YYYY-MM-DD"; catOf: Map(defectTypeId -> kategori)
 */
export function buildStatistics({ pre = [], inline = [], catOf = new Map() }, { type = "all", start, end }) {
  const rows = [
    ...(type === "inline" ? [] : pre.map(preNorm)),
    ...(type === "pre" ? [] : inline.map(inlineNorm)),
  ];
  const preRows = rows.filter((r) => r.tab === "pre");

  /* ---- angka utama ---- */
  const totals = { checks: 0, good: 0, bad: 0, none: 0, qty: 0 };
  rows.forEach((r) => { tally(totals, r); totals.qty += r.qty; });
  const preQty = preRows.reduce((s, r) => s + r.qty, 0);
  const defectPcs = preRows.reduce((s, r) => s + r.defect, 0);
  const major = preRows.reduce((s, r) => s + r.major, 0);
  const minor = preRows.reduce((s, r) => s + r.minor, 0);
  totals.passRate = rate(totals.good, totals.checks);
  totals.defectPcs = defectPcs;
  totals.defectRate = rate(defectPcs, preQty);
  totals.major = major;
  totals.minor = minor;

  /* ---- tren per hari (untuk Weekly dan Monthly) ---- */
  const trendMap = new Map();
  if (start && end) for (let d = start, i = 0; d <= end && i < 400; d = addDays(d, 1), i += 1) trendMap.set(d, { date: d, good: 0, bad: 0, none: 0 });
  rows.forEach((r) => {
    const t = trendMap.get(r.date);
    if (t) t[r.result] += 1;
  });
  const trend = [...trendMap.values()];

  /* ---- defect (hanya PRE & FINAL, karena daftar inline tidak membawa defect) ---- */
  const byName = new Map();
  const byCat = new Map();
  preRows.forEach((r) => {
    r.defects.forEach((d) => {
      const q = num(d.quantity);
      if (!q) return;
      const name = d.defectName || "-";
      bump(byName, name, () => ({ name, qty: 0 })).qty += q;
      const cat = catLabel(catOf.get(d.defectTypeId));
      const c = bump(byCat, cat, () => ({ name: cat, qty: 0, areas: new Map() }));
      c.qty += q;
      bump(c.areas, d.defectAreaName || "-", () => ({ name: d.defectAreaName || "-", qty: 0 })).qty += q;
    });
  });
  const desc = (a, b) => b.qty - a.qty || a.name.localeCompare(b.name);
  const topDefects = [...byName.values()].sort(desc).slice(0, 5);
  const categories = [...byCat.values()]
    .map((c) => ({ name: c.name, qty: c.qty, areas: [...c.areas.values()].sort(desc) }))
    .sort(desc);

  /* ---- per buyer, per style ---- */
  const buyerMap = new Map();
  rows.forEach((r) => {
    const b = bump(buyerMap, r.buyer, () => ({ name: r.buyer, checks: 0, good: 0, bad: 0, none: 0, qty: 0, preQty: 0, defect: 0, styles: new Map() }));
    tally(b, r);
    b.qty += r.qty;
    if (r.tab === "pre") { b.preQty += r.qty; b.defect += r.defect; }
    const s = bump(b.styles, r.style, () => ({ name: r.style, checks: 0, good: 0, bad: 0, none: 0, qty: 0 }));
    tally(s, r);
    s.qty += r.qty;
  });
  const buyers = [...buyerMap.values()]
    .map((b) => ({
      name: b.name, checks: b.checks, good: b.good, bad: b.bad, none: b.none, qty: b.qty,
      passRate: rate(b.good, b.checks),
      defectRate: b.preQty > 0 ? rate(b.defect, b.preQty) : null,
      styles: [...b.styles.values()].sort((x, y) => y.checks - x.checks || x.name.localeCompare(y.name)),
    }))
    .sort((a, b) => b.checks - a.checks || a.name.localeCompare(b.name));

  /* ---- per PO: yang bermasalah di atas ---- */
  const poMap = new Map();
  preRows.forEach((r) => {
    if (!r.po) return;
    const p = bump(poMap, r.po, () => ({ po: r.po, buyer: r.buyer, checks: 0, good: 0, bad: 0, none: 0, qty: 0, defect: 0 }));
    tally(p, r);
    p.qty += r.qty;
    p.defect += r.defect;
  });
  const pos = [...poMap.values()]
    .map((p) => ({ ...p, defectRate: rate(p.defect, p.qty) }))
    .sort((a, b) => b.bad - a.bad || b.defectRate - a.defectRate || a.po.localeCompare(b.po));

  /* ---- rincian: AQL dan purpose ---- */
  const group = (list, keyOf) => {
    const m = new Map();
    list.forEach((r) => {
      const k = keyOf(r);
      if (!k) return;
      tally(bump(m, k, () => ({ name: k, checks: 0, good: 0, bad: 0, none: 0 })), r);
    });
    return [...m.values()].sort((a, b) => b.checks - a.checks || a.name.localeCompare(b.name));
  };
  const aql = group(preRows, (r) => (r.aql && r.aql !== "-" ? `AQL ${r.aql}` : ""));
  const purposes = group(rows, (r) => r.purpose);

  return {
    totals, trend, topDefects, categories, buyers, pos, aql, purposes,
    hasPre: preRows.length > 0,
    hasDefects: categories.length > 0,
    major, minor,
  };
}