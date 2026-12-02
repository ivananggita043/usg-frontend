export const SECTIONS = {
  cutting: { label: "Cutting", frequency: "daily", flow: "cutting" },
  sewing: { label: "Sewing", frequency: "hourly", flow: "standard" }, // section yang dicek per jam
  washing: { label: "Washing", frequency: "hourly", flow: "standard" }, // section yang dicek per jam
  finishing: { label: "Finishing", frequency: "hourly", flow: "standard" }, // section yang dicek per jam
  packing: { label: "Packing", frequency: "daily", flow: "standard" },
  final: { label: "Final", frequency: "daily", flow: "final" },
};

// 24 jam kerja: slot 00.00 sampai 23.00 (slot terakhir 23.00 – 00.00)
export const WORK_HOURS = { start: 0, end: 24 };

const pad = (n) => String(n).padStart(2, "0");

export const hourSlots = () =>
  Array.from({ length: WORK_HOURS.end - WORK_HOURS.start }, (_, i) => WORK_HOURS.start + i);

export const hourLabel = (h) => `${pad(h)}.00 – ${pad((h + 1) % 24)}.00`;

// nilai yang dikirim ke backend: "10:00-11:00"
export const hourValue = (h) => `${pad(h)}:00-${pad((h + 1) % 24)}:00`;

// ---- aturan input per jam (sama dengan backend: InspectionService.validateInspectionTimeSlot) ----
export const GRACE_MINUTES = 30; // batas toleransi setelah slot berakhir
const TZ = "Asia/Jakarta";

// menit sejak 00.00 WIB
export const jakartaMinutes = (d = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const h = Number(parts.find((p) => p.type === "hour").value) % 24;
  const m = Number(parts.find((p) => p.type === "minute").value);
  return h * 60 + m;
};

// slot yang boleh diinput sekarang: sudah berkahir dan belum lewat toleransi
export const openHours = (d = new Date()) => {
  const now = jakartaMinutes(d);
  return hourSlots().filter((h) => {
    const end = (h + 1) * 60;
    return now >= end && now <= end + GRACE_MINUTES;
  });
};

// slot berikutnya : jam yang sedang berjalan, terbuka saat jamnya berakhir
export const nextSlot = (d = new Date()) => {
  const h = Math.floor(jakartaMinutes(d) / 60);
  return { hour: h, opensAt: (h + 1) % 24 };
};



