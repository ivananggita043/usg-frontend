import { useEffect, useMemo, useRef, useState } from "react";
import {
  PREFIX,
  SECTION_ENUM,
  deleteInspection,
  fetchMyInspections,
  fetchInspectionsPage,
  fetchInspectionById,
  loadDefectTypes,
  matchDefectType,
  updateInspection,
} from "../api/inspections.js";
import { fetchLines } from "../api/users.js";
import InspectionDetail from "./InspectionDetail.jsx";
import "./History.css";
import "./EditDefects.css";
import { categoriesFor } from "../config/defects.js";
import Pager from "./Pager.jsx";
import { useGenie } from "./useGenie.js";
import { usePagedList } from "../api/paged.js";
import { useBuyers } from "../api/buyers.js";
import { buyerIdOf } from "../api/buyers.js";
import StatusBar from "./StatusBar.jsx";
import MenuDrawer from "./MenuDrawer.jsx";
import PageMenu from "./PageMenu.jsx";
import "./DashboardUser.css";

const SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sept", "Oct", "Nov", "Dec",
];

const pad = (n) => String(n).padStart(2, "0");

const isoOf = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const MENU = [
  { key: "home", label: "HOME", icon: "home" },
  { key: "history", label: "HISTORY", icon: "history" },
  { key: "attendance", label: "ATTENDANCE", icon: "attendance" },
  { key: "profile", label: "PROFILE", icon: "profile" },
];

const BASIC = [
  { k: "buyer", label: "Buyer", type: "select", required: true },
  { k: "style", label: "Style", type: "text", required: true },
  { k: "color", label: "Color", type: "text", required: true },
  {
    k: "qty",
    label: "Inspected qty (pcs)",
    type: "number",
    min: 1,
    required: true,
  },
];

function fieldsFor(section) {
  const f = [...BASIC];

  if (section === "sewing" || section === "finishing") {
    f.push({
      k: "transfer",
      label: "Transfer (pcs)",
      type: "number",
      min: 0,
      required: true,
    });
  }

  if (section === "washing") {
    f.push(
      {
        k: "washingType",
        label: "Washing type",
        type: "select",
        options: ["BULK", "REPAIR"],
        required: true,
      },
      { k: "handfeel", label: "Handfeel", type: "text", required: true },
      { k: "grade", label: "Grade", type: "text", required: true },
    );
  }

  if (section === "finishing") {
    f.push({
      k: "process",
      label: "Process",
      type: "select",
      options: ["WASH", "NON_WASH"],
    });
  }

  if (section === "packing") {
    f.push({
      k: "cartons",
      label: "Cartons checked today",
      type: "number",
      min: 0,
      required: true,
    });
  }

  f.push({ k: "comment", label: "Notes", type: "textarea" });
  return f;
}

function toRow(section, x) {
  const t = new Date(x.createdAt);
  const inspectionDate = x.inspectionDate || isoOf(x.createdAt);
  const [year, month, day] = inspectionDate.split("-").map(Number);
  const inspectionTs = new Date(year, month - 1, day).getTime();

  return {
    key: x.id,
    raw: x,
    id: `${PREFIX[section]}-${String(x.id).slice(0, 4).toUpperCase()}`,
    ts: t.getTime(),
    inspectionDate,
    inspectionTs,
    label: `${day} ${SHORT[month - 1]}`,
    time: `${pad(t.getHours())}.${pad(t.getMinutes())}`,
    buyer: x.buyerName ?? x.buyer ?? "",
    style: x.styleCode,
    color: x.colorName,
    qty: x.inspectQuantity,
    transfer: x.transferQuantity ?? 0,
    washingType: x.washingType ?? "",
    handfeel: x.handfeel ?? "",
    grade: x.grade ?? "",
    process: x.process ?? "",
    cartons: x.qtyCheckCartonToday ?? 0,
    comment: x.comment ?? "",
    slot: x.inspectionTimeSlot ?? "",
    edited: Boolean(x.updatedAt) && new Date(x.updatedAt) - t > 1000,
    by: x.submittedByName ?? "",
    lineName: x.lineName ?? "",
    totalDefect:
      x.totalDefect ??
      (x.defects ?? []).reduce((a, d) => a + d.quantity, 0),
  };
}

