import { useEffect, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import {
  FINAL_PURPOSES,
  AQL_LEVELS,
  DEFAULT_AQL_LEVEL,
  purposeState,
} from "../config/final.js";
import {
  fetchFinalBuyers,
  fetchFinalStyles,
  fetchFinalColors,
  fetchFinalProgress,
} from "../api/finalLookup.js";
import FinalSearchSelect from "./FinalSearchSelect.jsx";
import "./FinalInspection.css";
import FinalInline from "./FinalInline.jsx";

const TZ = "Asia/Jakarta";
const todayISO = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: TZ });

const isoDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const MAX_QTY = 999999999;

const INSPECTION_LEVELS = ["I", "II", "III"];

const digits = (s) => s.replace(/\D/g, "");
const num = (n) => Number(n).toLocaleString("en-US");

let rowSeq = 0;

const newRow = () => ({
  key: `r${++rowSeq}`,
  colorId: "",
  order: "",
  ready: "",
});

const blank = () => ({
  purpose: FINAL_PURPOSES[0].value,
  aql: DEFAULT_AQL_LEVEL,
  inspectionLevel: "II",
  po: "",
  date: todayISO(),
  delivery: "",
  buyerId: "",
  styleId: "",
  fabric: "",
  rows: [newRow()],
});

// LOOKUP FETCHERS
const buyerFetcher = (_key, signal) =>
  fetchFinalBuyers(signal);

const styleFetcher = (buyerId, signal) =>
  fetchFinalStyles(buyerId, signal);

const colorFetcher = (styleId, signal) =>
  fetchFinalColors(styleId, signal);

// REUSABLE LOOKUP HOOK
function useLookup(fetcher, key) {
  const [s, setS] = useState({
    items: [],
    loading: key !== null,
    error: "",
  });

  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (key === null) {
      setS({
        items: [],
        loading: false,
        error: "",
      });
      return undefined;
    }

    const ctrl = new AbortController();

    setS((p) => ({
      ...p,
      loading: true,
      error: "",
    }));

    const timer = setTimeout(() => {
      fetcher(key, ctrl.signal)
        .then((items) => {
          if (!ctrl.signal.aborted) {
            setS({
              items: Array.isArray(items) ? items : [],
              loading: false,
              error: "",
            });
          }
        })
        .catch((e) => {
          if (e?.name === "AbortError") return;

          if (!ctrl.signal.aborted) {
            setS({
              items: [],
              loading: false,
              error: e?.message || "Failed to load the list.",
            });
          }
        });
    }, 300);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [key, tick]);

  return {
    ...s,
    reload: () => setTick((t) => t + 1),
  };
}

// SELECT COMPONENT
function Sel({
  id,
  value,
  onChange,
  disabled,
  bad,
  pill,
  children,
}) {
  return (
    <div
      className={`fi-sel${pill ? " pill" : ""}${bad ? " bad" : ""}`}
    >
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={onChange}
        aria-invalid={bad || undefined}
      >
        {children}
      </select>
    </div>
  );
}

