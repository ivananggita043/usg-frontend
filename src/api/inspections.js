
import { useEffect, useState } from "react";
import { apiFetch } from "./client.js";
import { hourLabel, hourValue } from "../config/sections.js";
import { buyerIdOf } from "./buyers.js";
import { loadSession } from "../auth/session.js";

const base = () => {
  const role = loadSession()?.user?.role;
  return role === "super_admin"
    ? "/super-admin/inspections"
    : role === "admin"
      ? "/admin/inspections"
      : "/user/inspections";
};

export const SECTION_ENUM = {
  sewing: "SEWING",
  washing: "WASHING",
  finishing: "FINISHING",
  packing: "PACKING",
};

export const PREFIX = {
  sewing: "SEW",
  washing: "WSH",
  finishing: "FIN",
  packing: "PCK",
};

// label kategori di form -> enum backend
const CATEGORY_ENUM = {
  "BACK TO LINE": ["DEFECT_SEWING", "DEFECT_BACK_TO_LINE"],
  "DEFECT SEWING": ["DEFECT_SEWING", "DEFECT_BACK_TO_LINE"],
  TRIMMING: "DEFECT_TRIMMING",
  STAIN: "DEFECT_STAIN",
  "FABRIC DEF": "DEFECT_FABRIC",
  OTHERS: "DEFECT_OTHERS",
  WASHING: "DEFECT_WASHING",
  FINISHING: "DEFECT_FINISHING",
};

const norm = (s) =>
  String(s ?? "").trim().toUpperCase().replace(/\s+/g, " ");

const normArea = (s) => norm(s).replace(/\s*\/\s*/g, "/");

const catIs = (t, cat) =>
  cat == null
    ? t.category == null
    : [].concat(cat).includes(String(t.category ?? "").toUpperCase());

const pad2 = (n) => String(n).padStart(2, "0");

const localISO = (d) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/* ---------- daftar defect type dari database ---------- */
let defectCache = null;

export const loadDefectTypes = () =>
(defectCache ??= apiFetch(`${base()}/defects/search`)
  .then((d) => (Array.isArray(d) ? d : []))
  .catch((e) => {
    defectCache = null;
    throw e;
  }));

// cari baris defect di database untuk satu pilihan { category, area, type }
export function matchDefectType(all, section, d) {
  const sec = SECTION_ENUM[section];
  const cat = CATEGORY_ENUM[norm(d.category)];
  const name = norm(d.type);
  const area = normArea(d.area);

  const byName = all.filter((t) => norm(t.name) === name);
  const pick = (list) => list.find((t) => t.section === sec) ?? list[0];

  return (
    pick(
      byName.filter(
        (t) => catIs(t, cat) && normArea(t.areaName) === area
      )
    ) ??
    pick(
      byName.filter(
        (t) => normArea(t.areaName) === normArea(d.category)
      )
    ) ??
    pick(byName.filter((t) => normArea(t.areaName) === area)) ??
    pick(byName.filter((t) => catIs(t, cat)))
  );
}

// { category, area, type, count } -> { defectTypeId, quantity }
async function resolveDefects(section, defects) {
  if (!defects.length) return [];

  const all = await loadDefectTypes();
  const missing = [];
  const sum = new Map();

  defects.forEach((d) => {
    const hit = matchDefectType(all, section, d);

    if (!hit) {
      missing.push(d.area ? `${d.area} · ${d.type}` : d.type);
      return;
    }

    sum.set(hit.id, (sum.get(hit.id) ?? 0) + d.count);
  });

  if (missing.length) {
    throw new Error(
      `Defect not found in database: ${missing.join(", ")}`
    );
  }

  return [...sum].map(([defectTypeId, quantity]) => ({
    defectTypeId,
    quantity,
  }));
}

/* ---------- kirim hasil QC ---------- */
export async function createInspection(section, job) {
  const inspect = Number(job.inspect);
  const transfer = Number(job.transfer) || 0;
  const defects = await resolveDefects(section, job.defects ?? []);
  const totalDefect = defects.reduce((s, d) => s + d.quantity, 0);

  if (!job.lineId) {
    throw new Error("This account has no line assigned.");
  }

  if (totalDefect > inspect) {
    throw new Error(
      `Total defect (${totalDefect}) cannot exceed QTY inspect (${inspect}).`
    );
  }

  if (transfer > inspect) {
    throw new Error("Transfer cannot exceed QTY inspect.");
  }

  return apiFetch("/user/inspections", {
    method: "POST",
    body: {
      buyerId: job.buyerId || (await buyerIdOf(job.buyer)),
      styleCode: job.style,
      colorName: job.color,
      lineId: job.lineId,
      inspectedQuantity: inspect,
      transferQuantity: transfer,
      inspectionTimeSlot:
        job.hour != null ? hourValue(job.hour) : undefined,
      defects,
      handfeel: job.handfeel,
      grade: job.grade,
      washingType: job.washingType,
      process: job.process,
      qtyCheckCartonToday: job.cartons,
    },
  });
}

/* ---------- deduplikasi request /all ---------- */
const inspectionRequests = new Map();

function withAbort(promise, signal) {
  if (!signal) return promise;

  if (signal.aborted) {
    return Promise.reject(
      new DOMException("Aborted", "AbortError")
    );
  }

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      signal.removeEventListener("abort", onAbort);
      reject(new DOMException("Aborted", "AbortError"));
    };

    signal.addEventListener("abort", onAbort, { once: true });

    promise.then(
      (data) => {
        signal.removeEventListener("abort", onAbort);
        if (!signal.aborted) resolve(data);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        if (!signal.aborted) reject(error);
      }
    );
  });
}

