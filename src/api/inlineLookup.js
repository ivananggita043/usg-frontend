import { apiFetch } from "./client.js";

const BASE = "/final/inline-inspections";

const toList = (d) =>
  (Array.isArray(d) ? d : (d?.content ?? []))
    .map((x) => ({
      id: x.id,
      name: String(x.name ?? "").trim(),
      category: x.category ? String(x.category).toUpperCase() : "",
    }))
    .filter((x) => x.id && x.name);

// category pada line = section line itu (SEWING / FINISHING)
export const fetchInlineLines = (signal) => apiFetch(`${BASE}/search/lines`, { signal }).then(toList);

export const fetchInlineBuyers = (signal) => apiFetch(`${BASE}/search/buyers`, { signal }).then(toList);

export const fetchInlineStyles = (buyerId, signal) =>
  apiFetch(`${BASE}/search/styles?buyerId=${encodeURIComponent(buyerId)}`, { signal }).then(toList);

export const fetchInlineColors = (styleId, signal) =>
  apiFetch(`${BASE}/search/colors?styleId=${encodeURIComponent(styleId)}`, { signal }).then(toList);


const listOf = (d) => (Array.isArray(d) ? d : (d?.content ?? []));

// [{ id, name, category }] aksesori (kategori LABEL, TRIM, LIN, PACKING)
export const fetchInlineAccessories = (signal) =>
  apiFetch(`${BASE}/search/accessories`, { signal }).then((d) =>
    listOf(d)
      .map((x) => ({
        id: x.id,
        name: String(x.name ?? "").trim(),
        category: String(x.category ?? "OTHER").toUpperCase(),
      }))
      .filter((x) => x.id && x.name),
  );

// [{ id, name, areaId, areaName, category }] defect type (hanya section FINISHING, aturan backend)
export const fetchInlineDefects = (signal) =>
  apiFetch(`${BASE}/search/defects`, { signal }).then((d) =>
    listOf(d)
      .map((x) => ({
        id: x.id,
        name: String(x.name ?? "").trim(),
        areaId: x.areaId ?? null,
        areaName: x.areaName ? String(x.areaName).trim() : "",
        category: x.category ? String(x.category).toUpperCase() : "",
      }))
      .filter((x) => x.id && x.name),
  );