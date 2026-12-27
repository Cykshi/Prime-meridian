// Ancient & Pre-Modern Earth Timeline (4000 BCE -> 1500 CE)
// Eight balanced translucent strata with piecewise-linear mapping so every label
// fits cleanly without truncation and all ruler ticks & flares align to the pixel.

export const ANCIENT_MIN_YEAR = -4000; // 4000 BCE
export const ANCIENT_MAX_YEAR = 1500; // 1500 CE
export const DEFAULT_ANCIENT_HEIGHT = 17500000;

export function formatAncientYear(year) {
  const rounded = Math.round(year);
  if (rounded < 0) return `${Math.abs(rounded).toLocaleString()} BCE`;
  if (rounded === 0) return "1 CE";
  return `${rounded.toLocaleString()} CE`;
}

export const ANCIENT_ERAS = [
  {
    id: "neolithic",
    name: "Neolithic / Early Urban",
    shortLabel: "Early Urban",
    startYear: -4000,
    endYear: -3000,
    visualStartPct: 0,
    visualEndPct: 13.5,
    rangeLabel: "4000 – 3000 BCE",
    summary:
      "Earth's first cities rise along the Tigris, Euphrates, Nile, and Indus rivers as irrigation, metallurgy, and the earliest writing systems transform human society.",
    accent: "#d97706",
    glassFill: "rgba(217, 119, 6, 0.36)",
    glassActive: "rgba(245, 158, 11, 0.72)",
    defaultView: { lat: 29, lng: 44 },
  },
  {
    id: "early-bronze",
    name: "Early Bronze Age",
    shortLabel: "Early Bronze",
    startYear: -3000,
    endYear: -2000,
    visualStartPct: 13.5,
    visualEndPct: 27.0,
    rangeLabel: "3000 – 2000 BCE",
    summary:
      "Monumental pyramids rise in Egypt, planned brick metropolises flourish across the Indus Valley, and seafaring trade links Sumer, Dilmun, and Minoan Crete.",
    accent: "#ca8a04",
    glassFill: "rgba(202, 138, 4, 0.36)",
    glassActive: "rgba(234, 179, 8, 0.72)",
    defaultView: { lat: 27, lng: 52 },
  },
  {
    id: "late-bronze",
    name: "Late Bronze Age",
    shortLabel: "Late Bronze",
    startYear: -2000,
    endYear: -1200,
    visualStartPct: 27.0,
    visualEndPct: 39.5,
    rangeLabel: "2000 – 1200 BCE",
    summary:
      "An interconnected network of empires—New Kingdom Egypt, Hittites, Babylon, Mycenae, and Shang China—trades tin, copper, and diplomacy until the 1177 BCE collapse.",
    accent: "#0891b2",
    glassFill: "rgba(8, 145, 178, 0.36)",
    glassActive: "rgba(6, 182, 212, 0.72)",
    defaultView: { lat: 34, lng: 34 },
  },
  {
    id: "iron-age",
    name: "Iron Age",
    shortLabel: "Iron Age",
    startYear: -1200,
    endYear: -500,
    visualStartPct: 39.5,
    visualEndPct: 51.5,
    rangeLabel: "1200 – 500 BCE",
    summary:
      "Iron metallurgy spreads across Afro-Eurasia as Phoenician ships map the Mediterranean, Assyria and Zhou China expand, and Olmec and Chavín centers emerge in the Americas.",
    accent: "#0d9488",
    glassFill: "rgba(13, 148, 136, 0.36)",
    glassActive: "rgba(20, 184, 166, 0.72)",
    defaultView: { lat: 34, lng: 32 },
  },
  {
    id: "classical",
    name: "Classical Era",
    shortLabel: "Classical",
    startYear: -500,
    endYear: 200,
    visualStartPct: 51.5,
    visualEndPct: 66.0,
    rangeLabel: "500 BCE – 200 CE",
    summary:
      "Transcontinental empires—Persia, Greece, Rome, Maurya, Parthia, and Han China—forge the Silk Road and Indian Ocean networks while Maya and Teotihuacan cities rise.",
    accent: "#4f46e5",
    glassFill: "rgba(79, 70, 229, 0.38)",
    glassActive: "rgba(99, 102, 241, 0.76)",
    defaultView: { lat: 33, lng: 38 },
  },
  {
    id: "late-antiquity",
    name: "Late Antiquity",
    shortLabel: "Late Antiquity",
    startYear: 200,
    endYear: 600,
    visualStartPct: 66.0,
    visualEndPct: 76.5,
    rangeLabel: "200 – 600 CE",
    summary:
      "Gupta India enters a scientific golden age, Sasanian Persia, Byzantium, and Aksum command Red Sea and Silk Road trade, and Western Rome fractures in 476 CE.",
    accent: "#9333ea",
    glassFill: "rgba(147, 51, 234, 0.36)",
    glassActive: "rgba(168, 85, 247, 0.74)",
    defaultView: { lat: 28, lng: 45 },
  },
  {
    id: "medieval",
    name: "Medieval World",
    shortLabel: "Medieval",
    startYear: 600,
    endYear: 1300,
    visualStartPct: 76.5,
    visualEndPct: 90.0,
    rangeLabel: "600 – 1300 CE",
    summary:
      "Abbasid Baghdad, Tang & Song China, Byzantium, Chola India, Angkor, Mali, and the Mongol Empire weave Afro-Eurasia together across land caravans and monsoon seas.",
    accent: "#2563eb",
    glassFill: "rgba(37, 99, 235, 0.36)",
    glassActive: "rgba(59, 130, 246, 0.74)",
    defaultView: { lat: 30, lng: 56 },
  },
  {
    id: "late-medieval",
    name: "Late Medieval & Renaissance",
    shortLabel: "Late Medieval",
    startYear: 1300,
    endYear: 1500,
    visualStartPct: 90.0,
    visualEndPct: 100.0,
    rangeLabel: "1300 – 1500 CE",
    summary:
      "Ming treasure fleets sail the Indian Ocean, Ottoman and Italian Renaissance centers flourish, Timbuktu and Great Zimbabwe anchor African trade, and Aztec and Inca empires peak.",
    accent: "#db2777",
    glassFill: "rgba(219, 39, 119, 0.36)",
    glassActive: "rgba(236, 72, 153, 0.74)",
    defaultView: { lat: 26, lng: 40 },
  },
];

