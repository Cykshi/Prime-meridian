// Real modern & early-modern world GeoJSON border snapshots (aourednik/historical-basemaps)
// stored locally under frontend/public/modern/borders/ for instant, zero-CORS loading.

export const MODERN_BORDER_SNAPSHOTS = [
  { year: 1500, url: "/modern/borders/world_1500.geojson", label: "1500 CE" },
  { year: 1530, url: "/modern/borders/world_1530.geojson", label: "1530 CE" },
  { year: 1600, url: "/modern/borders/world_1600.geojson", label: "1600 CE" },
  { year: 1650, url: "/modern/borders/world_1650.geojson", label: "1650 CE" },
  { year: 1700, url: "/modern/borders/world_1700.geojson", label: "1700 CE" },
  { year: 1715, url: "/modern/borders/world_1715.geojson", label: "1715 CE" },
  { year: 1783, url: "/modern/borders/world_1783.geojson", label: "1783 CE" },
  { year: 1800, url: "/modern/borders/world_1800.geojson", label: "1800 CE" },
  { year: 1815, url: "/modern/borders/world_1815.geojson", label: "1815 CE" },
  { year: 1880, url: "/modern/borders/world_1880.geojson", label: "1880 CE" },
  { year: 1900, url: "/modern/borders/world_1900.geojson", label: "1900 CE" },
  { year: 1914, url: "/modern/borders/world_1914.geojson", label: "1914 CE" },
  { year: 1920, url: "/modern/borders/world_1920.geojson", label: "1920 CE" },
  { year: 1930, url: "/modern/borders/world_1930.geojson", label: "1930 CE" },
  { year: 1938, url: "/modern/borders/world_1938.geojson", label: "1938 CE" },
  { year: 1945, url: "/modern/borders/world_1945.geojson", label: "1945 CE" },
  { year: 1960, url: "/modern/borders/world_1960.geojson", label: "1960 CE" },
  { year: 1994, url: "/modern/borders/world_1994.geojson", label: "1994 CE" },
  { year: 2000, url: "/modern/borders/world_2000.geojson", label: "2000 CE" },
  { year: 2010, url: "/modern/borders/world_2010.geojson", label: "2010–2026 CE" },
];

export function getModernBorderSnapshotByUrl(url) {
  return MODERN_BORDER_SNAPSHOTS.find((s) => s.url === url) || null;
}

export function getModernBorderSnapshotForYear(year) {
  if (year >= 2006) {
    return MODERN_BORDER_SNAPSHOTS[MODERN_BORDER_SNAPSHOTS.length - 1];
  }
  let best = MODERN_BORDER_SNAPSHOTS[0];
  let bestDist = Math.abs(year - best.year);
  for (let i = 1; i < MODERN_BORDER_SNAPSHOTS.length; i += 1) {
    const snap = MODERN_BORDER_SNAPSHOTS[i];
    const dist = Math.abs(year - snap.year);
    if (dist < bestDist) {
      best = snap;
      bestDist = dist;
    }
  }
  return best;
}

