
import { useEffect, useMemo, useRef, useState } from "react";
import { MENU_SUPER, menuAdminFor } from "../config/menus.js";
import { adminDay } from "../mock/dashboardData.js";
import StatusBar from "./StatusBar.jsx";
import MenuDrawer from "./MenuDrawer.jsx";
import "./DashboardUser.css";
import "./AdminDashboard.css";
import BuyerPerformance from "./BuyerPerformance.jsx";
import {
  useCuttingDay,
  fetchCuttingPage,
  updateCuttingInspection,
  patchCuttingComment,
  deleteCuttingInspection,
} from "../api/cutting.js";
import "./StatsLineDefects.css";
import {
  useInspectionDay,
  useInspectionDayDetail,
} from "../api/inspectionReports.js";
import SewingDayDetail from "./SewingDayDetail.jsx";
import TopDefectSplit from "./TopDefectSplit.jsx";
import { useBuyerStyleReport } from "../api/buyerStyleReport.js";
import CuttingDetail from "./CuttingDetail.jsx";
import { EditSheet } from "./CuttingHistory.jsx";
import "./History.css";
import "./CuttingHistory.css";
import AdminCharts from "./AdminChart.jsx";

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

const level = (p) => (p >= 90 ? "good" : p >= 80 ? "warn" : "bad");

const INSPECTION_LIVE = ["sewing", "washing", "finishing", "packing"];

const EMPTY = {
  overview: { inspections: 0, defect: 0, passRate: 0, total: 0 },
  lines: [],
};

const BAR_COLORS = [
  "#4674b8", "#74c0d0", "#2d4d68", "#a8c5e2", "#66a7dc", "#80cbe0",
];

const colorAt = (i) => BAR_COLORS[i % BAR_COLORS.length];

const num = (v) => (Number(v) || 0).toLocaleString("en-US");

const niceStep = (raw) => {
  if (raw <= 1) return 1;
  const pow = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].find((m) => m * pow >= raw) * pow;
};

const CUTTING_LABEL = {
  MARKER: "Marker",
  FABRIC: "Fabric",
  SPREADING: "Spreading",
  CUTTING: "Cutting",
  FUSE: "Fuse",
  BUNDLE_AND_NUMBERING: "Bundle & Numbering",
};

const toCuttingRow = (x) => {
  const items = x.items ?? [];
  const t = new Date(x.createdAt);

  const qty = items.reduce(
    (s, i) => s + (i.quantityInspect || 0),
    0,
  );

  const defect = items.reduce(
    (s, i) => s + (i.quantityDefect || 0),
    0,
  );

  const first = items[0];

  return {
    key: x.id,
    raw: x,
    id: `CUT - ${String(x.id).slice(0, 4).toUpperCase()} `,
    ts: t.getTime(),
    label: `${t.getDate()} ${SHORT[t.getMonth()]} `,
    time: `${pad(t.getHours())}.${pad(t.getMinutes())} `,
    process: CUTTING_LABEL[x.processCheck] ?? x.processCheck,
    status: defect > 0 ? "Defect" : "Pass",
    edited:
      Boolean(x.updatedAt) &&
      new Date(x.updatedAt) - t > 1000,
    buyers: [...new Set(items.map((i) => i.buyerName))],
    buyer: first
      ? `${first.buyerName}${items.length > 1 ? ` +${items.length - 1}` : ""} `
      : "-",
    summary: first
      ? `${first.styleCode}${items.length > 1 ? ` +${items.length - 1}` : ""} `
      : "-",
    qty,
    search: [
      `CUT - ${String(x.id).slice(0, 4).toUpperCase()} `,
      CUTTING_LABEL[x.processCheck] ?? x.processCheck,
      ...items.flatMap((i) => [
        i.buyerName,
        i.styleCode,
        i.lot,
      ]),
    ]
      .join(" ")
      .toLowerCase(),
  };
};

const cuttingDayOf = (ts) =>
  new Date(ts).toLocaleDateString("sv-SE", {
    timeZone: "Asia/Jakarta",
  });