export function yearToPercent(year) {
  const clamped = Math.max(ANCIENT_MIN_YEAR, Math.min(ANCIENT_MAX_YEAR, year));
  for (const era of ANCIENT_ERAS) {
    if (clamped >= era.startYear && clamped <= era.endYear) {
      const t = (clamped - era.startYear) / (era.endYear - era.startYear);
      return era.visualStartPct + t * (era.visualEndPct - era.visualStartPct);
    }
  }
  return clamped <= ANCIENT_MIN_YEAR ? 0 : 100;
}

export function percentToYear(pct) {
  const clamped = Math.max(0, Math.min(100, pct));
  for (const era of ANCIENT_ERAS) {
    if (clamped >= era.visualStartPct && clamped <= era.visualEndPct) {
      const t =
        (clamped - era.visualStartPct) /
        (era.visualEndPct - era.visualStartPct);
      return Math.round(era.startYear + t * (era.endYear - era.startYear));
    }
  }
  return clamped <= 0 ? ANCIENT_MIN_YEAR : ANCIENT_MAX_YEAR;
}

export const ANCIENT_TURNING_POINTS = [
  {
    id: "first-writing",
    year: -3200,
    label: "~3200 BCE · First Writing",
    shortLabel: "First Writing",
    detail: "Cuneiform clay tablets in Uruk & early Egyptian hieroglyphs.",
  },
  {
    id: "bronze-age-collapse",
    year: -1177,
    label: "~1177 BCE · Bronze Age Collapse",
    shortLabel: "Bronze Age Collapse",
    detail: "Systemic collapse of Mycenaean, Hittite, and Levantine Bronze Age states.",
  },
  {
    id: "alexander",
    year: -330,
    label: "~330 BCE · Alexander's Conquests",
    shortLabel: "Alexander's Conquests",
    detail: "Macedonian armies topple Achaemenid Persia, linking Greece to the Indus.",
  },
  {
    id: "volcanic-winter-536",
    year: 536,
    label: "536 CE · Volcanic Winter",
    shortLabel: "536 CE Volcanic Winter",
    detail: "Global volcanic ash veil dims the Sun, triggering famine and the Plague of Justinian.",
  },
  {
    id: "mongol-empire",
    year: 1206,
    label: "1206 CE · Mongol Empire",
    shortLabel: "Mongol Empire",
    detail: "Genghis Khan unites the steppe, forging the largest contiguous land empire.",
  },
  {
    id: "black-death",
    year: 1347,
    label: "1347 CE · The Black Death",
    shortLabel: "The Black Death",
    detail: "Global bubonic plague pandemic reshapes Afro-Eurasian economies and society.",
  },
];

