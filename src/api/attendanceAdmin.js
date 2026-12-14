import { apiFetch } from "./client.js";
import { loadSession } from "../auth/session.js";

const isSuper = () => loadSession()?.user?.role === "super_admin";
const root = () => (isSuper() ? "/super-admin" : "/admin");
const lower = (v) => (v ? String(v).toLowerCase() : null);
const todayISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });

// jalankan fn untuk semua item dengan batas permintaan bersamaan; item gagal -> null
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const k = next++;
      try {
        out[k] = await fn(items[k], k);
      } catch {
        out[k] = null;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export async function fetchAttendanceByDate(date, signal) {
  const d = await apiFetch(`${root()}/attendance/date?date=${date}`, { signal });
  return (Array.isArray(d) ? d : []).map((a) => ({ ...a, section: lower(a.section), lines: a.lines ?? [] }));
}

export async function fetchAttendanceByUser(userId, signal) {
  const d = await apiFetch(`${root()}/attendance/user/${encodeURIComponent(userId)}`, { signal });
  return (Array.isArray(d) ? d : []).map((a) => ({ ...a, section: lower(a.section), lines: a.lines ?? [] }));
}

// produktivitas satu QC, memakai endpoint period (satu request untuk banyak hari)
const prodCache = new Map();
export const clearProductivityCache = () => prodCache.clear();

const EMPTY = { actual: 0, target: 0, rate: 0, effectiveMinutes: 0, slots: [] };

const shapeDay = (d) => {
  const s = d?.summary ?? {};
  return {
    actual: s.inspectedQuantity ?? 0,
    target: s.targetQuantity ?? 0,
    rate: s.productivityRate ?? 0,
    effectiveMinutes: s.effectiveMinutes ?? 0,
    slots: d?.hourlyProductivities ?? [],
  };
};

// CATATAN: backend mencari user dari USERNAME (bukan id) walau path-nya bernama {userId}.
// hasil: { "YYYY-MM-DD": { actual, target, rate, effectiveMinutes, slots } }
export async function fetchProductivityRange(username, start, end) {
  const list = await apiFetch(
    `${root()}/management/productivity/${encodeURIComponent(username)}/daily/period?startDate=${start}&endDate=${end}`,
  );
  const out = {};
  (Array.isArray(list) ? list : []).forEach((d) => {
    const date = String(d?.summary?.date ?? "").slice(0, 10);
    if (date) out[date] = shapeDay(d);
  });
  return out;
}

export async function fetchProductivity(username, date) {
  const key = `${username}|${date}`;
  if (prodCache.has(key)) return prodCache.get(key);
  const map = await fetchProductivityRange(username, date, date);
  const v = map[date] ?? EMPTY;
  if (date !== todayISO()) prodCache.set(key, v);
  return v;
}

export const correctAttendance = (id, body) =>
  apiFetch(
    isSuper() ? `/super-admin/attendance/status/correction/${id}` : `/admin/attendance/${id}/correction`,
    { method: "PUT", body },
  );

export const markAttendance = (body) =>
  apiFetch(isSuper() ? "/super-admin/attendance/status" : "/admin/attendance/correction", {
    method: "POST",
    body,
  });