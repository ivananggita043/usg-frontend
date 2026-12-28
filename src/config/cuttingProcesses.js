export const PANELS = [
  "BACK", "BKYK", "PCT",
  "FRONT", "COLLAR", "PLT",
  "SLEEVE", "CUFF", "TAB",
];

export const CUTTING_PROCESSES = [
  {
    key: "marker",
    label: "MARKER",
    defects: [
      "Overlapping", "Not clear print", "Pattern not same",
      "Wrong qty", "No Allowance/Matching", "Other",
    ],
  },
  {
    key: "fabric",
    label: "FABRIC",
    defects: [
      "Inconsistent color", "Off shade", "Thick pick", "Broken",
      "Crease mark", "Stain", "Dot stain", "Yarnpull", "Miss print",
      "Foreign yarn", "Bowing", "Skewing", "Line", "Less crinkle",
      "Knot", "Other",
    ],
  },
  {
    key: "spreading",
    label: "SPREADING",
    defects: [
      "Length Sorter", "Width Sorter", "Weavy",
      "Wrong Side", "Improper fabric spreading", "Other",
    ],
  },
  {
    key: "cutting",
    label: "CUTTING",
    defects: [
      "Smaller from pattern", "Bigger from pattern", "No notch",
      "Wrong Notch", "Notch to Deep", "Uneven cutting", "Unbalance",
      "Unmatch", "Poor shape", "Yarnpull", "Shifted center line", "Other",
    ],
  },
  {
    key: "fuse",
    label: "FUSE",
    defects: [
      "Bubbling", "Strike-Through", "Not enough againts pattern",
      "Wrong position", "Weaving Defect", "Dirty", "Thread",
      "Delimination", "IL folded", "Missing IL", "Other",
    ],
  },
  {
    key: "bundle",
    label: "BUNDLE & NUMBERING",
    defects: ["Wrong Number", "Wrong ticket bundle", "Other"],
  },
];