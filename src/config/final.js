// Pilihan untuk form Final Inspection (halaman 1)
// value = nama enum di backend (FinalInspection )

export const FINAL_PURPOSES = [
    { value: "PRE_FINAL_20_PERCENT", label: "PRE FINAL 20%", kind: "pre", key: "preFinal20" },
    { value: "PRE_FINAL_60_PERCENT", label: "PRE FINAL 60%", kind: "pre", key: "preFinal60" },
    { value: "PRE_FINAL_80_PERCENT", label: "PRE FINAL 80%", kind: "pre", key: "preFinal80" },
    { value: "RE_FINAL_20_PERCENT", label: "RE FINAL 20%", kind: "re", key: "reFinal20", needs: "preFinal20" },
    { value: "RE_FINAL_60_PERCENT", label: "RE FINAL 60%", kind: "re", key: "reFinal60", needs: "preFinal60" },
    { value: "RE_FINAL_80_PERCENT", label: "RE FINAL 80%", kind: "re", key: "reFinal80", needs: "preFinal80" },
    { value: "FINAL_FACTORY", label: "FINAL FACTORY", kind: "final" },
];

// Nilai AQL harus ada (aktif) di tabel AQL backend. Samakan dengan data di database.
export const AQL_LEVELS = ["0.65", "1.0", "1.5", "2.5", "4.0", "6.5"];
export const DEFAULT_AQL_LEVEL = "1.5";

// progress = response GET /final/inspections/progress?poNumber= (boleh null)
export function purposeState(p, progress) {
    if (!progress) return { disabled: false, note: "" };
    if (p.kind === "pre" && progress[p.key]) return { disabled: true, note: "already done" };
    if (p.kind === "re") {
        if (!progress[p.needs]) return { disabled: true, note: "needs PRE FINAL first" };
        if (progress[p.key]) return {disabled: true, note: "already done" };
    }
    return { disabled: false, note: "" };
}
