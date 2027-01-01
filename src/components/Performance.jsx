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
function TrendChart({ trend, loading, mode }) {
  const [box, setBox] = useState(null);
  const [width, setWidth] = useState(340);
  const [active, setActive] = useState(null);

  // ikuti lebar kartu, jadi grafik penuh tanpa teks ikut membesar
  useEffect(() => {
    if (!box) return undefined;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width || 340));
    ro.observe(box);
    return () => ro.disconnect();
  }, [box]);

  useEffect(() => setActive(null), [trend]);

  const pts = trend.filter((t) => t.rate != null);

  if (pts.length === 0) {
    return (
      <p className="pf-empty">
        {loading ? "Loading\u2026" : "No data to chart for this period."}
      </p>
    );
  }

  const W = width, H = 220, PL = 32, PR = 8, PT = 24, PB = 28;
  const last = trend.length - 1;
  const top = Math.max(100, Math.ceil(Math.max(...pts.map((t) => t.rate)) / 20) * 20);
  const x = (i) => (last === 0 ? (PL + W - PR) / 2 : PL + (i * (W - PL - PR)) / last);
  const y = (r) => PT + (1 - r / top) * (H - PT - PB);

  const segs = [[]];
  trend.forEach((t, i) => {
    if (t.rate == null) segs.push([]);
    else segs[segs.length - 1].push([x(i), y(t.rate)]);
  });

  const curve = (s) =>
    s.reduce((d, [px, py], i) => {
      if (i === 0) return `M${px},${py}`;
      const [ax, ay] = s[i - 1];
      const mx = (ax + px) / 2;
      return `${d} C${mx},${ay} ${mx},${py} ${px},${py}`;
    }, "");

  const hi = pts.reduce((a, b) => (b.rate > a.rate ? b : a));
  const lo = pts.reduce((a, b) => (b.rate < a.rate ? b : a));
  const dl = (t) => `${DAYS[parts(t.date).w]} ${parts(t.date).d} ${MONTHS[parts(t.date).m].slice(0, 3)}`;
  const step = mode === "weekly" ? 1 : Math.ceil(trend.length / 7);

  const pick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - PL) / (W - PL - PR)) * last);
    setActive(Math.max(0, Math.min(last, i)));
  };

  const cur = active == null ? null : trend[active];
  const prev = cur && trend.slice(0, active).reverse().find((t) => t.rate != null);
  const diff = cur?.rate != null && prev ? Math.round(cur.rate) - Math.round(prev.rate) : null;

  return (
    <div>
      <div className="pf-plot" ref={setBox}>
        <svg
          key={`${trend[0].date}-${mode}`}
          className="pf-line"
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Performance trend"
          onPointerMove={pick}
          onPointerDown={pick}
          onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
        >
          <defs>
            <linearGradient id="pfArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8c95e8" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#8c95e8" stopOpacity="0" />
            </linearGradient>
          </defs>

          {[0, 50, 100].map((v) => (
            <g key={v}>
              <line x1={PL} x2={W - PR} y1={y(v)} y2={y(v)} className={v === 100 ? "pf-g100" : "pf-g"} />
              <text x={PL - 5} y={y(v) + 3} textAnchor="end" className="pf-ax">{v}%</text>
            </g>
          ))}

          {segs.filter((s) => s.length > 1).map((s) => (
            <g key={s[0][0]}>
              <path className="pf-area" d={`${curve(s)} L${s[s.length - 1][0]},${y(0)} L${s[0][0]},${y(0)} Z`} />
              <path className="pf-path" d={curve(s)} pathLength="1" />
            </g>
          ))}

          {cur && <line className="pf-cross" x1={x(active)} x2={x(active)} y1={PT} y2={y(0)} />}

          {trend.map((t, i) => (
            <g key={t.date} className={toneOf(t.rate)}>
              {t.rate != null && (
                <circle className="pf-dot" cx={x(i)} cy={y(t.rate)} r={i === active ? 6.5 : trend.length > 16 ? 3 : 4.5} />
              )}
              {(i % step === 0 || i === last) && (
                <text className="pf-ax" x={x(i)} y={H - 8} textAnchor={i === last && last > 0 ? "end" : "middle"}>
                  {mode === "weekly" ? DAYS[parts(t.date).w] : parts(t.date).d}
                </text>
              )}
            </g>
          ))}
        </svg>

        {cur && (
          <div
            className={`pf-tip ${toneOf(cur.rate)}`}
            style={{ left: Math.max(0, Math.min(W - 150, x(active) - 75)) }}
          >
            <span>{dl(cur)}</span>
            <b>{cur.rate == null ? "\u2013" : `${Math.round(cur.rate)}%`}</b>
            <strong>{cur.rate == null ? "No data" : TONE_TEXT[toneOf(cur.rate)]}</strong>
            {cur.rate != null && (
              <span>
                {cur.rate >= 100 ? "Target reached" : `${100 - Math.round(cur.rate)} pts to target`}
              </span>
            )}
            {diff != null && (
              <span>{diff > 0 ? "\u25B2" : diff < 0 ? "\u25BC" : "\u2022"} {Math.abs(diff)} pts vs previous</span>
            )}
          </div>
        )}
      </div>

      <p className="pf-trend-sum">
        Highest {Math.round(hi.rate)}% ({dl(hi)}) {"\u00B7"} Lowest {Math.round(lo.rate)}% ({dl(lo)})
      </p>
    </div>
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