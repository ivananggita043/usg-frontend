import { useState } from "react";
import StatusBar from "./StatusBar.jsx";
import { useFinalStats, passRate } from "../api/finalStats.js";
import "./FinalStats.css";

const pad = (n) => String(n).padStart(2, "0");
const now = new Date();
const THIS_MONTH = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
const num = (n) => Number(n ?? 0).toLocaleString("en-US");

// kind "pre": Release/Reject. kind "inline": Pass/Reject.
function Block({ title, passLabel, data }) {
  const decided = data.pass + data.reject;
  const total = decided + data.none;
  return (
    <section className="card fs-card" aria-label={title}>
      <h2 className="fs-h">{title}</h2>

      <div className="fs-big">
        <strong>{passRate(data)}%</strong>
        <span>{passLabel.toLowerCase()} rate ({num(decided)} decided of {num(data.count)} inspections)</span>
      </div>

      <div className="fs-split" role="img"
        aria-label={`${passLabel} ${data.pass}, reject ${data.reject}, no result ${data.none}`}>
        {total > 0 && (
          <>
            <i className="p" style={{ flexGrow: data.pass }} />
            <i className="r" style={{ flexGrow: data.reject }} />
            <i className="n" style={{ flexGrow: data.none }} />
          </>
        )}
      </div>

      <ul className="fs-legend">
        <li><span className="dot p" />{passLabel} <b>{num(data.pass)}</b></li>
        <li><span className="dot r" />Reject <b>{num(data.reject)}</b></li>
        <li><span className="dot n" />No result yet <b>{num(data.none)}</b></li>
      </ul>

      {data.groups.length > 0 && (
        <ul className="fs-groups">
          {data.groups.map((g) => (
            <li key={g.name}>
              <div className="top"><span>{g.name}</span><b>{passRate(g)}%</b></div>
              <p>{passLabel} {num(g.pass)} · Reject {num(g.reject)} · No result {num(g.none)}</p>
            </li>
          ))}
        </ul>
      )}
      {data.truncated && (
        <p className="fs-warn" role="alert">Only the first 3,000 inspections were counted.</p>
      )}
    </section>
  );
}

export default function FinalStats({ onBack }) {
  const [ym, setYm] = useState(THIS_MONTH);
  const { pre, inline, loading, error } = useFinalStats(ym);

  return (
    <main className="fs">
      <StatusBar />
      <header className="fs-head">
        <button type="button" className="fs-back" aria-label="Back" onClick={onBack}>
          <svg width="12" height="20" viewBox="0 0 12 20" fill="none" aria-hidden="true">
            <path d="M10 2 2 10l8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <h1 className="fs-title">Statistics · Final</h1>
      </header>

      <div className="fs-body">
        <label className="fs-month">
          <span>Month</span>
          <input type="month" value={ym} max={THIS_MONTH}
            onChange={(e) => e.target.value && setYm(e.target.value)} />
        </label>

        {loading && <p className="fs-msg">Loading…</p>}
        {error && <p className="fs-msg err" role="alert">{error}</p>}

        {pre && inline && !error && (
          <div className="fs-cols">
            <Block title="PRE & FINAL" passLabel="Release" data={pre} />
            {inline.failed ? (
              <section className="card fs-card" aria-label="IN LINE">
                <h2 className="fs-h">IN LINE</h2>
                <p className="fs-msg err" role="alert">{inline.failed}</p>
              </section>
            ) : (
              <Block title="IN LINE" passLabel="Pass" data={inline} />
            )}
          </div>
        )}
      </div>
    </main>
  );
}