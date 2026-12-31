import { useEffect, useMemo, useRef, useState } from "react";
import { fetchUsers } from "../api/users.js";
import { fetchAttendanceByDate, mapLimit } from "../api/attendanceAdmin.js";
import { fetchQcHourly } from "../api/qcHourly.js";
import { SECTIONS } from "../config/sections.js";
import "./QcHourly.css";

/* Target dan capaian tiap QC per jam (admin dan super admin), satu hari.
   Data: GET .../attendance/date (siapa yang hadir) + .../management/productivity/{username}/daily/period
   Slot per jam: { timeSlot: "08:00-09:00", inspectedQuantity, target, achievementRate } (sesuai backend).
   Hari ini memakai endpoint live (jam yang sudah selesai); hari lain hanya QC yang sudah check-out. */

const SLOT_RE = /^\d{2}:\d{2}-\d{2}:\d{2}$/;
const PERF_SECTIONS = ["sewing", "washing", "finishing", "packing"];
const fmt = (n) => Number(n || 0).toLocaleString("en-US");
const secLabel = (s) => String(SECTIONS[s]?.label ?? s ?? "");
const lineText = (lines) => (lines ?? []).map((l) => l.name).join(", ") || "No line";

// >=100 On target, 80-99 Below target, <80 Behind
const toneOf = (r) => (r == null ? "none" : r >= 100 ? "ok" : r >= 80 ? "warn" : "bad");
const TONE_TEXT = { ok: "On target", warn: "Below target", bad: "Behind", none: "No target" };

// target per jam: dari slot bila ada, kalau tidak dibagi rata
function hoursOf(perf) {
  const slots = (perf?.slots ?? []).filter((s) => SLOT_RE.test(String(s.timeSlot ?? "")));
  const effH = perf?.effectiveMinutes > 0 ? perf.effectiveMinutes / 60 : slots.length;
  const flat = perf?.target > 0 && effH > 0 ? perf.target / effH : null;
  return slots.map((s) => {
    const own = Number(s.target ?? s.targetQuantity);
    const target = own > 0 ? own : flat;
    const actual = Number(s.inspectedQuantity) || 0;
    return {
      slot: s.timeSlot,
      actual,
      target: target == null ? null : Math.round(target),
      rate: target ? (actual / target) * 100 : null,
    };
  });
}

