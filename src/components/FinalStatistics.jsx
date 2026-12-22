import { useEffect, useMemo, useState } from "react";
import { fetchFinalStatistics } from "../api/finalStatistics.js";
import { buildStatistics } from "../api/finalStatsCalc.js";
import { useRemembered } from "../hooks/useRemembered.js";
import "./Stats.css"; // tampilan sama dengan Statistik section lain
import "./FinalStatistics.css";
import PageMenu from "./PageMenu.jsx";

const TZ = "Asia/Jakarta";
const todayISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: TZ });
const addDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const parts = (iso) => { const [y, m, d] = iso.split("-").map(Number); return { m: m - 1, d, w: new Date(`${iso}T12:00:00Z`).getUTCDay() }; };

const PERIODS = [1, 7, 30]; // sama dengan Statistik section lain
const TYPES = [["all", "All"], ["pre", "PRE & FINAL"], ["inline", "IN LINE"]];
const PO_PREVIEW = 5;

const num = (n) => Number(n || 0).toLocaleString("en-US");
const pct = (n) => `${(Math.round(n * 10) / 10).toLocaleString("en-US")}%`;
const share = (a, total) => (total > 0 ? (a / total) * 100 : 0);
// ambang yang sama dengan Statistik section lain
const toneOf = (r) => (r <= 5 ? "good" : r <= 10 ? "warn" : "bad");
const within = (list, start, end) => list.filter((x) => x.inspectionDate >= start && x.inspectionDate <= end);
const RED = ["#c62828", "#e57373", "#f1b0ab"];

