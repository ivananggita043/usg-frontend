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
import "./FinalInspection.css";
import FinalInline from "./FinalInline.jsx";

const TZ = "Asia/Jakarta";
const todayISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: TZ });
const isoDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const MAX_QTY = 999999999;
const digits = (s) => s.replace(/\D/g, "");
const num = (n) => Number(n).toLocaleString("en-US");

let rowSeq = 0;
const newRow = () => ({ key: `r${++rowSeq}`, colorId: "", order: "", ready: "" });

const blank = () => ({
  purpose: FINAL_PURPOSES[0].value,
  aql: DEFAULT_AQL_LEVEL,
  po: "",
  date: todayISO(),
  delivery: "",
  buyerId: "",
  styleId: "",
  fabric: "",
  rows: [newRow()],
});

// daftar dari server; key null = tidak dimuat
const buyerFetcher = (_key, signal) => fetchFinalBuyers(signal);
const styleFetcher = (buyerId, signal) => fetchFinalStyles(buyerId, signal);
const colorFetcher = (styleId, signal) => fetchFinalColors(styleId, signal);

function useLookup(fetcher, key) {
  const [s, setS] = useState({ items: [], loading: key !== null, error: "" });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (key === null) {
      setS({ items: [], loading: false, error: "" });
      return undefined;
    }
    const ctrl = new AbortController();
    setS((p) => ({ ...p, loading: true, error: "" }));
    fetcher(key, ctrl.signal)
      .then((items) => setS({ items, loading: false, error: "" }))
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setS({ items: [], loading: false, error: e?.message || "Failed to load the list." });
      });
    return () => ctrl.abort();
    // fetcher selalu fungsi tetap di luar komponen
  }, [key, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  return { ...s, reload: () => setTick((t) => t + 1) };
}

function Sel({ id, value, onChange, disabled, bad, pill, children }) {
  return (
    <div className={`fi-sel${pill ? " pill" : ""}${bad ? " bad" : ""}`}>
      <select id={id} value={value} disabled={disabled} onChange={onChange} aria-invalid={bad || undefined}>
        {children}
      </select>
    </div>
  );
}

