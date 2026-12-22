export const BACK_TO_LINE = {
  areas: [
    "NECK/COLLAR", "SHOULDER", "ARMHOLE", "ARMPIT", "SLEEVE", "SLEEVE CAP", "CUFF", "SLIT/VENT",
    "SLEEVE HEMMING", "BOTTOM HEMMING", "LINING", "FRONT/PLACKET", "OVERLOCK",
    "SIDE SEAM", "POCKET", "LABEL", "YOKE", "BACK BODY", "PLEAT/CUP NAT",
    "ZIPPER", "WAIST", "BLINSTITCH", "LOOP/RIBBON", "EMBROIDERY", "COMBO",
    "FRONT RISE", "BACK RISE", "PIPING", "BARTACK", "TACKING", "STAIN",
    "TRIMMING", "BUTTON", "ASCOLATE", "BUTTON HOLE", "SHADING", "SIZE SPEC",
    "YARNPULL", "HOLE",
  ],
  types: [
    "BROKEN STITCH", "DIMPLE", "EXPOSED", "FULLNESS", "GAPING OPEN", "HIGH-LOW",
    "HIKING", "LOOSE STITCH", "MISS PLACED", "MISSING", "NEEDLE CHEW", "NEEDLE HOLE",
    "OFF CENTER", "PLEATED", "POOR SAMPLE", "POOR SHAPE", "PUCKERING", "PULLING OUT", "RAW EDGE",
    "ROLLING OUT", "RUN OF STITCH", "SKIP STITCH", "SLANTED", "TWISTED",
    "UNBALANCE", "UNEVEN", "UNFULL STITCH", "UNKISSING", "UNMATCH",
    "UNREMOVED STITCH", "UNSTRAIGHT", "VISIBLE STITCH", "WRONG DIRECTION",
    "WRONG LABEL",
  ],
};

// Kategori yang hanya punya defect type (tanpa area)
export const TYPE_ONLY = {
  TRIMMING: ["UNCUT THREAD", "FRAYING"],
  STAIN: ["LINGKUNGAN", "OIL STAIN", "STREAK MARK", "CHEMICAL STAIN"],
  "FABRIC DEF": [
    "SLUB", "MISSING YARN", "KNOT", "FOREIGN YARN", "DOT STAIN", "THICK PICK",
    "LINE MARK", "HEAVY CREASE", "WHITE SPOT", "MISS PRINT",
  ],
  OTHERS: ["YARNPULL", "HOLE", "SHADING", "SIZE SPEC (+,- WRONG SIZE)", "OTHER"],
};

// Tab tambahan khusus section tertentu
export const SECTION_EXTRA = {
  washing: {
    label: "WASHING",
    types: ["HANDFEEL OOT", "COLOR BLEEDING", "OUT OF SHADE", "ODOR", "ABRASION"],
  },
  finishing: {
    label: "FINISHING",
    types: ["IRONING", "FOLDING", "HANDMADE"],
  },
};

// Section packing punya daftar defect sendiri (satu kategori, tanpa area)
export const PACKING_TYPES = [
  "WRONG QTY",
  "WRONG SIZE",
  "WRONG GARMENT",
  "POOR FOLDING",
  "MISSING HANGTAG",
  "WRONG STICKER P/B",
  "MISSING STICKER P/B",
  "DAMAGE POLYBAG",
  "WRONG POLYBAG",
  "HANGER",
  "ACCESSORIES",
];

// Section finishing punya kategori dan defect sendiri (tanpa area)
export const FINISHING_CATEGORIES = [
  {
    label: "IRONING",
    types: ["CREASEMARK", "PUCKERING", "POOR SHAPE", "SHINNY", "OTHER"],
  },
  {
    label: "FOLDING",
    types: ["WRONG H/T", "MISSING H/T", "POOR FOLDING", "UNBALANCE", "ACCESORIES", "POLYBAG"],
  },
  {
    label: "HANDMADE",
    types: ["BROKEN", "MISS PLACED", "INSECURE", "LOOSE TENSION", "OTHER"],
  },
];


// Gabungan defect type: Back to Line + Trimming + Stain + Fabric Def + Others (tanpa duplikat, urut abjad)
export const MERGED_TYPES = [
  ...new Set([...BACK_TO_LINE.types, ...Object.values(TYPE_ONLY).flat()]),
].sort((x, y) => x.localeCompare(y));

export function categoriesFor(section) {
  if (section === "packing") {
    return [{ key: "PACKING", label: "PACKING", kind: "type", types: PACKING_TYPES }];
  }

  // sewing / washing / finishing: kategori umum (BACK TO LINE, TRIMMING, STAIN, FABRIC DEF, OTHERS).
  // Kelimanya memakai area dan defect type yang sama (type dari semua kategori dilebur jadi satu daftar).
  const base = [
    "BACK TO LINE",
    ...Object.keys(TYPE_ONLY),
  ].map((label) => ({
    key: label,
    label,
    kind: "areaType",
    areas: BACK_TO_LINE.areas,
    types: MERGED_TYPES,
  }));

  if (section === "finishing") {
    // finishing mencakup defect semua section.
    // Kategori umum "BACK TO LINE" ditampilkan sebagai "DEFECT SEWING" (key tetap, jadi data tidak berubah).
    return [
      ...base.map((c) => (c.key === "BACK TO LINE" ? { ...c, label: "DEFECT SEWING" } : c)),
      { key: "WASHING", label: "WASHING", kind: "type", types: SECTION_EXTRA.washing.types },
      ...FINISHING_CATEGORIES.map((c) => ({
        key: c.label, label: c.label, kind: "type", types: c.types,
      })),
      { key: "PACKING", label: "PACKING", kind: "type", types: PACKING_TYPES },
    ];
  }

  const extra = SECTION_EXTRA[section];
  if (extra) base.push({ key: extra.label, label: extra.label, kind: "type", types: extra.types });
  // sewing dan washing: "BACK TO LINE" juga tampil sebagai "DEFECT SEWING" (hanya kata-katanya; key tetap)
  return base.map((c) => (c.key === "BACK TO LINE" ? { ...c, label: "DEFECT SEWING" } : c));
}