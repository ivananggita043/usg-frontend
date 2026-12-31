import { apiFetch } from "./client.js";
import { loadSession } from "../auth/session.js";
import { fetchProductivity } from "./attendanceAdmin.js";

/* Produktivitas satu QC per jam.
   - Hari ini, QC belum check-out: GET {root}/management/productivity/{USER ID}/live/summary dan /live/hourly
     (endpoint live mencari user dari ID; jam yang sudah selesai saja)
   - Selain itu: GET .../{USERNAME}/daily/period (mencari dari username; hanya hari yang sudah check-out)
   Slot per jam: { timeSlot, inspectedQuantity, target, achievementRate } */

const root = () => (loadSession()?.user?.role === "super_admin" ? "/super-admin" : "/admin");
const todayISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });
const num = (v) => (v == null || Number.isNaN(Number(v)) ? 0 : Number(v));

export async function fetchQcHourly({ userId, username, checkedOut }, date) {
  if (date !== todayISO() || checkedOut) {
    const p = await fetchProductivity(username, date);
    return { ...p, live: false };
  }
  const base = `${root()}/management/productivity/${encodeURIComponent(userId)}/live`;
  const [sum, hourly] = await Promise.all([apiFetch(`${base}/summary`), apiFetch(`${base}/hourly`)]);
  return {
    actual: num(sum?.inspectedQuantity),
    target: num(sum?.targetQuantity),
    rate: num(sum?.productivityRate),
    effectiveMinutes: num(sum?.effectiveMinutes),
    slots: Array.isArray(hourly) ? hourly : [],
    live: true,
  };
}
