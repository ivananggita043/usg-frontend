import { useEffect, useMemo, useRef, useState } from "react";
import "./FinalSearchSelect.css";

/*
  Pilihan dengan kolom cari (combobox).
  items: [{ id, name }]   value: id terpilih   onChange(id)
*/
export default function FinalSearchSelect({
  id,
  items = [],
  value,
  onChange,
  disabled,
  bad,
  placeholder = "Select",
  emptyText = "No results",
}) {
  const wrap = useRef(null);
  const input = useRef(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [hot, setHot] = useState(0);

  const selected = items.find((s) => s.id === value);

  const list = useMemo(() => {
    const q = text.trim().toLowerCase();
    return q ? items.filter((s) => String(s.name).toLowerCase().includes(q)) : items;
  }, [items, text]);

  // tutup bila klik di luar
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => {
      if (wrap.current && !wrap.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", down);
    return () => document.removeEventListener("pointerdown", down);
  }, [open]);

  useEffect(() => setHot(0), [text, open]);

  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector(".fss-opt.hot")?.scrollIntoView({ block: "nearest" });
  }, [hot, open]);

  const pick = (s) => {
    onChange(s.id);
    setText("");
    setOpen(false);
  };

  const onKey = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      else setHot((h) => Math.min(h + 1, list.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHot((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      if (list[hot]) pick(list[hot]);
    } else if (e.key === "Escape") {
      setOpen(false);
      setText("");
    }
  };

  return (
    <div className={`fss${bad ? " bad" : ""}${disabled ? " off" : ""}`} ref={wrap}>
      <input
        id={id}
        ref={input}
        className="fss-in"
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-invalid={bad || undefined}
        autoComplete="off"
        disabled={disabled}
        placeholder={selected && !open ? "" : placeholder}
        value={open ? text : (selected?.name ?? "")}
        onFocus={() => !disabled && setOpen(true)}
        onClick={() => !disabled && setOpen(true)}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
        }}
        onKeyDown={onKey}
      />

      {selected && !disabled ? (
        <button
          type="button"
          className="fss-x"
          aria-label="Clear selection"
          onClick={() => {
            onChange("");
            setText("");
            input.current?.focus();
          }}
        >
          ×
        </button>
      ) : null}

      {open && (
        <ul className="fss-list" id={`${id}-list`} role="listbox">
          {list.length === 0 ? (
            <li className="fss-empty">{emptyText}</li>
          ) : (
            list.map((s, i) => (
              <li
                key={s.id}
                role="option"
                aria-selected={s.id === value}
                className={`fss-opt${i === hot ? " hot" : ""}${s.id === value ? " on" : ""}`}
                onPointerEnter={() => setHot(i)}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => pick(s)}
              >
                {s.name}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
