import { useContext, useEffect, useState } from "react";
import { useRemembered } from "../hooks/useRemembered.js";
import StatusBar from "./StatusBar.jsx";
import PageMenu, { NavContext } from "./PageMenu.jsx";
import Pager from "./Pager.jsx";
import { fetchFinalHistoryPage } from "../api/finalHistory.js";
import "./FinalHistory.css";

const SIZE = 10;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];
const dateLabel = (iso) => {
  const [y, m, d] = String(iso ?? "").slice(0, 10).split("-").map(Number);
  return m ? `${d} ${MONTHS[m - 1]} ${y}` : "-";
};

// onOpen(row) -> App mengambil detail lengkap lalu membuka halaman Detail
export default function FinalHistory({ onBack, onOpen, initialTab = "pre" }) {
  const nav = useContext(NavContext);
  // diingat supaya saat kembali dari halaman Detail, tab, halaman, tanggal, dan pencarian tetap
  const [tab, setTab] = useRemembered("fh.tab", initialTab);
  const [page, setPage] = useRemembered("fh.page", 1);
  const [start, setStart] = useRemembered("fh.start", "");
  const [end, setEnd] = useRemembered("fh.end", "");
  const [word, setWord] = useRemembered("fh.word", "");
  const [kw, setKw] = useRemembered("fh.kw", "");
  const [st, setSt] = useState({ rows: [], total: 0, loading: true, error: "" });

  // jeda singkat saat mengetik pencarian
  useEffect(() => {
    const t = setTimeout(() => {
      const next = word.trim();
      // hanya kalau kata kunci benar-benar berubah; saat halaman dibuka lagi, halaman tetap diingat
      if (next !== kw) { setKw(next); setPage(1); }
    }, 400);
    return () => clearTimeout(t);
  }, [word]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const ctrl = new AbortController();
    setSt((s) => ({ ...s, loading: true, error: "" }));
    fetchFinalHistoryPage(
      { tab, page: page - 1, size: SIZE, startDate: start, endDate: end, keyword: kw },
      ctrl.signal,
    )
      .then((r) => setSt({ ...r, loading: false, error: "" }))
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setSt((s) => ({ ...s, rows: [], total: 0, loading: false, error: e.message || "Failed to load history." }));
      });
    return () => ctrl.abort();
  }, [tab, page, start, end, kw]);

  const pick = (t) => { setTab(t); setPage(1); };
  const invalidRange = start && end && start > end;

  return (
    <main className="fh">
      <StatusBar />
      <header className="fh-head">
        {!nav?.isAdmin && (
          <button type="button" className="fh-back" aria-label="Back" onClick={onBack}>
            <svg width="12" height="20" viewBox="0 0 12 20" fill="none" aria-hidden="true">
              <path d="M10 2 2 10l8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
        <h1 className="fh-title">History</h1>
        <span style={{ marginLeft: "auto" }}>
          <PageMenu active="history" />
        </span>
      </header>

      <div className="fh-body">
        <div className="fh-tabs" role="tablist" aria-label="Inspection type">
          {[["pre", "PRE & FINAL"], ["inline", "IN LINE"]].map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k}
              className={`fh-tab${tab === k ? " on" : ""}`} onClick={() => pick(k)}>
              {label}
            </button>
          ))}
        </div>

        <div className="fh-filters">
          <label className="fh-f">
            <span>Search</span>
            <input type="search" value={word} placeholder="PO, style or buyer" maxLength={60}
              onChange={(e) => setWord(e.target.value)} />
          </label>
          <label className="fh-f">
            <span>From</span>
            <input type="date" value={start} max={end || undefined}
              onChange={(e) => { setStart(e.target.value); setPage(1); }} />
          </label>
          <label className="fh-f">
            <span>To</span>
            <input type="date" value={end} min={start || undefined}
              onChange={(e) => { setEnd(e.target.value); setPage(1); }} />
          </label>
        </div>
        {invalidRange && <p className="fh-msg" role="alert">The start date must not be after the end date.</p>}

        {st.loading && <p className="fh-msg">Loading…</p>}
        {st.error && <p className="fh-msg err" role="alert">{st.error}</p>}
        {!st.loading && !st.error && st.rows.length === 0 && <p className="fh-msg">No inspections found.</p>}

        <ul className="fh-list">
          {st.rows.map((r) => (
            <li key={r.key}>
              <button type="button" className="fh-row" onClick={() => onOpen?.(r)}>
                <span className="fh-top">
                  <b>{r.id}</b>
                  <span className={`fh-badge${r.bad ? " bad" : ""}`}>{r.result}</span>
                </span>
                <span className="fh-line">{r.title}</span>
                <span className="fh-line">{r.buyer} · {r.style}{r.po ? ` · PO ${r.po}` : ""}</span>
                <span className="fh-line dim">
                  {dateLabel(r.date)} · {r.qty} pcs inspected
                  {r.defect != null ? ` · ${r.defect} defect` : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>

        <Pager total={st.total} page={page} size={SIZE} onPage={setPage} />
      </div>
    </main>
  );
}