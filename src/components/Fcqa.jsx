import { useEffect, useMemo, useRef, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import PageMenu from "./PageMenu.jsx";
import Pager from "./Pager.jsx";
import { fetchFcqa } from "../api/fcqa.js";
import { useRemembered } from "../hooks/useRemembered.js";
import "./DashboardUser.css";
import "./Users.css";
import "./Fcqa.css";

const SIZE = 10;
const TZ = "Asia/Jakarta";
const todayISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: TZ });

/* ---------- tanggal ---------- */
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const addDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const weekStart = (iso) => addDays(iso, -((new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7));
const monthStart = (iso) => `${iso.slice(0, 8)}01`;
const monthEnd = (iso) => {
  const [y, m] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
const rangeOf = (mode, a) =>
  mode === "daily" ? [a, a] : mode === "weekly" ? [weekStart(a), addDays(weekStart(a), 6)] : [monthStart(a), monthEnd(a)];
const shift = (mode, a, dir) =>
  mode === "daily" ? addDays(a, dir) : mode === "weekly" ? addDays(a, 7 * dir)
  : dir < 0 ? addDays(monthStart(a), -1) : addDays(monthEnd(a), 1);
const parts = (iso) => { const [y, m, d] = iso.split("-").map(Number); return { y, m: m - 1, d, w: new Date(`${iso}T12:00:00Z`).getUTCDay() }; };
const label = (mode, [from, to]) => {
  const a = parts(from), b = parts(to);
  if (mode === "daily") return `${DAYS[a.w]}, ${a.d} ${MONTHS[a.m]} ${a.y}`;
  if (mode === "monthly") return `${MONTHS[a.m]} ${a.y}`;
  const sa = `${a.d} ${MONTHS[a.m].slice(0, 3)}${a.y !== b.y ? ` ${a.y}` : ""}`;
  return `${sa} – ${b.d} ${MONTHS[b.m].slice(0, 3)} ${b.y}`;
};
const shortDate = (iso) => (iso ? `${parts(iso).d} ${MONTHS[parts(iso).m].slice(0, 3)}` : "-");

/* ---------- hasil ---------- */
const fmt = (n) => Number(n || 0).toLocaleString("en-US");
const isGood = (r) => r.result === "Release" || r.result === "Pass";
const isBad = (r) => r.result === "Reject";
const tone = (r) => (isBad(r) ? "bad" : isGood(r) ? "ok" : "none");

const TYPES = [["all", "All"], ["pre", "PRE & FINAL"], ["inline", "IN LINE"]];
const RESULTS = [["all", "All results"], ["good", "Release / Pass"], ["bad", "Reject"], ["none", "No result"]];

export default function Fcqa({ onBack, onOpen }) {
  // diingat supaya kembali dari halaman Detail tetap di periode, filter, dan halaman yang sama
  const [mode, setMode] = useRemembered("fq.mode", "daily");
  const [anchor, setAnchor] = useRemembered("fq.anchor", todayISO);
  const [type, setType] = useRemembered("fq.type", "all");
  const [result, setResult] = useRemembered("fq.result", "all");
  const [word, setWord] = useRemembered("fq.word", "");
  const [page, setPage] = useRemembered("fq.page", 1);
  const [state, setState] = useState({ loading: true, error: "", data: null });
  const [tick, setTick] = useState(0);

  const range = useMemo(() => rangeOf(mode, anchor), [mode, anchor]);
  const nextDisabled = range[1] >= todayISO();

  useEffect(() => {
    const ctrl = new AbortController();
    setState((p) => ({ ...p, loading: true, error: "" }));
    fetchFcqa({ start: range[0], end: range[1], signal: ctrl.signal })
      .then((data) => setState({ loading: false, error: "", data }))
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setState({ loading: false, error: e?.message || "Failed to load FCQA data.", data: null });
      });
    return () => ctrl.abort();
  }, [range[0], range[1], tick]); // eslint-disable-line react-hooks/exhaustive-deps

  // filter atau periode berganti -> kembali ke halaman 1 (tidak saat halaman baru dibuka lagi)
  const sig = [type, result, word, range[0], range[1]].join("|");
  const lastSig = useRef(sig);
  useEffect(() => {
    if (lastSig.current === sig) return;
    lastSig.current = sig;
    setPage(1);
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = state.data?.rows ?? [];

  // angka di kotak ringkasan selalu untuk seluruh periode (tidak ikut filter daftar)
  const stats = useMemo(() => {
    const good = rows.filter(isGood).length;
    const bad = rows.filter(isBad).length;
    return {
      total: rows.length,
      qty: rows.reduce((s, r) => s + (r.qty || 0), 0),
      good,
      bad,
      none: rows.length - good - bad,
    };
  }, [rows]);

  const shown = useMemo(() => {
    const kw = word.trim().toLowerCase();
    return rows.filter((r) => {
      if (type !== "all" && r.tab !== type) return false;
      if (result === "good" && !isGood(r)) return false;
      if (result === "bad" && !isBad(r)) return false;
      if (result === "none" && (isGood(r) || isBad(r))) return false;
      return !kw || [r.id, r.buyer, r.style, r.title].join(" ").toLowerCase().includes(kw);
    });
  }, [rows, type, result, word]);

  const pageRows = shown.slice((page - 1) * SIZE, page * SIZE);
  const countOf = (k) => (k === "good" ? stats.good : k === "bad" ? stats.bad : k === "none" ? stats.none : stats.total);
  const ready = !state.loading && !state.error;

  return (
    <main className="dash us-bg">
      <StatusBar />
      <div className="dash-inner us fq">
        <header className="us-head">
          <button type="button" className="us-back" aria-label="Back" onClick={onBack}>‹</button>
          <h1 className="us-title">FCQA</h1>
        <PageMenu active="fcqa" />
        </header>

        <div className="fq-grid">
          <div className="fq-side">
            <div className="fq-tabs" role="tablist" aria-label="Period">
              {[["daily", "DAILY"], ["weekly", "WEEKLY"], ["monthly", "MONTHLY"]].map(([k, l]) => (
                <button key={k} type="button" role="tab" aria-selected={mode === k} className={mode === k ? "on" : ""}
                  onClick={() => { setMode(k); setAnchor(todayISO()); }}>
                  {l}
                </button>
              ))}
            </div>

            <div className="fq-nav">
              <button type="button" aria-label="Previous period" onClick={() => setAnchor(shift(mode, anchor, -1))}>‹</button>
              <span>{label(mode, range)}</span>
              <button type="button" aria-label="Next period" disabled={nextDisabled} onClick={() => setAnchor(shift(mode, anchor, 1))}>›</button>
            </div>

            <div className="fq-stats">
              <div className="fq-stat tot">
                <b>{ready ? fmt(stats.qty) : "–"}</b>
                <span>Total Inspected</span>
                <small>{ready ? `pcs · ${fmt(stats.total)} check${stats.total === 1 ? "" : "s"}` : " "}</small>
              </div>
              <div className="fq-stat ok">
                <b>{ready ? `${stats.good}/${stats.total}` : "–"}</b>
                <span>Release/Pass</span>
              </div>
              <div className={`fq-stat bad${ready && stats.bad === 0 ? " zero" : ""}`}>
                <b>{ready ? `${stats.bad}/${stats.total}` : "–"}</b>
                <span>Reject</span>
              </div>
            </div>
            {ready && stats.none > 0 && (
              <p className="fq-foot">{stats.none} inspection{stats.none === 1 ? " has" : "s have"} no result yet.</p>
            )}
            {ready && state.data.truncated && (
              <p className="fq-warn" role="status">Only the first 2,000 inspections per type are counted. Choose a shorter period.</p>
            )}
            {ready && state.data.inlineError && (
              <p className="fq-warn" role="alert">In-line data could not be loaded: {state.data.inlineError}</p>
            )}
          </div>

          <div className="fq-main">
            <div className="fq-filters">
              <div className="fq-chips" role="group" aria-label="Inspection type">
                {TYPES.map(([k, l]) => (
                  <button key={k} type="button" aria-pressed={type === k} className={type === k ? "on" : ""} onClick={() => setType(k)}>
                    {l}
                  </button>
                ))}
              </div>
              <div className="fq-chips" role="group" aria-label="Result">
                {RESULTS.map(([k, l]) => (
                  <button key={k} type="button" aria-pressed={result === k} className={result === k ? "on" : ""} onClick={() => setResult(k)}>
                    {l}{ready ? ` (${countOf(k)})` : ""}
                  </button>
                ))}
              </div>
              <label className="fq-search">
                <span>Search</span>
                <input type="search" value={word} maxLength={60} placeholder="PO, buyer or style" onChange={(e) => setWord(e.target.value)} />
              </label>
            </div>

            {state.loading && <p className="fq-empty" role="status">Loading…</p>}
            {state.error && (
              <p className="fq-error" role="alert">
                {state.error}{" "}
                <button type="button" className="fq-retry" onClick={() => setTick((t) => t + 1)}>Retry</button>
              </p>
            )}
            {ready && shown.length === 0 && (
              <p className="fq-empty">{rows.length === 0 ? "No inspections in this period." : "No inspections match the filters."}</p>
            )}

            <ul className="fq-list">
              {ready && pageRows.map((r) => (
                <li key={r.key}>
                  <button type="button" className="fq-card" onClick={() => onOpen?.(r)}>
                    <span className="top">
                      <b>{r.id}</b>
                      <span className={`fq-tag ${tone(r)}`}>{r.result}</span>
                    </span>
                    <span className="bot">
                      <span>{shortDate(r.date)} – {r.title}</span>
                      <span className="right">{r.buyer} · {fmt(r.qty)} pcs</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            {ready && shown.length > 0 && <Pager total={shown.length} page={page} size={SIZE} onPage={setPage} />}
          </div>
        </div>
      </div>
    </main>
  );
}