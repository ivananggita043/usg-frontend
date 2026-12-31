import { useMemo, useRef, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import {
  SECTIONS,
  WORK_HOURS,
  hourLabel,
  hourSlots,
} from "../config/sections.js";
import { userDay, buyerOfStyle } from "../mock/dashboardData.js";
import "./DashboardUser.css";
import { useCuttingInspections, cuttingUserDay } from "../api/cutting.js";
import { useInspections, inspectionUserDay } from "../api/inspections.js";
import AttendanceCard from "./AttendanceCard.jsx";
import { useFinalDay, finalUserDay } from "../api/finalHistory.js";
import CuttingDetail from "./CuttingDetail.jsx";
import MenuDrawer from "./MenuDrawer.jsx";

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

const SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sept",
  "Oct",
  "Nov",
  "Dec",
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

const TODAY = toISO(new Date());

const MENU = [
  { key: "home", label: "HOME", icon: "home" },
  { key: "history", label: "HISTORY", icon: "history" },
  { key: "attendance", label: "ATTENDANCE", icon: "attendance" },
  { key: "profile", label: "PROFILE", icon: "profile" },
];

/* ---------- helper data Cutting Detail ---------- */
function toCuttingDetail(raw) {
  const t = new Date(raw.createdAt);

  const processLabels = {
    MARKER: "Marker",
    FABRIC: "Fabric",
    SPREADING: "Spreading",
    CUTTING: "Cutting",
    FUSE: "Fuse",
    BUNDLE_AND_NUMBERING: "Bundle & Numbering",
  };

  return {
    key: raw.id,
    raw,
    id: `CUT-${String(raw.id).slice(0, 4).toUpperCase()}`,
    ts: t.getTime(),
    label: `${t.getDate()} ${SHORT[t.getMonth()]}`,
    time: `${pad(t.getHours())}.${pad(t.getMinutes())}`,
    process: processLabels[raw.processCheck] ?? raw.processCheck,
    edited:
      Boolean(raw.updatedAt) &&
      new Date(raw.updatedAt).getTime() - t.getTime() > 1000,
  };
}

export default function DashboardUser({
  user = {
    code: "QCSWGLN03",
    area: "SEWING . LINE 3",
    section: "sewing",
  },
  onLogout,
  onNavigate,
  onNewCheck,
  onHistory,
}) {
  const [date, setDate] = useState(TODAY);
  const [menuOpen, setMenuOpen] = useState(false);
  const [page, setPage] = useState("home");
  const [selectedCutting, setSelectedCutting] = useState(null);

  const dateRef = useRef(null);

  const isCutting = user.section === "cutting";

  const isLive = ["sewing", "washing", "finishing", "packing"].includes(
    user.section,
  );

  const live = useCuttingInspections(isCutting);
  const liveInsp = useInspections(user.section, isLive);

  const isFinal = user.section === "final";
  const liveFinal = useFinalDay(isFinal, date);

  const { summary, checks } = useMemo(
    () =>
      isFinal
        ? finalUserDay(liveFinal.rows)
        : isCutting
          ? cuttingUserDay(live.list, date)
          : isLive
            ? inspectionUserDay(liveInsp.list, user.section, date)
            : userDay(user.section ?? "sewing", date),
    [
      isFinal,
      liveFinal.rows,
      isCutting,
      isLive,
      live.list,
      liveInsp.list,
      user.section,
      date,
    ],
  );

  const hourly = SECTIONS[user.section]?.frequency === "hourly";

  // Slot jam yang ditampilkan: semua jam yang sudah tiba (hari ini)
  // atau seluruh jam kerja (tanggal lampau), terbaru di atas.
  const nowHour = new Date().getHours();

  const lastDue =
    date === TODAY
      ? Math.min(nowHour, WORK_HOURS.end - 1)
      : WORK_HOURS.end - 1;

  const slots = hourSlots()
    .filter((h) => h <= lastDue || checks.some((c) => c.hour === h))
    .reverse();

  const openCalendar = () => {
    const el = dateRef.current;

    if (el?.showPicker) el.showPicker();
    else el?.click();
  };

  // Membuka detail Cutting dari Recent Check
  const openCuttingDetail = (c) => {
    if (!isCutting || !c.raw) return;

    setSelectedCutting(toCuttingDetail(c.raw));
  };

  return (
    <main className="dash">
      <StatusBar />

      <div className="dash-inner">
        {/* Header */}
        <header className="dash-head">
          <div>
            <h1 className="dash-greeting">
              Good day, <span className="code">{user.name}</span>
            </h1>

            <p className="dash-area">{user.area}</p>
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
          <button
            type="button"
            className="date-chip"
            onClick={openCalendar}
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 12 12"
              aria-hidden="true"
            >
              <rect
                x="0.5"
                y="1.5"
                width="11"
                height="10"
                rx="1.5"
                fill="none"
                stroke="currentColor"
              />
              <rect
                x="0"
                y="3"
                width="12"
                height="2"
                fill="currentColor"
              />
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
            onChange={(e) => {
              if (e.target.value) setDate(e.target.value);
            }}
          />
        </div>

        {/* Absensi (hanya untuk hari ini) */}
        {date === TODAY && <AttendanceCard />}

        {/* Ringkasan */}
        <section className="card summary">
          <h2 className="summary-title">
            {date === TODAY ? "Today’s QC" : `QC – ${shortDate(date)}`}
          </h2>

          <div className="stats">
            <Stat value={summary.pieces ?? summary.qty} label="total inspect" />

            <Stat value={summary.defect} label="defect" red />

            <Stat value={`${summary.defectPct}%`} label="% defect" red />

            <Stat
              value={Math.max(0, (summary.pieces ?? summary.qty ?? 0) - (summary.defect ?? 0))}
              label="good QC"
              green
            />

            {["sewing", "finishing"].includes(user.section) && (
              <Stat value={summary.qty} label="QTY Transfer" />
            )}
          </div>
        </section>

        <button
          type="button"
          className="btn-primary"
          onClick={onNewCheck}
        >
          {user.section === "final"
            ? "+ New Inspect"
            : "+ New QC Check"}
        </button>

        <button
          type="button"
          className="btn-outline"
          onClick={onHistory}
        >
          History
        </button>

        {/* Daftar check */}
        <h2 className="recent-title">
          {hourly ? "Checks per Hour" : "Recent Check"}
        </h2>

        {(() => {
          const s = isFinal
            ? liveFinal
            : isCutting
              ? live
              : isLive
                ? liveInsp
                : null;

          return (
            <>
              {s?.loading && <p className="empty">Loading…</p>}

              {s?.error && (
                <p className="empty" role="alert">
                  {s.error}
                </p>
              )}
            </>
          );
        })()}

        {hourly ? (
          slots.length === 0 ? (
            <p className="empty">No data for this date.</p>
          ) : (
            <div className="hours">
              {slots.map((h) => {
                const list = checks.filter((c) => c.hour === h);

                if (list.length === 0) {
                  return (
                    <section key={h} className="hour-group empty">
                      <h3 className="hour-head">
                        <span>{hourLabel(h)}</span>
                        <small>Not filled yet</small>
                      </h3>
                    </section>
                  );
                }

                return (
                  <section key={h} className="hour-group">
                    <h3 className="hour-head">
                      <span>{hourLabel(h)}</span>

                      <small>
                        {list.length}{" "}
                        {list.length === 1 ? "check" : "checks"}
                      </small>
                    </h3>

                    <ul className="checks">
                      {list.map((c, i) => (
                        <CheckCard
                          key={i}
                          c={c}
                          date={date}
                          onClick={
                            isCutting
                              ? () => openCuttingDetail(c)
                              : undefined
                          }
                        />
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          )
        ) : checks.length === 0 ? (
          <p className="empty">No QC checks on this date.</p>
        ) : (
          <ul className="checks">
            {checks.map((c, i) => (
              <CheckCard
                key={i}
                c={c}
                date={date}
                onClick={
                  isCutting
                    ? () => openCuttingDetail(c)
                    : undefined
                }
              />
            ))}
          </ul>
        )}
      </div>

      {/* Menu Drawer */}
      <MenuDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        user={user}
        items={MENU}
        active={page}
        onSelect={(key) => {
          setPage(key);
          onNavigate?.(key);
        }}
        onLogout={onLogout}
      />

      {/* Cutting Detail Popup */}
      {selectedCutting && (
        <CuttingDetail
          item={selectedCutting}
          canEdit={false}
          canDelete={true}
          onBack={() => setSelectedCutting(null)}
        />
      )}
    </main>
  );
}

function CheckCard({ c, date, onClick }) {
  return (
    <li
      className={`card check${onClick && c.raw ? " click" : ""}`}
      role={onClick && c.raw ? "button" : undefined}
      tabIndex={onClick && c.raw ? 0 : undefined}
      onClick={onClick && c.raw ? onClick : undefined}
      onKeyDown={(e) => {
        if (
          onClick &&
          c.raw &&
          (e.key === "Enter" || e.key === " ")
        ) {
          e.preventDefault();
          onClick();
        }
      }}
    >
      <span className="check-id">{c.id}</span>

      <span className="check-buyer">
        {c.buyer ?? buyerOfStyle(c.style)}
      </span>

      <span className="check-meta">
        {shortDate(date)}
        {c.time ? ` - ${c.time}` : ""}
        {c.process ? ` - ${c.process}` : ""}
      </span>

      <span className="check-meta r">
        {c.style} - {c.qty} pcs
      </span>

      {c.defect != null && (
        <span className="check-meta check-good">
          {c.defect} defects {" | "}
          <b>{Math.max(0, (c.qty || 0) - c.defect)} good QC</b>
        </span>
      )}
    </li>
  );
}

function Stat({ value, label, red, green }) {
  return (
    <div className={`stat ${red ? "red" : ""}${green ? "green" : ""}`}>
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}