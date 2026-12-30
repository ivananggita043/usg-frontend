import { useEffect, useMemo, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import { fetchInlineAccessories } from "../api/inlineLookup.js";
import { downloadInlineExcel } from "../api/inlineInspection.js";
import "./FinalInspection.css";
import "./InlineDetail.css";

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const dateText = (iso) => {
  if (!iso) return "–";
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return m ? `${d} ${MONTHS[m - 1]} ${y}` : "–";
};
// waktu server (UTC) -> tanggal WIB
const dateOfInstant = (t) =>
  t ? dateText(new Date(t).toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" })) : "–";
const num = (n) => Number(n ?? 0).toLocaleString("en-US");

const RESULT = {
  PASS: { label: "PASS", tone: "release" },
  REJECT: { label: "REJECT", tone: "reject" },
};
const PURPOSE = { INLINE_SEWING: "INLINE SEWING", INLINE_FINISHING: "INLINE FINISHING" };
const STAGES = [
  ["cutting", "Cutting"],
  ["loading", "Loading"],
  ["sewing", "Sewing"],
  ["transfer", "Transfer"],
  ["polybag", "Polybag"],
];
const ACC_PREVIEW = 2;
const DEF_PREVIEW = 3;

// data = InlineInspectionResponse dari backend (POST atau GET /final/inline-inspections/{id})
export default function InlineDetail({ data, onBack, canManage = false, onEdit, onDelete }) {
  const [accTotal, setAccTotal] = useState(null); // jumlah semua aksesori, untuk "not filled"
  const [moreAcc, setMoreAcc] = useState(false);
  const [moreDef, setMoreDef] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchInlineAccessories(ctrl.signal)
      .then((l) => setAccTotal(l.length))
      .catch(() => {});
    return () => ctrl.abort();
  }, []);

  const code = String(data.id ?? "").replace(/-/g, "").slice(0, 5).toUpperCase();

  const accessories = data.accessories ?? [];
  const okCount = accessories.filter((a) => a.status === "V").length;
  const noCount = accessories.filter((a) => a.status === "X").length;
  const notFilled = accTotal == null ? null : Math.max(0, accTotal - accessories.length);
  const accShown = moreAcc ? accessories : accessories.slice(0, ACC_PREVIEW);

  const defects = useMemo(() => data.workmanshipComments ?? [], [data]);
  const totalDefect = defects.reduce((s, d) => s + (d.quantity ?? 0), 0);
  const defShown = moreDef ? defects : defects.slice(0, DEF_PREVIEW);

  const status = data.productionStatus ?? {};
  const result = RESULT[data.inspectionResult] ?? { label: "NO RESULT", tone: "none" };

  const excel = async () => {
    setBusy(true);
    setError("");
    try {
      await downloadInlineExcel(data.id);
    } catch (e) {
      setError(e?.message || "Could not download the Excel file.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      await onDelete?.(data);
    } catch (e) {
      setError(e?.message || "Could not delete this inspection.");
      setConfirmDel(false);
      setBusy(false);
    }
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
        <h1 className="fi-title">
          Final Inspection · <b>INLINE #{code}</b>
        </h1>
      </header>

      <div className="fi-body">
        {error && (
          <p className="fi-error" role="alert">
            {error}
          </p>
        )}

        {/* ---------- hasil ---------- */}
        <section className={`iv-banner ${result.tone}`} aria-label="Result">
          <svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true">
            <circle cx="19" cy="19" r="19" fill="currentColor" />
            {result.tone === "reject" ? (
              <path d="M12 12l14 14M26 12 12 26" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
            ) : result.tone === "none" ? (
              <path d="M11 19h16" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
            ) : (
              <path d="M10.5 19.5l5.5 5.5 11.5-12" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            )}
          </svg>
          <div>
            <p className="iv-result">{result.label}</p>
            <p className="iv-by">
              Submitted on {dateOfInstant(data.createdAt)}
              {data.inspector ? ` by ${data.inspector}` : ""}
            </p>
          </div>
        </section>

        <div className="iv-cols">
          {/* ---------- Summary ---------- */}
          <section className="fi-card iv-card" aria-labelledby="iv-sum">
            <h2 id="iv-sum" className="fi-h">Summary</h2>
            <dl className="iv-kv">
              <div><dt>Purpose</dt><dd>{PURPOSE[data.purpose] ?? "–"}</dd></div>
              <div><dt>Inspection ID</dt><dd>{code || "–"}</dd></div>
            </dl>
            <div className="iv-tiles two">
              <div className="iv-tile gray"><strong>{num(data.totalQtyInspect)}</strong><span>Total Inspect</span></div>
              <div className="iv-tile red"><strong>{num(totalDefect)}</strong><span>Total Defect</span></div>
            </div>
          </section>

          {/* ---------- Inspection Information ---------- */}
          <section className="fi-card iv-card" aria-labelledby="iv-info">
            <h2 id="iv-info" className="fi-h">Inspection Information</h2>
            <dl className="iv-kv">
              <div><dt>Date</dt><dd>{dateText(data.inspectionDate)}</dd></div>
              <div><dt>Line</dt><dd>{data.lineName || "–"}</dd></div>
              <div><dt>Buyer</dt><dd>{data.buyerName || "–"}</dd></div>
              <div><dt>Style</dt><dd>{data.styleCode || "–"}</dd></div>
              <div><dt>Color</dt><dd>{data.colorName || "–"}</dd></div>
              <div><dt>Qty order</dt><dd>{num(data.qtyOrder)}</dd></div>
              <div><dt>Special process</dt><dd>{data.specialProcess || "–"}</dd></div>
              <div><dt>Content fabric</dt><dd>{data.contentFabric || "–"}</dd></div>
              <div className="wide"><dt>Qty inspect</dt><dd>{num(data.totalQtyInspect)}</dd></div>
            </dl>
          </section>

          {/* ---------- Production Status ---------- */}
          <section className="fi-card iv-card" aria-labelledby="iv-prod">
            <h2 id="iv-prod" className="fi-h">Production Status</h2>
            <table className="iv-table">
              <thead>
                <tr>
                  <th scope="col" className="n"><span className="sr">No.</span></th>
                  <th scope="col">Section</th>
                  <th scope="col" className="r">Qty</th>
                </tr>
              </thead>
              <tbody>
                {STAGES.map(([k, label], i) => (
                  <tr key={k}>
                    <td className="n">{i + 1}</td>
                    <td>{label}</td>
                    <td className="r">{num(status[k])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* ---------- Accessory ---------- */}
          <section className="fi-card iv-card" aria-labelledby="iv-acc">
            <h2 id="iv-acc" className="fi-h">Accessory</h2>
            <div className="iv-tiles">
              <div className="iv-tile green"><strong>{num(okCount)}</strong><span>YES (V)</span></div>
              <div className="iv-tile orange"><strong>{num(noCount)}</strong><span>No (X)</span></div>
              <div className="iv-tile gray"><strong>{notFilled ?? "–"}</strong><span>not filled</span></div>
            </div>
            {accessories.length === 0 ? (
              <p className="fi-hint">No accessories were checked.</p>
            ) : (
              <ul className="iv-acc">
                {accShown.map((a, i) => (
                  <li key={a.accessoryId ?? i}>
                    <span className="nm">{a.accessoryName}</span>
                    <span className={`iv-mark ${a.status === "V" ? "v" : "x"}`} aria-label={a.status === "V" ? "Yes" : "No"}>
                      {a.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {accessories.length > ACC_PREVIEW && (
              <button type="button" className="iv-more" aria-expanded={moreAcc} onClick={() => setMoreAcc((v) => !v)}>
                {moreAcc ? "Show fewer accessories" : "View more accessories"}
              </button>
            )}
          </section>

          {/* ---------- Defect ---------- */}
          <section className="fi-card iv-card" aria-labelledby="iv-def">
            <h2 id="iv-def" className="fi-h">Defect</h2>
            {defects.length === 0 ? (
              <p className="fi-hint">No defects recorded.</p>
            ) : (
              <ol className="iv-def">
                {defShown.map((d, i) => (
                  <li key={d.defectTypeId ?? i}>
                    <span className="no" aria-hidden="true">{i + 1}</span>

                    <div className="tx">
                      <b className="nm">{d.defectName}</b>
                      <span className="ar">
                        <small>Area</small>
                        {d.defectAreaName || "No area"}
                      </span>
                    </div>

                    <span className="qt">Qty <b>{num(d.quantity)}</b></span>
                  </li>
                ))}
              </ol>
            )}
            {defects.length > DEF_PREVIEW && (
              <button type="button" className="iv-more" aria-expanded={moreDef} onClick={() => setMoreDef((v) => !v)}>
                {moreDef ? "Show fewer defects" : "View more defects"}
              </button>
            )}
          </section>

          {/* ---------- Additional Comment ---------- */}
          <section className="fi-card iv-card" aria-labelledby="iv-com">
            <h2 id="iv-com" className="fi-h">Additional Comment</h2>
            <p className="iv-text">{data.additionalComment || "No comment."}</p>
          </section>

          {/* ---------- Signature ---------- */}
          <section className="fi-card iv-card" aria-labelledby="iv-sig">
            <h2 id="iv-sig" className="fi-h">Signature</h2>
            <dl className="iv-kv">
              <div className="wide"><dt>Inspected by</dt><dd>{data.inspector || "–"}</dd></div>
            </dl>
          </section>
        </div>

        <div className="fi-actions">
          <button type="button" className="fi-btn primary" onClick={excel} disabled={busy}>
            {busy ? "Preparing file…" : "Generate Excel"}
          </button>
        </div>

        {canManage && (
          <div className="fi-actions iv-manage">
            <button type="button" className="fi-btn danger" onClick={() => setConfirmDel(true)} disabled={busy}>
              Delete
            </button>
            <button type="button" className="fi-btn edit" onClick={() => onEdit?.(data)} disabled={busy}>
              Edit
            </button>
          </div>
        )}
      </div>

      {confirmDel && (
        <div className="fv-modal" role="presentation">
          <div className="fv-dialog" role="alertdialog" aria-modal="true" aria-labelledby="iv-del-t" aria-describedby="iv-del-d">
            <h2 id="iv-del-t">Delete this inspection?</h2>
            <p id="iv-del-d">
              INL-{code} will be permanently deleted. This cannot be undone.
            </p>
            <div className="fv-dialog-actions">
              <button type="button" className="fi-btn" onClick={() => setConfirmDel(false)} disabled={busy}>
                Cancel
              </button>
              <button type="button" className="fi-btn danger solid" onClick={remove} disabled={busy}>
                {busy ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}