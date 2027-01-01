import { useEffect, useMemo, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import MenuDrawer from "./MenuDrawer.jsx";
import { fetchInlineAccessories } from "../api/inlineLookup.js";
import { downloadInlineExcel } from "../api/inlineInspection.js";
import "./DashboardUser.css";
import "./FinalInspection.css";
import "./FinalDetail.css";
import "./InlineDetail.css";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const dateText = (iso) => {
  if (!iso) return "–";

  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return m ? `${d} ${MONTHS[m - 1]} ${y}` : "–";
};

// Waktu server (UTC) -> tanggal WIB
const dateOfInstant = (t) =>
  t
    ? dateText(
      new Date(t).toLocaleDateString("sv-SE", {
        timeZone: "Asia/Jakarta",
      })
    )
    : "–";

const num = (n) => Number(n ?? 0).toLocaleString("en-US");

const RESULT = {
  PASS: { label: "PASS", tone: "release" },
  REJECT: { label: "REJECT", tone: "reject" },
};

const PURPOSE = {
  INLINE_SEWING: "INLINE SEWING",
  INLINE_FINISHING: "INLINE FINISHING",
};

const STAGES = [
  ["cutting", "Cutting"],
  ["loading", "Loading"],
  ["sewing", "Sewing"],
  ["transfer", "Transfer"],
  ["polybag", "Polybag"],
];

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
      <h2 id={id} className="fi-h">
        {title}
      </h2>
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

function Tiles({ items, two = false }) {
  return (
    <div className={`fv-tiles${two ? " two" : ""}`}>
      {items.map(([tone, value, label]) => (
        <div key={label} className={`fv-tile ${tone}`}>
          <strong>{value}</strong>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}

// data = InlineInspectionResponse dari backend
export default function InlineDetail({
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

    fetchInlineAccessories(ctrl.signal)
      .then((l) => setAccTotal(l.length))
      .catch(() => { });

    return () => ctrl.abort();
  }, []);

  const code = String(data.id ?? "")
    .replace(/-/g, "")
    .slice(0, 5)
    .toUpperCase();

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

  const defects = useMemo(
    () => data.workmanshipComments ?? [],
    [data]
  );

  const totalDefect = defects.reduce(
    (s, d) => s + (d.quantity ?? 0),
    0
  );

  const defShown = moreDef
    ? defects
    : defects.slice(0, DEF_PREVIEW);

  const status = data.productionStatus ?? {};

  const result = RESULT[data.inspectionResult] ?? {
    label: "NO RESULT",
    tone: "none",
  };

  const excel = async () => {
    setBusy(true);
    setError("");

    try {
      await downloadInlineExcel(data.id);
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
      setError(
        e?.message || "Could not delete this inspection."
      );
      setConfirmDel(false);
      setBusy(false);
    }
  };

  return (
    <main className="fi">
      <StatusBar />

      <div className="fi-inner">
        {/* HEADER */}
        <header className="dash-head fi-head">
          <div>
            <h1 className="dash-greeting">
              Inline Inspection
            </h1>
            <p className="dash-area">
              INLINE QUALITY CONTROL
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

          {/* RESULT */}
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
                Submitted on {dateOfInstant(data.createdAt)}
                {data.inspector ? ` by ${data.inspector}` : ""}
              </p>
            </div>
          </section>

          <div className="fv-cols">
            {/* SUMMARY */}
            <Card id="iv-sum" title="Summary">
              <Info
                items={[
                  ["Purpose", PURPOSE[data.purpose] ?? "–"],
                  ["Inspection ID", code || "–"],
                ]}
              />

              <Tiles
                two
                items={[
                  [
                    "blue",
                    num(data.totalQtyInspect),
                    "Total Inspect",
                  ],
                  [
                    "red",
                    num(totalDefect),
                    "Total Defect",
                  ],
                ]}
              />
            </Card>

            {/* INSPECTION INFORMATION */}
            <Card id="iv-info" title="Inspection Information">
              <Info
                items={[
                  ["Date", dateText(data.inspectionDate)],
                  ["Line", data.lineName || "–"],
                  ["Buyer", data.buyerName || "–"],
                  ["Style", data.styleCode || "–"],
                  ["Color", data.colorName || "–"],
                  ["Qty order", num(data.qtyOrder)],
                  ["Special process", data.specialProcess || "–"],
                  ["Qty inspect", num(data.totalQtyInspect)],
                  [
                    "Content fabric",
                    data.contentFabric || "–",
                    true,
                  ],
                ]}
              />
            </Card>

            {/* PRODUCTION STATUS */}
            <Card id="iv-prod" title="Production Status">
              <table className="fv-table">
                <thead>
                  <tr>
                    <th scope="col" className="n">No</th>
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
            </Card>

            {/* ACCESSORY */}
            <Card id="iv-acc" title="Accessory">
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
                    <li key={a.accessoryId ?? i}>
                      <span className="nm">
                        {a.accessoryName}
                      </span>

                      <span
                        className={`fv-mark ${a.status === "V" ? "v" : "x"
                          }`}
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

            {/* DEFECT */}
            <Card id="iv-def" title="Defect">
              {defects.length === 0 ? (
                <p className="fi-hint">
                  No defects recorded.
                </p>
              ) : (
                <ol className="iv-def">
                  {defShown.map((d, i) => (
                    <li key={d.defectTypeId ?? i}>
                      <span className="no" aria-hidden="true">
                        {i + 1}
                      </span>

                      <div className="tx">
                        <b className="nm">
                          {d.defectName}
                        </b>

                        <span className="ar">
                          <small>Area</small>
                          {d.defectAreaName || "No area"}
                        </span>
                      </div>

                      <span className="qt">
                        Qty <b>{num(d.quantity)}</b>
                      </span>
                    </li>
                  ))}
                </ol>
              )}

              {defects.length > DEF_PREVIEW && (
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

            {/* ADDITIONAL COMMENT */}
            <Card id="iv-com" title="Additional Comment">
              <p className="fv-text">
                {data.additionalComment || "No comment."}
              </p>
            </Card>

            {/* SIGNATURE */}
            <Card id="iv-sig" title="Signature">
              <Info
                items={[
                  ["Inspected by", data.inspector || "–", true],
                ]}
              />
            </Card>
          </div>

          {/* EXCEL */}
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

          {/* MANAGE */}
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

      {/* DELETE CONFIRMATION */}
      {confirmDel && (
        <div className="fv-modal" role="presentation">
          <div
            className="fv-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="iv-del-t"
            aria-describedby="iv-del-d"
          >
            <h2 id="iv-del-t">
              Delete this inspection?
            </h2>

            <p id="iv-del-d">
              INL-{code} will be permanently deleted.
              This cannot be undone.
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

      {/* MENU DRAWER */}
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