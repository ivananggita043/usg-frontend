import { apiFetch } from "./client.js";
import { clearBuyers } from "./buyers.js";

const BASE = "/super-admin/buyers";

export async function listBuyers() {
  const d = await apiFetch(`${BASE}/all`);
  return (Array.isArray(d) ? d : (d?.content ?? []))
    .map((b) => ({ id: b.id, name: String(b.name ?? "").trim() }))
    .filter((b) => b.id && b.name);
}

export async function addBuyer(name) {
  const b = await apiFetch(BASE, { method: "POST", body: { name } });
  clearBuyers();
  return { id: b.id, name: String(b.name ?? name).trim() };
}

export async function renameBuyer(id, name) {
  const b = await apiFetch(`${BASE}/${id}`, { method: "PUT", body: { name } });
  clearBuyers();
  return { id: b?.id ?? id, name: String(b?.name ?? name).trim() };
}

export async function deleteBuyer(id) {
  await apiFetch(`${BASE}/${id}`, { method: "DELETE" });
  clearBuyers();
}