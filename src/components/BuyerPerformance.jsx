import { useMemo, useState } from "react";
import { buyerPerformance } from "../mock/dashboardData.js";
import "./BuyerPerformance.css";

const NAMES = {
  cutting: "Cutting",
  sewing: "Sewing",
  washing: "Washing",
  finishing: "Finishing",
  packing: "Packing",
  final: "Final",
};
const LIMIT = 5;

// defect rate: makin kecil makin baik
const level = (r) => (r <= 5 ? "good" : r <= 10 ? "warn" : "bad");
const fmt = (n) =>
  Number(n).toLocaleString("id-ID", { maximumFractionDigits: 1 });
const num = (n) => Number(n).toLocaleString("id-ID");

const SORTS = {
  worst: (a, b) => b.rate - a.rate || b.inspections - a.inspections,
  best: (a, b) => a.rate - b.rate || b.inspections - a.inspections,
  volume: (a, b) => b.inspections - a.inspections,
};

export default function BuyerPerformance({
  sections,
  date,
  live,
  onSelect,
  section,
  onSection,
}) {
  const controlled = Boolean(onSection);
  const [tab, setTab] = useState("buyer");
  const [sort, setSort] = useState("worst");
  const [scope, setScope] = useState("all");
  const [open, setOpen] = useState(null);
  const [showAll, setShowAll] = useState(false);

  const scopeNow = controlled ? section : scope;
  const secs = scopeNow === "all" ? sections : [scopeNow];
  const buyers = useMemo(
    () => (live ? (live.data ?? []) : buyerPerformance(secs, date)),
    [live?.data, secs.join(), date],
  );

  const rows = useMemo(() => {
    const list =
      tab === "buyer"
        ? buyers
        : buyers.flatMap((b) => b.styles.map((s) => ({ ...s, buyer: b.name })));
    return [...list].sort(SORTS[sort]);
  }, [buyers, tab, sort]);

  const max = Math.max(1, ...rows.map((r) => r.rate));
  const shown = showAll ? rows : rows.slice(0, LIMIT);

  const reset = () => {
    setOpen(null);
    setShowAll(false);
  };

  return (
    <section className="bp">
      <h2 className="bp-title">Buyer performance &amp; Style</h2>
      <p className="bp-sub">Ranking based on defect rate</p>

      {sections.length > 1 && (
        <div className="bp-chips" role="tablist" aria-label="Section">
          {(controlled ? sections : ["all", ...sections]).map((k) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={scopeNow === k}
              className={`bp-chip ${scopeNow === k ? "on" : ""}`}
              onClick={() => {
                controlled ? onSection(k) : setScope(k);
                reset();
              }}
            >
              {k === "all" ? "All" : NAMES[k]}
            </button>
          ))}
        </div>
      )}

      <div className="bp-tabs" role="tablist" aria-label="Group">
        {[
          ["buyer", "Buyer"],
          ["style", "Style"],
        ].map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            className={tab === k ? "on" : ""}
            onClick={() => {
              setTab(k);
              reset();
            }}
          >
            {l}
          </button>
        ))}
      </div>

      <select
        className="bp-sort"
        value={sort}
        aria-label="Sort"
        onChange={(e) => {
          setSort(e.target.value);
          reset();
        }}
      >
        <option value="worst">Highest defect rate first</option>
        <option value="best">Lowest defect rate first</option>
        <option value="volume">Most inspections first</option>
      </select>

      {live?.loading ? (
        <p className="bp-empty">Loading…</p>
      ) : live?.error ? (
        <p className="bp-empty" role="alert">
          {live.error}
        </p>
      ) : rows.length === 0 ? (
        <p className="bp-empty">No data available for this date.</p>
      ) : (
        <>
          <ul className="bp-list">
            {shown.map((r, i) => {
              const key = tab === "buyer" ? r.name : `${r.buyer}-${r.name}`;
              const expandable = tab === "buyer";
              const isOpen = open === key;
              return (
                <li key={key}>
                  <Row
                    rank={i + 1}
                    r={r}
                    sub={tab === "style" ? r.buyer : `${r.styles.length} style`}
                    max={max}
                    expandable={expandable}
                    open={isOpen}
                    onToggle={() => setOpen(isOpen ? null : key)}
                    onGo={
                      tab === "style" && onSelect
                        ? () =>
                          onSelect({
                            kind: "style",
                            buyer: r.buyer,
                            name: r.name,
                          })
                        : undefined
                    }
                  />
                  {expandable && isOpen && (
                    <>
                      {onSelect && (
                        <button
                          type="button"
                          className="bp-more"
                          onClick={() =>
                            onSelect({
                              kind: "buyer",
                              buyer: r.name,
                              name: r.name,
                            })
                          }
                        >
                          View {r.name} details ›
                        </button>
                      )}
                      <ul className="bp-sublist">
                        {[...r.styles].sort(SORTS[sort]).map((s, j) => (
                          <li key={s.name}>
                            <Row
                              rank={j + 1}
                              r={s}
                              max={max}
                              small
                              onGo={
                                onSelect &&
                                (() =>
                                  onSelect({
                                    kind: "style",
                                    buyer: r.name,
                                    name: s.name,
                                  }))
                              }
                            />
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </li>
              );
            })}
          </ul>

          {rows.length > LIMIT && (
            <button
              type="button"
              className="bp-more"
              onClick={() => setShowAll((v) => !v)}
            >
              {showAll ? "Show less" : `View all (${rows.length})`}
            </button>
          )}
          <p className="bp-legend">
            Defect rate: green ≤ 5% · orange 5–10% · red &gt; 10%
          </p>
        </>
      )}
    </section>
  );
}

function Row({ rank, r, sub, max, expandable, open, onToggle, onGo, small }) {
  const clickable = expandable || onGo;
  const Tag = clickable ? "button" : "div";
  const props = expandable
    ? { type: "button", onClick: onToggle, "aria-expanded": open }
    : onGo
      ? { type: "button", onClick: onGo }
      : {};
  const up = r.delta > 0;
  return (
    <Tag
      className={`bp-row ${level(r.rate)} ${small ? "small" : ""}`}
      {...props}
    >
      <span className="rank">{rank}</span>
      <span className="main">
        <span className="top">
          <span className="nm">
            {r.name}
            {sub && <small>{sub}</small>}
          </span>
          <strong>{fmt(r.rate)}%</strong>
        </span>
        <span
          className="bar"
          role="img"
          aria-label={`${r.name} defect rate ${fmt(r.rate)} percent`}
        >
          <i style={{ width: `${Math.max(4, (r.rate / max) * 100)}%` }} />
        </span>
        <span className="meta">
          <span>
            {num(r.inspections)} inspections · {num(r.defects)} defects
          </span>
          {r.delta !== 0 && (
            <span className={up ? "worse" : "better"}>
              {up ? "↑" : "↓"} {fmt(Math.abs(r.delta))} points
            </span>
          )}
        </span>
        {r.topDefects?.length > 0 && (
          <span className="tops">
            <span className="tops-title">Top 3 defects (area · type)</span>
            {r.topDefects.map((d, i) => (
              <span key={`${d.area ?? ""}|${d.name}`} className="tops-item">
                <b>{i + 1}</b>
                <span className="tops-text">
                  {d.area ? <small className="tops-area">{d.area}</small> : null}
                  <span className="tops-name">{d.name}</span>
                </span>
                <em>{num(d.count)}</em>
              </span>
            ))}
          </span>
        )}
      </span>
      {expandable && (
        <svg
          className="chev"
          width="14"
          height="9"
          viewBox="0 0 14 9"
          fill="none"
          aria-hidden="true"
          style={{ transform: open ? "rotate(180deg)" : "none" }}
        >
          <path
            d="m1 1.5 6 6 6-6"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
      {!expandable && onGo && (
        <span className="chev" aria-hidden="true">
          ›
        </span>
      )}
    </Tag>
  );
}