export const fetchMyInspections = (section, signal) => {
  const sectionEnum = SECTION_ENUM[section];

  if (!sectionEnum) {
    return Promise.reject(
      new Error(`Invalid inspection section: ${section}`)
    );
  }

  const key = `${base()}::${sectionEnum}`;
  let request = inspectionRequests.get(key);

  if (!request) {
    request = apiFetch(
      `${base()}/all?section=${sectionEnum}`
    ).then((data) => (Array.isArray(data) ? data : []));

    inspectionRequests.set(key, request);

    request.then(
      () => {
        if (inspectionRequests.get(key) === request) {
          inspectionRequests.delete(key);
        }
      },
      () => {
        if (inspectionRequests.get(key) === request) {
          inspectionRequests.delete(key);
        }
      }
    );
  }

  return withAbort(request, signal);
};

// satu data lengkap (dengan daftar defect)
export const fetchInspectionById = (id, signal) =>
  apiFetch(`${base()}/${encodeURIComponent(id)}`, { signal });

// satu halaman (page mulai 0, size maksimal 100)
export const fetchInspectionsPage = (
  section,
  page,
  size,
  signal
) => {
  const sectionEnum = SECTION_ENUM[section];

  if (!sectionEnum) {
    return Promise.reject(
      new Error(`Invalid inspection section: ${section}`)
    );
  }

  return apiFetch(
    `${base()}/paginated?section=${sectionEnum}&page=${page}&size=${size}`,
    { signal }
  );
};

export const updateInspection = async (id, body) => {
  const { buyerName, ...rest } = body;

  const payload =
    rest.buyerId || !buyerName
      ? rest
      : { ...rest, buyerId: await buyerIdOf(buyerName) };

  return apiFetch(`${base()}/${id}`, {
    method: "PUT",
    body: payload,
  });
};

export const deleteInspection = (id) =>
  apiFetch(`${base()}/${id}`, { method: "DELETE" });

/* ---------- semua data untuk summary ---------- */
export function useInspections(section, enabled) {
  const [state, setState] = useState({
    list: [],
    loading: enabled,
    error: "",
  });

  useEffect(() => {
    if (!enabled) return;

    const ctrl = new AbortController();

    setState((s) => ({
      ...s,
      loading: true,
      error: "",
    }));

    fetchMyInspections(section, ctrl.signal)
      .then((data) =>
        setState({
          list: Array.isArray(data) ? data : [],
          loading: false,
          error: "",
        })
      )
      .catch((e) => {
        if (e?.name === "AbortError") return;

        setState((s) => ({
          ...s,
          loading: false,
          error: e.message || "Failed to load data.",
        }));
      });

    return () => ctrl.abort();
  }, [section, enabled]);

  return state;
}

/* ---------- pagination Recent Check ---------- */
export function useInspectionsPage(section, enabled, page = 0) {
  const [state, setState] = useState({
    list: [],
    totalPages: 0,
    totalElements: 0,
    loading: false,
    error: "",
  });

  useEffect(() => {
    if (!enabled || !SECTION_ENUM[section]) return;

    const ctrl = new AbortController();

    setState((s) => ({
      ...s,
      loading: true,
      error: "",
    }));

    fetchInspectionsPage(section, page, 10, ctrl.signal)
      .then((data) => {
        setState({
          list: data?.content ?? [],
          totalPages: data?.page?.totalPages ?? 0,
          totalElements: data?.page?.totalElements ?? 0,
          loading: false,
          error: "",
        });
      })
      .catch((e) => {
        if (e?.name === "AbortError") return;

        setState((s) => ({
          ...s,
          loading: false,
          error: e.message || "Failed to load data.",
        }));
      });

    return () => ctrl.abort();
  }, [section, enabled, page]);

  return state;
}

// "10.00 – 11.00" -> 10
const hourOfSlot = (slot) => {
  const m = /^(\d{1,2})[.:]/.exec(slot ?? "");
  return m ? Number(m[1]) : null;
};

// bentuk sama dengan userDay(): { summary, checks }
export function inspectionUserDay(list, section, iso) {
  const rows = list
    .filter((x) => x.inspectionDate === iso)
    .sort(
      (a, b) =>
        new Date(b.createdAt) - new Date(a.createdAt)
    );

  let qty = 0;
  let insp = 0;
  let defect = 0;

  const checks = rows.map((x) => {
    const t = new Date(x.createdAt);

    insp += x.inspectQuantity || 0;
    defect += x.totalDefect || 0;

    qty += ["sewing", "finishing"].includes(section)
      ? x.transferQuantity || 0
      : x.inspectQuantity || 0;

    return {
      id: `${PREFIX[section]}-${String(x.id).slice(0, 4).toUpperCase()}`,
      hour: hourOfSlot(x.inspectionTimeSlot) ?? t.getHours(),
      time: `${pad2(t.getHours())}.${pad2(t.getMinutes())}`,
      status: x.totalDefect > 0 ? "Defect" : "Pass",
      style: x.styleCode,
      buyer: x.buyerName,
      qty: x.inspectQuantity,
      defect: x.totalDefect || 0,
      process: x.washingType
        ? x.washingType[0] +
        x.washingType.slice(1).toLowerCase()
        : x.process === "WASH"
          ? "Wash"
          : x.process === "NON_WASH"
            ? "Non-wash"
            : undefined,
    };
  });

  return {
    summary: {
      inspections: rows.length,
      defect,
      pieces: insp,
      defectPct: insp
        ? +((defect / insp) * 100).toFixed(1)
        : 0,
      qty,
    },
    checks,
  };
}
