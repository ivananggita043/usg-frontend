
import { useEffect, useMemo, useRef, useState } from "react";
import "./FinalSearchSelect.css";

export default function FinalSearchSelect({
  id,
  value = "",
  onChange,
  options = [],
  disabled = false,
  loading = false,
  bad = false,
  placeholder = "Search or enter value",
  emptyText = "No matching data. You can use your own input.",
}) {
  const root = useRef(null);
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = String(value).trim().toLowerCase();

    return options.filter((item) => {
      const name = String(
        typeof item === "string" ? item : item?.name ?? ""
      ).trim();

      return name && (!q || name.toLowerCase().includes(q));
    });
  }, [options, value]);

  useEffect(() => {
    const handleOutside = (event) => {
      if (!root.current?.contains(event.target)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutside);
    return () =>
      document.removeEventListener("mousedown", handleOutside);
  }, []);

  const selectOption = (item) => {
    const name = String(
      typeof item === "string" ? item : item?.name ?? ""
    ).trim();

    if (name) onChange(name.toUpperCase());
    setOpen(false);
  };

  return (
    <div
      ref={root}
      className={`fss${bad ? " bad" : ""}${disabled ? " off" : ""}`}
    >
      <div className="fss-control">
        <input
          id={id}
          className="fss-in"
          type="text"
          value={value}
          disabled={disabled}
          maxLength={100}
          autoComplete="off"
          placeholder={placeholder}
          aria-invalid={bad || undefined}
          aria-expanded={open}
          aria-autocomplete="list"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value.toUpperCase());
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);

            if (e.key === "Enter" && open && filtered.length > 0) {
              e.preventDefault();
              selectOption(filtered[0]);
            }
          }}
        />

        {value && !disabled ? (
          <button
            type="button"
            className="fss-x"
            aria-label="Clear value"
            onClick={() => {
              onChange("");
              setOpen(true);
              root.current?.querySelector("input")?.focus();
            }}
          >
            ×
          </button>
        ) : (
          <span className="fss-arrow" aria-hidden="true">
            ▾
          </span>
        )}
      </div>

      {open && !disabled && (
        <ul className="fss-list" role="listbox">
          {loading ? (
            <li className="fss-empty">Loading...</li>
          ) : filtered.length > 0 ? (
            filtered.map((item) => {
              const name = String(
                typeof item === "string" ? item : item?.name ?? ""
              ).trim();

              return (
                <li
                  key={name}
                  className={`fss-opt${name.toUpperCase() === value.trim().toUpperCase()
                      ? " on"
                      : ""
                    }`}
                  role="option"
                  aria-selected={
                    name.toUpperCase() === value.trim().toUpperCase()
                  }
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectOption(item);
                  }}
                >
                  {name}
                </li>
              );
            })
          ) : (
            <li className="fss-empty">{emptyText}</li>
          )}
        </ul>
      )}
    </div>
  );
}
