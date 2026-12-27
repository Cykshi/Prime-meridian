// Modern Earth Timeline (1500 CE -> 2026 CE)
// Seven balanced translucent orbital strata with piecewise-linear mapping so every
// label fits cleanly without truncation and all 10 benchmarks & flares align.

export const MODERN_MIN_YEAR = 1500;
export const MODERN_MAX_YEAR = 2026;
export const DEFAULT_MODERN_HEIGHT = 18500000;

export function formatModernYear(year) {
  return `${Math.round(year)} CE`;
}

export const MODERN_ERAS = [
  {
    id: "discovery",
    name: "Age of Discovery & Gunpowder Empires",
    shortLabel: "Discovery",
    startYear: 1500,
    endYear: 1648,
    visualStartPct: 0,
    visualEndPct: 16,
    rangeLabel: "1500 – 1648 CE",
    summary:
      "Transoceanic galleons connect every inhabited continent while Tudor England, Ottoman Turkey, Safavid Persia, Mughal India, Ming China, and Habsburg Spain reshape world power.",
    accent: "#0ea5e9",
    glassFill: "rgba(14, 165, 233, 0.28)",
    glassActive: "rgba(56, 189, 248, 0.62)",
    defaultView: { lat: 28, lng: 28 },
  },
  {
    id: "scientific-rev",
    name: "Scientific Revolution & Global Trade",
    shortLabel: "Enlightenment",
    startYear: 1648,
    endYear: 1776,
    visualStartPct: 16,
    visualEndPct: 30,
    rangeLabel: "1648 – 1776 CE",
    summary:
      "The Peace of Westphalia, Stuart Britain's Glorious Revolution, Newton's physics, Qing China, Edo Japan, and Dutch VOC & East India trade forge the modern state system.",
    accent: "#3b82f6",
    glassFill: "rgba(59, 130, 246, 0.28)",
    glassActive: "rgba(96, 165, 250, 0.62)",
    defaultView: { lat: 38, lng: 14 },
  },
  {
    id: "revolutions-steam",
    name: "Revolutions, Railways & Steam",
    shortLabel: "Industrial",
    startYear: 1776,
    endYear: 1900,
    visualStartPct: 30,
    visualEndPct: 45,
    rangeLabel: "1776 – 1900 CE",
    summary:
      "Constitutional revolutions, coal-fired industry, steel railways, the Suez Canal, and submarine telegraph cables shrink travel and communication from months to minutes.",
    accent: "#6366f1",
    glassFill: "rgba(99, 102, 241, 0.28)",
    glassActive: "rgba(129, 140, 248, 0.62)",
    defaultView: { lat: 36, lng: 10 },
  },
  {
    id: "world-wars",
    name: "World Wars & Modern States",
    shortLabel: "World Wars",
    startYear: 1900,
    endYear: 1945,
    visualStartPct: 45,
    visualEndPct: 58,
    rangeLabel: "1900 – 1945 CE",
    summary:
      "Powered flight, the Panama Canal, and two global wars redraw world borders, ending centuries-old empires and culminating in the founding of the United Nations.",
    accent: "#8b5cf6",
    glassFill: "rgba(139, 92, 246, 0.28)",
    glassActive: "rgba(167, 139, 250, 0.62)",
    defaultView: { lat: 44, lng: 14 },
  },
  {
    id: "space-age",
    name: "Cold War & Space Age",
    shortLabel: "Space Age",
    startYear: 1945,
    endYear: 1991,
    visualStartPct: 58,
    visualEndPct: 74,
    rangeLabel: "1945 – 1991 CE",
    summary:
      "Decolonization births over a hundred sovereign nations, commercial jets span every ocean, and humanity launches satellites and walks on the Moon.",
    accent: "#06b6d4",
    glassFill: "rgba(6, 182, 212, 0.28)",
    glassActive: "rgba(34, 211, 238, 0.62)",
    defaultView: { lat: 28, lng: -40 },
  },
  {
    id: "digital-era",
    name: "Post–Cold War & Internet",
    shortLabel: "Digital Era",
    startYear: 1991,
    endYear: 2010,
    visualStartPct: 74,
    visualEndPct: 87,
    rangeLabel: "1991 – 2010 CE",
    summary:
      "Submarine fiber-optic cables and the World Wide Web wire the planet into one instant network as container shipping and megacities surge across Asia and the Global South.",
    accent: "#10b981",
    glassFill: "rgba(16, 185, 129, 0.28)",
    glassActive: "rgba(52, 211, 153, 0.62)",
    defaultView: { lat: 25, lng: 62 },
  },
  {
    id: "contemporary",
    name: "Contemporary World",
    shortLabel: "Contemporary",
    startYear: 2010,
    endYear: 2026,
    visualStartPct: 87,
    visualEndPct: 100,
    rangeLabel: "2010 – 2026 CE",
    summary:
      "Over 8 billion people connect via orbital constellations, subsea terabit fiber, clean energy transitions, and global real-time Earth observation from space.",
    accent: "#22d3ee",
    glassFill: "rgba(34, 211, 238, 0.30)",
    glassActive: "rgba(103, 232, 249, 0.68)",
    defaultView: { lat: 22, lng: 45 },
  },
];

