import { useState } from "react";
import StatusBar from "./StatusBar.jsx";
import {
  createFinalInspection,
  updateFinalInspection,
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
  editId = null,
  onBack,
  onSubmitted,
}) {
  const [carton, setCarton] = useState(initial?.carton ?? "");
  const [inspector, setInspector] = useState(
    initial?.inspector ?? defaultInspector,
  );
  const [comment, setComment] = useState(initial?.comment ?? "");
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

    if (!inspector.trim())
      return setError("Please enter the inspector name.");

    setBusy(true);

    try {
      const payload = {
        ...draft.request,
        cartonSampling: carton === "" ? null : Number(carton),
        inspectedBy: inspector.trim(),
        additionalComment: comment.trim() || null,
      };

      const saved = editId
        ? await updateFinalInspection(editId, payload)
        : await createFinalInspection(payload);
      onSubmitted?.(saved, {
        carton,
        inspector: inspector.trim(),
        comment: comment.trim(),
      });
    } catch (e) {
      setError(friendlyFinalError(e));
      setBusy(false);
    }
  };

  const back = () => onBack?.({ carton, inspector, comment });

  return (
    <main className="fi">
      <StatusBar />

      <div className="fi-inner">
        <header className="dash-head fi-head">
          <div>
            <h1 className="dash-greeting">
              {editId ? "Edit Final Inspection" : "Final Inspection"}
            </h1>
            <p className="dash-area">PRE & FINAL QUALITY CONTROL</p>
          </div>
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

            <label className="fi-l" htmlFor="fx-comment">
              Additional comment
            </label>
            <textarea
              id="fx-comment"
              className="fi-in fx-comment"
              rows={4}
              maxLength={1000}
              placeholder="Notes about this inspection. Optional."
              value={comment}
              disabled={busy}
              onChange={(e) => setComment(e.target.value)}
            />
            <p className="fi-hint">{comment.length}/1000</p>
          </section>

          <div className="fi-actions">
            <button
              type="button"
              className="fi-btn"
              onClick={back}
              disabled={busy}
            >
              Back
            </button>
            <button
              type="button"
              className="fi-btn submit"
              onClick={submit}
              disabled={busy}
            >
              {busy ? (editId ? "Saving…" : "Submitting…") : editId ? "Save changes" : "Submit"}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}