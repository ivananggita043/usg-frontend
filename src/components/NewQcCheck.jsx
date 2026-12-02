import { useEffect, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import { hourLabel, openHours, nextSlot, GRACE_MINUTES } from "../config/sections.js";
import { useBuyers } from "../api/buyers.js"
import "./NewQcCheck.css";

const FIELDS = [
  { name: "style", label: "Style", placeholder: "Enter style" },
  { name: "color", label: "Color", placeholder: "Enter color" },
  {
    name: "inspect",
    label: "Inspect",
    placeholder: "Quantity to inspect",
    numeric: true,
  },
];


export default function NewQcCheck({
  hourly = false,
  withTransfer = false, // true untuk sewing
  withWashing = false, // true untuk washing
  withProcess = false, // true untuk finishing
  withCartons = false, // true untuk packing
  lineIds = [], // dari session.user.lineIds
  lineNames = [], // dari session.user.lineNames
  onBack,
  onStart,
}) {
  const [wash, setWash] = useState({ handfeel: "", grade: "" });
  const [proc, setProc] = useState("");
  const [hours, setHours] = useState(() => openHours().reverse());
  const [hour, setHour] = useState(() => String(openHours()[0] ?? ""));
  useEffect(() => {
    if (!hourly) return undefined;
    const tick = () => {
      const open = openHours().reverse();
      setHours(open);
      setHour((cur) => (open.map(String).includes(cur) ? cur : String(open[0] ?? "")));
    };
    tick();
    const t = setInterval(tick, 20000);
    return () => clearInterval(t);
  }, [hourly]);
  const [lineId, setLineId] = useState(lineIds[0] ?? "");
  const [error, setError] = useState("");
  const { buyers, loading: buyersLoading, error: buyersError, reload: reloadBuyers } = useBuyers();
  const [values, setValues] = useState({
    buyer: "",
    style: "",
    color: "",
    inspect: "",
    transfer: "",
    cartons: "",
  });

  const UPPER = ["buyer", "style", "color"];

  const handleChange = (e) => {
    const { name, value } = e.target;
    const numeric = ["inspect", "transfer", "cartons"].includes(name);
    setValues((v) => ({
      ...v,
      [name]: numeric
        ? value.replace(/\D/g, "")
        : UPPER.includes(name)
          ? value.toUpperCase()
          : value,
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!lineId)
      return setError(
        "This account has no line assigned. Please contact your admin.",
      );
    if (hourly && !hour)
      return setError("No hourly slot is open right now. Please try again when the slot opens.");
    if (!values.buyer) return setError("Please chose buyer.")
    const inspect = Number(values.inspect);
    const transfer = Number(values.transfer);
    if (inspect < 1) return setError("Inspect must be at least 1.");
    if (withTransfer && transfer > inspect)
      return setError("Transfer cannot be more than Inspect.");
    if (withWashing && (!wash.handfeel.trim() || !wash.grade.trim()))
      return setError("Please fill in handfeel and grade.");
    if (withProcess && !proc)
      return setError("Please choose the process (Wash / Non-Wash).");
    if (withCartons && values.cartons === "")
      return setError("Please fill in the cartons checked today.");

    const idx = lineIds.indexOf(lineId);
    onStart?.({
      buyer: values.buyer.trim(),
      style: values.style.trim(),
      color: values.color.trim(),
      inspect,
      transfer: withTransfer ? transfer : 0,
      lineId,
      line: lineIds.length > 1 ? lineNames[idx] || String(idx + 1) : "", // kosong = tidak ditampilkan
      hour: hourly ? Number(hour) : null,
      handfeel: withWashing ? wash.handfeel.trim() : undefined,
      grade: withWashing ? wash.grade.trim() : undefined,
      process: withProcess ? proc : undefined,
      cartons: withCartons ? Number(values.cartons) : undefined,
    });
  };

  return (
    <main className="newqc">
      <StatusBar />

      <header className="newqc-head">
        <button
          type="button"
          className="newqc-back"
          aria-label="Back"
          onClick={onBack}
        >
          <svg
            width="12"
            height="20"
            viewBox="0 0 12 20"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M10 2 2 10l8 8"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <h1 className="newqc-title">New QC Check</h1>
      </header>

      <form className="newqc-form" onSubmit={handleSubmit}>
        {error && (
          <p
            role="alert"
            style={{ color: "#c62828", fontSize: 16, fontWeight: 600 }}
          >
            {error}
          </p>
        )}

        {hourly && (
          <label className="nq-field">
            <span className="nq-label">Hours</span>
            {hours.length > 0 ? (
              <select name="hour" value={hour} onChange={(e) => setHour(e.target.value)}>
                {hours.map((h) => (
                  <option key={h} value={h}>
                    {hourLabel(h)}
                  </option>
                ))}
              </select>
            ) : (
              <span className="nq-hint" role="status" style={{ color: "#9a5b00", fontWeight: 600, fontSize: 16 }}>
                No slot is open now. The {hourLabel(nextSlot().hour)} slot opens at{" "}
                {String(nextSlot().opensAt).padStart(2, "0")}.00.
              </span>
            )}
            <span className="nq-hint">
              A slot opens when its hour ends and stays open for {GRACE_MINUTES} minutes.
            </span>
          </label>
        )}

        {withProcess && (
          <label className="nq-field">
            <span className="nq-label">Process</span>
            <select
              value={proc}
              onChange={(e) => setProc(e.target.value)}
              required
            >
              <option value="">Select process</option>
              <option value="WASH">Wash</option>
              <option value="NON_WASH">Non-Wash</option>
            </select>
          </label>
        )}

        {withWashing && (
          <>
            <label className="nq-field">
              <span className="nq-label">Handfeel</span>
              <input
                type="text"
                placeholder="e.g. Soft"
                maxLength={50}
                value={wash.handfeel}
                onChange={(e) =>
                  setWash((w) => ({
                    ...w,
                    handfeel: e.target.value.toUpperCase(),
                  }))
                }
                autoComplete="off"
                required
              />
            </label>
            <label className="nq-field">
              <span className="nq-label">Grade</span>
              <input
                type="text"
                placeholder="e.g. 3-4 Darker"
                maxLength={50}
                value={wash.grade}
                onChange={(e) =>
                  setWash((w) => ({
                    ...w,
                    grade: e.target.value.toUpperCase(),
                  }))
                }
                autoComplete="off"
                required
              />
            </label>
          </>
        )}

        {lineIds.length > 1 && (
          <label className="nq-field">
            <span className="nq-label">Line</span>
            <select value={lineId} onChange={(e) => setLineId(e.target.value)}>
              {lineIds.map((id, i) => (
                <option key={id} value={id}>
                  {lineNames[i] || `Line ${i + 1}`}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="nq-field">
          <span className="nq-label">Buyer</span>
          <select 
          name="buyer" 
          value={values.buyer}
          onChange={handleChange}
          disabled={buyersLoading || !!buyersError}
          required
          >
            <option value="">
              {buyersLoading ? "Loading buyers..." : "Select buyer"}
            </option>
            {buyers.map((b) => (
              <option key={b.id} value={b.name}>
                {b.name}
              </option>
            ))}
          </select>
          {buyersError && (
            <span className="nq-hint" role="alert" style={{ color: "#c62828", fontWeight: 600 }}>
              {buyersError}{" "}
              <button type="button" onClick={reloadBuyers} style={{ minHeight: 44, font: "inherit", textDecoration: "underline", background: "none", border: 0, color: "#3748a1", cursor: "pointer" }}>
                Retry
              </button>
            </span>
          )}
        </label>

        {FIELDS.map((f) => (
          <label key={f.name} className="nq-field">
            <span className="nq-label">{f.label}</span>
            <input
              name={f.name}
              type="text"
              inputMode={f.numeric ? "numeric" : "text"}
              placeholder={f.placeholder}
              value={values[f.name]}
              onChange={handleChange}
              autoComplete="off"
              required
            />
          </label>
        ))}

        {withTransfer && (
          <label className="nq-field">
            <span className="nq-label">Transfer</span>
            <input
              name="transfer"
              type="text"
              inputMode="numeric"
              placeholder="Quantity to transfer"
              value={values.transfer}
              onChange={handleChange}
              autoComplete="off"
              required
            />
          </label>
        )}

        {withCartons && (
          <label className="nq-field">
            <span className="nq-label">Cartons checked today</span>
            <input
              name="cartons"
              type="text"
              inputMode="numeric"
              placeholder="Number of cartons"
              value={values.cartons}
              onChange={handleChange}
              autoComplete="off"
              required
            />
          </label>
        )}

        <button type="submit" className="nq-submit" disabled={hourly && hours.length === 0}> 
          Start QC Check
        </button>
      </form>
    </main>
  );
}