export function modernYearToPercent(year) {
  const clamped = Math.max(MODERN_MIN_YEAR, Math.min(MODERN_MAX_YEAR, year));
  for (const era of MODERN_ERAS) {
    if (clamped >= era.startYear && clamped <= era.endYear) {
      const t = (clamped - era.startYear) / (era.endYear - era.startYear);
      return era.visualStartPct + t * (era.visualEndPct - era.visualStartPct);
    }
  }
  return clamped <= MODERN_MIN_YEAR ? 0 : 100;
}

export function modernPercentToYear(pct) {
  const clamped = Math.max(0, Math.min(100, pct));
  for (const era of MODERN_ERAS) {
    if (clamped >= era.visualStartPct && clamped <= era.visualEndPct) {
      const t =
        (clamped - era.visualStartPct) /
        (era.visualEndPct - era.visualStartPct);
      return Math.round(era.startYear + t * (era.endYear - era.startYear));
    }
  }
  return clamped <= 0 ? MODERN_MIN_YEAR : MODERN_MAX_YEAR;
}

export const MODERN_TURNING_POINTS = [
  {
    id: "tp-1526",
    year: 1526,
    label: "1526 CE · Battle of Panipat",
    detail: "Babur founds the Mughal Empire in northern India.",
  },
  {
    id: "tp-1588",
    year: 1588,
    label: "1588 CE · Spanish Armada",
    detail: "Tudor England repels Habsburg Spain's invasion fleet.",
  },
  {
    id: "tp-1688",
    year: 1688,
    label: "1688 CE · Glorious Revolution",
    detail: "Constitutional monarchy & Scientific Revolution peak.",
  },
  {
    id: "tp-1789",
    year: 1789,
    label: "1789 CE · French Revolution",
    detail: "Storming of the Bastille & Declaration of the Rights of Man.",
  },
  {
    id: "tp-1869",
    year: 1869,
    label: "1869 CE · Suez Canal Opens",
    detail: "Direct maritime link between Europe and Asia transforms shipping.",
  },
  {
    id: "tp-1945",
    year: 1945,
    label: "1945 CE · United Nations Founded",
    detail: "Post-WWII international order, decolonization, and jet aviation begin.",
  },
  {
    id: "tp-1969",
    year: 1969,
    label: "1969 CE · Apollo 11 Moon Landing",
    detail: "Humanity walks on the Moon while ARPANET sends its first packet.",
  },
  {
    id: "tp-1991",
    year: 1991,
    label: "1991 CE · Dawn of the Web",
    detail: "Cold War ends and the public World Wide Web opens at CERN.",
  },
];

