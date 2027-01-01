import { useEffect, useRef, useState } from "react";
import { buyerPerformance } from "../mock/dashboardData.js";
import "./AdminChart.css";

const COLORS = ["#4a74b8", "#73c0d0", "#66a8dc", "#a9c6e3", "#a9b6f0", "#d3d6e6"];
const n = (v) => Number(v) || 0;
const fmt = (v) => n(v).toLocaleString("en-US", { maximumFractionDigits: 1 });

export default function AdminCharts({ sec, date, buyers, lines = [] }) {
    // buyers kosong (bukan section live) -> pakai data mock
    const data = buyers ?? buyerPerformance([sec], date);
    const showLines = sec === "sewing" && lines.length > 0;

    return (
        <div className="ac" key={`${sec}-${date}`}>
            {showLines && <LineChart lines={lines} />}
            {data.length > 0 && (
                <>
                    <section className="ac-card">
                        <h2>Buyer comparison</h2>
                        <Pies data={data} />
                        <Columns data={data} />
                    </section>
                </>
            )}
        </div>
    );
}

const FIELDS = [["inspections", "Inspections"], ["defects", "Defects"]];

function Pies({ data }) {
    const [pick, setPick] = useState(null);
    const sorted = [...data].sort((a, b) => n(b.inspections) - n(a.inspections));
    const parts = sorted.slice(0, 5);
    const rest = sorted.slice(5);
    if (rest.length) {
        const sum = (f) => rest.reduce((t, b) => t + n(b[f]), 0);
        parts.push({ name: "Others", inspections: sum("inspections"), defects: sum("defects") });
    }
    const total = (f) => parts.reduce((t, p) => t + n(p[f]), 0);
    const share = (p, f) => (total(f) ? (n(p[f]) / total(f)) * 100 : 0);
    const sel = parts.find((p) => p.name === pick);

    const events = (name) => ({
        onPointerEnter: (e) => e.pointerType === "mouse" && setPick(name),
        onPointerLeave: (e) => e.pointerType === "mouse" && setPick(null),
        onClick: () => setPick(name),
    });

    return (
        <div>
            <div className="ac-pie-box">
                <div className="ac-pies">
                    {FIELDS.map(([field, label]) => {
                        let from = -Math.PI / 2;
                        const pt = (a) => `${100 + 80 * Math.cos(a)} ${100 + 80 * Math.sin(a)}`;
                        return (
                            <figure key={field}>
                                <svg className="ac-pie" viewBox="0 0 200 200" role="img" aria-label={`${label} per buyer`}>
                                    {total(field) === 0 && <circle cx="100" cy="100" r="80" fill="#eef1ff" />}
                                    {parts.map((p, i) => {
                                        if (n(p[field]) <= 0) return null;
                                        const angle = (share(p, field) / 100) * Math.PI * 2;
                                        const to = from + angle;
                                        const mid = from + angle / 2;
                                        const d = `M100 100 L${pt(from)} A80 80 0 ${angle > Math.PI ? 1 : 0} 1 ${pt(to)} Z`;
                                        from = to;
                                        const props = {
                                            ...events(p.name),
                                            className: `ac-slice ${pick === p.name ? "on" : pick ? "off" : ""}`,
                                            fill: COLORS[i],
                                            style: {
                                                "--dx": `${12 * Math.cos(mid)}px`,
                                                "--dy": `${12 * Math.sin(mid)}px`,
                                                animationDelay: `${i * 90}ms`,
                                            },
                                        };
                                        return share(p, field) === 100
                                            ? <circle key={p.name} {...props} cx="100" cy="100" r="80" />
                                            : <path key={p.name} {...props} d={d} />;
                                    })}
                                </svg>
                                <figcaption>{label}</figcaption>
                            </figure>
                        );
                    })}
                </div>

                <ul className="ac-legend">
                    {parts.map((p, i) => (
                        <li key={p.name}>
                            <button type="button" className={pick === p.name ? "on" : ""} {...events(p.name)}>
                                <i style={{ background: COLORS[i] }} />
                                {p.name}
                            </button>
                        </li>
                    ))}
                </ul>

                <p className="ac-info" key={pick ?? "all"} aria-live="polite">
                    {sel
                        ? `${sel.name}: ${FIELDS.map(([f, l]) => `${fmt(sel[f])} ${l.toLowerCase()} (${fmt(share(sel, f))}%)`).join(" · ")}`
                        : "Hover or tap a slice for details."}
                </p>
            </div>
        </div>
    );
}

/* sumbu dan grid bersama */
function Axes({ W, min, max, y }) {
    return [0, 1, 2, 3, 4].map((i) => {
        const v = min + ((max - min) * i) / 4;
        return (
            <g key={i}>
                <line className="ac-gridline" x1="40" x2={W - 10} y1={y(v)} y2={y(v)} />
                <text x="34" y={y(v) + 4} textAnchor="end">{fmt(v)}</text>
            </g>
        );
    });
}

const short = (s) => (String(s).length > 9 ? `${String(s).slice(0, 8)}…` : s);

