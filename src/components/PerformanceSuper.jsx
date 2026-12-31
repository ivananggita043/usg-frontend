import { useEffect, useMemo, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import PageMenu from "./PageMenu.jsx";
import { fetchSectionsPerformance, ON_TARGET } from "../api/performance.js";
import { SECTIONS } from "../config/sections.js";
import "./DashboardUser.css";
import "./Users.css";
import QcHourly from "./QcHourly.jsx";
import "./Performance.css";
import "./PerformanceSuper.css";

const TZ = "Asia/Jakarta";
const todayISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: TZ });

/* ---------- tanggal ---------- */
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const addDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const weekStart = (iso) =>
  addDays(iso, -((new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7));
const monthStart = (iso) => `${iso.slice(0, 8)}01`;
const monthEnd = (iso) => {
  const [y, m] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
const rangeOf = (mode, a) =>
  mode === "daily"
    ? [a, a]
    : mode === "weekly"
      ? [weekStart(a), addDays(weekStart(a), 6)]
      : [monthStart(a), monthEnd(a)];
const shift = (mode, a, dir) =>
  mode === "daily"
    ? addDays(a, dir)
    : mode === "weekly"
      ? addDays(a, 7 * dir)
      : dir < 0
        ? addDays(monthStart(a), -1)
        : addDays(monthEnd(a), 1);
const parts = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m: m - 1, d, w: new Date(`${iso}T12:00:00Z`).getUTCDay() };
};
const label = (mode, [from, to]) => {
  const a = parts(from),
    b = parts(to);
  if (mode === "daily") return `${DAYS[a.w]}, ${a.d} ${MONTHS[a.m]} ${a.y}`;
  if (mode === "monthly") return `${MONTHS[a.m]} ${a.y}`;
  const sa = `${a.d} ${MONTHS[a.m].slice(0, 3)}${a.y !== b.y ? ` ${a.y}` : ""}`;
  return `${sa} – ${b.d} ${MONTHS[b.m].slice(0, 3)} ${b.y}`;
};

/* ---------- tampilan ---------- */
const fmt = (n) => Number(n || 0).toLocaleString("en-US");
const secName = (k) => SECTIONS[k]?.label ?? k;
// merah < 60 (not on target), oranye 60-79, hijau >= 80. Teks persen selalu ikut ditampilkan.
const toneOf = (r) =>
  r == null ? "none" : r >= 80 ? "ok" : r >= ON_TARGET ? "warn" : "bad";
const TONE_TEXT = {
  ok: "On target",
  warn: "On target, needs attention",
  bad: "Not on target",
  none: "No data",
};
// satu garis per section; dibedakan juga dengan pola garis (bukan warna saja)
const SERIES = {
  sewing: { color: "#3748a1", dash: "" },
  washing: { color: "#0e7490", dash: "7 3" },
  finishing: { color: "#b45309", dash: "2 3" },
  packing: { color: "#7c3aed", dash: "9 3 2 3" },
};

/* ---------- grafik garis (Weekly dan Monthly): satu garis per section ---------- */
const W = 320,
  H = 180,
  PL = 34,
  PR = 10,
  PT = 14,
  PB = 28;
