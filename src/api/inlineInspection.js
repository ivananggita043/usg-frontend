import { apiDownload, apiFetch } from "./client.js";

const BASE = "/final/inline-inspections";

// POST /final/inline-inspections -> InlineInspectionResponse
export const createInlineInspection = (body) => apiFetch(BASE, { method: "POST", body });

// GET /final/inline-inspections/{id}/excel -> file Excel, langsung diunduh browser
export async function downloadInlineExcel(id) {
  const blob = await apiDownload(`${BASE}/${encodeURIComponent(id)}/excel`);
  const code = String(id ?? "").replace(/-/g, "").slice(0, 5).toUpperCase();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Inline-Inspection-${code || "file"}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// pesan backend (Indonesia) -> teks yang jelas untuk pengguna
export function friendlyInlineError(e) {
  const m = String(e?.message ?? "");
  if (/Color tidak sesuai/i.test(m))
    return "The color does not belong to the selected style. Go back to the first page and choose the color again.";
  if (/Style tidak sesuai/i.test(m))
    return "The style does not belong to the selected buyer. Go back to the first page and choose again.";
  if (/Qty Order harus lebih dari 0/i.test(m))
    return "Qty order must be more than 0. Go back to the first page and fill it in.";
  if (/section FINISHING/i.test(m))
    return "One of the defects cannot be used for an Inline inspection. Go back to the Defects page and choose another defect.";
  if (/Format JSON tidak valid/i.test(m))
    return "A date or a number in the form is not valid. Go back and check the dates (the year must have 4 digits) and the quantities.";
  return m || "Could not submit. Please try again.";
}

const RESULT = { PASS: "PASS", REJECT: "REJECT" };

// respons backend -> objek untuk halaman Success
export function inlineSuccessResult(draft, saved) {
  const code = String(saved.id ?? "").replace(/-/g, "").slice(0, 5).toUpperCase();
  const comments = saved.workmanshipComments ?? [];
  return {
    id: `#INL${code}`,
    section: "final",
    kind: "inline",
    submittedAt: saved.createdAt ?? new Date().toISOString(),
    rows: [
      ["Section", "Final · Inline"],
      ["Purpose", draft?.labels?.purpose ?? String(saved.purpose ?? "").replace("_", " ")],
      ["Line", saved.lineName ?? draft?.labels?.line ?? "-"],
      ["Buyer / Style", `${saved.buyerName ?? draft?.labels?.buyer ?? "-"} / ${saved.styleCode ?? draft?.labels?.style ?? "-"}`],
      ["Color", saved.colorName ?? draft?.labels?.color ?? "-"],
      ["Qty order / inspect", `${saved.qtyOrder ?? "-"} / ${saved.totalQtyInspect ?? "-"}`],
      ["Total defect", String(comments.reduce((s, c) => s + (c.quantity ?? 0), 0))],
      ["Result", RESULT[saved.inspectionResult] ?? "Not set"],
      ["Inspected by", saved.inspector || "-"],
    ],
    lines: comments.map(
      (c) => `${c.defectAreaName ? `${c.defectAreaName} · ` : ""}${c.defectName} ×${c.quantity}`,
    ),
  };
}