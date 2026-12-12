import { useEffect, useMemo, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import { fetchFinalAccessories } from "../api/finalLookup.js";
import { downloadFinalExcel } from "../api/finalInspection.js";
import "./FinalInspection.css";
import "./FinalDetail.css";

const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const dateText = (iso) => {
  if (!iso) return "–";
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return m ? `${d} ${MONTHS[m - 1]} ${y}` : "–";
};
const num = (n) => Number(n ?? 0).toLocaleString("en-US");
const aqlText = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(n < 1 ? 2 : 1) : "–";
};
const RESULT = {
  SHIPMENT_RELEASE: { label: "SHIPMENT RELEASE", tone: "release" },
  SHIPMENT_REJECT: { label: "SHIPMENT REJECT", tone: "reject" },
};
const ACC_PREVIEW = 2;
const DEF_PREVIEW = 3;

// data = FinalInspectionResponse dari backend (POST /final/inspections atau GET /final/inspections/{id})
export default function FinalDetail({ data, onBack }) {
  const [accTotal, setAccTotal] = useState(null); // jumlah semua aksesori, untuk "not filled"
  const [moreAcc, setMoreAcc] = useState(false);
  const [moreDef, setMoreDef] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const ctrl = new AbortController();
    fetchFinalAccessories(ctrl.signal)
      .then((l) => setAccTotal(l.length))
      .catch(() => {});
    return () => ctrl.abort();
  }, []);

  const colors = useMemo(() => {
    const fromStyles = (data.styles ?? []).flatMap((s) => s.colors ?? []);
    return fromStyles.length ? fromStyles : (data.colors ?? []);
  }, [data]);
  const totalOrder = colors.reduce((s, c) => s + (c.qtyOrder ?? 0), 0);
  const totalReady = colors.reduce((s, c) => s + (c.qtyReady ?? 0), 0);

  const accessories = data.accessories ?? [];
  const okCount = accessories.filter((a) => a.status === "V").length;
  const noCount = accessories.filter((a) => a.status === "X").length;
  const notFilled = accTotal == null ? null : Math.max(0, accTotal - accessories.length);
  const accShown = moreAcc ? accessories : accessories.slice(0, ACC_PREVIEW);

  // satu baris per defect: kolom Major dan Minor digabung
  const defectRows = useMemo(() => {
    const m = new Map();
    (data.defects ?? []).forEach((d) => {
      const k = d.defectTypeId ?? d.defectName;
      const r = m.get(k) ?? { area: d.defectAreaName || "–", name: d.defectName, major: 0, minor: 0 };
      if (d.severity === "MAJOR") r.major += d.quantity ?? 0;
      else r.minor += d.quantity ?? 0;
      m.set(k, r);
    });
    return [...m.values()];
  }, [data.defects]);
  const defShown = moreDef ? defectRows : defectRows.slice(0, DEF_PREVIEW);

  const result = RESULT[data.inspectionResult] ?? { label: "RESULT NOT AVAILABLE", tone: "none" };

  const excel = async () => {
    setBusy(true);
    setError("");
    try {
      await downloadFinalExcel(data.id, data.poNumber);
    } catch (e) {
      setError(e?.message || "Could not download the Excel file.");
    } finally {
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
          Final Inspection · <b>PO {data.poNumber || "–"}</b>
        </h1>
      </header>

      <div className="fi-body">
        {error && (
          <p className="fi-error" role="alert">
            {error}
          </p>
        )}

        {/* ---------- hasil ---------- */}
        <section className={`fv-banner ${result.tone}`} aria-label="Result">
          <svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true">
            <circle cx="19" cy="19" r="19" fill="currentColor" />
            {result.tone === "reject" ? (
              <path d="M12 12l14 14M26 12 12 26" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
            ) : (
              <path d="M10.5 19.5l5.5 5.5 11.5-12" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            )}
          </svg>
          <div>
            <p className="fv-result">{result.label}</p>
            <p className="fv-by">
              Submitted on {dateText(data.createdAt || data.inspectionDate)}
              {data.inspectedBy ? ` by ${data.inspectedBy}` : ""}
            </p>
          </div>
        </section>

        <div className="fv-cols">
          {/* ---------- Summary ---------- */}
          <section className="fi-card fv-card" aria-labelledby="fv-sum">
            <h2 id="fv-sum" className="fi-h">Summary</h2>
            <dl className="fv-kv">
              <div><dt>Purpose</dt><dd>{data.purposeLabel || "–"}</dd></div>
              <div><dt>AQL level</dt><dd>{aqlText(data.aqlLevel)}</dd></div>
              <div className="wide"><dt>PO</dt><dd>{data.poNumber || "–"}</dd></div>
            </dl>
            <div className="fv-tiles">
              <div className="fv-tile gray"><strong>{num(data.totalInspected)}</strong><span>Total Inspect</span></div>
              <div className="fv-tile red"><strong>{num(data.totalMajor)}</strong><span>Total Major</span></div>
              <div className="fv-tile orange"><strong>{num(data.totalMinor)}</strong><span>Total Minor</span></div>
            </div>
          </section>

          {/* ---------- Inspection Information ---------- */}
          <section className="fi-card fv-card" aria-labelledby="fv-info">
            <h2 id="fv-info" className="fi-h">Inspection Information</h2>
            <dl className="fv-kv">
              <div className="date"><dt>Date</dt><dd>{dateText(data.inspectionDate)}</dd></div>
              <div className="date"><dt>Delivery</dt><dd>{dateText(data.deliveryDate)}</dd></div>
              <div><dt>Buyer</dt><dd>{data.buyerName || "–"}</dd></div>
              <div><dt>Style</dt><dd>{data.styleCode || "–"}</dd></div>
              <div className="wide"><dt>Content fabric</dt><dd>{data.contentFabric || "–"}</dd></div>
              <div><dt>Ready qty</dt><dd>{num(totalReady)}</dd></div>
              <div><dt>Sampling code</dt><dd>{data.samplingCodeLetter || "–"}</dd></div>
              <div><dt>Sample size</dt><dd>{data.samplingSampleSize ?? "–"}</dd></div>
              <div><dt>Carton sampling</dt><dd>{data.cartonSampling ?? "–"}</dd></div>
              <div><dt>Accept / Reject</dt><dd>{data.acceptanceNumber ?? "–"} / {data.rejectionNumber ?? "–"}</dd></div>
            </dl>
          </section>

          {/* ---------- Order Details ---------- */}
          <section className="fi-card fv-card" aria-labelledby="fv-order">
            <h2 id="fv-order" className="fi-h">Order Details</h2>
            <table className="fv-table">
              <thead>
                <tr>
                  <th scope="col" className="n"><span className="sr">No.</span></th>
                  <th scope="col">Color</th>
                  <th scope="col" className="r">Qty order</th>
                  <th scope="col" className="r">Qty ready</th>
                </tr>
              </thead>
              <tbody>
                {colors.map((c, i) => (
                  <tr key={c.id ?? c.styleColorId ?? i}>
                    <td className="n">{i + 1}</td>
                    <td>{c.colorName}</td>
                    <td className="r">{num(c.qtyOrder)}</td>
                    <td className="r">{num(c.qtyReady)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2}>Total</th>
                  <td className="r">{num(totalOrder)}</td>
                  <td className="r">{num(totalReady)}</td>
                </tr>
              </tfoot>
            </table>
          </section>

          {/* ---------- Accessory ---------- */}
          <section className="fi-card fv-card" aria-labelledby="fv-acc">
            <h2 id="fv-acc" className="fi-h">Accessory</h2>
            <div className="fv-tiles">
              <div className="fv-tile green"><strong>{num(okCount)}</strong><span>YES (V)</span></div>
              <div className="fv-tile orange"><strong>{num(noCount)}</strong><span>No (X)</span></div>
              <div className="fv-tile gray"><strong>{notFilled ?? "–"}</strong><span>not filled</span></div>
            </div>
            {accessories.length === 0 ? (
              <p className="fi-hint">No accessories were checked.</p>
            ) : (
              <ul className="fv-acc">
                {accShown.map((a, i) => (
                  <li key={a.id ?? a.accessoryId ?? i}>
                    <span className="nm">{a.accessoryName}</span>
                    <span className={`fv-mark ${a.status === "V" ? "v" : "x"}`} aria-label={a.status === "V" ? "Yes" : "No"}>
                      {a.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {accessories.length > ACC_PREVIEW && (
              <button type="button" className="fv-more" aria-expanded={moreAcc} onClick={() => setMoreAcc((v) => !v)}>
                {moreAcc ? "Show fewer accessories" : "View more accessories"}
              </button>
            )}
          </section>

          {/* ---------- Defect ---------- */}
          <section className="fi-card fv-card" aria-labelledby="fv-def">
            <h2 id="fv-def" className="fi-h">Defect</h2>
            {defectRows.length === 0 ? (
              <p className="fi-hint">No defects recorded.</p>
            ) : (
              <table className="fv-table">
                <thead>
                  <tr>
                    <th scope="col" className="n"><span className="sr">No.</span></th>
                    <th scope="col">Area</th>
                    <th scope="col">Type</th>
                    <th scope="col" className="r">Major</th>
                    <th scope="col" className="r">Minor</th>
                  </tr>
                </thead>
                <tbody>
                  {defShown.map((d, i) => (
                    <tr key={`${d.name}-${i}`}>
                      <td className="n">{i + 1}</td>
                      <td>{d.area}</td>
                      <td>{d.name}</td>
                      <td className="r">{d.major}</td>
                      <td className="r">{d.minor}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {defectRows.length > DEF_PREVIEW && (
              <button type="button" className="fv-more" aria-expanded={moreDef} onClick={() => setMoreDef((v) => !v)}>
                {moreDef ? "Show fewer defects" : "View more defects"}
              </button>
            )}
          </section>

          {/* ---------- Additional Comment ---------- */}
          <section className="fi-card fv-card" aria-labelledby="fv-com">
            <h2 id="fv-com" className="fi-h">Additional Comment</h2>
            <p className="fv-text">{data.additionalComment || "No comment."}</p>
          </section>

          {/* ---------- Signature ---------- */}
          <section className="fi-card fv-card" aria-labelledby="fv-sig">
            <h2 id="fv-sig" className="fi-h">Signature</h2>
            <dl className="fv-kv">
              <div className="wide"><dt>Inspected by</dt><dd>{data.inspectedBy || "–"}</dd></div>
            </dl>
          </section>
        </div>

        <div className="fi-actions">
          <button type="button" className="fi-btn primary" onClick={excel} disabled={busy}>
            {busy ? "Preparing file…" : "Generate Excel"}
          </button>
        </div>
      </div>
    </main>
  );
}