
import { useEffect, useState } from "react";
import { useRemembered } from "../hooks/useRemembered.js";
import StatusBar from "./StatusBar.jsx";
import MenuDrawer from "./MenuDrawer.jsx";
import Pager from "./Pager.jsx";
import { fetchFinalHistoryPage } from "../api/finalHistory.js";
import { menuAdminFor } from "../config/menus.js";
import "./DashboardUser.css";
import "./FinalHistory.css";

const SIZE = 10;

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sept", "Oct", "Nov", "Dec",
];

const MENU = [
  { key: "home", label: "HOME", icon: "home" },
  { key: "history", label: "HISTORY", icon: "history" },
  { key: "attendance", label: "ATTENDANCE", icon: "attendance" },
  { key: "profile", label: "PROFILE", icon: "profile" },
];

const TABS = [
  ["pre", "PRE & FINAL"],
  ["inline", "IN LINE"],
];

const dateLabel = (iso) => {
  const [y, m, d] = String(iso ?? "")
    .slice(0, 10)
    .split("-")
    .map(Number);

  return m ? `${d} ${MONTHS[m - 1]} ${y}` : "-";
};

export default function FinalHistory({
  onBack,
  onOpen,
  onNavigate,
  onLogout,
  user,
  initialTab = "pre",
  isAdmin = false,
  section,
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  const [tab, setTab] = useRemembered("fh.tab", initialTab);
  const [page, setPage] = useRemembered("fh.page", 1);
  const [start, setStart] = useRemembered("fh.start", "");
  const [end, setEnd] = useRemembered("fh.end", "");
  const [word, setWord] = useRemembered("fh.word", "");
  const [kw, setKw] = useRemembered("fh.kw", "");

  const [st, setSt] = useState({
    rows: [],
    total: 0,
    loading: true,
    error: "",
  });

  useEffect(() => {
    const t = setTimeout(() => {
      const next = word.trim();

      if (next !== kw) {
        setKw(next);
        setPage(1);
      }
    }, 400);

    return () => clearTimeout(t);
  }, [word]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const ctrl = new AbortController();

    setSt((s) => ({ ...s, loading: true, error: "" }));

    fetchFinalHistoryPage(
      {
        tab,
        page: page - 1,
        size: SIZE,
        startDate: start,
        endDate: end,
        keyword: kw,
      },
      ctrl.signal,
    )
      .then((r) => setSt({ ...r, loading: false, error: "" }))
      .catch((e) => {
        if (e?.name === "AbortError") return;

        setSt((s) => ({
          ...s,
          rows: [],
          total: 0,
          loading: false,
          error: e.message || "Failed to load history.",
        }));
      });

    return () => ctrl.abort();
  }, [tab, page, start, end, kw]);

  const pick = (nextTab) => {
    setTab(nextTab);
    setPage(1);
  };

  const clearFilters = () => {
    setWord("");
    setKw("");
    setStart("");
    setEnd("");
    setPage(1);
  };

  const invalidRange = start && end && start > end;
  const filtered = Boolean(word || start || end);

  const menuItems = isAdmin
    ? menuAdminFor(section)
    : MENU;

  return (
    <main className="dash fh">
      <StatusBar />

      <div className="dash-inner">
        <header className="dash-head">
          <div>
            <h1 className="dash-greeting">History</h1>
            <p className="dash-area">Inspection records</p>
          </div>

          <button
            type="button"
            className="burger"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <span />
            <span />
            <span />
          </button>
        </header>

        <div className="fh-body">
          <div className="fh-section-heading">
            <div>
              <h2>Inspection Records</h2>
              <p>
                {isAdmin
                  ? "Browse inspection records in your section."
                  : "Browse your previous inspection records."}
              </p>
            </div>
            <span className="fh-total">{st.total} Records</span>
          </div>

          <div
            className={`fh-tabs${tab === "inline" ? " second" : ""}`}
            role="tablist"
          >
            {TABS.map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                className={`fh-tab${tab === k ? " on" : ""}`}
                onClick={() => pick(k)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="fh-filter-card">
            <div className="fh-filter-heading">
              <h3>Search & Filter</h3>
              {filtered && (
                <button
                  type="button"
                  className="fh-clear"
                  onClick={clearFilters}
                >
                  Clear filters
                </button>
              )}
            </div>

            <div className="fh-filters">
              <label className="fh-f fh-search">
                <span>Search</span>
                <input
                  type="search"
                  value={word}
                  placeholder="PO, style or buyer"
                  maxLength={60}
                  onChange={(e) => setWord(e.target.value)}
                />
              </label>

              <label className="fh-f">
                <span>From</span>
                <input
                  type="date"
                  value={start}
                  className={start ? "" : "empty"}
                  max={end || undefined}
                  onChange={(e) => {
                    setStart(e.target.value);
                    setPage(1);
                  }}
                />
              </label>

              <label className="fh-f">
                <span>To</span>
                <input
                  type="date"
                  value={end}
                  className={end ? "" : "empty"}
                  min={start || undefined}
                  onChange={(e) => {
                    setEnd(e.target.value);
                    setPage(1);
                  }}
                />
              </label>
            </div>
          </div>

          {invalidRange && (
            <p className="fh-msg err" role="alert">
              The start date must not be after the end date.
            </p>
          )}

          <div className="fh-record-heading">
            <h3>
              {tab === "pre" ? "PRE & FINAL Records" : "IN LINE Records"}
            </h3>
          </div>

          {st.loading && st.rows.length === 0 && (
            <div role="status" aria-label="Loading">
              <div className="fh-skel" />
              <div className="fh-skel" />
              <div className="fh-skel" />
            </div>
          )}

          {st.error && (
            <p className="fh-msg err" role="alert">
              {st.error}
            </p>
          )}

          {!st.loading && !st.error && st.rows.length === 0 && (
            <p className="fh-msg">No inspections found.</p>
          )}

          <ul
            className={`fh-list${st.loading ? " busy" : ""}`}
            aria-busy={st.loading}
          >
            {st.rows.map((r, i) => (
              <li key={r.key} style={{ "--i": i }}>
                <button
                  type="button"
                  className={`fh-row${r.bad ? " bad" : ""}`}
                  onClick={() => onOpen?.(r)}
                >
                  <div className="fh-row-top">
                    <div className="fh-record-id">
                      <span className="fh-record-label">Inspection ID</span>
                      <b>{r.id}</b>
                    </div>
                    <span className="fh-badge">{r.result}</span>
                  </div>

                  <div className="fh-record-title">{r.title}</div>

                  <div className="fh-record-info">
                    <span>{r.buyer || "-"}</span>
                    {r.po && (
                      <span>
                        <b>PO</b>
                        {r.po}
                      </span>
                    )}
                  </div>

                  <div className="fh-record-footer">
                    <span>{dateLabel(r.date)}</span>
                    <span>{r.qty} pcs inspected</span>
                    {r.defect != null && (
                      <span>{r.defect} defects</span>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>

          <div className="fh-pagination">
            <Pager
              total={st.total}
              page={page}
              size={SIZE}
              onPage={setPage}
            />
          </div>
        </div>
      </div>

      <MenuDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        user={user}
        items={menuItems}
        active="history"
        onSelect={(key) => {
          setMenuOpen(false);
          onNavigate?.(key);
        }}
        onLogout={onLogout}
      />
    </main>
  );
}
