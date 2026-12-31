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

  const slots = [...new Set(checks.map((c) => c.hour))]
    .filter((h) => h != null)
    .sort((a, b) => b - a);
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

  const source = isFinal
    ? liveFinal
    : isCutting
      ? live
      : isLive
        ? liveInsp
        : null;

  const renderCard = (c, i) => (
    <CheckCard
      key={i}
      c={c}
      date={date}
      onClick={isCutting ? () => openCuttingDetail(c) : undefined}
    />
  );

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

        {/* FRAME 1: tanggal dan check in */}
        <section className="top-box">
          {/* Pilih tanggal */}
          <div className="datepick">
            <button type="button" className="date-chip" onClick={openCalendar}>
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

        </section>

        {/* FRAME 2: ringkasan dan tombol */}
        <section className="action-box">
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

          <button type="button" className="btn-primary" onClick={onNewCheck}>
            {isFinal ? "+ New Inspect" : "+ New QC Check"}
          </button>

          <button type="button" className="btn-outline" onClick={onHistory}>
            History
          </button>
        </section>

        {/* FRAME 3: daftar check */}
        <section className="recent-box">
          <h2 className="recent-title">
            {hourly ? "Checks per Hour" : "Recent Check"}
          </h2>

          {source?.loading && <p className="empty">Loading…</p>}

          {source?.error && (
            <p className="empty" role="alert">
              {source.error}
            </p>
          )}

          {hourly ? (
            slots.length === 0 ? (
              <p className="empty">No data for this date.</p>
            ) : (
              <div className="hours">
                {slots.map((h) => {
                  const list = checks.filter((c) => c.hour === h);
                  const none = list.length === 0;

                  return (
                    <section
                      key={h}
                      className={`hour-group${none ? " empty" : ""}`}
                    >
                      <h3 className="hour-head">
                        <span>{hourLabel(h)}</span>

                        <small>
                          {none
                            ? "Not filled yet"
                            : `${list.length} ${list.length === 1 ? "check" : "checks"}`}
                        </small>
                      </h3>

                      {!none && (
                        <ul className="checks">{list.map(renderCard)}</ul>
                      )}
                    </section>
                  );
                })}
              </div>
            )
          ) : checks.length === 0 ? (
            <p className="empty">No QC checks on this date.</p>
          ) : (
            <ul className="checks">{checks.map(renderCard)}</ul>
          )}
        </section>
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
  const clickable = Boolean(onClick && c.raw);

  return (
    <li
      className={`card check${clickable ? " click" : ""}`}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={clickable ? onClick : undefined}
      onKeyDown={(e) => {
        if (clickable && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onClick();
        }
      }}
    >
      <span className="check-id">{c.id}</span>

      <span className="check-buyer">{c.buyer ?? buyerOfStyle(c.style)}</span>

      <span className="check-meta">
        {shortDate(date)}
        {c.time ? ` - ${c.time}` : ""}
        {c.process ? ` - ${c.process}` : ""}
      </span>

      <span className="check-meta r">
        {c.style} - {c.qty} pcs
      </span>

      {c.defect != null && (
        <span className="check-stats">
          <span className={`chip-stat ${c.defect > 0 ? "bad" : "zero"}`}>
            <b>{c.defect}</b> defects
          </span>
          <span className="chip-stat good">
            <b>{Math.max(0, (c.qty || 0) - c.defect)}</b> good QC
          </span>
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