function SectionLines({ sections, loading, mode, range }) {
  // sumbu x = semua tanggal dalam rentang yang punya data di salah satu section
  const dates = [
    ...new Set(sections.flatMap((s) => s.trend.map((t) => t.date))),
  ].sort();
  const any = sections.some((s) => s.trend.some((t) => t.rate != null));
  if (dates.length === 0 || !any) {
    return (
      <p className="pf-empty">
        {loading ? "Loading…" : "No data to chart for this period."}
      </p>
    );
  }
  const all = sections.flatMap((s) =>
    s.trend.map((t) => t.rate).filter((r) => r != null),
  );
  const top = Math.max(100, Math.ceil(Math.max(...all) / 20) * 20);
  const n = dates.length;
  const x = (i) =>
    PL + (n === 1 ? (W - PL - PR) / 2 : (i * (W - PL - PR)) / (n - 1));
  const y = (r) => PT + (1 - r / top) * (H - PT - PB);
  const step = mode === "weekly" ? 1 : Math.ceil(n / 7);
  const dayText = (d) =>
    mode === "weekly"
      ? `${DAYS[parts(d).w]} ${parts(d).d}`
      : String(parts(d).d);

  return (
    <>
      <svg
        className="pf-line"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Daily performance of ${sections.map((s) => secName(s.key)).join(", ")} for ${label(mode, range)}`}
      >
        {[0, 50, 100]
          .filter((v) => v <= top)
          .map((v) => (
            <g key={v}>
              <line
                x1={PL}
                x2={W - PR}
                y1={y(v)}
                y2={y(v)}
                className={v === 100 ? "pf-g100" : "pf-g"}
              />
              <text x={PL - 6} y={y(v) + 4} textAnchor="end" className="pf-ax">
                {v}%
              </text>
            </g>
          ))}
        <line
          x1={PL}
          x2={W - PR}
          y1={y(ON_TARGET)}
          y2={y(ON_TARGET)}
          className="pf-gtarget"
        />
        {sections.map((s) => {
          const byDate = new Map(s.trend.map((t) => [t.date, t.rate]));
          const segs = [];
          let cur = [];
          dates.forEach((d, i) => {
            const r = byDate.get(d);
            if (r == null) {
              if (cur.length) segs.push(cur);
              cur = [];
            } else cur.push([x(i), y(r)]);
          });
          if (cur.length) segs.push(cur);
          const st = SERIES[s.key];
          return (
            <g key={s.key} stroke={st.color} fill={st.color}>
              {segs.map((sg, i) =>
                sg.length > 1 ? (
                  <polyline
                    key={i}
                    points={sg.map((p) => p.join(",")).join(" ")}
                    className="pf-sline"
                    strokeDasharray={st.dash}
                  />
                ) : null,
              )}
              {segs.flat().map(([cx, cy], i) => (
                <circle
                  key={i}
                  cx={cx}
                  cy={cy}
                  r={n > 16 ? 2.5 : 3.5}
                  stroke="#fff"
                  strokeWidth="1"
                />
              ))}
            </g>
          );
        })}
        {dates.map((d, i) =>
          i % step === 0 || i === n - 1 ? (
            <text
              key={d}
              x={x(i)}
              y={H - 8}
              textAnchor={i === n - 1 && n > 1 ? "end" : "middle"}
              className="pf-ax"
            >
              {dayText(d)}
            </text>
          ) : null,
        )}
      </svg>
      <ul className="pf-legend">
        {sections.map((s) => (
          <li key={s.key}>
            <svg width="30" height="8" viewBox="0 0 30 8" aria-hidden="true">
              <line
                x1="1"
                y1="4"
                x2="29"
                y2="4"
                stroke={SERIES[s.key].color}
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={SERIES[s.key].dash}
              />
            </svg>
            {secName(s.key)}
          </li>
        ))}
        <li className="pf-legend-t">Dotted line = {ON_TARGET}% target</li>
      </ul>
    </>
  );
}

export default function PerformanceSuper({ onBack }) {
  const [mode, setMode] = useState("daily");
  const [anchor, setAnchor] = useState(todayISO);
  const [sort, setSort] = useState("low");
  const [view, setView] = useState("main");
  const [open, setOpen] = useState(null);
  const [state, setState] = useState({ loading: true, error: "", data: null });
  const [tick, setTick] = useState(0);

  const range = useMemo(() => rangeOf(mode, anchor), [mode, anchor]);
  const today = todayISO();
  const nextDisabled = range[1] >= today;

  useEffect(() => {
    const ctrl = new AbortController();
    setState((p) => ({ ...p, loading: true, error: "" }));
    setOpen(null);
    fetchSectionsPerformance({
      start: range[0],
      end: range[1] > today ? today : range[1], // backend menolak tanggal masa depan
      withTrend: mode !== "daily",
      signal: ctrl.signal,
    })
      .then((data) => setState({ loading: false, error: "", data }))
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setState({
          loading: false,
          error: e?.message || "Failed to load performance.",
          data: null,
        });
      });
    return () => ctrl.abort();
  }, [mode, range[0], range[1], tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const data = state.data;
  const secs = data?.sections ?? [];
  const withData = secs.filter((s) => s.rate != null);
  const onTarget = withData.filter((s) => s.rate >= ON_TARGET).length;
  const offTarget = withData.length - onTarget;

  const sorted = useMemo(() => {
    const l = [...secs];
    const v = (x) =>
      x.rate == null ? (sort === "low" ? Infinity : -Infinity) : x.rate; // tanpa data selalu di bawah
    return l.sort((a, b) => (sort === "low" ? v(a) - v(b) : v(b) - v(a)));
  }, [secs, sort]);

  const avgTone = toneOf(data?.avg);
  const scale = Math.max(100, ...secs.map((s) => s.rate ?? 0));

  return (
    <main className="dash us-bg">
      <StatusBar />
      <div className="dash-inner us pf pfs">
        <header className="dash-head us-header pf-header">
          <div className="us-heading">
            <div>
              <h1 className="dash-greeting">
                <span className="code">Performance</span>
              </h1>

              <p className="dash-area">Monitor performance and productivity</p>
            </div>
          </div>

          <PageMenu active="performance" />
        </header>

        <div className="pf-grid">
          <div className="pf-side">
            <div className="pf-tabs" role="tablist" aria-label="Period">
              {[
                ["daily", "DAILY"],
                ["weekly", "WEEKLY"],
                ["monthly", "MONTHLY"],
              ].map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={mode === k}
                  className={mode === k ? "on" : ""}
                  onClick={() => {
                    setMode(k);
                    setAnchor(todayISO());
                  }}
                >
                  {l}
                </button>
              ))}
            </div>

            <div className="pf-nav">
              <button
                type="button"
                aria-label="Previous period"
                onClick={() => setAnchor(shift(mode, anchor, -1))}
              >
                ‹
              </button>
              <span>{label(mode, range)}</span>
              <button
                type="button"
                aria-label="Next period"
                disabled={nextDisabled}
                onClick={() => setAnchor(shift(mode, anchor, 1))}
              >
                ›
              </button>
            </div>

            <div className="pf-stats">
              <div className={`pf-stat avg ${avgTone}`}>
                <b>{data?.avg == null ? "–" : `${Math.round(data.avg)}%`}</b>
                <span>Avg perf.</span>
              </div>
              <div className="pf-stat act">
                <b>
                  {data && withData.length
                    ? `${onTarget}/${withData.length}`
                    : "–"}
                </b>
                <span>Section on target</span>
              </div>
              <div className={`pf-stat off${offTarget === 0 ? " zero" : ""}`}>
                <b>
                  {data && withData.length
                    ? `${offTarget}/${withData.length}`
                    : "–"}
                </b>
                <span>Not on target</span>
              </div>
            </div>

            <section
              className="pf-chart"
              aria-label={
                mode === "daily"
                  ? "Performance per section"
                  : "Performance trend per section"
              }
            >
              <h2 className="pf-h">
                {mode === "daily"
                  ? "Performance per section"
                  : "Performance trend per section"}
              </h2>
              {mode === "daily" ? (
                secs.length === 0 ? (
                  <p className="pf-empty">
                    {state.loading ? "Loading…" : "No data to chart."}
                  </p>
                ) : (
                  <div className="pf-chart-scroll">
                    <div className="pf-bars sec">
                      {secs.map((s) => {
                        const t = toneOf(s.rate);
                        const h =
                          s.rate == null
                            ? 0
                            : Math.max(
                                2,
                                (Math.min(s.rate, scale) / scale) * 100,
                              );
                        return (
                          <div key={s.key} className="pf-col">
                            <span className={`pf-v ${t}`}>
                              {s.rate == null ? "–" : `${Math.round(s.rate)}%`}
                            </span>
                            <div className="pf-track">
                              <i className={t} style={{ height: `${h}%` }} />
                            </div>
                            <span className="pf-n">{secName(s.key)}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )
              ) : (
                <SectionLines
                  sections={secs}
                  loading={state.loading}
                  mode={mode}
                  range={range}
                />
              )}
            </section>
          </div>

          <div className="pf-main">
            {mode === "daily" && (
              <div className="pf-view" role="group" aria-label="View">
                <button type="button" className={view === "main" ? "on" : ""} aria-pressed={view === "main"} onClick={() => setView("main")}>
                  By section
                </button>
                <button type="button" className={view === "qc" ? "on" : ""} aria-pressed={view === "qc"} onClick={() => setView("qc")}>
                  By QC (hourly)
                </button>
              </div>
            )}
            {mode === "daily" && view === "qc" ? (
              <QcHourly date={anchor} isSuper={true} ownSection={undefined} />
            ) : (
            <>
            <div className="pf-listhead">
              <span>Section {"\u00B7"} Tap for details</span>

              <div className="pf-sort">
                <button
                  type="button"
                  className={sort === "high" ? "on" : ""}
                  aria-pressed={sort === "high"}
                  onClick={() => setSort("high")}
                >
                  Highest First
                </button>

                <button
                  type="button"
                  className={sort === "low" ? "on" : ""}
                  aria-pressed={sort === "low"}
                  onClick={() => setSort("low")}
                >
                  Lowest First
                </button>
              </div>
            </div>

            {state.loading && (
              <p className="pf-empty" role="status">
                Loading performance…
              </p>
            )}
            {state.error && (
              <p className="pf-error" role="alert">
                {state.error}{" "}
                <button
                  type="button"
                  className="pf-retry"
                  onClick={() => setTick((t) => t + 1)}
                >
                  Retry
                </button>
              </p>
            )}

            <ul className="pf-list">
              {!state.loading &&
                sorted.map((s) => {
                  const t = toneOf(s.rate);
                  const isOpen = open === s.key;
                  return (
                    <li key={s.key}>
                      <button
                        type="button"
                        className={`pf-card ${t}`}
                        aria-expanded={isOpen}
                        onClick={() => setOpen(isOpen ? null : s.key)}
                      >
                        <span className="pf-top">
                          <b>{secName(s.key)}</b>
                          <span className={`pf-pill ${t}`}>
                            {s.rate == null ? "–" : `${Math.round(s.rate)}%`}
                          </span>
                        </span>
                        <span className="pf-sub">
                          {s.target > 0
                            ? `${s.actual}/${s.target} unit`
                            : "No data for this period"}
                        </span>
                        <span className="pf-bar">
                          <i
                            className={t}
                            style={{
                              width: `${s.rate == null ? 0 : Math.min(100, s.rate)}%`,
                            }}
                          />
                        </span>
                      </button>
                      {isOpen && (
                        <dl className="pf-detail">
                          <div>
                            <dt>Status</dt>
                            <dd>{TONE_TEXT[t]}</dd>
                          </div>
                          <div>
                            <dt>Actual</dt>
                            <dd>{fmt(s.actual)} unit</dd>
                          </div>
                          <div>
                            <dt>Target</dt>
                            <dd>
                              {s.target > 0 ? `${fmt(s.target)} unit` : "–"}
                            </dd>
                          </div>
                          <div>
                            <dt>Remaining</dt>
                            <dd>{fmt(s.remaining)} unit</dd>
                          </div>
                          <div>
                            <dt>Operators</dt>
                            <dd>{s.operators}</dd>
                          </div>
                          <div>
                            <dt>Completed days</dt>
                            <dd>{s.operatorDays}</dd>
                          </div>
                        </dl>
                      )}
                    </li>
                  );
                })}
            </ul>
            </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
