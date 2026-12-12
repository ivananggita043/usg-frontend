import { useState } from "react";
import StatusBar from "./StatusBar.jsx";
import {
  INSPECTION_LEVEL,
  createFinalInspection,
  friendlyFinalError,
} from "../api/finalInspection.js";
import "./FinalInspection.css";
import "./FinalAdditional.css";

const digits = (s) => s.replace(/\D/g, "");

// draft = isian halaman 1-3 (draft.request siap dikirim ke backend)
// initial = { carton, inspector } bila kembali dari halaman Defects
export default function FinalAdditional({
  draft,
  initial,
  defaultInspector = "",
  onBack,
  onSubmitted,
}) {
  const [carton, setCarton] = useState(initial?.carton ?? "");
  const [inspector, setInspector] = useState(
    initial?.inspector ?? defaultInspector,
  );
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setTried(true);
    setError("");
    if (!draft?.request)
      return setError(
        "The previous pages are empty. Please go back and fill them in.",
      );
    if (!inspector.trim()) return setError("Please enter the inspector name.");

    setBusy(true);
    try {
      const payload = {
        ...draft.request,
        inspectionLevel: INSPECTION_LEVEL,
        cartonSampling: carton === "" ? null : Number(carton),
        inspectedBy: inspector.trim(),
      };
      const saved = await createFinalInspection(payload);
      onSubmitted?.(saved, { carton, inspector: inspector.trim() });
    } catch (e) {
      setError(friendlyFinalError(e));
      setBusy(false);
    }
  };

  const back = () => onBack?.({ carton, inspector });

  return (
    <main className="fi">
      <StatusBar />

      <header className="fi-head">
        <button
          type="button"
          className="fi-back"
          aria-label="Back"
          onClick={back}
          disabled={busy}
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
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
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

        <section className="fi-card" aria-labelledby="fx-title">
          <h2 id="fx-title" className="fi-h">
            Additional Information
          </h2>

          <div className="fx-grid">
            <div>
              <label className="fi-l" htmlFor="fx-carton">
                Carton sampling
              </label>
              <input
                id="fx-carton"
                className="fi-in"
                inputMode="numeric"
                placeholder="0"
                value={carton}
                disabled={busy}
                onChange={(e) => setCarton(digits(e.target.value))}
              />
              <p className="fi-hint">Number of cartons checked. Optional.</p>
            </div>

            <div>
              <label className="fi-l" htmlFor="fx-inspector">
                Inspected by
              </label>
              <input
                id="fx-inspector"
                className={`fi-in${tried && !inspector.trim() ? " bad" : ""}`}
                value={inspector}
                maxLength={100}
                autoComplete="off"
                placeholder="Inspector name"
                disabled={busy}
                aria-invalid={tried && !inspector.trim() ? true : undefined}
                onChange={(e) => setInspector(e.target.value)}
              />
            </div>
          </div>
        </section>

        <div className="fi-actions">
          <button
            type="button"
            className="fi-btn outline"
            onClick={back}
            disabled={busy}
          >
            Back
          </button>
          <button
            type="button"
            className="fi-btn primary"
            onClick={submit}
            disabled={busy}
          >
            {busy ? "Submitting…" : "Submit"}
          </button>
        </div>
      </div>
    </main>
  );
}
