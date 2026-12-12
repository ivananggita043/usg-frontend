import { useEffect, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import { fetchFinalDefects } from "../api/finalLookup.js";
import "./FinalInspection.css";
import "./FinalDefects.css";

const NONE = "_none"; // defect tanpa area
const SEVERITIES = [
  { value: "MAJOR", label: "Major" },
  { value: "MINOR", label: "Minor" },
];
const digits = (s) => s.replace(/\D/g, "");

let seq = 0;
const newRow = () => ({ key: `d${++seq}`, areaKey: "", defectId: "", qty: "", severity: "" });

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
  const [rows, setRows] = useState(() => initial ?? []);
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

  const areaOf = (d) => d.areaId ?? NONE;
  const areas = [];
  list.items.forEach((d) => {
    if (!areas.some((a) => a.key === areaOf(d))) areas.push({ key: areaOf(d), name: d.areaName || "Other" });
  });
  areas.sort((a, b) => a.name.localeCompare(b.name));
  const defectsOf = (areaKey) =>
    list.items.filter((d) => areaOf(d) === areaKey).sort((a, b) => a.name.localeCompare(b.name));

  const upd = (key, patch) => setRows((p) => p.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const add = () => setRows((p) => [...p, newRow()]);
  const del = (key) => setRows((p) => p.filter((r) => r.key !== key));

  // kombinasi defect + severity (Inline: defect saja) tidak boleh kembar (aturan backend)
  const dup = new Set();
  const seen = new Set();
  rows.forEach((r) => {
    if (!r.defectId || (withSeverity && !r.severity)) return;
    const k = withSeverity ? `${r.defectId}|${r.severity}` : r.defectId;
    if (seen.has(k)) dup.add(r.key);
    seen.add(k);
  });

  const bad = (r) => ({
    area: !r.areaKey,
    defect: !r.defectId,
    qty: !(Number(r.qty) >= 1),
    sev: withSeverity && !r.severity,
  });

  const major = rows.reduce((s, r) => s + (r.severity === "MAJOR" ? Number(r.qty || 0) : 0), 0);
  const minor = rows.reduce((s, r) => s + (r.severity === "MINOR" ? Number(r.qty || 0) : 0), 0);

  const next = () => {
    setTried(true);
    setError("");
    const anyBad = rows.some((r) => Object.values(bad(r)).some(Boolean));
    if (anyBad) return setError("Please complete every defect row, or remove the rows you do not need.");
    if (dup.size > 0)
      return setError(
        withSeverity
          ? "The same defect with the same severity is listed twice. Combine them into one row."
          : "The same defect is listed twice. Combine them into one row.",
      );
    onNext?.({ rows, major, minor });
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
          {!list.loading && !list.error && rows.length === 0 && (
            <p className="fi-hint">No defects added. If you found none, tap Next.</p>
          )}
            {withSeverity && rows.length > 0 && (
            <p className="fd-count" role="status">
              Major {major} · Minor {minor}
            </p>
          )}

          <ul className="fd-rows">
            {rows.map((r, i) => {
              const b = tried ? bad(r) : {};
              const isDup = dup.has(r.key);
              return (
                <li key={r.key} className="fd-row">
                  <span className="fd-no" aria-hidden="true">{i + 1}</span>

                    <div className={`fd-fields${withSeverity ? "" : " nosev"}`}>
                    <div className="fd-area">
                      <label className="fi-l" htmlFor={`fd-area-${r.key}`}>Defect area</label>
                      <Sel id={`fd-area-${r.key}`} value={r.areaKey} bad={b.area} disabled={list.loading || !!list.error} onChange={(e) => upd(r.key, { areaKey: e.target.value, defectId: "" })}>
                        <option value="">Select area</option>
                        {areas.map((a) => (
                          <option key={a.key} value={a.key}>
                            {a.name}
                          </option>
                        ))}
                      </Sel>
                    </div>

                    <div className="fd-defect">
                      <label className="fi-l" htmlFor={`fd-defect-${r.key}`}>Defect</label>
                      <Sel id={`fd-defect-${r.key}`} value={r.defectId} bad={b.defect || isDup} disabled={!r.areaKey} onChange={(e) => upd(r.key, { defectId: e.target.value })}>
                        <option value="">{r.areaKey ? "Select defect" : "Select area first"}</option>
                        {defectsOf(r.areaKey).map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </Sel>
                    </div>

                    <div className="fd-qty">
                      <label className="fi-l" htmlFor={`fd-qty-${r.key}`}>Qty</label>
                      <input id={`fd-qty-${r.key}`} className={`fi-in num${b.qty ? " bad" : ""}`} inputMode="numeric" placeholder="0" value={r.qty} onChange={(e) => upd(r.key, { qty: digits(e.target.value) })} />
                    </div>

                    {withSeverity && (
                    <div className="fd-sev">
                      <span className="fi-l" id={`fd-sev-${r.key}`}>Severity</span>
                      <div className={`fd-seg${b.sev ? " bad" : ""}`} role="group" aria-labelledby={`fd-sev-${r.key}`}>
                        {SEVERITIES.map((s) => (
                          <button
                            key={s.value}
                            type="button"
                            className={`fd-s ${s.value.toLowerCase()}${r.severity === s.value ? " on" : ""}`}
                            aria-pressed={r.severity === s.value}
                            onClick={() => upd(r.key, { severity: s.value })}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    )}

                    {isDup && (
                        <p className="fd-dup" role="alert">
                            {withSeverity ? "Same defect and severity is already listed." : "This defect is already listed."}
                        </p>
                    )}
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

          <button type="button" className="fi-add fd-add" onClick={add} disabled={list.loading || !!list.error}>
            + Add Defect
          </button>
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