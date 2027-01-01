import { createPortal } from "react-dom";
import { useEffect, useMemo, useState } from "react";
import "./DetailTheme.css";
import "./CuttingDetail.css";
import { itemDefects } from "../api/cutting.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];
const pad = (n) => String(n).padStart(2, "0");
const dateText = (ts) => {
  const d = new Date(ts);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
const timeText = (ts) => {
  const d = new Date(ts);
  const wib = d.getTimezoneOffset() === -420 ? " WIB" : "";
  return `${pad(d.getHours())}.${pad(d.getMinutes())}.${pad(d.getSeconds())}${wib}`;
};
const fmt = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 });
const level = (r) => (r <= 5 ? "good" : r <= 10 ? "warn" : "bad");

export default function CuttingDetail({
  item,
  canEdit = true,
  canDelete = false,
  onBack,
  onEdit,
  onDelete,
  onSaveNotes,
}) {
  const c = item;
  const items = c.raw.items ?? [];
  const [busy, setBusy] = useState(false);

  // halaman di belakang tidak ikut ter-scroll
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  // tombol Escape menutup pop up (kecuali lembar edit sedang terbuka)
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape" && !busy && !document.querySelector(".hs-overlay")) onBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onBack]);

  const inspect = items.reduce((s, i) => s + (i.quantityInspect || 0), 0);
  const defects = items.reduce((s, i) => s + (i.quantityDefect || 0), 0);
  const rate = inspect ? (defects / inspect) * 100 : 0;
  const lv = level(rate);

  // defect digabung per nama defect
  const types = useMemo(() => {
    const m = new Map();
    items.forEach((i) => {
      if (!(i.quantityDefect > 0)) return;
      itemDefects(i).forEach((d) => {
        m.set(d.name, (m.get(d.name) ?? 0) + d.quantity);
      });
    });
    return [...m.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  }, [items]);

  const rows = [
    ["Date", dateText(c.ts)],
    ["Time", timeText(c.ts)],
    ["Line", c.raw.lineName || "-"],
    ["Submitted by", c.raw.submittedByName || "-"],
  ];

  /* ---------- catatan ---------- */
  const comment = c.raw.comment ?? "";
  const [editNote, setEditNote] = useState(false);
  const [note, setNote] = useState("");
  const [noteErr, setNoteErr] = useState("");

  const saveNote = async () => {
    setBusy(true);
    setNoteErr("");
    try {
      await onSaveNotes(c, note.trim());
      setEditNote(false);
    } catch (e) {
      setNoteErr(e?.message || "Failed to save notes. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  /* ---------- hapus ---------- */
  const [confirmDel, setConfirmDel] = useState(false);
  const [delErr, setDelErr] = useState("");
  const doDelete = async () => {
    setBusy(true);
    setDelErr("");
    try {
      await onDelete(c);
    } catch (e) {
      setDelErr(e?.message || "Failed to delete. Please try again.");
      setBusy(false);
    }
  };

  const pencil = (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );

  return createPortal(
    <div className="cdt-overlay" onClick={busy || editNote ? undefined : onBack}>
      <div
        className="cdt-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Result Detail"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="cdt-head">
          <div className="cdt-titlebox">
            <h1 className="cdt-title">Result Detail</h1>
            <p className="cdt-sub">
              {c.id} · {c.process}
              {c.edited && <span className="cdt-edited">Edited</span>}
            </p>
          </div>
          {/* <div className="cdt-badges">
            <span className={`cdt-pill ${defects > 0 ? "bad" : "good"}`}>{defects > 0 ? "Defect" : "Pass"}</span>
          </div> */}
          <button type="button" className="cdt-close" aria-label="Close" onClick={onBack} disabled={busy} autoFocus>
            ×
          </button>
        </header>

        <div className="cdt-body">
          <div className="idt-stats">
            <div className="idt-stat bad">
              <strong className="bad">{fmt(defects)}</strong>
              <span>Defect Found</span>
            </div>
            <div className={`idt-stat ${lv}`}>
              <strong className={lv}>{fmt(rate)}%</strong>
              <span>% Defect</span>
            </div>
            <div className="idt-stat ink">
              <strong className="ink">{fmt(inspect)}</strong>
              <span>QTY Inspect</span>
            </div>
            <div className="idt-stat good">
              <strong className="good">{fmt(Math.max(0, inspect - defects))}</strong>
              <span>Good QC</span>
            </div>
          </div>

          <section className="cdt-card" aria-label="Inspection Information">
            <div className="cdt-section-heading">
              <h2>Inspection Information</h2>
            </div>

            <dl className="idt-info">
              {rows.map(([k, v]) => (
                <div key={k} className="idt-row">
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="idt-card cdt-card" aria-label="Styles">
            <h2>Styles checked</h2>
            <ul className="cdt-styles">
              {items.map((i, n) => {
                const q = i.quantityInspect || 0;
                const d = i.quantityDefect || 0;
                return (
                  <li key={i.id ?? n} className={`cdt-style ${d > 0 ? "bad" : "good"}`}>
                    <div className="cdt-style-top">
                      <p className="cdt-style-name">{i.buyerName} / {i.styleCode}</p>
                    </div>
                    <dl className="cdt-facts">
                      <div><dt>LOT</dt><dd>{i.lot || "-"}</dd></div>
                      <div><dt>Operator</dt><dd>{i.operatorName || "-"}</dd></div>
                      <div><dt>QTY Inspect</dt><dd>{fmt(q)}</dd></div>
                      <div><dt>QTY Defect</dt><dd className={d > 0 ? "bad" : ""}>{fmt(d)}</dd></div>
                      <div><dt>Good QC</dt><dd>{fmt(Math.max(0, q - d))}</dd></div>
                      {d > 0 && itemDefects(i).length ? <div className="full"><dt>Defect type</dt><dd>{itemDefects(i).map((x) => x.name).join(", ")}</dd></div> : null}
                      {(i.panels ?? []).length > 0 ? (
                        <div className="full">
                          <dt>Panel checked</dt>
                          <dd>{i.panels
                            .map((p) =>
                              p.defectQuantity > 0
                                ? `${p.panel} ${p.quantity} (${p.defectQuantity} defect${(p.defects ?? []).length > 0
                                  ? `: ${p.defects
                                    .map((x) => `${x.defectTypeName || "Defect"} ${x.quantity}`)
                                    .join(", ")}`
                                  : ""
                                })`
                                : `${p.panel} ${p.quantity}`,
                            )
                            .join(" · ")}</dd>
                        </div>
                      ) : null}
                    </dl>
                  </li>
                );
              })}
            </ul>
          </section>

          {types.length > 1 && (
            <section className="idt-card cdt-card" aria-label="Defect types">
              <h2>Defect types</h2>
              <ul className="cdt-types">
                {types.map((t) => (
                  <li key={t.name}>
                    <div className="cdt-type-row">
                      <span>{t.name}</span>
                      <b>{t.count}</b>
                    </div>
                    <span className="cdt-bar"><i style={{ width: `${(t.count / types[0].count) * 100}%` }} /></span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="idt-card cdt-card" aria-label="Notes">
            <div className="idt-cardhead">
              <h2>Notes</h2>
              {!editNote && canEdit && (
                <button
                  type="button"
                  className="cdt-note-edit"
                  aria-label="Edit notes"
                  title="Edit notes"
                  onClick={() => {
                    setNote(comment);
                    setNoteErr("");
                    setEditNote(true);
                  }}
                >
                  {pencil}
                </button>
              )}
            </div>
            {editNote ? (
              <>
                <textarea className="idt-note" rows={4} value={note} maxLength={500}
                  aria-label="Notes" onChange={(e) => setNote(e.target.value)} />
                {noteErr && <p className="idt-err" role="alert">{noteErr}</p>}
                <div className="idt-noteact">
                  <button type="button" onClick={() => setEditNote(false)} disabled={busy}>Cancel</button>
                  <button type="button" className="yes" onClick={saveNote} disabled={busy}>
                    {busy ? "Saving…" : "Save"}
                  </button>
                </div>
              </>
            ) : (
              <p className={comment ? "idt-text" : "idt-muted"}>{comment || "No notes yet"}</p>
            )}
          </section>

          {(canEdit || canDelete) && (
            <div className="idt-actions">
              {canEdit && (
                <button type="button" className="idt-btn primary" onClick={() => onEdit(c)} disabled={busy}>
                  {pencil} Edit
                </button>
              )}
              {canDelete &&
                (!confirmDel ? (
                  <button type="button" className="idt-btn danger" onClick={() => setConfirmDel(true)} disabled={busy}>
                    Delete
                  </button>
                ) : (
                  <div className="idt-confirm" role="alertdialog" aria-label="Confirm delete">
                    <p>Delete <strong>{c.id}</strong>? This action cannot be undone.</p>
                    {delErr && <p className="idt-err" role="alert">{delErr}</p>}
                    <div>
                      <button type="button" onClick={() => setConfirmDel(false)} disabled={busy}>Cancel</button>
                      <button type="button" className="yes" onClick={doDelete} disabled={busy}>
                        {busy ? "Deleting…" : "Yes, delete"}
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}