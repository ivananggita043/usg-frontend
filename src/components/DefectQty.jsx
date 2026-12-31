
import "./DefectQty.css";

export default function DefectQty({
  items,
  qty = {},
  total = 0,
  onChange,
  disabled = false,
}) {
  const changeQty = (id, amount) => {
    const current = Number(qty[id]) || 0;
    const next = Math.max(0, current + amount);

    onChange({
      ...qty,
      [id]: next > 0 ? String(next) : "",
    });
  };

  const sum = items.reduce(
    (n, d) => n + (Number(qty[d.id]) || 0),
    0
  );

  return (
    <div className="dq" role="group" aria-label="Detail Defect">
      <div className="dq-heading">
        <span>Detail Defect</span>
      </div>

      <div className="dq-list">
        {items.map((d) => {
          const value = Number(qty[d.id]) || 0;

          return (
            <div key={d.id} className="dq-row">
              <span className="dq-name">{d.name}</span>

              <div className="dq-counter">
                <button
                  type="button"
                  className="dq-btn"
                  disabled={disabled || value <= 0}
                  onClick={() => changeQty(d.id, -1)}
                  aria-label={`Decrease ${d.name}`}
                >
                  −
                </button>

                <span className="dq-value">{value}</span>

                <button
                  type="button"
                  className="dq-btn"
                  disabled={disabled}
                  onClick={() => changeQty(d.id, 1)}
                  aria-label={`Increase ${d.name}`}
                >
                  +
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="dq-total" aria-live="polite">
        <div className="dq-total-text">
          <span>Total defects</span>
          <small>
            {sum > 0
              ? `${items.filter((d) => Number(qty[d.id]) > 0).length} defect ${items.filter((d) => Number(qty[d.id]) > 0).length === 1
                ? "type"
                : "types"
              }`
              : "No defects yet"}
          </small>
        </div>
        <div className="dq-total-num">
          <strong>{sum}</strong>
          <small>pcs</small>
        </div>
      </div>
    </div>
  );
}

export function DefectChips({
  options = [],
  selected = [],
  disabled = false,
  onToggle,
}) {
  return (
    <div className="dq-chips">
      {options.map((item) => {
        const active = selected.some(
          (id) => String(id) === String(item.id)
        );

        return (
          <button
            key={item.id}
            type="button"
            className={`dq-chip ${active ? "active" : ""}`}
            disabled={disabled}
            aria-pressed={active}
            onClick={() => onToggle(item.id)}
          >
            {item.name}
          </button>
        );
      })}
    </div>
  );
}
