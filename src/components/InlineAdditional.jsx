import { useState } from "react";
import StatusBar from "./StatusBar.jsx";
import {
  createInlineInspection,
  updateInlineInspection,
  friendlyInlineError,
} from "../api/inlineInspection.js";
import "./FinalInspection.css";
import "./InlineAdditional.css";

// draft = isian halaman 1-3 alur Inline (draft.request siap dikirim ke backend)
// initial = { result, comment, inspector } bila kembali dari halaman Defects
export default function InlineAdditional({ draft, initial, defaultInspector = "", editId = null, onBack, onSubmitted }) {
  const [result, setResult] = useState(initial?.result ?? "");
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [inspector, setInspector] = useState(initial?.inspector ?? defaultInspector);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const values = () => ({ result, comment, inspector });

  const submit = async () => {
    setTried(true);
    setError("");
    if (!draft?.request) return setError("The previous pages are empty. Please go back and fill them in.");
    if (!inspector.trim()) return setError("Please enter the inspector name.");

    setBusy(true);
    try {
      const payload = {
        ...draft.request,
        inspectionResult: result || null,
        additionalComment: comment.trim() || null,
        inspector: inspector.trim(),
      };
      const saved = editId
        ? await updateInlineInspection(editId, payload)
        : await createInlineInspection(payload);
      onSubmitted?.(saved, values());
    } catch (e) {
      setError(friendlyInlineError(e));
      setBusy(false);
    }
  };

  const back = () => onBack?.(values());

  return (
    <main className="fi">
      <StatusBar />

      <header className="fi-head">
        <button type="button" className="fi-back" aria-label="Back" onClick={back} disabled={busy}>
          <svg width="12" height="20" viewBox="0 0 12 20" fill="none" aria-hidden="true">
            <path d="M10 2 2 10l8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <h1 className="fi-title">{editId ? "Edit Final Inspection" : "Final Inspection"}</h1>
      </header>

      <div className="fi-body">
        {error && (
          <p className="fi-error" role="alert">
            {error}
          </p>
        )}

        <section className="fi-card" aria-labelledby="ix-title">
          <h2 id="ix-title" className="fi-h">Additional Information</h2>

          <div className="ix-grid">
            <div>
              <label className="fi-l" htmlFor="ix-result">Result</label>
              <div className="fi-sel">
                <select id="ix-result" value={result} disabled={busy} onChange={(e) => setResult(e.target.value)}>
                  <option value="">No result</option>
                  <option value="PASS">Pass</option>
                  <option value="REJECT">Reject</option>
                </select>
              </div>
            </div>

            <div>
              <label className="fi-l" htmlFor="ix-inspector">Inspected by</label>
              <input
                id="ix-inspector"
                className={`fi-in${tried && !inspector.trim() ? " bad" : ""}`}
                value={inspector}
                maxLength={150}
                autoComplete="off"
                placeholder="Inspector name"
                disabled={busy}
                aria-invalid={tried && !inspector.trim() ? true : undefined}
                onChange={(e) => setInspector(e.target.value)}
              />
            </div>
          </div>

          <label className="fi-l" htmlFor="ix-comment">Additional comment</label>
          <textarea
            id="ix-comment"
            className="fi-in ix-ta"
            rows={4}
            maxLength={1000}
            placeholder="Optional"
            value={comment}
            disabled={busy}
            onChange={(e) => setComment(e.target.value)}
          />
        </section>

        <div className="fi-actions">
          <button type="button" className="fi-btn outline" onClick={back} disabled={busy}>
            Back
          </button>
          <button type="button" className="fi-btn primary" onClick={submit} disabled={busy}>
            {busy ? (editId ? "Saving…" : "Submitting…") : editId ? "Save changes" : "Submit"}
          </button>
        </div>
      </div>
    </main>
  );
}
