import { useCallback, useEffect, useMemo, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import { listBuyers, addBuyer, renameBuyer, deleteBuyer } from "../api/buyersAdmin.js";
import "./DashboardUser.css";
import "./Users.css";
import "./Buyers.css";

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

function friendly(e) {
  const m = String(e?.message ?? "");
  if (/sudah (terdaftar|digunakan)/i.test(m)) return "This buyer name already exists.";
  if (/masih memiliki style|sudah digunakan.*tidak boleh/i.test(m))
    return "This buyer cannot be deleted because it already has styles.";
  if (/tidak ditemukan/i.test(m)) return "This buyer no longer exists. Please refresh the list.";
  return m || "Something went wrong. Please try again.";
}

export default function Buyers({ onBack }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [adding, setAdding] = useState(false);
  const [formErr, setFormErr] = useState("");
  const [query, setQuery] = useState("");

  const [editId, setEditId] = useState(null);
  const [editName, setEditName] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [rowErr, setRowErr] = useState("");
  const [confirm, setConfirm] = useState(null);
  const [toast, setToast] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setItems((await listBuyers()).sort(byName));
    } catch (e) {
      setError(friendly(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(""), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const exists = (n, exceptId) =>
    items.some((b) => b.id !== exceptId && b.name.toLowerCase() === n.trim().toLowerCase());

  const submit = async (e) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setFormErr("Enter a buyer name.");
    if (exists(n)) return setFormErr("This buyer name already exists.");
    setAdding(true);
    setFormErr("");
    try {
      const b = await addBuyer(n);
      setItems((l) => [...l, b].sort(byName));
      setName("");
      setToast(`"${b.name}" added.`);
    } catch (err) {
      setFormErr(friendly(err));
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (b) => {
    setEditId(b.id);
    setEditName(b.name);
    setRowErr("");
  };

  const saveEdit = async (b) => {
    const n = editName.trim();
    if (!n) return setRowErr("Enter a buyer name.");
    if (n === b.name) return setEditId(null);
    if (exists(n, b.id)) return setRowErr("This buyer name already exists.");
    setBusyId(b.id);
    setRowErr("");
    try {
      const u = await renameBuyer(b.id, n);
      setItems((l) => l.map((x) => (x.id === b.id ? u : x)).sort(byName));
      setEditId(null);
      setToast("Buyer renamed.");
    } catch (err) {
      setRowErr(friendly(err));
    } finally {
      setBusyId(null);
    }
  };

  const doDelete = async () => {
    const b = confirm;
    setBusyId(b.id);
    setRowErr("");
    try {
      await deleteBuyer(b.id);
      setItems((l) => l.filter((x) => x.id !== b.id));
      setToast(`"${b.name}" deleted.`);
      setConfirm(null);
    } catch (err) {
      setConfirm(null);
      setError("");
      setRowErr(`${b.name}: ${friendly(err)}`);
    } finally {
      setBusyId(null);
    }
  };

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter((b) => b.name.toLowerCase().includes(q)) : items;
  }, [items, query]);

  return (
    <main className="dash us-bg">
      <StatusBar />
      <div className="dash-inner us by">
        <header className="us-head">
          <button type="button" className="us-back" aria-label="Back" onClick={onBack}>
            ‹
          </button>
          <h1 className="us-title">Buyers</h1>
        </header>

        {toast && (
          <p className="us-toast" role="status">
            {toast}
          </p>
        )}

        <form className="by-add" onSubmit={submit} noValidate>
          <label className="by-label" htmlFor="by-name">
            Add new buyer
          </label>
          <div className="by-row">
            <input
              id="by-name"
              type="text"
              value={name}
              maxLength={100}
              placeholder="Enter buyer name"
              autoComplete="off"
              disabled={adding}
              onChange={(e) => {
                setName(e.target.value);
                setFormErr("");
              }}
            />
            <button type="submit" className="by-btn primary" disabled={adding}>
              {adding ? "Adding…" : "Add"}
            </button>
          </div>
          {formErr && (
            <p className="by-err" role="alert">
              {formErr}
            </p>
          )}
        </form>

        {items.length > 8 && (
          <input
            className="by-search"
            type="search"
            value={query}
            placeholder="Search buyer"
            aria-label="Search buyer"
            onChange={(e) => setQuery(e.target.value)}
          />
        )}

        <p className="by-count">
          {loading ? "Loading…" : `${items.length} buyer${items.length === 1 ? "" : "s"}`}
        </p>

        {rowErr && (
          <p className="by-err" role="alert">
            {rowErr}
          </p>
        )}

        {error ? (
          <div className="us-banner" role="alert">
            <p>{error}</p>
            <button type="button" onClick={load}>
              Retry
            </button>
          </div>
        ) : (
          <ul className="by-list" aria-busy={loading}>
            {!loading && shown.length === 0 && (
              <li className="us-empty">{items.length ? "No buyer matches your search." : "No buyers yet."}</li>
            )}
            {shown.map((b) => (
              <li key={b.id} className="by-item">
                {editId === b.id ? (
                  <>
                    <input
                      className="by-edit"
                      type="text"
                      value={editName}
                      maxLength={100}
                      autoFocus
                      aria-label="Buyer name"
                      onChange={(e) => {
                        setEditName(e.target.value);
                        setRowErr("");
                      }}
                      onKeyDown={(e) => e.key === "Enter" && saveEdit(b)}
                    />
                    <div className="by-actions">
                      <button type="button" className="by-btn primary" disabled={busyId === b.id} onClick={() => saveEdit(b)}>
                        Save
                      </button>
                      <button type="button" className="by-btn" onClick={() => setEditId(null)}>
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <strong className="by-name">{b.name}</strong>
                    <div className="by-actions">
                      <button type="button" className="by-btn" onClick={() => startEdit(b)}>
                        Rename
                      </button>
                      <button type="button" className="by-btn danger" onClick={() => setConfirm(b)}>
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {confirm && (
        <div className="by-overlay" onClick={() => setConfirm(null)}>
          <div
            className="by-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="by-del-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="by-del-title">Delete buyer?</h2>
            <p>
              “{confirm.name}” will be removed. A buyer that already has styles cannot be deleted.
            </p>
            <div className="by-modal-btns">
              <button type="button" className="by-btn" onClick={() => setConfirm(null)}>
                Cancel
              </button>
              <button type="button" className="by-btn danger-solid" disabled={busyId === confirm.id} onClick={doDelete}>
                {busyId === confirm.id ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}