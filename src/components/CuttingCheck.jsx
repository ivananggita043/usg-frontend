
import { useEffect, useRef, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import {
  CUTTING_PROCESSES,
  PANEL_PROCESSES,
  panelsToBody,
  sumPanels,
  panelError,
  aggregatePanelTypes,
  defectRows,
  defectError,
} from "../config/cuttingProcesses.js";
import PanelFields from "./PanelFields.jsx";
import DefectQty from "./DefectQty.jsx";
import {
  fetchDefectTypes,
  createCuttingInspection,
  PROCESS_ENUM,
} from "../api/cutting.js";
import { useBuyers } from "../api/buyers.js";

import "./DashboardUser.css";
import "./AdminDashboard.css";
import "./CuttingCheck.css";

const emptyStyle = () => ({
  buyer: "",
  style: "",
  lot: "",
  color: "",
  inspect: "",
  defect: "",
  operator: "",
  defectTypes: [],
  defectQty: {},
  otherNote: "",
  panels: {},
  panelDef: {},
  panelTypes: {},
});

const emptyProcess = () => ({ styles: [emptyStyle()] });

const getToday = () => {
  const today = new Date();
  const pad = (n) => String(n).padStart(2, "0");

  return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
};

const styleStatus = (s) => {
  const insp = Number(s.inspect) || 0;
  const def = Number(s.defect) || 0;

  if (def > 0) return "defect";
  if (insp > 0) return "ok";

  return s.operator.trim() !== "" ||
    s.defect !== "" ||
    s.defectTypes.length > 0
    ? "started"
    : "pending";
};

const percent = (s) => {
  const i = Number(s.inspect) || 0;
  const f = Number(s.defect) || 0;

  return i ? `${Math.round((f / i) * 1000) / 10}%` : "";
};

function Field({ label, className = "", ...input }) {
  const filled = String(input.value ?? "") !== "";

  return (
    <label className={`cc-f ${className}`}>
      <span>{label}</span>
      <input
        className={filled ? "filled" : ""}
        autoComplete="off"
        {...input}
      />
    </label>
  );
}

function BuyerSelect({
  value,
  onChange,
  buyers,
  loading,
  error,
  reload,
}) {
  return (<label className="cc-f cc-buyer-select">
    <span>Buyer</span>

    <select
      className={value ? "filled" : ""}
      value={value}
      onChange={onChange}
      disabled={loading || !!error}
    >
      <option value="">
        {loading ? "Loading buyers…" : "Select buyer"}
      </option>

      {buyers.map((b) => (
        <option key={b.id} value={b.name}>
          {b.name}
        </option>
      ))}
    </select>

    {error && (
      <small className="cc-warn" role="alert">
        {error}{" "}
        <button
          type="button"
          onClick={reload}
          className="cc-retry"
        >
          Retry
        </button>
      </small>
    )}
  </label>
  );
}

export default function CuttingCheck({
  onBack,
  onFinish,
  lineIds = [],
}) {
  // null = halaman pilihan proses
  // selain null = halaman form proses
  const [selectedProcess, setSelectedProcess] = useState(null);

  const [data, setData] = useState(() =>
    Object.fromEntries(
      CUTTING_PROCESSES.map((p) => [p.key, emptyProcess()])
    )
  );

  const [lineId, setLineId] = useState(lineIds[0] ?? "");
  const [inspectionDate, setInspectionDate] = useState(getToday);

  const [types, setTypes] = useState({});
  const [typesError, setTypesError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [errorInfo, setErrorInfo] = useState(""); // detail untuk dikirim ke developer

  const buyerList = useBuyers();

  const lastRef = useRef(null);
  const grew = useRef(false);

  const proc = CUTTING_PROCESSES.find(
    (p) => p.key === selectedProcess
  );

  const d = proc ? data[proc.key] : null;
  const typeList = proc ? types[proc.key] ?? [] : [];

  const nameOf = (key, id) =>
    (types[key] ?? []).find((t) => t.id === id)?.name ?? id;

  const filledStyles = d
    ? d.styles.filter((s) => styleStatus(s) !== "pending")
    : [];

  const bannerState = d?.styles.some(
    (s) => styleStatus(s) === "defect"
  )
    ? "defect"
    : "";

  // Muat jenis defect hanya untuk proses yang sedang dibuka
  useEffect(() => {
    if (!proc || types[proc.key]) return;

    const ctrl = new AbortController();

    setTypesError("");

    fetchDefectTypes(proc.key, ctrl.signal)
      .then((list) => {
        setTypes((current) => ({
          ...current,
          [proc.key]: list,
        }));
      })
      .catch((e) => {
        if (e?.name !== "AbortError") {
          setTypesError(
            e.message || "Failed to load defect types."
          );
        }
      });

    return () => ctrl.abort();
  }, [proc?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Setelah Add New Style, arahkan ke form baru
  useEffect(() => {
    if (grew.current) {
      grew.current = false;

      lastRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [d?.styles.length]);

  // Reset scroll dan error ketika berpindah halaman
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    setError("");
  }, [selectedProcess]);

  /* ---------- navigasi ---------- */

  const openProcess = (key) => {
    setError("");
    setSelectedProcess(key);
  };

  const backToProcesses = () => {
    if (busy) return;

    setError("");
    setSelectedProcess(null);
  };

  /* ---------- ubah data ---------- */

  const upd = (i, change) => {
    if (!proc) return;

    setData((all) => {
      const current = all[proc.key];

      const styles = current.styles.map((s, idx) =>
        idx === i
          ? {
            ...s,
            ...(typeof change === "function"
              ? change(s)
              : change),
          }
          : s
      );

      return {
        ...all,
        [proc.key]: { ...current, styles },
      };
    });
  };

  const onDigits = (i, field) => (e) =>
    upd(i, {
      [field]: e.target.value.replace(/\D/g, ""),
    });

  const UPPER = ["style", "lot", "operator"];

  const onText = (i, field) => (e) =>
    upd(i, {
      [field]: UPPER.includes(field)
        ? e.target.value.toUpperCase()
        : e.target.value,
    });

  // boleh memilih lebih dari satu jenis defect
  const toggleDefect = (i, id) =>
    upd(i, (s) => {
      const on = s.defectTypes.includes(id);
      const { [id]: _drop, ...rest } = s.defectQty;

      return {
        defectTypes: on
          ? s.defectTypes.filter((x) => x !== id)
          : [...s.defectTypes, id],
        defectQty: on ? rest : s.defectQty,
      };
    });

  const addStyle = () => {
    if (!proc) return;

    grew.current = true;

    setData((all) => {
      const current = all[proc.key];

      return {
        ...all,
        [proc.key]: {
          ...current,
          styles: [...current.styles, emptyStyle()],
        },
      };
    });
  };

  // Hapus style berdasarkan index
  const removeStyle = (i) => {
    if (!proc) return;

    setData((all) => {
      const current = all[proc.key];

      return {
        ...all,
        [proc.key]: {
          ...current,
          styles: current.styles.filter((_, idx) => idx !== i),
        },
      };
    });
  };

  /* ---------- submit ---------- */

  const submitProcess = async () => {
    if (!proc || !d) return;

    setError("");

    if (!inspectionDate) {
      return setError("Inspection date is required.");
    }

    if (!lineId) {
      return setError(
        "Your account has no cutting line. Contact your admin."
      );
    }

    if (filledStyles.length === 0) {
      return setError(
        "Fill in at least one style before submitting."
      );
    }

    for (let i = 0; i < d.styles.length; i++) {
      const s = d.styles[i];

      if (styleStatus(s) === "pending") continue;

      const tag = `Style ${i + 1}`;

      for (const [k, label] of [
        ["buyer", "Buyer"],
        ["style", "Style Code"],
        ["lot", "LOT"],
      ]) {
        if (!s[k].trim()) {
          return setError(`${tag}: ${label} is required.`);
        }
      }

      if (!Number(s.inspect)) {
        return setError(
          PANEL_PROCESSES.includes(proc.key)
            ? `${tag}: enter the checked quantity for at least one panel.`
            : `${tag}: QTY INSP is required.`
        );
      }

      if (PANEL_PROCESSES.includes(proc.key)) {
        const pErr = panelError(s.panels, s.panelDef, s.panelTypes);
        if (pErr) return setError(`${tag}: ${pErr}`);
      }

      if (s.defect === "") {
        return setError(
          `${tag}: QTY DEFF is required (enter 0 if there is none).`
        );
      }

      if (Number(s.defect) > Number(s.inspect)) {
        return setError(
          `${tag}: QTY DEFF is greater than QTY INSP.`
        );
      }

      const dErr = defectError(
        s.defectTypes,
        s.defectQty,
        Number(s.defect) || 0
      );

      if (dErr) {
        return setError(`${tag}: ${dErr}`);
      }

      if (!s.operator.trim()) {
        return setError(`${tag}: operator name is required.`);
      }
    }

    const notes = d.styles
      .map((s, i) =>
        s.otherNote.trim()
          ? `Style ${i + 1}: ${s.otherNote.trim()}`
          : ""
      )
      .filter(Boolean)
      .join("; ");

    setBusy(true);
    setErrorInfo("");

    try {
      await createCuttingInspection({
        processCheck: PROCESS_ENUM[proc.key],
        lineId,
        inspectionDate,
        comment: notes || null,

        items: filledStyles.map((s) => ({
          buyerName: s.buyer.trim(),
          styleCode: s.style.trim(),
          lot: s.lot.trim(),
          operatorName: s.operator.trim(),
          quantityInspect: Number(s.inspect),
          // format backend: daftar defect dan panel per style
          // (jumlah defect dihitung backend dari defects)
          defects:
            Number(s.defect) > 0
              ? defectRows(
                s.defectTypes,
                s.defectQty,
                Number(s.defect)
              )
              : [],
          panels: PANEL_PROCESSES.includes(proc.key)
            ? panelsToBody(s.panels, s.panelDef, s.panelTypes)
            : [],
        })),
      });

      const finishedProcess = proc;

      setSelectedProcess(null);

      onFinish?.({
        section: "cutting",
        processes: [
          {
            process: finishedProcess.label,
            styles: filledStyles.map((s) => ({
              buyer: s.buyer.trim(),
              style: s.style.trim(),
              lot: s.lot.trim(),
              operator: s.operator.trim(),
              inspect: Number(s.inspect) || 0,
              defect: Number(s.defect) || 0,
              defectTypes: s.defectTypes.map(
                (id) => nameOf(finishedProcess.key, id)
              ),
            })),
          },
        ],
      });
    } catch (e) {
      setError(
        e?.message || "Failed to send. Please try again."
      );
      setErrorInfo(
        JSON.stringify(
          { status: e?.status, response: e?.data ?? e?.message, request: e?.requestBody },
          null,
          2
        )
      );
    } finally {
      setBusy(false);
    }
  };

  /* ---------- header ---------- */

  const Header = () => (
    <header className="dash-head">
      <div>
        <h1 className="dash-greeting">New QC Check</h1>
        <p className="dash-area">CUTTING</p>
      </div>
    </header>
  );

  /* ---------- halaman pilihan proses ---------- */

  if (!selectedProcess) {
    return (
      <main className="dash admin-cutting cc">
        <StatusBar />

        <div className="dash-inner">
          <Header />

          <div className="cc-picker">
            <div className="cc-picker-intro">
              <span className="cc-eyebrow">
                CUTTING DEPARTMENT
              </span>

              <h2>Select Inspection Process</h2>

              <p>
                Choose one process to start a new quality inspection.
              </p>
            </div>

            <div className="cc-filter">
              <Field
                label="Inspection Date"
                type="date"
                value={inspectionDate}
                onChange={(e) =>
                  setInspectionDate(e.target.value)
                }
              />

              {lineIds.length > 1 ? (
                <label className="cc-f">
                  <span>Line</span>

                  <select
                    value={lineId}
                    onChange={(e) => setLineId(e.target.value)}
                  >
                    {lineIds.map((id, i) => (
                      <option key={id} value={id}>
                        Line {i + 1}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <div className="cc-line-info">
                  <span>Line</span>
                  <strong>
                    {lineId ? "DEFAULT" : "No line assigned"}
                  </strong>
                </div>
              )}
            </div>

            <div className="cc-process-heading">
              <div>
                <h3>Available Processes</h3>
                <p>
                  Select a process to fill in its inspection data.
                </p>
              </div>
            </div>

            <div className="cc-process-grid">
              {CUTTING_PROCESSES.map((p, i) => (
                <button
                  type="button"
                  key={p.key}
                  className="cc-process-card"
                  disabled={!lineId}
                  onClick={() => openProcess(p.key)}
                >
                  <span className="cc-process-number">
                    {String(i + 1).padStart(2, "0")}
                  </span>

                  <span className="cc-process-name">
                    {p.label}
                  </span>

                  <span className="cc-process-status">
                    Start inspection
                  </span>

                  <span
                    className="cc-process-arrow"
                    aria-hidden="true"
                  >
                    ›
                  </span>
                </button>
              ))}
            </div>

            <p className="cc-picker-note">
              Each process is submitted separately.
            </p>

            <button
              type="button"
              className="cc-back-bottom"
              onClick={onBack}
            >
              Back
            </button>
          </div>
        </div>
      </main>
    );
  }

  /* ---------- halaman form satu proses ---------- */

  return (
    <main className="dash admin-cutting cc">
      <StatusBar />

      <div className="dash-inner">
        <Header />

        <div className="cc-form-page">
          <div className={`cc-banner ${bannerState}`}>
            <span className="cc-banner-caption">
              INSPECTION PROCESS
            </span>

            <strong>{proc.label}</strong>
          </div>

          <div className="cc-form-meta">
            <div>
              <span>Inspection Date</span>
              <strong>{inspectionDate}</strong>
            </div>

            <div>
              <span>Line</span>
              <strong>
                {lineIds.length > 1
                  ? `Line ${lineIds.indexOf(lineId) + 1}`
                  : lineId
                    ? "DEFAULT"
                    : "-"}
              </strong>
            </div>
          </div>

          <fieldset className="cc-set" disabled={busy}>
            {d.styles.map((s, i) => {
              const otherSelected = typeList.some(
                (t) =>
                  t.name === "Other" &&
                  s.defectTypes.includes(t.id)
              );

              return (
                <section
                  key={i}
                  className="cc-style"
                  ref={i === d.styles.length - 1 ? lastRef : null}
                  aria-label={`Style ${i + 1}`}
                >
                  <div className="cc-style-heading">
                    <span className="cc-no">{i + 1}</span>
                    <strong>Style Details</strong>

                    {i > 0 && (
                      <button
                        type="button"
                        className="cc-remove"
                        onClick={() => removeStyle(i)}
                        aria-label={`Remove style ${i + 1}`}
                        title="Remove style"
                      >
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M3 6h18" />
                          <path d="M8 6V4h8v2" />
                          <path d="m19 6-1 14H6L5 6" />
                          <path d="M10 11v5M14 11v5" />
                        </svg>
                      </button>
                    )}
                  </div>

                  <div className="cc-id">
                    <BuyerSelect
                      value={s.buyer}
                      onChange={(e) =>
                        upd(i, { buyer: e.target.value })
                      }
                      {...buyerList}
                    />

                    <Field
                      label="Style Code"
                      value={s.style}
                      onChange={onText(i, "style")}
                    />
                  </div>

                  <Field
                    label="LOT"
                    value={s.lot}
                    onChange={onText(i, "lot")}
                  />

                  <Field
                    label="Color"
                    value={s.color}
                    onChange={onText(i, "color")}
                  />

                  <div className="cc-qty-grid">
                    <Field
                      label="QTY INSP"
                      inputMode="numeric"
                      className={PANEL_PROCESSES.includes(proc.key) ? "ro" : ""}
                      value={s.inspect}
                      readOnly={PANEL_PROCESSES.includes(proc.key)}
                      tabIndex={PANEL_PROCESSES.includes(proc.key) ? -1 : undefined}
                      onChange={onDigits(i, "inspect")}
                    />

                    <Field
                      label="QTY DEFF"
                      inputMode="numeric"
                      className={PANEL_PROCESSES.includes(proc.key) ? "ro" : ""}
                      value={s.defect}
                      readOnly={PANEL_PROCESSES.includes(proc.key)}
                      tabIndex={PANEL_PROCESSES.includes(proc.key) ? -1 : undefined}
                      onChange={onDigits(i, "defect")}
                    />

                    <Field
                      label="% DEFF"
                      className="ro"
                      value={percent(s)}
                      readOnly
                      tabIndex={-1}
                    />
                  </div>

                  {s.inspect !== "" &&
                    Number(s.defect) > Number(s.inspect) && (
                      <p className="cc-warn">
                        QTY DEFF is greater than QTY INSP.
                      </p>
                    )}

                  <Field
                    label="Operator Name"
                    value={s.operator}
                    onChange={onText(i, "operator")}
                  />

                  {PANEL_PROCESSES.includes(proc.key) && (
                    <PanelFields
                      value={s.panels}
                      defects={s.panelDef}
                      ptypes={s.panelTypes}
                      types={typeList}
                      disabled={busy}
                      onChange={(panels, panelDef, panelTypes) => {
                        const c = sumPanels(panels);
                        const agg = aggregatePanelTypes(panelDef, panelTypes);
                        upd(i, {
                          panels,
                          panelDef,
                          panelTypes,
                          inspect: c > 0 ? String(c) : "",
                          defect: c > 0 ? String(sumPanels(panelDef)) : "",
                          defectTypes: agg.typeIds,
                          defectQty: agg.typeQty,
                        });
                      }}
                    />
                  )}

                  <div className="cc-block">
                    <p className="cc-cap">
                      Detail Defect

                      <small>
                        {Number(s.defect) > 0
                          ? PANEL_PROCESSES.includes(proc.key)
                            ? "choose the types inside each panel above"
                            : s.defectTypes.length > 0
                              ? `${s.defectTypes.length} selected`
                              : "select one or more"
                          : "only if there are defects"}
                      </small>
                    </p>

                    {!PANEL_PROCESSES.includes(proc.key) && (
                      <>
                    {typesError && (
                      <p className="cc-warn">{typesError}</p>
                    )}

                    <div
                      className="cc-defects"
                      role="group"
                      aria-label="Detail defect"
                    >
                      {typeList.map((t) => {
                        const on = s.defectTypes.includes(t.id);

                        return (
                          <button
                            key={t.id}
                            type="button"
                            className={`cc-chip ${on ? "on" : ""}`}
                            aria-pressed={on}
                            onClick={() => toggleDefect(i, t.id)}
                          >
                            <i aria-hidden="true">
                              {on && (
                                <svg
                                  width="10"
                                  height="10"
                                  viewBox="0 0 10 10"
                                  fill="none"
                                >
                                  <path
                                    d="M1.5 5.2 4 7.7l4.5-5"
                                    stroke="#fff"
                                    strokeWidth="1.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                </svg>
                              )}
                            </i>

                            <span>{t.name}</span>
                          </button>
                        );
                      })}
                    </div>

                    <DefectQty
                      items={s.defectTypes.map((id) => ({
                        id,
                        name: nameOf(proc.key, id),
                      }))}
                      qty={s.defectQty}
                      total={Number(s.defect) || 0}
                      disabled={busy}
                      onChange={(defectQty) => upd(i, { defectQty })}
                    />
                      </>
                    )}

                    {otherSelected && (
                      <Field
                        label="Other Description"
                        value={s.otherNote}
                        onChange={onText(i, "otherNote")}
                      />
                    )}
                  </div>
                </section>
              );
            })}

            <button
              type="button"
              className="cc-add"
              onClick={addStyle}
            >
              + Add New Style
            </button>
          </fieldset>

          {error && (
            <p className="cc-warn cc-err" role="alert">
              {error}
            </p>
          )}

          {error && errorInfo && (
            <details className="cc-errinfo">
              <summary>Error details (send to the developer)</summary>
              <textarea
                readOnly
                rows={8}
                value={errorInfo}
                onFocus={(e) => e.target.select()}
              />
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(errorInfo).catch(() => {})}
              >
                Copy details
              </button>
            </details>
          )}

          <div className="cc-actions">
            <button
              type="button"
              className="cc-submit"
              onClick={submitProcess}
              disabled={busy}
            >
              {busy ? "Sending…" : "Submit"}
            </button>
          </div>

          <button
            type="button"
            className="cc-back-bottom"
            onClick={backToProcesses}
            disabled={busy}
          >
            Back
          </button>
        </div>
      </div>
    </main>
  );
}
