import { useContext, useEffect, useState } from "react";
import { apiFetch } from "../api/client.js";
import "./History.css";
import Pager from "./Pager.jsx";
import PageMenu, { NavContext } from "./PageMenu.jsx";

/* =====================================================
   SECTION CONFIGURATION
===================================================== */

const SECTIONS = [
  { value: "SEWING", label: "Sewing" },
  { value: "FINISHING", label: "Finishing" },
  { value: "WASHING", label: "Washing" },
  { value: "PACKING", label: "Packing" },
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

// kode pendek seperti di History tiap section, mis. SEW-1A2B (sama dengan InspectionHistory)
const PREFIX = { SEWING: "SEW", WASHING: "WSH", FINISHING: "FIN", PACKING: "PCK" };
const shortId = (item) => {
  const raw = String(item.id ?? "");
  const pre = PREFIX[String(item.section ?? "").toUpperCase()];
  return pre ? `${pre}-${raw.slice(0, 4).toUpperCase()}` : raw;
};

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

/* =====================================================
   MAIN HISTORY COMPONENT
===================================================== */

export default function History({ user, onMenu, focus }) {
  const nav = useContext(NavContext);
  // focus: dibuka dari Buyer performance (super admin) -> section, buyer, style, dan tanggal sudah terisi
  const [query, setQuery] = useState(focus?.kind === "style" ? focus.name : "");
  const [sort, setSort] = useState("recent");
  const [buyer, setBuyer] = useState(focus?.buyer ?? "all");
  const [onlyDate, setOnlyDate] = useState(focus?.date ?? "");

  // Section selector.
  const [selectedSection, setSelectedSection] = useState(
    focus?.section ? String(focus.section).toUpperCase() : "all",
  );

  // Frontend pagination.
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  // Data.
  const [allData, setAllData] = useState([]);
  const [buyers, setBuyers] = useState([]);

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

      try {
        // All Sections means four separate valid backend requests.
        const sectionsToFetch =
          selectedSection === "all"
            ? SECTIONS.map((item) => item.value)
            : [selectedSection];

        const results = await Promise.all(
          sectionsToFetch.map((section) =>
            fetchSectionHistory(
              section,
              { buyer, query },
              controller.signal
            )
          )
        );

        if (controller.signal.aborted) return;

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
  }, [selectedSection, query, buyer, sort]);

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
    setPage(1);
  };

  const handleBuyer = (value) => {
    setBuyer(value);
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
  const rows = onlyDate
    ? allData.filter(
        (item) =>
          new Date(item.createdAt || item.updatedAt).toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" }) === onlyDate,
      )
    : allData;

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

            </div>
          </div>

          {/* LOADING */}
          {loading && (
            <p className="hs-empty">
              Loading history...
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
                    className="hs-card"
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
                      {formatDate(item.createdAt)}
                    </span>

                    <span className="hs-meta">
                      {item.section || "-"}
                      {" - "}
                      {item.lineName || "-"}
                    </span>

                    <span className="hs-meta r">
                      {item.styleCode || "-"}
                      {" - "}
                      {item.colorName || "-"}
                    </span>

                    <span className="hs-meta">
                      {item.inspectQuantity ?? 0} pcs inspected
                      {" | "}
                      {item.totalDefect ?? 0} defects
                      {" | "}
                      {item.goodQc ?? 0} good QC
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