import { useCallback, useEffect, useState } from "react";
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
import DevSectionSwitcher from "./dev/DevSectionSwitcher.jsx"; // hapus saat tidak dipakai lagi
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
import { finalSuccessResult } from "./api/finalInspection.js";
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
import { inlineSuccessResult } from "./api/inlineInspection.js";
import FinalHistory from "./components/FinalHistory.jsx";
import { fetchPreById, fetchInlineById } from "./api/finalHistory.js";
import FinalAdminDashboard from "./components/FinalAdminDashboard.jsx";
import Fcqa from "./components/Fcqa.jsx";
import { forgetRemembered } from "./hooks/useRemembered.js";
import FinalStatistics from "./components/FinalStatistics.jsx";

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

// Nomor inspeksi sementara (TODO: seharusnya dibuat oleh server)
const PREFIX = {
  cutting: "CUT",
  sewing: "SEW",
  washing: "WSH",
  finishing: "FIN",
  packing: "PCK",
  final: "FNL",
};

// Hanya mode dev: role/section bisa diganti lewat kotak DEV atau URL,
// mis. /?section=cutting&role=admin. Di build produksi selalu null,
// sehingga role dan section murni dari akun yang login.
function fromQuery(key, allowed) {
  if (!import.meta.env.DEV) return null;
  const q = new URLSearchParams(window.location.search).get(key);
  return q && allowed.includes(q) ? q : null;
}

function syncUrl(key, value) {
  const url = new URL(window.location.href);
  url.searchParams.set(key, value);
  window.history.replaceState(null, "", url);
}

const todayISO = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const makeInspectionId = (section) =>
  `#${PREFIX[section]}${Math.random().toString(16).slice(2, 7).toUpperCase()}`;

function buildStandardResult(section, label, data) {
  const total = data.defects.reduce((s, d) => s + d.count, 0);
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
            ["Type", data.washingType === "BULK" ? "Bulk" : "Repair"],
            ["Handfeel / Grade", `${data.handfeel} / ${data.grade}`],
          ]
        : []),
      ...(data.line ? [["Line", data.line]] : []),
      ...(data.hour != null ? [["Jam", hourLabel(data.hour)]] : []),
      ...(section === "sewing" || section === "finishing"
        ? [["QTY Transfer", String(data.transfer)]]
        : []),
      ...(data.process
        ? [["Process", data.process === "WASH" ? "Wash" : "Non-Wash"]]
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
      (d) =>
        `${d.category}${d.area ? ` · ${d.area}` : ""} · ${d.type} ×${d.count}`,
    ),
  };
}

