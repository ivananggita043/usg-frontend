import { useMemo, useRef, useState } from "react";
import { MENU_SUPER, menuAdminFor } from "../config/menus.js";
import { adminDay } from "../mock/dashboardData.js";
import StatusBar from "./StatusBar.jsx";
import MenuDrawer from "./MenuDrawer.jsx";
import "./DashboardUser.css";
import "./AdminDashboard.css";
import BuyerPerformance from "./BuyerPerformance.jsx";
import { useCuttingDay } from "../api/cutting.js";
import "./StatsLineDefects.css";
import { useInspectionDay } from "../api/inspectionReports.js";
import { useBuyerStyleReport } from "../api/buyerStyleReport.js";

/* ---------- helper tanggal ---------- */
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sept", "Oct", "Nov", "Dec",
];
const pad = (n) => String(n).padStart(2, "0");
const toISO = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromISO = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const longDate = (s) => {
  const d = fromISO(s);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
const shortDate = (s) => {
  const d = fromISO(s);
  return `${d.getDate()} ${SHORT[d.getMonth()]}`;
};

const greeting = () => {
  const h = new Date().getHours();
  if (h < 11) return "Good morning";
  if (h < 15) return "Good afternoon";
  if (h < 18) return "Good evening";
  return "Good night";
};

const TODAY = toISO(new Date());

// 90% ke atas hijau, 80-89% oranye, di bawah 80% merah
const level = (p) => (p >= 90 ? "good" : p >= 80 ? "warn" : "bad");
const INSPECTION_LIVE = ["sewing", "washing", "finishing", "packing"];
const EMPTY = {
  overview: { inspections: 0, defect: 0, passRate: 0, total: 0 },
  lines: [],
};

/* ---------- helper grafik ---------- */
const BAR_COLORS = [
  "#4674b8", "#74c0d0", "#2d4d68", "#a8c5e2", "#66a7dc", "#80cbe0",
];
const colorAt = (i) => BAR_COLORS[i % BAR_COLORS.length];
const num = (v) => (Number(v) || 0).toLocaleString("en-US");

// Jarak angka sumbu Y yang "bulat": 1, 2, 5, 10, 20, ...
const niceStep = (raw) => {
  if (raw <= 1) return 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].find((m) => m * pow >= raw) * pow;
};