export const MODERN_JUMP_STOPS = [
  {
    year: 1500,
    label: "1500 CE · Age of Discovery & Early Modern Empires",
    era: "Age of Discovery",
    note: "Tudor England, Ottomans, Safavids, Ming China, Spanish & Portuguese routes",
    view: { lat: 28, lng: 18 },
  },
  {
    year: 1600,
    label: "1600 CE · Tudors, Ottomans, Mughals & Global Trade",
    era: "Age of Discovery",
    note: "Elizabeth I, Akbar the Great, East India Company, VOC & Manila Galleons",
    view: { lat: 30, lng: 42 },
  },
  {
    year: 1688,
    label: "1688 CE · Glorious Revolution & Scientific Revolution",
    era: "Enlightenment",
    note: "Stuart Britain, Louis XIV, Qing Kangxi, Tokugawa Edo & Aurangzeb's Mughal peak",
    view: { lat: 40, lng: 16 },
  },
  {
    year: 1776,
    label: "1776 CE · Age of Revolutions & Industrial Dawn",
    era: "Industrial",
    note: "United States founded, British steam power, Qing China & Russian Empire",
    view: { lat: 38, lng: -45 },
  },
  {
    year: 1850,
    label: "1850 CE · Railways, Telegraph & Steam Age",
    era: "Industrial",
    note: "Iron steamships, transcontinental rails & first submarine telegraph cables",
    view: { lat: 42, lng: 8 },
  },
  {
    year: 1914,
    label: "1914 CE · World Empires & Early 20th Century",
    era: "World Wars",
    note: "Panama Canal opens, global imperial zenith & outbreak of WWI",
    view: { lat: 40, lng: 16 },
  },
  {
    year: 1945,
    label: "1945 CE · Post-WWII Order & United Nations",
    era: "Space Age",
    note: "UN charter signed, decolonization wave & commercial jet aviation",
    view: { lat: 36, lng: -22 },
  },
  {
    year: 1969,
    label: "1969 CE · Space Age & Apollo 11",
    era: "Space Age",
    note: "Moon landing from Kennedy Space Center, Baikonur & global satellites",
    view: { lat: 28, lng: -72 },
  },
  {
    year: 1991,
    label: "1991 CE · Post–Cold War & Dawn of the Internet",
    era: "Digital Era",
    note: "World Wide Web at CERN, fiber-optic cables & new Eurasian republics",
    view: { lat: 46, lng: 18 },
  },
  {
    year: 2026,
    label: "2026 CE · Contemporary World",
    era: "Contemporary World",
    note: "Global shipping, flight corridors, subsea fiber & orbital Earth science",
    view: { lat: 22, lng: 45 },
  },
];

export const MODERN_RULER_TICKS = [
  { year: 1500, label: "1500" },
  { year: 1600, label: "1600" },
  { year: 1688, label: "1688" },
  { year: 1776, label: "1776" },
  { year: 1850, label: "1850" },
  { year: 1914, label: "1914" },
  { year: 1945, label: "1945" },
  { year: 1969, label: "1969" },
  { year: 1991, label: "1991" },
  { year: 2026, label: "2026" },
];

export function getModernEraForYear(year) {
  for (const era of MODERN_ERAS) {
    if (year >= era.startYear && year <= era.endYear) {
      return era;
    }
  }
  return year < MODERN_MIN_YEAR
    ? MODERN_ERAS[0]
    : MODERN_ERAS[MODERN_ERAS.length - 1];
}

