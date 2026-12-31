import { useMemo, useRef, useState } from "react";
import { useRemembered } from "../hooks/useRemembered.js";
import { MENU_SUPER } from "../config/menus.js";
import { superDay } from "../mock/dashboardData.js";
import StatusBar from "./StatusBar";
import MenuDrawer from "./MenuDrawer";
import "./AdminDashboard.css";
import "./SuperAdminDashboard.css";
import BuyerPerformance from "./BuyerPerformance.jsx";
import { SECTIONS } from "../config/sections.js";
import { useSuperDay } from "../api/superDashboard.js";
import { useBuyerStyleDay } from "../api/inspectionReports.js";

/* ---------- helper tanggal ---------- */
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
const greeting = () => {
  const h = new Date().getHours();
  if (h < 11) return "Good Morning";
  if (h < 15) return "Good Afternoon";
  if (h < 18) return "Good Evening";
  return "Good Night";
};
const num = (n) => Number(n).toLocaleString("en-US"); // 1234 -> 1.234
const pct = (n) =>
  `${Number(n).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`; // 98.8 -> 98.8%

const TODAY = toISO(new Date());

const level = (p) => (p >= 90 ? "good" : p >= 80 ? "warn" : "bad");

export default function SuperAdminDashboard({
  user,
  onNavigate,
  onOpenSection,
  onOpenBuyerStyle,
  onLogout,
}) {
  const [date, setDate] = useRemembered("sad.date", TODAY);
  const [menuOpen, setMenuOpen] = useState(false);
  const [page, setPage] = useState("home");
  const dateRef = useRef(null);
  const mock = useMemo(() => superDay(date), [date]);
  const live = useSuperDay(date, mock);
  const { kpi, sections } = live.data ?? { kpi: null, sections: [] };
  const [bsSec, setBsSec] = useRemembered("sad.bs", "sewing");
  const buyerStyle = useBuyerStyleDay(bsSec, date, true, live.refreshKey);
  const topDefects = live.data?.topDefects ?? [];
  const isToday = date === TODAY;
  const maxDefect = Math.max(1, ...topDefects.map((d) => d.count));

  const openCalendar = () => {
    const el = dateRef.current;
    if (el?.showPicker) el.showPicker();
    else el?.click();
  };

  return (
    <main className="dash sad">
      <StatusBar />

      <div className="dash-inner">
        <header className="dash-head">
          <div>
            <h1 className="dash-greeting">
              {greeting()},{" "}
              <span className="code">{user?.name || "Super Admin"}</span>
            </h1>
            <p className="dash-area">
              {isToday ? "Here’s today QC overview" : "QC overview"}
            </p>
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

        {isToday && live.updatedAt && (
          <p className="sa-note" role="status">
            Live · updated{" "}
            {new Date(live.updatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
            {" "}· refreshes after new input, at least every 30 minutes
          </p>
        )}

        {/* KPI */}
        {live.loading && !live.data ? (
          <p className="sa-msg" role="status">Loading QC overview…</p>
        ) : live.error ? (
          <p className="sa-msg err" role="alert">{live.error}</p>
        ) : (
          <>
            {live.failed.length > 0 && (
              <p className="sa-msg warn" role="alert">Could not load: {live.failed.join(", ")}.</p>
            )}

            {/* KPI */}
            <div className="sa-kpis">
              <Kpi
                label="Total Inspect"
                value={num(kpi.inspections.value)}
                delta={kpi.inspections.delta}
                upIsGood
              />
              <Kpi
                label="Pass Rate"
                value={pct(kpi.passRate.value)}
                delta={kpi.passRate.delta}
                upIsGood
                tone="green"
                decimals
              />
              <Kpi
                label="Defects"
                value={num(kpi.defects.value)}
                delta={kpi.defects.delta}
                upIsGood={false}
                tone="red"
              />
              <Kpi
                label="Active QC (sample)"
                value={num(mock.kpi.activeQc.value)}
                delta={mock.kpi.activeQc.delta}
                upIsGood
              />
            </div>
            <p className="sa-note">Totals exclude Final</p>

            <div className="sa-two">
              <div className="sa-col">
                {/* Quality performance */}
                <h2 className="recent-title">Quality Performance</h2>

              {sections.length === 0 ? (
                <p className="empty">No data for this date.</p>
              ) : (
                <>
                  <ul className="card sa-sections">
                    {sections.map((s) => (
                      <li key={s.key}>
                        <div
                          className={`sa-section ${level(s.pct)}`}
                          role="group"
                          aria-label={`${s.name}, ${s.pct} percent`}
                        >
                          <div className="top">
                            <span className="nm">
                              {s.name}
                              {s.sample && (
                                <span
                                  style={{
                                    marginLeft: 8,
                                    fontSize: 14,
                                    fontWeight: 400,
                                    color: "#666",
                                  }}
                                >
                                  (sample data)
                                </span>
                              )}
                            </span>
                            <strong>{s.pct}%</strong>
                          </div>
                          <div
                            className="bar"
                            role="img"
                            aria-label={`${s.name} ${s.pct} percent`}
                          >
                            <i style={{ width: `${s.pct}%` }} />
                          </div>
                          <div className="meta">
                            <span>{num(s.pieces ?? s.inspections)} pcs</span>
                            <span>{num(s.defects)} defect</span>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <p className="sa-note">
                    Green 90% above · Yellow 80–89% · Red below 80%
                  </p>
                </>
              )}

              </div>
              {topDefects.length > 0 && (
                <div className="sa-col">
                  <h2 className="recent-title">Top Defects End to End</h2>
                  <ul className="card sa-top">
                    {topDefects.map((d, i) => (
                      <li key={d.name}>
                        <span className="rank">{i + 1}</span>
                        <div className="grow">
                          <div className="top">
                            <span className="nm">{d.name}</span>
                            <strong>{d.count}</strong>
                          </div>
                          <div className="bar red">
                            <i style={{ width: `${(d.count / maxDefect) * 100}%` }} />
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </>
        )}

        {/* Top 3 defect tiap section */}
        {sections.some((s) => !s.sample) && (
          <>
            <h2 className="recent-title">Top Defects by Section</h2>
            <div className="sa-topsec">
              {sections
                .filter((s) => !s.sample)
                .map((s) => {
                  const max = Math.max(1, ...(s.top ?? []).map((d) => d.count));
                  return (
                    <section key={s.key} className="card sa-topgrp" aria-label={`Top defects ${s.name}`}>
                      <h3>
                        <span>{s.name}</span>
                        <small>{num(s.defects)} defect total</small>
                      </h3>
                      {(s.top ?? []).length === 0 ? (
                        <p className="empty" style={{ margin: 0, fontSize: 16 }}>No defects recorded.</p>
                      ) : (
                        <ul className="sa-top">
                          {s.top.map((d, i) => (
                            <li key={d.name}>
                              <span className="rank">{i + 1}</span>
                              <div className="grow">
                                <div className="top">
                                  <span className="nm">{d.name}</span>
                                  <strong>
                                    {num(d.count)}
                                    {s.defects > 0 && (
                                      <span className="sa-share"> · {Math.round((d.count / s.defects) * 100)}%</span>
                                    )}
                                  </strong>
                                </div>
                                <div className="bar red">
                                  <i style={{ width: `${(d.count / max) * 100}%` }} />
                                </div>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  );
                })}
            </div>
          </>
        )}

        <BuyerPerformance
          sections={["cutting", "sewing", "washing", "finishing", "packing"]}
          section={bsSec}
          onSection={setBsSec}
          date={date}
          live={buyerStyle}
          onSelect={(sel) =>
            onOpenBuyerStyle?.({ ...sel, date, section: bsSec })
          }
        />
        <p className="sa-note">
          Buyer &amp; Style covers Sewing, Washing, Finishing and Packing.
          Cutting and Final are not included.
        </p>
      </div>

      <MenuDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        user={user}
        items={MENU_SUPER}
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

function Kpi({ label, value, delta, upIsGood, tone }) {
  const dir = delta > 0 ? "up" : delta < 0 ? "down" : "flat";
  const good = dir === "flat" ? null : (dir === "up") === upIsGood;
  const text = `${Math.abs(delta).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;
  return (
    <div className="card sa-kpi">
      <p className="lbl">{label}</p>
      <p className={`val ${tone ?? ""}`}>{value}</p>
      <p className={`delta ${good === null ? "flat" : good ? "good" : "bad"}`}>
        <span aria-hidden="true">
          {dir === "up" ? "↑" : dir === "down" ? "↓" : "–"}
        </span>{" "}
        {text}
        <span className="vs"> vs yesterday</span>
      </p>
    </div>
  );
}