const MODERN_POLITY_RULES = [
  { pattern: /\b(united states|u\.s\.a|usa)\b/i, ids: ["united-states"] },
  { pattern: /\b(england|tudor)\b/i, ids: ["tudor-england", "stuart-britain", "british-empire", "united-kingdom"] },
  { pattern: /\b(scotland|stuart|great britain)\b/i, ids: ["stuart-britain", "british-empire", "united-kingdom"] },
  { pattern: /\b(united kingdom|british)\b/i, ids: ["british-empire", "united-kingdom", "stuart-britain", "tudor-england"] },
  { pattern: /\b(france|french|napoleon)\b/i, ids: ["french-kingdom-napoleon", "modern-france"] },
  { pattern: /\b(spain|spanish|castile|aragon|new spain|habsburg spain)\b/i, ids: ["spanish-empire", "modern-spain", "aztec-viceroyalty-mexico"] },
  { pattern: /\b(portugal|portuguese)\b/i, ids: ["portuguese-empire", "modern-portugal"] },
  { pattern: /\b(netherlands|dutch|united provinces|voc)\b/i, ids: ["dutch-republic-voc", "modern-netherlands"] },
  { pattern: /\b(germany|german|prussia|west germany|east germany)\b/i, ids: ["germany", "german-empire"] },
  { pattern: /\b(austria|habsburg|austro-hungar|holy roman)\b/i, ids: ["habsburg-austria"] },
  { pattern: /\b(italy|italian|sardinia|papal|venice)\b/i, ids: ["italy"] },
  { pattern: /\b(switzerland|swiss)\b/i, ids: ["switzerland"] },
  { pattern: /\b(sweden|norway|denmark|finland|iceland|kalmar)\b/i, ids: ["nordic-states"] },
  { pattern: /\b(poland|polish|lithuania)\b/i, ids: ["poland"] },
  { pattern: /\b(soviet|ussr)\b/i, ids: ["soviet-union"] },
  { pattern: /\b(russia|russian|muscovy)\b/i, ids: ["russian-federation", "russian-empire"] },
  { pattern: /\b(ottoman)\b/i, ids: ["ottoman-empire"] },
  { pattern: /\b(turkey|türkiye|turkiye)\b/i, ids: ["turkey"] },
  { pattern: /\b(mughal|mogul)\b/i, ids: ["mughal-empire"] },
  { pattern: /\b(maratha)\b/i, ids: ["maratha-confederacy"] },
  { pattern: /\b(india|british raj|hindustan)\b/i, ids: ["republic-of-india", "mughal-empire", "british-empire"] },
  { pattern: /\b(ming)\b/i, ids: ["ming-dynasty"] },
  { pattern: /\b(qing|manchu)\b/i, ids: ["qing-dynasty"] },
  { pattern: /\b(china|chinese|prc)\b/i, ids: ["peoples-republic-china", "qing-dynasty", "ming-dynasty"] },
  { pattern: /\b(tokugawa|edo)\b/i, ids: ["tokugawa-shogunate"] },
  { pattern: /\b(japan|japanese)\b/i, ids: ["modern-japan", "meiji-imperial-japan", "tokugawa-shogunate"] },
  { pattern: /\b(south korea|republic of korea|korea|joseon)\b/i, ids: ["south-korea"] },
  { pattern: /\b(safavid)\b/i, ids: ["safavid-empire"] },
  { pattern: /\b(iran|persia|qajar|afsharid)\b/i, ids: ["safavid-empire", "modern-iran"] },
  { pattern: /\b(saudi|arabia|nejd|hejaz)\b/i, ids: ["saudi-arabia"] },
  { pattern: /\b(united arab emirates|uae|trucial)\b/i, ids: ["uae"] },
  { pattern: /\b(egypt|mamluk)\b/i, ids: ["egypt-modern"] },
  { pattern: /\b(ethiopia|abyssinia)\b/i, ids: ["ethiopia-modern"] },
  { pattern: /\b(kongo|congo)\b/i, ids: ["kingdom-of-kongo"] },
  { pattern: /\b(songhai|songhay|mali|bornu|sokoto)\b/i, ids: ["songhai-sahel"] },
  { pattern: /\b(nigeria)\b/i, ids: ["nigeria"] },
  { pattern: /\b(south africa|cape colony|transvaal)\b/i, ids: ["south-africa"] },
  { pattern: /\b(kenya)\b/i, ids: ["kenya"] },
  { pattern: /\b(mexico|mexican|aztec)\b/i, ids: ["aztec-viceroyalty-mexico"] },
  { pattern: /\b(brazil|brazilian)\b/i, ids: ["brazil"] },
  { pattern: /\b(argentina|rio de la plata)\b/i, ids: ["argentina"] },
  { pattern: /\b(canada|canadian)\b/i, ids: ["canada"] },
  { pattern: /\b(australia|australian)\b/i, ids: ["australia"] },
  { pattern: /\b(indonesia|dutch east indies|majapahit|mataram)\b/i, ids: ["indonesia"] },
  { pattern: /\b(singapore|straits settlements)\b/i, ids: ["singapore"] },
];

const IGNORED_MODERN_BG =
  /\b(unclaimed|uninhabited|antarctica|pastoral nomads|hunter-gatherers|aboriginal|foragers)\b|^\?$/i;

export function isIgnoredModernFeature(props) {
  const rawName = (props?.NAME || "").trim();
  const rawSubject = (props?.SUBJECTO || "").trim();
  const combined = `${rawName} ${rawSubject}`.trim();
  if (!combined) return true;
  return IGNORED_MODERN_BG.test(rawName) || IGNORED_MODERN_BG.test(combined);
}

export function matchModernGeoJsonToNation(props, activeNations, allNations) {
  if (isIgnoredModernFeature(props)) return null;
  const rawName = (props?.NAME || "").trim();
  const rawSubject = (props?.SUBJECTO || "").trim();
  const combined = `${rawName} ${rawSubject}`.trim();

  const activeById = new Map(activeNations.map((n) => [n.id, n]));
  const allById = new Map(allNations.map((n) => [n.id, n]));

  // Match active civilizations for the current year first so England maps to Tudor (1550) -> Stuart (1688) -> British Empire (1776) -> UK (2026)
  for (const text of [rawName, combined]) {
    if (!text) continue;
    for (const rule of MODERN_POLITY_RULES) {
      if (rule.pattern.test(text)) {
        for (const id of rule.ids) {
          if (activeById.has(id)) return activeById.get(id);
        }
      }
    }
  }

  for (const text of [rawName, combined]) {
    if (!text) continue;
    for (const rule of MODERN_POLITY_RULES) {
      if (rule.pattern.test(text)) {
        for (const id of rule.ids) {
          if (allById.has(id)) return allById.get(id);
        }
      }
    }
  }

  const norm = rawName.toLowerCase();
  if (norm.length >= 4) {
    for (const nation of activeNations) {
      const base = nation.name.split(" · ")[0].split(" (")[0].toLowerCase().trim();
      if (base.length >= 4 && (norm.includes(base) || base.includes(norm))) {
        return nation;
      }
    }
  }

  return null;
}
