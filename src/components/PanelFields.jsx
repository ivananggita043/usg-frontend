import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PANELS, sumPanels } from "../config/cuttingProcesses.js";
import "./PanelFields.css";

/* Panel Checked (khusus Cutting dan Fuse).
   Di form hanya ringkasan; "Add / edit panels" membuka halaman penuh:
   pilih panel -> isi jumlah di-check -> ketuk jenis defect untuk menghitung.
   value:   { FRONT: "10" }                          jumlah di-check
   defects: { FRONT: "2" }                           jumlah defect (otomatis dari jenis)
   ptypes:  { FRONT: { ids: [7, 9], qty: { 7: "1", 9: "1" } } }
   types:   [{ id, name }]                           pilihan jenis defect */
const digits = (v) => v.replace(/\D/g, "");
const total = (t) =>
  (t?.ids ?? []).reduce((n, id) => n + (Number(t.qty?.[id]) || 0), 0);

function Stepper({ value, onChange, disabled, label, onZero }) {
  const n = Number(value) || 0;
  const step = (d) => {
    const next = n + d;
    if (next <= 0) return onZero ? onZero() : onChange("0");
    onChange(String(next));
  };
  return (
    <div className="pnl-step">
      <button type="button" disabled={disabled} aria-label={`Decrease ${label}`} onClick={() => step(-1)}>
        −
      </button>
      <input
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        placeholder="0"
        value={value ?? ""}
        disabled={disabled}
        onChange={(e) => onChange(digits(e.target.value))}
        onBlur={() => onZero && !(Number(value) > 0) && onZero()}
      />
      <button type="button" disabled={disabled} aria-label={`Increase ${label}`} onClick={() => step(1)}>
        +
      </button>
    </div>
  );
}

