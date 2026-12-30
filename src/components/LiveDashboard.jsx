import { useEffect, useMemo, useRef, useState } from "react";
import {
  IS_SAMPLE,
  SELECT_OPTIONS,
  HOURLY_OPTIONS,
  TARGETS,
  toneAt,
  toneFor,
  useSummary,
  useTrend,
  useHourly,
  useTop,
  useSewingLines,
  useLineTop,
  useLiveTick,
} from "../api/liveDashboard.js";
import "./LiveDashboard.css";

const TZ = "Asia/Jakarta";
const todayISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: TZ });
const MAX_BACK_DAYS = 1; // tanggal yang bisa dipilih: hari ini sampai 1 hari ke belakang (kemarin)
const backDate = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const num = (n) => Math.round(Number(n)).toLocaleString("en-US");
const pct = (n) => `${Number(n).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;
const pct1 = (n) => `${Number(n).toFixed(1)}%`; // selalu 1 desimal (target 0,5% perlu terbaca jelas)
const shortDay = (iso) => {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
};
const longDay = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
const nameOf = (key) => SELECT_OPTIONS.find(([k]) => k === key)?.[1] ?? key;

// nada dihitung dari defect rate terhadap target tiap section (lihat TARGETS di api/liveDashboard.js)
const TONE_TEXT = { good: "On target", warn: "Watch", bad: "Over limit", none: "No target" };
const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/* ---------- jam digital ---------- */
function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/* ---------- angka naik pelan saat berubah ---------- */
function useCountUp(target, ms = 700) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (reduced()) {
      from.current = target;
      setV(target);
      return undefined;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t) => {
      const k = Math.min(1, (t - start) / ms);
      const e = 1 - (1 - k) ** 3;
      const cur = a + (target - a) * e;
      from.current = cur;
      setV(cur);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/* ---------- lebar kontainer untuk grafik SVG ---------- */
function useWidth(initial = 640) {
  const ref = useRef(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setW(el.clientWidth || initial);
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width) || initial));
    ro.observe(el);
    return () => ro.disconnect();
  }, [initial]);
  return [ref, w];
}

/* ---------- pilihan section ---------- */
function SectionSelect({ value, onChange, label, options = SELECT_OPTIONS }) {
  return (
    <label className="lv-select">
      <span className="lv-sr">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([k, n]) => (
          <option key={k} value={k}>{n}</option>
        ))}
      </select>
    </label>
  );
}

function Title({ children }) {
  return <h2 className="lv-title-h">{children}</h2>;
}

/* ---------- kartu angka ---------- */
function Kpi({ label, note, sub, value, decimals = 0, suffix = "", delta, unit = "%", upIsGood = true, tone }) {
  const empty = value == null;
  const shown = useCountUp(empty ? 0 : value);
  const flat = !delta;
  const good = delta > 0 === upIsGood;
  return (
    <div className="lv-kpi">
      <p className="lbl">{label}{note ? <em> ({note})</em> : null}</p>
      <p className={`val ${empty ? "" : tone ?? ""}`}>
        {empty ? "—" : <>{Number(shown).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}</>}
      </p>
      {sub ? <p className="sub">{sub}</p> : null}
      <p className={`delta ${flat ? "flat" : good ? "good" : "bad"}`}>
        <span aria-hidden="true">{flat ? "–" : delta > 0 ? "↑" : "↓"}</span>{" "}
        {Math.abs(delta).toLocaleString("en-US")}{unit}
        <span className="vs"> vs yesterday</span>
      </p>
    </div>
  );
}

/* ---------- gauge Pass rate terhadap target (bisa ditekan) ---------- */
const ARC = "M 26.06 93.94 A 48 48 0 1 1 93.94 93.94"; // busur 270 derajat, terbuka di bawah
// titik pada busur untuk nilai 0-100 (mulai kiri bawah, searah jarum jam)
const arcPoint = (v, r) => {
  const a = ((135 + 270 * (v / 100)) * Math.PI) / 180;
  return [+(60 + r * Math.cos(a)).toFixed(2), +(60 + r * Math.sin(a)).toFixed(2)];
};
function Gauge({ g, selected, dim, onPick }) {
  const tone = g.tone;
  const shown = useCountUp(g.passRate);
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(t);
  }, []);
  const tick = g.target == null ? null : [arcPoint(100 - g.target, 40), arcPoint(100 - g.target, 56)];
  const targetText = g.target == null ? "No target set" : g.target === 0 ? "Target 0%" : `Target ≤${pct(g.target)}`;
  if (g.noData) {
    return (
      <button type="button" className={`lv-gauge none nodata ${selected ? "on" : ""} ${dim ? "dim" : ""}`} aria-pressed={selected}
        aria-label={`${g.name}: no inspections yet. ${selected ? "Tap to show all sections." : "Tap to show this section below."}`} onClick={() => onPick(g.key)}>
        <span className="dial">
          <svg viewBox="0 0 120 120" aria-hidden="true"><path d={ARC} pathLength="100" className="trk" /></svg>
          <span className="in"><b>—</b></span>
        </span>
        <span className="cap">
          <span className="pcs">No inspections</span>
          <span className="nm">{g.name}</span>
          <span className="tg">{targetText}</span>
        </span>
      </button>
    );
  }
  return (
    <button
      type="button"
      className={`lv-gauge ${tone} ${selected ? "on" : ""} ${dim ? "dim" : ""}`}
      aria-pressed={selected}
      aria-label={`${g.name}: pass rate ${g.passRate} percent, defect rate ${g.defectRate} percent. ${targetText}. ${TONE_TEXT[tone]}. ${selected ? "Tap to show all sections." : "Tap to show this section below."}`}
      onClick={() => onPick(g.key)}
    >
      <span className="dial">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <path d={ARC} pathLength="100" className="trk" />
          <path d={ARC} pathLength="100" className="val" style={{ strokeDasharray: `${grown ? Math.min(100, g.passRate) : 0} 100` }} />
          {tick && <line x1={tick[0][0]} y1={tick[0][1]} x2={tick[1][0]} y2={tick[1][1]} className="tgt" />}
        </svg>
        <span className="in">
          <b>{Number(shown).toFixed(1)}%</b>
        </span>
      </span>
      <span className="cap">
        <span className="pcs">Defect {pct1(g.defectRate)}</span>
        <span className="nm">{g.name}</span>
        <span className="tg">{targetText}</span>
        <span className={`pill ${tone}`}>{TONE_TEXT[tone]}</span>
      </span>
    </button>
  );
}

/* ---------- grafik garis: trend defect ---------- */
function smoothPath(pts) {
  if (pts.length < 2) return "";
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)}, ${c2[0].toFixed(1)} ${c2[1].toFixed(1)}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}
const niceMax = (v) => [1, 2, 4, 5, 6, 8, 10, 12, 15, 20, 30, 50, 100].find((s) => s >= v * 1.1) ?? Math.ceil(v * 1.1);

function TrendChart({ rows, sectionKey }) {
  const [wrap, W] = useWidth();
  const [idx, setIdx] = useState(null);
  const H = W < 520 ? 240 : 290;
  const l = 46, r = 16, t = 18, b = 34;
  const max = niceMax(Math.max(...rows.map((x) => x.rate), 1));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => +(max * f).toFixed(1));
  const slot = (W - l - r) / (rows.length - 1);
  const x = (i) => +(l + slot * i).toFixed(1);
  const y = (v) => +(t + (H - t - b) * (1 - v / max)).toFixed(1);
  const pts = rows.map((p, i) => [x(i), y(p.rate)]);
  const sel = idx == null ? rows.length - 1 : Math.min(idx, rows.length - 1);
  const every = Math.max(1, Math.ceil(64 / slot));
  const line = smoothPath(pts);
  const tipW = 118;
  const tipX = Math.min(Math.max(pts[sel][0] - tipW / 2, l), W - r - tipW);
  const tipY = Math.max(2, pts[sel][1] - 54);

  return (
    <div ref={wrap} className="lv-chart" onPointerLeave={() => setIdx(null)}>
      <svg width={W} height={H} role="img" aria-label={`Defect rate over the last 14 days, ${nameOf(sectionKey)}`}>
        <defs>
          <linearGradient id="lvArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3748a1" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#3748a1" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="lvLine" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#3748a1" />
            <stop offset="100%" stopColor="#6576cc" />
          </linearGradient>
        </defs>
        {ticks.map((tk) => (
          <g key={tk}>
            <line x1={l} x2={W - r} y1={y(tk)} y2={y(tk)} className="gl" />
            <text x={l - 8} y={y(tk) + 5} textAnchor="end" className="ax">{tk}%</text>
          </g>
        ))}
        <g key={sectionKey + rows[0].date}>
          <path d={`${line} L ${x(rows.length - 1)} ${y(0)} L ${x(0)} ${y(0)} Z`} className="area" />
          <path d={line} className="ln" pathLength="100" />
        </g>
        <line x1={pts[sel][0]} x2={pts[sel][0]} y1={t} y2={H - b} className="guide" />
        {pts.map((p, i) => (
          <circle key={rows[i].date} cx={p[0]} cy={p[1]} r={i === sel ? 6 : 3.5} className={i === sel ? "dot on" : "dot"} />
        ))}
        {rows.map((p, i) => (
          <g key={p.date}>
            {i === rows.length - 1 || (i % every === 0 && rows.length - 1 - i >= every) ? (
              <text x={x(i)} y={H - 10} textAnchor={i === rows.length - 1 ? "end" : i === 0 ? "start" : "middle"} className="ax">{shortDay(p.date)}</text>
            ) : null}
            <rect x={x(i) - slot / 2} y={t} width={slot} height={H - t - b} className="hit"
              onPointerEnter={() => setIdx(i)} onClick={() => setIdx(i)} />
          </g>
        ))}
        <g transform={`translate(${tipX} ${tipY})`} className="tip" pointerEvents="none">
          <rect width={tipW} height="42" rx="10" />
          <text x={tipW / 2} y="17" textAnchor="middle" className="t1">{shortDay(rows[sel].date)}</text>
          <text x={tipW / 2} y="34" textAnchor="middle" className="t2">{pct(rows[sel].rate)} defect</text>
        </g>
      </svg>
    </div>
  );
}

/* ---------- defect rate per jam ---------- */
const hh = (h) => String(h).padStart(2, "0");
function HourlyChart({ rows, sectionKey, section }) {
  const [pick, setPick] = useState(null);
  const filled = rows.filter((r) => r.rate != null);
  const max = niceMax(Math.max(...filled.map((r) => r.rate), 1));
  const worst = filled.length ? filled.reduce((a, b) => (b.rate > a.rate ? b : a)) : null;
  const total = filled.reduce((n, r) => n + r.inspected, 0);
  const defects = filled.reduce((n, r) => n + r.defects, 0);
  const p = pick != null ? rows[pick] : null;
  const rowTone = (r) => toneAt(r.rate, r.target, r.warnTo);
  const t = TARGETS[section];
  return (
    <div className="lv-hourly" onPointerLeave={() => setPick(null)}>
      <p className="lv-pickinfo" role="status">
        {p && p.rate != null ? (
          <>{hh(p.hour)}.00 – {hh((p.hour + 1) % 24)}.00: <b>{pct(p.rate)}</b> defect · pass rate {pct(100 - p.rate)} · {num(p.defects)} of {num(p.inspected)} pcs <span className={`pill ${rowTone(p)}`}>{TONE_TEXT[rowTone(p)]}</span></>
        ) : p ? (
          <>{hh(p.hour)}.00 – {hh((p.hour + 1) % 24)}.00: no inspection yet</>
        ) : worst ? (
          <>Highest: <b>{hh(worst.hour)}.00</b> at <b>{pct(worst.rate)}</b> · {num(defects)} defects of {num(total)} pcs · pass rate {pct(100 - (defects / Math.max(total, 1)) * 100)}</>
        ) : "No inspection recorded for this date."}
      </p>
      <div className="scroll">
        <div className="hcols" key={sectionKey} role="img"
          aria-label={`Defect rate per hour: ${filled.map((r) => `${hh(r.hour)}.00 ${r.rate}%`).join(", ")}`}>
          {rows.map((r, i) => {
            const tone = rowTone(r);
            return (
              <button type="button" key={r.hour}
                className={`hcol ${tone} ${pick === i ? "on" : ""} ${pick != null && pick !== i ? "dim" : ""}`}
                onPointerEnter={() => setPick(i)} onFocus={() => setPick(i)} onClick={() => setPick(i)}
                aria-label={r.rate == null ? `${hh(r.hour)}.00 no data` : `${hh(r.hour)}.00 ${r.rate} percent`}>
                <span className="val">{r.rate == null ? "" : r.rate.toFixed(1)}</span>
                <span className="bar" style={{ height: r.rate == null ? "3px" : `${Math.max(3, (r.rate / max) * 78)}%`, animationDelay: `${i * 25}ms` }} />
                <span className="hr">{hh(r.hour)}</span>
              </button>
            );
          })}
        </div>
      </div>
      <p className="lv-legend">
        {section === "all" ? (
          <>Colors follow the blended target of Sewing, After Wash and Finishing for each hour. </>
        ) : (
          <><span className="good">Green ≤{pct(t.target)}</span> · <span className="warn">Yellow up to {pct(t.warnTo)}</span> · <span className="bad">Red above {pct(t.warnTo)}</span>. </>
        )}
        Cutting, Packing and Final are checked daily, so they are not shown.
      </p>
    </div>
  );
}

/* ---------- semua line Sewing; tekan satu line untuk melihat top 3 defect-nya ---------- */
const LINE_SORTS = [
  ["high", "Highest defect"],
  ["low", "Lowest defect"],
  ["name", "By name"],
];
function LineTop({ date, line }) {
  const { data, error, loading } = useLineTop(date, line.lineId);
  if (loading) return <p className="lv-note" role="status">Loading top defects…</p>;
  if (error) return <p className="lv-note err" role="alert">Top defects are unavailable.</p>;
  if (!data.length) return <p className="lv-note">No defects recorded on this line.</p>;
  return (
    <ol className="td" aria-label={`Top 3 defects on ${line.name}`}>
      {data.map((d, k) => (
        <li key={`${d.name}|${d.area}`}>
          <span className="n">{k + 1}</span>
          <span className="dn">
            {d.name}
            {d.area && <em className="ar">Area: {d.area}</em>}
          </span>
          <b>{num(d.count)} <small>· {pct(d.share)}</small></b>
        </li>
      ))}
    </ol>
  );
}

function SewingLines({ rows: data, date }) {
  const [open, setOpen] = useState(null);
  const [sort, setSort] = useState("high");
  const rows = useMemo(() => {
    const list = [...data];
    if (sort === "name") return list.sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
    return list.sort((a, b) => (sort === "low" ? a.rate - b.rate : b.rate - a.rate) || a.name.localeCompare(b.name, "en", { numeric: true }));
  }, [data, sort]);
  // tekan di luar line yang terbuka untuk menutupnya
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!e.target.closest?.(".lv-lines > li.open")) setOpen(null); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  const worst = Math.max(...rows.map((l) => l.rate), TARGETS.sewing.warnTo * 1.4);
  return (
    <>
    <div className="lv-sort" role="radiogroup" aria-label="Sort sewing lines">
      <span className="lb">Sort by</span>
      {LINE_SORTS.map(([k, n]) => (
        <button type="button" key={k} role="radio" aria-checked={sort === k} className={sort === k ? "on" : ""} onClick={() => setSort(k)}>{n}</button>
      ))}
    </div>
    <ul className="lv-lines" onKeyDown={(e) => e.key === "Escape" && setOpen(null)}>
      {rows.map((l, i) => {
        const tone = toneFor("sewing", l.rate);
        const isOpen = open === l.name;
        return (
          <li key={l.name} className={`${tone} ${isOpen ? "open" : ""}`} style={{ animationDelay: `${i * 35}ms` }}>
            <button type="button" className="head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : l.name)}>
              <span className="row">
                <span className="nm">{l.name}</span>
                <span className={`pill ${tone}`}>{TONE_TEXT[tone]}</span>
              </span>
              <span className="rate">{pct1(l.rate)}<small> defect</small></span>
              <span className="bar"><i style={{ width: `${Math.min(100, (l.rate / worst) * 100)}%` }} /></span>
              <span className="sub">{num(l.defects)} / {num(l.inspected)} pcs <span className="chev" aria-hidden="true" /></span>
            </button>
            {isOpen && <LineTop date={date} line={l} />}
          </li>
        );
      })}
    </ul>
    </>
  );
}

/* ---------- 3 defect teratas ---------- */
function TopDefects({ rows }) {
  const max = Math.max(1, ...rows.map((d) => d.count));
  return (
    <ul className="lv-top">
      {rows.map((d, i) => (
        <li key={`${d.name}|${d.area}`} style={{ animationDelay: `${i * 70}ms` }}>
          <span className="rank">{i + 1}</span>
          <div className="grow">
            <div className="row">
              <span className="nm">
                {d.name}
                {d.area && <em className="ar">Area: {d.area}</em>}
              </span>
              <strong>{num(d.count)} <small>· {pct(d.share)}</small></strong>
            </div>
            <div className="bar"><i style={{ width: `${(d.count / max) * 100}%` }} /></div>
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ---------- keadaan memuat / gagal / kosong untuk tiap bagian ---------- */
function Slot({ res, empty, children }) {
  if (res.error && !res.data) return <p className="lv-note err" role="alert">Data is unavailable right now. Retrying automatically…</p>;
  if (res.loading) return <p className="lv-note" role="status">Loading…</p>;
  if (empty && Array.isArray(res.data) && res.data.length === 0) return <p className="lv-note">{empty}</p>;
  return children(res.data);
}

/* ---------- halaman ---------- */
export default function LiveDashboard({ onExit }) {
  const TODAY = todayISO();
  const EARLIEST = backDate(TODAY, MAX_BACK_DAYS);
  const now = useClock();
  const { tick, updatedAt } = useLiveTick();
  const [date, setDate] = useState(TODAY);
  const [trendSec, setTrendSec] = useState("all");
  const [topSec, setTopSec] = useState("all");
  const [hourSec, setHourSec] = useState("all");
  const [focus, setFocus] = useState(null); // section yang dipilih dari gauge
  const dateRef = useRef(null);
  const isLive = date === TODAY;

  const sum = useSummary(date, tick);
  const trend = useTrend(trendSec, date, tick);
  const hourly = useHourly(hourSec, date, tick);
  const lines = useSewingLines(date, tick);
  const top = useTop(topSec, date, tick);
  const overview = sum.data?.overview;
  const gauges = sum.data?.gauges;
  // semua permintaan gagal dan belum ada data: tampilkan satu pesan di atas
  const offline = [sum, trend, hourly, lines, top].every((x) => x.error && !x.data);

  // tekan gauge: tiga bagian di bawah ikut menampilkan section itu; tekan lagi untuk kembali ke All
  const pickGauge = (key) => {
    const next = focus === key ? null : key;
    setFocus(next);
    const v = next ?? "all";
    setTrendSec(v);
    setTopSec(v);
    setHourSec(["sewing", "washing", "finishing"].includes(v) ? v : "all");
  };
  const changeSel = (setter) => (v) => {
    setter(v);
    setFocus(null);
  };

  const clock = now.toLocaleTimeString("en-GB", { timeZone: TZ, hour12: false });
  const dateLong = now.toLocaleDateString("en-US", { timeZone: TZ, weekday: "long", year: "numeric", month: "long", day: "numeric" });
  const hms = (d) => d.toLocaleTimeString("en-GB", { timeZone: TZ, hour12: false });

  const fullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.();
  };
  const openCalendar = () => {
    const el = dateRef.current;
    if (!el) return;
    try { el.showPicker?.(); } catch { /* beberapa browser menolak */ }
    el.focus();
  };

  return (
    <main className="lv">
      <div className="lv-wrap">
        <header className="lv-head">
          <img className="lv-logo" src="/logo.png" alt="Sigma logo" />
          <h1 className="lv-name">
            <span>DASHBOARD MONITORING</span>
            <span>SIGMA QC DRESS 2</span>
            <small>QC DEPT - BUSANA APPAREL GROUP</small>
          </h1>
          <div className="lv-time">
            <span className={`lv-live ${isLive ? "" : "off"}`}>
              <i aria-hidden="true" /> {isLive ? "LIVE MONITORING" : "VIEWING HISTORY"}
              {IS_SAMPLE && <em className="lv-sample">Sample data</em>}
            </span>
            <span className="lv-date-long">{dateLong}</span>
            <time className="lv-clock" dateTime={clock}>{clock}</time>
          </div>
        </header>

        {offline && <p className="lv-offline" role="alert">Live data cannot be reached right now. The page keeps retrying every 30 minutes.</p>}

        <div className="lv-bar">
          <div className="lv-datewrap">
            <button type="button" className="lv-datechip" onClick={openCalendar}>
              <span className="ic" aria-hidden="true" />
              <span className="dl">{longDay(date)}</span>
              <span className="ds">{shortDay(date)} {date.slice(0, 4)}</span>
              <span className="chev" aria-hidden="true" />
            </button>
            <input ref={dateRef} className="lv-datenative" type="date" value={date} min={EARLIEST} max={TODAY} tabIndex={-1}
              aria-label="Choose date" onChange={(e) => { const v = e.target.value; if (v && v >= EARLIEST && v <= TODAY) setDate(v); }} />
          </div>
          {!isLive && <button type="button" className="lv-btn" onClick={() => setDate(TODAY)}>Back to today</button>}
          <span className="lv-grow" />
          <button type="button" className="lv-btn ghost lv-fs" onClick={fullscreen}>Full screen</button>
          {onExit && <button type="button" className="lv-btn ghost" onClick={onExit}>‹ Back</button>}
        </div>

        <section aria-label="End to end inspection">
          <div className="lv-kpis">
            <Kpi label="Pass Rate" value={overview?.passRate.value ?? null} decimals={1} suffix="%" delta={overview?.passRate.delta ?? 0} unit=" pts" tone="green" />
            <Kpi label="Defects" value={overview?.defects.value ?? null} delta={overview?.defects.delta ?? 0} upIsGood={false} tone="red" />
            <Kpi label="Active QC" note="sample" value={overview?.activeQc.value ?? null} delta={overview?.activeQc.delta ?? 0} />
            <Kpi
              label="OQL"
              note="Final"
              sub={overview ? `${overview.oql.defects.toLocaleString("en-US")} defects / ${overview.oql.inspected.toLocaleString("en-US")} pcs` : undefined}
              value={overview?.oql.value ?? null}
              decimals={1}
              suffix="%"
              delta={overview?.oql.delta ?? 0}
              upIsGood={false}
              unit=" pts"
              tone={{ good: "green", warn: "warn", bad: "red" }[overview?.oql.tone] ?? ""}
            />
          </div>
        </section>

        <section aria-label="Quality pass rate">
          <div className="lv-hrow">
            <Title>Quality Pass Rate</Title>
            <span className="lv-hint">
              {focus ? <>Showing <b>{nameOf(focus)}</b> · <button type="button" className="lv-link" onClick={() => pickGauge(focus)}>Show all</button></> : "Pass rate vs target · tap a gauge to filter below"}
            </span>
          </div>
          <div className="lv-card">
            <Slot res={sum}>
              {() => (
                <div className="lv-gauges">
                  {gauges.map((g) => (
                    <Gauge key={g.key} g={g} selected={focus === g.key} dim={focus != null && focus !== g.key} onPick={pickGauge} />
                  ))}
                </div>
              )}
            </Slot>
          </div>
        </section>

        <div className="lv-pair">
          <section aria-label="Trend defect">
            <div className="lv-hrow">
              <Title>Trend Defect</Title>
              <SectionSelect value={trendSec} onChange={changeSel(setTrendSec)} label="Trend defect section" />
            </div>
            <div className="lv-card">
              <Slot res={trend}>{(rows) => <TrendChart rows={rows} sectionKey={trendSec} />}</Slot>
            </div>
          </section>

          <section aria-label="Hourly defect rate">
            <div className="lv-hrow">
              <Title>Defect Rate per Hour</Title>
              <SectionSelect value={hourSec} onChange={setHourSec} options={HOURLY_OPTIONS} label="Hourly defect rate section" />
            </div>
            <div className="lv-card">
              <Slot res={hourly}>{(rows) => <HourlyChart rows={rows} sectionKey={hourSec + date} section={hourSec} />}</Slot>
            </div>
          </section>
        </div>

        <div className="lv-bottom">
          <section aria-label="Top 3 defect">
            <div className="lv-hrow">
              <Title>Top 3 Defect</Title>
              <SectionSelect value={topSec} onChange={changeSel(setTopSec)} label="Top defect section" />
            </div>
            <div className="lv-card">
              <Slot res={top} empty="No defects recorded for this date.">{(rows) => <TopDefects key={topSec + date} rows={rows} />}</Slot>
            </div>
          </section>

          <section aria-label="Sewing lines">
            <div className="lv-hrow">
              <Title>Sewing Lines</Title>
              <span className="lv-hint">Tap a line for its top 3 defects</span>
            </div>
            <div className="lv-card">
              <Slot res={lines} empty="No Sewing inspections recorded for this date.">{(rows) => <SewingLines key={date} date={date} rows={rows} />}</Slot>
              <p className="lv-legend">
                <span className="good">Green ≤{pct(TARGETS.sewing.target)}</span> · <span className="warn">Yellow up to {pct(TARGETS.sewing.warnTo)}</span> · <span className="bad">Red above {pct(TARGETS.sewing.warnTo)}</span>
              </p>
            </div>
          </section>
        </div>

        <p className="lv-foot">Updated {hms(updatedAt)} · refreshes after new input, at least every 30 minutes</p>
      </div>
    </main>
  );
}