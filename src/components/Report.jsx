import { useState } from "react";
import { SECTIONS } from "../config/sections.js";
import StatusBar from "./StatusBar.jsx";
import PageMenu from "./PageMenu.jsx";
import "./DashboardUser.css";
import "./Report.css";
import { canDownload, downloadReport, groupingsFor } from "../api/reports.js";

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
  "Sep",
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
const fmt = (d) => `${d.getDate()} ${SHORT[d.getMonth()]} ${d.getFullYear()}`;

// minggu kerja: Jumat sampai Kamis, hari Minggu libur (6 hari kerja)
const WEEK_START = 5; // 0=Minggu, 1=Senin, ... 5=Jumat
const OFF_DAYS = [0]; // 0 = Minggu libur

function weekRange(iso) {
  const d = fromISO(iso);
  const start = new Date(d);
  start.setDate(d.getDate() - ((d.getDay() - WEEK_START + 7) % 7));
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return [start, end];
}

function workingDays(start, end) {
  let n = 0;
  for (let t = new Date(start); t <= end; t.setDate(t.getDate() + 1)) {
    if (!OFF_DAYS.includes(t.getDay())) n++;
  }
  return n;
}

const TODAY = toISO(new Date());
const THIS_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 5 }, (_, i) => String(THIS_YEAR - i));

const PERIODS = [
  { key: "daily", label: "Daily" },
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
  { key: "yearly", label: "Yearly" },
];

const SECTION_OPTIONS = [
  { key: "all", label: "All" },
  ...Object.entries(SECTIONS).map(([key, s]) => ({
    key: key.toLowerCase(),
    label: s.label,
  })),
  ...(
    Object.keys(SECTIONS).some((key) => key.toLowerCase() === "final")
      ? []
      : [{ key: "final", label: "Final" }]
  ),
];

// export Final dari backend = satu sheet daftar inspeksi PRE & FINAL pada rentang tanggal
const FINAL_SHEETS = [
  { name: "Final Inspection", desc: "PRE & FINAL inspections in the period: buyer, style, PO, color, quantities and result. IN LINE is not included" },
];

const SHEETS = [
  { name: "Summary", desc: "Total inspections, defects, pass rate" },
  { name: "Per Line", desc: "Performance per line" },
  { name: "Inspection List", desc: "All inspection data" },
  { name: "Defect Details", desc: "Defect per area and type" },
  {
    name: "Per Hour",
    desc: "Sewing, Washing and Finishing only",
    only: ["sewing", "washing", "finishing"],
  },
  {
    name: "AQL Result",
    desc: "Final only: sample size, limits and Pass/Fail per lot",
    only: ["final"],
  },
];

