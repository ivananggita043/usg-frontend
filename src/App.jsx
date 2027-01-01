import { useCallback, useEffect, useRef, useState } from "react";

import SplashScreen from "./components/SplashScreen.jsx";
import Login from "./components/Login.jsx";
import DashboardUser from "./components/DashboardUser.jsx";
import AdminDashboard from "./components/AdminDashboard.jsx";
import SuperAdminDashboard from "./components/SuperAdminDashboard.jsx";
import NewQcCheck from "./components/NewQcCheck.jsx";
import QcStandard from "./components/QcStandard.jsx";
import CuttingCheck from "./components/CuttingCheck.jsx";
import Success from "./components/Success.jsx";
import Profile from "./components/Profile.jsx";
import Report from "./components/Report.jsx";
import ComingSoon from "./components/ComingSoon.jsx";
import DevSectionSwitcher from "./dev/DevSectionSwitcher.jsx";

import { SECTIONS, hourLabel } from "./config/sections.js";
import { PAGE_TITLE } from "./config/menus.js";

import { clearSession, loadSession } from "./auth/session.js";
import { setUnauthorizedHandler } from "./api/client.js";

import Users from "./components/Users.jsx";
import History from "./components/History.jsx";
import Records from "./components/Records.jsx";
import Stats from "./components/Stats.jsx";

import FinalInspection from "./components/FinalInspection.jsx";
import FinalAccessories from "./components/FinalAccessories.jsx";
import FinalDefects from "./components/FinalDefects.jsx";
import FinalAdditional from "./components/FinalAdditional.jsx";
import FinalDetail from "./components/FinalDetail.jsx";

import {
  finalSuccessResult,
  finalToDraft,
  deleteFinalInspection,
} from "./api/finalInspection.js";

import CuttingHistory from "./components/CuttingHistory.jsx";
import { createInspection } from "./api/inspections.js";

import WashingType from "./components/WashingType.jsx";
import InspectionHistory from "./components/InspectionHistory.jsx";
import VisitorDemo from "./components/VisitorDemo.jsx";

import Lines from "./components/Lines.jsx";
import AttendanceHistory from "./components/AttendanceHistory.jsx";
import AttendanceAdmin from "./components/AttendanceAdmin.jsx";

import Performance from "./components/Performance.jsx";
import PerformanceSuper from "./components/PerformanceSuper.jsx";
import Buyers from "./components/Buyers.jsx";

import {
  fetchInlineAccessories,
  fetchInlineDefects,
} from "./api/inlineLookup.js";

import InlineAdditional from "./components/InlineAdditional.jsx";
import InlineDetail from "./components/InlineDetail.jsx";

import {
  inlineSuccessResult,
  inlineToDraft,
  deleteInlineInspection,
} from "./api/inlineInspection.js";

import FinalHistory from "./components/FinalHistory.jsx";
import {
  fetchPreById,
  fetchInlineById,
} from "./api/finalHistory.js";

import FinalAdminDashboard from "./components/FinalAdminDashboard.jsx";
import Fcqa from "./components/Fcqa.jsx";

import { forgetRemembered } from "./hooks/useRemembered.js";

import FinalStatistics from "./components/FinalStatistics.jsx";

import LiveDashboard from "./components/LiveDashboard.jsx";
import { NavProvider } from "./components/PageMenu.jsx";

const PROTECTED = [
  "dashboard",
  "profile",
  "newcheck",
  "qcsewing",
  "cutting",
  "final",
  "finalaccessories",
  "finaldefects",
  "finaladditional",
  "finaldetail",
  "success",
  "soon",
  "reports",
  "users",
  "history",
  "records",
  "stats",
  "washingtype",
  "lines",
  "attendance",
  "performance",
  "adminattendance",
  "inlineaccessories",
  "inlinedefects",
  "inlineadditional",
  "inlinedetail",
  "fcqa",
];

const ROLE_LABEL = {
  user: "QC Line",
  admin: "Admin",
  super_admin: "Super Admin",
};

