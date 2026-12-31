
import { createContext, useContext, useState } from "react";
import { createPortal } from "react-dom";
import MenuDrawer from "./MenuDrawer.jsx";
import {
  MENU_SUPER,
  MENU_USER,
  menuAdminFor,
} from "../config/menus.js";
import "./DashboardUser.css";

export const NavContext = createContext(null);
export const NavProvider = NavContext.Provider;

export default function PageMenu({ active }) {
  const nav = useContext(NavContext);
  const [open, setOpen] = useState(false);

  if (!nav) return null;

  // Pilih menu berdasarkan role
  const items = nav.isSuper
    ? MENU_SUPER
    : nav.isAdmin
      ? menuAdminFor(nav.section)
      : MENU_USER;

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
