// Real historical GeoJSON border snapshots (aourednik/historical-basemaps, CC0/open-source)
// stored locally under frontend/public/ancient/borders/ for zero-latency, zero-CORS loading.

export const HISTORICAL_BORDER_SNAPSHOTS = [
  { year: -4000, url: "/ancient/borders/world_bc4000.geojson", label: "4000 BCE" },
  { year: -3000, url: "/ancient/borders/world_bc3000.geojson", label: "3000 BCE" },
  { year: -2000, url: "/ancient/borders/world_bc2000.geojson", label: "2000 BCE" },
  { year: -1500, url: "/ancient/borders/world_bc1500.geojson", label: "1500 BCE" },
  { year: -1000, url: "/ancient/borders/world_bc1000.geojson", label: "1000 BCE" },
  { year: -500, url: "/ancient/borders/world_bc500.geojson", label: "500 BCE" },
  { year: -323, url: "/ancient/borders/world_bc323.geojson", label: "323 BCE" },
  { year: -200, url: "/ancient/borders/world_bc200.geojson", label: "200 BCE" },
  { year: -1, url: "/ancient/borders/world_bc1.geojson", label: "1 BCE" },
  { year: 100, url: "/ancient/borders/world_100.geojson", label: "100 CE" },
  { year: 200, url: "/ancient/borders/world_200.geojson", label: "200 CE" },
  { year: 400, url: "/ancient/borders/world_400.geojson", label: "400 CE" },
  { year: 500, url: "/ancient/borders/world_500.geojson", label: "500 CE" },
  { year: 600, url: "/ancient/borders/world_600.geojson", label: "600 CE" },
  { year: 800, url: "/ancient/borders/world_800.geojson", label: "800 CE" },
  { year: 1000, url: "/ancient/borders/world_1000.geojson", label: "1000 CE" },
  { year: 1200, url: "/ancient/borders/world_1200.geojson", label: "1200 CE" },
  { year: 1279, url: "/ancient/borders/world_1279.geojson", label: "1279 CE" },
  { year: 1400, url: "/ancient/borders/world_1400.geojson", label: "1400 CE" },
  { year: 1492, url: "/ancient/borders/world_1492.geojson", label: "1492 CE" },
];

export function getBorderSnapshotForYear(year) {
  let best = HISTORICAL_BORDER_SNAPSHOTS[0];
  let bestDist = Math.abs(year - best.year);
  for (let i = 1; i < HISTORICAL_BORDER_SNAPSHOTS.length; i += 1) {
    const snap = HISTORICAL_BORDER_SNAPSHOTS[i];
    const dist = Math.abs(year - snap.year);
    if (dist < bestDist) {
      best = snap;
      bestDist = dist;
    }
  }
  return best;
}

