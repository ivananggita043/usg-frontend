import { useEffect, useState } from "react";
import "./SewingDayDetail.css";

const num = (v) => (Number(v) || 0).toLocaleString("en-US");
const pct = (n) =>
  `${Number(n).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;
const level = (p) => (p >= 90 ? "good" : p >= 80 ? "warn" : "bad");

const COLORS = ["#4674b8", "#74c0d0", "#2d4d68", "#a8c5e2", "#66a7dc", "#80cbe0"];
const LIMIT = 10;

export default function SewingDayDetail({
  detail,
  lines,
  isToday,
  dateLabel,
  showPerformance = true,
}) {
  const [more, setMore] = useState(false);

  useEffect(() => {
    setMore(false);
  }, [dateLabel]);

  if (detail.loading) return <p className="empty">Loading details…</p>;
  if (detail.error)
    return (
      <p className="empty" role="alert">
        {detail.error}
      </p>
    );

  const d = detail.data ?? { lines: [], hours: [], checks: [] };
  const byName = Object.fromEntries(
    d.lines.map((l) => [String(l.name).toUpperCase(), l]),
  );
  const rank = [...d.lines].sort((a, b) => b.rate - a.rate || b.qty - a.qty);

  const shown = more ? d.checks : d.checks.slice(0, LIMIT);

  return (
    <>
      {/* 1. top 3 defect per line */}
      {rank.length > 0 && (
        <section className="cut-section">
          <h2 className="recent-title">Top 3 Defects per Line</h2>
          <ul className="sld-list">
            {rank.map((l, i) => {
              const max = Math.max(1, ...l.topDefects.map((x) => x.count));
              return (
                <li
                  key={l.name}
                  className="sld-line"
                  style={{ "--accent": COLORS[i % COLORS.length] }}
                >
                  <div className="sld-head">
                    <span className="sld-nm">{l.name}</span>
                    <span className="sld-rate">{pct(l.rate)}</span>
                  </div>
                  <span className="sld-meta">
                    {num(l.qty)} pcs inspected · {num(l.defects)} defects
                  </span>
                  {l.topDefects.length === 0 ? (
                    <p className="sld-empty">No defects found.</p>
                  ) : (
                    <ol className="sld-top">
                      {l.topDefects.map((x, k) => (
                        <li key={`${x.area}|${x.name}`}>
                          <span className="sld-rank">{k + 1}</span>
                          <div className="sld-grow">
                            <div className="row">
                              <span>
                                {x.area ? (
                                  <small className="sd-darea">{x.area}</small>
                                ) : null}
                                {x.name}
                              </span>
                              <b>{num(x.count)}</b>
                            </div>
                            <div className="bar">
                              <i style={{ width: `${(x.count / max) * 100}%` }} />
                            </div>
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* 3. performa per line (bisa dibuka) */}
      {showPerformance && (
        <section className="cut-section">
          <h2 className="recent-title">
            {isToday ? "Today’s Line Performance" : `Line Performance – ${dateLabel}`}
          </h2>
          {lines.length === 0 ? (
            <p className="empty">No data for this date.</p>
          ) : (
            <>
              <ul className="card perf">
                {lines.map((l) => {
                  const info = byName[String(l.name).toUpperCase()];
                  return (
                    <li key={l.name} className={`perf-row ${level(l.pct)}`}>
                      <details className="pp">
                        <summary>
                          <div className="top">
                            <span className="nm">{l.name}</span>
                            <strong>{l.pct}%</strong>
                          </div>
                          <div className="bar" aria-hidden="true">
                            <i style={{ width: `${l.pct}%` }} />
                          </div>
                        </summary>
                        {info ? (
                          <dl>
                            <div>
                              <dt>Checks</dt>
                              <dd>{num(info.inspections)}</dd>
                            </div>
                            <div>
                              <dt>Inspected</dt>
                              <dd>{num(info.qty)} pcs</dd>
                            </div>
                            <div>
                              <dt>Defects</dt>
                              <dd>{num(info.defects)}</dd>
                            </div>
                            <div>
                              <dt>Defect rate</dt>
                              <dd>{pct(info.rate)}</dd>
                            </div>
                          </dl>
                        ) : (
                          <p>No detail for this line.</p>
                        )}
                      </details>
                    </li>
                  );
                })}
              </ul>
              <p className="perf-legend">
                Green 90% above · Orange 80–89% · Red below 80%
              </p>
            </>
          )}
        </section>
      )}

      {/* 4. daftar inspeksi hari itu */}
      <section className="cut-section">
        <h2 className="recent-title">Inspections</h2>
        {d.checks.length === 0 ? (
          <p className="hs-empty">No inspections for this date.</p>
        ) : (
          <>
            <ul className="hs-list">
              {shown.map((c) => (
                <li key={c.key} className="hs-card">
                  <span className="hs-id">{c.id}</span>
                  <span className="hs-badges">
                    <span className="hs-badge buyer">{c.buyer}</span>
                    <span className={`hs-badge ${c.defects > 0 ? "reject" : "pass"}`}>
                      {c.defects > 0 ? `${num(c.defects)} defects` : "Pass"}
                    </span>
                  </span>
                  <span className="hs-meta">
                    {c.line} - {c.time} - {c.style}
                  </span>
                  <span className="hs-meta r">{num(c.qty)} pcs inspected</span>
                </li>
              ))}
            </ul>
            {d.checks.length > LIMIT && (
              <button
                type="button"
                className="sd-more"
                onClick={() => setMore((m) => !m)}
              >
                {more ? "Show fewer" : `Show all (${d.checks.length})`}
              </button>
            )}
          </>
        )}
      </section>
    </>
  );
}
