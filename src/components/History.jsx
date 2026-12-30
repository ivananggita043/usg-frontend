import { useContext, useEffect, useMemo, useState } from "react";
import { apiFetch } from "../api/client.js";
import "./History.css";
import Pager from "./Pager.jsx";
import InspectionHistory from "./InspectionHistory.jsx";
import CuttingHistory from "./CuttingHistory.jsx";
import PageMenu, { NavContext } from "./PageMenu.jsx";

/* =====================================================
   SECTION CONFIGURATION
===================================================== */

// urutan mengikuti alur produksi; semua section tampil di All Data
const SECTIONS = [
  { value: "CUTTING", label: "Cutting" },
  { value: "SEWING", label: "Sewing" },
  { value: "WASHING", label: "Washing" },
  { value: "FINISHING", label: "Finishing" },
  { value: "PACKING", label: "Packing" },
  { value: "FINAL", label: "Final" },
];

const PAGE_SIZE_BACKEND = 100;

/* =====================================================
   HELPERS
===================================================== */

const formatDate = (value) => {
  if (!value) return "-";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

// tanggal saja (inspeksi Final hanya punya tanggal, bukan jam)
const formatDay = (value) => {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
};

// Final: pakai tanggal inspeksi (bukan waktu input), diletakkan jam 12 WIB supaya hari tidak bergeser
const finalStamp = (x) => (x.inspectionDate ? `${x.inspectionDate}T12:00:00+07:00` : x.createdAt);

// filter diingat sebentar saat membuka detail Final, supaya kembali ke daftar yang sama
const RESTORE_KEY = "usg.allData.restore";
const readRestore = () => {
  try {
    return JSON.parse(sessionStorage.getItem(RESTORE_KEY)) ?? null;
  } catch {
    return null;
  }
};

// kode pendek seperti di History tiap section, mis. SEW-1A2B (sama dengan InspectionHistory)
const PREFIX = { CUTTING: "CUT", SEWING: "SEW", WASHING: "WSH", FINISHING: "FIN", PACKING: "PCK" };
const shortId = (item) => {
  if (item.displayId) return item.displayId; // Cutting dan Final punya kode sendiri
  const raw = String(item.id ?? "");
  const pre = PREFIX[String(item.section ?? "").toUpperCase()];
  return pre ? `${pre}-${raw.slice(0, 4).toUpperCase()}` : raw;
};

const submitter = (item) => String(item.submittedBy ?? item.submittedByName ?? "").trim();

const getTimestamp = (item) => {
  const value = item.createdAt || item.updatedAt;

  if (!value) return 0;

  const timestamp = new Date(value).getTime();

  return Number.isNaN(timestamp) ? 0 : timestamp;
};

/* =====================================================
   FETCH HISTORY BY SECTION
===================================================== */

const fetchSectionHistory = async (section, filters, signal) => {
  const records = [];

  let currentPage = 0;
  let totalPages = 1;

  do {
    if (signal.aborted) {
      throw new DOMException("Request aborted", "AbortError");
    }

    const params = new URLSearchParams();

    // Backend requires a valid section.
    params.set("section", section);
    params.set("page", String(currentPage));
    params.set("size", String(PAGE_SIZE_BACKEND));
    params.set("sortDirection", "DESC");

    if (filters.buyer !== "all") {
      params.set("buyer", filters.buyer);
    }

    if (filters.query.trim()) {
      params.set("style", filters.query.trim());
    }

    const result = await apiFetch(
      `/super-admin/inspections/paginated?${params.toString()}`,
      { signal }
    );

    if (Array.isArray(result?.content)) {
      records.push(...result.content);
    }

    totalPages = Math.max(
      1,
      Number(result?.totalPages ?? 1)
    );

    currentPage++;
  } while (currentPage < totalPages);

  return records;
};

const matches = (text, q) => !q || String(text ?? "").toLowerCase().includes(q.toLowerCase());
const code5 = (id) => String(id ?? "").replace(/-/g, "").slice(0, 5).toUpperCase();
const pretty = (v) => String(v ?? "").replace(/_/g, " ").trim();

// Cutting: satu inspeksi bisa berisi beberapa style -> diringkas jadi satu baris
const fetchCuttingHistory = async (filters, signal) => {
  const out = [];
  let page = 0;
  let totalPages = 1;
  do {
    const p = new URLSearchParams({ page: String(page), size: String(PAGE_SIZE_BACKEND), sortDirection: "DESC" });
    if (filters.buyer !== "all") p.set("buyer", filters.buyer);
    if (filters.query.trim()) p.set("style", filters.query.trim());
    const r = await apiFetch(`/super-admin/cutting-inspections/paginated?${p}`, { signal });
    out.push(...(Array.isArray(r?.content) ? r.content : []));
    totalPages = Math.max(1, Number(r?.totalPages ?? r?.page?.totalPages ?? 1));
    page++;
  } while (page < totalPages);

  return out.map((x) => {
    const items = x.items ?? [];
    const first = items[0];
    const qty = items.reduce((n, i) => n + (i.quantityInspect || 0), 0);
    const defect = items.reduce((n, i) => n + (i.quantityDefect || 0), 0);
    return {
      id: x.id,
      displayId: `CUT-${String(x.id).slice(0, 4).toUpperCase()}`,
      section: "CUTTING",
      buyer: first ? `${first.buyerName}${items.length > 1 ? ` +${items.length - 1}` : ""}` : "-",
      styleCode: first ? `${first.styleCode}${items.length > 1 ? ` +${items.length - 1}` : ""}` : "-",
      colorName: pretty(x.processCheck) || "-",
      lineName: "-",
      inspectQuantity: qty,
      totalDefect: defect,
      goodQc: Math.max(0, qty - defect),
      submittedBy: x.submittedByName ?? "",
      createdAt: x.createdAt,
    };
  });
};

// Final: PRE & FINAL (/all) dan IN LINE (paginated), digabung jadi satu daftar
const fetchFinalHistory = async (filters, signal) => {
  const q = filters.query.trim();
  const byBuyer = (x) => filters.buyer === "all" || String(x.buyerName ?? "").toLowerCase() === filters.buyer.toLowerCase();

  const pre = await apiFetch("/final/inspections/all", { signal }).then((d) => (Array.isArray(d) ? d : []));

  const inline = [];
  let page = 0;
  let totalPages = 1;
  do {
    const p = new URLSearchParams({ page: String(page), size: String(PAGE_SIZE_BACKEND) });
    if (q) p.set("keyword", q);
    const r = await apiFetch(`/final/inline-inspections/paginated?${p}`, { signal });
    inline.push(...(Array.isArray(r?.content) ? r.content : []));
    totalPages = Math.max(1, Number(r?.totalPages ?? r?.page?.totalPages ?? 1));
    page++;
  } while (page < totalPages);

  const rows = [];
  pre.filter(byBuyer).forEach((x) => {
    const style = x.styleCode ?? x.styles?.[0]?.styleCode ?? "";
    if (q && ![x.poNumber, x.buyerName, style, ...(x.styles ?? []).map((st) => st.styleCode)].some((t) => matches(t, q))) return;
    const qty = x.totalInspected ?? 0;
    const defect = x.totalDefect ?? 0;
    rows.push({
      id: x.id,
      displayId: x.poNumber?.trim() ? `PO ${x.poNumber.trim()}` : `FIN-${code5(x.id)}`,
      section: "FINAL",
      finalTab: "pre",
      dateOnly: true,
      buyer: x.buyerName ?? x.buyer ?? "",
      styleCode: style || "-",
      colorName: pretty(x.purposeLabel ?? x.purpose) || "-",
      lineName: x.inspectionResult ? (x.inspectionResult === "SHIPMENT_REJECT" ? "Reject" : "Release") : "No result",
      inspectQuantity: qty,
      totalDefect: defect,
      goodQc: Math.max(0, qty - defect),
      submittedBy: x.inspectedBy ?? "",
      createdAt: finalStamp(x),
    });
  });
  inline.filter(byBuyer).forEach((x) => {
    const qty = x.totalQtyInspect ?? 0;
    rows.push({
      id: x.id,
      displayId: `INL-${code5(x.id)}`,
      section: "FINAL",
      finalTab: "inline",
      dateOnly: true,
      buyer: x.buyerName ?? x.buyer ?? "",
      styleCode: x.styleCode ?? "-",
      colorName: `IN LINE ${pretty(x.purpose).replace(/^IN\s*LINE\s*/i, "")}`.trim(),
      lineName: x.lineName ?? "-",
      inspectQuantity: qty,
      totalDefect: null, // daftar inline dari backend tidak membawa total defect
      goodQc: null,
      submittedBy: x.inspector ?? "",
      createdAt: finalStamp(x),
    });
  });
  return rows;
};

const fetchAnySection = (section, filters, signal) =>
  section === "CUTTING"
    ? fetchCuttingHistory(filters, signal)
    : section === "FINAL"
      ? fetchFinalHistory(filters, signal)
      : fetchSectionHistory(section, filters, signal);

/* =====================================================
   MAIN HISTORY COMPONENT
===================================================== */

export default function History({ user, onMenu, focus, onOpenFinal }) {
  const [restored] = useState(readRestore);

  const nav = useContext(NavContext);
  // focus: dibuka dari Buyer performance (super admin) -> section, buyer, style, dan tanggal sudah terisi
  const [query, setQuery] = useState(restored?.query ?? (focus?.kind === "style" ? focus.name : ""));
  const [sort, setSort] = useState(restored?.sort ?? "recent");
  const [buyer, setBuyer] = useState(restored?.buyer ?? focus?.buyer ?? "all");
  const [onlyDate, setOnlyDate] = useState(restored?.onlyDate ?? focus?.date ?? "");
  // filter nama pengirim (dijalankan di aplikasi dari data yang sudah dimuat)
  const [by, setBy] = useState(restored?.by ?? "all");

  // Section selector.
  const [selectedSection, setSelectedSection] = useState(
    restored?.section ?? (focus?.section ? String(focus.section).toUpperCase() : "all"),
  );

  // Frontend pagination.
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  // Data.
  const [allData, setAllData] = useState([]);
  const [buyers, setBuyers] = useState([]);
  const [failedSections, setFailedSections] = useState([]); // section yang gagal dimuat

  // kartu yang dibuka (edit/hapus lewat halaman detail section) dan penanda muat ulang
  const [open, setOpen] = useState(null);

  useEffect(() => {
    sessionStorage.removeItem(RESTORE_KEY);
  }, []);

  const openFinal = (item) => {
    try {
      sessionStorage.setItem(
        RESTORE_KEY,
        JSON.stringify({ section: selectedSection, query, sort, buyer, onlyDate, by }),
      );
    } catch {
      /* diabaikan */
    }
    onOpenFinal({ key: item.id, tab: item.finalTab });
  };
  const [refresh, setRefresh] = useState(0);

  // Request state.
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  /* =====================================================
     FETCH DATA
  ===================================================== */

  useEffect(() => {
    const controller = new AbortController();

    const loadHistory = async () => {
      setLoading(true);
      setError("");
      setAllData([]);
      setBuyers([]);
      setFailedSections([]);

      try {
        // All Sections = satu permintaan per section; satu section gagal tidak menghilangkan yang lain.
        const sectionsToFetch =
          selectedSection === "all"
            ? SECTIONS.map((item) => item.value)
            : [selectedSection];

        const settled = await Promise.allSettled(
          sectionsToFetch.map((section) =>
            fetchAnySection(
              section,
              { buyer, query },
              controller.signal
            )
          )
        );

        if (controller.signal.aborted) return;

        const results = settled.map((r) => (r.status === "fulfilled" ? r.value : []));
        const failed = sectionsToFetch.filter((_, i) => settled[i].status === "rejected");
        if (failed.length === sectionsToFetch.length) {
          throw settled[0].reason ?? new Error("Failed to load inspection history.");
        }
        setFailedSections(failed);

        // Combine section results.
        const mergedRecords = results.flat();

        // Remove duplicate records.
        const uniqueRecords = Array.from(
          new Map(
            mergedRecords.map((item) => [item.id, item])
          ).values()
        );

        // Sort by inspection date.
        uniqueRecords.sort((a, b) => {
          const difference =
            getTimestamp(b) - getTimestamp(a);

          return sort === "oldest"
            ? -difference
            : difference;
        });

        setAllData(uniqueRecords);

        // Generate buyer filter options.
        const buyerNames = [
          ...new Set(
            uniqueRecords
              .map((item) => item.buyer)
              .filter(Boolean)
          ),
        ].sort((a, b) => a.localeCompare(b));

        setBuyers(buyerNames);
      } catch (err) {
        if (
          err?.name === "AbortError" ||
          controller.signal.aborted
        ) {
          return;
        }

        setAllData([]);
        setBuyers([]);

        setError(
          err?.message ||
          "Failed to load inspection history."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadHistory();

    return () => controller.abort();
  }, [selectedSection, query, buyer, sort, refresh]);

  /* =====================================================
     FILTER HANDLERS
  ===================================================== */

  const handleSearch = (value) => {
    setQuery(value);
    setPage(1);
  };

  const handleSection = (value) => {
    setSelectedSection(value);
    setBuyer("all");
    setBy("all");
    setPage(1);
  };

  const handleBuyer = (value) => {
    setBuyer(value);
    setPage(1);
  };

  const handleName = (value) => {
    setBy(value);
    setPage(1);
  };

  const handleSort = (value) => {
    setSort(value);
    setPage(1);
  };

  const handleSize = (value) => {
    setSize(value);
    setPage(1);
  };

  /* =====================================================
     FRONTEND PAGINATION
  ===================================================== */

  // tanggal dari Buyer performance: tampilkan hanya hari itu (WIB)
  const byDate = onlyDate
    ? allData.filter(
        (item) =>
          new Date(item.createdAt || item.updatedAt).toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" }) === onlyDate,
      )
    : allData;

  // nama pengirim yang ada di data (untuk pilihan filter)
  const names = useMemo(() => {
    // nama yang sama beda huruf besar/kecil digabung jadi satu pilihan
    const map = new Map();
    for (const n of [...allData.map(submitter), by === "all" ? "" : by]) {
      if (n && !map.has(n.toLowerCase())) map.set(n.toLowerCase(), n);
    }
    return [...map.values()].sort((a, b) => a.localeCompare(b));
  }, [allData, by]);

  const rows =
    by === "all"
      ? byDate
      : byDate.filter((item) => submitter(item).toLowerCase() === by.toLowerCase());

  const total = rows.length;

  const totalPages = Math.max(
    1,
    Math.ceil(total / size)
  );

  const currentPage = Math.min(page, totalPages);

  const startIndex = (currentPage - 1) * size;

  const data = rows.slice(
    startIndex,
    startIndex + size
  );

  /* =====================================================
     DISPLAY TITLE
  ===================================================== */

  const sectionTitle =
    selectedSection === "all"
      ? "ALL SECTIONS"
      : selectedSection;

  const title = sectionTitle;

  /* =====================================================
     DETAIL / EDIT / HAPUS (memakai halaman section yang sudah ada)
  ===================================================== */

  const EDITABLE = ["CUTTING", "SEWING", "WASHING", "FINISHING", "PACKING"];

  if (open) {
    const back = () => {
      setOpen(null);
      setRefresh((n) => n + 1); // daftar dimuat ulang setelah edit/hapus
    };

    return open.section === "CUTTING" ? (
      <CuttingHistory user={user} isAdmin openId={open.id} onExit={back} />
    ) : (
      <InspectionHistory
        user={user}
        section={open.section.toLowerCase()}
        lineIds={[]}
        isAdmin
        openId={open.id}
        onExit={back}
      />
    );
  }

  /* =====================================================
     RENDER
  ===================================================== */

  return (
    <main className="dash">
      <div className="dash-inner">
        <div className="hs">

          {/* HEADER */}
          <header className="hs-head">
            <div>
              <h1 className="hs-title">History</h1>
              <p className="dash-area">{title}</p>
            </div>

            {nav?.isAdmin ? (
              <PageMenu active="history" />
            ) : (
              <button
                type="button"
                className="burger"
                aria-label="Open menu"
                onClick={onMenu}
              >
                <span />
              </button>
            )}
          </header>

          {by !== "all" && (
            <p className="hs-note" role="status" style={{ margin: "0 0 12px", fontSize: 15, fontWeight: 600 }}>
              Showing entries by {by} ·{" "}
              <button
                type="button"
                onClick={() => handleName("all")}
                style={{ minHeight: 44, padding: "0 6px", font: "inherit", fontWeight: 700, color: "var(--indigo)", background: "none", border: 0, textDecoration: "underline", cursor: "pointer" }}
              >
                Show all names
              </button>
            </p>
          )}

          {onlyDate && (
            <p className="hs-note" role="status" style={{ margin: "0 0 12px", fontSize: 15, fontWeight: 600 }}>
              Showing {onlyDate} only ·{" "}
              <button
                type="button"
                onClick={() => { setOnlyDate(""); setPage(1); }}
                style={{ minHeight: 44, padding: "0 6px", font: "inherit", fontWeight: 700, color: "var(--indigo)", background: "none", border: 0, textDecoration: "underline", cursor: "pointer" }}
              >
                Show all dates
              </button>
            </p>
          )}

          {/* SEARCH AND FILTERS */}
          <div className="hs-tools">

            {/* SEARCH */}
            <label className="hs-search">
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
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>

              <input
                type="search"
                value={query}
                placeholder="Search by style..."
                aria-label="Search history"
                onChange={(e) =>
                  handleSearch(e.target.value)
                }
              />
            </label>

            {/* FILTERS */}
            <div className="hs-filters">

              {/* SECTION FILTER */}
              <select
                className="hs-select"
                value={selectedSection}
                aria-label="Filter by section"
                onChange={(e) =>
                  handleSection(e.target.value)
                }
              >
                <option value="all">All Sections</option>

                {SECTIONS.map((section) => (
                  <option
                    key={section.value}
                    value={section.value}
                  >
                    {section.label}
                  </option>
                ))}
              </select>

              {/* SORT FILTER */}
              <select
                className="hs-select"
                value={sort}
                aria-label="Sort history"
                onChange={(e) =>
                  handleSort(e.target.value)
                }
              >
                <option value="recent">Recent</option>
                <option value="oldest">Oldest</option>
              </select>

              {/* BUYER FILTER */}
              <select
                className="hs-select"
                value={buyer}
                aria-label="Filter by buyer"
                onChange={(e) =>
                  handleBuyer(e.target.value)
                }
              >
                <option value="all">All Buyers</option>

                {buyers.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>

              {/* NAME FILTER (pengirim) */}
              <select
                className="hs-select"
                value={by}
                aria-label="Filter by name"
                onChange={(e) => handleName(e.target.value)}
              >
                <option value="all">All Names</option>

                {names.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>

            </div>

            {/* DATE FILTER (satu hari, WIB) */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", margin: "-8px 0 16px" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 10, flex: "1 1 220px", minWidth: 0, fontSize: 16, fontWeight: 700, color: "#29345f" }}>
                <span style={{ whiteSpace: "nowrap" }}>Date</span>
                <input
                  type="date"
                  value={onlyDate}
                  max={new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" })}
                  aria-label="Filter by date"
                  onChange={(e) => { setOnlyDate(e.target.value); setPage(1); }}
                  style={{ flex: 1, minWidth: 0, height: 48, padding: "0 12px", border: "1px solid #dfe3f3", borderRadius: 14, background: "#fff", font: "inherit", fontSize: 16, fontWeight: 600, color: "#29345f", boxSizing: "border-box" }}
                />
              </label>
              {onlyDate && (
                <button
                  type="button"
                  onClick={() => { setOnlyDate(""); setPage(1); }}
                  style={{ minHeight: 48, padding: "0 16px", border: "1px solid #dfe3f3", borderRadius: 14, background: "#fff", font: "inherit", fontSize: 16, fontWeight: 700, color: "#3748a1", cursor: "pointer" }}
                >
                  All dates
                </button>
              )}
            </div>
          </div>

          {/* LOADING */}
          {loading && (
            <p className="hs-empty">
              Loading history...
            </p>
          )}

          {/* SEBAGIAN SECTION GAGAL */}
          {!loading && !error && failedSections.length > 0 && (
            <p className="hs-empty" role="status" style={{ color: "#c77700", fontWeight: 700 }}>
              Could not load: {failedSections.map((v) => SECTIONS.find((x) => x.value === v)?.label ?? v).join(", ")}. Showing the other sections.
            </p>
          )}

          {/* ERROR */}
          {!loading && error && (
            <p className="hs-empty" role="alert">
              {error}
            </p>
          )}

          {/* EMPTY STATE */}
          {!loading && !error && data.length === 0 && (
            <p className="hs-empty">
              No matching history found.
            </p>
          )}

          {/* HISTORY RECORDS */}
          {!loading && !error && data.length > 0 && (
            <>
              <ul className="hs-list">
                {data.map((item) => (
                  <li
                    key={item.id}
                    className={EDITABLE.includes(item.section) || (item.section === "FINAL" && onOpenFinal) ? "hs-card click" : "hs-card"}
                    style={EDITABLE.includes(item.section) || (item.section === "FINAL" && onOpenFinal) ? { cursor: "pointer" } : undefined}
                    {...(item.section === "FINAL" && onOpenFinal
                      ? {
                          role: "button",
                          tabIndex: 0,
                          "aria-label": `Open ${shortId(item)}`,
                          onClick: () => openFinal(item),
                          onKeyDown: (e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              openFinal(item);
                            }
                          },
                        }
                      : EDITABLE.includes(item.section)
                      ? {
                          role: "button",
                          tabIndex: 0,
                          "aria-label": `Open ${shortId(item)}`,
                          onClick: () => setOpen({ section: item.section, id: item.id }),
                          onKeyDown: (e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setOpen({ section: item.section, id: item.id });
                            }
                          },
                        }
                      : {})}
                  >
                    <span className="hs-id">
                      {shortId(item)}
                    </span>

                    <span className="hs-badges">
                      <span className="hs-badge buyer">
                        {item.buyer || "-"}
                      </span>
                    </span>

                    <span className="hs-meta">
                      {item.dateOnly ? formatDay(item.createdAt) : formatDate(item.createdAt)}
                    </span>

                    <span className="hs-meta">
                      {item.section || "-"}
                      {item.lineName && item.lineName !== "-" ? ` - ${item.lineName}` : ""}
                    </span>

                    <span className="hs-meta r">
                      {item.styleCode || "-"}
                      {" - "}
                      {item.colorName || "-"}
                    </span>

                    <span className="hs-meta">
                      {item.inspectQuantity ?? 0} pcs inspected
                      {" | "}
                      {item.totalDefect ?? "—"} defects
                      {" | "}
                      {item.goodQc ?? "—"} good QC
                    </span>

                    <span className="hs-by" aria-label="Submitted by" title={`Submitted by ${submitter(item)}`}>
                      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="8" r="4" />
                        <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
                      </svg>
                      <b>{submitter(item) || "-"}</b>
                    </span>
                  </li>
                ))}
              </ul>

              {/* PAGINATION */}
              <Pager
                total={total}
                page={currentPage}
                size={size}
                onPage={setPage}
                onSize={handleSize}
              />
            </>
          )}

        </div>
      </div>
    </main>
  );
}