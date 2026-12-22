
import { useMemo, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import {
  createUser,
  updateUser,
  setUserActive,
  deleteUser,
  fetchUser,
  fetchLines,
} from "../api/users.js";
import { SECTIONS } from "../config/sections.js";
import "./DashboardUser.css";
import "./Users.css";

const SECTION_KEYS = Object.keys(SECTIONS);

export default function UserForm({
  mode,
  target,
  isSuper,
  mySection,
  lines,
  onBack,
  onDone,
}) {
  const isEdit = mode === "edit";

  const [f, setF] = useState(() =>
    isEdit
      ? {
        nama: target.nama,
        username: target.username,
        nik: target.nik,
        role: target.role,
        section: target.section ?? "",
        lineIds: [...target.lineIds],
        password: "",
      }
      : {
        nama: "",
        username: "",
        nik: "",
        role: "user",
        section: isSuper ? "" : mySection,
        lineIds: [],
        password: "",
      },
  );

  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [lineList, setLineList] = useState(lines);
  const [live, setLive] = useState(target);
  const [refreshing, setRefreshing] = useState(false);

  const set = (k, v) =>
    setF((p) => ({
      ...p,
      [k]: k === "nik" ? String(v ?? "").toUpperCase() : v,
    }));

  // Admin biasa: role dan section terkunci.
  const roleLocked = !isSuper;
  const isQc = f.role === "user";
  const section = isSuper ? f.section : mySection;

  const sectionLines = useMemo(
    () => lineList.filter((l) => l.active && l.section === section),
    [lineList, section],
  );

  const selectedLines = sectionLines.filter((l) =>
    f.lineIds.includes(l.id),
  );

  const extraLines = f.lineIds.length > 1;

  const validate = () => {
    if (!f.nama.trim()) return "Name is required.";
    if (!f.username.trim()) return "Username is required.";
    if (/\s/.test(f.username))
      return "Username cannot contain spaces.";
    if (!f.password) return "Password is required.";
    if (f.password.length < 6)
      return "Password must be at least 6 characters long.";
    if (!section) return "Please select a section.";
    if (isQc && f.lineIds.length === 0)
      return "Please select a line for the QC account.";
  };

  const run = async (action, doneMessage) => {
    setBusy(true);
    setError("");
    setInfo("");

    try {
      await action();
      onDone(doneMessage);
    } catch (e) {
      setError(e?.message || "An error occurred. Please try again.");
      setBusy(false);
    }
  };

  // Memuat ulang data user dan daftar line dari server.
  const refresh = async () => {
    setRefreshing(true);
    setError("");
    setInfo("");

    try {
      const [fresh, ls] = await Promise.all([
        isEdit ? fetchUser(target.id) : Promise.resolve(null),
        fetchLines().catch(() => null),
      ]);

      if (ls) setLineList(ls);

      if (fresh) {
        setLive(fresh);
        setF({
          nama: fresh.nama,
          username: fresh.username,
          nik: fresh.nik,
          role: fresh.role,
          section: fresh.section ?? "",
          lineIds: [...fresh.lineIds],
          password: "",
        });
      }

      setInfo(isEdit ? "User data refreshed." : "Line list refreshed.");
    } catch (e) {
      setError(
        e?.message ||
        "An error occurred while refreshing. Please try again.",
      );
    } finally {
      setRefreshing(false);
    }
  };

  const save = (e) => {
    e.preventDefault();

    const msg = validate();

    if (msg) {
      setInfo("");
      return setError(msg);
    }

    const payload = { ...f, section };

    run(
      () =>
        isEdit
          ? updateUser(target.id, payload)
          : createUser(payload),
      isEdit ? "Changes saved." : "New user added.",
    );
  };

  return (
    <main className="dash">
      <StatusBar />

      <form className="dash-inner us uf" onSubmit={save} noValidate>

        <div style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "17px"
        }}>
          <span style={{
            fontSize: "19px",
            fontWeight: "700",
            color: "#222"
          }}>
            {isEdit ? "Edit User" : "Add User"}
          </span>

          <button
            type="button"
            className="us-close"
            aria-label="Cancel and close"
            onClick={onBack}
            disabled={busy}
          >
            ×
          </button>
        </div>
        {/* NOTIFICATIONS */}
        {error && (
          <p className="uf-error" role="alert">
            {error}
          </p>
        )}

        {info && (
          <p className="uf-info" role="status">
            {info}
          </p>
        )}

        {/* NAME */}
        <label className="uf-field">
          <span>Name</span>
          <input
            value={f.nama}
            onChange={(e) => set("nama", e.target.value)}
            autoComplete="off"
          />
        </label>

        {/* USERNAME */}
        <label className="uf-field">
          <span>Username</span>
          <input
            value={f.username}
            maxLength={10}
            onChange={(e) => set("username", e.target.value)}
            autoCapitalize="characters"
            autoComplete="off"
          />
          <p className="uf-hint">
            Maximum 10 characters, no spaces.
          </p>
        </label>

        {/* NIK */}
        <label className="uf-field">
          <span>NIK</span>
          <input
            value={f.nik ?? ""}
            maxLength={30}
            autoComplete="off"
            onChange={(e) => set("nik", e.target.value)}
          />
        </label>

        {/* ROLE */}
        <div className="uf-field">
          <span>Role</span>

          {roleLocked ? (
            <p className="uf-fixed">
              QC (Manage QC accounts only)
            </p>
          ) : (
            <div
              className="uf-seg"
              role="radiogroup"
              aria-label="Role"
            >
              {[
                { key: "user", label: "QC" },
                { key: "admin", label: "Admin" },
              ].map((r) => (
                <button
                  key={r.key}
                  type="button"
                  role="radio"
                  aria-checked={f.role === r.key}
                  className={f.role === r.key ? "on" : ""}
                  onClick={() =>
                    setF((p) => ({
                      ...p,
                      role: r.key,
                      lineIds: [],
                    }))
                  }
                >
                  {r.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* SECTION */}
        <div className="uf-field">
          <span>Section</span>

          {isSuper ? (
            <div className="uf-select">
              <select
                value={f.section}
                onChange={(e) =>
                  setF((p) => ({
                    ...p,
                    section: e.target.value,
                    lineIds: [],
                  }))
                }
              >
                <option value="">Select section</option>

                {SECTION_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {SECTIONS[k].label}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <p className="uf-fixed">
              {SECTIONS[mySection]?.label ?? mySection}
            </p>
          )}
        </div>

        {/* LINE */}
        {isQc && (
          <div className="uf-field">
            <span>Line</span>

            {!section ? (
              <p className="uf-dd-off">
                Select a section first
              </p>
            ) : sectionLines.length === 0 ? (
              <p className="uf-hint">
                There are no active lines in this section, or the
                list of lines failed to load.
                Try refreshing the line list.
              </p>
            ) : (
              <>
                <div className="uf-select">
                  <select
                    value={
                      f.lineIds.find((id) =>
                        sectionLines.some((l) => l.id === id),
                      ) ?? ""
                    }
                    onChange={(e) =>
                      set(
                        "lineIds",
                        e.target.value ? [e.target.value] : [],
                      )
                    }
                  >
                    <option value="">Select line</option>

                    {sectionLines.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>

                {extraLines && (
                  <p className="uf-hint">
                    This account was assigned several lines before.
                    Saving keeps only the line selected above.
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {/* PASSWORD */}
        <div className="uf-field">
          <span>Password</span>

          <div className="uf-pass">
            <input
              type={showPass ? "text" : "password"}
              value={f.password}
              onChange={(e) => set("password", e.target.value)}
              autoComplete="new-password"
              aria-label="Password"
            />

            <button
              type="button"
              onClick={() => setShowPass((s) => !s)}
            >
              {showPass ? "Hide" : "Show"}
            </button>
          </div>

          <p className="uf-hint">
            {isEdit
              ? "Required when saving. Enter a new password for this account."
              : "Minimum 6 characters."}
          </p>
        </div>

        {/* SAVE */}
        <button
          type="submit"
          className="uf-save"
          disabled={busy || refreshing}
        >
          {busy
            ? "Processing…"
            : isEdit
              ? "Save Changes"
              : "Add User"}
        </button>

        {/* ACCOUNT STATUS */}
        {isEdit && (
          <>
            <button
              type="button"
              className="uf-secondary"
              disabled={busy || refreshing}
              onClick={() =>
                run(
                  () => setUserActive(target.id, !live.active),
                  live.active
                    ? "Account deactivated."
                    : "Account activated.",
                )
              }
            >
              {live.active
                ? "Deactivate Account"
                : "Activate Account"}
            </button>

            {/* DELETE USER */}
            <div className="uf-delete-card">
              {!confirmDelete ? (
                <>
                  <div className="uf-delete-heading">
                    <strong>Delete User</strong>
                    <span>
                      Permanently remove this user account.
                    </span>
                  </div>

                  <button
                    type="button"
                    className="uf-danger"
                    disabled={busy || refreshing}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M3 6h18" />
                      <path d="M8 6V4h8v2" />
                      <path d="m19 6-1 14H6L5 6" />
                      <path d="M10 11v5M14 11v5" />
                    </svg>
                    Delete User
                  </button>
                </>
              ) : (
                <div
                  className="uf-confirm"
                  role="alertdialog"
                  aria-label="Confirm delete user"
                >
                  <p>
                    Delete{" "}
                    <strong>
                      {live.nama || live.username}
                    </strong>
                    ? This action cannot be undone.
                  </p>

                  <div>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      disabled={busy}
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      className="yes"
                      disabled={busy}
                      onClick={() =>
                        run(
                          () => deleteUser(target.id),
                          "User deleted.",
                        )
                      }
                    >
                      Yes, delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </form>
    </main>
  );
}
