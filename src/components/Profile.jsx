import { useContext, useEffect, useState } from "react";
import StatusBar from "./StatusBar.jsx";
import MenuDrawer from "./MenuDrawer.jsx";
import PageMenu, { NavContext } from "./PageMenu.jsx";
import { fetchMe } from "../api/users.js";
import "./DashboardUser.css";
import "./Profile.css";

const DETAILS = [
  { key: "nik", label: "NIK" },
  { key: "name", label: "Name" },
  { key: "process", label: "Process" },
  { key: "line", label: "Line" },
];

const MENU = [
  { key: "home", label: "HOME", icon: "home" },
  { key: "history", label: "HISTORY", icon: "history" },
  { key: "attendance", label: "ATTENDANCE", icon: "attendance" },
  { key: "profile", label: "PROFILE", icon: "profile" },
];

export default function Profile({
  user = {},
  onBack,
  onNavigate,
  onLogout,
}) {
  const nav = useContext(NavContext);
  const isAdmin = !!nav?.isAdmin; // admin memakai menu admin yang sama dengan halaman lain
  const active = user.status?.toLowerCase() === "active";

  const [nik, setNik] = useState(undefined);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const ac = new AbortController();

    fetchMe(ac.signal)
      .then((me) => setNik(me?.nik || ""))
      .catch((e) => {
        if (e.name !== "AbortError") setNik("");
      });

    return () => ac.abort();
  }, []);

  // useEffect(() => {
  //   if (!menuOpen) return;

  //   const handleEscape = (e) => {
  //     if (e.key === "Escape") setMenuOpen(false);
  //   };

  //   window.addEventListener("keydown", handleEscape);
  //   return () => window.removeEventListener("keydown", handleEscape);
  // }, [menuOpen]);

  const data = {
    ...user,
    nik: nik === undefined ? "Loading..." : nik || user.nik || "-",
  };

  const isQc = data.role === "QC Line";
  const details = DETAILS.filter(
    (d) => d.key !== "line" || isQc
  );

  const handleNavigate = (key) => {
    setMenuOpen(false);

    if (key === "home" && !onNavigate) {
      onBack?.();
      return;
    }

    onNavigate?.(key);
  };

  return (
    <main className="profile">
      <StatusBar />

      <div className="pf-container">
        <header className="pf-head">
          <div className="pf-heading">
            <span className="pf-eyebrow">ACCOUNT INFORMATION</span>
            <h1 className="pf-title">My Profile</h1>
            <p className="pf-subtitle">
              Your personal and work information
            </p>
          </div>

          {isAdmin ? (
            <PageMenu active="profile" />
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

        <div className="pf-body">
          <section className="pf-hero">
            <div className="pf-avatar" aria-hidden="true">
              <svg
                width="48"
                height="48"
                viewBox="0 0 48 48"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              >
                <circle cx="24" cy="16" r="8" />
                <path d="M8 42c1-9 7-14 16-14s15 5 16 14" />
              </svg>
            </div>

            <div className="pf-id">
              <p className="pf-code">{data.code || "-"}</p>
              <p className="pf-role">{data.role || "-"}</p>

              <span className={`pf-status ${active ? "on" : "off"}`}>
                <i aria-hidden="true" />
                {data.status || "-"}
              </span>
            </div>
          </section>

          <section className="pf-card">
            <div className="pf-card-heading">
              <div>
                <span className="pf-card-kicker">PROFILE DETAILS</span>
                <h2>Personal Information</h2>
              </div>
            </div>

            <dl>
              {details.map((d) => (
                <div key={d.key} className="pf-row">
                  <dt>{d.label}</dt>
                  <dd>{data[d.key] || "-"}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
      {!isAdmin && (
        <MenuDrawer
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          user={user}
          items={MENU}
          active="profile"
          onSelect={handleNavigate}
          onLogout={onLogout}
        />
      )}
    </main>
  );
}