function Columns({ data }) {
    const [pick, setPick] = useState(null);
    const [metric, setMetric] = useState("rate");
    const list = [...data].sort((a, b) => n(b[metric]) - n(a[metric])).slice(0, 8);
    const max = Math.max(4, Math.ceil(Math.max(...list.map((b) => n(b[metric]))) / 4) * 4);
    // lebar SVG mengikuti lebar kartu, jadi ukuran font tetap
    const box = useRef(null);
    const [width, setWidth] = useState(420);
    useEffect(() => {
        const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
        ro.observe(box.current);
        return () => ro.disconnect();
    }, []);
    const W = Math.max(width, list.length * 48 + 50);
    const y = (v) => 180 - (v / max) * 155;
    const step = (W - 50) / list.length;
    const active = list.find((b) => b.name === pick);

    return (
        <div className="ac-part">
            <div className="ac-tabs">
                {[["rate", "% Defect"], ["defects", "Defects"], ["inspections", "Inspections"]].map(([k, label]) => (
                    <button key={k} type="button" aria-pressed={metric === k} onClick={() => setMetric(k)}>
                        {label}
                    </button>
                ))}
            </div>
            <div className="ac-scroll">
                <div ref={box}>
                    <svg viewBox={`0 0 ${W} 205`} style={{ width: W }}>
                        <Axes W={W} min={0} max={max} y={y} />
                        {list.map((b, i) => {
                            const x = 40 + step * i + step / 2;
                            const v = n(b[metric]);
                            const state = pick === b.name ? "on" : pick ? "off" : "";
                            return (
                                <g key={`${metric}-${b.name}`} className={`ac-col ${state}`} role="button" tabIndex={0}
                                    aria-label={`${b.name}: ${fmt(v)}`}
                                    onClick={() => setPick(pick === b.name ? null : b.name)}
                                    onKeyDown={(e) => e.key === "Enter" && setPick(b.name)}>
                                    <rect className="ac-hit" x={x - step / 2} y="0" width={step} height="205" />
                                    <rect className="ac-bar" x={x - Math.min(56, step * 0.55) / 2} width={Math.min(56, step * 0.55)} y={y(v)} height={180 - y(v)}
                                        fill={COLORS[i % 4]} style={{ animationDelay: `${i * 90}ms` }} />
                                    <text className="ac-val" x={x} y={y(v) - 8} textAnchor="middle"
                                        style={{ animationDelay: `${i * 90 + 500}ms` }}>{fmt(v)}</text>
                                    <text x={x} y="198" textAnchor="middle">{short(b.name)}</text>
                                </g>
                            );
                        })}
                    </svg>
                </div>
            </div>
            <p className="ac-info" key={pick ?? "none"} aria-live="polite">
                {active
                    ? `${active.name}: ${fmt(active.rate)}% defect · ${fmt(active.defects)} defects · ${fmt(active.inspections)} inspections`
                    : "Tap a bar for details."}
            </p>
        </div>
    );
}

function LineChart({ lines }) {
    const [pick, setPick] = useState(null);
    const values = lines.map((l) => n(l.pct));
    const min = Math.max(0, Math.floor((Math.min(...values) - 5) / 10) * 10);
    // lebar SVG mengikuti lebar kartu, jadi ukuran font tetap
    const box = useRef(null);
    const [width, setWidth] = useState(420);
    useEffect(() => {
        const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
        ro.observe(box.current);
        return () => ro.disconnect();
    }, []);
    const W = Math.max(width, lines.length * 48 + 50);
    const y = (v) => 180 - ((v - min) / (100 - min || 1)) * 155;
    const x = (i) => 40 + ((W - 50) / lines.length) * (i + 0.5);
    const points = values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
    const ranked = [...lines].sort((a, b) => n(b.pct) - n(a.pct));
    const avg = values.reduce((s, v) => s + v, 0) / values.length;

    return (
        <section className="ac-card">
            <h2>Performance per line (%)</h2>
            <div className="ac-chips">
                <span>Best <b>{ranked[0].name} · {fmt(ranked[0].pct)}%</b></span>
                <span>Lowest <b>{ranked.at(-1).name} · {fmt(ranked.at(-1).pct)}%</b></span>
                <span>Average <b>{fmt(avg)}%</b></span>
            </div>
            <div className="ac-scroll">
                <div ref={box}>
                    <svg viewBox={`0 0 ${W} 205`} style={{ width: W }}>
                        <Axes W={W} min={min} max={100} y={y} />
                        <polygon className="ac-area" points={`${x(0)},180 ${points} ${x(values.length - 1)},180`} />
                        <polyline className="ac-line" points={points} pathLength="1" />
                        {lines.map((l, i) => (
                            <g key={l.name} className={`ac-point ${pick === i ? "on" : ""}`} onClick={() => setPick(pick === i ? null : i)}>
                                <circle className="ac-hit" cx={x(i)} cy={y(values[i])} r="18" />
                                <circle className="ac-dot" cx={x(i)} cy={y(values[i])} r="4.5">
                                    <title>{`${l.name}: ${fmt(l.pct)}%`}</title>
                                </circle>
                                <text x={x(i)} y={y(values[i]) - 10} textAnchor="middle">{fmt(l.pct)}</text>
                                <text x={x(i)} y="198" textAnchor="middle">{short(l.name)}</text>
                            </g>
                        ))}
                    </svg>
                </div>
            </div>
            <p className="ac-info" key={pick ?? "none"} aria-live="polite">
                {lines[pick]
                    ? `${lines[pick].name}: ${fmt(lines[pick].pct)}% (${fmt(values[pick] - avg)} points vs average)`
                    : "Tap a point for details."}
            </p>
        </section>
    );
}