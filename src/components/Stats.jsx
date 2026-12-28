import { useEffect, useMemo, useRef, useState } from "react";
import {
  statsTrend,
  statsHourly,
  statsDefects,
  statsLines,
  statsVolume,
} from "../mock/dashboardData.js";
import "./Stats.css";
import { SECTIONS } from "../config/sections.js";
import StatsBuyerStyle from "./StatsBuyerStyle.jsx";
import StatsLineDefects from "./StatsLineDefects.jsx";
import StatsLineHourly from "./StatsLineHourly.jsx";
import { buildCuttingStats, useCuttingStatsData } from "../api/cutting.js";
import { useQcCounts } from "../api/users.js";
import {
  buildInspectionStats,
  buildLineDefects,
  buildLineHourly,
  buildBuyerStyleStats,
  useInspectionStatsData,
} from "../api/inspectionStats.js";
import { buildCuttingProcessDefects } from "../api/cutting.js";
import FinalStatistics from "./FinalStatistics.jsx";
import { MENU_SUPER } from "../config/menus.js";
import MenuDrawer from "./MenuDrawer";
import PageMenu from "./PageMenu.jsx";

const ALL = Object.keys(SECTIONS);
const NAMES = Object.fromEntries(
  Object.entries(SECTIONS).map(([k, v]) => [k, v.label]),
);
// fixed color per section (green & amber have low contrast, so the chart always has
// end labels + a legend + a table view)
const COLORS = {
  cutting: "#2a78d6",
  sewing: "#eb6834",
  washing: "#1baf7a",
  finishing: "#eda100",
  packing: "#7a56c9",
  final: "#d63f8e",
};
const BAR = "#2a78d6";
const BAR_SEL = "#184f95";
const TONE = { good: "#1a8f4a", warn: "#e69500", bad: "#c62828" };
const TONE_DARK = { good: "#0f6a34", warn: "#a86c00", bad: "#8e1b1b" };
const TONE_TEXT = { good: "Good", warn: "Watch", bad: "High" };
const toneOf = (r) => (r <= 5 ? "good" : r <= 10 ? "warn" : "bad");

function ToneLegend() {
  return (
    <p className="st-legend-tone">
      <span>
        <i style={{ background: TONE.good }} />
        Good: up to 5%
      </span>
      <span>
        <i style={{ background: TONE.warn }} />
        Watch: 5-10%
      </span>
      <span>
        <i style={{ background: TONE.bad }} />
        High: above 10%
      </span>
    </p>
  );
}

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
const PERIODS = [1, 7, 30];
const MAX_RANGE = 90; // rentang tanggal maksimum

