import { createPortal } from "react-dom";
import { useContext, useEffect, useMemo, useState } from "react";
import {
  PROCESS_ENUM,
  deleteCuttingInspection,
  fetchDefectTypes,
  patchCuttingComment,
  updateCuttingInspection,
  fetchCuttingPage,
} from "../api/cutting.js";

import StatusBar from "./StatusBar.jsx";
import "./DashboardUser.css";
import "./AdminDashboard.css";
import "./History.css";
import PageMenu, { NavContext } from "./PageMenu.jsx";
import "./CuttingHistory.css";
import CuttingDetail from "./CuttingDetail.jsx";
import PanelFields from "./PanelFields.jsx";
import DefectQty, { DefectChips } from "./DefectQty.jsx";
import {
  PANEL_PROCESSES,
  SEND_PANEL_DEFECTS,
  panelsFromItem,
  panelDefectsFromItem,
  panelTypesFromItem,
  aggregatePanelTypes,
  panelsToBody,
  sumPanels,
  panelError,
  defectRows,
  defectError,
} from "../config/cuttingProcesses.js";
import Pager from "./Pager.jsx";
import { useGenie } from "./useGenie.js";
import { usePagedList } from "../api/paged.js";
import { useBuyers } from "../api/buyers.js";

const SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sept", "Oct", "Nov", "Dec",
];

const pad = (n) => String(n).padStart(2, "0");

const LABEL = {
  MARKER: "Marker",
  FABRIC: "Fabric",
  SPREADING: "Spreading",
  CUTTING: "Cutting",
  FUSE: "Fuse",
  BUNDLE_AND_NUMBERING: "Bundle & Numbering",
};

const KEY_OF = Object.fromEntries(
  Object.entries(PROCESS_ENUM).map(([k, v]) => [v, k]),
);

// Satu laporan backend menjadi satu baris di daftar
function toRow(x) {
  const items = x.items ?? [];
  const t = new Date(x.createdAt);

  const qty = items.reduce(
    (s, i) => s + (i.quantityInspect || 0),
    0,
  );

  const defect = items.reduce(
    (s, i) => s + (i.quantityDefect || 0),
    0,
  );

  const first = items[0];
  const process = LABEL[x.processCheck] ?? x.processCheck;
  const id = `CUT-${String(x.id).slice(0, 4).toUpperCase()}`;

  return {
    key: x.id,
    raw: x,
    id,
    by: x.submittedByName ?? "",
    ts: t.getTime(),
    label: `${t.getDate()} ${SHORT[t.getMonth()]}`,
    time: `${pad(t.getHours())}.${pad(t.getMinutes())}`,
    process,
    status: defect > 0 ? "Defect" : "Pass",
    edited:
      Boolean(x.updatedAt) &&
      new Date(x.updatedAt) - t > 1000,

    buyers: [...new Set(items.map((i) => i.buyerName))],

    buyer: first
      ? `${first.buyerName}${items.length > 1 ? ` +${items.length - 1}` : ""}`
      : "-",

    summary: first
      ? `${first.styleCode}${items.length > 1 ? ` +${items.length - 1}` : ""}`
      : "-",

    qty,

    search: [
      id,
      process,
      ...items.flatMap((i) => [
        i.buyerName,
        i.styleCode,
        i.lot,
      ]),
    ]
      .join(" ")
      .toLowerCase(),
  };
}

/* ---------- LEMBAR EDIT ---------- */

// daftar defect satu style -> { typeIds, typeQty, typeNames }
function defectState(i) {
  const list =
    Array.isArray(i.defects) && i.defects.length
      ? i.defects
      : i.defectTypeId
        ? [
          {
            defectTypeId: i.defectTypeId,
            defectTypeName: i.defectTypeName,
            quantity: i.quantityDefect,
          },
        ]
        : [];

  return {
    typeIds: list.map((d) => d.defectTypeId),
    typeQty: Object.fromEntries(
      list.map((d) => [d.defectTypeId, String(d.quantity ?? "")]),
    ),
    typeNames: Object.fromEntries(
      list.map((d) => [d.defectTypeId, d.defectTypeName || "Current type"]),
    ),
  };
}