const niceCat = (c) =>
  String(c ?? "")
    .replace(/^DEFECT_/, "")
    .replace(/_/g, " ");

const defectLabel = (t) =>
  t ? `${t.areaName || niceCat(t.category)} · ${t.name}` : "Unknown defect (inactive or other section)";

const catLabel = (t) => {
  const c = niceCat(t.category).trim().toUpperCase();
  if (c === "SEWING" || c === "BACK TO LINE") return "DEFECT SEWING";
  if (c === "FABRIC") return "FABRIC DEF";
  return c || "OTHERS";
};

const normText = (x) =>
  String(x ?? "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ")
    .replace(/\s*\/\s*/g, "/");

function DefectStepper({ section, defs, defectTypes, onCount }) {
  const categories = useMemo(() => categoriesFor(section), [section]);
  const all = useMemo(() => Object.values(defectTypes ?? {}), [defectTypes]);

  const [isOpen, setIsOpen] = useState(false);
  const [catKey, setCatKey] = useState(categories[0].key);
  const [area, setArea] = useState(null);
  const [areaQ, setAreaQ] = useState("");
  const [typeQ, setTypeQ] = useState("");

  const cat = categories.find((c) => c.key === catKey) ?? categories[0];
  const isAreaType = cat.kind === "areaType";

  const has = (text, q) =>
    !q.trim() || text.toLowerCase().includes(q.trim().toLowerCase());

  const areas = isAreaType
    ? cat.areas.filter((a) => has(a, areaQ))
    : [];

  const types = cat.types.filter((t) => has(t, typeQ));

  const qtyById = useMemo(
    () =>
      Object.fromEntries(
        defs.map((d) => [d.defectTypeId, Number(d.quantity) || 0]),
      ),
    [defs],
  );

  const resolve = (a, type) =>
    matchDefectType(all, section, {
      category: cat.label,
      area: a,
      type,
    });

  const rowsOf = (pred) =>
    defs.reduce(
      (n, d) =>
        pred(defectTypes?.[d.defectTypeId])
          ? n + (Number(d.quantity) || 0)
          : n,
      0,
    );

  const catTotal = (c) =>
    rowsOf((t) => t && normText(c.label) === catLabel(t));

  const pickCat = (key) => {
    setCatKey(key);
    setArea(null);
    setAreaQ("");
    setTypeQ("");
  };

  const addType = (forArea, type) => {
    const hit = resolve(forArea, type);
    if (!hit || qtyById[hit.id] > 0) return;

    onCount(hit.id, 1);
    setIsOpen(false);
    setArea(null);
    setAreaQ("");
    setTypeQ("");
  };

  const closePicker = () => {
    setIsOpen(false);
    setArea(null);
    setAreaQ("");
    setTypeQ("");
  };

  const searchBox = (value, onChange, placeholder) => (
    <input
      type="search"
      className="ed-search"
      placeholder={placeholder}
      aria-label={placeholder}
      autoComplete="off"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );

  const renderTypes = (forArea) =>
    types.length === 0 ? (
      <p className="ed-empty">No defect type found.</p>
    ) : (
      <div className="ed-type-list">
        {types.map((t) => {
          const hit = resolve(forArea, t);
          const added = hit && qtyById[hit.id] > 0;

          return (
            <div className="ed-type-option" key={t}>
              <span className="ed-type-option-name">{t}</span>

              <button
                type="button"
                className={`ed-add-type${added ? " added" : ""}`}
                disabled={!hit || added}
                onClick={() => addType(forArea, t)}
              >
                {added ? "Added" : "+ Add"}
              </button>
            </div>
          );
        })}
      </div>
    );

  return (
    <div className="ed-add-area">
      {!isOpen ? (
        <button
          type="button"
          className="ed-open-picker"
          onClick={() => setIsOpen(true)}
        >
          <span className="ed-open-icon">+</span>
          <span>Add Defect</span>
        </button>
      ) : (
        <div className="ed-picker">
          <div className="ed-picker-head">
            <div>
              <h4>Add defect</h4>
              <p>Select category, area, and defect type.</p>
            </div>

            <button
              type="button"
              className="ed-picker-close"
              onClick={closePicker}
              aria-label="Close defect picker"
            >
              ×
            </button>
          </div>

          <div className="ed-step-label">
            <span>01</span> Category
          </div>

          <div className="ed-tabs" role="group" aria-label="Defect category">
            {categories.map((c) => (
              <button
                key={c.key}
                type="button"
                className={`ed-tab${cat.key === c.key ? " on" : ""}`}
                aria-pressed={cat.key === c.key}
                onClick={() => pickCat(c.key)}
              >
                {c.label}
                {catTotal(c) > 0 && <i>{catTotal(c)}</i>}
              </button>
            ))}
          </div>

          {isAreaType && (
            <>
              <div className="ed-step-label">
                <span>02</span> Defect area
              </div>

              {area ? (
                <div className="ed-area-selected">
                  <div>
                    <small>Selected area</small>
                    <strong>{area}</strong>
                  </div>

                  <button
                    type="button"
                    onClick={() => setArea(null)}
                  >
                    Change
                  </button>
                </div>
              ) : (
                <>
                  {searchBox(
                    areaQ,
                    setAreaQ,
                    "Search defect area...",
                  )}

                  <div className="ed-area-list">
                    {areas.map((a) => (
                      <button
                        type="button"
                        key={a}
                        className="ed-area-option"
                        onClick={() => {
                          setArea(a);
                          setAreaQ("");
                        }}
                      >
                        <span>{a}</span>
                        <span>›</span>
                      </button>
                    ))}

                    {areas.length === 0 && (
                      <p className="ed-empty">No defect area found.</p>
                    )}
                  </div>
                </>
              )}
            </>
          )}

          <div className="ed-step-label">
            <span>{isAreaType ? "03" : "02"}</span> Defect type
          </div>

          {isAreaType && !area ? (
            <p className="ed-empty">
              Select a defect area first.
            </p>
          ) : (
            <>
              {cat.types.length > 6 &&
                searchBox(
                  typeQ,
                  setTypeQ,
                  "Search defect type...",
                )}

              {renderTypes(isAreaType ? area : null)}
            </>
          )}
        </div>
      )}
    </div>
  );
}