const initials = (n) =>
  String(n ?? "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

function HourTable({ rows, live }) {
  if (rows.length === 0)
    return (
      <p className="qh-empty">
        {live ? "No completed hour yet. Hourly data appears after the first full hour." : "No hourly data. Data is available after the QC checks out."}
      </p>
    );
  const max = Math.max(1, ...rows.map((r) => Math.max(r.actual, r.target ?? 0)));
  const sumA = rows.reduce((n, r) => n + r.actual, 0);
  const sumT = rows.some((r) => r.target != null) ? rows.reduce((n, r) => n + (r.target ?? 0), 0) : null;
  const sumRate = sumT ? (sumA / sumT) * 100 : null;
  const toneRow = (r) => (r.actual === 0 ? "none" : toneOf(r.rate));
  return (
    <>
      <div className="qh-chart" role="img" aria-label="Actual output per hour compared with target">
        {rows.map((r) => (
          <div key={r.slot} className="qh-col">
            <span className="qh-cv">{fmt(r.actual)}</span>
            <div className="qh-track">
              <i className={toneRow(r)} style={{ height: `${(r.actual / max) * 100}%` }} />
              {r.target != null && <u style={{ bottom: `${(r.target / max) * 100}%` }} />}
            </div>
            <span className="qh-cl">{r.slot.slice(0, 5)}</span>
          </div>
        ))}
      </div>
      <p className="qh-legend"><u /> Target per hour</p>

      <div className="qh-table" role="table" aria-label="Hourly output">
        <div className="qh-tr qh-th" role="row">
          <span>Hour</span>
          <span>Actual</span>
          <span>Target</span>
          <span>Result</span>
        </div>
        {rows.map((r) => {
          const t = toneRow(r);
          return (
            <div key={r.slot} className="qh-tr" role="row">
              <span className="qh-h">{r.slot}</span>
              <span className="qh-n"><b>{fmt(r.actual)}</b></span>
              <span className="qh-n">{r.target == null ? "\u2013" : fmt(r.target)}</span>
              <span className={`qh-res ${t}`}>
                <b>{r.actual === 0 ? "\u2013" : r.rate == null ? "\u2013" : `${Math.round(r.rate)}%`}</b>
                <small>{r.actual === 0 ? "No output" : TONE_TEXT[t]}</small>
              </span>
            </div>
          );
        })}
        <div className="qh-tr qh-tf" role="row">
          <span className="qh-h">Total</span>
          <span className="qh-n"><b>{fmt(sumA)}</b></span>
          <span className="qh-n">{sumT == null ? "\u2013" : fmt(sumT)}</span>
          <span className={`qh-res ${toneOf(sumRate)}`}>
            <b>{sumRate == null ? "\u2013" : `${Math.round(sumRate)}%`}</b>
            <small>{TONE_TEXT[toneOf(sumRate)]}</small>
          </span>
        </div>
      </div>
    </>
  );
}

export default function QcHourly({ date, isSuper, ownSection }) {
  const [state, setState] = useState({ loading: true, error: "", recs: [], names: {} });
  const [perf, setPerf] = useState({});
  const [sec, setSec] = useState("all");
  const [sort, setSort] = useState("low");
  const [open, setOpen] = useState(null);
  const [tick, setTick] = useState(0);
  const asked = useRef(new Set());

  useEffect(() => {
    let off = false;
    setState({ loading: true, error: "", recs: [], names: {} });
    setPerf({});
    asked.current = new Set();
    setOpen(null);
    (async () => {
      try {
        const [att, users] = await Promise.all([fetchAttendanceByDate(date), fetchUsers().catch(() => [])]);
        if (off) return;
        const names = Object.fromEntries((users ?? []).map((u) => [u.id, u.nama]));
        const recs = att.filter((a) => a.checkInAt && PERF_SECTIONS.includes(a.section));
        setState({ loading: false, error: "", recs, names });
      } catch (e) {
        if (!off) setState({ loading: false, error: e?.message || "Failed to load QC performance.", recs: [], names: {} });
      }
    })();
    return () => {
      off = true;
    };
  }, [date, tick]);

  // data per jam dimuat per section yang dibuka (super admin) atau langsung (admin)
  useEffect(() => {
    if (state.loading || (isSuper && sec === "all")) return undefined;
    let off = false;
    const todo = state.recs.filter((r) => (sec === "all" || r.section === sec) && !asked.current.has(r.userId));
    todo.forEach((r) => asked.current.add(r.userId));
    mapLimit(todo, 6, async (r) => {
      const p = await fetchQcHourly({ userId: r.userId, username: r.username, checkedOut: !!r.checkOutAt }, date);
      if (!off) setPerf((prev) => ({ ...prev, [r.userId]: p }));
    });
    return () => {
      off = true;
    };
  }, [state, sec, isSuper, date]);

  const bySection = useMemo(
    () =>
      PERF_SECTIONS.map((k) => {
        const list = state.recs.filter((a) => a.section === k);
        const ready = list.filter((a) => perf[a.userId]);
        const actual = ready.reduce((n, a) => n + (perf[a.userId].actual || 0), 0);
        const target = ready.reduce((n, a) => n + (perf[a.userId].target || 0), 0);
        return {
          key: k,
          count: list.length,
          rate: ready.length === list.length && list.length > 0 && target > 0 ? (actual / target) * 100 : null,
          actual,
          target,
        };
      }),
    [state.recs, perf],
  );

  const items = useMemo(() => {
    const list = state.recs
      .filter((a) => sec === "all" || a.section === sec)
      .map((a) => {
        const p = perf[a.userId];
        const target = p?.target ?? 0;
        return {
          id: a.userId,
          name: state.names[a.userId] ?? a.username,
          head: `${secLabel(a.section)} \u00B7 ${lineText(a.lines)}`,
          ready: !!p,
          actual: p?.actual ?? 0,
          target,
          rate: p && target > 0 ? (p.actual / target) * 100 : null,
          rows: p ? hoursOf(p) : [],
          live: !!p?.live,
        };
      });
    const v = (x) => (x.rate == null ? (sort === "low" ? Infinity : -Infinity) : x.rate);
    return list.sort((a, b) => (sort === "low" ? v(a) - v(b) : v(b) - v(a)) || a.name.localeCompare(b.name));
  }, [state, perf, sec, sort]);

  const withT = items.filter((x) => x.rate != null);
  const nOn = withT.filter((x) => x.rate >= 100).length;
  const nBehind = withT.filter((x) => x.rate < 80).length;
  const loadingPerf = !state.loading && items.some((x) => !x.ready);

  return (
    <div className="qh">
      {isSuper && sec === "all" ? (
        <>
          {state.loading && <p className="qh-empty" role="status">Loading QC list{"\u2026"}</p>}
          {state.error && (
            <p className="qh-error" role="alert">
              {state.error}{" "}
              <button type="button" className="qh-retry" onClick={() => setTick((t) => t + 1)}>Retry</button>
            </p>
          )}
          {!state.loading && !state.error && (
            <>
              <p className="qh-empty">Choose a section to see its QC hourly performance.</p>
              <ul className="qh-list">
                {bySection.map((x) => {
                  const t = toneOf(x.rate);
                  return (
                    <li key={x.key}>
                      <button
                        type="button"
                        className={`qh-card qh-sec ${x.count ? t : "none"}`}
                        disabled={x.count === 0}
                        onClick={() => setSec(x.key)}
                      >
                        <span className="qh-av" aria-hidden="true">{secLabel(x.key).slice(0, 2).toUpperCase()}</span>
                        <span className="qh-info">
                          <b>{secLabel(x.key)}</b>
                          <span className="qh-sub">
                            {x.count ? `${x.count} QC present` : "No QC checked in"}
                          </span>
                        </span>
                        <span className="qh-more">{x.count ? "Open \u203A" : ""}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </>
      ) : (
      <>
      <div className="qh-tools">
        {isSuper && (
          <button type="button" className="qh-back" onClick={() => setSec("all")}>
            {"\u2039"} All sections
          </button>
        )}
        {isSuper && <h3 className="qh-sechead">{secLabel(sec)}</h3>}
        <label className="qh-field">
          <span>Sort</span>
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="low">Lowest first</option>
            <option value="high">Highest first</option>
          </select>
        </label>
      </div>

      <div className="qh-sum">
        <div><b>{items.length}</b><span>QC present</span></div>
        <div><b>{nOn}</b><span>On target</span></div>
        <div><b>{nBehind}</b><span>Behind</span></div>
      </div>

      {state.loading && <p className="qh-empty" role="status">Loading QC list{"\u2026"}</p>}
      {state.error && (
        <p className="qh-error" role="alert">
          {state.error}{" "}
          <button type="button" className="qh-retry" onClick={() => setTick((t) => t + 1)}>Retry</button>
        </p>
      )}
      {!state.loading && !state.error && items.length === 0 && (
        <p className="qh-empty">No QC checked in on this date{!isSuper && ownSection ? ` for ${secLabel(ownSection)}` : ""}.</p>
      )}
      {loadingPerf && <p className="qh-empty" role="status">Loading hourly data{"\u2026"}</p>}

      <ul className="qh-list">
        {items.map((q) => {
          const t = toneOf(q.rate);
          const isOpen = open === q.id;
          return (
            <li key={q.id}>
              <button type="button" className={`qh-card ${t}`} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : q.id)}>
                <span className="qh-av" aria-hidden="true">{initials(q.name)}</span>
                <span className="qh-info">
                  <b>{q.name}</b>
                  <span className="qh-sub">{q.head}</span>
                </span>
                <span className={`qh-score ${t}`}>
                  <b>{!q.ready ? "\u2026" : q.rate == null ? "\u2013" : `${Math.round(q.rate)}%`}</b>
                  <small>{q.ready ? TONE_TEXT[t] : "Loading"}</small>
                </span>
                <span className="qh-prog" aria-hidden="true">
                  <i className={t} style={{ width: `${q.rate == null ? 0 : Math.min(100, q.rate)}%` }} />
                </span>
                <span className="qh-foot">
                  <span>
                    {q.ready ? (q.target > 0 ? `${fmt(q.actual)} of ${fmt(q.target)} pcs` : `${fmt(q.actual)} pcs \u00B7 no target`) : "Loading\u2026"}
                  </span>
                  <span className="qh-more">{isOpen ? "Hide hours \u25B4" : "Show hours \u25BE"}</span>
                </span>
              </button>
              {isOpen && (
                <div className="qh-detail">
                  <HourTable rows={q.rows} live={q.live} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      </>
      )}
    </div>
  );
}
