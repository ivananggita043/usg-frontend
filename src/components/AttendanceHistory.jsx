
import { useEffect, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import MenuIcon from "./MenuIcon.jsx";
import { SECTIONS } from "../config/sections.js";
import {
  useMyAttendance,
  todayISO,
  shift,
  rangeOf,
} from "../api/attendanceHistory.js";
import "./DashboardUser.css";
import "./Users.css";
import "./AttendanceAdmin.css";
import "./AttendanceHistory.css";
import Pager from "./Pager.jsx";

const TZ = "Asia/Jakarta";

const MONTHS = [
  "January", "February", "March", "April",
  "May", "June", "July", "August",
  "September", "October", "November", "December",
];

const MENU = [
  { key: "home", label: "HOME", icon: "home" },
  { key: "history", label: "HISTORY", icon: "history" },
  { key: "attendance", label: "ATTENDANCE", icon: "attendance" },
  { key: "profile", label: "PROFILE", icon: "profile" },
];

const dp = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m: m - 1, d };
};

const label = (mode, [from, to]) => {
  if (mode === "daily")
    return new Date(`${from}T12:00:00+07:00`).toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: TZ,
    });

  const a = dp(from);
  const b = dp(to);

  if (mode === "monthly") return `${MONTHS[a.m]} ${a.y}`;

  return a.m === b.m
    ? `${a.d} – ${b.d} ${MONTHS[b.m]} ${b.y}`
    : `${a.d} ${MONTHS[a.m].slice(0, 3)} – ${b.d} ${MONTHS[b.m].slice(0, 3)} ${b.y}`;
};

