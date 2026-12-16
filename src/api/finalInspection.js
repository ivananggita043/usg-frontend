import { apiDownload, apiFetch } from "./client.js";

// Genersl inspection level II. Tidak ada pilihannya di desain, jadi dikirim tetap.
// Backend menerima "I", "II", atau "III".
export const INSPECTION_LEVEL = "II";

// POST /final/inspections -> FinalInspectionResponse
export const createFinalInspection = (body) => 
    apiFetch("/final/inspections", { method: "POST", body });

const RESULT = {
    SHIPMENT_RELEASE: "SHIPMENT RELEASE",
    SHIPMENT_REJECT: "SHIPMENT REJECT",
};

// Pesan backend (Indonesia) -> teks yang jelas untuk pengguna
export function friendlyFinalError(e) {
    const m = String(e?.message ?? "");
    if (/AQL level tidak ditemukan/i.test(m))
        return "The selected AQL level is not availabel. Go Back to the first page and chose another AQL level.";
    if (/sampling code|sampling plan/i.test(m))
        return "No AQL sampling plan matches this lot size and AQL level. Check the quantities and the AQL level on the first page.";
    if (/PO Number wajib/i.test(m))
        return "PO number is required for this purpose. Go back to the first page and fill it in.";
    if (/sudah pernah dibuat/i.test(m))
        return "This purpose was already submitted for this PO number. Go back to the first page and choose another purpose or PO number.";
    if (/Re-Final tidak dapat dilakukan/i.test(m))
        return "RE FINAL can only be done after the matching PRE FINAL exists for this PO.";
    if (/Format JSON tidak valid/i.test(m))
        return "A date or a number in the form is not valid. Go back to the first page and check the dates (the year must have 4 digits) and the quantities.";
    return m || "Could not submit. Please try again.";
}

// respons backend -> objel untuk halaman Succes
export function finalSuccessResult(draft, saved) {
    const major = saved.totalMajor ?? draft?.counts?.major ?? 0;
    const minor = saved.totalMinor ?? draft?.counts?.minor ?? 0;
    const code = String(saved.id ?? "").replace(/-/g, "").slice(0, 5).toUpperCase();
    const po = String(saved.poNumber ?? draft?.request?.poNumber ?? "").trim();
    return {
        id: po ? `#${po}` : `#FIN${code}`, // nomor PO; kode hanya cadangan kalau PO kosong
        section: "final",
        submittedAt: new Date().toISOString(),
        rows: [
            ["Section", "Final"],
            ["Purpose", saved.purposeLabel ?? draft?.labels?.buyer ?? "-"],
            ["PO", saved.poNumber || "-"],
            ["Buyer / Style", `${saved.buyerName ?? draft?.labels?.buyer ?? "-"} / ${saved.styleCode ?? draft?.labels?.style ?? "-" }`],
            ["Lot / batch size", String(saved.lotBatchSize ?? draft?.totals?.name ?? "-")],
            ["AQL / Level", `${saved.aqlLevel ?? "-"} / ${saved.inspectionLevel ?? "-"}`],
            ["Sample size", String(saved.samplingSampleSize ?? "-")],
            ["Major / Minor", `${major} / ${minor}`],
            ["Accept / Reject", `${saved.acceptanceNumber ?? "-"} / ${saved.rejectionNumber ?? "-"}`],
            ["Result", RESULT[saved.inspectionResult] ?? "-"],
            ["Inspected by", saved.inspectedBy || "-"],
        ],
        lines: (saved.defects ?? []).map(
            (d) =>
                `${d.defectAreaName ? `${d.defectAreaName} · ` : ""}${d.defectName} · ${
                    d.severity === "MAJOR" ? "Major" : "Minor"
                } ×${d.quantity}`,
        ),
    };
}

// GET /final/inspections/{id}/export -> file Excel, langsung diunduh browser
export async function downloadFinalExcel(id, poNumber) {
  const blob = await apiDownload(`/final/inspections/${encodeURIComponent(id)}/export`);
  const safe = String(poNumber ?? "").trim().replace(/[\\/:*?"<>|\s]+/g, "-");
  const name = safe ? `Final-Inspection-${safe}.xlsx` : "final-inspection.xlsx";
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}