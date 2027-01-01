import { useEffect, useState } from "react";
import {
  fetchInlineLines,
  fetchInlineBuyers,
  fetchInlineStyles,
  fetchInlineColors,
} from "../api/inlineLookup.js";
import FinalSearchSelect from "../components/FinalSearchSelect.jsx";
import "./FinalInline.css";

const TZ = "Asia/Jakarta";
const todayISO = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: TZ });

const digits = (s) => s.replace(/\D/g, "");
const isoDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const MAX_QTY = 999999999;

const PURPOSES = [
  {
    value: "INLINE_SEWING",
    label: "INLINE SEWING",
    section: "SEWING",
  },
  {
    value: "INLINE_FINISHING",
    label: "INLINE FINISHING",
    section: "FINISHING",
  },
];

const STATUS = [
  ["cutting", "Cutting"],
  ["loading", "Loading"],
  ["sewing", "Sewing"],
  ["transfer", "Transfer"],
  ["polybag", "Polybag"],
];

const blank = () => ({
  purpose: PURPOSES[0].value,
  date: todayISO(),
  lineId: "",
  special: "",
  fabric: "",
  buyerId: "",
  styleId: "",
  colorId: "",
  order: "",
  inspect: "",
  status: {
    cutting: "",
    loading: "",
    sewing: "",
    transfer: "",
    polybag: "",
  },
});

const linesFetcher = (_k, signal) => fetchInlineLines(signal);
const buyersFetcher = (_k, signal) => fetchInlineBuyers(signal);
const stylesFetcher = (buyerId, signal) =>
  fetchInlineStyles(buyerId, signal);
const colorsFetcher = (styleId, signal) =>
  fetchInlineColors(styleId, signal);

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

    return () => ctrl.abort();
    // fetcher selalu fungsi tetap di luar komponen
  }, [key, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    ...s,
    reload: () => setTick((t) => t + 1),
  };
}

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

