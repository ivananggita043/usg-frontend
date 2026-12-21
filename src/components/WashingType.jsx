import StatusBar from "./StatusBar.jsx";
import "./NewQcCheck.css";
import "./WashingType.css";

const TYPES = [
  { key: "BULK", title: "Bulk", desc: "Regular washing of production lots" },
  { key: "REPAIR", title: "Repair", desc: "Re-washing of garments that failed QC" },
];

export default function WashingType({ onBack, onPick }) {
  return (
    <main className="newqc">
      <div className="newqc-frame">
        <StatusBar />

        <header className="newqc-head">
          <div className="newqc-icon" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none"
              stroke="currentColor" strokeWidth="2"
              strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z" />
            </svg>
          </div>

          <div className="newqc-heading">
            <h1 className="newqc-title">Washing Type</h1>
            <p className="newqc-sub">Choose the washing process</p>
          </div>
        </header>
        <div className="wt">
          <p className="wt-sub">What kind of washing are you checking?</p>

          {TYPES.map((t) => (
            <button
              key={t.key}
              type="button"
              className="wt-card"
              onClick={() => onPick(t.key)}
            >
              <strong>{t.title}</strong>
              <span>{t.desc}</span>
            </button>
          ))}

          <button
            type="button"
            className="nq-cancel wt-cancel"
            onClick={onBack}
          >
            Cancel
          </button>
        </div>
      </div>
    </main>
  );
}