export default function Report({ user, isSuper, onBack }) {
  const [period, setPeriod] = useState("daily");
  const [date, setDate] = useState(TODAY);
  const [week, setWeek] = useState(TODAY);
  const [month, setMonth] = useState(TODAY.slice(0, 7));
  const [year, setYear] = useState(YEARS[0]);
  const [sectionKey, setSectionKey] = useState("all");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [grouping, setGrouping] = useState("DATEWISE");
  const [buyer, setBuyer] = useState("");
  const [style, setStyle] = useState("");

  // admin biasa hanya boleh section-nya sendiri
  const fixedSection = !isSuper;
  const activeSection = fixedSection ? user.section : sectionKey;
  const sectionLabel = fixedSection
    ? user.process
    : SECTION_OPTIONS.find((s) => s.key === sectionKey)?.label;

  const sheets =
    activeSection === "final"
      ? FINAL_SHEETS
      : SHEETS.filter(
        (s) => !s.only || activeSection === "all" || s.only.includes(activeSection),
      );
  const groupings = groupingsFor(activeSection, period);
  // kalau pilihan yang aktif tidak ada untuk section/periode ini, pakai DATEWISE
  const activeGrouping = groupings.some((g) => g.key === grouping)
    ? grouping
    : "DATEWISE";
  const needBuyer =
    activeGrouping === "BUYERWISE" || activeGrouping === "STYLEWISE";
  const needStyle = activeGrouping === "STYLEWISE";

  // label periode dan bagian nama file
  let periodLabel = "";
  let filePart = "";
  let range = [date, date]; // rentang tanggal (dipakai Final)
  if (period === "daily") {
    const d = fromISO(date);
    periodLabel = `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    filePart = date;
    range = [date, date];
  } else if (period === "weekly") {
    const [s, e] = weekRange(week);
    periodLabel = `${fmt(s)}  ${fmt(e)}`;
    filePart = `${toISO(s)}_${toISO(e)}`;
    range = [toISO(s), toISO(e)];
  } else if (period === "monthly") {
    const [y, m] = month.split("-").map(Number);
    periodLabel = `${MONTHS[m - 1]} ${y}`;
    filePart = month;
    range = [`${month}-01`, toISO(new Date(y, m, 0))];
  } else {
    periodLabel = `Year ${year}`;
    filePart = year;
  }

  const groupPart =
    groupings.length && activeGrouping !== "DATEWISE"
      ? `_${activeGrouping}`
      : "";
  const fileName = `QC-Report_${activeSection === "all" ? "All" : sectionLabel}_${filePart}${groupPart}.xlsx`;

  const download = async () => {
    setNotice("");
    if (!canDownload(activeSection, period)) {
      setNotice(
        period === "yearly"
          ? "Yearly report is not available in the backend yet."
          : activeSection === "all"
            ? "Please select a single section. Report for this one is not available yet."
            : "This report is not available yet.",
      );
      return;
    }
    if (needBuyer && !buyer.trim())
      return setNotice("Please enter the buyer name.");
    if (needStyle && !style.trim())
      return setNotice("Please enter the style code.");
    setBusy(true);
    try {
      const blob = await downloadReport(activeSection, period, {
        date,
        week,
        month,
        start: range[0],
        end: range[1],
        grouping: activeGrouping,
        buyer,
        style,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setNotice(e.message || "Download failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="dash">
      <StatusBar />

      <div className="dash-inner rp">
        <header className="dash-head us-header rp-header">
          <div className="us-heading">
            <div>
              <h1 className="dash-greeting">
                <span className="code">Report</span>
              </h1>
              <p className="dash-area">
                Download and manage QC inspection reports
              </p>
            </div>
          </div>

          <PageMenu active="reports" />
        </header>

        {/* 1. Periode */}
        <h2 className="rp-step">
          <span>1</span> Select period
        </h2>
        <div className="rp-seg" role="tablist" aria-label="Period type">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              role="tab"
              aria-selected={period === p.key}
              className={period === p.key ? "on" : ""}
              onClick={() => setPeriod(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="rp-card">
          {period === "daily" && (
            <label className="rp-field">
              <span>Date</span>
              <input
                type="date"
                value={date}
                max={TODAY}
                onChange={(e) => e.target.value && setDate(e.target.value)}
              />
            </label>
          )}
          {period === "weekly" && (
            <>
              <label className="rp-field">
                <span>Pick any date in the week you want</span>
                <input
                  type="date"
                  value={week}
                  max={TODAY}
                  onChange={(e) => e.target.value && setWeek(e.target.value)}
                />
              </label>
              <p className="rp-hint">
                Weeks run from Friday to Thursday: {periodLabel}
              </p>
            </>
          )}
          {period === "monthly" && (
            <label className="rp-field">
              <span>Month</span>
              <input
                type="month"
                value={month}
                max={TODAY.slice(0, 7)}
                onChange={(e) => e.target.value && setMonth(e.target.value)}
              />
            </label>
          )}
          {period === "yearly" && (
            <label className="rp-field">
              <span>Year</span>
              <select value={year} onChange={(e) => setYear(e.target.value)}>
                {YEARS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {/* 2. Section */}
        <h2 className="rp-step">
          <span>2</span> Select section
        </h2>
        {fixedSection ? (
          <div className="rp-card rp-fixed">
            <strong>{sectionLabel}</strong>
            <span>Admin only can download their own section's report.</span>
          </div>
        ) : (
          <div className="rp-chips rp-section-chips" role="radiogroup" aria-label="Section">
            {SECTION_OPTIONS.map((s) => (
              <button
                key={s.key}
                type="button"
                role="radio"
                aria-checked={sectionKey === s.key}
                className={sectionKey === s.key ? "on" : ""}
                onClick={() => setSectionKey(s.key)}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}

        {groupings.length > 0 && (
          <>
            <h2 className="rp-step">
              <span>3</span> Group by
            </h2>
            <div className="rp-chips rp-group-chips" role="radiogroup" aria-label="Group by">
              {groupings.map((g) => (
                <button
                  key={g.key}
                  type="button"
                  role="radio"
                  aria-checked={activeGrouping === g.key}
                  className={activeGrouping === g.key ? "on" : ""}
                  onClick={() => setGrouping(g.key)}
                >
                  {g.label}
                </button>
              ))}
            </div>

            {needBuyer && (
              <div className="rp-card">
                <label className="rp-field">
                  <span>Buyer</span>
                  <input
                    type="text"
                    placeholder="Exact buyer name"
                    value={buyer}
                    onChange={(e) => setBuyer(e.target.value)}
                    autoComplete="off"
                  />
                </label>
                {needStyle && (
                  <label className="rp-field">
                    <span>Style</span>
                    <input
                      type="text"
                      placeholder="Exact style code"
                      value={style}
                      onChange={(e) => setStyle(e.target.value)}
                      autoComplete="off"
                    />
                  </label>
                )}
              </div>
            )}
          </>
        )}

        {/* 3. Isi file */}
        <h2 className="rp-step">
          <span>{groupings.length > 0 ? 4 : 3}</span> Excel file contents
        </h2>
        <div className="rp-card rp-file">
          <div className="rp-file-head">
            <div className="rp-xls" aria-hidden="true">
              XLSX
            </div>
            <div>
              <p className="rp-file-name">{fileName}</p>
              <p className="rp-file-meta">
                {sectionLabel} Section {periodLabel}
              </p>
            </div>
          </div>
          <ul className="rp-sheets">
            {sheets.map((s) => (
              <li key={s.name}>
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 18 18"
                  aria-hidden="true"
                >
                  <path
                    d="M3.5 9.5l3.5 3.5 7.5-8"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <div>
                  <strong>{s.name}</strong>
                  <span>{s.desc}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {notice && (
          <p className="rp-notice" role="status">
            {notice}
          </p>
        )}

        <button
          type="button"
          className="rp-download"
          onClick={download}
          disabled={busy}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 4v11" />
            <path d="M7 11l5 5 5-5" />
            <path d="M5 20h14" />
          </svg>
          {busy ? "Preparing file..." : "Download Excel"}
        </button>
      </div>
    </main>
  );
}