export default function FinalInspection({ initial, initialTab = "pre", inlineInitial, onBack, onNext, onInlineNext }) {
  const [tab, setTab] = useState(initialTab);
  const [f, setF] = useState(() => initial ?? blank());
  const [tried, setTried] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(null);

  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  const buyers = useLookup(buyerFetcher, "buyers");
  const styles = useLookup(styleFetcher, f.buyerId || null);
  const colors = useLookup(colorFetcher, f.styleId || null);

  // status PO: purpose mana yang sudah dikerjakan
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
          if (e?.name !== "AbortError") setProgress(null);
        });
    }, 500);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [f.po]);

  const purposes = FINAL_PURPOSES.map((p) => ({ ...p, ...purposeState(p, progress) }));
  const current = purposes.find((p) => p.value === f.purpose);

  const setBuyer = (buyerId) =>
    setF((p) => ({
      ...p,
      buyerId,
      styleId: "",
      rows: p.rows.map((r) => ({ ...r, colorId: "" })),
    }));
  const setStyle = (styleId) =>
    setF((p) => ({ ...p, styleId, rows: p.rows.map((r) => ({ ...r, colorId: "" })) }));

  const updRow = (key, patch) =>
    setF((p) => ({ ...p, rows: p.rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) }));
  const addRow = () => setF((p) => ({ ...p, rows: [...p.rows, newRow()] }));
  const delRow = (key) => setF((p) => ({ ...p, rows: p.rows.filter((r) => r.key !== key) }));

  const totalOrder = f.rows.reduce((s, r) => s + Number(r.order || 0), 0);
  const totalReady = f.rows.reduce((s, r) => s + Number(r.ready || 0), 0);

  const miss = {
    po: !f.po.trim(),
    date: !f.date,
    buyer: !f.buyerId,
    style: !f.styleId,
  };
  const rowBad = (r) => ({ color: !r.colorId, order: !(Number(r.order) >= 1) });
  const bad = (k) => tried && miss[k];

  const next = () => {
    setTried(true);
    setError("");
    if (current?.disabled)
      return setError(`${current.label} is ${current.note} for this PO. Please choose another purpose.`);
    const rowsBad = f.rows.some((r) => {
      const b = rowBad(r);
      return b.color || b.order;
    });
    if (Object.values(miss).some(Boolean) || rowsBad)
      return setError("Please fill in all required fields marked in red.");

    if (totalReady < 1)
      return setError("Total Qty Ready must be more than 0. The lot size and the AQL sampling are based on it.");
    if (!isoDate(f.date) || (f.delivery && !isoDate(f.delivery)))
      return setError("Please check the dates. The year must have exactly 4 digits, for example 2026.");
    if (f.rows.some((r) => Number(r.order) > MAX_QTY || Number(r.ready) > MAX_QTY))
      return setError("A quantity is too large. Please check Qty order and Qty ready.");
    const buyer = buyers.items.find((b) => b.id === f.buyerId);
    const style = styles.items.find((s) => s.id === f.styleId);
    onNext?.({
      form: f, // untuk kembali ke halaman ini tanpa kehilangan isian
      request: {
        inspectionDate: f.date,
        poNumber: f.po.trim(),
        deliveryDate: f.delivery || null,
        buyerId: f.buyerId,
        contentFabric: f.fabric.trim() || null,
        purpose: f.purpose,
        aqlLevel: Number(f.aql),
        styles: [
          {
            styleId: f.styleId,
            colors: f.rows.map((r) => ({
              styleColorId: r.colorId,
              qtyOrder: Number(r.order),
              qtyReady: Number(r.ready || 0),
            })),
          },
        ],
      },
      labels: { buyer: buyer?.name ?? "", style: style?.name ?? "", purpose: current?.label ?? "" },
      totals: { order: totalOrder, ready: totalReady },
    });
  };

  return (
    <main className="fi">
      <StatusBar />

      <header className="fi-head">
        <button type="button" className="fi-back" aria-label="Back" onClick={onBack}>
          <svg width="12" height="20" viewBox="0 0 12 20" fill="none" aria-hidden="true">
            <path d="M10 2 2 10l8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <h1 className="fi-title">Final Inspection</h1>
      </header>

      <div className="fi-body">
        <div className="fi-tabs" role="tablist" aria-label="Inspection type">
          <button type="button" role="tab" aria-selected={tab === "pre"} className={tab === "pre" ? "on" : ""} onClick={() => setTab("pre")}>
            PRE &amp; FINAL
          </button>
          <button type="button" role="tab" aria-selected={tab === "inline"} className={tab === "inline" ? "on" : ""} onClick={() => setTab("inline")}>
            IN LINE
          </button>
        </div>

        {tab === "inline" ? (
          <FinalInline initial={inlineInitial} onBack={onBack} onNext={onInlineNext} />
        ) : (
          <>
            {error && (
              <p className="fi-error" role="alert">
                {error}
              </p>
            )}

            <div className="fi-cols">
            {/* ---------- Inspection Info ---------- */}
            <section className="fi-card" aria-labelledby="fi-info">
              <h2 id="fi-info" className="fi-h">Inspection Info</h2>

              <div className="fi-pair">
              <div>
              <label className="fi-l" htmlFor="fi-purpose">Purpose</label>
              <Sel id="fi-purpose" pill value={f.purpose} onChange={(e) => set("purpose", e.target.value)}>
                {purposes.map((p) => (
                  <option key={p.value} value={p.value} disabled={p.disabled && p.value !== f.purpose}>
                    {p.label}
                    {p.note ? ` (${p.note})` : ""}
                  </option>
                ))}
              </Sel>
              {current?.disabled && (
                <p className="fi-hint warn">
                  {current.label} is {current.note} for this PO.
                </p>
              )}

              </div>
              <div>
              <label className="fi-l" htmlFor="fi-aql">AQL Level</label>
              <Sel id="fi-aql" pill value={f.aql} onChange={(e) => set("aql", e.target.value)}>
                {AQL_LEVELS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </Sel>
              </div>
              </div>

              <label className="fi-l" htmlFor="fi-po">No. PO</label>
              <input
                id="fi-po"
                className={`fi-in${bad("po") ? " bad" : ""}`}
                value={f.po}
                maxLength={50}
                autoComplete="off"
                placeholder="Enter PO number"
                onChange={(e) => set("po", e.target.value.toUpperCase())}
              />

              <div className="fi-two">
                <div>
                  <label className="fi-l" htmlFor="fi-date">Date insp</label>
                  <input id="fi-date" type="date" className={`fi-in${bad("date") ? " bad" : ""}`} value={f.date} max={todayISO()} onChange={(e) => set("date", e.target.value)} />
                </div>
                <div>
                  <label className="fi-l" htmlFor="fi-delivery">Delivery</label>
                  <input id="fi-delivery" type="date" className="fi-in" value={f.delivery} onChange={(e) => set("delivery", e.target.value)} />
                </div>
              </div>

              <div className="fi-two">
                <div>
                  <label className="fi-l" htmlFor="fi-buyer">Buyer</label>
                  <Sel id="fi-buyer" value={f.buyerId} bad={bad("buyer")} disabled={buyers.loading || !!buyers.error} onChange={(e) => setBuyer(e.target.value)}>
                    <option value="">{buyers.loading ? "Loading…" : "Select buyer"}</option>
                    {buyers.items.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </Sel>
                </div>
                <div>
                  <label className="fi-l" htmlFor="fi-style">Style</label>
                  <Sel id="fi-style" value={f.styleId} bad={bad("style")} disabled={!f.buyerId || styles.loading || !!styles.error} onChange={(e) => setStyle(e.target.value)}>
                    <option value="">{!f.buyerId ? "Select buyer first" : styles.loading ? "Loading…" : "Select style"}</option>
                    {styles.items.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Sel>
                </div>
              </div>
              {(buyers.error || styles.error) && (
                <p className="fi-hint warn" role="alert">
                  {buyers.error || styles.error}{" "}
                  <button type="button" className="fi-link" onClick={buyers.error ? buyers.reload : styles.reload}>
                    Retry
                  </button>
                </p>
              )}
              {f.buyerId && !styles.loading && !styles.error && styles.items.length === 0 && (
                <p className="fi-hint warn">This buyer has no styles yet.</p>
              )}

              <label className="fi-l" htmlFor="fi-fabric">Content fabric</label>
              <input id="fi-fabric" className="fi-in" value={f.fabric} maxLength={255} autoComplete="off" placeholder="e.g. 100% Cotton" onChange={(e) => set("fabric", e.target.value)} />
            </section>

            {/* ---------- Color Details ---------- */}
            <section className="fi-card" aria-labelledby="fi-colors">
              <h2 id="fi-colors" className="fi-h">Color Details</h2>

              {!f.styleId && <p className="fi-hint">Select a buyer and a style to choose colors.</p>}
              {colors.error && (
                <p className="fi-hint warn" role="alert">
                  {colors.error}{" "}
                  <button type="button" className="fi-link" onClick={colors.reload}>
                    Retry
                  </button>
                </p>
              )}
              {f.styleId && !colors.loading && !colors.error && colors.items.length === 0 && (
                <p className="fi-hint warn">This style has no colors yet.</p>
              )}

              <ul className="fi-rows">
                {f.rows.map((r, i) => {
                  const b = tried ? rowBad(r) : {};
                  const usedElsewhere = new Set(f.rows.filter((x) => x.key !== r.key).map((x) => x.colorId));
                  return (
                    <li key={r.key} className="fi-row">
                      <span className="fi-no" aria-hidden="true">{i + 1}</span>
                      <div className="fi-rowgrid">
                        <div className="fi-c-color">
                          <label className="fi-l" htmlFor={`fi-color-${r.key}`}>Color</label>
                          <Sel id={`fi-color-${r.key}`} value={r.colorId} bad={b.color} disabled={!f.styleId || colors.loading || !!colors.error} onChange={(e) => updRow(r.key, { colorId: e.target.value })}>
                            <option value="">{colors.loading ? "Loading…" : "Select color"}</option>
                            {colors.items.map((c) => (
                              <option key={c.id} value={c.id} disabled={usedElsewhere.has(c.id)}>
                                {c.name}
                              </option>
                            ))}
                          </Sel>
                        </div>
                        <div>
                          <label className="fi-l" htmlFor={`fi-order-${r.key}`}>Qty order</label>
                          <input id={`fi-order-${r.key}`} maxLength={9} className={`fi-in num${b.order ? " bad" : ""}`} inputMode="numeric" placeholder="0" value={r.order} onChange={(e) => updRow(r.key, { order: digits(e.target.value) })} />
                        </div>
                        <div>
                          <label className="fi-l" htmlFor={`fi-ready-${r.key}`}>Qty ready</label>
                          <input id={`fi-ready-${r.key}`} maxLength={9} className={`fi-in num${tried && totalReady < 1 ? " bad" : ""}`} inputMode="numeric" placeholder="0" value={r.ready} onChange={(e) => updRow(r.key, { ready: digits(e.target.value) })} />
                        </div>
                      </div>
                      {f.rows.length > 1 && (
                        <button type="button" className="fi-del" aria-label={`Remove color row ${i + 1}`} onClick={() => delRow(r.key)}>
                          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                            <path d="M3 3l12 12M15 3L3 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                          </svg>
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>

              <button type="button" className="fi-add" onClick={addRow}>
                + Add color
              </button>

              <div className="fi-totals">
                <div className="fi-tot order">
                  <strong>{num(totalOrder)}</strong>
                  <span>Qty Order</span>
                </div>
                <div className="fi-tot ready">
                  <strong>{num(totalReady)}</strong>
                  <span>Qty Ready</span>
                </div>
              </div>
            </section>
            </div>

            <div className="fi-actions">
              <button type="button" className="fi-btn" onClick={onBack}>
                Back
              </button>
              <button type="button" className="fi-btn primary" onClick={next}>
                Next
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}