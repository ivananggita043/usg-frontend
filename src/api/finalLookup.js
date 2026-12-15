import { apiFetch } from "./client.js";

const BASE = "/final/inspections";

const toList = (d) =>
  (Array.isArray(d) ? d : (d?.content ?? []))
    .map((x) => ({ id: x.id, name: String(x.name ?? "").trim() }))
    .filter((x) => x.id && x.name);

export const fetchFinalBuyers = (signal) =>
  apiFetch(`${BASE}/search/buyers`, { signal }).then(toList);

export const fetchFinalStyles = (buyerId, signal) =>
  apiFetch(`${BASE}/search/styles?buyerId=${encodeURIComponent(buyerId)}`, { signal }).then(toList);

export const fetchFinalColors = (styleId, signal) =>
  apiFetch(`${BASE}/search/colors?styleId=${encodeURIComponent(styleId)}`, { signal }).then(toList);

// { poNumber, preFinal20, reFinal20, preFinal60, reFinal60, preFinal80, reFinal80 }
export const fetchFinalProgress = (poNumber, signal) =>
  apiFetch(`${BASE}/progress?poNumber=${encodeURIComponent(poNumber)}`, { signal });

// [{ id, name, category }] urut sesuai backend (kategori, sort order, nama)
export const fetchFinalAccessories = (signal) => 
    apiFetch(`${BASE}/search/accessories`, { signal }).then((d) => 
        (Array.isArray(d) ? d : (d?.content ?? []))
            .map((x) => ({
                id: x.id,
                name: String(x.name ?? "").trim(),
                category: String(x.category ?? "OTHER").toUpperCase(),
            }))
            .filter((x) => x.id && x.name),
    );

// [{ id, name, areaId, areaName, category }] defect type untuk Final
export const fetchFinalDefects = (signal) => 
    apiFetch(`${BASE}/search/defects`, { signal }).then((d) =>
    (Array.isArray(d) ? d : (d?.content ?? []))
        .map((x) => ({
            id: x.id,
            name: String(x.name ?? "").trim(),
            areaId: x.areaId ?? null,
            areaName: x.areaName ? String(x.areaName).trim() : "",
            category: x.category ? String(x.category).toUpperCase() : "",
        }))
        .filter((x) => x.id && x.name),
    );