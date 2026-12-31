import { useEffect, useMemo, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import PageMenu from "./PageMenu.jsx";
import { fetchPerformance, PERF_SECTIONS } from "../api/performance.js";
import { SECTIONS } from "../config/sections.js";
import { loadSession } from "../auth/session.js";
import "./DashboardUser.css";
import "./Users.css";
import QcHourly from "./QcHourly.jsx";
import "./Performance.css";

const TZ = "Asia/Jakarta";
const todayISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: TZ });

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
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
  return {
    y,
    m: m - 1,
    d,
    w: new Date(`${iso}T12:00:00Z`).getUTCDay(),
  };
};

const label = (mode, [from, to]) => {
  const a = parts(from);
  const b = parts(to);

  if (mode === "daily")
    return `${DAYS[a.w]}, ${a.d} ${MONTHS[a.m]} ${a.y}`;

  if (mode === "monthly")
    return `${MONTHS[a.m]} ${a.y}`;

  const sa = `${a.d} ${MONTHS[a.m].slice(0, 3)}${a.y !== b.y ? ` ${a.y}` : ""}`;
  return `${sa} - ${b.d} ${MONTHS[b.m].slice(0, 3)} ${b.y}`;
};

const fmt = (n) => Number(n || 0).toLocaleString("en-US");

const lineName = (n) =>
  (/^line/i.test(n) ? n.toUpperCase() : `LINE ${n.toUpperCase()}`);

const secLabel = (s) => String(SECTIONS[s]?.label ?? s ?? "");

const toneOf = (r) =>
  r == null ? "none" : r >= 80 ? "ok" : r >= 60 ? "warn" : "bad";

const TONE_TEXT = {
  ok: "On track",
  warn: "Needs attention",
  bad: "Far below target",
  none: "No target",
};

const naturalCmp = (a, b) =>
  a.name.localeCompare(b.name, undefined, { numeric: true });

const W = 320, H = 170, PL = 34, PR = 10, PT = 14, PB = 28;