export const ANCIENT_JUMP_STOPS = [
  {
    year: -3200,
    label: "3200 BCE · First Writing",
    era: "Early Urban",
    note: "Uruk cuneiform, Predynastic Egypt, Caral–Supe & Yangshao",
    view: { lat: 29, lng: 46 },
  },
  {
    year: -2300,
    label: "2300 BCE · Akkad, Pyramids & Indus",
    era: "Early Bronze",
    note: "Sargon's Akkad, Old Kingdom Egypt, Mature Indus & Minoans",
    view: { lat: 27, lng: 52 },
  },
  {
    year: -1177,
    label: "1177 BCE · Bronze Age Collapse",
    era: "Late Bronze → Iron Age",
    note: "Sea Peoples, Fall of Hattusa & Mycenae, Shang & Olmec",
    view: { lat: 36, lng: 32 },
  },
  {
    year: -450,
    label: "450 BCE · Classical Mediterranean & Persia",
    era: "Classical",
    note: "Athens, Achaemenid Persia, Zhou China, Rome, Carthage & Nok",
    view: { lat: 35, lng: 32 },
  },
  {
    year: 100,
    label: "100 CE · Silk Road & Pax Romana",
    era: "Classical",
    note: "Rome, Han China, Parthia, Kushan, Aksum, Maya & Moche",
    view: { lat: 32, lng: 58 },
  },
  {
    year: 536,
    label: "536 CE · Volcanic Winter & Justinian",
    era: "Late Antiquity",
    note: "Byzantium, Sasanian Persia, Gupta India, Aksum & Teotihuacan",
    view: { lat: 34, lng: 38 },
  },
  {
    year: 1250,
    label: "1250 CE · Pax Mongolica & Timbuktu",
    era: "Medieval",
    note: "Mongol Empire, Mali, Angkor, Song China, Chola & Cahokia",
    view: { lat: 32, lng: 64 },
  },
  {
    year: 1450,
    label: "1450 CE · Ming, Inca, Aztec & Renaissance",
    era: "Late Medieval",
    note: "Inca Cusco, Aztec Tenochtitlan, Ming Beijing, Ottoman & Italy",
    view: { lat: 24, lng: 28 },
  },
];

export const ANCIENT_RULER_TICKS = [
  { year: -4000, label: "4000 BCE" },
  { year: -3000, label: "3000 BCE" },
  { year: -2000, label: "2000 BCE" },
  { year: -1200, label: "1200 BCE" },
  { year: -500, label: "500 BCE" },
  { year: 1, label: "1 CE" },
  { year: 600, label: "600 CE" },
  { year: 1000, label: "1000 CE" },
  { year: 1500, label: "1500 CE" },
];

export function getAncientEraForYear(year) {
  for (const era of ANCIENT_ERAS) {
    if (year >= era.startYear && year <= era.endYear) {
      return era;
    }
  }
  return year < ANCIENT_MIN_YEAR
    ? ANCIENT_ERAS[0]
    : ANCIENT_ERAS[ANCIENT_ERAS.length - 1];
}