async function toBody(section, row, v, lineId, defects) {
  const body = {
    buyerId: row.raw.buyerId || (await buyerIdOf(v.buyer)),
    styleCode: v.style,
    colorName: v.color,
    lineId,
    inspectedQuantity: Number(v.qty),
    transferQuantity:
      section === "sewing" || section === "finishing"
        ? Number(v.transfer)
        : row.transfer,
    comment: v.comment || null,
    defects: (defects ?? row.raw.defects ?? []).map((d) => ({
      defectTypeId: d.defectTypeId,
      quantity: Number(d.quantity),
    })),
  };

  if (row.slot) body.inspectionTimeSlot = row.slot;

  if (section === "washing") {
    body.washingType = v.washingType;
    body.handfeel = v.handfeel;
    body.grade = v.grade;
  }

  if (section === "finishing") body.process = v.process || undefined;
  if (section === "packing") {
    body.qtyCheckCartonToday = Number(v.cartons);
  }

  return body;
}

function EditSheet({
  section,
  item,
  lineIds,
  lineIdOf,
  defectNames,
  defectTypes,
  onClose: closeNow,
  onSave,
}) {
  const g = useGenie(closeNow);
  const { buyers } = useBuyers();
  const onClose = () => g.close();

  const fields = useMemo(() => fieldsFor(section), [section]);

  const [v, setV] = useState(() =>
    Object.fromEntries(fields.map((f) => [f.k, String(item[f.k] ?? "")])),
  );

  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !busy && onClose();

    document.addEventListener("keydown", onKey);

    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [busy, onClose]);

  const [defs, setDefs] = useState(() =>
    (item.raw.defects ?? []).map((d) => ({
      defectTypeId: d.defectTypeId,
      quantity: String(d.quantity),
    })),
  );

  const setQty = (id, val) =>
    setDefs((l) =>
      l.map((d) =>
        d.defectTypeId === id
          ? { ...d, quantity: val.replace(/\D/g, "") }
          : d,
      ),
    );

  const removeDef = (id) => {
    setDefs((l) => l.filter((d) => d.defectTypeId !== id));
    setErr("");
  };

  const bump = (id, delta) =>
    setDefs((l) =>
      l.map((d) =>
        d.defectTypeId === id
          ? {
            ...d,
            quantity: String(
              Math.max(1, (Number(d.quantity) || 0) + delta),
            ),
          }
          : d,
      ),
    );

  const setDefCount = (id, qty) => {
    setDefs((l) => {
      const has = l.some((d) => d.defectTypeId === id);

      if (qty <= 0) return l.filter((d) => d.defectTypeId !== id);

      if (has) {
        return l.map((d) =>
          d.defectTypeId === id ? { ...d, quantity: String(qty) } : d,
        );
      }

      return [...l, { defectTypeId: id, quantity: String(qty) }];
    });

    setErr("");
  };

  const set = (k, val) => {
    setV((o) => ({ ...o, [k]: val }));
    setErr("");
  };

  const save = async () => {
    for (const f of fields) {
      const val = String(v[f.k] ?? "").trim();

      if (f.required && !val) {
        return setErr(`${f.label} is required.`);
      }

      if (f.type === "number" && val !== "") {
        const n = Number(val);

        if (!Number.isInteger(n) || n < (f.min ?? 0)) {
          return setErr(
            `${f.label} must be a whole number, minimum ${f.min ?? 0}.`,
          );
        }
      }
    }

    const qty = Number(v.qty);

    for (const d of defs) {
      if (!(Number(d.quantity) >= 1)) {
        return setErr(
          `${defectLabel(defectTypes?.[d.defectTypeId])}: quantity must be at least 1.`,
        );
      }
    }

    const totalDefect = defs.reduce((s, d) => s + Number(d.quantity), 0);

    if (totalDefect > qty) {
      return setErr(
        `Total defects (${totalDefect}) cannot be greater than inspected qty (${qty}).`,
      );
    }

    if (
      (section === "sewing" || section === "finishing") &&
      Number(v.transfer) > qty
    ) {
      return setErr(
        "Transfer quantity cannot be greater than inspected quantity.",
      );
    }

    const lineId = lineIdOf ? lineIdOf(item) : lineIds[0];

    if (!lineId) {
      return setErr(
        "This record cannot be edited here because its line is unknown. Please contact your admin.",
      );
    }

    const clean = Object.fromEntries(
      Object.entries(v).map(([k, val]) => [k, String(val).trim()]),
    );

    setBusy(true);

    try {
      const body = await toBody(section, item, clean, lineId, defs);
      await onSave(body);
    } catch (e) {
      setErr(e?.message || "Failed to save. Please try again.");
      setBusy(false);
    }
  };

  return (
    <div className={`hs-overlay inspection-edit-overlay${g.overlayCls}`} onClick={onClose}>
      <div
        className={`hs-sheet cols inspection-edit-sheet${g.sheetCls}`}
        style={g.style}
        role="dialog"
        aria-modal="true"
        aria-label="Edit check"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hs-sheet-head">
          <div>
            <h2 className="hs-sheet-title">Edit {item.id}</h2>
            <p className="hs-sheet-sub">
              {section.toUpperCase()} - {item.label} - {item.time}
            </p>
          </div>

          <button
            type="button"
            className="hs-x"
            aria-label="Close"
            onClick={onClose}
            disabled={busy}
          >
            ×
          </button>
        </div>

        {fields.map((f) => (
          <label
            key={f.k}
            data-f={f.k}
            className={`hs-field ${f.type === "textarea" ? "wide" : ""}`}
          >
            <span>
              {f.label}
              {f.required && <span className="required-star"> *</span>}
            </span>
            {f.type === "select" ? (
              <select
                value={v[f.k]}
                onChange={(e) => set(f.k, e.target.value)}
              >
                <option value="">- select -</option>

                {(f.k === "buyer"
                  ? [
                    ...new Set(
                      [v.buyer, ...buyers.map((b) => b.name)].filter(Boolean),
                    ),
                  ]
                  : f.options
                ).map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            ) : f.type === "textarea" ? (
              <textarea
                rows={3}
                value={v[f.k]}
                onChange={(e) => set(f.k, e.target.value)}
              />
            ) : (
              <input
                type={f.type === "number" ? "text" : f.type}
                inputMode={f.type === "number" ? "numeric" : undefined}
                value={v[f.k]}
                onChange={(e) =>
                  set(
                    f.k,
                    f.type === "number"
                      ? e.target.value.replace(/\D/g, "")
                      : [
                        "buyer",
                        "style",
                        "color",
                        "handfeel",
                        "grade",
                      ].includes(f.k)
                        ? e.target.value.toUpperCase()
                        : e.target.value,
                  )
                }
              />
            )}
          </label>
        ))}

        <div className="hs-field wide hs-defect-panel">
          <div className="hs-defect-panel-head">
            <div>
              <span>Selected Defects</span>
              <small>Review and adjust inspection defects.</small>
            </div>

            <strong>
              {defs.reduce((s, d) => s + Number(d.quantity || 0), 0)}
            </strong>
          </div>

          {defs.length === 0 && (
            <p className="hs-meta">No defects. Add one below if needed.</p>
          )}

          <ul className="hs-defs">
            {defs.map((d) => (
              <li
                key={d.defectTypeId}
                data-d={d.defectTypeId}
                className="hs-def"
              >
                <span className="hs-def-name">
                  {!defectTypes?.[d.defectTypeId] &&
                    defectNames[d.defectTypeId]
                    ? defectNames[d.defectTypeId]
                    : defectLabel(defectTypes?.[d.defectTypeId])}
                </span>

                <button
                  type="button"
                  className="ed-step"
                  aria-label="Decrease quantity"
                  onClick={() => bump(d.defectTypeId, -1)}
                >
                  −
                </button>

                <input
                  className="hs-def-qty"
                  inputMode="numeric"
                  aria-label="Defect quantity"
                  value={d.quantity}
                  onChange={(e) => setQty(d.defectTypeId, e.target.value)}
                />

                <button
                  type="button"
                  className="ed-step"
                  aria-label="Increase quantity"
                  onClick={() => bump(d.defectTypeId, 1)}
                >
                  +
                </button>

                <button
                  type="button"
                  className="hs-def-del"
                  aria-label="Remove defect"
                  onClick={() => removeDef(d.defectTypeId)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>

          <DefectStepper
            section={section}
            defs={defs}
            defectTypes={defectTypes}
            onCount={setDefCount}
          />
        </div>

        {err && (
          <p className="hs-err" role="alert">
            {err}
          </p>
        )}

        <div className="hs-actions">
          <button
            type="button"
            className="hs-btn"
            onClick={save}
            disabled={busy}
          >
            {busy ? "Saving…" : "Save"}
          </button>

          <button
            type="button"
            className="hs-btn ghost"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export default function InspectionHistory({
  user,
  section = "washing",
  lineIds = [],
  isAdmin = false,
  onNavigate,
  onLogout,
  focus,
  sectionTabs,
  openId,
  onExit,
}) {
  const [defectTypes, setDefectTypes] = useState({});
  const [adminLines, setAdminLines] = useState([]);
  const [detailKey, setDetailKey] = useState(openId ?? null);
  const [sort, setSort] = useState("recent");
  const [query, setQuery] = useState(focus?.kind === "style" ? focus.name : "");
  const [buyer, setBuyer] = useState(focus?.buyer ?? "all");
  const [by, setBy] = useState("all"); // filter nama pengirim
  const [from, setFrom] = useState(focus?.date ?? "");
  const [to, setTo] = useState(focus?.date ?? "");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [editing, setEditing] = useState(null);
  const [toast, setToast] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeMenu, setActiveMenu] = useState("history");

  const data = usePagedList({
    resetKey: section,
    page,
    size,
    fetchPage: (p, s, signal) => fetchInspectionsPage(section, p, s, signal),
    fetchAll: () => fetchMyInspections(section),
  }); useEffect(() => {
    if (focus || openId) data.loadFull();
  }, []);

  const filtering =
    query.trim() !== "" ||
    buyer !== "all" ||
    by !== "all" ||
    from !== "" ||
    to !== "" ||
    sort === "oldest";

  const waitingAll = filtering && !data.isFull;

  // Ambil data line khusus ADMIN.
  // Tidak mengambil daftar defect saat menu History dibuka.
  useEffect(() => {
    if (!isAdmin) return;

    const ctrl = new AbortController();

    fetchLines(ctrl.signal)
      .then(setAdminLines)
      .catch(() => { });

    return () => ctrl.abort();
  }, [isAdmin, section]);

  const all = useMemo(
    () =>
      (data.items ?? [])
        .map((x) => toRow(section, x))
        .sort((a, b) => b.inspectionTs - a.inspectionTs),
    [data.items, section],
  );

  const buyers = useMemo(
    () => [...new Set(all.map((c) => c.buyer))].sort(),
    [all],
  );

  // nama pengirim yang ada di data; huruf besar/kecil yang berbeda digabung
  const names = useMemo(() => {
    const map = new Map();
    for (const n of [...all.map((r) => r.by), by === "all" ? "" : by]) {
      const t = String(n ?? "").trim();
      if (t && !map.has(t.toLowerCase())) map.set(t.toLowerCase(), t);
    }
    return [...map.values()].sort((a, b) => a.localeCompare(b));
  }, [all, by]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();

    let list = all.filter((c) => {
      const day = c.inspectionDate;

      return (
        (buyer === "all" || c.buyer === buyer) &&
        (by === "all" || String(c.by ?? "").trim().toLowerCase() === by.toLowerCase()) &&
        (!from || day >= from) &&
        (!to || day <= to) &&
        (!q ||
          `${c.id} ${c.buyer} ${c.style} ${c.color} ${c.label} ${c.time} ${c.by} ${c.lineName}`
            .toLowerCase()
            .includes(q))
      );
    });

    if (sort === "oldest") list = [...list].reverse();

    return list;
  }, [all, query, buyer, by, sort, from, to]);

  const detail = detailKey ? all.find((c) => c.key === detailKey) : null;

  // Ambil daftar defect hanya ketika pengguna membuka detail inspeksi.
  useEffect(() => {
    if (!detail) return;

    let active = true;

    loadDefectTypes()
      .then((all) => {
        if (active) {
          setDefectTypes(
            Object.fromEntries(all.map((t) => [t.id, t])),
          );
        }
      })
      .catch(() => { });

    return () => {
      active = false;
    };
  }, [detail?.key, section]);

  // Daftar halaman (/paginated) tidak membawa defect.
  // Ambil data lengkapnya satu kali saat sebuah data dibuka.
  const hasDefects = (row) => Array.isArray(row?.raw?.defects);
  const askedFull = useRef(new Set());

  // Bantu cek data: ID jenis defect yang tidak ada di daftar defect aktif section ini.
  useEffect(() => {
    if (!detail || !Object.keys(defectTypes).length) return;

    const miss = (detail.raw?.defects ?? [])
      .map((d) => d.defectTypeId)
      .filter((id) => !defectTypes[id]);

    if (miss.length) {
      console.warn(
        "[defect] type id not in active list of this section:",
        miss,
      );
    }
  }, [detail, defectTypes]);

  useEffect(() => {
    if (!detail || hasDefects(detail) || askedFull.current.has(detail.key)) {
      return;
    }

    askedFull.current.add(detail.key);

    fetchInspectionById(detail.key)
      .then((saved) => data.replace(saved))
      .catch(() => askedFull.current.delete(detail.key));
  }, [detail]); // eslint-disable-line react-hooks/exhaustive-deps
  // data lengkap untuk satu baris (dipakai sebelum edit atau simpan catatan)
  const fullRow = async (row) => {
    if (hasDefects(row)) return row;

    const saved = await fetchInspectionById(row.key);
    data.replace(saved);
    return toRow(section, saved);
  };

  const openEdit = async (row) => {
    try {
      setEditing(await fullRow(row));
    } catch (e) {
      flash(e?.message || "Could not load the defects of this check. Please try again.");
    }
  };

  const defectNames = useMemo(
    () =>
      Object.fromEntries(
        Object.values(defectTypes).map((t) => [t.id, t.name]),
      ),
    [defectTypes],
  );

  const canEdit = isAdmin;

  const norm = (s) =>
    String(s ?? "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");

  const lineIdOf = (item) => {
    if (isAdmin) {
      const n = norm(item.lineName);
      // cocokkan nama line DAN section, karena nama line sama bisa ada di section lain
      return adminLines.find(
        (l) => norm(l.name) === n && norm(l.section) === norm(section),
      )?.id;
    }

    return lineIds.length === 1 ? lineIds[0] : undefined;
  };

  const flash = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2200);
  };

  const replaceItem = (saved) => data.replace(saved);

  const saveNotes = async (rawRow, note) => {
    const row = await fullRow(rawRow);
    const lineId = lineIdOf(row);

    if (!lineId) {
      throw new Error(
        "Line is unknown, so notes cannot be saved. Please contact your admin.",
      );
    }

    const v = Object.fromEntries(
      fieldsFor(section).map((f) => [f.k, String(row[f.k] ?? "")]),
    );

    v.comment = note.trim();

    const body = await toBody(section, row, v, lineId);
    replaceItem(await updateInspection(row.key, body));

    flash("Notes saved.");
  };

  const leaveDetail = () => (onExit ? onExit() : setDetailKey(null));

  const doDelete = async (row) => {
    await deleteInspection(row.key);
    data.remove(row.key);
    leaveDetail();
    flash("Check deleted.");
  };

  const saveEdit = async (body) => {
    const saved = await updateInspection(editing.key, body);
    replaceItem(saved);
    setEditing(null);
    flash("Changes saved.");
  };

  if (openId && detailKey === openId && !detail) {
    return (
      <main className="dash">
        <div className="dash-inner">
          <p className="hs-empty" role="status">
            {data.fullError ||
              data.error ||
              (data.isFull ? "This record was not found." : "Loading...")}
          </p>

          {(data.isFull || data.fullError || data.error) && (
            <button
              type="button"
              className="burger"
              style={{ width: "auto", padding: "0 18px" }}
              onClick={leaveDetail}
            >
              Back to All Data
            </button>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="dash">
      <StatusBar />

      <div className="dash-inner">
        <header className="dash-head">
          <div>
            <h1 className="dash-greeting">History</h1>
            <p className="dash-area">
              {user?.area ?? section.toUpperCase()}
            </p>
          </div>

          {isAdmin ? (
            <PageMenu active="history" />
          ) : (
            <button
              type="button"
              className="burger"
              aria-label="Open menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <span />
              <span />
              <span />
            </button>
          )}
        </header>

        {sectionTabs}

        <div className="hs-tools">
          <label className="hs-search">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>

            <input
              type="search"
              value={query}
              placeholder="Search by buyer, style, or color..."
              aria-label="Search history"
              onFocus={data.loadFull}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </label>

          <div className="hs-filters">
            <select
              className="hs-select"
              value={sort}
              aria-label="sort"
              onFocus={data.loadFull}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="recent">Recent</option>
              <option value="oldest">Oldest</option>
            </select>

            <select
              className="hs-select"
              value={buyer}
              aria-label="Filter buyer"
              onFocus={data.loadFull}
              onChange={(e) => {
                setBuyer(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Buyers</option>

              {buyers.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            <select
              className="hs-select"
              value={by}
              aria-label="Filter by name"
              onFocus={data.loadFull}
              onChange={(e) => {
                setBy(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Names</option>

              {names.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          <div className="hs-dates">
            <label className="hs-date">
              <span>Date</span>
              <input
                type="date"
                value={from}
                onFocus={data.loadFull}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setTo(e.target.value);
                  setPage(1);
                }}
              />
            </label>

            {(from || to) && (
              <button
                type="button"
                className="hs-date-clear"
                onClick={() => {
                  setFrom("");
                  setTo("");
                  setPage(1);
                }}
              >
                All dates
              </button>
            )}
          </div>
        </div>

        {by !== "all" && (
          <p className="hs-note" role="status" style={{ margin: "0 0 12px", fontSize: 15, fontWeight: 600 }}>
            Showing entries by {by} ·{" "}
            <button
              type="button"
              onClick={() => {
                setBy("all");
                setPage(1);
              }}
              style={{ minHeight: 44, padding: "0 6px", font: "inherit", fontWeight: 700, color: "var(--indigo)", background: "none", border: 0, textDecoration: "underline", cursor: "pointer" }}
            >
              Show all names
            </button>
          </p>
        )}

        {data.error || data.fullError ? (
          <p className="hs-empty" role="alert">
            {data.error || data.fullError}
          </p>
        ) : (data.loading && all.length === 0) || waitingAll ? (
          <p className="hs-empty" role="status">
            Loading…
          </p>
        ) : rows.length === 0 ? (
          <p className="hs-empty">No matching history found.</p>
        ) : (
          <>
            <ul className="hs-list">
              {(data.isFull
                ? rows.slice((page - 1) * size, page * size)
                : rows
              ).map((c) => (
                <li
                  key={c.key}
                  className="hs-card click"
                  role="button"
                  tabIndex={0}
                  aria-label={`Open detail ${c.id}`}
                  onClick={() => setDetailKey(c.key)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setDetailKey(c.key);
                    }
                  }}
                >
                  <span className="hs-id">{c.id}</span>

                  <span className="hs-badges">
                    <span className="hs-badge buyer">{c.buyer}</span>
                  </span>

                  <span className="hs-meta">
                    {c.label} - {c.time}
                  </span>

                  <span className="hs-meta r">
                    {c.style} - {c.qty} pcs
                  </span>

                  <span className="hs-by" aria-label="Submitted by" title={c.by}>
                    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="8" r="4" />
                      <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
                    </svg>
                    <b>{c.by || "-"}</b>
                  </span>
                </li>
              ))}
            </ul>

            <Pager
              total={data.isFull ? rows.length : data.total}
              page={page}
              size={size}
              onPage={setPage}
              onSize={(n) => {
                setSize(n);
                setPage(1);
              }}
            />
          </>
        )}

        {toast && (
          <div className="hs-toast" role="status">
            {toast}
          </div>
        )}
      </div>
      {!isAdmin && (
        <MenuDrawer
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          user={user}
          items={MENU}
          active={activeMenu}
          onSelect={(key) => {
            setActiveMenu(key);
            setMenuOpen(false);
            onNavigate?.(key);
          }}
          onLogout={() => {
            setMenuOpen(false);
            onLogout?.();
          }}
        />
      )}

      {detail && !editing && (
        <InspectionDetail
          section={section}
          item={detail}
          typesById={defectTypes}
          canDelete={isAdmin}
          onBack={leaveDetail}
          onEdit={openEdit}
          onDelete={doDelete}
          onSaveNotes={saveNotes}
          canEdit={canEdit}
        />
      )}

      {detail && editing && (
        <EditSheet
          section={section}
          item={editing}
          lineIdOf={lineIdOf}
          defectNames={defectNames}
          onClose={() => setEditing(null)}
          onSave={saveEdit}
          defectTypes={defectTypes}
        />
      )}
    </main>
  );
}