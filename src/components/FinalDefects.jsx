import { useEffect, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import { fetchFinalDefects } from "../api/finalLookup.js";
import "./FinalInspection.css";
import "./FinalDefects.css";

const NONE = "_none"; // defect tanpa area
const OTHER = "OTHER"; // defect tanpa kategori

// urutan kategori di halaman; yang tidak dikenal ditaruh di belakang
const CATEGORY_ORDER = [
  "DEFECT_SEWING",
  "DEFECT_BACK_TO_LINE",
  "DEFECT_TRIMMING",
  "DEFECT_STAIN",
  "DEFECT_FABRIC",
  "DEFECT_OTHERS",
  "DEFECT_WASHING",
  "DEFECT_FINISHING",
  "DEFECT_FINAL",
];
const catLabel = (c) => {
  if (!c || c === OTHER) return "Other defects";
  const t = String(c).replace(/^DEFECT_/, "").replace(/_/g, " ").toLowerCase();
  return `Defect ${t}`;
};

const digits = (s) => s.replace(/\D/g, "");
const num = (s) => Number(s || 0);

let seq = 0;
const newRow = (cat) => ({ key: `d${++seq}`, cat, areaKey: "", defectId: "", major: "", minor: "", qty: "" });

// baris datar dari draft (satu baris per severity) -> baris layar (Major dan Minor satu baris)
function toScreenRows(initial) {
  const out = [];
  const byDefect = new Map();
  (initial ?? []).forEach((r) => {
    let row = r.defectId ? byDefect.get(r.defectId) : null;
    if (!row) {
      row = { ...newRow(r.cat ?? ""), areaKey: r.areaKey ?? "", defectId: r.defectId ?? "" };
      if (r.defectId) byDefect.set(r.defectId, row);
      out.push(row);
    }
    if (r.severity === "MAJOR") row.major = String(r.qty ?? "");
    else if (r.severity === "MINOR") row.minor = String(r.qty ?? "");
    else row.qty = String(r.qty ?? "");
  });
  return out;
}

// baris layar -> baris datar untuk App.jsx (defectId, severity, qty)
function toFlatRows(rows, withSeverity) {
  const out = [];
  rows.forEach((r) => {
    const base = { cat: r.cat, areaKey: r.areaKey, defectId: r.defectId };
    if (!withSeverity) out.push({ ...base, key: r.key, qty: r.qty, severity: "" });
    else {
      if (num(r.major) > 0) out.push({ ...base, key: `${r.key}-M`, qty: r.major, severity: "MAJOR" });
      if (num(r.minor) > 0) out.push({ ...base, key: `${r.key}-N`, qty: r.minor, severity: "MINOR" });
    }
  });
  return out;
}

function Sel({ id, value, onChange, disabled, bad, children }) {
  return (
    <div className={`fi-sel${bad ? " bad" : ""}`}>
      <select id={id} value={value} disabled={disabled} onChange={onChange} aria-invalid={bad || undefined}>
        {children}
      </select>
    </div>
  );
}

// initial = baris defect dari draft (boleh kosong: Final tanpa defect juga sah)
export default function FinalDefects({ initial, onBack, onNext, fetchList = fetchFinalDefects, withSeverity = true }) {
  const [list, setList] = useState({ items: [], loading: true, error: "" });
  const [rows, setRows] = useState(() => toScreenRows(initial));
  const [openCat, setOpenCat] = useState("");
  const [tried, setTried] = useState(false);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    setList((p) => ({ ...p, loading: true, error: "" }));
    fetchList(ctrl.signal)
      .then((items) => setList({ items, loading: false, error: "" }))
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setList({ items: [], loading: false, error: e?.message || "Failed to load defects." });
      });
    return () => ctrl.abort();
  }, [tick]);

  const catOfItem = (d) => d.category || OTHER;
  const areaOf = (d) => d.areaId ?? NONE;

  // kategori yang ada di database, urut tetap
  const cats = [];
  list.items.forEach((d) => {
    if (!cats.includes(catOfItem(d))) cats.push(catOfItem(d));
  });
  const rank = (c) => (CATEGORY_ORDER.includes(c) ? CATEGORY_ORDER.indexOf(c) : CATEGORY_ORDER.length);
  cats.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));

  // baris lama tanpa kategori: cari dari defect-nya setelah daftar termuat
  const catOf = (r) => r.cat || (list.items.find((d) => d.id === r.defectId) ? catOfItem(list.items.find((d) => d.id === r.defectId)) : "");
  useEffect(() => {
    if (list.loading || list.error) return;
    setRows((p) => p.map((r) => (r.cat ? r : { ...r, cat: catOf(r) })));
  }, [list.loading]); // eslint-disable-line react-hooks/exhaustive-deps

  // buka kategori pertama yang sudah berisi baris (atau yang pertama) setelah daftar termuat
  useEffect(() => {
    if (list.loading || openCat || cats.length === 0) return;
    setOpenCat(rows.map(catOf).find((c) => c && cats.includes(c)) || cats[0]);
  }, [list.loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const itemsOf = (cat) => list.items.filter((d) => catOfItem(d) === cat);
  const areasOf = (cat) => {
    const out = [];
    itemsOf(cat).forEach((d) => {
      if (!out.some((a) => a.key === areaOf(d))) out.push({ key: areaOf(d), name: d.areaName || "Other" });
    });
    return out.sort((a, b) => a.name.localeCompare(b.name));
  };
  const defectsOf = (cat, areaKey) =>
    itemsOf(cat).filter((d) => areaOf(d) === areaKey).sort((a, b) => a.name.localeCompare(b.name));

  const upd = (key, patch) => setRows((p) => p.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const add = (cat) => setRows((p) => [...p, newRow(cat)]);
  const del = (key) => setRows((p) => p.filter((r) => r.key !== key));

  // defect yang sama tidak boleh muncul di dua baris (aturan backend: defect + severity unik)
  const dup = new Set();
  const seen = new Set();
  rows.forEach((r) => {
    if (!r.defectId) return;
    if (seen.has(r.defectId)) dup.add(r.key);
    seen.add(r.defectId);
  });

  const bad = (r) => ({
    area: !r.areaKey,
    defect: !r.defectId,
    qty: withSeverity ? !(num(r.major) > 0 || num(r.minor) > 0) : !(num(r.qty) >= 1),
  });

  const major = rows.reduce((s, r) => s + num(r.major), 0);
  const minor = rows.reduce((s, r) => s + num(r.minor), 0);

  const next = () => {
    setTried(true);
    setError("");
    const badRow = rows.find((r) => Object.values(bad(r)).some(Boolean));
    if (badRow) {
      setOpenCat(catOf(badRow) || openCat);
      return setError(
        withSeverity
          ? "Please complete every defect row (area, defect, and a Major or Minor quantity), or remove the rows you do not need."
          : "Please complete every defect row, or remove the rows you do not need.",
      );
    }
    if (dup.size > 0) {
      const d = rows.find((r) => dup.has(r.key));
      setOpenCat(catOf(d) || openCat);
      return setError("The same defect is listed twice. Combine them into one row.");
    }
    onNext?.({ rows: toFlatRows(rows, withSeverity), major, minor });
  };

  const usable = !list.loading && !list.error;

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
        {error && (
          <p className="fi-error" role="alert">
            {error}
          </p>
        )}

        <section className="fi-card" aria-labelledby="fd-title">
          <h2 id="fd-title" className="fi-h">Defects</h2>

          {list.loading && <p className="fi-hint" role="status">Loading defects…</p>}
          {list.error && (
            <p className="fi-hint warn" role="alert">
              {list.error}{" "}
              <button type="button" className="fi-link" onClick={() => setTick((t) => t + 1)}>
                Retry
              </button>
            </p>
          )}
          {usable && cats.length === 0 && <p className="fi-hint">No defect types available.</p>}
          {usable && cats.length > 0 && rows.length === 0 && (
            <p className="fi-hint">No defects added. If you found none, tap Next.</p>
          )}
          {withSeverity && rows.length > 0 && (
            <p className="fd-count" role="status">
              Major {major} · Minor {minor}
            </p>
          )}

          <div className="fd-cats">
            {cats.map((c) => {
              const open = openCat === c;
              const mine = rows.filter((r) => catOf(r) === c);
              return (
                <div key={c} className={`fd-cat${open ? " open" : ""}`}>
                  <button
                    type="button"
                    className="fd-cat-h"
                    aria-expanded={open}
                    aria-controls={`fd-cat-${c}`}
                    onClick={() => setOpenCat(open ? "" : c)}
                  >
                    <span className="fd-cat-t">
                      {catLabel(c)}
                      {mine.length > 0 && <span className="fd-cat-n"> ({mine.length})</span>}
                    </span>
                    <span className="fd-cat-i" aria-hidden="true">{open ? "−" : "+"}</span>
                  </button>

                  {open && (
                    <div id={`fd-cat-${c}`} className="fd-cat-b">
                      <ul className="fd-rows">
                        {mine.map((r, i) => {
                          const b = tried ? bad(r) : {};
                          const isDup = dup.has(r.key);
                          return (
                            <li key={r.key} className="fd-row">
                              <span className="fd-no" aria-hidden="true">{i + 1}</span>

                              <div className={`fd-fields${withSeverity ? "" : " nosev"}`}>
                                <div className="fd-area">
                                  <label className="fi-l" htmlFor={`fd-area-${r.key}`}>Defect area</label>
                                  <Sel
                                    id={`fd-area-${r.key}`}
                                    value={r.areaKey}
                                    bad={b.area}
                                    onChange={(e) => upd(r.key, { areaKey: e.target.value, defectId: "" })}
                                  >
                                    <option value="">Select area</option>
                                    {areasOf(c).map((a) => (
                                      <option key={a.key} value={a.key}>
                                        {a.name}
                                      </option>
                                    ))}
                                  </Sel>
                                </div>

                                <div className="fd-defect">
                                  <label className="fi-l" htmlFor={`fd-defect-${r.key}`}>Defect</label>
                                  <Sel
                                    id={`fd-defect-${r.key}`}
                                    value={r.defectId}
                                    bad={b.defect || isDup}
                                    disabled={!r.areaKey}
                                    onChange={(e) => upd(r.key, { defectId: e.target.value })}
                                  >
                                    <option value="">{r.areaKey ? "Select defect" : "Select area first"}</option>
                                    {defectsOf(c, r.areaKey).map((d) => (
                                      <option key={d.id} value={d.id}>
                                        {d.name}
                                      </option>
                                    ))}
                                  </Sel>
                                </div>

                                {withSeverity ? (
                                  <>
                                    <div className="fd-major">
                                      <label className="fi-l" htmlFor={`fd-major-${r.key}`}>Major</label>
                                      <input
                                        id={`fd-major-${r.key}`}
                                        className={`fi-in num${b.qty ? " bad" : ""}`}
                                        inputMode="numeric"
                                        placeholder="0"
                                        value={r.major}
                                        onChange={(e) => upd(r.key, { major: digits(e.target.value) })}
                                      />
                                    </div>
                                    <div className="fd-minor">
                                      <label className="fi-l" htmlFor={`fd-minor-${r.key}`}>Minor</label>
                                      <input
                                        id={`fd-minor-${r.key}`}
                                        className={`fi-in num${b.qty ? " bad" : ""}`}
                                        inputMode="numeric"
                                        placeholder="0"
                                        value={r.minor}
                                        onChange={(e) => upd(r.key, { minor: digits(e.target.value) })}
                                      />
                                    </div>
                                  </>
                                ) : (
                                  <div className="fd-qty">
                                    <label className="fi-l" htmlFor={`fd-qty-${r.key}`}>Qty</label>
                                    <input
                                      id={`fd-qty-${r.key}`}
                                      className={`fi-in num${b.qty ? " bad" : ""}`}
                                      inputMode="numeric"
                                      placeholder="0"
                                      value={r.qty}
                                      onChange={(e) => upd(r.key, { qty: digits(e.target.value) })}
                                    />
                                  </div>
                                )}

                                {isDup && <p className="fd-dup" role="alert">This defect is already listed.</p>}
                              </div>

                              <button type="button" className="fi-del" aria-label={`Remove defect row ${i + 1}`} onClick={() => del(r.key)}>
                                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                                  <path d="M3 3l12 12M15 3L3 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                                </svg>
                              </button>
                            </li>
                          );
                        })}
                      </ul>

                      <button type="button" className="fi-add fd-add" onClick={() => add(c)}>
                        + Add Defect
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <div className="fi-actions">
          <button type="button" className="fi-btn outline" onClick={onBack}>
            Back
          </button>
          <button type="button" className="fi-btn primary" onClick={next} disabled={list.loading}>
            Next
          </button>
        </div>
      </div>
    </main>
  );
}