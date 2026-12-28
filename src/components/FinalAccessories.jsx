import { useEffect, useMemo, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import { fetchFinalAccessories } from "../api/finalLookup";
import "./FinalInspection.css";
import "./FinalAccessories.css";

const ORDER = ["LABEL", "TRIM", "LIN", "PACKING"];

// initial = { [accessoryId]: "V" | "X" }
export default function FinalAccessories({ initial, onBack, onNext, fetchList = fetchFinalAccessories }) {
    const [list, setList] = useState({ items: [], loading: true, error: "" });
    const [acc, setAcc] = useState(() => initial ?? {});
    const [tick, setTick] = useState(0);

    useEffect(() => {
        const ctrl = new AbortController();
        setList((p) => ({ ...p, loading: true, error: "" }));
        fetchList(ctrl.signal)
            .then((items) => setList({ items, loading: false, error: "" }))
            .catch((e) => {
                if (e?.name === "AbortError") return;
                setList({ items: [], loading: false, error: e?.message || "Failed to load accessories." });
            });
        return () => ctrl.abort();
    }, [tick]);

    const groups = useMemo(() => {
        const m = new Map();
        list.items.forEach((a) => {
            if (!m.has(a.category)) m.set(a.category, []);
            m.get(a.category).push(a);
        });
        const rank = (k) => (ORDER.indexOf(k) < 0 ? 99 : ORDER.indexOf(k));
        return [...m.keys()]
            .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
            .map((category) => ({ category, items: m.get(category) }));
    }, [list.items]);

    // Ketuk lagi pilihan yang sama = kosongkan
    const mark = (id, status) =>
        setAcc((p) => {
            const n = { ...p };
            if (n[id] === status) delete n[id];
            else n[id] = status;
            return n;
        });

    const total = list.items.length;
    const checked = list.items.filter((a) => acc[a.id]).length;
    const failed = list.items.filter((a) => acc[a.id] === "X").length;

    const next = () => {
        const ids = new Set(list.items.map((a) => a.id));
        onNext?.(Object.fromEntries(Object.entries(acc).filter(([id]) => ids.has(id))));
    };

    return (
        <main className="fi">
            <StatusBar />

            <div className="fi-inner">
                <header className="dash-head fi-head">
                    <div>
                        <h1 className="dash-greeting">Final Inspection</h1>
                        <p className="dash-area">PRE & FINAL QUALITY CONTROL</p>
                    </div>
                </header>

                <div className="fi-body">
                    <section className="fi-card" aria-labelledby="fa-title">
                        <h2 id="fa-title" className="fi-h">Accessories</h2>
                        <p className="fa-legend">
                            <b>V</b> = OK · <b>X</b> = not OK. Tap again to clear. Items you leave empty are not saved.
                        </p>

                        {list.loading && <p className="fi-hint" role="status">Loading accessories…</p>}

                        {list.error && (
                            <p className="fi-hint warn" role="alert">
                                {list.error}{" "}
                                <button type="button" className="fi-link" onClick={() => setTick((t) => t + 1)}>
                                    Retry
                                </button>
                            </p>
                        )}

                        {!list.loading && !list.error && total === 0 && (
                            <p className="fi-hint">No accessories found.</p>
                        )}

                        {total > 0 && (
                            <p className="fa-count" role="status">
                                <span>{checked} of {total} checked</span>
                                {failed > 0 && <span className="bad">{failed} marked X</span>}
                            </p>
                        )}

                        <div className="fa-groups">
                            {groups.map((g) => (
                                <div key={g.category} className="fa-group">
                                    <h3 className="fa-band">{g.category}</h3>
                                    <ul className="fa-list">
                                        {g.items.map((a, i) => (
                                            <li key={a.id} className="fa-item">
                                                <span className="fa-no" aria-hidden="true">{i + 1}</span>
                                                <span className="fa-name">{a.name}</span>
                                                <div className="fa-choice" role="group" aria-label={a.name}>
                                                    {["V", "X"].map((s) => (
                                                        <button
                                                            key={s}
                                                            type="button"
                                                            className={`fa-c ${s.toLowerCase()}${acc[a.id] === s ? " on" : ""}`}
                                                            aria-pressed={acc[a.id] === s}
                                                            aria-label={`${a.name}: ${s === "V" ? "OK" : "not OK"} (${s})`}
                                                            onClick={() => mark(a.id, s)}
                                                        >
                                                            {s}
                                                        </button>
                                                    ))}
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    </section>

                    <div className="fi-actions">
                        <button type="button" className="fi-btn" onClick={onBack}>
                            Back
                        </button>
                        <button type="button" className="fi-btn primary" onClick={next} disabled={list.loading}>
                            Next
                        </button>
                    </div>
                </div>
            </div>
        </main>
    );
}