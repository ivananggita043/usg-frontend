
import { useEffect, useRef, useState } from "react";
import { MENU_SUPER, menuAdminFor } from "../config/menus.js";
import StatusBar from "./StatusBar.jsx";
import MenuDrawer from "./MenuDrawer.jsx";
import { useFinalAdmin } from "../api/finalAdmin.js";
import { fetchFinalHistoryPage } from "../api/finalHistory.js";
import { useRemembered } from "../hooks/useRemembered.js";
import "./DashboardUser.css";
import "./FinalAdminDashboard.css";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];
const pad = (n) => String(n).padStart(2, "0");
const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => {
  const [y, m, d] = String(s).slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
};
const longDate = (s) => {
  const d = parse(s);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
const shortDate = (s) => {
  const d = parse(s);
  return `${d.getDate()} ${SHORT[d.getMonth()]}`;
};
const TODAY = toISO(new Date());
const num = (n) => Number(n ?? 0).toLocaleString("en-US");

const greeting = () => {
  const h = new Date().getHours();
  return h < 11 ? "Good morning" : h < 15 ? "Good afternoon" : h < 18 ? "Good evening" : "Good night";
};

export default function FinalAdminDashboard({ user, onNavigate, onBack, onLogout, onOpen }) {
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

  return (
    <main className="dash fad">
      <StatusBar />

      <div className="dash-inner">
        {onBack && (
          <button type="button" className="sa-back" onClick={onBack}>
            ‹ All sections
          </button>
        )}

        <header className="dash-head">
          <div>
            <h1 className="dash-greeting">
              {greeting()}, <span className="code">{user?.name || "Admin"}</span>
            </h1>
            <p className="dash-area">FINAL QC</p>
          </div>

          <button
            type="button"
            className="burger"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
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

          <input
            ref={dateRef}
            className="date-native"
            type="date"
            value={date}
            max={TODAY}
            tabIndex={-1}
            aria-label="Choose date"
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
        </div>

        {data && data.range[0] !== data.range[1] && (
          <p className="fad-range">{rangeText}</p>
        )}

        {loading && (
          <div className="fa-loading">
            <span className="fa-spinner" />
          </div>
        )}

        {error && <p className="empty" role="alert">{error}</p>}

        {data && !error && (
          <>
            <section className="fa-panel fa-overview">
              <h2>Overview</h2>
              <div className="fa-top">
                <div>
                  <strong>{num(data.inspections)}</strong>
                  <span>inspections</span>
                </div>
                <div className="red">
                  <strong>{num(data.major)}</strong>
                  <span>total major</span>
                </div>
                <div className="red">
                  <strong>{data.defectRate}%</strong>
                  <span>defect rate</span>
                </div>
              </div>
            </section>

            <Highlights buyers={data.buyers} purposes={data.purposes} />
            <Chart buyers={data.buyers} />
            <Cards title="Buyer Details" items={data.buyers} />
            <Cards title="Inspection Purpose" items={data.purposes} />
            <Severity major={data.major ?? 0} minor={data.minor ?? 0} />
            <Shipment data={data} />
          </>
        )}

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
        onSelect={(key) => {
          setPage(key);
          onNavigate?.(key);
        }}
        onLogout={onLogout}
      />
    </main>
  );
}

function Highlights({ buyers = [], purposes = [] }) {
  const best = (list, key) =>
    list.reduce(
      (a, b) => Number(b[key]) > Number(a?.[key] ?? 0) ? b : a,
      null
    );

  const risk = best(buyers, "rate");
  const busy = best(buyers, "inspected");
  const purpose = best(purposes, "inspections");
  const clean = buyers.filter((b) => b.inspected > 0 && !b.defects).length;

  const items = [
    ["rose", "Highest defect rate", risk?.name, risk && `${risk.rate}% defect`],
    ["blue", "Most pcs inspected", busy?.name, busy && `${num(busy.inspected)} pcs`],
    ["teal", "Top purpose", purpose?.name, purpose && `${num(purpose.inspections)} inspections`],
    ["mintcard", "Buyers without defects", num(clean), `of ${num(buyers.length)} buyers`],
  ];

  return (
    <section className="fa-panel">
      <h2>Highlights</h2>
      <ul className="fa-high">
        {items.map(([tone, label, value, note]) => (
          <li key={label} className={tone}>
            <span>{label}</span>
            <strong>{value || "–"}</strong>
            <small>{note || "No data"}</small>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Severity({ major, minor }) {
  const [active, setActive] = useState(null);
  const total = major + minor;
  let from = -Math.PI / 2;

  const slices = [["major", "Major", major], ["minor", "Minor", minor]].map(
    ([key, label, value]) => {
      const angle = total ? (value / total) * Math.PI * 2 : 0;
      const to = from + angle;
      const mid = from + angle / 2;
      const point = (a) => `${100 + 80 * Math.cos(a)} ${100 + 80 * Math.sin(a)}`;
      const d = `M100 100 L${point(from)} A80 80 0 ${angle > Math.PI ? 1 : 0} 1 ${point(to)} Z`;
      from = to;

      return {
        key,
        label,
        value,
        d,
        mid,
        full: value === total && total > 0,
        percent: total ? ((value / total) * 100).toFixed(1) : "0.0",
      };
    }
  );

  const sel = slices.find((x) => x.key === active);

  return (
    <section className="fa-panel">
      <h2>Defect Severity</h2>
      <div className="fa-inner fa-pie-box">
        {total === 0 ? (
          <p className="empty">No defects in this period.</p>
        ) : (
          <>
            <svg className="fa-pie" viewBox="0 0 200 200" aria-hidden="true">
              {slices.filter((x) => x.value > 0).map((x) => {
                const props = {
                  className: `${x.key}${active === x.key ? " on" : ""}${active && active !== x.key ? " off" : ""}`,
                  onMouseEnter: () => setActive(x.key),
                  onMouseLeave: () => setActive(null),
                };

                if (x.full) {
                  return <circle key={x.key} {...props} cx="100" cy="100" r="80" />;
                }

                return (
                  <path
                    key={x.key}
                    {...props}
                    d={x.d}
                    style={{
                      "--dx": `${10 * Math.cos(x.mid)}px`,
                      "--dy": `${10 * Math.sin(x.mid)}px`,
                    }}
                  />
                );
              })}
            </svg>

            <div className="fa-keys">
              {slices.map((x) => (
                <button
                  key={x.key}
                  type="button"
                  className={x.key}
                  aria-pressed={active === x.key}
                  onMouseEnter={() => setActive(x.key)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(x.key)}
                  onBlur={() => setActive(null)}
                >
                  <i />{x.label}<b>{num(x.value)}</b>
                </button>
              ))}
            </div>

            <p key={active ?? "all"} className="fa-pie-info" aria-live="polite">
              {sel
                ? `${sel.label}: ${num(sel.value)} of ${num(total)} defects (${sel.percent}%)`
                : `${num(total)} defects. Hover a slice for details.`}
            </p>
          </>
        )}
      </div>
    </section>
  );
}

function Shipment({ data }) {
  const [active, setActive] = useState(null);
  const total = data.release + data.reject + data.pending;

  const items = [
    ["release", "Release", data.release],
    ["reject", "Reject", data.reject],
    ["pending", "No result", data.pending],
  ];

  const share = (n) => total ? Math.round((n / total) * 100) : 0;

  return (
    <section className="fa-panel">
      <h2>Shipment Result <small>{data.releaseRate}% released</small></h2>

      <div className="fa-inner fa-hbar">
        {items.map(([k, label, n]) => (
          <div
            key={k}
            className={`fa-hrow ${k}`}
            tabIndex={0}
            onMouseEnter={() => setActive(k)}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(k)}
            onBlur={() => setActive(null)}
          >
            <div>
              <p>{label}<b>{num(n)}</b></p>
              <div className="fa-htrack">
                <i style={{ width: `${share(n)}%` }} />
              </div>
              {active === k && (
                <small>{num(n)} of {num(total)} inspections ({share(n)}%)</small>
              )}
            </div>
          </div>
        ))}

        <div className="fa-axis" aria-hidden="true">
          {[0, 25, 50, 75, 100].map((v) => <span key={v}>{v}%</span>)}
        </div>
      </div>
    </section>
  );
}

function Chart({ buyers = [] }) {
  const [metric, setMetric] = useState("defects");
  const [picked, setPicked] = useState(null);
  const isRate = metric === "rate";

  const max = Math.max(0, ...buyers.map((b) => Number(b[metric]) || 0));
  const step = isRate ? Math.ceil(max / 4 * 10) / 10 || 1 : Math.ceil(max / 4) || 1;
  const top = step * 4;
  const sel = buyers.find((b) => b.name === picked);

  return (
    <section className="fa-panel">
      <h2>Defects per Buyer</h2>

      <div className="fa-inner">
        <div className="fa-chips">
          {[["defects", "Defects"], ["rate", "% Defect"], ["inspections", "Inspections"]].map(
            ([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={metric === k}
                onClick={() => setMetric(k)}
              >
                {label}
              </button>
            )
          )}
        </div>

        {buyers.length === 0 ? (
          <p className="empty">No data for this period.</p>
        ) : (
          <>
            <div className="fa-chart">
              <div className="fa-y" aria-hidden="true">
                {[4, 3, 2, 1, 0].map((i) => (
                  <span key={i}>{+(step * i).toFixed(1)}</span>
                ))}
              </div>

              <div className="fa-scroll">
                <div className="fa-bars">
                  {buyers.map((b, i) => (
                    <button
                      key={b.name}
                      type="button"
                      className="fa-col"
                      aria-pressed={picked === b.name}
                      aria-label={`${b.name}: ${b[metric]}`}
                      onClick={() => setPicked(b.name)}
                      onMouseEnter={() => setPicked(b.name)}
                      onFocus={() => setPicked(b.name)}
                    >
                      <span className="fa-plot">
                        <i
                          className={`c${i % 4}`}
                          style={{ height: `${((Number(b[metric]) || 0) / top) * 100}%` }}
                        />
                      </span>
                      <span className="fa-x">{b.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {sel ? (
              <div className="fa-info" aria-live="polite">
                <b>{sel.name}</b>
                <span>{num(sel.inspections)} inspections</span>
                <span>{num(sel.inspected)} pcs</span>
                <span>{num(sel.defects)} defects</span>
                <span>{sel.rate}% defect</span>
                <span>Release {num(sel.release)}</span>
                <span>Reject {num(sel.reject)}</span>
              </div>
            ) : (
              <p className="fa-hint">Hover or tap a bar to see details.</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function Cards({ title, items = [] }) {
  if (items.length === 0) return null;

  return (
    <section className="fa-panel">
      <h2>{title}</h2>
      <ul className="fa-grid">
        {items.map((x) => (
          <li key={x.name}>
            <div className="head">
              <b>{x.name}</b>
              <em>{x.rate != null ? `${x.rate}%` : `${num(x.inspections)}x`}</em>
            </div>
            <p>{num(x.inspections)} inspections · {num(x.defects)} defects</p>
            <p>Release <b>{num(x.release)}</b> · Reject <b>{num(x.reject)}</b></p>
          </li>
        ))}
      </ul>
    </section>
  );
}

const SIZE = 6;

function FinalList({ range, ready, onOpen, onViewAll }) {
  const [tab, setTab] = useRemembered("fad.tab", "pre");
  const [word, setWord] = useRemembered("fad.word", "");
  const [kw, setKw] = useRemembered("fad.kw", "");
  const [st, setSt] = useState({
    rows: [],
    total: 0,
    loading: true,
    error: "",
  });

  const [start, end] = range;

  useEffect(() => {
    const t = setTimeout(() => setKw(word.trim()), 400);
    return () => clearTimeout(t);
  }, [word]);

  useEffect(() => {
    if (!ready) return;

    const ctrl = new AbortController();
    setSt((s) => ({ ...s, loading: true, error: "" }));

    fetchFinalHistoryPage(
      {
        tab,
        page: 0,
        size: SIZE,
        startDate: start,
        endDate: end,
        keyword: kw,
      },
      ctrl.signal
    )
      .then((r) => setSt({ ...r, loading: false, error: "" }))
      .catch((e) => {
        if (e?.name === "AbortError") return;
        setSt({
          rows: [],
          total: 0,
          loading: false,
          error: e.message || "Failed to load data.",
        });
      });

    return () => ctrl.abort();
  }, [ready, tab, start, end, kw]);

  return (
    <section className="fa-panel fa-list" aria-label="Inspection list">
      <h2>Inspections</h2>

      <div className="fa-switch">
        {[["pre", "PRE & FINAL"], ["inline", "IN LINE"]].map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={tab === k}
            onClick={() => setTab(k)}
          >
            {label}
          </button>
        ))}
      </div>

      <label className="hs-search fa-search">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          type="search"
          value={word}
          maxLength={60}
          placeholder="Search by PO, style, or buyer..."
          aria-label="Search inspections"
          onChange={(e) => setWord(e.target.value)}
        />
      </label>

      {st.loading && (
        <div className="fa-loading">
          <span className="fa-spinner" />
        </div>
      )}

      {st.error && <p className="empty" role="alert">{st.error}</p>}

      {!st.loading && !st.error && st.rows.length === 0 && (
        <p className="empty">No inspections in this period.</p>
      )}

      <ul>
        {st.rows.map((r) => (
          <li key={r.key}>
            <button type="button" className="fa-card" onClick={() => onOpen?.(r)}>
              <span className="row">
                <small>{r.id}</small>
                <em className={r.bad ? "bad" : ""}>{r.result}</em>
              </span>
              <b>{r.title}</b>
              <small>{r.buyer} · {r.style}{r.po ? ` · PO ${r.po}` : ""}</small>
              <small>{shortDate(r.date)} · {num(r.qty)} pcs{r.defect != null ? ` · ${r.defect} defect` : ""}</small>
            </button>
          </li>
        ))}
      </ul>

      {!st.loading && !st.error && st.total > 0 && (
        <div className="fad-more">
          <p className="dim">
            Showing the latest {Math.min(SIZE, st.total)} of {num(st.total)}
          </p>

          {st.total > SIZE && onViewAll && (
            <button type="button" className="fa-all" onClick={onViewAll}>
              View all {num(st.total)} data
            </button>
          )}
        </div>
      )}
    </section>
  );
}
