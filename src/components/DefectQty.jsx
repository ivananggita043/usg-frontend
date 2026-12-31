import "./DefectQty.css";

/* Jumlah per jenis defect. Tampil hanya bila lebih dari satu jenis dipilih.
   items: [{ id, name }]  qty: { [id]: "2" }  total: QTY DEFF */
export default function DefectQty({ items, qty = {}, total = 0, onChange, disabled = false }) {
  if (items.length < 2) return null;

  const sum = items.reduce((n, d) => n + (Number(qty[d.id]) || 0), 0);
  const ok = total > 0 && sum === total;

  return (
    <div className="dq" role="group" aria-label="Quantity per defect type">
      <p className="dq-cap">
        Quantity per defect type
        <small className={ok ? "ok" : "bad"}>
          {sum} of {total || 0} pcs {ok ? "✓" : "– must match QTY DEFF"}
        </small>
      </p>

      {items.map((d) => (
        <label key={d.id} className="dq-row">
          <span>{d.name}</span>
          <input
            inputMode="numeric"
            autoComplete="off"
            placeholder="0"
            value={qty[d.id] ?? ""}
            disabled={disabled}
            onChange={(e) =>
              onChange({ ...qty, [d.id]: e.target.value.replace(/\D/g, "") })
            }
          />
        </label>
      ))}
    </div>
  );
}

/* Pemilih jenis defect (boleh lebih dari satu) untuk lembar edit. */
export function DefectChips({ options, selected, onToggle, disabled = false }) {
  return (
    <div className="dp" role="group" aria-label="Defect types">
      {options.map((t) => {
        const on = selected.includes(t.id);

        return (
          <button
            key={t.id}
            type="button"
            className={`dp-chip ${on ? "on" : ""}`}
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onToggle(t.id)}
          >
            <i aria-hidden="true">{on ? "✓" : ""}</i>
            <span>{t.name}</span>
          </button>
        );
      })}
    </div>
  );
}