function TrendChart({ trend, loading, mode }) {
  const pts = trend.filter((t) => t.rate != null);

  if (trend.length === 0 || pts.length === 0) {
    return (
      <p className="pf-empty">
        {loading ? "Loading\u2026" : "No data to chart for this period."}
      </p>
    );
  }

  const top = Math.max(
    100,
    Math.ceil(Math.max(...pts.map((t) => t.rate)) / 20) * 20
  );

  const x = (i) =>
    PL + (trend.length === 1
      ? (W - PL - PR) / 2
      : (i * (W - PL - PR)) / (trend.length - 1));

  const y = (r) => PT + (1 - r / top) * (H - PT - PB);

  const segs = [];
  let cur = [];

  trend.forEach((t, i) => {
    if (t.rate == null) {
      if (cur.length) segs.push(cur);
      cur = [];
    } else {
      cur.push(`${x(i).toFixed(1)},${y(t.rate).toFixed(1)}`);
    }
  });

  if (cur.length) segs.push(cur);

  const step = mode === "weekly" ? 1 : Math.ceil(trend.length / 7);

  const dayText = (d) =>
    mode === "weekly"
      ? `${DAYS[parts(d).w]} ${parts(d).d}`
      : String(parts(d).d);

  const hi = pts.reduce((a, b) => b.rate > a.rate ? b : a);
  const lo = pts.reduce((a, b) => b.rate < a.rate ? b : a);

  const dl = (t) =>
    `${DAYS[parts(t.date).w]} ${parts(t.date).d} ${MONTHS[parts(t.date).m].slice(0, 3)}`;

  return (
    <>
      <svg
        className="pf-line"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Daily performance, highest ${Math.round(hi.rate)}% on ${dl(hi)}, lowest ${Math.round(lo.rate)}% on ${dl(lo)}`}
      >
        {[0, 50, 100].filter((v) => v <= top).map((v) => (
          <g key={v}>
            <line
              x1={PL}
              x2={W - PR}
              y1={y(v)}
              y2={y(v)}
              className={v === 100 ? "pf-g100" : "pf-g"}
            />
            <text
              x={PL - 6}
              y={y(v) + 4}
              textAnchor="end"
              className="pf-ax"
            >
              {v}%
            </text>
          </g>
        ))}

        {segs.map((sg, i) =>
          sg.length > 1
            ? <polyline key={i} points={sg.join(" ")} className="pf-path" />
            : null
        )}

        {trend.map((t, i) =>
          t.rate == null ? null : (
            <circle
              key={t.date}
              cx={x(i)}
              cy={y(t.rate)}
              r={trend.length > 16 ? 3 : 4.5}
              className={`pf-dot ${toneOf(t.rate)}`}
            />
          )
        )}

        {trend.map((t, i) =>
          i % step === 0 || i === trend.length - 1 ? (
            <text
              key={`x${t.date}`}
              x={x(i)}
              y={H - 8}
              textAnchor={i === trend.length - 1 && trend.length > 1 ? "end" : "middle"}
              className="pf-ax"
            >
              {dayText(t.date)}
            </text>
          ) : null
        )}
      </svg>

      <p className="pf-trend-sum">
        Highest {Math.round(hi.rate)}% ({dl(hi)}) {"\u00B7"} Lowest {Math.round(lo.rate)}% ({dl(lo)})
      </p>
    </>
  );
}

export default function Performance() {
  const section = String(loadSession()?.user?.section ?? "").toLowerCase();
  const supported = PERF_SECTIONS.includes(section);
  const isSewing = section === "sewing";

  const [mode, setMode] = useState("daily");
  const [anchor, setAnchor] = useState(todayISO());
  const [sort, setSort] = useState("low");
  const [view, setView] = useState("main");
  const [open, setOpen] = useState(null);
  const [state, setState] = useState({
    loading: true,
    error: "",
    data: null,
  });
  const [tick, setTick] = useState(0);

  const range = useMemo(
    () => rangeOf(mode, anchor),
    [mode, anchor]
  );

  const today = todayISO();
  const nextDisabled = range[1] >= today;

  useEffect(() => {
    if (!supported) return undefined;

    const ctrl = new AbortController();

    setState((p) => ({ ...p, loading: true, error: "" }));
    setOpen(null);

    fetchPerformance({
      start: range[0],
      end: range[1] > today ? today : range[1],
      signal: ctrl.signal,
    })
      .then((data) => setState({
        loading: false,
        error: "",
        data,
      }))
      .catch((e) => {
        if (e?.name === "AbortError") return;

        setState({
          loading: false,
          error: e?.message || "Failed to load performance.",
          data: null,
        });
      });

    return () => ctrl.abort();
  }, [section, range[0], range[1], tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const data = state.data;

  const natural = useMemo(
    () => [...(data?.lines ?? [])].sort(naturalCmp),
    [data]
  );

  const sorted = useMemo(() => {
    const lines = [...natural];

    const rateValue = (x) =>
      x.rate == null ? -Infinity : x.rate;

    return lines.sort((a, b) => {
      if (sort === "high") {
        return rateValue(b) - rateValue(a) || naturalCmp(a, b);
      }

      return rateValue(a) - rateValue(b) || naturalCmp(a, b);
    });
  }, [natural, sort]);

  const avgTone = toneOf(data?.avg);
  const scale = Math.max(100, ...natural.map((l) => l.rate ?? 0));

  return (
    <main className="dash us-bg">
      <StatusBar />

      <div className="dash-inner us pf">
        <header className="dash-head us-header pf-header">
          <div className="us-heading">
            <div>
              <h1 className="dash-greeting">
                <span className="code">Performance</span>
              </h1>

              <p className="dash-area">
                Monitor performance and productivity
              </p>
            </div>
          </div>

          <PageMenu active="performance" />
        </header>

        {!supported ? (
          <p className="pf-note" role="status">
            Performance is not available for {secLabel(section) || "this"} section.
          </p>
        ) : (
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
                  {"\u2039"}
                </button>

                <span>{label(mode, range)}</span>

                <button
                  type="button"
                  aria-label="Next period"
                  disabled={nextDisabled}
                  onClick={() => setAnchor(shift(mode, anchor, 1))}
                >
                  {"\u203A"}
                </button>
              </div>

              <div className="pf-stats">
                <div className={`pf-stat avg ${avgTone}`}>
                  <b>{data?.avg == null ? "\u2013" : `${Math.round(data.avg)}%`}</b>
                  <span>Avg perf.</span>
                </div>

                <div className="pf-stat act">
                  <b>{data ? fmt(data.actual) : "\u2013"}</b>
                  <span>Actual</span>
                </div>

                <div className="pf-stat tgt">
                  <b>{data ? fmt(data.target) : "\u2013"}</b>
                  <span>Target</span>
                </div>
              </div>

              {(mode !== "daily" || isSewing) && (
                <section
                  className="pf-chart"
                  aria-label={mode === "daily" ? "Performance per line" : "Performance trend"}
                >
                  <h2 className="pf-h">
                    {mode === "daily" ? "Performance per line" : "Performance trend"}
                  </h2>

                  {mode === "daily" ? (
                    natural.length === 0 ? (
                      <p className="pf-empty">
                        {state.loading ? "Loading\u2026" : "No data to chart."}
                      </p>
                    ) : (
                      <div className="pf-chart-scroll">
                        <div
                          className="pf-bars"
                          style={{ minWidth: `${natural.length * 52}px` }}
                        >
                          {natural.map((l) => {
                            const t = toneOf(l.rate);
                            const h = l.rate == null
                              ? 0
                              : Math.max(2, (Math.min(l.rate, scale) / scale) * 100);

                            return (
                              <div key={l.id} className="pf-col">
                                <span className={`pf-v ${t}`}>
                                  {l.rate == null ? "\u2013" : `${Math.round(l.rate)}%`}
                                </span>

                                <div className="pf-track">
                                  <i className={t} style={{ height: `${h}%` }} />
                                </div>

                                <span className="pf-n">
                                  {lineName(l.name).replace(/^LINE /, "")}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )
                  ) : (
                    <TrendChart
                      trend={data?.trend ?? []}
                      loading={state.loading}
                      mode={mode}
                    />
                  )}
                </section>
              )}
            </div>

            <div className="pf-main">
              {mode === "daily" && (
                <div className="pf-view" role="group" aria-label="View">
                  <button type="button" className={view === "main" ? "on" : ""} aria-pressed={view === "main"} onClick={() => setView("main")}>
                    By line
                  </button>
                  <button type="button" className={view === "qc" ? "on" : ""} aria-pressed={view === "qc"} onClick={() => setView("qc")}>
                    By QC (hourly)
                  </button>
                </div>
              )}
              {mode === "daily" && view === "qc" ? (
                <QcHourly date={anchor} isSuper={false} ownSection={section} />
              ) : (
              <>
              <div className="pf-listhead">
                <span>Line {"\u00B7"} Tap for details</span>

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
                  Loading performance{"\u2026"}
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

              {!state.loading && !state.error && sorted.length === 0 && (
                <p className="pf-empty">
                  No lines found for this period.
                </p>
              )}

              <ul className="pf-list">
                {!state.loading && sorted.map((l) => {
                  const t = toneOf(l.rate);
                  const isOpen = open === l.id;

                  return (
                    <li key={l.id}>
                      <button
                        type="button"
                        className={`pf-card ${t}`}
                        aria-expanded={isOpen}
                        onClick={() => setOpen(isOpen ? null : l.id)}
                      >
                        <span className="pf-top">
                          <b>{lineName(l.name)}</b>
                          <span className={`pf-pill ${t}`}>
                            {l.rate == null ? "\u2013" : `${Math.round(l.rate)}%`}
                          </span>
                        </span>

                        <span className="pf-sub">
                          {l.target > 0
                            ? `${l.actual}/${l.target} unit`
                            : `${l.actual} unit \u00B7 no target`}
                        </span>

                        <span className="pf-bar">
                          <i
                            className={t}
                            style={{
                              width: `${l.rate == null ? 0 : Math.min(100, l.rate)}%`,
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
                            <dd>{fmt(l.actual)} unit</dd>
                          </div>
                          <div>
                            <dt>Target</dt>
                            <dd>{l.target > 0 ? `${fmt(l.target)} unit` : "\u2013"}</dd>
                          </div>
                          <div>
                            <dt>Operators</dt>
                            <dd>{l.operators}</dd>
                          </div>
                          <div>
                            <dt>Inspections</dt>
                            <dd>{l.inspections}</dd>
                          </div>
                          <div>
                            <dt>Effective hours</dt>
                            <dd>{Number(l.hours ?? 0).toFixed(1)} h</dd>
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
        )}
      </div>
    </main>
  );
}