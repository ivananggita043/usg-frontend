
import { apiFetch } from "./client.js";

const BASE = "/final/inspections";

const toList = (d) =>
  (Array.isArray(d) ? d : (d?.content ?? []))
    .map((x) => ({ id: x.id, name: String(x.name ?? "").trim() }))
    .filter((x) => x.id && x.name);

const toNameList = (d) =>
  (Array.isArray(d) ? d : (d?.content ?? []))
    .map((x) => {
      if (typeof x === "string") {
        const name = x.trim();
        return { id: name, name };
      }

      return {
        id: x.id ?? x.name,
        name: String(x.name ?? "").trim(),
      };
    })
    .filter((x) => x.id && x.name);

export const fetchFinalBuyers = (signal) =>
  apiFetch(`${BASE}/search/buyers`, { signal }).then(toList);
export const fetchFinalStyles = (buyerId, signal) =>
  apiFetch(
    `${BASE}/search/styles?buyerId=${encodeURIComponent(buyerId)}`,
    { signal }
  ).then(toNameList);

export const fetchFinalColors = (styleId, signal) =>
  apiFetch(
    `${BASE}/search/colors?styleId=${encodeURIComponent(styleId)}`,
    { signal }
  ).then(toNameList);
export const fetchFinalProgress = (poNumber, signal) =>
  apiFetch(
    `${BASE}/progress?poNumber=${encodeURIComponent(poNumber)}`,
    { signal }
  );

export const fetchFinalAccessories = (signal) =>
  apiFetch(`${BASE}/search/accessories`, { signal }).then((d) =>
    (Array.isArray(d) ? d : (d?.content ?? []))
      .map((x) => ({
        id: x.id,
        name: String(x.name ?? "").trim(),
        category: String(x.category ?? "OTHER").toUpperCase(),
      }))
      .filter((x) => x.id && x.name)
  );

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
      .filter((x) => x.id && x.name)
  );