function buildCuttingResult(data) {
  const styles = data.processes.flatMap((p) =>
    p.styles.map((s) => ({ ...s, process: p.process })),
  );
  const totalInsp = styles.reduce((a, s) => a + s.inspect, 0);
  const totalDef = styles.reduce((a, s) => a + s.defect, 0);
  return {
    id: makeInspectionId("cutting"),
    section: "cutting",
    submittedAt: new Date().toISOString(),
    rows: [
      ["Section", "Cutting"],
      ["Process", data.processes.map((p) => p.process).join(", ")],
      ["Styles", String(styles.length)],
      ["Total QTY INSP", String(totalInsp)],
      ["Total QTY DEFF", String(totalDef)],
    ],
    lines: styles.map(
      (s) =>
        `${s.process}: ${s.buyer} / ${s.style} · ${s.color} · LOT ${s.lot} · INSP ${s.inspect} · DEFF ${s.defect}` +
        (s.defectTypes.length ? ` · ${s.defectTypes.join(", ")}` : ""),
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

// section yang History-nya sudah dari backend (tambahkan sewing/finishing/packing nanti)
const LIVE_HISTORY = ["cutting", "sewing", "washing", "finishing", "packing"];

export default function App() {
  const [detailBack, setDetailBack] = useState("success"); // tujuan tombol back di halaman Detail Final/Inline
  const [histSec, setHistSec] = useState(null);
  const [finalDraft, setFinalDraft] = useState(null); // isian halaman 1 Final Inspection
  const [finalTab, setFinalTab] = useState("pre"); // tab yang dibuka di halaman Final Inspection
  const [inlineDraft, setInlineDraft] = useState(null); // isian tab IN LINE
  const [inlineSaved, setInlineSaved] = useState(null);
  const [inlineExtra, setInlineExtra] = useState(null);
  const [finalSaved, setFinalSaved] = useState(null); // respons backend Final yang baru disimpan
  const [recordFocus, setRecordFocus] = useState(null);
  const [historyFocus, setHistoryFocus] = useState(null);
  const [screen, setScreen] = useState("splash");
  const [session, setSession] = useState(loadSession); // dari sessionStorage (jika masih berlaku)
  const [notice, setNotice] = useState("");
  const [job, setJob] = useState(null); // data dari form New QC Check
  const [washingType, setWashingType] = useState(null);
  const [result, setResult] = useState(null); // hasil submit untuk halaman sukses
  const [devSection, setDevSection] = useState(() =>
    fromQuery("section", Object.keys(SECTIONS)),
  );
  const [devRole, setDevRole] = useState(() =>
    fromQuery("role", ["user", "admin", "super_admin"]),
  );
  const [viewSection, setViewSection] = useState(null); // section yang sedang dibuka super admin
  const [soonPage, setSoonPage] = useState(null); // menu yang halamannya belum dibuat

  // Role dan section dari akun yang login (kecuali di-override kotak DEV)
  const su = session?.user;
  const roleKey = devRole ?? su?.role ?? "user";
  const isSuper = roleKey === "super_admin";
  const role = roleKey === "user" ? "user" : "admin"; // super_admin memakai tampilan admin saat membuka satu section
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
    nik: "-", // belum ada di respons login (tersedia lewat GET /auth/me)
    status: su && su.active === false ? "Inactive" : "Active",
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
    setSoonPage(null);
    setNotice(message);
    setScreen("login");
  }, []);

  // keluar otomatis saat token kedaluwarsa (backend: 1 jam)
  useEffect(() => {
    if (!session) return;
    const ms = Math.max(session.expiresAt - Date.now(), 0);
    const t = setTimeout(
      () => handleLogout("Sesi login sudah berakhir. Silakan login lagi."),
      ms,
    );
    return () => clearTimeout(t);
  }, [session, handleLogout]);

  // keluar bila server menolak token (401)
  useEffect(() => {
    setUnauthorizedHandler(() =>
      handleLogout("Sesi login sudah berakhir. Silakan login lagi."),
    );
    return () => setUnauthorizedHandler(null);
  }, [handleLogout]);

  // keluar dari layar pemeriksaan yang sedang terbuka saat role/section DEV diganti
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
      // pilihan "semua" (hanya super admin): kembali ke ringkasan
      setViewSection(null);
      leaveCheckScreens();
      return;
    }
    setDevSection(next);
    syncUrl("section", next);
    if (isSuper) setViewSection(next);
    leaveCheckScreens();
  };
  const changeRole = (next) => {
    setDevRole(next);
    syncUrl("role", next);
    setViewSection(null);
    leaveCheckScreens();
  };

  // buka halaman Detail dari daftar (History / dashboard admin)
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
    } catch (e) {
      alert(e?.message || "Could not open this inspection.");
    }
  };

  // menu hamburger untuk admin dan super admin
  const goAdminMenu = (key) => {
    if (key === "profile") return setScreen("profile");
    if (key === "reports") return setScreen("reports");
    if (key === "users") return setScreen("users");
    if (key === "buyers") return setScreen("buyers");
    if (key === "performance") return setScreen("performance");
    if (key === "lines") return setScreen("lines");
    if (key === "attendance") return setScreen("adminattendance");
    if (
      key === "history" &&
      (LIVE_HISTORY.includes(section) || section === "final")
    ) {
      forgetRemembered("fh.");
      setHistoryFocus(null);
      setHistSec(null);
      return setScreen("history");
    }
    if (key === "records") {
      setRecordFocus(null);
      return setScreen("records");
    }
    if (key === "stats") return setScreen("stats");
    if (key === "home") {
      if (isSuper) setViewSection(null);
      return setScreen("dashboard");
    }
    if (key === "fcqa") { forgetRemembered("fq."); return setScreen("fcqa"); }
    setSoonPage(key); // halaman yang belum dibuat
    setScreen("soon");
  };

  const renderScreen = () => {
    // halaman yang butuh login: tanpa sesi, kembali ke login
    const current = !session && PROTECTED.includes(screen) ? "login" : screen;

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
        <FinalDetail data={finalSaved} onBack={() => setScreen(detailBack)} />
      );
    }

    if (current === "visitor") {
      return <VisitorDemo onExit={() => setScreen("login")} />;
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
      return <AttendanceHistory onBack={() => setScreen("dashboard")} />;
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
        <PerformanceSuper onBack={() => setScreen("dashboard")} />
      ) : (
        <Performance onBack={() => setScreen("dashboard")} />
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

    if (screen === "buyers" && isSuper) {
      return <Buyers onBack={() => setScreen("dashboard")} />;
    }

    if (current === "lines" && (isSuper || section === "sewing")) {
      return <Lines section="sewing" onBack={() => setScreen("dashboard")} />;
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
        return <FinalStatistics onBack={() => setScreen("dashboard")} onViewAll={() => setScreen("history")} />;
      }
      return <Stats isSuper={isSuper} section={section} onBack={() => setScreen("dashboard")} />;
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

    // History Final (QC, admin, super admin): tab PRE & FINAL dan IN LINE
    if (current === "history" && section === "final") {
      return (
        <FinalHistory
          onBack={() => setScreen("dashboard")}
          onOpen={(row) => openFinalRow(row, "history")}
        />
      );
    }

    if (current === "history") {
      const hs = isSuper ? (histSec ?? section) : section;
      const Page =
        hs === "cutting"
          ? CuttingHistory
          : LIVE_HISTORY.includes(hs)
            ? InspectionHistory
            : History;
      const NAMES = {
        cutting: "Cutting",
        sewing: "Sewing",
        washing: "Washing",
        finishing: "Finishing",
        packing: "Packing",
      };
      return (
        <Page
          key={hs}
          user={user}
          section={hs}
          focus={historyFocus}
          lineNames={su?.lineNames ?? []}
          isAdmin={isAdmin}
          sectionTabs={
            isSuper && !historyFocus ? (
              <div className="hs-tabs" role="tablist" aria-label="Section">
                {LIVE_HISTORY.map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={hs === k}
                    className={`hs-tab${hs === k ? " on" : ""}`}
                    onClick={() => setHistSec(k)}
                  >
                    {NAMES[k]}
                  </button>
                ))}
              </div>
            ) : null
          }
          onBack={() => {
            if (historyFocus) {
              setHistoryFocus(null);
              setViewSection(null);
            }
            setHistSec(null);
            setScreen("dashboard");
          }}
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
      return <Profile user={user} onBack={() => setScreen("dashboard")} />;
    }

    if (current === "final") {
      return (
        <FinalInspection
          initial={finalDraft?.form}
          initialTab={finalTab}
          inlineInitial={inlineDraft?.form}
          onBack={() => {
            setFinalDraft(null);
            setInlineDraft(null);
            setFinalTab("pre");
            setScreen("dashboard");
          }}
          onNext={(draft) => {
            setFinalTab("pre");
            setFinalDraft((d) => ({ ...draft, acc: d?.acc }));
            setScreen("finalaccessories");
          }}
          onInlineNext={(draft) => {
            setInlineDraft((d) => ({
              ...draft,
              acc: d?.acc,
              defects: d?.defects,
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
            setFinalDraft((d) => ({
              ...d,
              acc,
              request: {
                ...d?.request,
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
          onBack={() => setScreen("finalaccessories")}
          onNext={({ rows, major, minor }) => {
            setFinalDraft((d) => ({
              ...d,
              defects: rows,
              counts: { major, minor },
              request: {
                ...d?.request,
                defects: rows.map((r) => ({
                  defectTypeId: r.defectId,
                  severity: r.severity,
                  quantity: Number(r.qty),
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
          initial={finalDraft?.extra}
          defaultInspector={user.name !== "-" ? user.name : ""}
          onBack={(extra) => {
            setFinalDraft((d) => ({ ...d, extra }));
            setScreen("finaldefects");
          }}
          onSubmitted={(saved) => {
            setFinalSaved(saved);
            setResult(finalSuccessResult(finalDraft, saved));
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
            setInlineDraft((d) => ({
              ...d,
              acc,
              request: {
                ...d?.request,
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
          onBack={() => setScreen("inlineaccessories")}
          onNext={({ rows }) => {
            setInlineDraft((d) => ({
              ...d,
              defects: rows,
              request: {
                ...d?.request,
                workmanshipComments: rows.map((r) => ({
                  defectTypeId: r.defectId,
                  quantity: Number(r.qty),
                })),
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
          initial={inlineExtra}
          defaultInspector={user.name !== "-" ? user.name : ""}
          onBack={(extra) => {
            setInlineExtra(extra);
            setScreen("inlinedefects");
          }}
          onSubmitted={(saved) => {
            setInlineSaved(saved);
            setResult(inlineSuccessResult(inlineDraft, saved));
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
        <InlineDetail data={inlineSaved} onBack={() => setScreen(detailBack)} />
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
            const saved = await createInspection(section, data); // error ditangkap QcStandard
            setResult({
              ...buildStandardResult(section, cfg.label, data),
              id: `#${PREFIX[section]}${String(saved.id).slice(0, 5).toUpperCase()}`,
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
          onPick={(t) => {
            setWashingType(t);
            setScreen("newcheck");
          }}
        />
      );
    }

    if (current === "newcheck") {
      return (
        <NewQcCheck
          hourly={cfg.frequency === "hourly"}
          withTransfer={section === "sewing" || section === "finishing"}
          withWashing={section === "washing"}
          withProcess={section === "finishing"}
          withCartons={section === "packing"}
          lineIds={su?.lineIds ?? []}
          lineNames={su?.lineNames ?? []}
          onBack={() =>
            setScreen(section === "washing" ? "washingtype" : "dashboard")
          }
          onStart={(data) => {
            setJob(section === "washing" ? { ...data, washingType } : data);
            setScreen("qcsewing");
          }}
        />
      );
    }

    if (current === "dashboard") {
      const goUserMenu = (key) => {
        if (key === "profile") setScreen("profile");
        if (key === "records") setScreen("records");
        if (key === "attendance") setScreen("attendance");
      };

      // super admin: ringkasan semua section
      if (onSuperOverview) {
        return (
          <SuperAdminDashboard
            user={user}
            onNavigate={goAdminMenu}
            onOpenSection={(key) => setViewSection(key)}
            onLogout={() => handleLogout()}
            onOpenBuyerStyle={(f) => {
              setViewSection(f.section);
              setHistoryFocus(f);
              setHistSec(null);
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
            onBack={isSuper ? () => setViewSection(null) : undefined}
            onLogout={() => handleLogout()}
            onOpen={(row) => openFinalRow(row, "dashboard")}
          />
        );
      }

      return isAdmin ? (
        <AdminDashboard
          user={user}
          section={section}
          onNavigate={goAdminMenu}
          onBack={isSuper ? () => setViewSection(null) : undefined}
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
          onHistory={() => setScreen("history")}
          onNavigate={goUserMenu}
          onLogout={() => handleLogout()}
        />
      );
    }

    if (current === "login") {
      return (
        <Login
          notice={notice}
          onLogin={(s) => {
            setSession(s);
            setNotice("");
            setScreen("dashboard");
          }}
          //onVisitor={() => setScreen("visitor")}
        />
      );
    }

    return (
      <SplashScreen
        onContinue={() => setScreen(session ? "dashboard" : "login")}
      />
    );
  };

  return (
    <>
      {renderScreen()}
      {import.meta.env.DEV && (
        <DevSectionSwitcher
          role={roleKey}
          section={onSuperOverview ? "" : section}
          allowAll={isSuper}
          onRole={changeRole}
          onSection={changeSection}
        />
      )}
    </>
  );
}