export default function PanelFields({
  value = {},
  defects = {},
  ptypes = {},
  types = [],
  onChange,
  disabled = false,
  checkedOnly = false, // hanya jumlah di-check (defect diatur di luar)
}) {
  const [sheet, setSheet] = useState(false);
  const [cur, setCur] = useState(PANELS[0]);
  // isi saat halaman dibuka; tombol Back mengembalikan ke sini
  const snap = useRef(null);

  const hasData = (p) =>
    Number(value[p]) > 0 || (!checkedOnly && Number(defects[p]) > 0);
  const used = PANELS.filter(hasData);
  const checked = sumPanels(value);
  const bad = sumPanels(defects);

  // kunci scroll halaman di belakang saat halaman panel terbuka
  useEffect(() => {
    if (!sheet) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [sheet]);

  const openAt = (p) => {
    snap.current = { value, defects, ptypes };
    setCur(p);
    setSheet(true);
  };

  const setChecked = (p, v) => onChange({ ...value, [p]: v }, defects, ptypes);
  const typesOf = (p) => ptypes[p] ?? { ids: [], qty: {} };

  // jumlah defect panel = jumlah semua jenis
  const setTypes = (p, t) => {
    const sum = total(t);
    onChange(value, { ...defects, [p]: sum > 0 ? String(sum) : "" }, { ...ptypes, [p]: t });
  };
  const setQty = (p, id, v) => {
    const t = typesOf(p);
    setTypes(p, {
      ids: t.ids.includes(id) ? t.ids : [...t.ids, id],
      qty: { ...t.qty, [id]: v },
    });
  };
  const dropType = (p, id) => {
    const t = typesOf(p);
    const { [id]: _x, ...qty } = t.qty;
    setTypes(p, { ids: t.ids.filter((x) => x !== id), qty });
  };
  const clearPanel = (p) => {
    const { [p]: _a, ...v } = value;
    const { [p]: _b, ...d } = defects;
    const { [p]: _c, ...t } = ptypes;
    onChange(v, d, t);
  };

  // Back: batalkan perubahan sejak halaman dibuka
  const goBack = () => {
    const s = snap.current;
    if (s) onChange(s.value, s.defects, s.ptypes);
    setSheet(false);
  };

  const nameOf = (id) => types.find((x) => String(x.id) === String(id))?.name ?? "Defect";

  const c = Number(value[cur]) || 0;
  const d = Number(defects[cur]) || 0;
  const t = typesOf(cur);
  const over = d > c;

  const editor = (
    <div className="pnl-sheet" role="dialog" aria-modal="true" aria-label="Panel checked">
      <header className="pnl-sh-top">
        <strong>Panels</strong>
        <span>
          {checked} checked{checkedOnly ? "" : ` · ${bad} defect`}
        </span>
      </header>

      <nav className="pnl-sh-tabs" aria-label="Panels">
        {PANELS.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={cur === p}
            className={`${cur === p ? "cur" : ""} ${hasData(p) ? "has" : ""}`}
            onClick={() => setCur(p)}
          >
            {p}
            {!checkedOnly && Number(defects[p]) > 0 ? ` (${defects[p]})` : ""}
          </button>
        ))}
      </nav>

      <div className="pnl-sh-body">
        <div className="pnl-card" key={cur}>
          <div className="pnl-head">
            <strong>{cur}</strong>
            {hasData(cur) && (
              <button type="button" className="pnl-x" disabled={disabled} onClick={() => clearPanel(cur)}>
                Clear
              </button>
            )}
          </div>

          <span className="pnl-lab">Checked (pcs)</span>
          <Stepper
            value={value[cur]}
            label={`${cur} checked`}
            disabled={disabled}
            onChange={(v) => setChecked(cur, v)}
          />

          {checkedOnly ? (
            <p className="pnl-note">
              Defect types are set for the whole style in the Edit form.
            </p>
          ) : (
            <>
          <span className="pnl-lab">
            Defects in {cur}: {d}
            <small> · tap a type to count it</small>
          </span>
          {t.ids.length > 0 && (
            <div className="pnl-act">
              {types
                .filter((ty) => t.ids.includes(ty.id))
                .map((ty) => (
                  <div key={ty.id} className="pnl-ty on">
                    <span>{ty.name}</span>
                    <Stepper
                      value={t.qty?.[ty.id]}
                      label={`${ty.name} in ${cur}`}
                      disabled={disabled}
                      onChange={(v) => setQty(cur, ty.id, v)}
                      onZero={() => dropType(cur, ty.id)}
                    />
                  </div>
                ))}
            </div>
          )}
          <div className="pnl-types">
            {types
              .filter((ty) => !t.ids.includes(ty.id))
              .map((ty) => (
                <button
                  key={ty.id}
                  type="button"
                  className="pnl-ty"
                  disabled={disabled}
                  onClick={() => setQty(cur, ty.id, "1")}
                >
                  <span>{ty.name}</span>
                </button>
              ))}
          </div>

          {over && <em>Defect is greater than checked.</em>}
          {d > 0 && t.ids.length === 0 && <em>Tap the defect types found in this panel.</em>}
            </>
          )}
        </div>
      </div>

      <footer className="pnl-sh-foot">
        <button type="button" className="pnl-back" onClick={goBack}>
          Back
        </button>
        <button type="button" className="pnl-done" onClick={() => setSheet(false)}>
          Done
        </button>
      </footer>
    </div>
  );

  return (
    <div className="pnl" role="group" aria-label="Panel checked">
      <p className="pnl-cap">
        Panel Checked
        <small>
          {checked > 0
            ? `${checked} checked${checkedOnly ? "" : ` \u00b7 ${bad} defect`}`
            : "required"}
        </small>
      </p>

      {used.length > 0 && (
        <ul className="pnl-sum">
          {used.map((p) => {
            const t2 = typesOf(p);
            const names = t2.ids.map((id) => `${nameOf(id)} ${t2.qty?.[id] || 0}`).join(", ");
            return (
              <li key={p}>
                <button type="button" disabled={disabled} onClick={() => openAt(p)}>
                  <strong>{p}</strong>
                  <span>
                    {Number(value[p]) || 0} checked
                    {checkedOnly
                      ? ""
                      : ` · ${Number(defects[p]) || 0} defect${names ? ` (${names})` : ""}`}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <button
        type="button"
        className="pnl-open"
        disabled={disabled}
        onClick={() => openAt(used[0] ?? PANELS[0])}
      >
        {used.length > 0 ? "Add / edit panels" : "Add panels"}
      </button>

      {sheet && createPortal(editor, document.body)}
    </div>
  );
}