const pad = (n) => String(n).padStart(2, "0");
const toISO = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const parse = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const dlabel = (iso) => {
  const d = parse(iso);
  return `${d.getDate()} ${SHORT[d.getMonth()]}`;
};
const num = (n) => Number(n).toLocaleString("en-US");
const pct = (n) =>
  `${Number(n).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;

const TODAY_D = new Date();
const TODAY = toISO(TODAY_D);

/* ---------- lebar kontainer (grafik digambar sesuai lebar sebenarnya) ---------- */
function useWidth(initial = 320) {
  const ref = useRef(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = () =>
      setW(Math.max(240, Math.floor(el.getBoundingClientRect().width)));
    set();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/* ---------- skala sumbu ---------- */
function scale(v) {
  const steps = [
    0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500,
    5000,
  ];
  const step = steps.find((s) => s * 4 >= v) ?? steps[steps.length - 1];
  return { max: step * 4, ticks: [0, 1, 2, 3, 4].map((i) => step * i) };
}

/* ---------- grafik garis ---------- */
// hari Minggu tidak ada produksi, jadi tidak ditampilkan
const isSunday = (iso) => new Date(`${iso}T00:00:00`).getDay() === 0;

function LineChart({ dates: allDates, series: allSeries }) {
  const keep = allDates.map((d, i) => (isSunday(d) ? -1 : i)).filter((i) => i >= 0);
  const dates = keep.map((i) => allDates[i]);
  const series = allSeries.map((s) => ({ ...s, values: keep.map((i) => s.values[i]) }));
  const [wrap, W] = useWidth();
  const H = W < 520 ? 240 : W < 800 ? 280 : 320;
  const multi = series.length > 1;
  const l = 48,
    t = 16,
    b = 34;
  const r = multi ? (W < 520 ? 100 : 116) : 16;
  const n = dates.length;
  const { max, ticks } = scale(
    Math.max(0.5, ...series.flatMap((s) => s.values)),
  );
  const x = (i) => l + (W - l - r) * (n <= 1 ? 0 : i / (n - 1));
  const y = (v) => t + (H - t - b) * (1 - v / max);

  const [idx, setIdx] = useState(null);
  const [hi, setHi] = useState(null); // series isolated by tapping the legend
  const svg = useRef(null);
  const sel = idx == null ? n - 1 : Math.min(idx, n - 1);

  const pick = (e) => {
    const box = svg.current.getBoundingClientRect();
    const px = e.clientX - box.left;
    const i = Math.round(((px - l) / (W - l - r)) * (n - 1));
    setIdx(Math.max(0, Math.min(n - 1, i)));
  };

  // label di ujung garis, dijaga agar tidak bertumpuk
  const ends = series
    .map((s) => ({ s, y: y(s.values[n - 1]) }))
    .sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) {
    if (ends[k].y - ends[k - 1].y < 16) ends[k].y = ends[k - 1].y + 16;
  }

  const nTicks = W < 520 ? 3 : W < 800 ? 5 : 7;
  const ticksX = [
    ...new Set(
      Array.from({ length: nTicks }, (_, k) =>
        Math.round(((n - 1) * k) / (nTicks - 1)),
      ),
    ),
  ];

  return (
    <div ref={wrap}>
      {multi && (
        <ul className="st-legend">
          {series.map((s) => (
            <li key={s.section}>
              <button
                type="button"
                className={`st-lg ${hi === s.section ? "on" : ""}`}
                aria-pressed={hi === s.section}
                onClick={() => setHi(hi === s.section ? null : s.section)}
              >
                <i style={{ background: s.color }} />
                {s.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <svg
        ref={svg}
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        className="st-svg"
        role="img"
        aria-label="Defect rate trend chart"
        style={{ touchAction: "pan-y" }}
        onPointerDown={pick}
        onPointerMove={(e) =>
          (e.pointerType === "mouse" || e.buttons) && pick(e)
        }
      >
        {ticks.map((tv) => (
          <g key={tv}>
            <line x1={l} x2={W - r} y1={y(tv)} y2={y(tv)} className="grid" />
            <text x={l - 8} y={y(tv) + 5} textAnchor="end" className="tick">
              {tv}%
            </text>
          </g>
        ))}
        {ticksX.map((i, k) => (
          <text
            key={i}
            x={x(i)}
            y={H - 10}
            className="tick"
            textAnchor={
              k === 0 ? "start" : k === ticksX.length - 1 ? "end" : "middle"
            }
          >
            {dlabel(dates[i])}
          </text>
        ))}
        {series.map((s) => (
          <path
            key={s.section}
            d={s.values
              .map(
                (v, i) =>
                  `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`,
              )
              .join("")}
            fill="none"
            stroke={s.color}
            strokeWidth={series.length > 4 ? 2 : 2.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            opacity={hi && hi !== s.section ? 0.12 : 1}
          />
        ))}
        {multi &&
          ends.map(({ s, y: ly }) => (
            <g key={s.section} opacity={hi && hi !== s.section ? 0.25 : 1}>
              <path
                d={`M${x(n - 1)},${y(s.values[n - 1])}L${W - r + 10},${ly}`}
                stroke={s.color}
                strokeWidth="1.5"
                fill="none"
              />
              <circle cx={W - r + 16} cy={ly} r="5" fill={s.color} />
              <text x={W - r + 26} y={ly + 5} className="endlabel">
                {s.name}
              </text>
            </g>
          ))}
        <line x1={x(sel)} x2={x(sel)} y1={t} y2={H - b} className="cross" />
        {series.map((s) => (
          <circle
            key={s.section}
            cx={x(sel)}
            cy={y(s.values[sel])}
            r="5"
            fill={s.color}
            stroke="#fff"
            strokeWidth="2"
            opacity={hi && hi !== s.section ? 0.2 : 1}
          />
        ))}
      </svg>
      <div className="st-readout" aria-live="polite">
        <strong>{dlabel(dates[sel])}</strong>
        <ul>
          {series.map((s) => (
            <li key={s.section}>
              <i style={{ background: s.color }} />
              {multi ? `${s.name}: ` : "Defect rate: "}
              <b>{pct(s.values[sel])}</b>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ---------- grafik batang vertikal ---------- */
function BarChart({ items, fmt, noun, defaultIndex, ariaLabel, tone }) {
  const [wrap, W] = useWidth();
  const H = W < 520 ? 220 : W < 800 ? 250 : 280;
  const l = 48,
    r = 8,
    t = 22,
    b = 34;
  const n = items.length;
  const { max, ticks } = scale(Math.max(0.5, ...items.map((i) => i.value)));
  const slot = (W - l - r) / n;
  const bw = Math.max(3, Math.min(48, slot * 0.64));
  const y = (v) => t + (H - t - b) * (1 - v / max);

  // jumlah label sumbu-x disesuaikan lebar agar tidak saling menimpa
  const lw = Math.max(...items.map((i) => String(i.label).length)) * 7.5 + 14;
  const every = Math.max(1, Math.ceil(lw / slot));

  const top = items.reduce(
    (m, it, i) => (it.value > items[m].value ? i : m),
    0,
  );
  const [idx, setIdx] = useState(null);
  const sel =
    idx == null ? Math.min(defaultIndex ?? top, n - 1) : Math.min(idx, n - 1);
  const cur = items[sel];

  return (
    <div ref={wrap}>
      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        className="st-svg"
        role="img"
        aria-label={ariaLabel}
      >
        {ticks.map((tv) => (
          <g key={tv}>
            <line x1={l} x2={W - r} y1={y(tv)} y2={y(tv)} className="grid" />
            <text x={l - 8} y={y(tv) + 5} textAnchor="end" className="tick">
              {fmt(tv, true)}
            </text>
          </g>
        ))}
        {items.map((it, i) => {
          const cx = l + slot * i + slot / 2;
          const h = Math.max(0, H - b - y(it.value));
          const rr = Math.min(4, h);
          const bx = cx - bw / 2;
          const by = y(it.value);
          return (
            <g key={i}>
              {h > 0 && (
                <path
                  d={`M${bx},${by + h} L${bx},${by + rr} Q${bx},${by} ${bx + rr},${by} L${bx + bw - rr},${by} Q${bx + bw},${by} ${bx + bw},${by + rr} L${bx + bw},${by + h} Z`}
                  fill={
                    tone
                      ? (i === sel ? TONE_DARK : TONE)[toneOf(it.value)]
                      : i === sel
                        ? BAR_SEL
                        : BAR
                  }
                  stroke={i === sel ? "#262323" : "none"}
                  strokeWidth={i === sel ? 2 : 0}
                />
              )}
              {i % every === 0 && (
                <text x={cx} y={H - 10} textAnchor="middle" className="tick">
                  {it.label}
                </text>
              )}
              <rect
                x={l + slot * i}
                y={t}
                width={slot}
                height={H - t - b}
                fill="transparent"
                style={{ cursor: "pointer" }}
                onClick={() => setIdx(i)}
                onPointerEnter={(e) => e.pointerType === "mouse" && setIdx(i)}
              />
            </g>
          );
        })}
        {slot >= 22 && (
          <text
            x={l + slot * top + slot / 2}
            y={y(items[top].value) - 7}
            textAnchor="middle"
            className="toplabel"
          >
            {fmt(items[top].value)}
          </text>
        )}
      </svg>
      <div className="st-readout" aria-live="polite">
        <strong>{cur.title}</strong>
        <ul>
          <li>
            {noun}: <b>{fmt(cur.value)}</b>
          </li>
          {cur.sub && <li>{cur.sub}</li>}
        </ul>
      </div>
    </div>
  );
}

function Manpower({ data, showBreakdown }) {
  const body = (
    <>
      <span className="lb">QC Manpower</span>
      <strong className="val">{data.total}</strong>
      <span className="un">active QC staff</span>
    </>
  );
  if (!showBreakdown) return <div className="st-mp">{body}</div>;
  return (
    <details className="st-mp">
      <summary aria-label={`QC manpower ${data.total}, show per section`}>
        {body}
        <span className="chev" aria-hidden="true">
          Details ▾
        </span>
      </summary>
      <ul className="st-mp-list">
        {data.rows.map((r) => (
          <li key={r.section}>
            <span>{r.name}</span>
            <b>{r.count}</b>
          </li>
        ))}
      </ul>
    </details>
  );
}

function TodayCompare({ series, prevSeries, totals, prevTotals, label = "Today" }) {
  const prevOf = (sec) =>
    prevSeries.find((p) => p.section === sec)?.values[0] ?? 0;
  const max = Math.max(
    0.5,
    ...series.flatMap((s) => [s.values[0], prevOf(s.section)]),
  );
  const w = (v) => `${Math.max(2, (v / max) * 100)}%`;
  return (
    <div className="td">
      <div className="td-tiles">
        <div>
          <strong>{pct(totals.rate)}</strong>
          <span>defect rate today</span>
        </div>
        <div>
          <strong>{num(totals.pieces ?? totals.inspections)}</strong>
          <span>total pieces</span>
        </div>
        <div>
          <strong>{num(totals.defects)}</strong>
          <span>defects</span>
        </div>
      </div>
      <p className="td-prev">
        Yesterday: {pct(prevTotals.rate)} · {num(prevTotals.pieces ?? prevTotals.inspections)}{" "}
        pieces · {num(prevTotals.defects)} defects
      </p>
      <ul className="td-rows">
        {series.map((s) => {
          const now = s.values[0] ?? 0;
          const was = prevOf(s.section);
          return (
            <li key={s.section}>
              <span className="td-nm">{s.name}</span>
              <div className="td-line">
                <em>{label}</em>
                <div className="td-bar">
                  <i style={{ width: w(now), background: TONE[toneOf(now)] }} />
                </div>
                <b>
                  {pct(now)}{" "}
                  <span className={`st-tone ${toneOf(now)}`}>
                    {TONE_TEXT[toneOf(now)]}
                  </span>
                </b>
              </div>
              <div className="td-line">
                <em>Yesterday</em>
                <div className="td-bar">
                  <i className="old" style={{ width: w(was) }} />
                </div>
                <b>{pct(was)}</b>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- halaman ---------- */
export default function Stats({
  isSuper,
  section = "sewing",
  onBack,
  user,
  onNavigate,
  onLogout,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [page, setPage] = useState("stats");
  const [days, setDays] = useState(7);
  const [endDate, setEndDate] = useState(TODAY); // hari terakhir periode (default hari ini)
  const startDate = toISO(addDays(parse(endDate), -(days - 1))); // hari pertama periode
  const pickFrom = (v) => {
    const d = Math.round((parse(endDate) - parse(v)) / 864e5) + 1;
    setDays(Math.min(MAX_RANGE, Math.max(1, d)));
  };
  const pickUntil = (v) => {
    const end = v > TODAY ? TODAY : v;
    // tanggal From tetap; kalau Until lebih awal dari From, jadi 1 hari
    const d = Math.round((parse(end) - parse(startDate)) / 864e5) + 1;
    setEndDate(end);
    setDays(Math.min(MAX_RANGE, Math.max(1, d)));
  };
  const isToday = endDate === TODAY;
  const dayWord = isToday ? "Today" : dlabel(endDate);
  const [scope, setScope] = useState(isSuper ? "sewing" : section);
  const [table, setTable] = useState(false);


  const secs = isSuper ? (scope === "all" ? ALL : [scope]) : [section];
  const key = secs.join();
  const byBuyer =
    secs.length === 1 && (secs[0] === "washing" || secs[0] === "finishing");
  const bsData = useInspectionStatsData(secs[0], secs.length === 1 && byBuyer);
  const buyerStyleLive = useMemo(
    () =>
      byBuyer && bsData.list
        ? buildBuyerStyleStats(bsData.list, bsData.types, endDate, days)
        : null,
    [byBuyer, bsData.list, bsData.types, days, endDate],
  );
  const prevEnd = toISO(addDays(parse(endDate), -days));

  // section yang statistiknya sudah memakai data asli
  const LIVE_INS = ["sewing", "washing", "finishing", "packing"]; // tambahkan "washing", "finishing", "packing" bila siap

  const isCut = secs.length === 1 && secs[0] === "cutting";
  const isIns = secs.length === 1 && LIVE_INS.includes(secs[0]);
  const liveCut = useCuttingStatsData(isCut);
  const liveIns = useInspectionStatsData(secs[0], isIns);

  const cut = useMemo(() => {
    if (isCut && liveCut.list)
      return {
        cur: buildCuttingStats(liveCut.list, endDate, days),
        prev: buildCuttingStats(liveCut.list, prevEnd, days),
      };
    if (isIns && liveIns.list)
      return {
        cur: buildInspectionStats(
          liveIns.list,
          liveIns.types,
          endDate,
          days,
          secs[0],
        ),
        prev: buildInspectionStats(
          liveIns.list,
          liveIns.types,
          prevEnd,
          days,
          secs[0],
        ),
      };
    return null;
  }, [isCut, isIns, liveCut.list, liveIns.list, liveIns.types, days, prevEnd, endDate]);

  const lineDefectRows = useMemo(() => {
    if (isCut && liveCut.list)
      return buildCuttingProcessDefects(liveCut.list, endDate, days);
    if (isIns && liveIns.list)
      return buildLineDefects(liveIns.list, liveIns.types, endDate, days);
    return null;
  }, [isCut, isIns, liveCut.list, liveIns.list, liveIns.types, days, endDate]);

  const lineHourly = useMemo(() => {
    if (secs.length === 1 && secs[0] === "sewing" && days === 1 && liveIns.list)
      return buildLineHourly(liveIns.list, liveIns.types, endDate);
    return null;
  }, [secs[0], secs.length, days, liveIns.list, liveIns.types, endDate]);

  const trend = useMemo(
    () => (cut ? cut.cur.trend : statsTrend(secs, endDate, days)),
    [key, days, cut, endDate],
  );
  const prev = useMemo(
    () => (cut ? cut.prev.trend : statsTrend(secs, prevEnd, days)),
    [key, days, cut, endDate],
  );
  const hourly = useMemo(
    () => (cut ? cut.cur.hourly : statsHourly(secs, endDate, days)),
    [key, days, cut, endDate],
  );
  const defects = useMemo(
    () => (cut ? cut.cur.defects : statsDefects(secs, endDate, days)),
    [key, days, cut, endDate],
  );
  const lines = useMemo(
    () => (cut ? cut.cur.lines : statsLines(secs, endDate, days)),
    [key, days, cut, endDate],
  );
  const volume = useMemo(
    () => (cut ? cut.cur.volume : statsVolume(secs, endDate, days)),
    [key, days, cut, endDate],
  );

  const qc = useQcCounts();
  const manpower = useMemo(() => {
    const rows = secs.map((s) => ({
      section: s,
      name: NAMES[s],
      count: qc.counts ? (qc.counts[s] ?? 0) : "-",
    }));
    return {
      total: qc.counts ? rows.reduce((n, r) => n + r.count, 0) : "-",
      rows,
    };
  }, [key, qc.counts]);

  // tunggu data asli agar data tiruan tidak sempat tampil
  const waiting = isCut ? liveCut : isIns ? liveIns : null;
  if (waiting && (waiting.loading || waiting.error))
    return (
      <main className="st">
        <div className="st-wrap">
          <header className="st-head">

            <div className="st-heading">
              <span className="st-eyebrow">QUALITY CONTROL</span>
              <h1 className="st-title">Statistics</h1>
              <p className="st-sub">Section Analytics Dashboard</p>
            </div>

            {isSuper && (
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
            )}
            {!isSuper && <PageMenu active="stats" />}
          </header>

          <p className="st-empty" role={waiting.error ? "alert" : "status"}>
            {waiting.error || `Loading ${NAMES[secs[0]]} statistics…`}
          </p>
        </div>

        {isSuper && (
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
        )}
      </main>
    );
  const series = trend.series.map((s) => ({ ...s, color: COLORS[s.section] }));
  const diff = +(trend.totals.rate - prev.totals.rate).toFixed(1);
  const ref = days === 1 ? "yesterday" : "the previous period";
  const trendHead =
    diff === 0
      ? `Defect rate is the same as ${ref}`
      : `Defect rate ${diff > 0 ? "increased" : "decreased"} ${Math.abs(diff).toLocaleString("en-US")} pts from ${ref}`;

  const worstHour = hourly.hours.reduce(
    (m, h) => (h.rate > m.rate ? h : m),
    hourly.hours[0],
  );
  const hourItems = hourly.hours.map((h) => ({
    label: pad(h.hour),
    value: h.rate,
    title: `Hour ${pad(h.hour)}.00–${pad(h.hour + 1)}.00`,
    sub: `${num(h.inspections)} inspections · ${num(h.defects)} defects`,
  }));

  const volItems = volume.dates.map((iso, i) => ({
    label: dlabel(iso),
    value: volume.values[i],
    title: dlabel(iso),
  }));
  const volAvg = Math.round(
    volume.values.reduce((a, b) => a + b, 0) / (volume.values.length || 1),
  );

  const maxLine = Math.max(0.1, ...lines.rows.map((r) => r.rate));
  const maxDef = Math.max(1, ...defects.rows.map((r) => r.count));

  const trendIcon = diff === 0 ? "■" : diff > 0 ? "▲" : "▼";
  const trendWord =
    diff === 0 ? "Stable" : diff > 0 ? "Worsening" : "Improving";
  const trendCls = diff === 0 ? "flat" : diff > 0 ? "bad" : "good";
  if (isSuper && scope === "final") {
    return (
      <FinalStatistics
        scopeBar={
          <div className="st-chips" role="tablist" aria-label="Section">
            {ALL.map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={scope === k}
                className={`st-chip ${scope === k ? "on" : ""}`}
                onClick={() => setScope(k)}
              >
                {NAMES[k]}
              </button>
            ))}
          </div>
        }
        menu={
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
        }
        onOpenMenu={() => setMenuOpen(true)}
      />
    );
  }

  return (
    <main className="st">
      <div className="st-wrap">
        <header className="st-head">

          <div className="st-heading">
            <span className="st-eyebrow">QUALITY CONTROL</span>
            <h1 className="st-title">Statistics</h1>
            <p className="st-sub">
              {isSuper
                ? scope === "all"
                  ? "All sections"
                  : NAMES[scope]
                : `${NAMES[section]} QC`}
              {" · "}
              {days === 1 ? dayWord : PERIODS.includes(days) && isToday ? `Last ${days} days` : `${dlabel(startDate)} – ${dlabel(endDate)}`}
            </p>
          </div>

          {isSuper && (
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
          )}
          {!isSuper && <PageMenu active="stats" />}
        </header>

        {/* pilih rentang tanggal: From - Until (maks 90 hari) */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", margin: "0 0 12px" }}>
          {[
            { key: "from", label: "From", value: startDate, min: toISO(addDays(parse(endDate), -(MAX_RANGE - 1))), max: endDate },
            { key: "until", label: "Until", value: endDate, max: TODAY },
          ].map((f) => (
            <label key={f.key} style={{ display: "flex", alignItems: "center", gap: 10, flex: "1 1 220px", minWidth: 0, fontSize: 16, fontWeight: 700, color: "#29345f" }}>
              <span style={{ whiteSpace: "nowrap", minWidth: 48 }}>{f.label}</span>
              <input
                type="date"
                value={f.value}
                min={f.min}
                max={f.max}
                aria-label={`${f.label} date`}
                onChange={(e) => e.target.value && (f.key === "from" ? pickFrom(e.target.value) : pickUntil(e.target.value))}
                style={{ flex: 1, minWidth: 0, height: 48, padding: "0 12px", border: "1px solid #dfe3f3", borderRadius: 14, background: "#fff", font: "inherit", fontSize: 16, fontWeight: 600, color: "#29345f", boxSizing: "border-box" }}
              />
            </label>
          ))}
          {!isToday && (
            <button
              type="button"
              onClick={() => setEndDate(TODAY)}
              style={{ minHeight: 48, padding: "0 16px", border: "1px solid #dfe3f3", borderRadius: 14, background: "#fff", font: "inherit", fontSize: 16, fontWeight: 700, color: "#3748a1", cursor: "pointer" }}
            >
              Today
            </button>
          )}
        </div>

        <div className="st-filters">
          <div className="st-periods" role="tablist" aria-label="Period">
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={days === p}
                className={days === p ? "on" : ""}
                onClick={() => setDays(p)}
              >
                {p === 1 ? (isToday ? "Today" : "1 day") : `${p} days`}
              </button>
            ))}
          </div>

          {isSuper && (
            <div className="st-chips" role="tablist" aria-label="Section">
              {ALL.map((k) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={scope === k}
                  className={`st-chip ${scope === k ? "on" : ""}`}
                  onClick={() => setScope(k)}
                >
                  {k === "all" ? "All" : NAMES[k]}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ringkasan angka */}
        <section className="st-kpis" aria-label="Summary">
          <div className="st-kpi main">
            <span className="lb">Defect rate</span>
            <span className={`v tone-${toneOf(trend.totals.rate)}`}>
              {pct(trend.totals.rate)}
            </span>
            <span className={`delta ${trendCls}`}>
              <i aria-hidden="true">{trendIcon}</i> {trendWord}
              {diff !== 0 && ` ${Math.abs(diff).toLocaleString("en-US")} pts`}
            </span>
          </div>
          <div className="st-kpi">
            <span className="lb">Total pieces</span>
            <span className="v">{num(trend.totals.pieces ?? trend.totals.inspections)}</span>
            <span className="un">pcs inspected</span>
          </div>
          <div className="st-kpi">
            <span className="lb">Total defects</span>
            <span className="v">{num(trend.totals.defects)}</span>
            <span className="un">defective checks</span>
          </div>
        </section>

        <div className="st-grid">
          {/* 1. tren */}
          <section className="card st-card wide">
            <h2>{trendHead}</h2>
            {days === 1 && isSunday(endDate) ? (
              <p className="st-note">Sunday: the defect rate is not shown.</p>
            ) : days === 1 ? (
              <>
                <p className="st-note">{dayWord} compared with the day before.</p>
                <TodayCompare
                  label={dayWord}
                  series={series}
                  prevSeries={prev.series}
                  totals={trend.totals}
                  prevTotals={prev.totals}
                />
              </>
            ) : (
              <>
                <p className="st-note">
                  Daily defect rate (Sundays are not shown). Tap or hover over
                  the chart to see each day's value.
                </p>
                <LineChart dates={trend.dates} series={series} />
                {/* tombol "View as table" dan tabelnya tetap seperti semula */}
              </>
            )}
          </section>

          {/* 2. per jam */}
          <section className="card st-card">
            <h2>
              {hourly.applicable && worstHour?.rate > 0
                ? `Defects peak at ${pad(worstHour.hour)}.00`
                : "Defect per hour"}
            </h2>
            <p className="st-note">
              Defect rate per working hour (Sewing, Washing and Finishing)
            </p>
            {hourly.applicable ? (
              <BarChart
                tone
                items={hourItems}
                fmt={(v) => pct(v)}
                noun="Defect rate"
                ariaLabel="Defect rate per hour"
              />

            ) : (
              <p className="st-empty">
                This section is checked daily, so there is no hourly data.
              </p>
            )}
          </section>

          {/* 2b. hourly defect per line sewing (hanya 1 hari) */}
          {secs.length === 1 && secs[0] === "sewing" && days === 1 && (
            <StatsLineHourly data={lineHourly} dateISO={endDate} />
          )}

          {/* 3. jenis defect */}
          <section className="card st-card tall">
            <h2>
              {defects.rows[0]
                ? `${defects.rows[0].name} is the top defect (${pct(defects.rows[0].share)})`
                : "Defect types"}
            </h2>
            <p className="st-note">
              {defects.rows.length >= 3
                ? `The top 3 defect types make up ${defects.rows[2].cum}% of all defects.`
                : "Most common defect types."}
            </p>
            <ul className="st-hbars">
              {defects.rows.map((d, i) => (
                <li key={d.name}>
                  <div className="row">
                    <span className="nm">
                      {i + 1}. {d.name}
                    </span>
                    <b>{num(d.count)}</b>
                  </div>
                  <div className="bar">
                    <i
                      style={{
                        width: `${(d.count / maxDef) * 100}%`,
                        background:
                          i === 0 ? "#c62828" : i < 3 ? "#e57373" : "#f1b0ab",
                      }}
                    />
                  </div>
                  <div className="meta">
                    {pct(d.share)} of all defects
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {/* 4. perbandingan */}
          {byBuyer ? (
            <StatsBuyerStyle
              section={secs[0]}
              days={days}
              endISO={endDate}
              live={buyerStyleLive}
            />
          ) : (
            <section className="card st-card">
              <h2>
                {lines.rows[0]
                  ? `${lines.rows[0].name} has the highest defect rate (${pct(lines.rows[0].rate)})`
                  : "Comparison"}
              </h2>
              <p className="st-note">
                {lines.kind === "section"
                  ? "Comparison between sections"
                  : lines.kind === "process"
                    ? "Comparison between cutting processes"
                    : "Comparison between lines"}
                , sorted by the highest rate
              </p>
              <ul className="st-hbars">
                {lines.rows.map((r) => (
                  <li key={r.name}>
                    <div className="row">
                      <span className="nm">{r.name}</span>
                      <b>
                        {pct(r.rate)}
                        <span className={`st-tone ${toneOf(r.rate)}`}>
                          {TONE_TEXT[toneOf(r.rate)]}
                        </span>
                      </b>
                    </div>
                    <div className="bar">
                      <i
                        style={{
                          width: `${Math.max(3, (r.rate / maxLine) * 100)}%`,
                          background: TONE[toneOf(r.rate)],
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* 4b. top 3 defect per line / proses */}
          {secs.length === 1 &&
            (secs[0] === "sewing" || secs[0] === "cutting") && (
              <StatsLineDefects
                section={secs[0]}
                days={days}
                endISO={endDate}
                rows={lineDefectRows}
              />
            )}

          {/* 5. volume */}
          <section className="card st-card wide">
            <h2>
              {days === 1
                ? `${num(volAvg)} inspections today`
                : `Average ${num(volAvg)} inspections per day`}
            </h2>
            <p className="st-note">Number of checks per day</p>
            <BarChart
              items={volItems}
              fmt={(v) => num(v)}
              noun="Inspection"
              defaultIndex={volItems.length - 1}
              ariaLabel="Volume inspections per day"
            />
          </section>
        </div>
      </div>

      {isSuper && (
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
      )}
    </main>
  );
}