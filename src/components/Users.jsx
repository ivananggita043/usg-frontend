
import { useCallback, useEffect, useMemo, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import PageMenu from "./PageMenu.jsx";
import UserForm from "./UserForm.jsx";
import { fetchUsers, fetchLines } from "../api/users.js";
import { SECTIONS } from "../config/sections.js";
import "./DashboardUser.css";
import "./Users.css";
import "./AdminTheme.css";
import { genieOrigin } from "./useGenie.js";

const sectionLabel = (s) => SECTIONS[s]?.label ?? s ?? "";

function subtitle(u, lineName) {
  if (u.role === "super_admin") return "Super Admin";
  if (u.role === "admin") return `Admin · ${sectionLabel(u.section)}`;

  const names = u.lineIds.map((id) => lineName[id]).filter(Boolean);

  return `QC · ${sectionLabel(u.section)}${names.length ? ` · ${names.join(", ")}` : ""
    }`;
}

export default function Users({ isSuper, mySection, meId }) {
  const [users, setUsers] = useState(null);
  const [lines, setLines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [form, setForm] = useState(null);
  const [toast, setToast] = useState("");
  const [leaving, setLeaving] = useState(false);

  const calm = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Add User grows from the button; editing opens as a slide/modal.
  const openForm = (f, fromButton = false) => {
    const o = genieOrigin();

    setForm({
      ...f,
      grow: fromButton && o ? { x: o.x, y: o.y } : null,
    });
  };

  const closeForm = (after) => {
    if (leaving) return;

    if (calm()) {
      setForm(null);
      after?.();
      return;
    }

    setLeaving(true);

    setTimeout(() => {
      setForm(null);
      setLeaving(false);
      after?.();
    }, 240);
  };

  const load = useCallback(async (signal) => {
    setLoading(true);
    setError("");

    try {
      const [u, l] = await Promise.all([
        fetchUsers(signal),
        fetchLines(signal).catch(() => []),
      ]);

      setUsers(u);
      setLines(l);
    } catch (e) {
      if (e?.name !== "AbortError") {
        setError(e?.message || "Cannot load user data.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const c = new AbortController();

    load(c.signal);

    return () => c.abort();
  }, [load]);

  useEffect(() => {
    if (!toast) return;

    const t = setTimeout(() => setToast(""), 4000);

    return () => clearTimeout(t);
  }, [toast]);

  const lineName = useMemo(
    () => Object.fromEntries(lines.map((l) => [l.id, l.name])),
    [lines],
  );

  const counts = useMemo(() => {
    const all = users ?? [];
    const act = all.filter((u) => u.active);

    return {
      all: all.length,
      super: act.filter((u) => u.role === "super_admin").length,
      admin: act.filter((u) => u.role === "admin").length,
      qc: act.filter((u) => u.role === "user").length,
      inactive: all.filter((u) => !u.active).length,
    };
  }, [users]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();

    return (users ?? [])
      .filter((u) => {
        if (filter === "super" && !(u.active && u.role === "super_admin"))
          return false;

        if (filter === "admin" && !(u.active && u.role === "admin"))
          return false;

        if (filter === "qc" && !(u.active && u.role === "user"))
          return false;

        if (filter === "inactive" && u.active)
          return false;

        return (
          !q ||
          [u.nama, u.username, u.nik].some((v) =>
            (v ?? "").toLowerCase().includes(q),
          )
        );
      })
      .sort((a, b) => {
        // Keep the logged-in account at the top.
        if (a.id === meId) return -1;
        if (b.id === meId) return 1;

        return (a.nama || a.username).localeCompare(
          b.nama || b.username,
        );
      });
  }, [users, query, filter, meId]);

  // Determine who can manage each account.
  const canManage = (u) =>
    u.id !== meId &&
    (isSuper
      ? u.role !== "super_admin"
      : u.role === "user" && u.section === mySection);

  const CHIPS = [
    { key: "all", label: "ALL" },
    ...(isSuper
      ? [
        { key: "super", label: "SUPER ADMIN" },
        { key: "admin", label: "ADMIN" },
      ]
      : []),
    { key: "qc", label: "QC" },
    { key: "inactive", label: "INACTIVE" },
  ];

  return (
    <>
      <main
        className={`dash us-bg${form && !leaving ? " dim" : ""}`}
        inert={form ? "" : undefined}
      >
        <StatusBar />

        <div className="dash-inner us">
          <header className="dash-head us-header">
            <div className="us-heading">
              <div>
                <h1 className="dash-greeting">
                  <span className="code">Users</span>
                </h1>

                <p className="dash-area">
                  {isSuper
                    ? "Manage admins and QC users"
                    : "User Management"}
                </p>
              </div>
            </div>

            <div className="us-header-actions">
              <button
                type="button"
                className="us-refresh"
                onClick={() => load()}
                disabled={loading}
                aria-label="Reload user data"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20 11a8 8 0 1 0-2.3 5.7" />
                  <path d="M20 4v7h-7" />
                </svg>

                <span>{loading ? "Loading…" : "Reload"}</span>
              </button>

              <PageMenu active="users" />
            </div>
          </header>

          {toast && (
            <p className="us-toast" role="status">
              {toast}
            </p>
          )}

          <div className="us-toolbar">
            <label className="us-search">
              <svg
                width="21"
                height="21"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-4-4" />
              </svg>

              <input
                type="search"
                placeholder="Search by name, username, or NIK..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search users"
              />

              {query && (
                <button
                  type="button"
                  className="us-clear"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                >
                  ×
                </button>
              )}
            </label>
          </div>

          <div className="us-chips" role="tablist" aria-label="Filter users">
            {CHIPS.map((c) => (
              <button
                key={c.key}
                type="button"
                role="tab"
                aria-selected={filter === c.key}
                className={filter === c.key ? "on" : ""}
                onClick={() => setFilter(c.key)}
              >
                {c.label}
                <span className="n">{counts[c.key]}</span>
              </button>
            ))}
          </div>

          <div className="us-actions">
            <span className="us-result-count">
              {shown.length} {shown.length === 1 ? "user" : "users"} found
            </span>

            <button
              type="button"
              className="us-add"
              onClick={() => openForm({ mode: "create", target: null }, true)}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>

              Add User
            </button>
          </div>

          {loading && !users && (
            <ul className="us-list" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <li key={i} className="us-skel">
                  <span />
                  <div>
                    <i />
                    <i />
                  </div>
                </li>
              ))}
            </ul>
          )}

          {error && (
            <div className="us-banner" role="alert">
              <p>{error}</p>

              <button type="button" onClick={() => load()}>
                Try Again
              </button>
            </div>
          )}

          {users && (
            <ul className="us-list">
              {shown.length === 0 && (
                <li className="us-empty">No matching users found.</li>
              )}

              {shown.map((u) => {
                const manage = canManage(u);

                return (
                  <li key={u.id}>
                    <button
                      type="button"
                      className="us-row"
                      disabled={!manage}
                      onClick={() => openForm({ mode: "edit", target: u })}
                    >
                      <span className="us-av" aria-hidden="true">
                        {(u.nama || u.username || "?").trim().charAt(0)}
                      </span>

                      <span className="us-info">
                        <strong>
                          {u.nama || u.username}
                          {u.id === meId && <em> (You)</em>}
                        </strong>

                        <span className="us-sub">
                          {subtitle(u, lineName)}
                        </span>

                        <span className="us-uname">@{u.username}</span>
                      </span>

                      <span className={`us-badge ${u.active ? "on" : "off"}`}>
                        {u.active ? "Active" : "Inactive"}
                      </span>

                      {manage && (
                        <span className="us-chev" aria-hidden="true">
                          ›
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </main>

      {form && (
        <div
          className={`us-layer ${form.mode === "edit"
              ? "modal"
              : form.grow
                ? "grow"
                : "slide"
            }${leaving ? " out" : ""}`}
          style={
            form.grow
              ? { transformOrigin: `${form.grow.x}px ${form.grow.y}px` }
              : undefined
          }
        >
          <UserForm
            mode={form.mode}
            target={form.target}
            isSuper={isSuper}
            mySection={mySection}
            lines={lines}
            onBack={() => closeForm()}
            onDone={(msg) =>
              closeForm(() => {
                setToast(msg);
                load();
              })
            }
          />
        </div>
      )}
    </>
  );
}