const PREFIX = {
  cutting: "CUT",
  sewing: "SEW",
  washing: "WSH",
  finishing: "FIN",
  packing: "PCK",
  final: "FNL",
};

function fromQuery(key, allowed) {
  if (!import.meta.env.DEV) return null;

  const q = new URLSearchParams(window.location.search).get(key);

  return q && allowed.includes(q) ? q : null;
}

// halaman yang bisa dibuka lagi lewat tombol back browser.
// Halaman form/alur (butuh data sementara) kembali ke dashboard.
const BACK_SAFE = [
  "dashboard",
  "profile",
  "records",
  "attendance",
  "history",
  "reports",
  "users",
  "buyers",
  "performance",
  "lines",
  "adminattendance",
  "stats",
  "fcqa",
  "live",
  "visitor",
];

function syncUrl(key, value) {
  const url = new URL(window.location.href);

  url.searchParams.set(key, value);

  window.history.replaceState(null, "", url);
}

const makeInspectionId = (section) =>
  `#${PREFIX[section]}${Math.random()
    .toString(16)
    .slice(2, 7)
    .toUpperCase()
  } `;

function buildStandardResult(section, label, data) {
  const total = data.defects.reduce(
    (sum, defect) => sum + defect.count,
    0,
  );

  return {
    id: makeInspectionId(section),
    section,
    submittedAt: new Date().toISOString(),

    rows: [
      ["Section", label],
      ["Buyer / Style", `${data.buyer} / ${data.style}`],
      ["Color", data.color],

      ...(data.washingType
        ? [
          [
            "Type",
            data.washingType === "BULK" ? "Bulk" : "Repair",
          ],
          [
            "Handfeel / Grade",
            `${data.handfeel} / ${data.grade}`,
          ],
        ]
        : []),

      ...(data.line ? [["Line", data.line]] : []),

      ...(data.hour != null
        ? [["Jam", hourLabel(data.hour)]]
        : []),

      ...(section === "sewing" || section === "finishing"
        ? [["QTY Transfer", String(data.transfer)]]
        : []),

      ...(data.process
        ? [
          [
            "Process",
            data.process === "WASH" ? "Wash" : "Non-Wash",
          ],
        ]
        : []),

      ...(data.cartons != null
        ? [["Cartons checked", String(data.cartons)]]
        : []),

      ...(section === "packing" && data.inspect != null
        ? [["QTY Inspect", String(data.inspect)]]
        : []),

      ["Total defect", String(total)],
    ],

    lines: data.defects.map(
      (defect) =>
        `${defect.category}${defect.area ? ` · ${defect.area}` : ""} · ${defect.type} ×${defect.count}`,
    ),
  };
}

function buildCuttingResult(data) {
  const styles = data.processes.flatMap((process) =>
    process.styles.map((style) => ({
      ...style,
      process: process.process,
    })),
  );

  const totalInsp = styles.reduce(
    (sum, style) => sum + style.inspect,
    0,
  );

  const totalDef = styles.reduce(
    (sum, style) => sum + style.defect,
    0,
  );

  return {
    id: makeInspectionId("cutting"),
    section: "cutting",
    submittedAt: new Date().toISOString(),

    rows: [
      ["Section", "Cutting"],
      [
        "Process",
        data.processes.map((process) => process.process).join(", "),
      ],
      ["Styles", String(styles.length)],
      ["Total QTY INSP", String(totalInsp)],
      ["Total QTY DEFF", String(totalDef)],
    ],

    lines: styles.map(
      (style) =>
        `${style.process}: ${style.buyer} / ${style.style} · ${style.color} · LOT ${style.lot} · INSP ${style.inspect} · DEFF ${style.defect}${style.defectTypes.length
          ? ` · ${style.defectTypes.join(", ")}`
          : ""
        }`,
    ),
  };
}

function buildFinalResult(data) {
  const { counts, session } = data;

  return {
    id: makeInspectionId("final"),
    section: "final",
    submittedAt: new Date().toISOString(),

    rows: [
      ["Section", "Final"],
      ["Buyer / Style", `${session.buyer} / ${session.style}`],
      ["PO", session.po],
      ["Lot qty", String(session.lotQty)],
      ["QTY INSP", String(data.inspected)],
      [
        "Critical / Major / Minor",
        `${counts.critical} / ${counts.major} / ${counts.minor}`,
      ],
      ["Result", data.result === "pass" ? "PASS" : "FAIL"],
    ],

    lines: data.reasons,
  };
}