const fetchAllCuttingPages = async () => {
  const size = 100;
  let page = 0;
  let allRows = [];

  while (true) {
    const result = await fetchCuttingPage(page, size);
    const response = result?.data ?? result;

    const rows = Array.isArray(response)
      ? response
      : response?.content ??
      response?.items ??
      response?.results ??
      [];

    allRows = allRows.concat(rows);

    if (Array.isArray(response)) break;

    if (typeof response?.totalPages === "number") {
      if (page + 1 >= response.totalPages) break;
    } else if (response?.last === true) {
      break;
    } else if (rows.length < size) {
      break;
    }

    page++;
  }

  return allRows;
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
  const [openStyle, setOpenStyle] = useState(null);
  const dateRef = useRef(null);

  // Data inspeksi Cutting untuk daftar harian
  const [cuttingRows, setCuttingRows] = useState([]);
  const [cuttingLoading, setCuttingLoading] = useState(false);
  const [cuttingError, setCuttingError] = useState("");
  const [selectedCutting, setSelectedCutting] = useState(null);
  const [editingCutting, setEditingCutting] = useState(null);
  const [cuttingToast, setCuttingToast] = useState("");

  const sec = String(
    section ?? user.section ?? user.process ?? "sewing",
  ).toLowerCase();

  const isCutting = sec === "cutting";
  const isInsp = INSPECTION_LIVE.includes(sec);
  const isLive = isCutting || isInsp;
  const isSewing = sec === "sewing" || sec === "finishing";

  const liveCut = useCuttingDay(date, isCutting);
  const liveInsp = useInspectionDay(sec, date, isInsp);
  const buyerStyle = useBuyerStyleReport(date, isInsp);
  const sewDetail = useInspectionDayDetail(sec, date, isInsp);
  const live = isCutting ? liveCut : liveInsp;

  // Lengkapi laporan Buyer & Style dengan daftar defect
  const buyerLive = useMemo(() => {
    const extra = sewDetail.data?.buyers;

    if (!isInsp || !buyerStyle?.data || !extra) {
      return buyerStyle;
    }

    const k = (v) => String(v ?? "").trim().toUpperCase();
    const byBuyer = new Map(extra.map((b) => [k(b.name), b]));

    return {
      ...buyerStyle,
      data: buyerStyle.data.map((b) => {
        const eb = byBuyer.get(k(b.name));

        const byStyle = new Map(
          (eb?.styles ?? []).map((x) => [k(x.name), x]),
        );

        return {
          ...b,
          topDefects: eb?.topDefects ?? b.topDefects,
          styles: (b.styles ?? []).map((st) => ({
            ...st,
            topDefects:
              byStyle.get(k(st.name))?.topDefects ?? st.topDefects,
            allDefects:
              byStyle.get(k(st.name))?.allDefects ?? [],
          })),
        };
      }),
    };
  }, [isInsp, buyerStyle, sewDetail.data]);

  // 3 style dengan jumlah defect terbanyak
  const topStyles = useMemo(
    () =>
      (buyerLive?.data ?? [])
        .flatMap((b) =>
          (b.styles ?? []).map((st) => ({
            ...st,
            buyer: b.name,
          })),
        )
        .filter((st) => st.defects > 0)
        .sort(
          (a, b) =>
            b.defects - a.defects || b.rate - a.rate,
        )
        .slice(0, 3),
    [buyerLive],
  );

  const mock = useMemo(
    () => adminDay(sec, date),
    [sec, date],
  );

  const {
    overview,
    lines,
    processes = [],
    topDefects = [],
    washingTypes = [],
  } = isLive ? (live.data ?? EMPTY) : mock;

  const isToday = date === TODAY;

  // Load semua halaman data Cutting
  useEffect(() => {
    if (!isCutting) return;

    let active = true;

    const load = async () => {
      setCuttingLoading(true);
      setCuttingError("");

      try {
        const result = await fetchAllCuttingPages();

        if (active) {
          setCuttingRows(result.map(toCuttingRow));
        }
      } catch (e) {
        if (active) {
          setCuttingError(
            e?.message || "Failed to load cutting inspections.",
          );
        }
      } finally {
        if (active) {
          setCuttingLoading(false);
        }
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [isCutting]);

  // Filter inspeksi sesuai tanggal dashboard
  const selectedDayCutting = useMemo(
    () =>
      cuttingRows
        .filter((r) => cuttingDayOf(r.ts) === date)
        .sort((a, b) => b.ts - a.ts),
    [cuttingRows, date],
  );

  const cuttingDetail = selectedCutting
    ? cuttingRows.find((r) => r.key === selectedCutting)
    : null;

  // Toast
  useEffect(() => {
    if (!cuttingToast) return;

    const timer = setTimeout(() => {
      setCuttingToast("");
    }, 2200);

    return () => clearTimeout(timer);
  }, [cuttingToast]);

  const showCuttingToast = (message) => {
    setCuttingToast(message);
  };

  // Simpan edit inspeksi
  const saveCuttingEdit = async (body) => {
    await updateCuttingInspection(editingCutting.key, body);

    setEditingCutting(null);

    const result = await fetchAllCuttingPages();
    setCuttingRows(result.map(toCuttingRow));

    showCuttingToast("Changes saved.");
  };

  // Simpan catatan
  const saveCuttingNotes = async (row, note) => {
    const saved = await patchCuttingComment(
      row.key,
      note || null,
    );

    setCuttingRows((current) =>
      current.map((r) =>
        r.key === row.key ? toCuttingRow(saved) : r,
      ),
    );

    showCuttingToast("Notes saved.");
  };

  // Hapus inspeksi
  const deleteCutting = async (row) => {
    await deleteCuttingInspection(row.key);

    setCuttingRows((current) =>
      current.filter((r) => r.key !== row.key),
    );

    setSelectedCutting(null);
    showCuttingToast("Check deleted.");
  };

  const openCalendar = () => {
    const el = dateRef.current;

    if (el?.showPicker) el.showPicker();
    else el?.click();
  };

  return (
    <main
      className={`dash ${isCutting || isInsp ? "admin-cutting" : ""
        }`}
    >
      <StatusBar />

      <div className="dash-inner">
        {onBack && (
          <button
            type="button"
            className="sa-back"
            onClick={onBack}
          >
            ‹ All sections
          </button>
        )}

        {/* Header */}
        <header className="dash-head">
          <div>
            <h1 className="dash-greeting">
              {greeting()},{" "}
              <span className="code">
                {user?.name || "Admin"}
              </span>
            </h1>

            <p className="dash-area">
              {sec.toUpperCase()} QC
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
            onChange={(e) =>
              e.target.value && setDate(e.target.value)
            }
          />
        </div>

        {/* 1. Overview */}
        <section className="card summary">
          <h2 className="summary-title">
            {isCutting
              ? "Overview"
              : isToday
                ? "Today’s Overview"
                : "Overview"}
          </h2>

          <div className="stats filled">
            <Stat
              value={overview.total}
              label="total inspect"
            />

            <Stat
              value={overview.defect}
              label="defect"
              tone="red"
            />

            <Stat
              value={`${overview.passRate}% `}
              label="pass rate"
              tone="green"
            />

            <Stat
              value={Math.max(
                0,
                (overview.total ?? 0) -
                (overview.defect ?? 0),
              )}
              label="good QC"
              tone="green"
            />
          </div>
        </section>

        {/* 2. Admin Charts tepat setelah Overview */}
        {!isCutting &&
          !live.loading &&
          !live.error &&
          !(isInsp && (buyerLive?.loading || buyerLive?.error)) && (
            <AdminCharts
              sec={sec}
              date={date}
              lines={lines}
              buyers={
                isInsp
                  ? buyerLive?.data ?? []
                  : undefined
              }
            />
          )}

        {/* Loading & error */}
        {isLive && live.loading && (
          <p className="empty">Loading…</p>
        )}

        {isLive && live.error && (
          <p className="empty" role="alert">
            {live.error}
          </p>
        )}

        {/* 3. Top 3 area defect & jenis defect */}
        {isInsp && (
          <TopDefectSplit
            overall={
              live.data?.overall?.length
                ? live.data.overall
                : sewDetail.data?.overall
            }
            fallbackTypes={topDefects}
            color={colorAt}
            inspected={overview.total}
            hideAreas={sec === "packing"}
            scope={`All ${sec} ${sec === "sewing" || sec === "finishing"
              ? "lines"
              : "checks"
              }`}
          />
        )}

        {/* 4. Top 3 Styles by Defects */}
        {isInsp && topStyles.length > 0 && (
          <section className="cut-section">
            <h2 className="recent-title">
              Top 3 Styles by Defects
            </h2>

            <ul className="sld-list sd-single">
              <li
                className="sld-line"
                style={{ "--accent": colorAt(1) }}
              >
                <span
                  className="sld-meta"
                  style={{ marginTop: 0 }}
                >
                  Styles with the most defects today
                </span>

                <ol className="sld-top">
                  {topStyles.map((st, k) => {
                    const id = `${st.buyer}|${st.name}`;
                    const on = openStyle === id;

                    const defectList =
                      st.allDefects?.length
                        ? st.allDefects
                        : st.topDefects;

                    return (
                      <li key={id} className="sd-sli">
                        <button
                          type="button"
                          className={`sd-sty ${on ? "on" : ""
                            }`}
                          aria-expanded={on}
                          onClick={() =>
                            setOpenStyle(on ? null : id)
                          }
                        >
                          <span className="sld-rank">
                            {k + 1}
                          </span>

                          <div className="sld-grow">
                            <div className="row">
                              <span>
                                {st.name}
                                <small className="sd-area">
                                  {" "}· {st.buyer}
                                </small>
                              </span>

                              <b>{num(st.defects)}</b>
                            </div>

                            <div className="bar">
                              <i
                                style={{
                                  width: `${(st.defects /
                                    topStyles[0].defects) *
                                    100
                                    }%`,
                                }}
                              />
                            </div>

                            <span className="sd-sub">
                              {num(st.inspections)} inspections ·
                              defect rate{" "}
                              {Number(st.rate).toLocaleString(
                                "en-US",
                                { maximumFractionDigits: 1 },
                              )}
                              %
                            </span>
                          </div>

                          <span
                            className="sd-chev"
                            aria-hidden="true"
                          >
                            {on ? "⌃" : "⌄"}
                          </span>
                        </button>

                        {on && (
                          <div className="sd-open">
                            <dl>
                              <div>
                                <dt>Buyer</dt>
                                <dd>{st.buyer}</dd>
                              </div>

                              <div>
                                <dt>Inspections</dt>
                                <dd>{num(st.inspections)}</dd>
                              </div>

                              <div>
                                <dt>Inspected</dt>
                                <dd>{num(st.qty)} pcs</dd>
                              </div>

                              <div>
                                <dt>Defects</dt>
                                <dd>{num(st.defects)}</dd>
                              </div>

                              <div>
                                <dt>Defect rate</dt>
                                <dd>
                                  {Number(st.rate).toLocaleString(
                                    "en-US",
                                    { maximumFractionDigits: 1 },
                                  )}
                                  %
                                </dd>
                              </div>
                            </dl>

                            <p className="sd-open-title">
                              All defects (area · type)
                            </p>

                            {defectList?.length > 0 ? (
                              <ol className="sd-open-list">
                                {defectList.map((d, i) => (
                                  <li
                                    key={`${d.area ?? ""}|${d.name}`}
                                  >
                                    <span className="sld-rank">
                                      {i + 1}
                                    </span>

                                    <span>
                                      {d.area ? (
                                        <small>{d.area}</small>
                                      ) : null}
                                      {d.name}
                                    </span>

                                    <b>{num(d.count)}</b>
                                  </li>
                                ))}
                              </ol>
                            ) : (
                              <p className="sd-open-empty">
                                No defect detail for this style.
                              </p>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </li>
            </ul>
          </section>
        )}

        {/* Top 3 Defects per Process - Cutting */}
        {isCutting && processes.length > 0 && (
          <section className="cut-section">
            <h2 className="recent-title">
              Top 3 Defects per Process
            </h2>

            <ul className="sld-list">
              {processes.map((p, i) => {
                const top = p.top ?? [];
                const max = Math.max(
                  1,
                  ...top.map((d) => d.count),
                );

                return (
                  <li
                    key={p.name}
                    className="sld-line"
                    style={{ "--accent": colorAt(i) }}
                  >
                    <div className="sld-head">
                      <span className="sld-nm">
                        {p.name}
                      </span>

                      <span className="sld-rate">
                        {p.rate}%
                      </span>
                    </div>

                    <span className="sld-meta">
                      {num(p.inspected)} pcs inspected ·{" "}
                      {num(p.defects)} defects
                    </span>

                    {top.length === 0 ? (
                      <p className="sld-empty">
                        No defects found.
                      </p>
                    ) : (
                      <ol className="sld-top">
                        {top.map((d, k) => (
                          <li key={d.name}>
                            <span className="sld-rank">
                              {k + 1}
                            </span>

                            <div className="sld-grow">
                              <div className="row">
                                <span>{d.name}</span>
                                <b>{num(d.count)}</b>
                              </div>

                              <div className="bar">
                                <i
                                  style={{
                                    width: `${(d.count / max) * 100
                                      }%`,
                                  }}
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

        {/* Grafik Defects per Process - Cutting */}
        {isCutting && processes.length > 0 && (
          <section className="cut-section">
            <h2 className="recent-title">
              Defects per Process
            </h2>

            <DefectChart
              key={date}
              processes={processes}
            />
          </section>
        )}

        {/* Detail inspeksi per line */}
        {isSewing &&
          !live.loading &&
          !live.error && (
            <SewingDayDetail
              detail={sewDetail}
              lines={lines}
              isToday={isToday}
              dateLabel={shortDate(date)}
              showPerformance={sec === "sewing"}
            />
          )}

        {/* 5. Buyer & Style Performance */}
        {!isCutting && (
          <div className="buyer-performance-spacing">
            <BuyerPerformance
              sections={[sec]}
              date={date}
              live={isInsp ? buyerLive : undefined}
            />
          </div>
        )}


        {/* Process Performance - Cutting */}
        {isCutting && (
          <div className="cut-section">
            <h2 className="recent-title">
              Process Performance
            </h2>

            {lines.length === 0 ? (
              !(isLive &&
                (live.loading || live.error)) && (
                <p className="empty">
                  No data for this date.
                </p>
              )
            ) : (
              <>
                <ul className="card perf">
                  {lines.map((l) => {
                    const info = processes.find(
                      (p) => p.name === l.name,
                    );

                    return (
                      <li
                        key={l.name}
                        className={`perf-row ${level(l.pct)}`}
                      >
                        <details className="pp">
                          <summary>
                            <div className="top">
                              <span className="nm">
                                {l.name}
                              </span>

                              <strong>{l.pct}%</strong>
                            </div>

                            <div
                              className="bar"
                              aria-hidden="true"
                            >
                              <i
                                style={{
                                  width: `${l.pct}%`,
                                }}
                              />
                            </div>
                          </summary>

                          {info ? (
                            <dl>
                              <div>
                                <dt>Inspected</dt>
                                <dd>
                                  {num(info.inspected)} pcs
                                </dd>
                              </div>

                              <div>
                                <dt>Defects</dt>
                                <dd>
                                  {num(info.defects)}
                                </dd>
                              </div>

                              <div>
                                <dt>Defect rate</dt>
                                <dd>
                                  {(Number(info.rate) || 0).toFixed(2)}%
                                </dd>
                              </div>
                            </dl>
                          ) : (
                            <p>
                              No detail for this process.
                            </p>
                          )}
                        </details>
                      </li>
                    );
                  })}
                </ul>

                <p className="perf-legend">
                  Green 90% above · Orange 80–89% · Red below 80%
                </p>
              </>
            )}
          </div>
        )}

        {/* Daftar inspeksi harian Cutting */}
        {isCutting && (
          <section className="cut-section">
            <h2 className="recent-title">
              Inspections
            </h2>

            {cuttingLoading ? (
              <p className="hs-empty">
                Loading inspections…
              </p>
            ) : cuttingError ? (
              <p className="hs-empty" role="alert">
                {cuttingError}
              </p>
            ) : selectedDayCutting.length === 0 ? (
              <p className="hs-empty">
                No inspections for this date.
              </p>
            ) : (
              <ul className="hs-list">
                {selectedDayCutting.map((c) => (
                  <li
                    key={c.key}
                    className="hs-card click"
                    role="button"
                    tabIndex={0}
                    aria-label={`Open detail ${c.id}`}
                    onClick={() =>
                      setSelectedCutting(c.key)
                    }
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" ||
                        e.key === " "
                      ) {
                        e.preventDefault();
                        setSelectedCutting(c.key);
                      }
                    }}
                  >
                    <span className="hs-id">
                      {c.id}

                      {c.edited && (
                        <span className="ch-edited">
                          Edited
                        </span>
                      )}
                    </span>

                    <span className="hs-badges">
                      <span className="hs-badge buyer">
                        {c.buyer}
                      </span>
                    </span>

                    <span className="hs-meta">
                      {c.label} - {c.time} - {c.process}
                    </span>

                    <span className="hs-meta r">
                      {c.summary} - {c.qty} pcs
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Washing Types */}
        {sec === "washing" &&
          washingTypes.length > 0 && (
            <>
              <h2 className="recent-title">
                Bulk vs Repair
              </h2>

              <ul className="card perf">
                {washingTypes.map((w) => (
                  <li
                    key={w.name}
                    className={`perf-row ${level(w.pct)}`}
                  >
                    <div className="top">
                      <span className="nm">
                        {w.name}
                      </span>

                      <strong>{w.pct}%</strong>
                    </div>

                    <div
                      className="bar"
                      role="img"
                      aria-label={`${w.name} ${w.pct} percent`}
                    >
                      <i
                        style={{
                          width: `${w.pct}%`,
                        }}
                      />
                    </div>

                    <p
                      className="sld-meta"
                      style={{ margin: "6px 0 0" }}
                    >
                      {w.inspections} inspections · {w.qty} pcs ·{" "}
                      {w.defects} defects
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}
      </div>

      {/* Menu */}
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

      {/* Detail inspeksi Cutting */}
      {cuttingDetail && (
        <CuttingDetail
          item={cuttingDetail}
          canEdit
          canDelete
          onBack={() => setSelectedCutting(null)}
          onEdit={setEditingCutting}
          onDelete={deleteCutting}
          onSaveNotes={saveCuttingNotes}
        />
      )}

      {/* Form edit */}
      {editingCutting && (
        <EditSheet
          row={editingCutting}
          onClose={() => setEditingCutting(null)}
          onSave={saveCuttingEdit}
        />
      )}

      {cuttingToast && (
        <div className="hs-toast" role="status">
          {cuttingToast}
        </div>
      )}
    </main>
  );
}

/* ---------- Grafik batang: hover / klik untuk keterangan ---------- */

function DefectChart({ processes }) {
  const [hover, setHover] = useState(null);
  const [pinned, setPinned] = useState(null);

  const max = Math.max(
    1,
    ...processes.map((p) => Number(p.defects) || 0),
  );

  const step = niceStep(max / 8);
  const yMax = Math.ceil(max / step) * step;

  const ticks = Array.from(
    { length: yMax / step + 1 },
    (_, i) => i * step,
  );

  const activeName = hover ?? pinned;
  const index = processes.findIndex(
    (p) => p.name === activeName,
  );

  const active = processes[index];
  const position =
    ((index + 0.5) / processes.length) * 100;

  const close = () => {
    setHover(null);
    setPinned(null);
  };

  return (
    <div
      className="dc-card"
      onKeyDown={(e) =>
        e.key === "Escape" && close()
      }
    >
      <div className="dc-body">
        <div className="dc-axis" aria-hidden="true">
          {ticks.map((t, i) => (
            <span
              key={t}
              className={t > yMax * 0.35 ? "boxed" : ""}
              style={{
                bottom: `${(t / yMax) * 100}%`,
                "--box": colorAt(i),
              }}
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
              style={{
                bottom: `${(t / yMax) * 100}%`,
              }}
            />
          ))}

          <div className="dc-cols">
            {processes.map((p, i) => (
              <button
                type="button"
                key={p.name}
                className={`dc-col ${active && active.name !== p.name
                  ? "dim"
                  : ""
                  }`}
                aria-label={`${p.name}: ${num(p.defects)} defects`}
                aria-pressed={pinned === p.name}
                onPointerEnter={(e) =>
                  e.pointerType === "mouse" &&
                  setHover(p.name)
                }
                onPointerLeave={() => setHover(null)}
                onFocus={(e) =>
                  e.target.matches(":focus-visible") &&
                  setHover(p.name)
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
                    height: `${((Number(p.defects) || 0) / yMax) *
                      100
                      }%`,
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
                <dd>
                  {num(active.inspected)} pcs
                </dd>

                <dt>Defect rate</dt>
                <dd>
                  {(Number(active.rate) || 0).toFixed(2)}%
                </dd>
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

      <p className="dc-hint">
        Hover or tap a bar to see details.
      </p>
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
