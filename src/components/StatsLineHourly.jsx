import { useEffect, useState } from "react";
import "./StatsLineHourly.css";

const pad = (n) => String(n).padStart(2, "0");
const pct = (n) =>
  `${Number(n).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;

// ambang warna (tebakan, ubah sesuai target pabrik)
const GOOD = 3;
const WARN = 5;
const tone = (r) =>
  r === null ? "none" : r < GOOD ? "ok" : r <= WARN ? "mid" : "bad";
const word = { ok: "Good", mid: "Watch", bad: "High", none: "No check" };

export default function StatsLineHourly({ data, dateISO }) {
  const [sel, setSel] = useState(null); // { li, ci }

  useEffect(() => setSel(null), [dateISO]);

  const lines = data?.lines ?? [];
  const hours = data?.hours ?? [];

  // pilih otomatis sel dengan rate tertinggi
  let best = null;
  lines.forEach((l, li) =>
    l.cells.forEach((c, ci) => {
      if (c.rate !== null && (!best || c.rate > best.rate))
        best = { li, ci, rate: c.rate };
    }),
  );
  const cur = sel ?? (best ? { li: best.li, ci: best.ci } : null);
  const cell = cur ? lines[cur.li]?.cells[cur.ci] : null;
  const lineName = cur ? lines[cur.li]?.name : "";

  return (
    <section className="card st-card wide slh">
      <h2>
        {best
          ? `Highest: ${lines[best.li].name} at ${pad(hours[best.ci])}.00 (${pct(best.rate)})`
          : "Hourly defect per line"}
      </h2>
      <p className="st-note">
        Defect rate per line for each working hour. Tap a box for details.
      </p>

      {!lines.length ? (
        <p className="st-empty">No sewing checks with an hour slot yet.</p>
      ) : (
        <>
          <div className="slh-scroll">
            <table className="slh-table" aria-label="Defect rate per line and hour">
              <thead>
                <tr>
                  <th scope="col" className="slh-corner">Line</th>
                  {hours.map((h) => (
                    <th key={h} scope="col">{pad(h)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lines.map((l, li) => (
                  <tr key={l.name}>
                    <th scope="row" className="slh-line">{l.name}</th>
                    {l.cells.map((c, ci) => {
                      const t = tone(c.rate);
                      const on = cur?.li === li && cur?.ci === ci;
                      return (
                        <td key={c.hour}>
                          <button
                            type="button"
                            className={`slh-cell ${t}`}
                            aria-pressed={on}
                            aria-label={`${l.name}, ${pad(c.hour)}.00, ${
                              c.rate === null ? "no check" : `${pct(c.rate)} defect`
                            }`}
                            onClick={() => setSel({ li, ci })}
                          >
                            {c.rate === null ? "–" : c.rate.toFixed(1)}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="slh-legend">
            <li><i className="ok" />Below {GOOD}%</li>
            <li><i className="mid" />{GOOD} to {WARN}%</li>
            <li><i className="bad" />Above {WARN}%</li>
            <li><i className="none" />No check</li>
          </ul>

          {cell && (
            <div className="slh-detail" aria-live="polite">
              <strong>
                {lineName} · {pad(cell.hour)}.00–{pad(cell.hour + 1)}.00
              </strong>
              {cell.rate === null ? (
                <p>No check in this hour.</p>
              ) : (
                <>
                  <p>
                    <b className={`slh-pill ${tone(cell.rate)}`}>
                      {pct(cell.rate)} · {word[tone(cell.rate)]}
                    </b>{" "}
                    {cell.defects.toLocaleString("en-US")} defects in{" "}
                    {cell.inspections} {cell.inspections === 1 ? "check" : "checks"}
                  </p>
                  {cell.top.length ? (
                    <p>
                      Top defects: {cell.top.map((d) => `${d.name} (${d.count})`).join(", ")}
                    </p>
                  ) : (
                    <p>No defect recorded.</p>
                  )}
                </>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