// Live conquest, dynasty & geopolitical shift ticker displayed during PLAY timelapse
export const MODERN_TIMELAPSE_TICKER = [
  { year: 1500, headline: "1500 · PORTUGUESE CAPE ROUTE & GLOBAL MARITIME AGE" },
  { year: 1501, headline: "1501 · SAFAVID EMPIRE UNIFIES PERSIA" },
  { year: 1521, headline: "1521 · NEW SPAIN & MANILA GALLEON SILVER NETWORK" },
  { year: 1526, headline: "1526 · MUGHAL EMPIRE FOUNDED AT PANIPAT" },
  { year: 1534, headline: "1534 · TUDOR REFORMATION · ACT OF SUPREMACY" },
  { year: 1571, headline: "1571 · BATTLE OF LEPANTO IN THE MEDITERRANEAN" },
  { year: 1588, headline: "1588 · DEFEAT OF THE SPANISH ARMADA" },
  { year: 1600, headline: "1600 · EAST INDIA COMPANY CHARTERED IN LONDON" },
  { year: 1603, headline: "1603 · TOKUGAWA SHOGUNATE & STUART BRITAIN BEGIN" },
  { year: 1644, headline: "1644 · QING DYNASTY SUCCEEDS MING CHINA" },
  { year: 1648, headline: "1648 · PEACE OF WESTPHALIA · SOVEREIGN NATION-STATES" },
  { year: 1653, headline: "1653 · TAJ MAHAL COMPLETED IN MUGHAL AGRA" },
  { year: 1688, headline: "1688 · GLORIOUS REVOLUTION & SCIENTIFIC REVOLUTION" },
  { year: 1721, headline: "1721 · PETER THE GREAT PROCLAIMS RUSSIAN EMPIRE" },
  { year: 1776, headline: "1776 · UNITED STATES DECLARES INDEPENDENCE" },
  { year: 1789, headline: "1789 · FRENCH REVOLUTION RESHAPES EUROPE" },
  { year: 1812, headline: "1812 · NAPOLEONIC EMPIRE AT EUROPEAN PEAK" },
  { year: 1815, headline: "1815 · CONGRESS OF VIENNA REDRAWS EUROPE" },
  { year: 1857, headline: "1857 · END OF THE MUGHAL EMPIRE" },
  { year: 1868, headline: "1868 · MEIJI RESTORATION MODERNIZES JAPAN" },
  { year: 1869, headline: "1869 · SUEZ CANAL LINKS EUROPE & ASIA" },
  { year: 1871, headline: "1871 · GERMAN EMPIRE UNIFIED IN CENTRAL EUROPE" },
  { year: 1914, headline: "1914 · PANAMA CANAL OPENS · OUTBREAK OF WORLD WAR I" },
  { year: 1922, headline: "1922 · OTTOMAN EMPIRE DISSOLVED · USSR FORMED" },
  { year: 1939, headline: "1939 · WORLD WAR II EXPANDS ACROSS EURASIA & PACIFIC" },
  { year: 1945, headline: "1945 · POST-WWII ORDER & UNITED NATIONS FOUNDED" },
  { year: 1947, headline: "1947 · INDEPENDENCE & PARTITION OF INDIA" },
  { year: 1949, headline: "1949 · PEOPLE'S REPUBLIC OF CHINA FOUNDED" },
  { year: 1960, headline: "1960 · YEAR OF AFRICA — GLOBAL DECOLONIZATION WAVE" },
  { year: 1969, headline: "1969 · APOLLO 11 MOON LANDING & DAWN OF ARPANET" },
  { year: 1989, headline: "1989 · FALL OF THE BERLIN WALL · WORLD WIDE WEB" },
  { year: 1991, headline: "1991 · DISSOLUTION OF THE USSR · 15 NEW REPUBLICS" },
  { year: 2010, headline: "2010 · GLOBAL SUBSEA FIBER & MEGACITY ERA" },
  { year: 2023, headline: "2023 · CHANDRAYAAN-3 LUNAR SOUTH POLE & ORBITAL EARTH" },
];

export function getActiveTimelapseTicker(year) {
  let latest = MODERN_TIMELAPSE_TICKER[0];
  for (let i = 0; i < MODERN_TIMELAPSE_TICKER.length; i += 1) {
    if (MODERN_TIMELAPSE_TICKER[i].year <= year) {
      latest = MODERN_TIMELAPSE_TICKER[i];
    } else {
      break;
    }
  }
  return latest;
}