export default function AdminDashboard({
  user,
  section,
  onNavigate,
  onBack,
  onLogout,
}) {
  const [date, setDate] = useState(TODAY);
  const [menuOpen, setMenuOpen] = useState(false);
  const [page, setPage] = useState("home");
  const dateRef = useRef(null);

  const sec = String(
    section ?? user.section ?? user.process ?? "sewing",
  ).toLowerCase();
  const isCutting = sec === "cutting";
  const isInsp = INSPECTION_LIVE.includes(sec);
  const isLive = isCutting || isInsp;
  const liveCut = useCuttingDay(date, isCutting);
  const liveInsp = useInspectionDay(sec, date, isInsp);
  const buyerStyle = useBuyerStyleReport(date, isInsp);
  const live = isCutting ? liveCut : liveInsp;
  const mock = useMemo(() => adminDay(sec, date), [sec, date]);
  const {
    overview,
    lines,
    processes = [],
    topDefects = [],
    washingTypes = [],
  } = isLive ? (live.data ?? EMPTY) : mock;
  const isToday = date === TODAY;

  const openCalendar = () => {
    const el = dateRef.current;
    if (el?.showPicker) el.showPicker();
    else el?.click();
  };

  return (
    <main className={`dash ${isCutting ? "admin-cutting" : ""}`}>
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
              {greeting()},{" "}
              <span className="code">{user?.name || "Admin"}</span>
            </h1>
            <p className="dash-area">{sec.toUpperCase()} QC</p>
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

        {/* Pilih tanggal */}
        <div className="datepick">
          <button type="button" className="date-chip" onClick={openCalendar}>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <rect
                x="0.5"
                y="1.5"
                width="11"
                height="10"
                rx="1.5"
                fill="none"
                stroke="currentColor"
              />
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

        {/* Overview */}
        <section className="card summary">
          <h2 className="summary-title">
            {isCutting
              ? "Overview"
              : isToday
                ? "Today’s Overview"
                : `Overview – ${shortDate(date)}`}
          </h2>
          <div className="stats filled">
            <Stat value={overview.inspections} label="inspections" />
            <Stat value={overview.defect} label="defect" tone="red" />
            <Stat
              value={`${overview.passRate}%`}
              label="pass rate"
              tone="green"
            />
            <Stat value={overview.total} label="total amount" />
          </div>
        </section>

        {isLive && live.loading && <p className="empty">Loading…</p>}
        {isLive && live.error && (
          <p className="empty" role="alert">
            {live.error}
          </p>
        )}

        {/* Top 3 defect per proses (Cutting) */}
        {isCutting && processes.length > 0 && (
          <section className="cut-section">
            <h2 className="recent-title">Top 3 Defects per Process</h2>
            <ul className="sld-list">
              {processes.map((p, i) => {
                const top = p.top ?? [];
                const max = Math.max(1, ...top.map((d) => d.count));
                return (
                  <li
                    key={p.name}
                    className="sld-line"
                    style={{ "--accent": colorAt(i) }}
                  >
                    <div className="sld-head">
                      <span className="sld-nm">{p.name}</span>
                      <span className="sld-rate">{p.rate}%</span>
                    </div>
                    <span className="sld-meta">
                      {num(p.inspected)} pcs inspected · {num(p.defects)}{" "}
                      defects
                    </span>
                    {top.length === 0 ? (
                      <p className="sld-empty">No defects found.</p>
                    ) : (
                      <ol className="sld-top">
                        {top.map((d, k) => (
                          <li key={d.name}>
                            <span className="sld-rank">{k + 1}</span>
                            <div className="sld-grow">
                              <div className="row">
                                <span>{d.name}</span>
                                <b>{num(d.count)}</b>
                              </div>
                              <div className="bar">
                                <i
                                  style={{ width: `${(d.count / max) * 100}%` }}
                                />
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

        {/* Grafik defect per proses (Cutting) */}
        {isCutting && processes.length > 0 && (
          <section className="cut-section">
            <h2 className="recent-title">Defects per Process</h2>
            <DefectChart key={date} processes={processes} />
          </section>
        )}

        {/* Performa per line / proses */}
        <div className={isCutting ? "cut-section" : undefined}>
          <h2 className="recent-title">
            {isCutting
              ? "Process Performance"
              : isToday
                ? "Today’s Line Performance"
                : `Line Performance – ${shortDate(date)}`}
          </h2>

          {lines.length === 0 ? (
            !(isLive && (live.loading || live.error)) && (
              <p className="empty">No data for this date.</p>
            )
          ) : (
            <>
              {isCutting ? (
                <ul className="card perf">
                  {lines.map((l) => {
                    const info = processes.find((p) => p.name === l.name);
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
                                <dt>Inspected</dt>
                                <dd>{num(info.inspected)} pcs</dd>
                              </div>
                              <div>
                                <dt>Defects</dt>
                                <dd>{num(info.defects)}</dd>
                              </div>
                              <div>
                                <dt>Defect rate</dt>
                                <dd>{(Number(info.rate) || 0).toFixed(2)}%</dd>
                              </div>
                            </dl>
                          ) : (
                            <p>No detail for this process.</p>
                          )}
                        </details>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <ul className="card perf">
                  {lines.map((l) => (
                    <li key={l.name} className={`perf-row ${level(l.pct)}`}>
                      <div className="top">
                        <span className="nm">{l.name}</span>
                        <strong>{l.pct}%</strong>
                      </div>
                      <div
                        className="bar"
                        role="img"
                        aria-label={`${l.name} ${l.pct} percent`}
                      >
                        <i style={{ width: `${l.pct}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="perf-legend">
                Green 90% above · Orange 80–89% · Red below 80%
              </p>
            </>
          )}

        </div>

        {isInsp && topDefects.length > 0 && (
          <>
            <h2 className="recent-title">Top 3 Defects</h2>
            <ul className="card sa-top">
              {topDefects.map((d, i) => {
                const max = Math.max(1, topDefects[0].count);
                return (
                  <li key={d.name}>
                    <span className="rank">{i + 1}</span>
                    <div className="grow">
                      <div className="top">
                        <span className="nm">{d.name}</span>
                        <strong>{d.count}</strong>
                      </div>
                      <div className="bar red">
                        <i style={{ width: `${(d.count / max) * 100}%` }} />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {sec === "washing" && washingTypes.length > 0 && (
          <>
            <h2 className="recent-title">Bulk vs Repair</h2>
            <ul className="card perf">
              {washingTypes.map((w) => (
                <li key={w.name} className={`perf-row ${level(w.pct)}`}>
                  <div className="top">
                    <span className="nm">{w.name}</span>
                    <strong>{w.pct}%</strong>
                  </div>
                  <div
                    className="bar"
                    role="img"
                    aria-label={`${w.name} ${w.pct} percent`}
                  >
                    <i style={{ width: `${w.pct}%` }} />
                  </div>
                  <p className="sld-meta" style={{ margin: "6px 0 0" }}>
                    {w.inspections} inspections · {w.qty} pcs · {w.defects}{" "}
                    defects
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
        {!isCutting && (
          <BuyerPerformance
            sections={[sec]}
            date={date}
            live={isInsp ? buyerStyle : undefined}
          />
        )}
      </div>

      <MenuDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        user={user}
        items={onBack ? MENU_SUPER : menuAdminFor(sec)}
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

/* ---------- grafik batang: hover / klik untuk keterangan ---------- */
function DefectChart({ processes }) {
  const [hover, setHover] = useState(null);
  const [pinned, setPinned] = useState(null);

  const max = Math.max(1, ...processes.map((p) => Number(p.defects) || 0));
  const step = niceStep(max / 8);
  const yMax = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: yMax / step + 1 }, (_, i) => i * step);

  const activeName = hover ?? pinned;
  const index = processes.findIndex((p) => p.name === activeName);
  const active = processes[index];
  const position = ((index + 0.5) / processes.length) * 100;

  const close = () => {
    setHover(null);
    setPinned(null);
  };

  return (
    <div className="dc-card" onKeyDown={(e) => e.key === "Escape" && close()}>
      <div className="dc-body">
        <div className="dc-axis" aria-hidden="true">
          {ticks.map((t, i) => (
            <span
              key={t}
              className={t > yMax * 0.35 ? "boxed" : ""}
              style={{ bottom: `${(t / yMax) * 100}%`, "--box": colorAt(i) }}
            >
              {t}
            </span>
          ))}
        </div>

        <div className="dc-plot">
          {ticks.map((t) => (
            <i
              key={t}
              className="dc-grid"
              style={{ bottom: `${(t / yMax) * 100}%` }}
            />
          ))}

          <div className="dc-cols">
            {processes.map((p, i) => (
              <button
                type="button"
                key={p.name}
                className={`dc-col ${active && active.name !== p.name ? "dim" : ""
                  }`}
                aria-label={`${p.name}: ${num(p.defects)} defects`}
                aria-pressed={pinned === p.name}
                onPointerEnter={(e) =>
                  e.pointerType === "mouse" && setHover(p.name)
                }
                onPointerLeave={() => setHover(null)}
                onFocus={(e) =>
                  e.target.matches(":focus-visible") && setHover(p.name)
                }
                onBlur={close}
                onClick={() => {
                  if (pinned === p.name) close();
                  else setPinned(p.name);
                }}
              >
                <span
                  className="dc-bar"
                  style={{
                    height: `${((Number(p.defects) || 0) / yMax) * 100}%`,
                    background: colorAt(i),
                  }}
                />
              </button>
            ))}
          </div>

          {active && (
            <div
              className="dc-tip"
              role="status"
              style={{
                left: `${position}%`,
                transform: `translateX(-${position}%)`,
              }}
            >
              <strong>{active.name}</strong>
              <dl>
                <dt>Defects</dt>
                <dd>{num(active.defects)}</dd>
                <dt>Inspected</dt>
                <dd>{num(active.inspected)} pcs</dd>
                <dt>Defect rate</dt>
                <dd>{(Number(active.rate) || 0).toFixed(2)}%</dd>
              </dl>
              {active.top?.length > 0 && (
                <ol>
                  {active.top.map((d) => (
                    <li key={d.name}>
                      <span>{d.name}</span>
                      <b>{num(d.count)}</b>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="dc-labels" aria-hidden="true">
        {processes.map((p) => (
          <span key={p.name}>{p.name}</span>
        ))}
      </div>
      <p className="dc-hint">Hover or tap a bar to see details.</p>
    </div>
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