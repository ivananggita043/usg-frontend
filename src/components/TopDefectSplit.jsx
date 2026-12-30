import { useMemo, useState } from "react";

const num = (v) => (Number(v) || 0).toLocaleString("en-US");
const nk = (v) => String(v ?? "").trim().toUpperCase().replace(/\s+/g, " ");

// jumlahkan per kunci (area atau jenis), urut terbanyak
function group(rows, pick, label) {
  const m = new Map();
  rows.forEach((r) => {
    const k = nk(pick(r)) || "-";
    const g = m.get(k) ?? { key: k, name: label(r), count: 0, parts: [] };
    g.count += r.count;
    g.parts.push(r);
    m.set(k, g);
  });
  return [...m.values()].sort((a, b) => b.count - a.count);
}

export default function TopDefectSplit({ overall, fallbackTypes, color, scope, inspected = 0, hideAreas = false }) {
  const [open, setOpen] = useState(null);

  const rows = useMemo(
    () => (overall ?? []).filter((r) => r.count > 0),
    [overall],
  );

  const areas = useMemo(
    () =>
      group(
        rows,
        (r) => r.area || "No area",
        (r) => r.area || "No area",
      ).slice(0, 3),
    [rows],
  );
  const types = useMemo(() => {
    if (rows.length)
      return group(rows, (r) => r.name, (r) => r.name).slice(0, 3);
    return (fallbackTypes ?? []).slice(0, 3).map((d) => ({
      key: nk(d.name),
      name: d.name,
      count: d.count,
      parts: [],
    }));
  }, [rows, fallbackTypes]);

  if (!areas.length && !types.length) return null;

  const block = (kind, title, note, list, partLabel, partTitle) => {
    const max = Math.max(1, list[0]?.count ?? 1);
    return (
      <section className="cut-section">
        <h2 className="recent-title">{title}</h2>

        <ul className="sld-list sd-single">
          <li className="sld-line" style={{ "--accent": color(kind === "area" ? 0 : 2) }}>
            <span className="sld-meta" style={{ marginTop: 0 }}>
              {note}
            </span>

            <ol className="sld-top">
              {list.map((g, n) => {
                const id = `${kind}:${g.key}`;
                const on = open === id;
                const sorted = [...g.parts].sort((a, b) => b.count - a.count);
                const parts = sorted.slice(0, 3);

                return (
                  <li key={id} className="sd-sli">
                    <button
                      type="button"
                      className={`sd-sty ${on ? "on" : ""}`}
                      aria-expanded={on}
                      onClick={() => setOpen(on ? null : id)}
                    >
                      <span className="sld-rank">{n + 1}</span>

                      <div className="sld-grow">
                        <div className="row">
                          <span>{g.name}</span>
                          <b>{num(g.count)}</b>
                        </div>
                        <div className="bar">
                          <i style={{ width: `${(g.count / max) * 100}%` }} />
                        </div>
                        {inspected > 0 && (
                          <span className="sd-sub">
                            Defect rate {((g.count / inspected) * 100).toFixed(1)}% of{" "}
                            {num(inspected)} pcs inspected
                          </span>
                        )}
                      </div>

                      <span className="sd-chev" aria-hidden="true">
                        {on ? "⌃" : "⌄"}
                      </span>
                    </button>

                    {on && (
                      <div className="sd-open">
                        <p className="sd-open-title">{partTitle}</p>
                        {parts.length ? (
                          <ol className="sd-open-list">
                            {parts.map((p, i) => (
                              <li key={`${p.area}|${p.name}`}>
                                <span className="sld-rank">{i + 1}</span>
                                <span>
                                  <small>{kind === "area" ? "Type" : "Area"}</small>
                                  {partLabel(p)}
                                </span>
                                <b>
                                  {num(p.count)}
                                  {g.count > 0 && (
                                    <small className="sd-share">
                                      {((p.count / g.count) * 100).toFixed(1)}% of {kind === "area" ? "area" : "type"}
                                    </small>
                                  )}
                                </b>
                              </li>
                            ))}
                          </ol>
                        ) : (
                          <p className="sd-open-empty">No detail available.</p>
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
    );
  };

  return (
    <>
      {!hideAreas && areas.length > 0 &&
        block(
          "area",
          "Top 3 Defect Areas",
          `Areas with the most defects · ${scope}`,
          areas,
          (p) => p.name,
          "Top 3 defects in this area",
        )}
      {types.length > 0 &&
        block(
          "type",
          "Top 3 Defect Types",
          `Defect types found most often · ${scope}`,
          types,
          (p) => p.area || "No area",
          "Top 3 areas for this defect",
        )}
    </>
  );
}