export function EditSheet({ row, onClose: closeNow, onSave }) {
  const onClose = closeNow;
  const raw = row.raw;

  const [comment, setComment] = useState(raw.comment ?? "");

  const [items, setItems] = useState(() =>
    (raw.items ?? []).map((i) => ({
      buyerId: i.buyerId ?? "",
      buyer: i.buyerName ?? "",
      style: i.styleCode ?? "",
      lot: i.lot ?? "",
      operator: i.operatorName ?? "",
      inspect: String(i.quantityInspect ?? ""),
      defect: String(i.quantityDefect ?? 0),
      // backend baru: daftar defect per style (lama: satu defectTypeId)
      ...defectState(i),
      panels: panelsFromItem(i.panels),
      panelDef: panelDefectsFromItem(i.panels),
      panelTypes: panelTypesFromItem(i.panels),
    })),
  );

  const { buyers } = useBuyers();

  // input panel hanya untuk proses Cutting dan Fuse
  const hasPanels = PANEL_PROCESSES.includes(
    String(raw.processCheck ?? "").toLowerCase(),
  );

  const buyerNames = (cur) =>
    [...new Set([cur, ...buyers.map((b) => b.name)].filter(Boolean))];

  const [types, setTypes] = useState([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  // Ambil defect types untuk proses yang sedang diedit
  useEffect(() => {
    const ctrl = new AbortController();

    fetchDefectTypes(KEY_OF[raw.processCheck], ctrl.signal)
      .then(setTypes)
      .catch((e) => {
        if (e?.name !== "AbortError") {
          setErr(e.message || "Failed to load defect types.");
        }
      });

    return () => ctrl.abort();
  }, [raw.processCheck]);

  const upd = (n, change) => {
    setItems((list) =>
      list.map((it, idx) =>
        idx === n ? { ...it, ...change } : it,
      ),
    );
  };

  const save = async () => {
    setErr("");

    if (items.length === 0) {
      return setErr("At least one style is required.");
    }

    for (let n = 0; n < items.length; n++) {
      const it = items[n];
      const tag = `Style ${n + 1}`;

      for (const [k, label] of [
        ["buyer", "Buyer"],
        ["style", "Style"],
        ["lot", "Lot"],
        ["operator", "Operator name"],
      ]) {
        if (!it[k].trim()) {
          return setErr(`${tag}: ${label} is required.`);
        }
      }

      if (hasPanels && SEND_PANEL_DEFECTS && sumPanels(it.panels) > 0) {
        const pErr = panelError(it.panels, it.panelDef, it.panelTypes);
        if (pErr) return setErr(`${tag}: ${pErr}`);
      }

      const insp = Number(it.inspect);

      if (!Number.isInteger(insp) || insp < 1) {
        return setErr(
          `${tag}: QTY INSP must be a whole number, minimum 1.`,
        );
      }

      if (it.defect === "") {
        return setErr(
          `${tag}: QTY DEFF is required (enter 0 if there is none).`,
        );
      }

      if (Number(it.defect) > insp) {
        return setErr(
          `${tag}: QTY DEFF is greater than QTY INSP.`,
        );
      }

      const dErr = defectError(
        it.typeIds,
        it.typeQty,
        Number(it.defect) || 0,
      );

      if (dErr) {
        return setErr(`${tag}: ${dErr}`);
      }
    }

    setBusy(true);

    try {
      await onSave({
        processCheck: raw.processCheck,
        lineId: raw.lineId,
        comment: comment.trim() || null,

        items: items.map((it) => ({
          buyerName: it.buyer.trim(),
          styleCode: it.style.trim(),
          lot: it.lot.trim(),
          operatorName: it.operator.trim(),
          quantityInspect: Number(it.inspect),
          // backend memakai daftar defects; jumlah defect dihitung dari sana
          defects:
            Number(it.defect) > 0
              ? defectRows(it.typeIds, it.typeQty, Number(it.defect))
              : [],
          panels: hasPanels ? panelsToBody(it.panels, it.panelDef, it.panelTypes) : [],
        })),
      });
    } catch (e) {
      setErr(e?.message || "Failed to save. Please try again.");
      setBusy(false);
    }
  };

  return createPortal(
    <div className="hs-overlay edit-overlay">
      <div
        className="hs-sheet edit-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Edit check"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hs-sheet-head">
          <div>
            <h2 className="hs-sheet-title">
              Edit {row.id}
            </h2>

            <p className="hs-sheet-sub">
              CUTTING - {row.label} - {row.time}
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

        <div className="hs-proc edit-process">
          <span>PROCESS</span>
          <b>{row.process}</b>
        </div>

        {items.map((it, n) => {
          // jenis yang sudah tersimpan tapi tidak ada di daftar aktif tetap tampil
          const options = [
            ...it.typeIds
              .filter((id) => !types.some((t) => String(t.id) === String(id)))
              .map((id) => ({ id, name: it.typeNames[id] ?? "Current type" })),
            ...types,
          ];

          // proses panel: ada data panel -> total otomatis; tanpa panel -> data lama (manual)
          const panelMode = hasPanels && sumPanels(it.panels) > 0;
          const checkedOnly = !SEND_PANEL_DEFECTS; // defect per panel belum disimpan backend
          const pctText = Number(it.inspect) > 0
            ? `${Math.round((Number(it.defect) / Number(it.inspect)) * 1000) / 10}%`
            : "0%";

          const toggleType = (id) =>
            upd(n, (() => {
              const on = it.typeIds.includes(id);
              const { [id]: _drop, ...rest } = it.typeQty;

              return {
                typeIds: on
                  ? it.typeIds.filter((x) => x !== id)
                  : [...it.typeIds, id],
                typeQty: on ? rest : it.typeQty,
              };
            })());

          return (
            <section key={n} className="hs-item">
              <div className="hs-item-head">
                <span>Style {n + 1}</span>

                {items.length > 1 && (
                  <button
                    type="button"
                    className="hs-item-remove"
                    onClick={() =>
                      setItems((list) =>
                        list.filter((_, i) => i !== n),
                      )
                    }
                    disabled={busy}
                  >
                    Remove
                  </button>
                )}
              </div>

              <div className="hs-grid">
                <label className="hs-field full">
                  <span>Buyer *</span>

                  <select
                    value={it.buyer}
                    onChange={(e) =>
                      upd(n, { buyer: e.target.value })
                    }
                    disabled={busy}
                  >
                    <option value="">Select buyer</option>

                    {buyerNames(it.buyer).map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>

                {[
                  ["style", "Style"],
                  ["lot", "LOT"],
                  ["operator", "Operator name"],
                ].map(([k, label]) => (
                  <label
                    key={k}
                    className={`hs-field${k === "operator" ? " full" : ""}`}
                  >
                    <span>{label} *</span>

                    <input
                      value={it[k]}
                      disabled={busy}
                      onChange={(e) =>
                        upd(n, {
                          [k]: e.target.value.toUpperCase(),
                        })
                      }
                    />
                  </label>
                ))}

                {hasPanels && (
                  <div className="hs-panel-wrap">
                    {!panelMode && (
                      <p className="hs-legacy">
                        This entry has no panel data, so the totals are manual.
                        Add panels to switch to automatic totals (QTY INSP will
                        be replaced by the panel total).
                      </p>
                    )}

                    <PanelFields
                      value={it.panels}
                      defects={it.panelDef}
                      ptypes={it.panelTypes}
                      types={options}
                      disabled={busy}
                      checkedOnly={checkedOnly}
                      onChange={(panels, panelDef, panelTypes) => {
                        const c = sumPanels(panels);
                        if (checkedOnly) {
                          upd(
                            n,
                            c > 0
                              ? { panels, inspect: String(c) }
                              : { panels },
                          );
                          return;
                        }
                        const agg = aggregatePanelTypes(panelDef, panelTypes);
                        upd(
                          n,
                          c > 0
                            ? {
                              panels,
                              panelDef,
                              panelTypes,
                              inspect: String(c),
                              defect: String(sumPanels(panelDef)),
                              typeIds: agg.typeIds,
                              typeQty: agg.typeQty,
                            }
                            : { panels, panelDef, panelTypes },
                        );
                      }}
                    />
                  </div>
                )}

                {panelMode ? (
                  <div className="hs-tiles">
                    <div className="hs-tile">
                      <span>Checked</span>
                      <b>{it.inspect}</b>
                    </div>

                    <label className="hs-tile">
                      <span>QTY DEFF *</span>
                      {checkedOnly ? (
                        <input
                          inputMode="numeric"
                          value={it.defect}
                          disabled={busy}
                          onChange={(e) =>
                            upd(n, { defect: e.target.value.replace(/\D/g, "") })
                          }
                        />
                      ) : (
                        <b>{it.defect}</b>
                      )}
                    </label>

                    <div className="hs-tile">
                      <span>% DEFF</span>
                      <b>{pctText}</b>
                    </div>
                  </div>
                ) : (
                  <>
                    <label className="hs-field">
                      <span>QTY INSP (pcs) *</span>

                      <input
                        inputMode="numeric"
                        value={it.inspect}
                        disabled={busy}
                        onChange={(e) =>
                          upd(n, {
                            inspect: e.target.value.replace(/\D/g, ""),
                          })
                        }
                      />
                    </label>

                    <label className="hs-field">
                      <span>QTY DEFF (pcs) *</span>

                      <input
                        inputMode="numeric"
                        value={it.defect}
                        disabled={busy}
                        onChange={(e) =>
                          upd(n, {
                            defect: e.target.value.replace(/\D/g, ""),
                          })
                        }
                      />
                    </label>
                  </>
                )}

                {!(panelMode && !checkedOnly && sumPanels(it.panelDef) > 0) && (
                  <div className="hs-defect-wrap">
                    <p className="dq-cap">
                      Defect type{Number(it.defect) > 0 ? " *" : ""}
                      <small className="ok">
                        {it.typeIds.length > 0
                          ? `${it.typeIds.length} selected`
                          : "select one or more"}
                      </small>
                    </p>

                    <DefectChips
                      options={options}
                      selected={it.typeIds}
                      disabled={busy}
                      onToggle={toggleType}
                    />

                    <DefectQty
                      items={it.typeIds.map((id) => ({
                        id,
                        name:
                          options.find((t) => String(t.id) === String(id))?.name ??
                          "Defect",
                      }))}
                      qty={it.typeQty}
                      total={Number(it.defect) || 0}
                      disabled={busy}
                      onChange={(typeQty) => upd(n, { typeQty })}
                    />
                  </div>
                )}
              </div>
            </section>
          );
        })}

        <label className="hs-field hs-comment">
          <span>Comment</span>

          <textarea
            rows={3}
            value={comment}
            disabled={busy}
            onChange={(e) => setComment(e.target.value)}
          />
        </label>

        {err && (
          <p className="hs-err" role="alert">
            {err}
          </p>
        )}

        <div className="hs-actions edit-actions">
          <button
            type="button"
            className="hs-btn save"
            onClick={save}
            disabled={busy}
          >
            {busy ? "Saving…" : "Save Changes"}
          </button>

          <button
            type="button"
            className="hs-btn ghost cancel"
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}


/* ---------- CUTTING HISTORY ---------- */

const dayOf = (ts) =>
  new Date(ts).toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });

export default function CuttingHistory({
  user,
  isAdmin = false,
  focus,
  sectionTabs,
  onBack,
  openId,
  onExit,
}) {
  const nav = useContext(NavContext);

  const [query, setQuery] = useState(
    focus?.kind === "style" ? focus.name : "",
  );

  const [sort, setSort] = useState("recent");
  const [buyer, setBuyer] = useState(focus?.buyer ?? "all");
  const [by, setBy] = useState("all"); // filter nama pengirim
  const [date, setDate] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [editing, setEditing] = useState(null);
  const [toast, setToast] = useState("");
  const [detailKey, setDetailKey] = useState(openId ?? null);

  const data = usePagedList({
     resetKey: "cutting",
  page,
  size,
  fetchPage: fetchCuttingPage,
  });

  useEffect(() => {
    if (focus || openId) data.loadFull();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtering =
    query.trim() !== "" ||
    buyer !== "all" ||
    by !== "all" ||
    date !== "" ||
    sort === "oldest";

  const waitingAll = filtering && !data.isFull;

  const all = useMemo(
    () => (data.items ?? []).map(toRow),
    [data.items],
  );

  const buyers = useMemo(
    () => [...new Set(all.flatMap((r) => r.buyers))].sort(),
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

    const list = all.filter(
      (r) =>
        (buyer === "all" || r.buyers.includes(buyer)) &&
        (by === "all" || String(r.by ?? "").trim().toLowerCase() === by.toLowerCase()) &&
        (!date || dayOf(r.ts) === date) &&
        (!q ||
          `${r.search} ${r.label} ${r.time} ${r.status}`
            .toLowerCase()
            .includes(q)),
    );

    return list.sort((a, b) =>
      sort === "recent" ? b.ts - a.ts : a.ts - b.ts,
    );
  }, [all, query, buyer, by, sort, date]);

  const detail = detailKey
    ? all.find((r) => r.key === detailKey)
    : null;

  const flash = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2200);
  };

  const saveEdit = async (body) => {
    await updateCuttingInspection(editing.key, body);
    setEditing(null);
    data.refresh();
    flash("Changes saved.");
  };

  const saveNotes = async (row, note) => {
    const saved = await patchCuttingComment(row.key, note || null);
    data.replace(saved);
    flash("Notes saved.");
  };

  // Kembali ke History atau ke All Data sesuai asal halaman
  const leaveDetail = () => {
    if (onExit) {
      onExit();
    } else {
      setDetailKey(null);
    }
  };

  const doDelete = async (row) => {
    await deleteCuttingInspection(row.key);
    data.remove(row.key);
    leaveDetail();
    flash("Check deleted.");
  };

  // Jika dibuka dari All Data, tunggu data selesai dimuat
  if (openId && detailKey === openId && !detail) {
    return (
      <main className="dash">
        <div className="dash-inner">
          <p className="hs-empty" role="status">
            {data.fullError ||
              data.error ||
              (data.isFull
                ? "This record was not found."
                : "Loading...")}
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
    <main className="dash admin-cutting cut-history">
      <StatusBar />

      <div className="dash-inner">
        <header className="dash-head">
          <div>
            <h1 className="dash-greeting">History</h1>
            <p className="dash-area">{user?.area ?? "CUTTING"}</p>
          </div>

          <span className="ch-menu">
            <PageMenu active="history" />
          </span>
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
              placeholder="Search by buyer, style, or LOT..."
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
                value={date}
                onFocus={data.loadFull}
                onChange={(e) => {
                  setDate(e.target.value);
                  setPage(1);
                }}
              />
            </label>

            {date && (
              <button
                type="button"
                className="hs-date-clear"
                onClick={() => {
                  setDate("");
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
          <p className="hs-empty">
            No matching history found.
          </p>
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
                  <span className="hs-id">
                    {c.id}
                    {c.edited && (
                      <span className="ch-edited">Edited</span>
                    )}
                  </span>

                  <span className="hs-badges">
                    <span className="hs-badge buyer">
                      {c.buyer}
                    </span>
                  </span>

                  <span className="hs-meta">
                    {c.label} - {c.time} - {c.process}
                  </span>

                  <span className="hs-meta r">
                    {c.summary} - {c.qty} pcs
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

        {/* DETAIL MODAL: History tetap berada di belakang */}
        {detail && (
          <CuttingDetail
            item={detail}
            canEdit
            canDelete
            onBack={leaveDetail}
            onEdit={setEditing}
            onDelete={doDelete}
            onSaveNotes={saveNotes}
          />
        )}

        {/* EDIT MODAL */}
        {editing && (
          <EditSheet
            row={editing}
            onClose={() => setEditing(null)}
            onSave={saveEdit}
          />
        )}

        {toast && (
          <div className="hs-toast" role="status">
            {toast}
          </div>
        )}
      </div>
    </main>
  );
}