const LIVE_HISTORY = [
  "cutting",
  "sewing",
  "washing",
  "finishing",
  "packing",
];

export default function App() {
  const [detailBack, setDetailBack] = useState("success");

  const [histSec, setHistSec] = useState(null);

  const [finalDraft, setFinalDraft] = useState(null);
  const [finalTab, setFinalTab] = useState("pre");

  const [inlineDraft, setInlineDraft] = useState(null);
  const [inlineSaved, setInlineSaved] = useState(null);
  const [inlineExtra, setInlineExtra] = useState(null);

  const [finalSaved, setFinalSaved] = useState(null);
  // id data Final yang sedang diedit (admin); null = input baru
  const [finalEditId, setFinalEditId] = useState(null);
  const [inlineEditId, setInlineEditId] = useState(null);

  const [recordFocus, setRecordFocus] = useState(null);
  const [historyFocus, setHistoryFocus] = useState(null);

  const [screen, setScreen] = useState("splash");
  const [session, setSession] = useState(loadSession);

  const [notice, setNotice] = useState("");
  const [job, setJob] = useState(null);
  const [washingType, setWashingType] = useState(null);
  const [result, setResult] = useState(null);

  const [devSection, setDevSection] = useState(() =>
    fromQuery("section", Object.keys(SECTIONS)),
  );

  const [devRole, setDevRole] = useState(() =>
    fromQuery("role", ["user", "admin", "super_admin"]),
  );

  const [viewSection, setViewSection] = useState(null);
  const [soonPage, setSoonPage] = useState(null);

  const su = session?.user;

  const roleKey = devRole ?? su?.role ?? "user";

  const isSuper = roleKey === "super_admin";
  const role = roleKey === "user" ? "user" : "admin";
  const isAdmin = role === "admin";

  const section =
    viewSection ??
    devSection ??
    (su && SECTIONS[su.section] ? su.section : "sewing");

  const cfg = SECTIONS[section];

  const onSuperOverview = isSuper && !viewSection;

  const user = {
    id: su?.id,
    code: su?.username ?? "-",
    name: su?.nama ?? "-",
    nik: "-",

    status:
      su && su.active === false ? "Inactive" : "Active",

    role: ROLE_LABEL[roleKey] ?? "QC Line",
    section,

    process: cfg.label,

    area: onSuperOverview
      ? "ALL SECTIONS"
      : isAdmin
        ? `${cfg.label.toUpperCase()} QC`
        : cfg.label.toUpperCase(),

    line: su?.lineNames?.some(Boolean)
      ? su.lineNames.join(", ")
      : su?.lineIds?.length
        ? `${su.lineIds.length} line`
        : "-",
  };

  const handleLogout = useCallback((message = "") => {
    forgetRemembered("");

    clearSession();

    setSession(null);
    setJob(null);
    setResult(null);

    setViewSection(null);
    setHistSec(null);
    setHistoryFocus(null);

    setSoonPage(null);
    setNotice(message);

    setScreen("login");
  }, []);

  // Tombol back browser: pindah ke halaman sebelumnya di dalam aplikasi,
  // bukan keluar ke login atau halaman kosong.
  const screenRef = useRef(screen);
  const sessionRef = useRef(session);
  const popping = useRef(false);

  screenRef.current = screen;
  sessionRef.current = session;

  useEffect(() => {
    const st = window.history.state;

    if (screen === "splash" || screen === "login") {
      window.history.replaceState({ screen }, "");
      return;
    }

    if (popping.current) {
      popping.current = false;
      return;
    }

    if (st?.screen !== screen) {
      window.history.pushState({ screen }, "");
    }
  }, [screen]);

  useEffect(() => {
    const onPop = (e) => {
      if (!sessionRef.current) return;

      let target = e.state?.screen;

      if (!BACK_SAFE.includes(target)) {
        // login, splash, halaman kosong, atau alur form: tetap di dalam aplikasi
        target = "dashboard";
        window.history.replaceState({ screen: target }, "");
      }

      if (target === screenRef.current) return;

      popping.current = true;
      setScreen(target);
    };

    window.addEventListener("popstate", onPop);

    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (!session) return;

    const ms = Math.max(
      session.expiresAt - Date.now(),
      0,
    );

    const timer = setTimeout(
      () =>
        handleLogout(
          "Sesi login sudah berakhir. Silakan login lagi.",
        ),
      ms,
    );

    return () => clearTimeout(timer);
  }, [session, handleLogout]);

  useEffect(() => {
    setUnauthorizedHandler(() =>
      handleLogout(
        "Sesi login sudah berakhir. Silakan login lagi.",
      ),
    );

    return () => setUnauthorizedHandler(null);
  }, [handleLogout]);

  const leaveCheckScreens = () => {
    if (
      [
        "cutting",
        "final",
        "newcheck",
        "washingtype",
        "qcsewing",
        "success",
      ].includes(screen)
    ) {
      setJob(null);
      setResult(null);
      setScreen("dashboard");
    }
  };

  const changeSection = (next) => {
    if (next === "") {
      setViewSection(null);
      leaveCheckScreens();
      return;
    }

    setDevSection(next);
    syncUrl("section", next);

    if (isSuper) {
      setViewSection(next);
    }

    leaveCheckScreens();
  };

  const changeRole = (next) => {
    setDevRole(next);
    syncUrl("role", next);

    setViewSection(null);
    setHistSec(null);

    leaveCheckScreens();
  };

  const openFinalRow = async (row, back) => {
    try {
      if (row.tab === "inline") {
        setInlineSaved(await fetchInlineById(row.key));
        setDetailBack(back);
        setScreen("inlinedetail");
      } else {
        setFinalSaved(await fetchPreById(row.key));
        setDetailBack(back);
        setScreen("finaldetail");
      }
    } catch (error) {
      alert(
        error?.message ||
        "Could not open this inspection.",
      );
    }
  };

  // Navigasi menu USER.
  // Diletakkan di luar renderScreen agar dapat digunakan
  // oleh DashboardUser maupun FinalDetail.
  const goUserMenu = (key) => {
    if (key === "home") {
      setScreen("dashboard");
      return;
    }

    if (key === "profile") {
      setScreen("profile");
      return;
    }

    if (key === "records") {
      setRecordFocus(null);
      setScreen("records");
      return;
    }

    if (key === "attendance") {
      setScreen("attendance");
      return;
    }

    if (key === "history") {
      forgetRemembered("fh.");
      setHistoryFocus(null);
      setHistSec(null);
      setScreen("history");
      return;
    }
  };

  // Navigasi menu Admin dan Super Admin.
  const goAdminMenu = (key) => {
    if (key === "history") {
      forgetRemembered("fh.");
      setHistoryFocus(null);

      setHistSec(isSuper ? "all" : null);

      setScreen("history");
      return;
    }

    if (key === "profile") {
      setScreen("profile");
      return;
    }

    if (key === "reports") {
      setScreen("reports");
      return;
    }

    if (key === "users") {
      setScreen("users");
      return;
    }

    if (key === "buyers") {
      setScreen("buyers");
      return;
    }

    if (key === "performance") {
      setScreen("performance");
      return;
    }

    if (key === "lines") {
      setScreen("lines");
      return;
    }

    if (key === "attendance") {
      setScreen("adminattendance");
      return;
    }

    if (key === "records") {
      setRecordFocus(null);
      setScreen("records");
      return;
    }

    if (key === "stats") {
      setScreen("stats");
      return;
    }

    if (key === "home") {
      if (isSuper) {
        setViewSection(null);
      }

      setScreen("dashboard");
      return;
    }

    if (key === "fcqa") {
      forgetRemembered("fq.");
      setScreen("fcqa");
      return;
    }

    setSoonPage(key);
    setScreen("soon");
  };

  const renderScreen = () => {
    const current =
      !session && PROTECTED.includes(screen)
        ? "login"
        : screen;

    if (current === "success" && result) {
      return (
        <Success
          result={result}
          onViewDetails={
            result.kind === "inline" && inlineSaved
              ? () => {
                setDetailBack("success");
                setScreen("inlinedetail");
              }
              : result.section === "final" && finalSaved
                ? () => {
                  setDetailBack("success");
                  setScreen("finaldetail");
                }
                : undefined
          }
          onDashboard={() => {
            setResult(null);
            setFinalSaved(null);
            setScreen("dashboard");
          }}
        />
      );
    }

    if (current === "finaldetail" && finalSaved) {
      return (
        <FinalDetail
          data={finalSaved}
          user={user}
          onNavigate={goUserMenu}
          onLogout={() => handleLogout()}
          onBack={() => setScreen(detailBack)}
          canManage={isAdmin || isSuper}
          onEdit={(data) => {
            const draft = finalToDraft(data);

            if (!draft) {
              alert(
                "This inspection has more than one style, so it cannot be edited here.",
              );
              return;
            }

            setFinalDraft(draft);
            setFinalEditId(data.id);
            setFinalTab("pre");
            setScreen("final");
          }}
          onDelete={async (data) => {
            await deleteFinalInspection(data.id);

            setFinalSaved(null);
            setFinalDraft(null);
            setScreen(detailBack === "success" ? "dashboard" : detailBack);
          }}
        />
      );
    }

    if (current === "users") {
      return (
        <Users
          isSuper={isSuper}
          mySection={section}
          meId={su?.id}
          onBack={() => setScreen("dashboard")}
        />
      );
    }

    if (current === "attendance") {
      return (
        <AttendanceHistory
          user={user}
          onBack={() => setScreen("dashboard")}
          onNavigate={goUserMenu}
          onLogout={() => handleLogout()}
        />
      );
    }

    if (current === "adminattendance") {
      return (
        <AttendanceAdmin
          isSuper={isSuper}
          onBack={() => setScreen("dashboard")}
        />
      );
    }

    if (current === "performance") {
      return isSuper ? (
        <PerformanceSuper
          onBack={() => setScreen("dashboard")}
        />
      ) : (
        <Performance
          onBack={() => setScreen("dashboard")}
        />
      );
    }

    if (current === "fcqa") {
      return (
        <Fcqa
          onBack={() => setScreen("dashboard")}
          onOpen={(row) => openFinalRow(row, "fcqa")}
        />
      );
    }

    if (current === "buyers" && isSuper) {
      return (
        <Buyers
          onBack={() => setScreen("dashboard")}
        />
      );
    }

    if (
      current === "lines" &&
      (isSuper || section === "sewing")
    ) {
      return (
        <Lines
          section="sewing"
          onBack={() => setScreen("dashboard")}
        />
      );
    }

    if (current === "reports") {
      return (
        <Report
          user={user}
          isSuper={isSuper}
          onBack={() => setScreen("dashboard")}
        />
      );
    }

    if (current === "stats") {
      if (!isSuper && section === "final") {
        return (
          <FinalStatistics
            onBack={() => setScreen("dashboard")}
            onViewAll={() => {
              setHistSec(null);
              setScreen("history");
            }}
          />
        );
      }

      return (
        <Stats
          isSuper={isSuper}
          section={section}
          onBack={() => setScreen("dashboard")}
          user={user}
          onNavigate={goAdminMenu}
          onLogout={handleLogout}
        />
      );
    }

    if (current === "records") {
      return (
        <Records
          user={user}
          isSuper={isSuper}
          section={section}
          focus={recordFocus}
          onClearFocus={() => setRecordFocus(null)}
          onBack={() => {
            setRecordFocus(null);
            setScreen("dashboard");
          }}
        />
      );
    }

    // Riwayat Final.
    if (
      current === "history" &&
      section === "final" &&
      !(isSuper && histSec === "all")
    ) {
      return (
        <FinalHistory
          user={user}
          isAdmin={isAdmin}
          section={section}
          onNavigate={isAdmin ? goAdminMenu : goUserMenu}
          onLogout={() => handleLogout()}
          onBack={() => setScreen("dashboard")}
          onOpen={(row) => openFinalRow(row, "history")}
        />
      );
    }

    // Riwayat umum.
    if (current === "history") {
      const hs = isSuper
        ? histSec ?? section
        : section;

      const Page =
        hs === "cutting"
          ? CuttingHistory
          : LIVE_HISTORY.includes(hs)
            ? InspectionHistory
            : History;

      return (
        <Page
          key={hs}
          user={user}
          section={hs}
          focus={historyFocus}
          lineNames={su?.lineNames ?? []}
          isAdmin={isAdmin}
          onMenu={() => setScreen("dashboard")}
          onBack={() => setScreen("dashboard")}
          onLogout={() => handleLogout()}
          onOpenFinal={(row) => openFinalRow(row, "history")}
          onNavigate={goUserMenu}
        />
      );
    }

    if (current === "soon") {
      return (
        <ComingSoon
          title={PAGE_TITLE[soonPage] ?? "Segera hadir"}
          onBack={() =>
            setScreen(
              soonPage === "inlinenext"
                ? "inlinedefects"
                : soonPage === "finalnext"
                  ? "finaldefects"
                  : "dashboard",
            )
          }
        />
      );
    }

    if (current === "profile") {
      return (
        <Profile
          user={user}
          onBack={() => setScreen("dashboard")}
          onNavigate={goUserMenu}
          onLogout={() => handleLogout()}
        />
      );
    }

    if (current === "final") {
      return (
        <FinalInspection
          initial={finalDraft?.form}
          initialTab={finalTab}
          editing={Boolean(finalEditId || inlineEditId)}
          inlineInitial={inlineDraft?.form}
          onBack={() => {
            if (inlineEditId) {
              setInlineDraft(null);
              setInlineExtra(null);
              setInlineEditId(null);
              setScreen("inlinedetail");
              return;
            }

            if (finalEditId) {
              setFinalDraft(null);
              setFinalEditId(null);
              setScreen("finaldetail");
              return;
            }

            setFinalDraft(null);
            setInlineDraft(null);
            setFinalTab("pre");
            setScreen("dashboard");
          }}
          onNext={(draft) => {
            setFinalTab("pre");

            setFinalDraft((previous) => ({
              ...draft,
              acc: previous?.acc,
            }));

            setScreen("finalaccessories");
          }}
          onInlineNext={(draft) => {
            setInlineDraft((previous) => ({
              ...draft,
              acc: previous?.acc,
              defects: previous?.defects,
            }));

            setFinalTab("inline");
            setScreen("inlineaccessories");
          }}
        />
      );
    }

    if (current === "finalaccessories") {
      return (
        <FinalAccessories
          initial={finalDraft?.acc}
          onBack={() => setScreen("final")}
          onNext={(acc) => {
            setFinalDraft((previous) => ({
              ...previous,
              acc,
              request: {
                ...previous?.request,
                accessories: Object.entries(acc).map(
                  ([accessoryId, status]) => ({
                    accessoryId,
                    status,
                  }),
                ),
              },
            }));

            setScreen("finaldefects");
          }}
        />
      );
    }

    if (current === "finaldefects") {
      return (
        <FinalDefects
          initial={finalDraft?.defects}
          onBack={() =>
            setScreen("finalaccessories")
          }
          onNext={({ rows, major, minor }) => {
            setFinalDraft((previous) => ({
              ...previous,
              defects: rows,
              counts: { major, minor },
              request: {
                ...previous?.request,
                defects: rows.map((row) => ({
                  defectTypeId: row.defectId,
                  severity: row.severity,
                  quantity: Number(row.qty),
                })),
              },
            }));

            setScreen("finaladditional");
          }}
        />
      );
    }

    if (current === "finaladditional") {
      return (
        <FinalAdditional
          draft={finalDraft}
          editId={finalEditId}
          initial={finalDraft?.extra}
          defaultInspector={
            user.name !== "-" ? user.name : ""
          }
          onBack={(extra) => {
            setFinalDraft((previous) => ({
              ...previous,
              extra,
            }));

            setScreen("finaldefects");
          }}
          onSubmitted={(saved) => {
            setFinalSaved(saved);

            if (finalEditId) {
              setFinalEditId(null);
              setFinalDraft(null);
              setScreen("finaldetail");
              return;
            }

            setResult(
              finalSuccessResult(finalDraft, saved),
            );

            setFinalDraft(null);
            setDetailBack("success");
            setScreen("success");
          }}
        />
      );
    }

    if (current === "inlineaccessories") {
      return (
        <FinalAccessories
          fetchList={fetchInlineAccessories}
          initial={inlineDraft?.acc}
          onBack={() => setScreen("final")}
          onNext={(acc) => {
            setInlineDraft((previous) => ({
              ...previous,
              acc,
              request: {
                ...previous?.request,
                accessories: Object.entries(acc).map(
                  ([accessoryId, status]) => ({
                    accessoryId,
                    status,
                  }),
                ),
              },
            }));

            setScreen("inlinedefects");
          }}
        />
      );
    }

    if (current === "inlinedefects") {
      return (
        <FinalDefects
          fetchList={fetchInlineDefects}
          withSeverity={false}
          initial={inlineDraft?.defects}
          onBack={() =>
            setScreen("inlineaccessories")
          }
          onNext={({ rows }) => {
            setInlineDraft((previous) => ({
              ...previous,
              defects: rows,
              request: {
                ...previous?.request,
                workmanshipComments: rows.map(
                  (row) => ({
                    defectTypeId: row.defectId,
                    quantity: Number(row.qty),
                  }),
                ),
              },
            }));

            setScreen("inlineadditional");
          }}
        />
      );
    }

    if (current === "inlineadditional") {
      return (
        <InlineAdditional
          draft={inlineDraft}
          editId={inlineEditId}
          initial={inlineExtra}
          defaultInspector={
            user.name !== "-" ? user.name : ""
          }
          onBack={(extra) => {
            setInlineExtra(extra);
            setScreen("inlinedefects");
          }}
          onSubmitted={(saved) => {
            setInlineSaved(saved);

            if (inlineEditId) {
              setInlineEditId(null);
              setInlineDraft(null);
              setInlineExtra(null);
              setScreen("inlinedetail");
              return;
            }

            setResult(
              inlineSuccessResult(inlineDraft, saved),
            );

            setInlineDraft(null);
            setInlineExtra(null);
            setDetailBack("success");
            setScreen("success");
          }}
        />
      );
    }

    if (current === "inlinedetail" && inlineSaved) {
      return (
        <InlineDetail
          data={inlineSaved}
          user={user}
          onNavigate={isAdmin ? goAdminMenu : goUserMenu}
          onLogout={() => handleLogout()}
          onBack={() => setScreen(detailBack)}
          canManage={isAdmin || isSuper}
          onEdit={(data) => {
            const draft = inlineToDraft(data);

            setInlineDraft(draft);
            setInlineExtra(draft.extra);
            setInlineEditId(data.id);
            setFinalTab("inline");
            setScreen("final");
          }}
          onDelete={async (data) => {
            await deleteInlineInspection(data.id);

            setInlineSaved(null);
            setInlineDraft(null);
            setScreen(
              detailBack === "success" ? "dashboard" : detailBack
            );
          }}
        />
      );
    }

    if (current === "cutting") {
      return (
        <CuttingCheck
          onBack={() => setScreen("dashboard")}
          lineIds={session?.user?.lineIds ?? []}
          lineNames={session?.user?.lineNames ?? []}
          onFinish={(data) => {
            setResult(buildCuttingResult(data));
            setScreen("success");
          }}
        />
      );
    }

    if (current === "qcsewing" && job) {
      return (
        <QcStandard
          job={job}
          section={section}
          sectionLabel={cfg.label}
          onBack={() => setScreen("newcheck")}
          onSubmit={async (data) => {
            const saved = await createInspection(
              section,
              data,
            );

            setResult({
              ...buildStandardResult(
                section,
                cfg.label,
                data,
              ),
              id: `#${PREFIX[section]}${String(saved.id)
                .slice(0, 5)
                .toUpperCase()}`,
            });

            setJob(null);
            setScreen("success");
          }}
        />
      );
    }

    if (current === "washingtype") {
      return (
        <WashingType
          onBack={() => setScreen("dashboard")}
          onPick={(type) => {
            setWashingType(type);
            setScreen("newcheck");
          }}
        />
      );
    }

    if (current === "newcheck") {
      return (
        <NewQcCheck
          hourly={cfg.frequency === "hourly"}
          withTransfer={
            section === "sewing" ||
            section === "finishing"
          }
          withWashing={section === "washing"}
          withProcess={section === "finishing"}
          withCartons={section === "packing"}
          allowBackdate={true}
          lineIds={su?.lineIds ?? []}
          lineNames={su?.lineNames ?? []}
          onBack={() =>
            setScreen(
              section === "washing"
                ? "washingtype"
                : "dashboard",
            )
          }
          onStart={(data) => {
            setJob(
              section === "washing"
                ? { ...data, washingType }
                : data,
            );

            setScreen("qcsewing");
          }}
        />
      );
    }

    if (current === "dashboard") {
      if (onSuperOverview) {
        return (
          <SuperAdminDashboard
            user={user}
            onNavigate={goAdminMenu}
            onOpenSection={(key) => {
              setViewSection(key);
            }}
            onLogout={() => handleLogout()}
            onOpenBuyerStyle={(filter) => {
              setHistoryFocus(filter);

              if (filter.section === "cutting") {
                setViewSection("cutting");
                setHistSec(null);
              } else {
                setHistSec("all");
              }

              setScreen("history");
            }}
          />
        );
      }

      if (section === "final" && isAdmin) {
        return (
          <FinalAdminDashboard
            user={user}
            onNavigate={goAdminMenu}
            onBack={
              isSuper
                ? () => setViewSection(null)
                : undefined
            }
            onLogout={() => handleLogout()}
            onOpen={(row) =>
              openFinalRow(row, "dashboard")
            }
          />
        );
      }

      return isAdmin ? (
        <AdminDashboard
          user={user}
          section={section}
          onNavigate={goAdminMenu}
          onBack={
            isSuper
              ? () => setViewSection(null)
              : undefined
          }
          onLogout={() => handleLogout()}
        />
      ) : (
        <DashboardUser
          user={user}
          onNewCheck={() =>
            setScreen(
              cfg.flow === "cutting"
                ? "cutting"
                : cfg.flow === "final"
                  ? "final"
                  : section === "washing"
                    ? "washingtype"
                    : "newcheck",
            )
          }
          onHistory={() => goUserMenu("history")}
          onNavigate={goUserMenu}
          onLogout={() => handleLogout()}
        />
      );
    }

    if (current === "login") {
      return (
        <Login
          notice={notice}
          onLive={() => setScreen("live")}
          onLogin={(newSession) => {
            setSession(newSession);
            setNotice("");
            setScreen("dashboard");
          }}
        />
      );
    }

    if (current === "live") {
      return <LiveDashboard onExit={() => setScreen("login")} />;
    }

    if (current === "visitor") {
      return (
        <VisitorDemo
          onExit={() => setScreen("login")}
        />
      );
    }

    return (
      <SplashScreen
        onContinue={() =>
          setScreen(
            session ? "dashboard" : "login",
          )
        }
      />
    );
  };

  return (
    <>
      <NavProvider
        value={{
          user,
          isSuper,
          isAdmin,
          section,
          onNavigate: isAdmin ? goAdminMenu : goUserMenu,
          onLogout: () => handleLogout(),
        }}
      >
        {renderScreen()}
      </NavProvider>
      {import.meta.env.DEV && (
        <DevSectionSwitcher
          role={roleKey}
          section={
            onSuperOverview ? "" : section
          }
          allowAll={isSuper}
          onRole={changeRole}
          onSection={changeSection}
        />
      )}
    </>
  );
}