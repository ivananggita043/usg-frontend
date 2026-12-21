import { createContext, useContext, useState } from "react";
import { createPortal } from "react-dom";
import MenuDrawer from "./MenuDrawer.jsx";
import { MENU_SUPER, menuAdminFor } from "../config/menus.js";
import "./DashboardUser.css";

// Data navigasi dari App.jsx (satu kali), dipakai semua halaman menu admin / super admin.
export const NavContext = createContext(null);
export const NavProvider = NavContext.Provider;

/**
 * Tombol hamburger + menu samping, sama seperti di halaman Statistik.
 * Pakai di dalam <header> halaman:  <PageMenu active="users" />
 * `active` = key menu halaman ini (home, history, stats, fcqa, users, buyers, attendance, performance, lines, reports, profile).
 */
export default function PageMenu({ active }) {
  const nav = useContext(NavContext);
  const [open, setOpen] = useState(false);
  if (!nav || !nav.isAdmin) return null;

  const items = nav.isSuper ? MENU_SUPER : menuAdminFor(nav.section);

  return (
    <>
      <button
        type="button"
        className="burger"
        aria-label="Open menu"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <span />
        <span />
        <span />
      </button>
      {createPortal(
        <MenuDrawer
          open={open}
          onClose={() => setOpen(false)}
          user={nav.user}
          items={items}
          active={active}
          onSelect={(key) => {
            if (key !== active) nav.onNavigate?.(key);
          }}
          onLogout={() => nav.onLogout?.()}
        />,
        document.body,
      )}
    </>
  );
}