export const PANELS = [
  "FRONT", "BACK", "SLEEVE",
  "BKYK", "COLLAR", "CUFF",
  "PCT", "PLT", "TAB",
];

// Input panel hanya untuk proses ini
export const PANEL_PROCESSES = ["cutting", "fuse"];

// checked: { FRONT: "3" }, defects: { FRONT: "1" }, ptypes: { FRONT: { ids: [7], qty: {} } }
// -> [{ panel: "FRONT", quantity: 3, defectQuantity: 1, defects: [{ defectTypeId: 7, quantity: 1 }] }]
// (defectQuantity dan defects per panel: nama field tebakan, backend belum mendefinisikannya)
// Backend memakai fail-on-unknown-properties: field yang tidak dikenal membuat request
// ditolak (400). Karena itu defect per panel baru dikirim bila SEND_PANEL_DEFECTS = true,
// yaitu setelah backend punya field tersebut.
export const SEND_PANEL_DEFECTS = false;

export const panelsToBody = (checked = {}, defects = {}, ptypes = {}) =>
  PANELS.map((panel) => {
    const d = Number(defects[panel]) || 0;
    const t = ptypes[panel] ?? { ids: [], qty: {} };
    const base = { panel, quantity: Number(checked[panel]) || 0 };
    return SEND_PANEL_DEFECTS
      ? { ...base, defectQuantity: d, defects: d > 0 ? defectRows(t.ids, t.qty, d) : [] }
      : base;
  }).filter((p) => p.quantity > 0);

// [{ panel, quantity }] dari backend -> { FRONT: "3" }
export const panelsFromItem = (list) =>
  Object.fromEntries(
    (list ?? []).map((p) => [p.panel, String(p.quantity ?? "")]),
  );

// [{ panel, defectQuantity }] dari backend -> { FRONT: "1" }
export const panelDefectsFromItem = (list) =>
  Object.fromEntries(
    (list ?? [])
      .filter((p) => Number(p.defectQuantity) > 0)
      .map((p) => [p.panel, String(p.defectQuantity)]),
  );

// [{ panel, defects: [{ defectTypeId, quantity }] }] -> { FRONT: { ids, qty } }
export const panelTypesFromItem = (list) =>
  Object.fromEntries(
    (list ?? [])
      .filter((p) => Array.isArray(p.defects) && p.defects.length > 0)
      .map((p) => [
        p.panel,
        {
          ids: p.defects.map((d) => d.defectTypeId),
          qty: Object.fromEntries(
            p.defects.map((d) => [d.defectTypeId, String(d.quantity ?? "")]),
          ),
        },
      ]),
  );

export const sumPanels = (obj = {}) =>
  PANELS.reduce((n, p) => n + (Number(obj[p]) || 0), 0);

// gabungan jenis defect semua panel -> { typeIds, typeQty } untuk satu style
export const aggregatePanelTypes = (defects = {}, ptypes = {}) => {
  const sums = {};
  for (const p of PANELS) {
    const d = Number(defects[p]) || 0;
    const t = ptypes[p];
    if (!(d > 0) || !t) continue;
    for (const r of defectRows(t.ids, t.qty, d))
      sums[r.defectTypeId] = (sums[r.defectTypeId] || 0) + (r.quantity || 0);
  }
  return {
    typeIds: Object.keys(sums).map((k) => (isNaN(k) ? k : Number(k))),
    typeQty: Object.fromEntries(Object.entries(sums).map(([k, v]) => [k, String(v)])),
  };
};

// pesan kesalahan panel (kosong bila benar)
export const panelError = (checked = {}, defects = {}, ptypes = {}) => {
  for (const p of PANELS) {
    const c = Number(checked[p]) || 0;
    const d = Number(defects[p]) || 0;
    if (d > 0 && c === 0) return `${p}: enter the checked quantity first.`;
    if (d > c) return `${p}: defect is greater than checked.`;
    if (d > 0) {
      const t = ptypes[p] ?? { ids: [], qty: {} };
      const e = defectError(t.ids, t.qty, d);
      if (e) return `${p}: ${e}`;
    }
  }
  return "";
};

// Beberapa jenis defect dalam satu style:
// satu jenis -> jumlahnya = QTY DEFF; lebih dari satu -> tiap jenis punya jumlah sendiri.
export const defectRows = (ids, qty = {}, total = 0) =>
  ids.length === 1
    ? [{ defectTypeId: ids[0], quantity: total }]
    : ids.map((id) => ({ defectTypeId: id, quantity: Number(qty[id]) || 0 }));

// pesan kesalahan (kosong bila benar)
export const defectError = (ids, qty = {}, total = 0) => {
  if (!(total > 0)) return "";
  if (ids.length === 0) return "select at least one defect type.";
  if (ids.length > 1) {
    if (ids.some((id) => !(Number(qty[id]) > 0)))
      return "enter the quantity for each selected defect type.";
    const sum = ids.reduce((n, id) => n + Number(qty[id]), 0);
    if (sum !== total)
      return `defect quantities add up to ${sum}, but QTY DEFF is ${total}.`;
  }
  return "";
};

export const CUTTING_PROCESSES = [
  {
    key: "marker",
    label: "MARKER",
    defects: [
      "Overlapping", "Not clear print", "Pattern not same",
      "Wrong qty", "No Allowance/Matching", "Other",
    ],
  },
  {
    key: "fabric",
    label: "FABRIC",
    defects: [
      "Inconsistent color", "Off shade", "Thick pick", "Broken",
      "Crease mark", "Stain", "Dot stain", "Yarnpull", "Miss print",
      "Foreign yarn", "Bowing", "Skewing", "Line", "Less crinkle",
      "Knot", "Other",
    ],
  },
  {
    key: "spreading",
    label: "SPREADING",
    defects: [
      "Length Sorter", "Width Sorter", "Weavy",
      "Wrong Side", "Improper fabric spreading", "Other",
    ],
  },
  {
    key: "cutting",
    label: "CUTTING",
    defects: [
      "Smaller from pattern", "Bigger from pattern", "No notch",
      "Wrong Notch", "Notch to Deep", "Uneven cutting", "Unbalance",
      "Unmatch", "Poor shape", "Yarnpull", "Shifted center line", "Other",
    ],
  },
  {
    key: "fuse",
    label: "FUSE",
    defects: [
      "Bubbling", "Strike-Through", "Not enough againts pattern",
      "Wrong position", "Weaving Defect", "Dirty", "Thread",
      "Delimination", "IL folded", "Missing IL", "Other",
    ],
  },
  {
    key: "bundle",
    label: "BUNDLE & NUMBERING",
    defects: ["Wrong Number", "Wrong ticket bundle", "Other"],
  },
];