function TrendChart({ trend, days }) {
  const max = Math.max(1, ...trend.map((d) => d.good + d.bad + d.none));
  const every = days > 10 ? 5 : 1;
  return (
    <>
      <div className="fx-trend" role="img" aria-label="Inspections per day, stacked by result. The table below has the same numbers.">
        {trend.map((d, i) => {
          const total = d.good + d.bad + d.none;
          const p = parts(d.date);
          return (
            <div className="fx-col" key={d.date} title={`${p.d} ${MONTHS[p.m]}: ${d.good} release/pass, ${d.bad} reject, ${d.none} no result`}>
              <span className="fx-stack" style={{ height: `${(total / max) * 100}%` }}>
                {d.none > 0 && <i className="none" style={{ flexGrow: d.none }} />}
                {d.bad > 0 && <i className="bad" style={{ flexGrow: d.bad }} />}
                {d.good > 0 && <i className="good" style={{ flexGrow: d.good }} />}
              </span>
              <span className="fx-x">{i % every === 0 || i === trend.length - 1 ? (days <= 7 ? DAYS[p.w] : p.d) : ""}</span>
            </div>
          );
        })}
      </div>
      <ul className="st-legend fx-lg">
        <li><i className="good" />Release / Pass</li>
        <li><i className="bad" />Reject</li>
        <li><i className="none" />No result</li>
      </ul>
      <details className="fx-more">
        <summary>Show data table</summary>
        <div className="st-table">
          <table>
            <thead><tr><th scope="col">Date</th><th scope="col">Release/Pass</th><th scope="col">Reject</th><th scope="col">No result</th></tr></thead>
            <tbody>
              {trend.map((d) => {
                const p = parts(d.date);
                return <tr key={d.date}><td>{p.d} {MONTHS[p.m]}</td><td>{d.good}</td><td>{d.bad}</td><td>{d.none}</td></tr>;
              })}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

export default function FinalStatistics({
  onViewAll,
  scopeBar,
  menu,
  onOpenMenu,
}) {
  const [days, setDays] = useRemembered("fx.days", 30);
  const [type, setType] = useRemembered("fx.type", "all");
  const [tab, setTab] = useState("aql");
  const [allPo, setAllPo] = useState(false);
  const [state, setState] = useState({ loading: true, error: "", data: null });
  const [tick, setTick] = useState(0);

  const today = todayISO();
  const cur = useMemo(() => [addDays(today, -(days - 1)), today], [days, today]);
  const prev = useMemo(() => [addDays(cur[0], -days), addDays(cur[0], -1)], [cur, days]);

  useEffect(() => {
    const ctrl = new AbortController();
    setState((p) => ({ ...p, loading: true, error: "" }));
    // satu kali ambil untuk periode ini dan periode sebelumnya (pembanding)
    fetchFinalStatistics({ start: prev[0], end: cur[1], signal: ctrl.signal })
      .then((data) => setState({ loading: false, error: "", data }))
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setState({ loading: false, error: e?.message || "Failed to load statistics.", data: null });
      });
    return () => ctrl.abort();
  }, [prev[0], cur[1], tick]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setAllPo(false); }, [days, type]);

  const ready = !state.loading && !state.error && state.data;
  const { st, before } = useMemo(() => {
    const d = state.data;
    if (!d) return { st: null, before: null };
    const mk = (r) => buildStatistics(
      { pre: within(d.pre, r[0], r[1]), inline: within(d.inline, r[0], r[1]), catOf: d.catOf },
      { type, start: r[0], end: r[1] },
    );
    return { st: mk(cur), before: mk(prev) };
  }, [state.data, type, cur, prev]);

  const t = st?.totals;
  const defectQty = st ? st.categories.reduce((s, c) => s + c.qty, 0) : 0;
  const maxCat = Math.max(1, ...(st?.categories.map((c) => c.qty) ?? [1]));
  const maxDef = Math.max(1, ...(st?.topDefects.map((d) => d.qty) ?? [1]));
  const sevTotal = (st?.major ?? 0) + (st?.minor ?? 0);
  const poShown = st ? (allPo ? st.pos : st.pos.slice(0, PO_PREVIEW)) : [];
  const rowsOfTab = st ? (tab === "aql" ? st.aql : st.purposes) : [];

  // perubahan defect rate dibanding periode sebelumnya
  const hasPrev = !!st?.hasPre && !!before?.hasPre;
  const diff = hasPrev ? Math.round((t.defectRate - before.totals.defectRate) * 10) / 10 : 0;
  const trendIcon = diff === 0 ? "■" : diff > 0 ? "▲" : "▼";
  const trendWord = diff === 0 ? "Stable" : diff > 0 ? "Worsening" : "Improving";
  const trendCls = diff === 0 ? "flat" : diff > 0 ? "bad" : "good";

  const results = t
    ? [["Release / Pass", t.good, "#1a8f4a"], ["Reject", t.bad, "#c62828"], ["No result", t.none, "#9a9a9a"]]
    : [];

  return (
    <main className="st">
      <div className="st-wrap">
        <header className="st-head">
          <div className="st-heading">
            <h1 className="st-title">Statistics</h1>
            <p className="st-sub">
              Final QC{" · "}{days === 1 ? "Today" : `Last ${days} days`}
            </p>
          </div>

          {onOpenMenu ? (
            <button
              type="button"
              className="burger"
              aria-label="Open menu"
              onClick={onOpenMenu}
            >
              <span />
              <span />
              <span />
            </button>
          ) : (
            <PageMenu active="stats" />
          )}
        </header>

        {menu}

        <div className="st-filters">
          <div className="st-periods" role="tablist" aria-label="Period">
            {PERIODS.map((p) => (
              <button key={p} type="button" role="tab" aria-selected={days === p} className={days === p ? "on" : ""} onClick={() => setDays(p)}>
                {p === 1 ? "Today" : `${p} days`}
              </button>
            ))}
          </div>
          <div>
            {scopeBar}
            <div className={`st-chips${scopeBar ? " fx-types" : ""}`} role="group" aria-label="Inspection type">
              {TYPES.map(([k, l]) => (
                <button key={k} type="button" aria-pressed={type === k} className={`st-chip ${type === k ? "on" : ""}`} onClick={() => setType(k)}>{l}</button>
              ))}
            </div>
          </div>
        </div>

        {state.loading && <p className="st-empty" role="status">Loading Final statistics…</p>}
        {state.error && (
          <p className="fx-error" role="alert">
            {state.error} <button type="button" className="fx-retry" onClick={() => setTick((n) => n + 1)}>Retry</button>
          </p>
        )}
        {ready && state.data.truncated && (
          <p className="fx-warn" role="status">Only the first 2,000 inspections per type are counted. Choose a shorter period.</p>
        )}
        {ready && state.data.inlineError && type !== "pre" && (
          <p className="fx-warn" role="alert">In-line data could not be loaded: {state.data.inlineError}</p>
        )}

        {ready && st && (
          <>
            <section className="fx-stats" aria-label="Summary">
              <div className="fx-stat tot">
                <b>{num(t.qty)}</b>
                <span>Total Inspected</span>
                <small>pcs · {num(t.checks)} check{t.checks === 1 ? "" : "s"}</small>
              </div>
              <div className="fx-stat ok">
                <b>{t.checks ? pct(t.passRate) : "–"}</b>
                <span>Pass rate</span>
                <small>{t.good}/{t.checks} Release/Pass</small>
              </div>
              <div className={`fx-stat bad${t.bad === 0 ? " zero" : ""}`}>
                <b>{t.bad}/{t.checks}</b>
                <span>Reject</span>
                <small>{t.none > 0 ? `${t.none} no result yet` : "all have a result"}</small>
              </div>
              <div className={`fx-stat def${st.hasPre ? ` tone-${toneOf(t.defectRate)}` : ""}`}>
                <b>{st.hasPre ? pct(t.defectRate) : "–"}</b>
                <span>Defect rate</span>
                <small>
                  {!st.hasPre
                    ? "PRE & FINAL only"
                    : hasPrev
                      ? <><i aria-hidden="true">{trendIcon}</i> {trendWord}{diff !== 0 && ` ${Math.abs(diff).toLocaleString("en-US")} pts`}</>
                      : `${num(t.defectPcs)} defect pcs`}
                </small>
              </div>
            </section>

            {t.checks === 0 ? (
              <p className="st-empty">No inspections in this period.</p>
            ) : (
              <div className="st-grid">
                {days > 1 && (
                  <section className="card st-card wide">
                    <h2>Inspections per day</h2>
                    <p className="st-note">Stacked by result. Open the table for exact numbers.</p>
                    <TrendChart trend={st.trend} days={days} />
                  </section>
                )}

                <section className="card st-card">
                  <h2>{t.bad > 0 ? `${t.bad} of ${t.checks} inspections rejected` : "No rejected inspections"}</h2>
                  <p className="st-note">Result of every inspection in this period.</p>
                  <ul className="st-hbars">
                    {results.map(([l, n, c]) => (
                      <li key={l}>
                        <div className="row"><span className="nm">{l}</span><b>{num(n)}</b></div>
                        <div className="bar"><i style={{ width: `${share(n, t.checks)}%`, background: c }} /></div>
                        <div className="meta">{pct(share(n, t.checks))} of inspections</div>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="card st-card">
                  <h2>
                    {!st.hasPre ? "Defect types" : st.topDefects[0] ? `${st.topDefects[0].name} is the top defect (${pct(share(st.topDefects[0].qty, defectQty))})` : "Defect types"}
                  </h2>
                  {!st.hasPre ? (
                    <p className="st-empty">Defect details are only recorded for PRE &amp; FINAL inspections.</p>
                  ) : !st.hasDefects ? (
                    <p className="st-empty">No defects recorded in this period.</p>
                  ) : (
                    <>
                      <p className="st-note">Top defect types, in pcs. Major {num(st.major)} · Minor {num(st.minor)}{sevTotal > 0 ? ` (${pct(share(st.major, sevTotal))} major)` : ""}.</p>
                      <ul className="st-hbars">
                        {st.topDefects.map((d, i) => (
                          <li key={d.name}>
                            <div className="row"><span className="nm">{i + 1}. {d.name}</span><b>{num(d.qty)}</b></div>
                            <div className="bar"><i style={{ width: `${(d.qty / maxDef) * 100}%`, background: RED[Math.min(i, 2)] }} /></div>
                            <div className="meta">{pct(share(d.qty, defectQty))} of all defects</div>
                          </li>
                        ))}
                      </ul>
                      {state.data.categoryMissing && <p className="st-note">Defect categories could not be loaded.</p>}
                    </>
                  )}
                </section>

                {st.hasDefects && (
                  <section className="card st-card">
                    <h2>{st.categories[0].name} has the most defects</h2>
                    <p className="st-note">Defects by category. Tap a category to see the areas.</p>
                    <ul className="fx-acc">
                      {st.categories.map((c) => (
                        <li key={c.name}>
                          <details>
                            <summary>
                              <span className="nm">{c.name}</span><b>{num(c.qty)}</b>
                              <span className="bar"><i style={{ width: `${(c.qty / maxCat) * 100}%` }} /></span>
                            </summary>
                            <ul className="fx-areas">
                              {c.areas.map((a) => <li key={a.name}><span>{a.name}</span><b>{num(a.qty)}</b></li>)}
                            </ul>
                          </details>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                <section className="card st-card">
                  <h2>{st.buyers[0] ? `${st.buyers[0].name} has the most inspections` : "Per buyer"}</h2>
                  <p className="st-note">Per buyer, most inspections first. Tap a buyer to see its styles.</p>
                  <ul className="fx-acc">
                    {st.buyers.map((b) => (
                      <li key={b.name}>
                        <details>
                          <summary>
                            <span className="nm">
                              {b.name}
                              {b.defectRate != null && <span className={`st-tone ${toneOf(b.defectRate)}`}>Defect {pct(b.defectRate)}</span>}
                            </span>
                            <b>{b.checks}</b>
                            <span className="meta">Pass {pct(b.passRate)} · {b.bad} reject{b.bad === 1 ? "" : "s"} · {num(b.qty)} pcs</span>
                          </summary>
                          <ul className="fx-areas">
                            {b.styles.map((s) => (
                              <li key={s.name}>
                                <span>{s.name}</span>
                                <span>{s.checks} check{s.checks === 1 ? "" : "s"}{s.bad > 0 ? `, ${s.bad} reject` : ""} · {num(s.qty)} pcs</span>
                              </li>
                            ))}
                          </ul>
                        </details>
                      </li>
                    ))}
                  </ul>
                </section>

                {st.pos.length > 0 && (
                  <section className="card st-card">
                    <h2>{st.pos[0].bad > 0 ? `PO ${st.pos[0].po} needs attention` : "PO overview"}</h2>
                    <p className="st-note">PRE &amp; FINAL only. Most rejects first, then highest defect rate.</p>
                    <ul className="fx-po">
                      {poShown.map((p) => (
                        <li key={p.po}>
                          <span className="top"><b>PO {p.po}</b>{p.bad > 0 ? <span className="st-tone bad">{p.bad} reject</span> : <span className="st-tone good">No reject</span>}</span>
                          <span className="bot">{p.buyer} · {p.checks} check{p.checks === 1 ? "" : "s"} · Defect {pct(p.defectRate)}</span>
                        </li>
                      ))}
                    </ul>
                    {st.pos.length > PO_PREVIEW && (
                      <button type="button" className="st-link" onClick={() => setAllPo((v) => !v)}>
                        {allPo ? "Show fewer" : `Show all ${st.pos.length} PO`}
                      </button>
                    )}
                  </section>
                )}

                <section className="card st-card">
                  <h2>Breakdown</h2>
                  <div className="st-chips fx-tabsrow" role="tablist" aria-label="Breakdown by">
                    {[["aql", "AQL level"], ["purpose", "Purpose"]].map(([k, l]) => (
                      <button key={k} type="button" role="tab" aria-selected={tab === k} className={`st-chip ${tab === k ? "on" : ""}`} onClick={() => setTab(k)}>{l}</button>
                    ))}
                  </div>
                  {rowsOfTab.length === 0 ? (
                    <p className="st-empty">{tab === "aql" ? "AQL applies to PRE & FINAL inspections only." : "No data."}</p>
                  ) : (
                    <div className="st-table">
                      <table>
                        <thead><tr><th scope="col">{tab === "aql" ? "AQL" : "Purpose"}</th><th scope="col">Checks</th><th scope="col">Pass</th><th scope="col">Reject</th></tr></thead>
                        <tbody>
                          {rowsOfTab.map((r) => <tr key={r.name}><td>{r.name}</td><td>{r.checks}</td><td>{r.good}</td><td>{r.bad}</td></tr>)}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}

            {onViewAll && <button type="button" className="fx-all" onClick={onViewAll}>View all data</button>}
          </>
        )}
      </div>
    </main>
  );
}