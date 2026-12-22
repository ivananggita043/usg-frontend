import { useEffect, useMemo, useRef, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import { hourLabel } from "../config/sections.js";
import { categoriesFor } from "../config/defects.js";
import "./QcStandard.css";

const lineLabel = (l) => (/^\d$/.test(String(l)) ? `0${l}` : l);
const keyOf = (cat, area, type) => [cat.key, area ?? "", type].join("|");
const has = (text, q) => text.toLowerCase().includes(q.trim().toLowerCase());

function SearchBox({ value, onChange, placeholder }) {
  return (
    <div className="qd-searchwrap">
      <input
        className="qd-search"
        type="search"
        inputMode="search"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={placeholder}
      />
      {value && (
        <button
          type="button"
          className="qd-clear"
          aria-label="Delete search"
          onClick={() => onChange("")}
        >
          ×
        </button>
      )}
    </div>
  );
}

export default function QcStandard({
  job,
  section = "sewing",
  sectionLabel = "Sewing",
  onBack,
  onSubmit,
}) {
  const categories = useMemo(() => categoriesFor(section), [section]);
  const [catKey, setCatKey] = useState(categories[0].key);
  const [area, setArea] = useState(null);
  const [areaQuery, setAreaQuery] = useState("");
  const [typeQuery, setTypeQuery] = useState("");
  // key -> { category, area, type, count }
  const [counts, setCounts] = useState({});
  const typesRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const cat = categories.find((c) => c.key === catKey) ?? categories[0];
  const isAreaType = cat.kind === "areaType";
  const areas = isAreaType ? cat.areas.filter((a) => has(a, areaQuery)) : [];
  const types = cat.types.filter((t) => has(t, typeQuery));
  const showTypeSearch = cat.types.length > 6; // kategori pendek tidak perlu pencarian

  const entries = Object.entries(counts);
  const total = entries.reduce((s, [, e]) => s + e.count, 0);
  const catTotal = (c) =>
    entries
      .filter(([, e]) => e.category === c.label)
      .reduce((s, [, e]) => s + e.count, 0);
  const areaTotal = (a) =>
    entries
      .filter(([, e]) => e.category === cat.label && e.area === a)
      .reduce((s, [, e]) => s + e.count, 0);
  const countOf = (a, type) => counts[keyOf(cat, a, type)]?.count ?? 0;

  const handleBack = () => {
    // konfirmasi kalau sudah ada defect yang diisi
    if (
      entries.length > 0 &&
      !window.confirm("Data defect belum disubmit. Yakin mau kembali?")
    ) {
      return;
    }
    onBack?.();
  };

  // setelah area dipilih, geser layar ke daftar defect type
  useEffect(() => {
    if (area)
      typesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [area]);

  const change = (a, type, delta) =>
    setCounts((prev) => {
      const key = keyOf(cat, a, type);
      const next = Math.max(0, (prev[key]?.count ?? 0) + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[key];
      else copy[key] = { category: cat.label, area: a, type, count: next };
      return copy;
    });

  // isi jumlah langsung dengan angka
  const setCount = (a, type, raw) =>
    setCounts((prev) => {
      const key = keyOf(cat, a, type);
      const n = Math.min(9999, Number(String(raw).replace(/\D/g, "")) || 0);
      const copy = { ...prev };
      if (n === 0) delete copy[key];
      else copy[key] = { category: cat.label, area: a, type, count: n };
      return copy;
    });

  const removeEntry = (key) =>
    setCounts((prev) => {
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });

  const selectCategory = (key) => {
    setCatKey(key);
    setArea(null);
    setAreaQuery("");
    setTypeQuery("");
  };

  const handleSubmit = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await onSubmit?.({
        ...job,
        defects: Object.values(counts).map(
          ({ category, area: a, type, count }) => ({
            category,
            area: a,
            type,
            count,
          }),
        ),
      });
    } catch (e) {
      setBusy(false); // supaya tombol bisa diklik lagi
      const msg = e?.message || "";
      setError(
        /sudah pernah diinput/i.test(msg)
          ? "This hour slot has already been submitted for this line today. Please choose another hour or edit the existing entry in All Data."
          : msg || "Failed to submit. Please try again.",
      );
    }
  };

  const renderTypes = (forArea) =>
    types.length === 0 ? (
      <p className="qd-empty">No defect type found.</p>
    ) : (
      <ul className={`qd-list ${forArea === null ? "compact" : ""}`}>
        {types.map((t) => {
          const n = countOf(forArea, t);
          return (
            <li key={t} className={`qd-item ${n > 0 ? "has" : ""}`}>
              <span className="qd-area">{t}</span>
              <div className="qd-step">
                <button
                  type="button"
                  aria-label={`Kurangi ${t}`}
                  disabled={n === 0}
                  onClick={() => change(forArea, t, -1)}
                >
                  −
                </button>
                <input
                  className="qd-num"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  aria-label={`Jumlah ${t}`}
                  value={n === 0 ? "" : n}
                  placeholder="0"
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setCount(forArea, t, e.target.value)}
                />
                <button
                  type="button"
                  aria-label={`Tambah ${t}`}
                  onClick={() => change(forArea, t, 1)}
                >
                  +
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    );

  return (
    <main className="qd">
      <StatusBar />

      <div className="qd-frame">
        <header className="qd-head">
          <div className="qd-heading">
            <h1 className="qd-title">New QC Check {sectionLabel}</h1>
          </div>
        </header>

        <div className="qd-main">
          <p className="qd-job">
            <span className="b">{job.buyer} -</span>{" "}
            <span className="o">{job.style}</span>{" "}
            <span className="b">{job.color} .</span>{" "}
            <span className="o">{job.inspect} PCS</span>
            {job.line && (
              <>
                {" "}
                <span className="b">LN {lineLabel(job.line)}</span>
              </>
            )}
          </p>
          {job.hour != null && (
            <p className="qd-hour">Jam {hourLabel(job.hour)}</p>
          )}
          {job.washingType && (
            <p className="qd-hour">
              {job.washingType === "BULK" ? "Bulk" : "Repair"} · Handfeel{" "}
              {job.handfeel} · Grade {job.grade}
            </p>
          )}

          {/* Kategori (turun ke baris berikutnya, tanpa geser samping) */}
          <div className="qd-tabs" role="group" aria-label="Kategori">
            {categories.map((c) => {
              const n = catTotal(c);
              return (
                <button
                  key={c.key}
                  type="button"
                  className={`qd-tab ${cat.key === c.key ? "active" : ""}`}
                  aria-pressed={cat.key === c.key}
                  onClick={() => selectCategory(c.key)}
                >
                  {c.label}
                  {n > 0 && <span className="qd-badge">{n}</span>}
                </button>
              );
            })}
          </div>

          {isAreaType ? (
            <>
              <p className="qd-sub">1. Pilih Defect Area</p>
              {area ? (
                <div className="qd-picked-bar">
                  <span>{area}</span>
                  <button type="button" onClick={() => setArea(null)}>
                    Ganti area
                  </button>
                </div>
              ) : (
                <>
                  <SearchBox
                    value={areaQuery}
                    onChange={setAreaQuery}
                    placeholder="Cari defect area…"
                  />
                  {areas.length === 0 ? (
                    <p className="qd-empty">No defect areas found.</p>
                  ) : (
                    <div
                      className="qd-areas"
                      role="group"
                      aria-label="Defect area"
                    >
                      {areas.map((a) => {
                        const n = areaTotal(a);
                        return (
                          <button
                            key={a}
                            type="button"
                            className={`qd-area-chip ${n > 0 ? "has" : ""}`}
                            onClick={() => {
                              setArea(a);
                              setAreaQuery("");
                            }}
                          >
                            <span>{a}</span>
                            {n > 0 && <em>{n}</em>}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              <p className="qd-sub" ref={typesRef}>
                2. Hitung Defect Type
              </p>
              {area ? (
                <>
                  {showTypeSearch && (
                    <SearchBox
                      value={typeQuery}
                      onChange={setTypeQuery}
                      placeholder="Cari defect type…"
                    />
                  )}
                  {renderTypes(area)}
                </>
              ) : (
                <p className="qd-empty">Please select a defect area first.</p>
              )}
            </>
          ) : (
            <>
              <p className="qd-sub">Count Defect Types</p>
              {showTypeSearch && (
                <SearchBox
                  value={typeQuery}
                  onChange={setTypeQuery}
                  placeholder="Find defect type…"
                />
              )}
              {renderTypes(null)}
            </>
          )}

          {/* Ringkasan yang sudah dicatat */}
          {entries.length > 0 && (
            <section className="qd-recorded">
              <p className="qd-sub">Already recorded ({total})</p>
              <ul>
                {entries.map(([key, e]) => (
                  <li key={key}>
                    <span>
                      <b>{e.category}</b>
                      {e.area ? ` · ${e.area}` : ""} · {e.type}
                    </span>
                    <strong>×{e.count}</strong>
                    <button
                      type="button"
                      aria-label="Delete"
                      onClick={() => removeEntry(key)}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <footer className="qd-foot">
            {error && <p role="alert">{error}</p>}
            <button
              type="button"
              className="qd-submit"
              disabled={busy}
              onClick={handleSubmit}
            >
              {busy
                ? "Submitting…"
                : `Submit${total > 0 ? ` (${total} defect)` : ""}`}
            </button>
            <button
              type="button"
              className="qd-back"
              disabled={busy}
              onClick={handleBack}
            >
              Back
            </button>
          </footer>
        </div>

      </div>
    </main>
  );
}