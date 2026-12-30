import { apiDownload, apiFetch } from "./client.js";
import { AQL_LEVELS, DEFAULT_AQL_LEVEL } from "../config/final.js";
export const INSPECTION_LEVELS = ["I", "II", "III"];

// POST /final/inspections -> FinalInspectionResponse
export const createFinalInspection = (body) =>
    apiFetch("/final/inspections", { method: "POST", body });

// PUT /final/inspections/{id} -> FinalInspectionResponse (admin dan super admin)
export const updateFinalInspection = (id, body) =>
    apiFetch(`/final/inspections/${encodeURIComponent(id)}`, { method: "PUT", body });

// DELETE /final/inspections/{id}
export const deleteFinalInspection = (id) =>
    apiFetch(`/final/inspections/${encodeURIComponent(id)}`, { method: "DELETE" });

// Data Final dari server -> draft yang sama dengan isian halaman 1-4, supaya form bisa diedit.
// null = tidak bisa diedit di form ini (mis. lebih dari satu style).
export function finalToDraft(saved) {
    const styles = saved?.styles ?? [];
    if (styles.length > 1) return null;
    const st = styles[0];
    const rows = (st?.colors ?? []).map((c, i) => ({
        key: `e${i}`,
        colorId: c.styleColorId ?? "",
        order: String(c.qtyOrder ?? ""),
        ready: String(c.qtyReady ?? ""),
    }));
    const aql = AQL_LEVELS.find((a) => Number(a) === Number(saved.aqlLevel)) ?? DEFAULT_AQL_LEVEL;
    const form = {
        purpose: saved.purpose,
        aql,
        inspectionLevel: saved.inspectionLevel ?? "II",
        po: saved.poNumber ?? "",
        date: String(saved.inspectionDate ?? "").slice(0, 10),
        delivery: String(saved.deliveryDate ?? "").slice(0, 10),
        buyerId: saved.buyerId ?? "",
        styleId: st?.styleId ?? "",
        fabric: saved.contentFabric ?? "",
        rows: rows.length ? rows : [{ key: "e0", colorId: "", order: "", ready: "" }],
    };
    const accessories = (saved.accessories ?? []).filter((a) => a.accessoryId && a.status);
    const acc = Object.fromEntries(accessories.map((a) => [a.accessoryId, a.status]));
    const defects = (saved.defects ?? []).map((d, i) => ({
        key: `e${i}`,
        cat: "",
        areaKey: d.defectAreaId ?? "_none",
        defectId: d.defectTypeId,
        name: d.defectName ?? "",
        areaName: d.defectAreaName ?? "",
        severity: d.severity,
        qty: String(d.quantity ?? ""),
    }));
    return {
        form,
        acc,
        defects,
        counts: { major: saved.totalMajor ?? 0, minor: saved.totalMinor ?? 0 },
        extra: {
            carton: saved.cartonSampling == null ? "" : String(saved.cartonSampling),
            inspector: saved.inspectedBy ?? "",
            comment: saved.additionalComment ?? "",
        },
        request: {
            inspectionDate: form.date,
            inspectionLevel: form.inspectionLevel,
            poNumber: form.po.trim(),
            deliveryDate: form.delivery || null,
            buyerId: form.buyerId,
            contentFabric: form.fabric.trim() || null,
            purpose: form.purpose,
            aqlLevel: Number(form.aql),
            styles: [
                {
                    styleId: form.styleId,
                    colors: form.rows.map((r) => ({
                        styleColorId: r.colorId,
                        qtyOrder: Number(r.order),
                        qtyReady: Number(r.ready || 0),
                    })),
                },
            ],
            accessories: accessories.map((a) => ({ accessoryId: a.accessoryId, status: a.status })),
            defects: defects.map((d) => ({
                defectTypeId: d.defectId,
                severity: d.severity,
                quantity: Number(d.qty),
            })),
        },
    };
}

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
            ["Buyer / Style", `${saved.buyerName ?? draft?.labels?.buyer ?? "-"} / ${saved.styleCode ?? draft?.labels?.style ?? "-"}`],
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
                `${d.defectAreaName ? `${d.defectAreaName} · ` : ""}${d.defectName} · ${d.severity === "MAJOR" ? "Major" : "Minor"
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