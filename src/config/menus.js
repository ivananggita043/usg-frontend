
export const MENU_ADMIN = [
  { key: "home", label: "HOME", icon: "home" },
  { key: "history", label: "ALL DATA", icon: "records" },
  { key: "stats", label: "STATISTIK", icon: "stats" },
  { key: "users", label: "USERS", icon: "users" },
  { key: "attendance", label: "ATTENDANCE", icon: "attendance" },
  { key: "reports", label: "REPORT", icon: "report" },
  { key: "profile", label: "PROFILE", icon: "profile" },
];

// Menu khusus USER
export const MENU_USER = [
  { key: "home", label: "HOME", icon: "home" },
  { key: "history", label: "HISTORY", icon: "records" },
  { key: "attendance", label: "ATTENDANCE", icon: "attendance" },
  { key: "profile", label: "PROFILE", icon: "profile" },
];

const PERFORMANCE = {
  key: "performance",
  label: "PERFORMANCE",
  icon: "performance",
};

const FCQA = {
  key: "fcqa",
  label: "FCQA",
  icon: "fcqa",
};

const LINES = {
  key: "lines",
  label: "LINES",
  icon: "line",
};

export const MENU_ADMIN_SEWING = [
  ...MENU_ADMIN.slice(0, 4),
  LINES,
  ...MENU_ADMIN.slice(4),
];

// Section yang punya data performa per line (Cutting dan Final tidak ada)
const PERF_SECTIONS = ["sewing", "washing", "finishing", "packing"];

// Menu hamburger admin per section
export const menuAdminFor = (section) => {
  if (section === "final") {
    const at = MENU_ADMIN.findIndex((m) => m.key === "stats") + 1;
    return [...MENU_ADMIN.slice(0, at), FCQA, ...MENU_ADMIN.slice(at)];
  }

  const base = section === "sewing" ? MENU_ADMIN_SEWING : MENU_ADMIN;

  if (!PERF_SECTIONS.includes(section)) return base;

  const at = base.findIndex((m) => m.key === "attendance");

  return [...base.slice(0, at), PERFORMANCE, ...base.slice(at)];
};

export const MENU_SUPER = [
  { key: "home", label: "HOME", icon: "home" },
  { key: "history", label: "ALL DATA", icon: "records" },
  { key: "stats", label: "STATISTIK", icon: "stats" },
  FCQA,
  { key: "users", label: "USERS", icon: "users" },
  { key: "buyers", label: "BUYERS", icon: "buyer" },
  { key: "attendance", label: "ATTENDANCE", icon: "attendance" },
  PERFORMANCE,
  LINES,
  { key: "reports", label: "REPORT", icon: "report" },
  { key: "profile", label: "PROFILE", icon: "profile" },
];

export const PAGE_TITLE = {
  records: "QC Records",
  stats: "Statistik",
  users: "Users",
  reports: "Reports",
  history: "All Data",
  finalnext: "Final Inspection (next step)",
  inlinenext: "In Line Inspection (next step)",
};