const dayText = (iso) =>
  new Date(`${iso}T12:00:00+07:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: TZ,
  });

const clock = (t) =>
  t
    ? new Date(t)
      .toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: TZ,
      })
      .replace(":", ".")
    : "–";

const dur = (m) =>
  m == null ? "–" : `${Math.floor(m / 60)}h ${m % 60}min`;

const tone = (r) => (r >= 90 ? "ok" : r >= 70 ? "warn" : "bad");

const secLabel = (s) =>
  String(SECTIONS[String(s).toLowerCase()]?.label ?? s ?? "").toUpperCase();

const lineText = (lines) => {
  const n = (lines ?? []).map((l) => l.name).join(", ");
  return n
    ? /^line/i.test(n)
      ? n.toUpperCase()
      : `LINE ${n.toUpperCase()}`
    : "NO LINE";
};

const STATUS = {
  INCOMPLETE: ["No check-out", "warn"],
  ABSENT: ["Absent", "bad"],
  PERMISSION: ["Permission", "info"],
};

export default function AttendanceHistory({
  onBack,
  user = {},
  onLogout,
  onNavigate,
}) {
  const [mode, setMode] = useState("daily");
  const [anchor, setAnchor] = useState(todayISO());
  const [menuOpen, setMenuOpen] = useState(false);

  const {
    range,
    recs,
    perf,
    loading,
    error,
    reload,
    mock,
  } = useMyAttendance(mode, anchor);

  const [page, setPage] = useState(1);
  const size = 10;

  useEffect(() => {
    setPage(1);
  }, [mode, anchor]);

  useEffect(() => {
    if (!menuOpen) return;

    const onKey = (e) => {
      if (e.key === "Escape") setMenuOpen(false);
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const pageRecs = recs.slice((page - 1) * size, page * size);

  const next = rangeOf(mode, shift(mode, anchor, 1))[0] > todayISO();

  const present = recs.filter((a) => a.status === "PRESENT");

  const minutes = present.reduce(
    (s, a) => s + (a.effectiveMinutes ?? a.workingMinutes ?? 0),
    0,
  );

  const handleNavigate = (key) => {
    setMenuOpen(false);

    if (key === "home" && !onNavigate) {
      onBack?.();
      return;
    }

    onNavigate?.(key);
  };

  return (
    <main className="dash us-bg">
      <StatusBar />

      <div className="dash-inner us aa">
        {/* HEADER */}
        <header className="us-head aa-head">
          <div className="aa-heading">
            <span className="aa-eyebrow">WORK MANAGEMENT</span>
            <h1 className="us-title">Attendance History</h1>
            <p className="aa-header-sub">Your attendance overview</p>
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

        {/* SAMPLE DATA */}
        {mock && (
          <p className="ah-mock" role="note">
            Sample data. Live attendance history is not available from the
            server yet.
          </p>
        )}

        {/* PERIOD TABS */}
        <section className="ah-period">
          <div className="ah-section-heading">
            <div>
              <span className="ah-kicker">ATTENDANCE REPORT</span>
              <h2>Overview</h2>
            </div>
            <span className="ah-period-icon">◷</span>
          </div>

          <div className="aa-tabs" role="tablist" aria-label="Period">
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

          {/* DATE NAVIGATION */}
          <div className="aa-nav">
            <button
              type="button"
              aria-label="Previous period"
              onClick={() => setAnchor(shift(mode, anchor, -1))}
            >
              ‹
            </button>

            <span>{label(mode, range)}</span>

            <button
              type="button"
              aria-label="Next period"
              disabled={next}
              onClick={() => setAnchor(shift(mode, anchor, 1))}
            >
              ›
            </button>
          </div>
        </section>

        {/* SUMMARY */}
        {mode !== "daily" && !loading && !error && recs.length > 0 && (
          <section className="ah-summary">
            <div className="ah-summary-top">
              <span className="ah-kicker">PERIOD SUMMARY</span>
              <span className="ah-summary-mark">✦</span>
            </div>

            <div className="ah-summary-grid">
              <div className="ah-summary-item">
                <strong>{present.length}</strong>
                <span>Days Present</span>
              </div>

              <div className="ah-summary-divider" />

              <div className="ah-summary-item">
                <strong>{dur(minutes)}</strong>
                <span>Total Working Time</span>
              </div>
            </div>
          </section>
        )}

        {/* ERROR */}
        {error ? (
          <div className="us-banner" role="alert">
            <p>{error}</p>
            <button type="button" onClick={reload}>
              Retry
            </button>
          </div>
        ) : (
          <section className="ah-record-section">
            <div className="ah-record-heading">
              <div>
                <span className="ah-kicker">YOUR ACTIVITY</span>
                <h2>Attendance Records</h2>
              </div>

              <span className="ah-record-count">
                {loading ? "..." : `${recs.length} records`}
              </span>
            </div>

            <ul className="aa-list one" aria-busy={loading}>
              {loading && (
                <li className="us-empty">Loading attendance records…</li>
              )}

              {!loading && recs.length === 0 && (
                <li className="us-empty">
                  No attendance record for this period.
                </li>
              )}

              {!loading &&
                pageRecs.map((a) => {
                  const st = STATUS[a.status];
                  const p = perf[a.attendanceDate];
                  const r = p ? Math.round(p.rate) : null;

                  const pill = st
                    ? st[0]
                    : r != null
                      ? `${r}%`
                      : a.checkInAt
                        ? "…"
                        : "Present";

                  const t = st
                    ? st[1]
                    : r != null
                      ? tone(r)
                      : "info";

                  return (
                    <li key={a.id} className="aa-card ah-card">
                      <div className="ah-card-top">
                        <div className="ah-date-wrap">
                          <span className="ah-date-icon">▦</span>
                          <div className="aa-main">
                            <strong className="aa-name">
                              {dayText(a.attendanceDate)}
                            </strong>
                            <p className="aa-sub">
                              {secLabel(a.section)} · {lineText(a.lines)}
                            </p>
                          </div>
                        </div>

                        <span className={`aa-pill ${t}`}>{pill}</span>
                      </div>

                      {p && (
                        <div className="ah-productivity">
                          <span>Productivity</span>
                          <strong>
                            {p.actual}/{p.target}
                          </strong>
                        </div>
                      )}

                      <div className="ah-card-footer">
                        <div className="ah-time">
                          <span className="ah-time-label">CHECK IN</span>
                          <strong>{clock(a.checkInAt)}</strong>
                        </div>

                        <div className="ah-time-divider" />

                        <div className="ah-time">
                          <span className="ah-time-label">CHECK OUT</span>
                          <strong>{clock(a.checkOutAt)}</strong>
                        </div>

                        <div className="ah-duration">
                          <span className="ah-time-label">WORKED</span>
                          <strong>
                            {a.checkOutAt
                              ? dur(a.effectiveMinutes ?? a.workingMinutes)
                              : "–"}
                          </strong>
                        </div>
                      </div>
                    </li>
                  );
                })}
            </ul>
          </section>
        )}

        {!error && !loading && (
          <Pager
            total={recs.length}
            page={page}
            size={size}
            onPage={setPage}
          />
        )}
      </div>

      {/* DRAWER MENU */}
      <div
        className={`overlay ${menuOpen ? "show" : ""}`}
        onClick={() => setMenuOpen(false)}
      />

      <nav
        className={`drawer ${menuOpen ? "open" : ""}`}
        aria-hidden={!menuOpen}
        aria-label="Main menu"
      >
        <div className="drawer-head">
          <div className="avatar">
            <MenuIcon name="profile" size={32} />
          </div>

          <div className="drawer-who">
            <p className="drawer-name">{user.name ?? "User"}</p>
            <p className="drawer-area">
              {user.area ?? "Garment QC"}
            </p>
          </div>

          <button
            type="button"
            className="drawer-close"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
          >
            <MenuIcon name="close" size={20} />
          </button>
        </div>

        <ul className="drawer-list">
          {MENU.map((m) => (
            <li key={m.key}>
              <button
                type="button"
                className={`drawer-item ${m.key === "attendance" ? "active" : ""}`}
                aria-current={m.key === "attendance" ? "page" : undefined}
                onClick={() => handleNavigate(m.key)}
              >
                <MenuIcon name={m.icon} />
                <span>{m.label}</span>
              </button>
            </li>
          ))}
        </ul>

        <button type="button" className="logout" onClick={onLogout}>
          <MenuIcon name="logout" size={22} />
          <span>LOG OUT</span>
        </button>
      </nav>
    </main>
  );
}
