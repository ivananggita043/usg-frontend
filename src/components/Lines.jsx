
import { useCallback, useContext, useEffect, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import PageMenu, { NavContext } from "./PageMenu.jsx";
import MenuDrawer from "./MenuDrawer.jsx";

import {
  fetchSectionLines,
  createLine,
  renameLine,
  setLineActive,
} from "../api/lines.js";

import "./DashboardUser.css";
import "./Users.css";
import "./Lines.css";
import "./AdminTheme.css";

/* ========================================
   USER MENU
======================================== */

const MENU = [
  { key: "home", label: "Dashboard" },
  { key: "history", label: "Inspection History" },
  { key: "attendance", label: "Attendance" },
  { key: "profile", label: "Profile" },
];

/* ========================================
   ERROR MESSAGE
======================================== */

const friendly = (e) => {
  const m = e?.message || "";

  if (/sudah digunakan/i.test(m)) {
    return "A line with this name already exists.";
  }

  return m || "Something went wrong. Please try again.";
};

/* ========================================
   LINES
======================================== */

export default function Lines({
  section = "sewing",
  user,
  onBack,
  onNavigate,
  onLogout,
}) {
  const nav = useContext(NavContext);

  const currentUser = user ?? nav?.user ?? {};

  const isAdmin = !!(nav?.isAdmin || nav?.isSuper);

  const navigate = onNavigate ?? nav?.onNavigate;
  const logout = onLogout ?? nav?.onLogout;

  const [menuOpen, setMenuOpen] = useState(false);

  const [lines, setLines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [name, setName] = useState("");

  const [editId, setEditId] = useState(null);
  const [editName, setEditName] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  /* ========================================
     LOAD LINES
  ======================================== */

  const load = useCallback(() => {
    setLoading(true);
    setLoadError("");

    fetchSectionLines(section)
      .then((data) => {
        setLines(data);
      })
      .catch((e) => {
        setLoadError(e?.message || "Failed to load lines.");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [section]);

  useEffect(() => {
    load();
  }, [load]);

  /* ========================================
     TOAST
  ======================================== */

  useEffect(() => {
    if (!toast) return;

    const t = setTimeout(() => {
      setToast("");
    }, 2500);

    return () => clearTimeout(t);
  }, [toast]);

  /* ========================================
     USER NAVIGATION
  ======================================== */

  const handleNavigate = (key) => {
    setMenuOpen(false);
    navigate?.(key);
  };

  /* ========================================
     COMMON ACTION
  ======================================== */

  const run = async (job, okMsg) => {
    setBusy(true);
    setError("");

    try {
      await job();

      setToast(okMsg);
      load();

      return true;
    } catch (e) {
      setError(friendly(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  /* ========================================
     ADD LINE
  ======================================== */

  const add = async (e) => {
    e.preventDefault();

    const n = name.trim();

    if (!n) {
      setError("Please enter a line name.");
      return;
    }

    const success = await run(
      () => createLine(n, section),
      `Line "${n}" added.`
    );

    if (success) {
      setName("");
    }
  };

  /* ========================================
     RENAME LINE
  ======================================== */

  const saveEdit = async (l) => {
    const n = editName.trim();

    if (!n) {
      setError("Line name cannot be empty.");
      return;
    }

    if (n === l.name) {
      setEditId(null);
      return;
    }

    const success = await run(
      () => renameLine(l.id, n, section),
      "Line renamed."
    );

    if (success) {
      setEditId(null);
      setEditName("");
    }
  };

  /* ========================================
     ACTIVATE / DEACTIVATE
  ======================================== */

  const toggle = (l) => {
    return run(
      () => setLineActive(l.id, !l.active),
      l.active
        ? `Line "${l.name}" deactivated.`
        : `Line "${l.name}" activated.`
    );
  };

  /* ========================================
     RENDER
  ======================================== */

  return (
    <main className="dash us-bg">
      <StatusBar />

      <div className="dash-inner us">

        {/* HEADER */}

        <header className="dash-head">
          <div>
            <h1 className="dash-greeting">Lines</h1>

            <p className="dash-area">
              {currentUser?.area ?? section.toUpperCase()}
            </p>
          </div>

          {isAdmin ? (
            <PageMenu active="lines" />
          ) : (
            <button
              type="button"
              className="burger"
              aria-label="Open menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <span />
              <span />
              <span />
            </button>
          )}
        </header>

        {/* USER MENU DRAWER */}

        {!isAdmin && (
          <MenuDrawer
            open={menuOpen}
            onClose={() => setMenuOpen(false)}
            user={currentUser}
            items={MENU}
            active="lines"
            onSelect={handleNavigate}
            onLogout={logout}
          />
        )}

        {/* TOAST */}

        {toast && (
          <p className="us-toast" role="status">
            {toast}
          </p>
        )}

        {/* ADD LINE */}

        <form className="ln-add" onSubmit={add}>
          <label htmlFor="ln-name">
            Add new line
          </label>

          <div className="ln-add-row">
            <input
              id="ln-name"
              value={name}
              maxLength={30}
              placeholder="e.g. Line 7"
              disabled={busy}
              onChange={(e) => {
                setName(e.target.value);
                setError("");
              }}
            />

            <button
              type="submit"
              disabled={busy}
            >
              {busy ? "Please wait..." : "Add"}
            </button>
          </div>
        </form>

        {/* ACTION ERROR */}

        {error && (
          <p className="ln-error" role="alert">
            {error}
          </p>
        )}

        {/* LOAD ERROR */}

        {loadError ? (
          <div className="us-banner" role="alert">
            <p>{loadError}</p>

            <button
              type="button"
              onClick={load}
              disabled={loading}
            >
              Retry
            </button>
          </div>
        ) : (

          /* LINE LIST */

          <ul className="us-list">

            {loading && (
              <li className="us-empty">
                Loading lines...
              </li>
            )}

            {!loading && lines.length === 0 && (
              <li className="us-empty">
                No lines yet. Add the first one above.
              </li>
            )}

            {!loading && lines.map((l) => (
              <li
                key={l.id}
                className={`ln-row${l.active ? "" : " off"}`}
              >

                {editId === l.id ? (

                  /* EDIT MODE */

                  <div className="ln-edit">
                    <input
                      value={editName}
                      maxLength={30}
                      autoFocus
                      aria-label="Line name"
                      disabled={busy}
                      onChange={(e) => {
                        setEditName(e.target.value);
                        setError("");
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          saveEdit(l);
                        }
                      }}
                    />

                    <button
                      type="button"
                      className="solid"
                      disabled={busy}
                      onClick={() => saveEdit(l)}
                    >
                      Save
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setEditId(null);
                        setEditName("");
                        setError("");
                      }}
                    >
                      Cancel
                    </button>
                  </div>

                ) : (

                  /* NORMAL MODE */

                  <>
                    <div className="ln-info">
                      <strong>{l.name}</strong>

                      <span
                        className={`us-badge ${l.active ? "on" : "off"
                          }`}
                      >
                        {l.active ? "Active" : "Inactive"}
                      </span>
                    </div>

                    <div className="ln-actions">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setEditId(l.id);
                          setEditName(l.name);
                          setError("");
                        }}
                      >
                        Rename
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => toggle(l)}
                      >
                        {l.active ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </>

                )}
              </li>
            ))}

          </ul>
        )}
      </div>
    </main>
  );
}