export default function FinalInspection({
  initial,
  initialTab = "pre",
  editing = false,
  inlineInitial,
  onBack,
  onNext,
  onInlineNext,
}) {
  const [f, setF] = useState(() => {
    const initialForm = initial ?? blank();

    return {
      ...initialForm,
      inspectionLevel:
        initialForm.inspectionLevel ?? "II",
    };
  });

  const [mode, setMode] = useState(() =>
    initialTab === "inline"
      ? "inline"
      : initial
        ? "pre"
        : null
  );

  const [tried, setTried] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(null);

  // ========================================
  // BUYER, STYLE, COLOR LOOKUP
  // ========================================

  const set = (k, v) =>
    setF((p) => ({
      ...p,
      [k]: v,
    }));

  // Load buyers
  const buyers = useLookup(
    buyerFetcher,
    "buyers"
  );

  // Load styles based on selected buyer
  const styles = useLookup(
    styleFetcher,
    f.buyerId || null
  );

  // Find database style ID from typed/selected style name
  const selectedStyle = styles.items.find(
    (s) =>
      String(s.name ?? "").trim().toUpperCase() ===
      String(f.styleId ?? "").trim().toUpperCase()
  );

  // Load colors using database style ID
  const colors = useLookup(
    colorFetcher,
    selectedStyle?.id ?? null
  );

  // ========================================
  // PO PROGRESS
  // ========================================

  useEffect(() => {
    const po = f.po.trim();

    if (po.length < 3) {
      setProgress(null);
      return undefined;
    }

    const ctrl = new AbortController();

    const t = setTimeout(() => {
      fetchFinalProgress(po, ctrl.signal)
        .then(setProgress)
        .catch((e) => {
          if (e?.name !== "AbortError") {
            setProgress(null);
          }
        });
    }, 500);

    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [f.po]);

  const purposes = FINAL_PURPOSES.map((p) => ({
    ...p,
    ...purposeState(p, progress),
  }));

  const current = purposes.find(
    (p) => p.value === f.purpose
  );

  // ========================================
  // MODE NAVIGATION
  // ========================================

  const openMode = (value) => {
    setMode(value);
    setTried(false);
    setError("");
    window.scrollTo(0, 0);
  };

  const toChooser = () => openMode(null);

  // ========================================
  // FORM HANDLERS
  // ========================================

  const clearColors = (rows) =>
    rows.map((r) => ({
      ...r,
      colorId: "",
    }));

  const setBuyer = (buyerId) =>
    setF((p) => ({
      ...p,
      buyerId,
      styleId: "",
      rows: clearColors(p.rows),
    }));

  const setStyle = (styleId) =>
    setF((p) => ({
      ...p,
      styleId,
      rows: clearColors(p.rows),
    }));

  const updRow = (key, patch) =>
    setF((p) => ({
      ...p,
      rows: p.rows.map((r) =>
        r.key === key
          ? { ...r, ...patch }
          : r
      ),
    }));

  const addRow = () =>
    setF((p) => ({
      ...p,
      rows: [...p.rows, newRow()],
    }));

  const delRow = (key) =>
    setF((p) => ({
      ...p,
      rows: p.rows.filter((r) => r.key !== key),
    }));

  // ========================================
  // TOTALS
  // ========================================

  const totalOrder = f.rows.reduce(
    (s, r) => s + Number(r.order || 0),
    0
  );

  const totalReady = f.rows.reduce(
    (s, r) => s + Number(r.ready || 0),
    0
  );

  // ========================================
  // VALIDATION
  // ========================================

  const miss = {
    po: !f.po.trim(),
    date: !f.date,
    buyer: !f.buyerId,
    style: !f.styleId.trim(),
  };

  const rowBad = (r) => ({
    color: !r.colorId.trim(),
    order: !(Number(r.order) >= 1),
  });

  const bad = (k) => tried && miss[k];

  // ========================================
  // NEXT
  // ========================================

  const next = () => {
    setTried(true);
    setError("");

    if (!editing && current?.disabled) {
      return setError(
        `${current.label} is ${current.note} for this PO. Please choose another purpose.`
      );
    }

    const rowsBad = f.rows.some((r) => {
      const b = rowBad(r);
      return b.color || b.order;
    });

    if (
      Object.values(miss).some(Boolean) ||
      rowsBad
    ) {
      return setError(
        "Please fill in all required fields marked in red."
      );
    }

    if (totalReady < 1) {
      return setError(
        "Total Qty Ready must be more than 0. The lot size and the AQL sampling are based on it."
      );
    }

    if (
      !isoDate(f.date) ||
      (f.delivery && !isoDate(f.delivery))
    ) {
      return setError(
        "Please check the dates. The year must have exactly 4 digits, for example 2026."
      );
    }

    if (
      f.rows.some(
        (r) =>
          Number(r.order) > MAX_QTY ||
          Number(r.ready) > MAX_QTY
      )
    ) {
      return setError(
        "A quantity is too large. Please check Qty order and Qty ready."
      );
    }

    if (
      !INSPECTION_LEVELS.includes(f.inspectionLevel)
    ) {
      return setError(
        "Please select a valid Inspection Level."
      );
    }

    const buyer = buyers.items.find(
      (b) => b.id === f.buyerId
    );

    onNext?.({
      form: f,

      request: {
        inspectionDate: f.date,
        inspectionLevel: f.inspectionLevel,
        poNumber: f.po.trim(),
        deliveryDate: f.delivery || null,
        buyerId: f.buyerId,
        contentFabric: f.fabric.trim() || null,
        purpose: f.purpose,
        aqlLevel: Number(f.aql),

        styles: [
          {
            styleCode: f.styleId.trim(),

            colors: f.rows.map((r) => ({
              colorName: r.colorId.trim(),
              qtyOrder: Number(r.order),
              qtyReady: Number(r.ready || 0),
            })),
          },
        ],
      },

      labels: {
        buyer: buyer?.name ?? "",
        style: f.styleId.trim(),
        purpose: current?.label ?? "",
      },

      totals: {
        order: totalOrder,
        ready: totalReady,
      },
    });
  };

  // ========================================
  // RENDER
  // ========================================

  return (
    <main className="fi">
      <StatusBar />

      <div className="fi-inner">
        <header className="dash-head fi-head">
          <div>
            <h1 className="dash-greeting">
              {editing
                ? "Edit Final Inspection"
                : "Final Inspection"}
            </h1>

            <p className="dash-area">
              PRE & FINAL QUALITY CONTROL
            </p>
          </div>
        </header>

        <div className="fi-body">
          {mode === null ? (
            <>
              <h2 className="fi-ask">
                Choose inspection type
              </h2>

              <div className="fi-choices">
                <button
                  type="button"
                  className="fi-choice"
                  onClick={() => openMode("pre")}
                >
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M9 4h6v3H9zM9 5H5v16h14V5h-4M8.5 14l2.5 2.5 4.5-5" />
                  </svg>

                  <strong>Pre &amp; Final</strong>

                  <span>
                    Check finished goods by PO, color and AQL.
                  </span>
                </button>

                <button
                  type="button"
                  className="fi-choice alt"
                  onClick={() => openMode("inline")}
                >
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M3 17h18M5 17v3M19 17v3M5 8h6v6H5zM14 11h5v3h-5z" />
                  </svg>

                  <strong>In Line</strong>

                  <span>
                    Check while production is still running.
                  </span>
                </button>
              </div>

              <div className="fi-actions">
                <button
                  type="button"
                  className="fi-btn"
                  onClick={onBack}
                >
                  Back
                </button>
              </div>
            </>
          ) : mode === "inline" ? (
            <FinalInline
              initial={inlineInitial}
              onBack={editing ? onBack : toChooser}
              onNext={onInlineNext}
            />
          ) : (
            <>
              {error && (
                <p className="fi-error" role="alert">
                  {error}
                </p>
              )}

              <div className="fi-cols">
                {/* INSPECTION INFO */}
                <section
                  className="fi-card"
                  aria-labelledby="fi-info"
                >
                  <h2 id="fi-info" className="fi-h">
                    Inspection info
                  </h2>

                  <div className="fi-two">
                    <div>
                      <label
                        className="fi-l"
                        htmlFor="fi-purpose"
                      >
                        Purpose
                      </label>

                      <Sel
                        id="fi-purpose"
                        pill
                        value={f.purpose}
                        onChange={(e) =>
                          set("purpose", e.target.value)
                        }
                      >
                        {purposes.map((p) => (
                          <option
                            key={p.value}
                            value={p.value}
                            disabled={
                              p.disabled &&
                              p.value !== f.purpose
                            }
                          >
                            {p.label}
                            {p.note
                              ? ` (${p.note})`
                              : ""}
                          </option>
                        ))}
                      </Sel>
                    </div>

                    <div>
                      <label
                        className="fi-l"
                        htmlFor="fi-aql"
                      >
                        AQL level
                      </label>

                      <Sel
                        id="fi-aql"
                        pill
                        value={f.aql}
                        onChange={(e) =>
                          set("aql", e.target.value)
                        }
                      >
                        {AQL_LEVELS.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </Sel>
                    </div>
                  </div>

                  <label
                    className="fi-l"
                    htmlFor="fi-inspection-level"
                  >
                    Inspection Level
                  </label>

                  <Sel
                    id="fi-inspection-level"
                    pill
                    value={f.inspectionLevel}
                    onChange={(e) =>
                      set(
                        "inspectionLevel",
                        e.target.value
                      )
                    }
                  >
                    {INSPECTION_LEVELS.map((level) => (
                      <option
                        key={level}
                        value={level}
                      >
                        Level {level}
                      </option>
                    ))}
                  </Sel>

                  {!editing && current?.disabled && (
                    <p className="fi-hint warn">
                      {current.label} is {current.note} for this PO.
                    </p>
                  )}

                  <label className="fi-l" htmlFor="fi-po">
                    No. PO
                  </label>

                  <input
                    id="fi-po"
                    className={`fi-in${bad("po") ? " bad" : ""}`}
                    value={f.po}
                    maxLength={50}
                    autoComplete="off"
                    placeholder="Enter PO number"
                    onChange={(e) =>
                      set(
                        "po",
                        e.target.value.toUpperCase()
                      )
                    }
                  />

                  <div className="fi-two">
                    <div>
                      <label
                        className="fi-l"
                        htmlFor="fi-date"
                      >
                        Date insp
                      </label>

                      <input
                        id="fi-date"
                        type="date"
                        className={`fi-in${bad("date") ? " bad" : ""}`}
                        value={f.date}
                        max={todayISO()}
                        onChange={(e) =>
                          set("date", e.target.value)
                        }
                      />
                    </div>

                    <div>
                      <label
                        className="fi-l"
                        htmlFor="fi-delivery"
                      >
                        Delivery
                      </label>

                      <input
                        id="fi-delivery"
                        type="date"
                        className="fi-in"
                        value={f.delivery}
                        onChange={(e) =>
                          set("delivery", e.target.value)
                        }
                      />
                    </div>
                  </div>

                  {/* BUYER & STYLE */}
                  <div className="fi-two">
                    <div>
                      <label
                        className="fi-l"
                        htmlFor="fi-buyer"
                      >
                        Buyer
                      </label>

                      <Sel
                        id="fi-buyer"
                        value={f.buyerId}
                        bad={bad("buyer")}
                        disabled={
                          buyers.loading ||
                          !!buyers.error
                        }
                        onChange={(e) =>
                          setBuyer(e.target.value)
                        }
                      >
                        <option value="">
                          {buyers.loading
                            ? "Loading…"
                            : "Select buyer"}
                        </option>

                        {buyers.items.map((b) => (
                          <option
                            key={b.id}
                            value={b.id}
                          >
                            {b.name}
                          </option>
                        ))}
                      </Sel>
                    </div>

                    <div>
                      <label
                        className="fi-l"
                        htmlFor="fi-style"
                      >
                        Style
                      </label>

                      <FinalSearchSelect
                        id="fi-style"
                        value={f.styleId}
                        options={styles.items}
                        loading={styles.loading}
                        bad={bad("style")}
                        disabled={!f.buyerId}
                        onChange={setStyle}
                        placeholder={
                          !f.buyerId
                            ? "Select buyer first"
                            : "Search or enter style"
                        }
                        emptyText="No matching style. You can enter a new style."
                      />
                    </div>
                  </div>

                  {(buyers.error || styles.error) && (
                    <p
                      className="fi-hint warn"
                      role="alert"
                    >
                      {buyers.error || styles.error}{" "}

                      <button
                        type="button"
                        className="fi-link"
                        onClick={
                          buyers.error
                            ? buyers.reload
                            : styles.reload
                        }
                      >
                        Retry
                      </button>
                    </p>
                  )}

                  <label
                    className="fi-l"
                    htmlFor="fi-fabric"
                  >
                    Content fabric
                  </label>

                  <input
                    id="fi-fabric"
                    className="fi-in"
                    value={f.fabric}
                    maxLength={255}
                    autoComplete="off"
                    placeholder="e.g. 100% Cotton"
                    onChange={(e) =>
                      set("fabric", e.target.value)
                    }
                  />
                </section>

                {/* COLOR DETAILS */}
                <section
                  className="fi-card"
                  aria-labelledby="fi-colors"
                >
                  <h2 id="fi-colors" className="fi-h">
                    Color details
                  </h2>

                  {!f.styleId.trim() && (
                    <p className="fi-hint">
                      Enter a buyer and a style to search or enter colors.
                    </p>
                  )}

                  {colors.error && (
                    <p
                      className="fi-hint warn"
                      role="alert"
                    >
                      {colors.error}{" "}

                      <button
                        type="button"
                        className="fi-link"
                        onClick={colors.reload}
                      >
                        Retry
                      </button>
                    </p>
                  )}

                  <ul className="fi-rows">
                    {f.rows.map((r, i) => {
                      const b = tried
                        ? rowBad(r)
                        : {};

                      const usedElsewhere = new Set(
                        f.rows
                          .filter((x) => x.key !== r.key)
                          .map((x) =>
                            x.colorId.toUpperCase()
                          )
                      );

                      return (
                        <li
                          key={r.key}
                          className="fi-row"
                        >
                          <span
                            className="fi-no"
                            aria-hidden="true"
                          >
                            {i + 1}
                          </span>

                          {f.rows.length > 1 && (
                            <button
                              type="button"
                              className="fi-del"
                              aria-label={`Remove color row ${i + 1}`}
                              onClick={() =>
                                delRow(r.key)
                              }
                            >
                              ✕
                            </button>
                          )}

                          <div className="fi-rowgrid">
                            <div className="fi-c-color">
                              <label
                                className="fi-l"
                                htmlFor={`fi-color-${r.key}`}
                              >
                                Color
                              </label>

                              <FinalSearchSelect
                                id={`fi-color-${r.key}`}
                                value={r.colorId}
                                options={colors.items.filter(
                                  (c) =>
                                    !usedElsewhere.has(
                                      c.name.toUpperCase()
                                    ) ||
                                    c.name.toUpperCase() ===
                                    r.colorId
                                      .trim()
                                      .toUpperCase()
                                )}
                                loading={colors.loading}
                                bad={b.color}
                                disabled={!f.styleId.trim()}
                                onChange={(value) =>
                                  updRow(r.key, {
                                    colorId: value,
                                  })
                                }
                                placeholder={
                                  !f.styleId.trim()
                                    ? "Enter style first"
                                    : "Search or enter color"
                                }
                                emptyText="No matching color. You can enter a new color."
                              />
                            </div>

                            {[
                              [
                                "order",
                                "Qty order",
                                b.order,
                              ],
                              [
                                "ready",
                                "Qty ready",
                                tried && totalReady < 1,
                              ],
                            ].map(
                              ([field, label, isBad]) => (
                                <div key={field}>
                                  <label
                                    className="fi-l"
                                    htmlFor={`fi-${field}-${r.key}`}
                                  >
                                    {label}
                                  </label>

                                  <input
                                    id={`fi-${field}-${r.key}`}
                                    maxLength={9}
                                    className={`fi-in num${isBad ? " bad" : ""}`}
                                    inputMode="numeric"
                                    placeholder="0"
                                    value={r[field]}
                                    onChange={(e) =>
                                      updRow(r.key, {
                                        [field]: digits(
                                          e.target.value
                                        ),
                                      })
                                    }
                                  />
                                </div>
                              )
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  <button
                    type="button"
                    className="fi-add"
                    onClick={addRow}
                  >
                    + Add color
                  </button>

                  <div className="fi-totals">
                    <div className="fi-tot order">
                      <span>Qty Order</span>
                      <strong>
                        {num(totalOrder)}
                      </strong>
                    </div>

                    <div className="fi-tot ready">
                      <span>Qty Ready</span>
                      <strong>
                        {num(totalReady)}
                      </strong>
                    </div>
                  </div>
                </section>
              </div>

              {/* ACTIONS */}
              <div className="fi-actions">
                <button
                  type="button"
                  className="fi-btn"
                  onClick={
                    editing ? onBack : toChooser
                  }
                >
                  {editing ? "Cancel" : "Back"}
                </button>

                <button
                  type="button"
                  className="fi-btn primary"
                  onClick={next}
                >
                  Next
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}