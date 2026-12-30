import { useEffect, useMemo, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import MenuDrawer from "./MenuDrawer.jsx";
import { fetchFinalAccessories } from "../api/finalLookup.js";
import { downloadFinalExcel } from "../api/finalInspection.js";
import "./DashboardUser.css";
import "./FinalInspection.css";
import "./FinalDetail.css";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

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

const MENU = [
  { key: "home", label: "HOME", icon: "home" },
  { key: "history", label: "HISTORY", icon: "history" },
  { key: "attendance", label: "ATTENDANCE", icon: "attendance" },
  { key: "profile", label: "PROFILE", icon: "profile" },
];

const ACC_PREVIEW = 2;
const DEF_PREVIEW = 3;

function Card({ id, title, children }) {
  return (
    <section className="fi-card" aria-labelledby={id}>
      <h2 id={id} className="fi-h">{title}</h2>
      {children}
    </section>
  );
}

function Info({ items }) {
  return (
    <dl className="fv-kv">
      {items.map(([label, value, wide]) => (
        <div key={label} className={wide ? "wide" : ""}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Tiles({ items }) {
  return (
    <div className="fv-tiles">
      {items.map(([tone, value, label]) => (
        <div key={label} className={`fv-tile ${tone}`}>
          <strong>{value}</strong>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}

// data = FinalInspectionResponse dari backend
export default function FinalDetail({
  data,
  user = {},
  onNavigate,
  onLogout,
  canManage = false,
  onEdit,
  onDelete,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [page, setPage] = useState("history");

  const [accTotal, setAccTotal] = useState(null);
  const [moreAcc, setMoreAcc] = useState(false);
  const [moreDef, setMoreDef] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();

    fetchFinalAccessories(ctrl.signal)
      .then((l) => setAccTotal(l.length))
      .catch(() => { });

    return () => ctrl.abort();
  }, []);

  const colors = useMemo(() => {
    const fromStyles = (data.styles ?? []).flatMap(
      (s) => s.colors ?? []
    );

    return fromStyles.length ? fromStyles : (data.colors ?? []);
  }, [data]);

  const totalOrder = colors.reduce(
    (s, c) => s + (c.qtyOrder ?? 0),
    0
  );

  const totalReady = colors.reduce(
    (s, c) => s + (c.qtyReady ?? 0),
    0
  );

  const accessories = data.accessories ?? [];

  const okCount = accessories.filter(
    (a) => a.status === "V"
  ).length;

  const noCount = accessories.filter(
    (a) => a.status === "X"
  ).length;

  const notFilled =
    accTotal == null
      ? null
      : Math.max(0, accTotal - accessories.length);

  const accShown = moreAcc
    ? accessories
    : accessories.slice(0, ACC_PREVIEW);

  const defectRows = useMemo(() => {
    const m = new Map();

    (data.defects ?? []).forEach((d) => {
      const k = d.defectTypeId ?? d.defectName;

      const r = m.get(k) ?? {
        area: d.defectAreaName || "–",
        name: d.defectName,
        major: 0,
        minor: 0,
      };

      if (d.severity === "MAJOR") {
        r.major += d.quantity ?? 0;
      } else {
        r.minor += d.quantity ?? 0;
      }

      m.set(k, r);
    });

    return [...m.values()];
  }, [data.defects]);

  const defShown = moreDef
    ? defectRows
    : defectRows.slice(0, DEF_PREVIEW);

  const result = RESULT[data.inspectionResult] ?? {
    label: "RESULT NOT AVAILABLE",
    tone: "none",
  };

  const excel = async () => {
    setBusy(true);
    setError("");

    try {
      await downloadFinalExcel(data.id, data.poNumber);
    } catch (e) {
      setError(
        e?.message || "Could not download the Excel file."
      );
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

      <div className="fi-inner">
        <header className="dash-head fi-head">
          <div>
            <h1 className="dash-greeting">Final Inspection</h1>
            <p className="dash-area">
              PRE & FINAL QUALITY CONTROL
            </p>
          </div>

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
        </header>

        <div className="fi-body">
          {error && (
            <p className="fi-error" role="alert">
              {error}
            </p>
          )}

          <section
            className={`fv-banner ${result.tone}`}
            aria-label="Result"
          >
            <span className="fv-icon" aria-hidden="true">
              {result.tone === "reject"
                ? "✕"
                : result.tone === "release"
                  ? "✓"
                  : "?"}
            </span>

            <div>
              <p className="fv-result">{result.label}</p>
              <p className="fv-by">
                Submitted on {dateText(
                  data.createdAt || data.inspectionDate
                )}
                {data.inspectedBy
                  ? ` by ${data.inspectedBy}`
                  : ""}
              </p>
            </div>
          </section>

          <div className="fv-cols">
            <Card id="fv-sum" title="Summary">
              <Info
                items={[
                  ["Purpose", data.purposeLabel || "–"],
                  ["AQL level", aqlText(data.aqlLevel)],
                  ["PO", data.poNumber || "–", true],
                ]}
              />

              <Tiles
                items={[
                  ["blue", num(data.totalInspected), "Total Inspect"],
                  ["red", num(data.totalMajor), "Total Major"],
                  ["orange", num(data.totalMinor), "Total Minor"],
                ]}
              />
            </Card>

            <Card id="fv-info" title="Inspection Information">
              <Info
                items={[
                  ["Date", dateText(data.inspectionDate)],
                  ["Delivery", dateText(data.deliveryDate)],
                  ["Buyer", data.buyerName || "–"],
                  ["Style", (
                    data.styleCode ||
                    (data.styles ?? [])
                      .map((s) => s.styleCode || s.code || s.styleName || s.name)
                      .filter(Boolean)
                      .join(", ") ||
                    "–"
                  )],
                  ["Content fabric", data.contentFabric || "–", true],
                  ["Ready qty", num(totalReady)],
                  ["Sampling code", data.samplingCodeLetter || "–"],
                  ["Sample size", data.samplingSampleSize ?? "–"],
                  ["Carton sampling", data.cartonSampling ?? "–"],
                  [
                    "Accept / Reject",
                    `${data.acceptanceNumber ?? "–"} / ${data.rejectionNumber ?? "–"}`,
                    true,
                  ],
                ]}
              />
            </Card>

            <Card id="fv-order" title="Order Details">
              <table className="fv-table">
                <thead>
                  <tr>
                    <th scope="col" className="n">No</th>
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
            </Card>

            <Card id="fv-acc" title="Accessory">
              <Tiles
                items={[
                  ["green", num(okCount), "Yes (V)"],
                  ["red", num(noCount), "No (X)"],
                  ["blue", notFilled ?? "–", "Not filled"],
                ]}
              />

              {accessories.length === 0 ? (
                <p className="fi-hint">
                  No accessories were checked.
                </p>
              ) : (
                <ul className="fv-acc">
                  {accShown.map((a, i) => (
                    <li key={a.id ?? a.accessoryId ?? i}>
                      <span className="nm">
                        {a.accessoryName}
                      </span>

                      <span
                        className={`fv-mark ${a.status === "V" ? "v" : "x"}`}
                        aria-label={
                          a.status === "V" ? "Yes" : "No"
                        }
                      >
                        {a.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {accessories.length > ACC_PREVIEW && (
                <button
                  type="button"
                  className="fv-more"
                  aria-expanded={moreAcc}
                  onClick={() => setMoreAcc((v) => !v)}
                >
                  {moreAcc
                    ? "Show fewer accessories"
                    : "View more accessories"}
                </button>
              )}
            </Card>

            <Card id="fv-def" title="Defect">
              {defectRows.length === 0 ? (
                <p className="fi-hint">
                  No defects recorded.
                </p>
              ) : (
                <ol className="fv-def">
                  {defShown.map((d, i) => (
                    <li key={`${d.name}-${i}`}>
                      <span className="no" aria-hidden="true">{i + 1}</span>

                      <div className="tx">
                        <b className="nm">{d.name}</b>
                        <span className="ar">
                          <small>Area</small>
                          {d.area && d.area !== "–" ? d.area : "No area"}
                        </span>
                      </div>

                      <div className="qt">
                        {d.major > 0 && (
                          <span className="major">Major <b>{d.major}</b></span>
                        )}
                        {d.minor > 0 && (
                          <span className="minor">Minor <b>{d.minor}</b></span>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}

              {defectRows.length > DEF_PREVIEW && (
                <button
                  type="button"
                  className="fv-more"
                  aria-expanded={moreDef}
                  onClick={() => setMoreDef((v) => !v)}
                >
                  {moreDef
                    ? "Show fewer defects"
                    : "View more defects"}
                </button>
              )}
            </Card>

            <Card id="fv-com" title="Additional Comment">
              <p className="fv-text">
                {data.additionalComment || "No comment."}
              </p>
            </Card>

            <Card id="fv-sig" title="Signature">
              <Info
                items={[
                  ["Inspected by", data.inspectedBy || "–", true],
                ]}
              />
            </Card>
          </div>

          <div className="fi-actions">
            <button
              type="button"
              className="fi-btn excel"
              onClick={excel}
              disabled={busy}
            >
              {busy ? "Preparing file…" : "Generate Excel"}
            </button>
          </div>

          {canManage && (
            <div className="fi-actions fv-manage">
              <button
                type="button"
                className="fi-btn danger"
                onClick={() => setConfirmDel(true)}
                disabled={busy}
              >
                Delete
              </button>
              <button
                type="button"
                className="fi-btn edit"
                onClick={() => onEdit?.(data)}
                disabled={busy}
              >
                Edit
              </button>
            </div>
          )}
        </div>
      </div>

      {confirmDel && (
        <div className="fv-modal" role="presentation">
          <div
            className="fv-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="fv-del-t"
            aria-describedby="fv-del-d"
          >
            <h2 id="fv-del-t">Delete this inspection?</h2>
            <p id="fv-del-d">
              {data.poNumber ? `PO ${data.poNumber}` : "This record"} will be
              permanently deleted. This cannot be undone.
            </p>
            <div className="fv-dialog-actions">
              <button
                type="button"
                className="fi-btn"
                onClick={() => setConfirmDel(false)}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="fi-btn danger solid"
                onClick={remove}
                disabled={busy}
              >
                {busy ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      <MenuDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        user={user}
        items={MENU}
        active={page}
        onSelect={(key) => {
          setPage(key);
          setMenuOpen(false);
          onNavigate?.(key);
        }}
        onLogout={onLogout}
      />
    </main>
  );
}