// Explicit synonym/substring rules mapping historical-basemaps NAME / SUBJECTO -> dossier civilization IDs
const POLITY_MATCH_RULES = [
  { pattern: /\b(roman empire|roman republic|western roman|rome)\b/i, ids: ["roman-republic-empire"] },
  { pattern: /\b(eastern roman|byzantine|byzantium)\b/i, ids: ["byzantine", "roman-republic-empire"] },
  { pattern: /\b(achaemenid|persian empire)\b/i, ids: ["achaemenid-persia"] },
  { pattern: /\b(sasanian|sassanid|sassanian)\b/i, ids: ["sasanian-persia"] },
  { pattern: /\b(parthia|parthian)\b/i, ids: ["parthia"] },
  { pattern: /\b(median|medes|media)\b/i, ids: ["median-empire"] },
  { pattern: /\b(han empire|han dynasty|western han|eastern han|han)\b/i, ids: ["han-china"] },
  { pattern: /\b(tang empire|tang dynasty|tang)\b/i, ids: ["tang-china"] },
  { pattern: /\b(song empire|song dynasty|northern song|southern song|sung)\b/i, ids: ["song-china"] },
  { pattern: /\b(ming empire|ming dynasty|ming)\b/i, ids: ["ming-china"] },
  { pattern: /\b(shang)\b/i, ids: ["shang-china"] },
  { pattern: /\b(zhou|zhoa|chou|warring states|spring and autumn)\b/i, ids: ["zhou-china"] },
  { pattern: /\b(qin|ch'in)\b/i, ids: ["qin-china"] },
  { pattern: /\b(yuan|il-khanate|ilkhanate|golden horde|chagatai|mongol)\b/i, ids: ["mongol", "liao-jin-yuan"] },
  { pattern: /\b(liao|jin dynasty|western xia|jurchen|khitan)\b/i, ids: ["liao-jin-yuan"] },
  { pattern: /\b(sui|three kingdoms|wei|wu|shu|jin empire|northern wei)\b/i, ids: ["three-kingdoms-jin"] },
  { pattern: /\b(yangshao|dawenkou)\b/i, ids: ["yangshao-dawenkou"] },
  { pattern: /\b(longshan|xia|erlitou)\b/i, ids: ["longshan-xia"] },
  { pattern: /\b(old kingdom|middle kingdom|lower egypt|upper egypt|egyptian|egypt)\b/i, ids: ["ancient-egypt-new", "ancient-egypt-old", "predynastic-egypt", "ptolemaic-egypt"] },
  { pattern: /\b(ptolemaic|ptolemy)\b/i, ids: ["ptolemaic-egypt"] },
  { pattern: /\b(hyksos)\b/i, ids: ["hyksos"] },
  { pattern: /\b(sumer|uruk|ur|lagash)\b/i, ids: ["sumer", "ur-iii"] },
  { pattern: /\b(akkad|akkadian)\b/i, ids: ["akkad-babylon"] },
  { pattern: /\b(neo-babylon|chaldean)\b/i, ids: ["neo-babylon"] },
  { pattern: /\b(kassite)\b/i, ids: ["kassite-babylon"] },
  { pattern: /\b(babylon|babylonia)\b/i, ids: ["akkad-babylon", "neo-babylon", "kassite-babylon"] },
  { pattern: /\b(assyria|assyrian)\b/i, ids: ["assyria"] },
  { pattern: /\b(hittite|hatti)\b/i, ids: ["hittite"] },
  { pattern: /\b(mitanni|hurrian)\b/i, ids: ["mitanni"] },
  { pattern: /\b(canaan|ugarit)\b/i, ids: ["canaanite"] },
  { pattern: /\b(elam|elamite)\b/i, ids: ["elam"] },
  { pattern: /\b(urartu|van)\b/i, ids: ["urartu"] },
  { pattern: /\b(lydia|phrygia)\b/i, ids: ["lydia-phrygia"] },
  { pattern: /\b(phoenicia|tyre|sidon|byblos)\b/i, ids: ["phoenicia"] },
  { pattern: /\b(carthage|carthaginian|punic)\b/i, ids: ["carthage"] },
  { pattern: /\b(israel|judah|judea|david and solomon)\b/i, ids: ["israel-judah"] },
  { pattern: /\b(minoan|crete)\b/i, ids: ["minoan"] },
  { pattern: /\b(mycenae|mycenaean)\b/i, ids: ["mycenaean"] },
  { pattern: /\b(macedonia|alexander|antigonid)\b/i, ids: ["macedonia-alexander", "classical-greece"] },
  { pattern: /\b(seleucid)\b/i, ids: ["seleucid-empire"] },
  { pattern: /\b(bactria|indo-greek|greco-bactrian)\b/i, ids: ["greco-bactrian"] },
  { pattern: /\b(athens|sparta|greek|greece|hellenic|delian|peloponnesian|corinth)\b/i, ids: ["classical-greece"] },
  { pattern: /\b(etruscan|etruria)\b/i, ids: ["etruscan"] },
  { pattern: /\b(indus|harappa|harappan|mohenjo)\b/i, ids: ["indus-valley", "mehrgarh"] },
  { pattern: /\b(maurya|mauryan)\b/i, ids: ["maurya-india"] },
  { pattern: /\b(gupta)\b/i, ids: ["gupta-india"] },
  { pattern: /\b(kushan|kushana)\b/i, ids: ["kushan-india"] },
  { pattern: /\b(chola)\b/i, ids: ["chola"] },
  { pattern: /\b(satavahana|satavahanihara|pandya|chera|tamil|sangam)\b/i, ids: ["satavahana-sangam"] },
  { pattern: /\b(vakataka|pallava)\b/i, ids: ["vakataka-pallava"] },
  { pattern: /\b(pala|rashtrakuta)\b/i, ids: ["pala-rashtrakuta"] },
  { pattern: /\b(delhi sultanate|delhi|lodi|tughlaq|khalji)\b/i, ids: ["delhi-sultanate"] },
  { pattern: /\b(vijayanagara|vijayanagar)\b/i, ids: ["vijayanagara"] },
  { pattern: /\b(bahmani)\b/i, ids: ["bahmani"] },
  { pattern: /\b(nanda|magadha|vedic|kosala|kashi|mahajanapada)\b/i, ids: ["nanda-empire", "vedic-india"] },
  { pattern: /\b(abbasid)\b/i, ids: ["abbasid"] },
  { pattern: /\b(umayyad|fatimid|ayyubid|mamluk|rashidun)\b/i, ids: ["umayyad-fatimid", "abbasid"] },
  { pattern: /\b(cordoba|al-andalus|andalus|granada)\b/i, ids: ["cordoba-andalus"] },
  { pattern: /\b(seljuk|seljuq|rum)\b/i, ids: ["seljuk"] },
  { pattern: /\b(ottoman)\b/i, ids: ["ottoman"] },
  { pattern: /\b(timurid|timur)\b/i, ids: ["timurid"] },
  { pattern: /\b(khmer|angkor)\b/i, ids: ["khmer"] },
  { pattern: /\b(srivijaya|majapahit)\b/i, ids: ["srivijaya-majapahit"] },
  { pattern: /\b(pagan|bagan)\b/i, ids: ["pagan-kingdom"] },
  { pattern: /\b(ayutthaya|siam)\b/i, ids: ["ayutthaya"] },
  { pattern: /\b(funan)\b/i, ids: ["funan"] },
  { pattern: /\b(chenla|pyu)\b/i, ids: ["chenla-pyu"] },
  { pattern: /\b(dong son|van lang|au lac|dai viet)\b/i, ids: ["dong-son"] },
  { pattern: /\b(kush|nubia|meroe|napata|makkura|alwa|nobatia)\b/i, ids: ["kush"] },
  { pattern: /\b(kerma)\b/i, ids: ["kerma"] },
  { pattern: /\b(aksum|axum)\b/i, ids: ["axum"] },
  { pattern: /\b(ethiopia|abyssinia|zagwe|solomonic)\b/i, ids: ["ethiopian-empire"] },
  { pattern: /\b(ghana|wagadou)\b/i, ids: ["ghana-empire"] },
  { pattern: /\b(mali)\b/i, ids: ["mali"] },
  { pattern: /\b(songhai|songhay)\b/i, ids: ["songhai"] },
  { pattern: /\b(kanem|bornu|borno)\b/i, ids: ["kanem-bornu"] },
  { pattern: /\b(zimbabwe|mutapa)\b/i, ids: ["great-zimbabwe"] },
  { pattern: /\b(swahili|kilwa|mombasa)\b/i, ids: ["swahili-coast"] },
  { pattern: /\b(benin|kongo)\b/i, ids: ["benin-kongo"] },
  { pattern: /\b(hausa|kano)\b/i, ids: ["hausa-kingdoms"] },
  { pattern: /\b(garamantes)\b/i, ids: ["garamantes"] },
  { pattern: /\b(numidia)\b/i, ids: ["numidia"] },
  { pattern: /\b(nok)\b/i, ids: ["nok-culture"] },
  { pattern: /\b(saba|sheba)\b/i, ids: ["saba-sheba"] },
  { pattern: /\b(himyar|lakhmid|ghassanid)\b/i, ids: ["himyarite"] },
  { pattern: /\b(nabataea|nabatean|petra)\b/i, ids: ["nabataea"] },
  { pattern: /\b(carolingian|holy roman|frankish|franks|east francia|germany)\b/i, ids: ["medieval-europe", "germanic-kingdoms"] },
  { pattern: /\b(visigoth|ostrogoth|vandal|merovingian|anglo-saxon|lombard|wessex)\b/i, ids: ["germanic-kingdoms"] },
  { pattern: /\b(viking|norse|norway|sweden|denmark|kalmar)\b/i, ids: ["viking"] },
  { pattern: /\b(kievan|rus|novgorod|muscovy)\b/i, ids: ["kievan-rus"] },
  { pattern: /\b(venice|genoa|florence|milan|papal|naples|venetian|italian)\b/i, ids: ["renaissance-italy"] },
  { pattern: /\b(castile|aragon|spain|portugal|france|england)\b/i, ids: ["iberia-atlantic", "medieval-europe"] },
  { pattern: /\b(celt|gaul|hallstatt|la tene|briton)\b/i, ids: ["hallstatt-celts"] },
  { pattern: /\b(dacia|dacian)\b/i, ids: ["dacia"] },
  { pattern: /\b(armenia|armenian)\b/i, ids: ["armenia-tigranes"] },
  { pattern: /\b(scythia|scythian|sarmatian)\b/i, ids: ["scythians"] },
  { pattern: /\b(xiongnu|hsiung-nu)\b/i, ids: ["xiongnu"] },
  { pattern: /\b(gokturk|turkic khaganate|turk)\b/i, ids: ["gokturk"] },
  { pattern: /\b(hun|hephthalite|rouran)\b/i, ids: ["huns-hephthalites"] },
  { pattern: /\b(tibet|tibetan)\b/i, ids: ["tibetan-empire"] },
  { pattern: /\b(gojoseon|choson)\b/i, ids: ["gojoseon"] },
  { pattern: /\b(goguryeo|baekje|paekche|silla|koryo|goryeo|yamato|yayoi|kofun)\b/i, ids: ["three-kingdoms-korea"] },
  { pattern: /\b(joseon|muromachi|ashikaga|japan)\b/i, ids: ["joseon-muromachi"] },
  { pattern: /\b(jomon)\b/i, ids: ["jomon"] },
  { pattern: /\b(olmec)\b/i, ids: ["olmec"] },
  { pattern: /\b(maya|tikal|calakmul|mayapan)\b/i, ids: ["maya"] },
  { pattern: /\b(teotihuacan)\b/i, ids: ["teotihuacan"] },
  { pattern: /\b(zapotec|monte alban)\b/i, ids: ["zapotec"] },
  { pattern: /\b(toltec)\b/i, ids: ["toltec"] },
  { pattern: /\b(aztec|mexica|tenochtitlan|triple alliance)\b/i, ids: ["aztec"] },
  { pattern: /\b(purepecha|tarascan)\b/i, ids: ["purepecha"] },
  { pattern: /\b(inca|tawantinsuyu|cuzco|cusco)\b/i, ids: ["inca"] },
  { pattern: /\b(chimu|chimor)\b/i, ids: ["chimor"] },
  { pattern: /\b(tiwanaku|tiahuanaco|wari|huari)\b/i, ids: ["tiwanaku-wari"] },
  { pattern: /\b(moche|nazca|nasca)\b/i, ids: ["moche-nazca"] },
  { pattern: /\b(chavin)\b/i, ids: ["chavin"] },
  { pattern: /\b(caral|norte chico)\b/i, ids: ["caral-supe"] },
  { pattern: /\b(muisca)\b/i, ids: ["muisca"] },
  { pattern: /\b(cahokia|mississippian)\b/i, ids: ["cahokia"] },
  { pattern: /\b(hopewell|adena)\b/i, ids: ["hopewell"] },
  { pattern: /\b(pueblo|anasazi|chaco)\b/i, ids: ["ancestral-puebloans"] },
  { pattern: /\b(iroquois|haudenosaunee)\b/i, ids: ["haudenosaunee"] },
  { pattern: /\b(polynesia|lapita|maori|tonga|samoa)\b/i, ids: ["lapita-polynesia"] },
];

const FALLBACK_PALETTE = [
  "#64748b",
  "#475569",
  "#0e7490",
  "#0f766e",
  "#4338ca",
  "#6d28d9",
  "#9a3412",
  "#854d0e",
  "#15803d",
  "#1d4ed8",
  "#9f1239",
  "#3f6212",
];

export function getPolityFallbackColor(name) {
  const str = String(name || "polity");
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_PALETTE[hash % FALLBACK_PALETTE.length];
}

// Explicit blocklist for broad anthropological / unclaimed background polygons in historical-basemaps
const IGNORED_BACKGROUND_PATTERN =
  /\b(unclaimed|pastoral nomads|hunter-gatherers|khoisan|aboriginal|paleo-inuit|dorset|thule|neolithic farmers|megalith cultures|minor states|band society|foragers|steppe nomads)\b|^\?$|^city-states$/i;

export function matchGeoJsonPolityToCiv(props, activeCivs, allCivs) {
  const rawName = (props?.NAME || "").trim();
  const rawSubject = (props?.SUBJECTO || "").trim();
  const rawPartOf = (props?.PARTOF || "").trim();
  const combined = `${rawName} ${rawSubject} ${rawPartOf}`.trim();
  if (!combined) return null;
  if (
    IGNORED_BACKGROUND_PATTERN.test(rawName) ||
    IGNORED_BACKGROUND_PATTERN.test(combined)
  ) {
    return null;
  }

  const activeById = new Map(activeCivs.map((c) => [c.id, c]));
  const allById = new Map(allCivs.map((c) => [c.id, c]));

  // 1. Check explicit curated synonym rules first (preferring active civilizations for current year)
  for (const rule of POLITY_MATCH_RULES) {
    if (rule.pattern.test(combined)) {
      for (const id of rule.ids) {
        if (activeById.has(id)) return activeById.get(id);
      }
      for (const id of rule.ids) {
        if (allById.has(id)) return allById.get(id);
      }
    }
  }

  // 2. Clean fuzzy match against active civilizations' names
  const norm = combined.toLowerCase();
  for (const civ of activeCivs) {
    const baseName = civ.name.split(" · ")[0].split(" (")[0].toLowerCase().trim();
    if (baseName.length >= 4 && norm.includes(baseName)) {
      return civ;
    }
  }

  return null;
}
