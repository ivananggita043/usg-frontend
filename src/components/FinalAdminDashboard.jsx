import { useEffect, useRef, useState } from "react";
import { MENU_SUPER, menuAdminFor } from "../config/menus.js";
import StatusBar from "./StatusBar.jsx";
import MenuDrawer from "./MenuDrawer.jsx";
import { useFinalAdmin } from "../api/finalAdmin.js";
import { fetchFinalHistoryPage } from "../api/finalHistory.js";
import { useRemembered } from "../hooks/useRemembered.js";
import "./DashboardUser.css";
import "./History.css";
import "./FinalCards.css";
import "./FinalAdminDashboard.css";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];
const pad = (n) => String(n).padStart(2, "0");
const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = String(s).slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
const longDate = (s) => { const d = parse(s); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const shortDate = (s) => { const d = parse(s); return `${d.getDate()} ${SHORT[d.getMonth()]}`; };
const TODAY = toISO(new Date());
const num = (n) => Number(n ?? 0).toLocaleString("en-US");

const greeting = () => {
  const h = new Date().getHours();
  return h < 11 ? "Good morning" : h < 15 ? "Good afternoon" : h < 18 ? "Good evening" : "Good night";
};

export default function FinalAdminDashboard({ user, onNavigate, onBack, onLogout, onOpen, onHistory }) {
  const [date, setDate] = useRemembered("fad.date", TODAY);
  const [menuOpen, setMenuOpen] = useState(false);
  const [page, setPage] = useState("home");
  const dateRef = useRef(null);
  const { data, inlineCount, loading, error } = useFinalAdmin(date);

  const openCalendar = () => {
    const el = dateRef.current;
    if (el?.showPicker) el.showPicker();
    else el?.click();
  };

  const rangeText = data
    ? data.range[0] === data.range[1]
      ? longDate(data.range[0])
      : `${shortDate(data.range[0])} – ${longDate(data.range[1])}`
    : longDate(date);

  const decided = data ? data.release + data.reject : 0;

  return (
    <main className="dash fad">
      <StatusBar />
      <div className="dash-inner">
        {onBack && (
          <button type="button" className="sa-back" onClick={onBack}>‹ All sections</button>
        )}

        <header className="dash-head">
          <div>
            <h1 className="dash-greeting">{greeting()}, <span className="code">{user?.name || "Admin"}</span></h1>
            <p className="dash-area">FINAL QC</p>
          </div>
          <button type="button" className="burger" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
            <span /><span /><span />
          </button>
        </header>

        <div className="datepick">
          <button type="button" className="date-chip" onClick={openCalendar}>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <rect x="0.5" y="1.5" width="11" height="10" rx="1.5" fill="none" stroke="currentColor" />
              <rect x="0" y="3" width="12" height="2" fill="currentColor" />
            </svg>
            {longDate(date)}
          </button>
          <input ref={dateRef} className="date-native" type="date" value={date} max={TODAY} tabIndex={-1}
            aria-label="Choose date" onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>

        {data && data.range[0] !== data.range[1] && <p className="fad-range">{rangeText}</p>}

        {loading && <p className="empty">Loading…</p>}
        {error && <p className="empty" role="alert">{error}</p>}

        {data && !error && (
          <>
            {/* Ringkasan */}
            <section className="card summary">
              <h2 className="summary-title">Overview</h2>
              <div className="stats filled">
                <Stat value={num(data.inspections)} label="inspections" />
                <Stat value={num(data.inspected)} label="pcs inspected" />
                <Stat value={num(data.defects)} label="defect" tone="red" />
                <Stat value={`${data.defectRate}%`} label="% defect" tone="red" />
              </div>
              <div className="stats filled fad-sub">
                <Stat value={num(data.major)} label="major" tone="red" />
                <Stat value={num(data.minor)} label="minor" />
                <Stat value={inlineCount == null ? "–" : num(inlineCount)} label="inline" />
              </div>
            </section>

            {/* Hasil */}
            <h2 className="recent-title">Shipment Result</h2>
            <section className="card fad-res" aria-label="Shipment result">
              <div className="fad-split" role="img"
                aria-label={`Release ${data.release}, reject ${data.reject}, pending ${data.pending}`}>
                {decided + data.pending > 0 && (
                  <>
                    <i className="rel" style={{ flexGrow: data.release }} />
                    <i className="rej" style={{ flexGrow: data.reject }} />
                    <i className="pen" style={{ flexGrow: data.pending }} />
                  </>
                )}
              </div>
              <ul className="fad-legend">
                <li><span className="dot rel" />Release <b>{num(data.release)}</b></li>
                <li><span className="dot rej" />Reject <b>{num(data.reject)}</b></li>
                <li><span className="dot pen" />No result yet <b>{num(data.pending)}</b></li>
              </ul>
              <p className="fad-note">Release rate (decided only): <b>{data.releaseRate}%</b></p>
            </section>

            {/* Per purpose */}
            <h2 className="recent-title">By Inspection Purpose</h2>
            {data.purposes.length === 0 ? (
              <p className="empty">No data for this period.</p>
            ) : (
              <ul className="card fad-list">
                {data.purposes.map((p) => (
                  <li key={p.name}>
                    <div className="top"><span className="nm">{p.name}</span><strong>{num(p.inspections)}</strong></div>
                    <p className="meta">
                      Release {num(p.release)} · Reject {num(p.reject)} · No result {num(p.pending)} · Defect {num(p.defects)}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            {/* Per buyer */}
            <h2 className="recent-title">By Buyer</h2>
            {data.buyers.length === 0 ? (
              <p className="empty">No data for this period.</p>
            ) : (
              <ul className="card fad-list">
                {data.buyers.map((b) => {
                  const max = Math.max(1, ...data.buyers.map((x) => x.rate));
                  return (
                    <li key={b.name}>
                      <div className="top"><span className="nm">{b.name}</span><strong>{b.rate}% defect</strong></div>
                      <div className="bar red" role="img" aria-label={`${b.name} defect rate ${b.rate} percent`}>
                        <i style={{ width: `${(b.rate / max) * 100}%` }} />
                      </div>
                      <p className="meta">
                        {num(b.inspections)} {b.inspections === 1 ? "inspection" : "inspections"} · {num(b.inspected)} pcs · {num(b.defects)} defects ·
                        Release {num(b.release)} / Reject {num(b.reject)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}

        {/* Daftar data: PRE & FINAL dan IN LINE pada periode terpilih */}
        <h2 className="recent-title">Inspections</h2>
        <FinalList
          range={data ? data.range : [date, date]}
          ready={Boolean(data)}
          onOpen={onOpen}
          onViewAll={() => onNavigate?.("history")}
        />
      </div>

      <MenuDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        user={user}
        items={onBack ? MENU_SUPER : menuAdminFor("final")}
        active={page}
        onSelect={(key) => { setPage(key); onNavigate?.(key); }}
        onLogout={onLogout}
      />
    </main>
  );
}

function Stat({ value, label, tone }) {
  return (
    <div className={`stat ${tone ?? ""}`}>
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

// dashboard hanya menampilkan 6 data terbaru; selebihnya lewat ALL DATA
const SIZE = 6;

function FinalList({ range, ready, onOpen, onViewAll }) {
  const [tab, setTab] = useRemembered("fad.tab", "pre");
  const [word, setWord] = useRemembered("fad.word", "");
  const [kw, setKw] = useRemembered("fad.kw", "");
  const [st, setSt] = useState({ rows: [], total: 0, loading: true, error: "" });
  const [start, end] = range;

  useEffect(() => {
    const t = setTimeout(() => { setKw(word.trim()); }, 400);
    return () => clearTimeout(t);
  }, [word]);

  useEffect(() => {
    if (!ready) return;
    const ctrl = new AbortController();
    setSt((s) => ({ ...s, loading: true, error: "" }));
    fetchFinalHistoryPage(
      { tab, page: 0, size: SIZE, startDate: start, endDate: end, keyword: kw },
      ctrl.signal,
    )
      .then((r) => setSt({ ...r, loading: false, error: "" }))
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setSt({ rows: [], total: 0, loading: false, error: e.message || "Failed to load data." });
      });
    return () => ctrl.abort();
  }, [ready, tab, start, end, kw]);

  return (
    <section aria-label="Inspection list">
      <div className="fad-seg" role="tablist" aria-label="Inspection type">
        {[["pre", "PRE & FINAL"], ["inline", "IN LINE"]].map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k}
            className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
            {label}
          </button>
        ))}
      </div>

      <label className="hs-search fad-search">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input type="search" value={word} maxLength={60} placeholder="Search by PO, style, or buyer..."
          aria-label="Search inspections" onChange={(e) => setWord(e.target.value)} />
      </label>

      {st.loading && <p className="hs-empty">Loading inspections…</p>}
      {st.error && <p className="hs-empty" role="alert">{st.error}</p>}
      {!st.loading && !st.error && st.rows.length === 0 && (
        <p className="hs-empty">No inspections in this period.</p>
      )}

      {st.rows.length > 0 && (
        <ul className="hs-list">
          {st.rows.map((r) => (
            <li
              key={r.key}
              className="hs-card fcard click"
              role="button"
              tabIndex={0}
              aria-label={`Open detail ${r.id}`}
              onClick={() => onOpen?.(r)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onOpen?.(r);
                }
              }}
            >
              <span className="fc-top">
                <span className="hs-id">{r.id}</span>
                <span className={`hs-badge ${r.bad ? "reject" : r.result === "No result" ? "other" : "pass"}`}>{r.result}</span>
              </span>

              <span className="fc-line strong">{r.buyer} - {r.style}</span>
              <span className="fc-line">{shortDate(r.date)} - {r.title}</span>
              <span className="fc-line">
                {num(r.qty)} pcs{r.defect != null ? ` - ${r.defect} defect` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!st.loading && !st.error && st.total > 0 && (
        <div className="fad-more">
          <p className="dim">
            Showing the latest {Math.min(SIZE, st.total)} of {num(st.total)}
          </p>
          {st.total > SIZE && onViewAll && (
            <button type="button" className="fad-all" onClick={onViewAll}>
              View all data
            </button>
          )}
        </div>
      )}
    </section>
  );
}