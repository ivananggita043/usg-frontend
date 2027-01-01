
import { useState } from "react";
import StatusBar from "./StatusBar.jsx";
import {
  createInlineInspection,
  updateInlineInspection,
  friendlyInlineError,
} from "../api/inlineInspection.js";

import "./DashboardUser.css";
import "./FinalInspection.css";
import "./InlineAdditional.css";

export default function InlineAdditional({
  draft,
  initial,
  defaultInspector = "",
  editId = null,
  onBack,
  onSubmitted,
}) {
  const [result, setResult] = useState(initial?.result ?? "");
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [inspector, setInspector] = useState(
    initial?.inspector ?? defaultInspector
  );

  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const values = () => ({
    result,
    comment,
    inspector,
  });

  const back = () => onBack?.(values());

  const submit = async () => {
    setTried(true);
    setError("");

    if (!draft?.request) {
      setError(
        "Previous inspection details are missing. Please go back and complete the required information."
      );
      return;
    }

    if (!inspector.trim()) {
      setError("Please enter the inspector name.");
      return;
    }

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

  return (
    <main className="fi ix-page">
      <StatusBar />

      <div className="fi-inner">
        <header className="dash-head fi-head">
          <div>
            <h1 className="dash-greeting">Final Inspection</h1>
            <p className="dash-area">
              PRE & FINAL QUALITY CONTRO
            </p>
          </div>
        </header>

        <div className="fi-body">
          {error && (
            <p className="fi-error" role="alert">
              {error}
            </p>
          )}

          <section className="fi-card ix-card">
            {/* Card Header */}
            <div className="ix-card-head">
              <div>
                <h2 className="fi-h">
                  Inspection Summary
                </h2>
              </div>

              {/* <span className="ix-step">FINAL</span> */}
            </div>

            <div className="ix-divider" />

            {/* Inspection Details */}
            <div className="ix-grid">
              {/* Inspection Outcome */}
              <div className="ix-field">
                <label className="fi-l" htmlFor="ix-result">
                  Inspection Outcome
                </label>

                <div className="ix-select">
                  <select
                    id="ix-result"
                    value={result}
                    disabled={busy}
                    onChange={(e) => setResult(e.target.value)}
                  >
                    <option value="">Select outcome</option>
                    <option value="PASS">Accepted</option>
                    <option value="REJECT">Rejected</option>
                  </select>
                </div>
              </div>

              {/* Inspector Name */}
              <div className="ix-field">
                <label className="fi-l" htmlFor="ix-inspector">
                  Inspector Name <span className="ix-required">*</span>
                </label>

                <input
                  id="ix-inspector"
                  type="text"
                  className={`fi-in ix-input${tried && !inspector.trim() ? " bad" : ""
                    }`}
                  value={inspector}
                  maxLength={150}
                  autoComplete="off"
                  placeholder="Enter inspector name"
                  disabled={busy}
                  aria-invalid={
                    tried && !inspector.trim() ? true : undefined
                  }
                  onChange={(e) => setInspector(e.target.value)}
                />

                {tried && !inspector.trim() && (
                  <small className="ix-field-error">
                    Inspector name is required.
                  </small>
                )}
              </div>
            </div>

            {/* Inspection Remarks */}
            <div className="ix-field ix-comment-field">
              <div className="ix-label-row">
                <label className="fi-l" htmlFor="ix-comment">
                  Inspection Remarks
                </label>

                <span className="ix-optional">
                  Optional
                </span>
              </div>

              <textarea
                id="ix-comment"
                className="fi-in ix-textarea"
                rows={4}
                maxLength={1000}
                placeholder="Enter any relevant inspection remarks..."
                value={comment}
                disabled={busy}
                onChange={(e) => setComment(e.target.value)}
              />

              <span className="ix-counter">
                {comment.length} / 1000 characters
              </span>
            </div>
          </section>

          {/* Actions */}
          <div className="fi-actions ix-actions">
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
              className="fi-btn primary ix-submit-btn"
              onClick={submit}
              disabled={busy}
            >
              {busy
                ? editId
                  ? "Saving..."
                  : "Submitting..."
                : editId
                  ? "Save Changes"
                  : "Submit Inspection"}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