// Isi tab IN LINE di halaman Final Inspection
export default function FinalInline({ initial, onBack, onNext }) {
  const [f, setF] = useState(() => ({
    ...blank(),
    ...(initial ?? {}),
    status: {
      ...blank().status,
      ...(initial?.status ?? {}),
    },
  }));

  const [tried, setTried] = useState(false);
  const [error, setError] = useState("");

  const set = (k, v) =>
    setF((p) => ({
      ...p,
      [k]: v,
    }));

  const purpose =
    PURPOSES.find((p) => p.value === f.purpose) ?? PURPOSES[0];

  const lines = useLookup(linesFetcher, "lines");
  const buyers = useLookup(buyersFetcher, "buyers");

  // Style berdasarkan Buyer
  const styles = useLookup(
    stylesFetcher,
    f.buyerId || null
  );

  // Cari UUID Style berdasarkan nama yang dipilih/ditulis
  const selectedStyle = styles.items.find(
    (s) =>
      String(s.name ?? "").trim().toUpperCase() ===
      String(f.styleId ?? "").trim().toUpperCase()
  );

  // Color berdasarkan UUID Style
  const colors = useLookup(
    colorsFetcher,
    selectedStyle?.id ?? null
  );

  // Line sesuai section purpose
  const lineOpts = lines.items.some((l) => l.category)
    ? lines.items.filter(
      (l) => l.category === purpose.section
    )
    : lines.items;

  const setPurpose = (value) => {
    setF((p) => ({
      ...p,
      purpose: value,
      lineId: "",
    }));
  };

  const setBuyer = (buyerId) => {
    setF((p) => ({
      ...p,
      buyerId,
      styleId: "",
      colorId: "",
    }));
  };

  const setStyle = (styleId) => {
    setF((p) => ({
      ...p,
      styleId,
      colorId: "",
    }));
  };

  const setStatus = (k, v) => {
    setF((p) => ({
      ...p,
      status: {
        ...p.status,
        [k]: v,
      },
    }));
  };

  const miss = {
    date: !f.date,
    line: !f.lineId,
    buyer: !f.buyerId,
    style: !String(f.styleId ?? "").trim(),
    color: !String(f.colorId ?? "").trim(),
    order: !(Number(f.order) >= 1),
    inspect: !(Number(f.inspect) >= 1),
  };

  const bad = (k) => tried && miss[k];

  const next = () => {
    setTried(true);
    setError("");

    if (Object.values(miss).some(Boolean)) {
      setError(
        "Please fill in all required fields marked in red."
      );
      return;
    }

    if (!isoDate(f.date)) {
      setError(
        "Please check the date. The year must have exactly 4 digits, for example 2026."
      );
      return;
    }

    const qtys = [
      f.order,
      f.inspect,
      ...Object.values(f.status),
    ];

    if (qtys.some((q) => Number(q) > MAX_QTY)) {
      setError(
        "A quantity is too large. Please check the numbers."
      );
      return;
    }

    const productionStatus = {};

    STATUS.forEach(([k]) => {
      if (f.status[k] !== "") {
        productionStatus[k] = Number(f.status[k]);
      }
    });

    onNext?.({
      form: f,

      request: {
        inspectionDate: f.date,
        purpose: f.purpose,
        lineId: f.lineId,
        buyerId: f.buyerId,

        // Sementara masih menggunakan UUID seperti kontrak backend lama.
        // Perlu disesuaikan jika backend sudah menerima nama Style dan Color.
        styleId: selectedStyle?.id ?? f.styleId,
        styleColorId:
          colors.items.find(
            (c) =>
              String(c.name ?? "").trim().toUpperCase() ===
              String(f.colorId ?? "").trim().toUpperCase()
          )?.id ?? f.colorId,

        specialProcess: f.special.trim() || null,
        qtyOrder: Number(f.order),
        totalQtyInspect: Number(f.inspect),
        contentFabric: f.fabric.trim() || null,
        productionStatus,
      },

      labels: {
        purpose: purpose.label,
        line:
          lineOpts.find((l) => l.id === f.lineId)?.name ?? "",
        buyer:
          buyers.items.find((b) => b.id === f.buyerId)?.name ?? "",
        style: f.styleId,
        color: f.colorId,
      },
    });
  };

  const loadError =
    lines.error ||
    buyers.error ||
    styles.error ||
    colors.error;

  const retry = () => {
    if (lines.error) lines.reload();
    if (buyers.error) buyers.reload();
    if (styles.error) styles.reload();
    if (colors.error) colors.reload();
  };

  return (
    <>
      {error && (
        <p className="fi-error" role="alert">
          {error}
        </p>
      )}

      {loadError && (
        <p className="fi-error" role="alert">
          {loadError}{" "}
          <button
            type="button"
            className="fi-link"
            onClick={retry}
          >
            Retry
          </button>
        </p>
      )}

      <div className="fi-cols">
        {/* Inspection Info */}
        <section className="fi-card" aria-labelledby="fn-info">
          <h2 id="fn-info" className="fi-h">
            Inspection Info
          </h2>

          <label className="fi-l" htmlFor="fn-purpose">
            Purpose
          </label>

          <Sel
            id="fn-purpose"
            pill
            value={f.purpose}
            onChange={(e) => setPurpose(e.target.value)}
          >
            {PURPOSES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </Sel>

          <div className="fi-two">
            <div>
              <label className="fi-l" htmlFor="fn-date">
                Date
              </label>

              <input
                id="fn-date"
                type="date"
                className={`fi-in${bad("date") ? " bad" : ""}`}
                value={f.date}
                max={todayISO()}
                onChange={(e) => set("date", e.target.value)}
              />
            </div>

            <div>
              <label className="fi-l" htmlFor="fn-line">
                Line
              </label>

              <Sel
                id="fn-line"
                value={f.lineId}
                bad={bad("line")}
                disabled={lines.loading || !!lines.error}
                onChange={(e) => set("lineId", e.target.value)}
              >
                <option value="">
                  {lines.loading ? "Loading…" : "Select line"}
                </option>

                {lineOpts.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </Sel>
            </div>
          </div>

          <div className="fi-two">
            <div>
              <label className="fi-l" htmlFor="fn-special">
                Special process
              </label>

              <input
                id="fn-special"
                className="fi-in"
                value={f.special}
                maxLength={255}
                autoComplete="off"
                placeholder="e.g. EMBROIDERY"
                onChange={(e) =>
                  set("special", e.target.value.toUpperCase())
                }
              />
            </div>

            <div>
              <label className="fi-l" htmlFor="fn-fabric">
                Content fabric
              </label>

              <input
                id="fn-fabric"
                className="fi-in"
                value={f.fabric}
                maxLength={255}
                autoComplete="off"
                placeholder="e.g. 100% Cotton"
                onChange={(e) => set("fabric", e.target.value)}
              />
            </div>
          </div>

          <div className="fi-two">
            <div>
              <label className="fi-l" htmlFor="fn-buyer">
                Buyer
              </label>

              <Sel
                id="fn-buyer"
                value={f.buyerId}
                bad={bad("buyer")}
                disabled={buyers.loading || !!buyers.error}
                onChange={(e) => setBuyer(e.target.value)}
              >
                <option value="">
                  {buyers.loading ? "Loading…" : "Select buyer"}
                </option>

                {buyers.items.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Sel>
            </div>

            <div>
              <label className="fi-l" htmlFor="fn-style">
                Style
              </label>

              <FinalSearchSelect
                id="fn-style"
                value={f.styleId}
                options={styles.items}
                loading={styles.loading}
                disabled={!f.buyerId}
                placeholder={
                  !f.buyerId
                    ? "Select buyer first"
                    : "Search or enter style"
                }
                onChange={setStyle}
              />

              {bad("style") && (
                <p className="fi-hint warn">
                  Please enter a style.
                </p>
              )}
            </div>
          </div>

          {f.buyerId &&
            !styles.loading &&
            !styles.error &&
            styles.items.length === 0 && (
              <p className="fi-hint warn">
                This buyer has no styles yet. You can enter a new style.
              </p>
            )}

          <label className="fi-l" htmlFor="fn-color">
            Color
          </label>

          <FinalSearchSelect
            id="fn-color"
            value={f.colorId}
            options={colors.items}
            loading={colors.loading}
            disabled={!String(f.styleId ?? "").trim()}
            placeholder={
              !f.styleId
                ? "Enter style first"
                : "Search or enter color"
            }
            onChange={(value) => set("colorId", value)}
          />

          {bad("color") && (
            <p className="fi-hint warn">
              Please enter a color.
            </p>
          )}

          {selectedStyle &&
            !colors.loading &&
            !colors.error &&
            colors.items.length === 0 && (
              <p className="fi-hint warn">
                This style has no colors yet. You can enter a new color.
              </p>
            )}

          <div className="fi-two">
            <div>
              <label className="fi-l" htmlFor="fn-order">
                Qty order
              </label>

              <input
                id="fn-order"
                className={`fi-in${bad("order") ? " bad" : ""}`}
                inputMode="numeric"
                maxLength={9}
                placeholder="0"
                value={f.order}
                onChange={(e) =>
                  set("order", digits(e.target.value))
                }
              />
            </div>

            <div>
              <label className="fi-l" htmlFor="fn-inspect">
                Qty inspect
              </label>

              <input
                id="fn-inspect"
                className={`fi-in${bad("inspect") ? " bad" : ""}`}
                inputMode="numeric"
                maxLength={9}
                placeholder="0"
                value={f.inspect}
                onChange={(e) =>
                  set("inspect", digits(e.target.value))
                }
              />
            </div>
          </div>
        </section>

        {/* Production Status */}
        <section className="fi-card" aria-labelledby="fn-prod">
          <h2 id="fn-prod" className="fi-h">
            Production Status
          </h2>

          <p className="fi-hint">
            Quantity finished in each stage. Leave empty if not applicable.
          </p>

          <ul className="fn-rows">
            {STATUS.map(([k, label], i) => (
              <li key={k} className="fn-row">
                <span className="fn-no" aria-hidden="true">
                  {i + 1}
                </span>

                <label
                  className={`fn-name${f.status[k] !== "" && Number(f.status[k]) > 0
                      ? " on"
                      : ""
                    }`}
                  htmlFor={`fn-st-${k}`}
                >
                  {label}
                </label>

                <input
                  id={`fn-st-${k}`}
                  className={`fi-in num fn-qty${f.status[k] !== "" && Number(f.status[k]) > 0
                      ? " on"
                      : ""
                    }`}
                  inputMode="numeric"
                  maxLength={9}
                  placeholder="0"
                  value={f.status[k]}
                  onChange={(e) =>
                    setStatus(k, digits(e.target.value))
                  }
                />
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="fi-actions">
        <button
          type="button"
          className="fi-btn"
          onClick={onBack}
        >
          Back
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
  );
}