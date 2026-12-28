import { useEffect, useRef, useState } from "react";
import {
  ArcType,
  CallbackProperty,
  CameraEventType,
  Cartesian2,
  Cartesian3,
  Cartographic,
  Color,
  ColorMaterialProperty,
  CustomDataSource,
  DistanceDisplayCondition,
  EllipsoidTerrainProvider,
  GeoJsonDataSource,
  GridImageryProvider,
  HeightReference,
  HorizontalOrigin,
  ImageMaterialProperty,
  ImageryLayer,
  Ion,
  LabelStyle,
  Math as CesiumMath,
  NearFarScalar,
  PolylineDashMaterialProperty,
  PolylineGlowMaterialProperty,
  Rectangle,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
  ShadowMode,
  SingleTileImageryProvider,
  TextureMagnificationFilter,
  TextureMinificationFilter,
  UrlTemplateImageryProvider,
  VerticalOrigin,
  Viewer,
} from "cesium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import {
  getAsteroidRockDataUrl,
  getBlueWhiteFlashDataUrl,
  getPlasmaHeadDataUrl,
  getSimpleSmokePatchDataUrl,
} from "../features/globe/chicxulubTextures";
import { matchGeoJsonPolityToCiv } from "../data/ancient/ancientGeoJsonBorders";
import {
  MODERN_BORDER_SNAPSHOTS,
  getModernBorderSnapshotByUrl,
  isIgnoredModernFeature,
  matchModernGeoJsonToNation,
} from "../data/modern/modernGeoJsonBorders";
import { getNatGeoAtlasDataUrl } from "../features/globe/natGeoAtlasTexture";

const IDLE_SPIN_RATE = 0.01; // rad/sec — calm ambient drift when paused/idle
const PLAY_SPIN_RATE = 0.065; // rad/sec — ~1.5 min per full revolution while PLAY is active
const INTERACTION_RESUME_DELAY_MS = 1500; // 1.5s calm idle debounce after user drag/zoom/click
const HOVER_PICK_THROTTLE_MS = 90; // throttle expensive WebGL scene.pick() during MOUSE_MOVE
const SHARED_MARKER_EYE_OFFSET = new Cartesian3(0, 0, -260000);
const SHARED_MODERN_LABEL_EYE_OFFSET = new Cartesian3(0, 0, -50000);
const SHARED_MODERN_LABEL_PIXEL_OFFSET = new Cartesian2(0, -10);
const SHARED_ANCIENT_LABEL_EYE_OFFSET = new Cartesian3(0, 0, -180000);
const SHARED_ANCIENT_LABEL_PIXEL_OFFSET = new Cartesian2(0, -14);

const cachedAncientBordersMap = new Map();
const cachedModernBordersMap = new Map();
const cachedRadialGlowMap = new Map();
const cachedCircleDotIconMap = new Map();
const cachedModernDiamondIconMap = new Map();

// Classic National Geographic desk-globe muted pastel tint palette
// (ochre/gold, dusty rose, sage green, soft lavender, warm sand)
const NATGEO_PASTEL_PALETTE = [
  "#d4a94e", // ochre / gold
  "#c97c84", // dusty rose
  "#79a886", // sage green
  "#9a87b8", // soft lavender
  "#d19a6e", // warm sand
];

const NATGEO_OCEAN_LABELS = [
  { name: "NORTH ATLANTIC OCEAN", lat: 30, lng: -40 },
  { name: "SOUTH ATLANTIC OCEAN", lat: -22, lng: -18 },
  { name: "INDIAN OCEAN", lat: -16, lng: 76 },
  { name: "NORTH PACIFIC OCEAN", lat: 26, lng: -152 },
  { name: "SOUTH PACIFIC OCEAN", lat: -24, lng: -128 },
  { name: "ARCTIC OCEAN", lat: 81, lng: 0 },
  { name: "SOUTHERN OCEAN", lat: -63, lng: 45 },
];

function getNatGeoTintHex(key) {
  const str = String(key || "nation");
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return NATGEO_PASTEL_PALETTE[hash % NATGEO_PASTEL_PALETTE.length];
}

function formatNatGeoLabel(text) {
  const clean = String(text || "").trim().toUpperCase();
  if (!clean) return "";
  // Subtle printed cartographic tracking (hair space between letters, wider gap between words)
  return clean
    .split(/\s+/)
    .map((word) => word.split("").join("\u2009"))
    .join("   ");
}

const NASA_GIBS_BLACK_MARBLE_URL =
  "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png";

function getModernDiamondIconUrl(fillHex, strokeHex) {
  const key = `${fillHex}|${strokeHex}`;
  if (cachedModernDiamondIconMap.has(key)) {
    return cachedModernDiamondIconMap.get(key);
  }
  const size = 48;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const c = size / 2;
  const r = 16;
  ctx.beginPath();
  ctx.moveTo(c, c - r);
  ctx.lineTo(c + r, c);
  ctx.lineTo(c, c + r);
  ctx.lineTo(c - r, c);
  ctx.closePath();
  ctx.fillStyle = fillHex;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = strokeHex;
  ctx.stroke();

  const url = canvas.toDataURL("image/png");
  cachedModernDiamondIconMap.set(key, url);
  return url;
}

// Crisp anti-aliased retina circle sprite for BillboardGraphics (supports eyeOffset so curved globe never clips dots)
function getCrispCircleDotUrl(fillHex, strokeHex, strokePx = 4) {
  const key = `${fillHex}|${strokeHex}|${strokePx}`;
  if (cachedCircleDotIconMap.has(key)) return cachedCircleDotIconMap.get(key);
  const size = 48;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const c = size / 2;
  const r = 17;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fillStyle = fillHex;
  ctx.fill();
  ctx.lineWidth = strokePx;
  ctx.strokeStyle = strokeHex;
  ctx.stroke();

  const url = canvas.toDataURL("image/png");
  cachedCircleDotIconMap.set(key, url);
  return url;
}

const MAJOR_ANCIENT_CAPITAL_IDS = new Set([
  "city-uruk",
  "city-ur",
  "city-memphis-giza",
  "city-mohenjo-daro",
  "city-babylon",
  "city-thebes",
  "city-nineveh",
  "city-carthage",
  "city-athens",
  "city-persepolis",
  "city-alexandria",
  "city-pataliputra",
  "city-rome",
  "city-changan",
  "city-teotihuacan",
  "city-tikal",
  "city-constantinople",
  "city-baghdad",
  "city-angkor",
  "city-cairo",
  "city-timbuktu",
  "city-tenochtitlan",
  "city-beijing",
  "city-cusco",
]);

// Archival medieval/Renaissance mineral watercolor palette (zero digital neon tones)
// Burnt sienna, muted ochre, faded sage/verdigris, dusty indigo, antique burgundy, slate umber
const ARCHIVAL_MINERAL_PALETTE = [
  "#a85d3b", // burnt sienna
  "#b8934a", // muted ochre
  "#5e8271", // faded sage / verdigris
  "#58698a", // dusty indigo
  "#8c434d", // antique burgundy
  "#7d6b57", // slate umber
];

const ATLAS_SHORT_NAMES = {
  "ancient-egypt-old": "EGYPT",
  "ancient-egypt-new": "EGYPT",
  "predynastic-egypt": "EGYPT",
  "ptolemaic-egypt": "PTOLEMAIC EGYPT",
  "sumer": "SUMER",
  "ur-iii": "UR III",
  "akkad-babylon": "BABYLON",
  "neo-babylon": "BABYLON",
  "kassite-babylon": "BABYLON",
  "indus-valley": "INDUS VALLEY",
  "mehrgarh": "MEHRGARH",
  "elam": "ELAM",
  "minoan": "MINOAN",
  "mycenaean": "MYCENAE",
  "hittite": "HITTITES",
  "mitanni": "MITANNI",
  "assyria": "ASSYRIA",
  "phoenicia": "PHOENICIA",
  "carthage": "CARTHAGE",
  "classical-greece": "GREECE",
  "macedonia-alexander": "MACEDON",
  "seleucid-empire": "SELEUCID",
  "achaemenid-persia": "PERSIA",
  "parthia": "PARTHIA",
  "sasanian-persia": "SASANIAN PERSIA",
  "roman-republic-empire": "ROMAN EMPIRE",
  "byzantine": "BYZANTIUM",
  "shang-china": "SHANG CHINA",
  "zhou-china": "ZHOU CHINA",
  "qin-china": "QIN CHINA",
  "han-china": "HAN CHINA",
  "tang-china": "TANG CHINA",
  "song-china": "SONG CHINA",
  "ming-china": "MING CHINA",
  "three-kingdoms-jin": "JIN CHINA",
  "liao-jin-yuan": "YUAN CHINA",
  "mongol": "MONGOL EMPIRE",
  "maurya-india": "MAURYA",
  "gupta-india": "GUPTA",
  "kushan-india": "KUSHAN",
  "vedic-india": "MAGADHA",
  "satavahana-sangam": "SATAVAHANA",
  "vakataka-pallava": "PALLAVA",
  "pala-rashtrakuta": "PALA",
  "chola": "CHOLA",
  "delhi-sultanate": "DELHI",
  "vijayanagara": "VIJAYANAGARA",
  "abbasid": "ABBASID",
  "umayyad-fatimid": "MAMLUK",
  "cordoba-andalus": "AL-ANDALUS",
  "seljuk": "SELJUK",
  "ottoman": "OTTOMAN",
  "timurid": "TIMURID",
  "khmer": "KHMER",
  "srivijaya-majapahit": "MAJAPAHIT",
  "pagan-kingdom": "BAGAN",
  "ayutthaya": "AYUTTHAYA",
  "chenla-pyu": "PYU",
  "kush": "KUSH",
  "kerma": "KERMA",
  "axum": "AKSUM",
  "ethiopian-empire": "ETHIOPIA",
  "ghana-empire": "GHANA",
  "mali": "MALI",
  "songhai": "SONGHAI",
  "kanem-bornu": "KANEM–BORNU",
  "great-zimbabwe": "GREAT ZIMBABWE",
  "benin-kongo": "BENIN",
  "hausa-kingdoms": "HAUSA",
  "yamnaya": "YAMNAYA",
  "caral-supe": "CARAL–SUPE",
  "olmec": "OLMEC",
  "chavin": "CHAVÍN",
  "maya": "MAYA",
  "teotihuacan": "TEOTIHUACAN",
  "zapotec": "ZAPOTEC",
  "toltec": "TOLTEC",
  "aztec": "AZTEC",
  "inca": "INCA",
  "moche-nazca": "MOCHE",
  "tiwanaku-wari": "TIWANAKU",
  "chimor": "CHIMOR",
  "medieval-europe": "HOLY ROMAN",
  "germanic-kingdoms": "FRANKS",
  "viking": "NORSE",
  "kievan-rus": "KIEVAN RUS'",
  "renaissance-italy": "ITALY",
  "iberia-atlantic": "WESTERN EUROPE",
  "dacia": "DACIA",
  "armenia-tigranes": "ARMENIA",
  "xiongnu": "XIONGNU",
  "gokturk": "GÖKTÜRK",
  "tibetan-empire": "TIBET",
  "three-kingdoms-korea": "KOREA",
  "joseon-muromachi": "JAPAN & JOSEON",
  "jomon": "JŌMON",
  "lapita-polynesia": "POLYNESIA",
  "saba-sheba": "SABA",
  "hopewell": "HOPEWELL",
  "cahokia": "CAHOKIA",
};

function formatAtlasLabel(civ) {
  let base = ATLAS_SHORT_NAMES[civ?.id];
  if (!base) {
    base = (civ?.name || "")
      .split(" · ")[0]
      .split(" (")[0]
      .replace(
        /\b(Civilization|Empire|Dynasty|Kingdom of|Kingdoms of|Culture|City-States|Confederation|Networks|States)\b/gi,
        ""
      )
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();
  }
  if (!base) return "";
  // Wide cartographic letter-spacing (hair spaces between letters, wider break between words)
  return base
    .split(" ")
    .map((word) => word.split("").join("\u2009"))
    .join("   ");
}

function getArchivalCivColor(civId) {
  const str = String(civId || "civ");
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return ARCHIVAL_MINERAL_PALETTE[hash % ARCHIVAL_MINERAL_PALETTE.length];
}

let cachedParchmentWashUrl = null;
function getAntiqueParchmentWashUrl() {
  if (cachedParchmentWashUrl) return cachedParchmentWashUrl;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 32;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "rgba(182, 142, 86, 1)";
  ctx.fillRect(0, 0, 64, 32);
  cachedParchmentWashUrl = canvas.toDataURL("image/png");
  return cachedParchmentWashUrl;
}

// Classic inked cartography route styling against aged sepia satellite terrain:
// Land caravans = warm champagne gold | Maritime = matching pale champagne-gold dashed | Imperial arteries = dashed warm bronze
function getAntiqueRouteStyle(route) {
  const id = (route?.id || "").toLowerCase();
  if (
    id.includes("sea") ||
    id.includes("mediterranean") ||
    id.includes("monsoon") ||
    id.includes("aegean") ||
    id.includes("punt") ||
    id.includes("hanseatic") ||
    id.includes("venetian") ||
    id.includes("zheng-he") ||
    id.includes("portuguese")
  ) {
    return {
      color: "#e6cfa0", // pale champagne-gold matching rendered solid overland route
      selectedColor: "#f3ddb0",
      dashed: true,
      dashLength: 14,
    };
  }
  if (
    id.includes("royal") ||
    id.includes("grand-trunk") ||
    id.includes("grand-canal") ||
    id.includes("qhapaq") ||
    id.includes("varangian") ||
    id.includes("steppe")
  ) {
    return {
      color: "#c28a53", // dashed burnt umber / warm bronze
      selectedColor: "#e6c88a",
      dashed: true,
      dashLength: 10,
    };
  }
  return {
    color: "#d8b36a", // warm antique gold (Silk Road, Incense Route, caravans)
    selectedColor: "#f3ddb0",
    dashed: false,
    dashLength: 0,
  };
}

// Feathered soft radial glow texture for tiny/skinny early river-valley polities
function getRadialTerritoryGlowUrl(hex) {
  const key = hex || "#f59e0b";
  if (cachedRadialGlowMap.has(key)) return cachedRadialGlowMap.get(key);
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const c = Color.fromCssColorString(key);
  const r = Math.round(c.red * 255);
  const g = Math.round(c.green * 255);
  const b = Math.round(c.blue * 255);

  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0.0, `rgba(${r}, ${g}, ${b}, 0.85)`);
  grad.addColorStop(0.42, `rgba(${r}, ${g}, ${b}, 0.45)`);
  grad.addColorStop(0.75, `rgba(${r}, ${g}, ${b}, 0.14)`);
  grad.addColorStop(1.0, `rgba(${r}, ${g}, ${b}, 0.0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const dataUrl = canvas.toDataURL("image/png");
  cachedRadialGlowMap.set(key, dataUrl);
  return dataUrl;
}

// 2-pass Chaikin corner-cutting algorithm to turn boxy/jagged GeoJSON rings into smooth organic curves
function smoothClosedRingChaikin(ring, passes = 2) {
  if (!Array.isArray(ring) || ring.length < 4) return ring;

  // Strip duplicate closing coordinate during subdivision
  const first = ring[0];
  const last = ring[ring.length - 1];
  let pts =
    first[0] === last[0] && first[1] === last[1] ? ring.slice(0, -1) : [...ring];
  if (pts.length < 3) return ring;

  // Guard against anti-meridian jump
  for (let i = 0; i < pts.length; i += 1) {
    const next = pts[(i + 1) % pts.length];
    if (Math.abs(pts[i][0] - next[0]) > 180) return ring;
  }

  for (let pass = 0; pass < passes; pass += 1) {
    if (pts.length > 420) break;
    const nextPts = [];
    const n = pts.length;
    for (let i = 0; i < n; i += 1) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % n];
      nextPts.push([
        0.75 * p0[0] + 0.25 * p1[0],
        0.75 * p0[1] + 0.25 * p1[1],
      ]);
      nextPts.push([
        0.25 * p0[0] + 0.75 * p1[0],
        0.25 * p0[1] + 0.75 * p1[1],
      ]);
    }
    pts = nextPts;
  }

  pts.push(pts[0]);
  return pts;
}

function smoothGeoJsonGeometry(geometry, passes = 2) {
  if (!geometry?.coordinates) return geometry;
  if (geometry.type === "Polygon") {
    return {
      type: "Polygon",
      coordinates: geometry.coordinates.map((ring) =>
        smoothClosedRingChaikin(ring, passes)
      ),
    };
  }
  if (geometry.type === "MultiPolygon") {
    return {
      type: "MultiPolygon",
      coordinates: geometry.coordinates.map((poly) =>
        poly.map((ring) => smoothClosedRingChaikin(ring, passes))
      ),
    };
  }
  return geometry;
}

// Fast visual interior center (Pole of Inaccessibility) of the largest polygon ring
// Ensures labels sit cleanly inside curved/crescent landmasses (e.g., Ottoman Empire, Poland, Austria-Hungary)
function computeRingSignedArea(ring) {
  let area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return area * 0.5;
}

function isPointInRing(px, py, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function minDistSqToRingEdges(px, py, ring) {
  let minSq = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const ax = ring[j][0];
    const ay = ring[j][1];
    const bx = ring[i][0];
    const by = ring[i][1];
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 1e-12) {
      t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
    }
    const cx = ax + t * dx;
    const cy = ay + t * dy;
    const dSq = (px - cx) * (px - cx) + (py - cy) * (py - cy);
    if (dSq < minSq) minSq = dSq;
  }
  return minSq;
}

function computeVisualInteriorCenter(geometry) {
  const rings = extractGeoJsonOuterRings(geometry);
  if (rings.length === 0) return null;

  let largestRing = null;
  let largestAbsArea = -1;
  for (const ring of rings) {
    if (!Array.isArray(ring) || ring.length < 4) continue;
    const absArea = Math.abs(computeRingSignedArea(ring));
    if (absArea > largestAbsArea) {
      largestAbsArea = absArea;
      largestRing = ring;
    }
  }
  if (!largestRing) return null;

  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const pt of largestRing) {
    if (pt[0] < minLng) minLng = pt[0];
    if (pt[0] > maxLng) maxLng = pt[0];
    if (pt[1] < minLat) minLat = pt[1];
    if (pt[1] > maxLat) maxLat = pt[1];
  }
  const dLng = maxLng - minLng;
  const dLat = maxLat - minLat;
  if (dLng <= 0 || dLat <= 0 || dLng > 180) {
    return { lng: (minLng + maxLng) / 2, lat: (minLat + maxLat) / 2 };
  }

  // Compute area-weighted shoelace centroid as first candidate
  let sumX = 0;
  let sumY = 0;
  let signedA = 0;
  for (let i = 0, j = largestRing.length - 1; i < largestRing.length; j = i, i += 1) {
    const cross =
      largestRing[j][0] * largestRing[i][1] -
      largestRing[i][0] * largestRing[j][1];
    signedA += cross;
    sumX += (largestRing[j][0] + largestRing[i][0]) * cross;
    sumY += (largestRing[j][1] + largestRing[i][1]) * cross;
  }
  let bestLng = (minLng + maxLng) / 2;
  let bestLat = (minLat + maxLat) / 2;
  let bestDistSq = -1;

  if (Math.abs(signedA) > 1e-8) {
    const cx = sumX / (3 * signedA);
    const cy = sumY / (3 * signedA);
    if (isPointInRing(cx, cy, largestRing)) {
      bestLng = cx;
      bestLat = cy;
      bestDistSq = minDistSqToRingEdges(cx, cy, largestRing);
    }
  }

  // Coarse 7x7 interior grid search for the deepest interior point (Pole of Inaccessibility)
  const steps = 7;
  const stepLng = dLng / (steps + 1);
  const stepLat = dLat / (steps + 1);
  for (let gx = 1; gx <= steps; gx += 1) {
    const px = minLng + gx * stepLng;
    for (let gy = 1; gy <= steps; gy += 1) {
      const py = minLat + gy * stepLat;
      if (!isPointInRing(px, py, largestRing)) continue;
      const dSq = minDistSqToRingEdges(px, py, largestRing);
      if (dSq > bestDistSq) {
        bestDistSq = dSq;
        bestLng = px;
        bestLat = py;
      }
    }
  }

  // Local 3x3 refinement around the deepest interior candidate
  if (bestDistSq > 0) {
    const refLng = stepLng * 0.35;
    const refLat = stepLat * 0.35;
    const baseLng = bestLng;
    const baseLat = bestLat;
    for (let rx = -1; rx <= 1; rx += 1) {
      for (let ry = -1; ry <= 1; ry += 1) {
        if (rx === 0 && ry === 0) continue;
        const px = baseLng + rx * refLng;
        const py = baseLat + ry * refLat;
        if (!isPointInRing(px, py, largestRing)) continue;
        const dSq = minDistSqToRingEdges(px, py, largestRing);
        if (dSq > bestDistSq) {
          bestDistSq = dSq;
          bestLng = px;
          bestLat = py;
        }
      }
    }
  }

  return { lng: bestLng, lat: bestLat };
}

// Compute bounding-box metrics for a GeoJSON geometry to spot tiny/skinny early river ribbons
function analyzeGeometryShape(geometry) {
  const rings = extractGeoJsonOuterRings(geometry);
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let count = 0;

  for (const ring of rings) {
    for (const coord of ring) {
      if (!Array.isArray(coord) || typeof coord[0] !== "number") continue;
      if (coord[0] < minLng) minLng = coord[0];
      if (coord[0] > maxLng) maxLng = coord[0];
      if (coord[1] < minLat) minLat = coord[1];
      if (coord[1] > maxLat) maxLat = coord[1];
      count += 1;
    }
  }
  if (count === 0) return { isTinyOrSkinny: false };

  const dLng = Math.max(0.01, maxLng - minLng);
  const dLat = Math.max(0.01, maxLat - minLat);
  const minSpan = Math.min(dLng, dLat);
  const maxSpan = Math.max(dLng, dLat);
  const bboxArea = dLng * dLat;
  const aspect = maxSpan / minSpan;
  const isTinyOrSkinny =
    bboxArea < 5.5 || (minSpan < 1.15 && aspect > 3.2 && bboxArea < 16);

  return {
    isTinyOrSkinny,
    bboxArea,
    centerLng: (minLng + maxLng) / 2,
    centerLat: (minLat + maxLat) / 2,
    radiusM: Math.max(220000, Math.min(460000, maxSpan * 52000)),
  };
}

// Smooth Centripetal Catmull-Rom spline sampler for silky modern trade-route arcs
function sampleSmoothTradeCurve(waypoints, totalSamples = 52) {
  if (!Array.isArray(waypoints) || waypoints.length < 2) return [];
  if (waypoints.length === 2) {
    const [lngA, latA] = waypoints[0];
    const [lngB, latB] = waypoints[1];
    const out = [];
    for (let i = 0; i <= totalSamples; i += 1) {
      const t = i / totalSamples;
      out.push([lngA + (lngB - lngA) * t, latA + (latB - latA) * t]);
    }
    return out;
  }

  const segCount = waypoints.length - 1;
  const stepsPerSeg = Math.max(8, Math.ceil(totalSamples / segCount));
  const out = [];

  for (let i = 0; i < segCount; i += 1) {
    const p0 = waypoints[Math.max(0, i - 1)];
    const p1 = waypoints[i];
    const p2 = waypoints[i + 1];
    const p3 = waypoints[Math.min(waypoints.length - 1, i + 2)];

    const startS = i === 0 ? 0 : 1;
    for (let s = startS; s <= stepsPerSeg; s += 1) {
      const t = s / stepsPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const lng =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const lat =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([
        Math.max(-179.9, Math.min(179.9, lng)),
        Math.max(-85, Math.min(85, lat)),
      ]);
    }
  }
  return out;
}

// Extract outer ring coordinate arrays from Polygon / MultiPolygon GeoJSON geometry
function extractGeoJsonOuterRings(geometry) {
  if (!geometry?.coordinates) return [];
  if (geometry.type === "Polygon") {
    return geometry.coordinates[0] ? [geometry.coordinates[0]] : [];
  }
  if (geometry.type === "MultiPolygon") {
    const rings = [];
    for (const poly of geometry.coordinates) {
      if (Array.isArray(poly) && poly[0]) rings.push(poly[0]);
    }
    return rings;
  }
  return [];
}

const CESIUM_ION_TOKEN = (import.meta.env.VITE_CESIUM_ION_TOKEN || "").trim();

const ESRI_WORLD_IMAGERY_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const ESRI_ATTRIBUTION =
  "Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community";
const WORLD_COUNTRIES_GEOJSON_URL =
  "https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json";

let cachedWorldBordersPromise = null;
let cachedSnowballIceDataUrl = null;
let cachedSouthPolarIceDataUrl = null;
let cachedNorthPolarIceDataUrl = null;
let cachedPrehistoricCloudsDataUrl = null;
let cachedCalamityDiamondUrl = null;
let cachedWarCrossedDotUrl = null;
let cachedMonumentStarUrl = null;
let cachedMonumentStarSelectedUrl = null;

// Crisp antique gold diamond emblem for Monuments, Wonders & Landmarks
function getMonumentStarIconUrl(isSelected = false) {
  if (isSelected && cachedMonumentStarSelectedUrl) {
    return cachedMonumentStarSelectedUrl;
  }
  if (!isSelected && cachedMonumentStarUrl) return cachedMonumentStarUrl;

  const size = 48;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const c = size / 2;
  const r = 17;
  ctx.beginPath();
  ctx.moveTo(c, c - r);
  ctx.lineTo(c + r, c);
  ctx.lineTo(c, c + r);
  ctx.lineTo(c - r, c);
  ctx.closePath();

  ctx.fillStyle = isSelected ? "#f3ddb0" : "#d4af64";
  ctx.fill();
  ctx.lineWidth = isSelected ? 4 : 3.5;
  ctx.strokeStyle = isSelected ? "#fff8e7" : "#4a3721";
  ctx.stroke();

  const url = canvas.toDataURL("image/png");
  if (isSelected) cachedMonumentStarSelectedUrl = url;
  else cachedMonumentStarUrl = url;
  return url;
}

function getCalamityDiamondIconUrl() {
  if (cachedCalamityDiamondUrl) return cachedCalamityDiamondUrl;
  const size = 48;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const c = size / 2;
  const r = 16;
  ctx.beginPath();
  ctx.moveTo(c, c - r);
  ctx.lineTo(c + r, c);
  ctx.lineTo(c, c + r);
  ctx.lineTo(c - r, c);
  ctx.closePath();
  ctx.fillStyle = "#a6543a"; // muted terracotta / rust-umber calamity diamond
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#e8d6b3";
  ctx.stroke();

  cachedCalamityDiamondUrl = canvas.toDataURL("image/png");
  return cachedCalamityDiamondUrl;
}

function getWarCrossedDotIconUrl() {
  if (cachedWarCrossedDotUrl) return cachedWarCrossedDotUrl;
  const size = 48;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const c = size / 2;
  const r = 16;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fillStyle = "#a63a3a"; // muted wax-seal crimson
  ctx.fill();
  ctx.lineWidth = 3.8;
  ctx.strokeStyle = "#e8d6b3";
  ctx.stroke();

  // Subtle parchment crossed-blade glyph inside wax-seal crimson dot
  ctx.beginPath();
  ctx.moveTo(c - 6, c - 6);
  ctx.lineTo(c + 6, c + 6);
  ctx.moveTo(c + 6, c - 6);
  ctx.lineTo(c - 6, c + 6);
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(245, 232, 205, 0.92)";
  ctx.stroke();

  cachedWarCrossedDotUrl = canvas.toDataURL("image/png");
  return cachedWarCrossedDotUrl;
}

function getHabitatRingColor(habitat) {
  if (habitat === "Ocean") return "#22d3ee";
  if (habitat === "Air") return "#a78bfa";
  return "#34d399";
}

function createSeededRandom(initialSeed) {
  let seed = initialSeed;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function getSnowballIceDataUrl() {
  if (cachedSnowballIceDataUrl) return cachedSnowballIceDataUrl;

  const width = 1024;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Polar bright snow-white fading to faint glacial sea-ice blue-white at the equator
  const latGrad = ctx.createLinearGradient(0, 0, 0, height);
  latGrad.addColorStop(0.0, "#f5faff");
  latGrad.addColorStop(0.24, "#ebf4ff");
  latGrad.addColorStop(0.5, "#d8ebff");
  latGrad.addColorStop(0.76, "#ebf4ff");
  latGrad.addColorStop(1.0, "#f5faff");
  ctx.fillStyle = latGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle deterministic pack-ice & frost mottling for realistic orbital texture
  const nextRand = createSeededRandom(660);
  for (let i = 0; i < 65; i += 1) {
    const cx = nextRand() * width;
    const cy = nextRand() * height;
    const r = 45 + nextRand() * 140;
    const isBright = i % 2 === 0;
    const radGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    radGrad.addColorStop(
      0,
      isBright ? "rgba(255, 255, 255, 0.28)" : "rgba(186, 218, 250, 0.22)"
    );
    radGrad.addColorStop(1, "rgba(230, 242, 255, 0)");
    ctx.fillStyle = radGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  cachedSnowballIceDataUrl = canvas.toDataURL("image/png");
  return cachedSnowballIceDataUrl;
}

function getPolarIceDataUrl(hemisphere) {
  if (hemisphere === "south" && cachedSouthPolarIceDataUrl) {
    return cachedSouthPolarIceDataUrl;
  }
  if (hemisphere === "north" && cachedNorthPolarIceDataUrl) {
    return cachedNorthPolarIceDataUrl;
  }

  const width = 1024;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, width, height);

  if (hemisphere === "south") {
    // South polar cap (bottom of equirectangular image, ~-58° to -90°)
    const grad = ctx.createLinearGradient(0, height * 0.78, 0, height);
    grad.addColorStop(0.0, "rgba(232, 244, 255, 0)");
    grad.addColorStop(0.35, "rgba(236, 246, 255, 0.45)");
    grad.addColorStop(0.7, "rgba(244, 250, 255, 0.88)");
    grad.addColorStop(1.0, "rgba(255, 255, 255, 0.98)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, height * 0.78, width, height * 0.22);

    const nextRand = createSeededRandom(310);
    for (let i = 0; i < 36; i += 1) {
      const cx = nextRand() * width;
      const cy = height * (0.83 + nextRand() * 0.14);
      const r = 24 + nextRand() * 64;
      const rad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      rad.addColorStop(0, "rgba(250, 253, 255, 0.45)");
      rad.addColorStop(1, "rgba(232, 244, 255, 0)");
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    cachedSouthPolarIceDataUrl = canvas.toDataURL("image/png");
    return cachedSouthPolarIceDataUrl;
  }

  // North polar cap (top of equirectangular image, ~+60° to +90°)
  const grad = ctx.createLinearGradient(0, 0, 0, height * 0.2);
  grad.addColorStop(0.0, "rgba(255, 255, 255, 0.96)");
  grad.addColorStop(0.32, "rgba(244, 250, 255, 0.84)");
  grad.addColorStop(0.68, "rgba(236, 246, 255, 0.4)");
  grad.addColorStop(1.0, "rgba(232, 244, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height * 0.2);

  const nextRand = createSeededRandom(15);
  for (let i = 0; i < 32; i += 1) {
    const cx = nextRand() * width;
    const cy = height * (0.03 + nextRand() * 0.14);
    const r = 22 + nextRand() * 58;
    const rad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    rad.addColorStop(0, "rgba(250, 253, 255, 0.4)");
    rad.addColorStop(1, "rgba(232, 244, 255, 0)");
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  cachedNorthPolarIceDataUrl = canvas.toDataURL("image/png");
  return cachedNorthPolarIceDataUrl;
}

function getPrehistoricCloudsDataUrl() {
  if (cachedPrehistoricCloudsDataUrl) return cachedPrehistoricCloudsDataUrl;

  const width = 1024;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, width, height);
  const nextRand = createSeededRandom(100);

  // Soft banded trade-wind and mid-latitude cyclone cloud systems (wrapped seamlessly at x=0/width)
  const drawWrappedCloud = (x, y, rx, ry, rotation, alpha) => {
    for (const offset of [-width, 0, width]) {
      ctx.save();
      ctx.translate(x + offset, y);
      ctx.rotate(rotation);
      ctx.scale(1, ry / rx);
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      grad.addColorStop(0.45, `rgba(245, 250, 255, ${alpha * 0.55})`);
      grad.addColorStop(1, "rgba(240, 248, 255, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  // Tropical ITCZ + mid-latitude storm tracks
  for (let i = 0; i < 110; i += 1) {
    const bandChoice = nextRand();
    let y;
    if (bandChoice < 0.34) {
      // Equatorial ITCZ band
      y = height * (0.44 + nextRand() * 0.12);
    } else if (bandChoice < 0.67) {
      // Northern mid-latitude storm track
      y = height * (0.14 + nextRand() * 0.22);
    } else {
      // Southern mid-latitude storm track
      y = height * (0.64 + nextRand() * 0.22);
    }
    const x = nextRand() * width;
    const rx = 36 + nextRand() * 115;
    const ry = rx * (0.22 + nextRand() * 0.25);
    const rotation = (nextRand() - 0.5) * 0.42;
    const alpha = 0.24 + nextRand() * 0.34;
    drawWrappedCloud(x, y, rx, ry, rotation, alpha);
  }

  cachedPrehistoricCloudsDataUrl = canvas.toDataURL("image/png");
  return cachedPrehistoricCloudsDataUrl;
}

function fetchWorldBordersGeoJson() {
  if (!cachedWorldBordersPromise) {
    cachedWorldBordersPromise = fetch(WORLD_COUNTRIES_GEOJSON_URL)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to fetch world borders: HTTP ${res.status}`);
        }
        return res.json();
      })
      .catch((err) => {
        console.error("[Prime Meridian] World borders GeoJSON load error:", err);
        cachedWorldBordersPromise = null;
        return null;
      });
  }
  return cachedWorldBordersPromise;
}

function buildBordersDataSource(
  geojson,
  {
    name = "world-borders",
    color = Color.WHITE.withAlpha(0.75),
    width = 1.2,
    heightM = 15000,
  } = {}
) {
  const dataSource = new CustomDataSource(name);
  dataSource.entities.suspendEvents();

  const addRing = (ring) => {
    if (!Array.isArray(ring) || ring.length < 2) return;
    const flatCoords = [];
    for (const coord of ring) {
      if (
        Array.isArray(coord) &&
        typeof coord[0] === "number" &&
        typeof coord[1] === "number"
      ) {
        flatCoords.push(coord[0], coord[1], heightM);
      }
    }
    if (flatCoords.length < 6) return;

    dataSource.entities.add({
      polyline: {
        positions: Cartesian3.fromDegreesArrayHeights(flatCoords),
        width,
        material: color,
        arcType: ArcType.GEODESIC,
        clampToGround: false,
      },
    });
  };

  const features = Array.isArray(geojson?.features) ? geojson.features : [];
  for (const feature of features) {
    const geom = feature?.geometry;
    if (!geom) continue;
    if (geom.type === "LineString" && Array.isArray(geom.coordinates)) {
      addRing(geom.coordinates);
    } else if (
      geom.type === "MultiLineString" &&
      Array.isArray(geom.coordinates)
    ) {
      for (const line of geom.coordinates) {
        addRing(line);
      }
    } else if (geom.type === "Polygon" && Array.isArray(geom.coordinates)) {
      for (const ring of geom.coordinates) {
        addRing(ring);
      }
    } else if (geom.type === "MultiPolygon" && Array.isArray(geom.coordinates)) {
      for (const polygon of geom.coordinates) {
        if (!Array.isArray(polygon)) continue;
        for (const ring of polygon) {
          addRing(ring);
        }
      }
    }
  }

  dataSource.entities.resumeEvents();
  return dataSource;
}

function getMarkerStyle(marker, isSelected) {
  if (marker.category === "life") {
    const fillHex = getHabitatRingColor(marker.habitat);
    return {
      color: Color.fromCssColorString(fillHex),
      pixelSize: isSelected ? 12 : 8,
      outlineColor: Color.WHITE,
      outlineWidth: isSelected ? 2 : 1.5,
    };
  }

  if (marker.category === "fossil") {
    return {
      color: isSelected
        ? Color.fromCssColorString("#fde047")
        : Color.fromCssColorString("#f59e0b"),
      pixelSize: isSelected ? 12 : 8,
      outlineColor: Color.WHITE,
      outlineWidth: isSelected ? 2 : 1.5,
    };
  }

  if (marker.category === "iss") {
    return {
      color: Color.fromCssColorString("#22d3ee"),
      pixelSize: isSelected ? 15 : 12,
      outlineColor: Color.WHITE,
      outlineWidth: 2.5,
    };
  }

  if (marker.category === "volcanoes") {
    return {
      color: isSelected
        ? Color.fromCssColorString("#ef4444")
        : Color.fromCssColorString("#f97316"),
      pixelSize: isSelected ? 15 : 10,
      outlineColor: Color.WHITE,
      outlineWidth: isSelected ? 2.5 : 1.5,
    };
  }

  if (marker.category === "wildfires") {
    return {
      color: isSelected
        ? Color.fromCssColorString("#fb923c")
        : Color.fromCssColorString("#ff4500"),
      pixelSize: isSelected ? 14 : 9,
      outlineColor: Color.WHITE,
      outlineWidth: isSelected ? 2.5 : 1.5,
    };
  }

  if (marker.category === "storms") {
    const isFlood = marker.subCategory === "Floods";
    const fillHex = isSelected
      ? "#0ea5e9"
      : isFlood
        ? "#14b8a6" // teal-500 for floods
        : "#38bdf8"; // sky-400 for severe storms
    return {
      color: Color.fromCssColorString(fillHex),
      pixelSize: isSelected ? 15 : 10,
      outlineColor: Color.WHITE,
      outlineWidth: isSelected ? 2.5 : 1.5,
    };
  }

  if (marker.category === "weather") {
    const temp = typeof marker.tempC === "number" ? marker.tempC : 15;
    let fillHex = "#f3e6c9"; // pale cream (~15°C)
    if (temp < 0) {
      fillHex = "#0b3c8a"; // deep icy blue
    } else if (temp < 10) {
      fillHex = "#3b82c4"; // cool blue
    } else if (temp >= 34) {
      fillHex = "#9e1212"; // deep crimson
    } else if (temp >= 22) {
      fillHex = "#e86f24"; // vivid orange
    }
    return {
      color: Color.fromCssColorString(fillHex),
      pixelSize: isSelected ? 8 : 4.5,
      outlineColor: Color.WHITE,
      outlineWidth: isSelected ? 1.5 : 1,
    };
  }

  if (marker.category === "air-quality") {
    const aqi = typeof marker.aqi === "number" ? marker.aqi : 0;
    let fillHex = "#5b2c83"; // violet-purple
    if (aqi >= 180) {
      fillHex = "#f6d04d"; // luminous yellow
    } else if (aqi >= 130) {
      fillHex = "#ec6b36"; // bright orange
    } else if (aqi >= 80) {
      fillHex = "#b82e5a"; // magenta-crimson
    } else if (aqi < 30) {
      fillHex = "#3b3554"; // subtle slate-violet
    }
    return {
      color: Color.fromCssColorString(fillHex),
      pixelSize: isSelected ? 8 : 4.5,
      outlineColor: Color.WHITE,
      outlineWidth: isSelected ? 1.5 : 1,
    };
  }

  if (marker.category === "precipitation") {
    const precip =
      typeof marker.precipitationMm === "number" ? marker.precipitationMm : 0;
    let fillHex = "#64748b"; // slate (0 mm)
    if (precip >= 5) {
      fillHex = "#6366f1"; // indigo (5+ mm)
    } else if (precip >= 1) {
      fillHex = "#3b82f6"; // blue (1–5 mm)
    } else if (precip > 0) {
      fillHex = "#38bdf8"; // sky (> 0–1 mm)
    }
    return {
      color: Color.fromCssColorString(fillHex),
      pixelSize: isSelected ? 8 : 4.5,
      outlineColor: Color.WHITE,
      outlineWidth: isSelected ? 1.5 : 1,
    };
  }

  if (marker.category === "ancient-city") {
    const isMajorCapital = MAJOR_ANCIENT_CAPITAL_IDS.has(marker.id);
    const baseSize = isMajorCapital ? 8 : 6.5;
    return {
      color: Color.fromCssColorString(
        isSelected ? "#fbbf24" : isMajorCapital ? "#f8fafc" : "#e2e8f0"
      ),
      pixelSize: isSelected ? baseSize + 2.5 : baseSize,
      outlineColor: isSelected
        ? Color.WHITE
        : Color.fromCssColorString("#020617").withAlpha(0.9),
      outlineWidth: isSelected ? 1.5 : 1,
    };
  }

  if (marker.category === "ancient-heartland") {
    return {
      color: Color.fromCssColorString(marker.color || "#38bdf8").withAlpha(
        isSelected ? 0.98 : 0.82
      ),
      pixelSize: isSelected ? 7.5 : 5,
      outlineColor: Color.fromCssColorString("#e2e8f0").withAlpha(
        isSelected ? 0.95 : 0.65
      ),
      outlineWidth: isSelected ? 1.5 : 1,
    };
  }

  if (marker.category === "ancient-war") {
    return {
      color: Color.fromCssColorString(isSelected ? "#f87171" : "#dc2626"),
      pixelSize: isSelected ? 12 : 8.5,
      outlineColor: Color.WHITE,
      outlineWidth: isSelected ? 2 : 1.5,
    };
  }

  if (marker.category === "ancient-calamity") {
    return {
      color: Color.fromCssColorString(isSelected ? "#fb923c" : "#ea580c"),
      pixelSize: isSelected ? 12 : 8.5,
      outlineColor: Color.fromCssColorString("#fef3c7"),
      outlineWidth: isSelected ? 2 : 1.5,
    };
  }

  // Earthquakes: amber/yellow scaled by magnitude
  const mag = typeof marker.magnitude === "number" ? marker.magnitude : 4.5;
  const baseSize = Math.max(7, Math.min(20, (mag - 3) * 3.8));
  let fillHex = "#facc15"; // yellow-400
  if (mag >= 6.0) {
    fillHex = "#ef4444"; // red-500 for strong quakes
  } else if (mag >= 5.0) {
    fillHex = "#f59e0b"; // amber-500
  }

  return {
    color: Color.fromCssColorString(fillHex),
    pixelSize: isSelected ? baseSize + 4 : baseSize,
    outlineColor: Color.WHITE,
    outlineWidth: isSelected ? 2.5 : 1.5,
  };
}

export function useCesiumViewer(
  containerRef,
  {
    globeStyle = "satellite",
    defaultAltitude = 18000000,
    prehistoricMapUrl = null,
    prehistoricBlend = null,
    paleoCoastlinesGeoJson = null,
    showPolarAxis = false,
    showNightLights = false,
    chicxulubImpactKey = null,
    onChicxulubStageChange,
    onChicxulubAsteroidScreenPos,
    onChicxulubComplete,
    isAutoRotating = true,
    isPlaying = false,
    markers = [],
    orbitPath = null,
    ancientBordersUrl = null,
    ancientActiveCivs = null,
    ancientAllCivs = null,
    selectedTerritoryId = null,
    onTerritorySelect,
    onBordersMatchedIds,
    ancientTradeRoutes = null,
    selectedTradeRouteId = null,
    onTradeRouteSelect,
    modernBordersUrl = null,
    modernActiveNations = null,
    modernAllNations = null,
    selectedModernNationId = null,
    onModernTerritorySelect,
    modernRoutes = null,
    selectedModernRouteId = null,
    onModernRouteSelect,
    selectedMarkerId = null,
    flyToTarget = null,
    imageryOverlay = null,
    onReady,
    onLocationSelect,
    onMarkerSelect,
  } = {}
) {
  const viewerRef = useRef(null);
  const isFlyingRef = useRef(false);
  const isDraggingRef = useRef(false);
  const isAutoRotatingRef = useRef(isAutoRotating);
  const isPlayingRef = useRef(isPlaying);
  const currentSpinRateRef = useRef(IDLE_SPIN_RATE);
  const defaultAltitudeRef = useRef(defaultAltitude);
  const markerMapRef = useRef(new Map());
  const selectedMarkerIdRef = useRef(selectedMarkerId);
  const hoveredMarkerIdRef = useRef(null);
  const baseLayerRef = useRef(null);
  const graticuleLayerRef = useRef(null);
  const ancientParchmentLayerRef = useRef(null);
  const ancientGraticuleLayerRef = useRef(null);
  const natGeoBaseLayerRef = useRef(null);
  const nightLightsLayerRef = useRef(null);
  const showNightLightsRef = useRef(showNightLights);
  const modernTerritoriesRef = useRef(null);
  const modernOutlinesRef = useRef(null);
  const snapshotCacheRef = useRef(new Map());
  const snapshotPendingRef = useRef(new Map());
  const activeSnapshotUrlRef = useRef(null);
  const crossfadeRafRef = useRef(null);
  const modernRoutesRef = useRef(null);
  const modernTerritoryMapRef = useRef(new Map());
  const hoveredModernTerritoryIdRef = useRef(null);
  const selectedModernNationIdRef = useRef(selectedModernNationId);
  const modernActiveNationsRef = useRef(modernActiveNations);
  const modernAllNationsRef = useRef(modernAllNations);
  const modernRouteMapRef = useRef(new Map());
  const hoveredModernRouteIdRef = useRef(null);
  const selectedModernRouteIdRef = useRef(selectedModernRouteId);
  const onModernTerritorySelectRef = useRef(onModernTerritorySelect);
  const onModernRouteSelectRef = useRef(onModernRouteSelect);
  const restyleModernBordersRef = useRef(null);
  const bordersDataSourceRef = useRef(null);
  const paleoCoastlinesRef = useRef(null);
  const polarAxisRef = useRef(null);
  const impactDataSourceRef = useRef(null);
  const isImpactRunningRef = useRef(false);
  const impactRunIdRef = useRef(0);
  const orbitDataSourceRef = useRef(null);
  const ancientTerritoriesRef = useRef(null);
  const ancientOutlinesRef = useRef(null);
  const ancientSnapshotCacheRef = useRef(new Map());
  const activeAncientUrlRef = useRef(null);
  const ancientTradeRoutesRef = useRef(null);
  const territoryMapRef = useRef(new Map());
  const hoveredTerritoryIdRef = useRef(null);
  const selectedTerritoryIdRef = useRef(selectedTerritoryId);
  const ancientActiveCivsRef = useRef(ancientActiveCivs);
  const ancientAllCivsRef = useRef(ancientAllCivs);
  const tradeRouteMapRef = useRef(new Map());
  const hoveredTradeRouteIdRef = useRef(null);
  const selectedTradeRouteIdRef = useRef(selectedTradeRouteId);
  const onTerritorySelectRef = useRef(onTerritorySelect);
  const onBordersMatchedIdsRef = useRef(onBordersMatchedIds);
  const onTradeRouteSelectRef = useRef(onTradeRouteSelect);
  const restyleAncientBordersRef = useRef(null);
  const prehistoricPoolRef = useRef(new Map());
  const prehistoricPendingRef = useRef(new Map());
  const overlayLayerRef = useRef(null);
  const onReadyRef = useRef(onReady);
  const onLocationSelectRef = useRef(onLocationSelect);
  const onMarkerSelectRef = useRef(onMarkerSelect);
  const onChicxulubStageChangeRef = useRef(onChicxulubStageChange);
  const onChicxulubAsteroidScreenPosRef = useRef(onChicxulubAsteroidScreenPos);
  const onChicxulubCompleteRef = useRef(onChicxulubComplete);
  const [error, setError] = useState(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    defaultAltitudeRef.current = defaultAltitude;
  }, [defaultAltitude]);

  useEffect(() => {
    isAutoRotatingRef.current = isAutoRotating;
  }, [isAutoRotating]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    selectedMarkerIdRef.current = selectedMarkerId;
  }, [selectedMarkerId]);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    onLocationSelectRef.current = onLocationSelect;
  }, [onLocationSelect]);

  useEffect(() => {
    onMarkerSelectRef.current = onMarkerSelect;
  }, [onMarkerSelect]);

  useEffect(() => {
    onTerritorySelectRef.current = onTerritorySelect;
  }, [onTerritorySelect]);

  useEffect(() => {
    onBordersMatchedIdsRef.current = onBordersMatchedIds;
  }, [onBordersMatchedIds]);

  useEffect(() => {
    selectedTerritoryIdRef.current = selectedTerritoryId;
    if (restyleAncientBordersRef.current) {
      restyleAncientBordersRef.current();
    }
  }, [selectedTerritoryId]);

  useEffect(() => {
    ancientActiveCivsRef.current = ancientActiveCivs;
  }, [ancientActiveCivs]);

  useEffect(() => {
    ancientAllCivsRef.current = ancientAllCivs;
  }, [ancientAllCivs]);

  useEffect(() => {
    onTradeRouteSelectRef.current = onTradeRouteSelect;
  }, [onTradeRouteSelect]);

  useEffect(() => {
    selectedTradeRouteIdRef.current = selectedTradeRouteId;
  }, [selectedTradeRouteId]);

  useEffect(() => {
    selectedModernNationIdRef.current = selectedModernNationId;
    if (restyleModernBordersRef.current) {
      restyleModernBordersRef.current();
    }
  }, [selectedModernNationId]);

  useEffect(() => {
    modernActiveNationsRef.current = modernActiveNations;
  }, [modernActiveNations]);

  useEffect(() => {
    modernAllNationsRef.current = modernAllNations;
  }, [modernAllNations]);

  useEffect(() => {
    onModernTerritorySelectRef.current = onModernTerritorySelect;
  }, [onModernTerritorySelect]);

  useEffect(() => {
    onModernRouteSelectRef.current = onModernRouteSelect;
  }, [onModernRouteSelect]);

  useEffect(() => {
    selectedModernRouteIdRef.current = selectedModernRouteId;
  }, [selectedModernRouteId]);

  useEffect(() => {
    showNightLightsRef.current = showNightLights;
    if (restyleModernBordersRef.current) {
      restyleModernBordersRef.current();
    }
  }, [showNightLights]);

  useEffect(() => {
    onChicxulubStageChangeRef.current = onChicxulubStageChange;
  }, [onChicxulubStageChange]);

  useEffect(() => {
    onChicxulubAsteroidScreenPosRef.current = onChicxulubAsteroidScreenPos;
  }, [onChicxulubAsteroidScreenPos]);

  useEffect(() => {
    onChicxulubCompleteRef.current = onChicxulubComplete;
  }, [onChicxulubComplete]);

  // Initialize Cesium Viewer once per mount
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const markerMap = markerMapRef.current;
    let viewer = null;
    let handler = null;
    let resizeObserver = null;
    let cancelled = false;

    try {
      const hasIonToken = Boolean(CESIUM_ION_TOKEN);
      if (hasIonToken) {
        Ion.defaultAccessToken = CESIUM_ION_TOKEN;
      }

      const viewerOptions = {
        animation: false,
        timeline: false,
        geocoder: false,
        homeButton: false,
        fullscreenButton: false,
        sceneModePicker: false,
        baseLayerPicker: false,
        navigationHelpButton: false,
        selectionIndicator: false,
        infoBox: false,
        shouldAnimate: false,
        shadows: false,
        terrainShadows: ShadowMode.DISABLED,
        msaaSamples: 1,
        contextOptions: {
          webgl: {
            alpha: false,
            antialias: true,
            powerPreference: "high-performance",
            failIfMajorPerformanceCaveat: false,
          },
        },
      };

      if (!hasIonToken) {
        const esriProvider = new UrlTemplateImageryProvider({
          url: ESRI_WORLD_IMAGERY_URL,
          maximumLevel: 18,
          credit: ESRI_ATTRIBUTION,
        });
        viewerOptions.baseLayer = new ImageryLayer(esriProvider);
        viewerOptions.terrainProvider = new EllipsoidTerrainProvider();
      }

      viewer = new Viewer(container, viewerOptions);
      viewerRef.current = viewer;

      // Capture real Cesium renderError diagnostics (instead of opaque "[object Object]") & handle WebGL context loss cleanly
      const handleRenderError = (_scene, renderErr) => {
        let details;
        try {
          details =
            renderErr instanceof Error
              ? `${renderErr.name}: ${renderErr.message}\n${renderErr.stack || ""}`
              : JSON.stringify(renderErr, Object.getOwnPropertyNames(renderErr || {}));
        } catch {
          details = String(renderErr);
        }
        console.error("Cesium renderError:", renderErr, details);
      };
      viewer.scene.renderError.addEventListener(handleRenderError);

      const canvasEl = viewer.canvas;
      const handleContextLost = (event) => {
        event.preventDefault();
        console.error("Cesium WebGL context lost:", event);
        if (!cancelled) {
          setError("3D globe WebGL context was lost. Restoring...");
        }
      };
      const handleContextRestored = () => {
        console.info("Cesium WebGL context restored.");
        if (!cancelled) {
          setError(null);
        }
      };
      canvasEl.addEventListener("webglcontextlost", handleContextLost, false);
      canvasEl.addEventListener("webglcontextrestored", handleContextRestored, false);
      // Balanced resolution & lean post-processing pipeline for steady 60fps spinning/zooming across all GPUs
      viewer.resolutionScale = Math.min(window.devicePixelRatio || 1, 1.15);
      viewer.scene.globe.maximumScreenSpaceError = 2.5;
      viewer.scene.fog.enabled = false;
      viewer.scene.highDynamicRange = false;
      if (viewer.scene.postProcessStages?.fxaa) {
        viewer.scene.postProcessStages.fxaa.enabled = false;
      }
      baseLayerRef.current =
        viewer.imageryLayers.length > 0 ? viewer.imageryLayers.get(0) : null;

      // Configure camera zoom (wheel, pinch) and hide far-side markers behind Earth
      const cameraController = viewer.scene.screenSpaceCameraController;
      cameraController.enableRotate = true;
      cameraController.enableZoom = true;
      cameraController.zoomEventTypes = [
        CameraEventType.WHEEL,
        CameraEventType.PINCH,
        CameraEventType.RIGHT_DRAG,
      ];
      cameraController.minimumZoomDistance = 1500;
      cameraController.maximumZoomDistance = 40000000;
      viewer.scene.globe.depthTestAgainstTerrain = true;

      // Frame Earth in the viewport immediately
      viewer.camera.setView({
        destination: Cartesian3.fromDegrees(
          78.96,
          20.59,
          defaultAltitudeRef.current
        ),
      });

      if (!hasIonToken && viewer.cesiumWidget?.creditContainer) {
        const logoEl = viewer.cesiumWidget.creditContainer.querySelector(
          ".cesium-credit-logoContainer"
        );
        if (logoEl) {
          logoEl.style.display = "none";
        }
      }

      // Click handler: check marker pick first, otherwise report globe coordinates
      handler = new ScreenSpaceEventHandler(viewer.scene.canvas);
      handler.setInputAction((movement) => {
        if (viewer.isDestroyed()) return;

        const picked = viewer.scene.pick(movement.position);
        const pickedId = picked?.id?.id;
        if (pickedId && markerMapRef.current.has(pickedId)) {
          if (onMarkerSelectRef.current) {
            onMarkerSelectRef.current(markerMapRef.current.get(pickedId));
          }
          return;
        }
        if (pickedId && tradeRouteMapRef.current.has(pickedId)) {
          if (onTradeRouteSelectRef.current) {
            onTradeRouteSelectRef.current(tradeRouteMapRef.current.get(pickedId));
          }
          return;
        }
        if (pickedId && modernRouteMapRef.current.has(pickedId)) {
          if (onModernRouteSelectRef.current) {
            onModernRouteSelectRef.current(modernRouteMapRef.current.get(pickedId));
          }
          return;
        }
        if (pickedId && territoryMapRef.current.has(pickedId)) {
          if (onTerritorySelectRef.current) {
            const entry = territoryMapRef.current.get(pickedId);
            onTerritorySelectRef.current({
              civ: entry.civ || null,
              polityName: entry.polityName,
              subjectTo: entry.subjectTo,
              baseHex: entry.baseHex,
            });
          }
          return;
        }
        if (pickedId && modernTerritoryMapRef.current.has(pickedId)) {
          if (onModernTerritorySelectRef.current) {
            const entry = modernTerritoryMapRef.current.get(pickedId);
            onModernTerritorySelectRef.current({
              nation: entry.nation || null,
              polityName: entry.polityName,
              subjectTo: entry.subjectTo,
            });
          }
          return;
        }

        if (!onLocationSelectRef.current) return;
        const cartesian = viewer.camera.pickEllipsoid(
          movement.position,
          viewer.scene.globe.ellipsoid
        );
        if (!cartesian) return;

        const cartographic = Cartographic.fromCartesian(cartesian);
        const lat = CesiumMath.toDegrees(cartographic.latitude);
        const lng = CesiumMath.toDegrees(cartographic.longitude);
        onLocationSelectRef.current({ lat, lng });
      }, ScreenSpaceEventType.LEFT_CLICK);

      // Hover handler: subtle crisp size bump (~8-11px -> 12-14px) on hovered globe markers
      const applyMarkerHoverSize = (entityId, isHovered) => {
        if (!viewer || viewer.isDestroyed() || !entityId) return;
        const marker = markerMapRef.current.get(entityId);
        if (!marker) return;
        const entity = viewer.entities.getById(entityId);
        if (!entity) return;

        const isActive = isHovered || selectedMarkerIdRef.current === entityId;
        if (entity.billboard) {
          let px = isActive ? 12 : 9;
          if (marker.category === "ancient-monument") {
            px = isActive ? 12 : 9;
            entity.billboard.image = getMonumentStarIconUrl(isActive);
          } else if (marker.category === "ancient-city") {
            const isMajor = MAJOR_ANCIENT_CAPITAL_IDS.has(marker.id);
            px = isActive ? (isMajor ? 9.5 : 8) : isMajor ? 7 : 6;
          } else if (marker.category === "ancient-heartland") {
            px = isActive ? 7 : 4.5;
          } else if (marker.category === "modern-city") {
            px = isActive ? 7.5 : 5;
          } else if (marker.category === "modern-space") {
            px = isActive ? 10 : 7.5;
          } else if (
            marker.category === "modern-wonder" ||
            marker.category === "modern-milestone"
          ) {
            px = isActive ? 10 : 7.5;
          }
          entity.billboard.width = px;
          entity.billboard.height = px;
          return;
        }
        if (!entity.point) return;

        const style = getMarkerStyle(marker, isActive);
        entity.point.pixelSize = style.pixelSize;
        entity.point.outlineWidth = style.outlineWidth;
      };

      // Track active drag/pinch so MOUSE_MOVE skips expensive WebGL picking while dragging/zooming
      let lastPickAt = 0;
      const markDragStart = () => {
        isDraggingRef.current = true;
      };
      const markDragEnd = () => {
        isDraggingRef.current = false;
      };
      window.addEventListener("pointerup", markDragEnd);
      window.addEventListener("pointercancel", markDragEnd);
      handler.setInputAction(markDragStart, ScreenSpaceEventType.LEFT_DOWN);
      handler.setInputAction(markDragStart, ScreenSpaceEventType.RIGHT_DOWN);
      handler.setInputAction(markDragStart, ScreenSpaceEventType.MIDDLE_DOWN);
      handler.setInputAction(markDragStart, ScreenSpaceEventType.PINCH_START);
      handler.setInputAction(markDragEnd, ScreenSpaceEventType.LEFT_UP);
      handler.setInputAction(markDragEnd, ScreenSpaceEventType.RIGHT_UP);
      handler.setInputAction(markDragEnd, ScreenSpaceEventType.MIDDLE_UP);
      handler.setInputAction(markDragEnd, ScreenSpaceEventType.PINCH_END);

      handler.setInputAction((movement) => {
        if (viewer.isDestroyed()) return;
        // Skip synchronous GPU framebuffer readback while dragging, zooming, flying, or running PLAY
        if (
          isDraggingRef.current ||
          isFlyingRef.current ||
          isPlayingRef.current
        ) {
          return;
        }
        const now = performance.now();
        if (now - lastPickAt < HOVER_PICK_THROTTLE_MS) return;
        lastPickAt = now;

        const picked = viewer.scene.pick(movement.endPosition);
        const pickedId = picked?.id?.id || null;
        const isKnownMarker = Boolean(
          pickedId && markerMapRef.current.has(pickedId)
        );
        const isKnownRoute = Boolean(
          pickedId && tradeRouteMapRef.current.has(pickedId)
        );
        const isKnownModernRoute = Boolean(
          pickedId && modernRouteMapRef.current.has(pickedId)
        );
        const isKnownTerritory = Boolean(
          pickedId && territoryMapRef.current.has(pickedId)
        );
        const isKnownModernTerritory = Boolean(
          pickedId && modernTerritoryMapRef.current.has(pickedId)
        );
        const isKnownInteractive = Boolean(
          isKnownMarker ||
            isKnownRoute ||
            isKnownModernRoute ||
            isKnownTerritory ||
            isKnownModernTerritory
        );
        const nextHoverId = isKnownMarker ? pickedId : null;
        const prevHoverId = hoveredMarkerIdRef.current;

        if (nextHoverId !== prevHoverId) {
          hoveredMarkerIdRef.current = nextHoverId;

          if (prevHoverId) {
            applyMarkerHoverSize(prevHoverId, false);
          }
          if (nextHoverId) {
            applyMarkerHoverSize(nextHoverId, true);
          }
        }

        const nextHoverRouteId = !isKnownMarker && isKnownRoute ? pickedId : null;
        const prevHoverRouteId = hoveredTradeRouteIdRef.current;
        if (nextHoverRouteId !== prevHoverRouteId) {
          hoveredTradeRouteIdRef.current = nextHoverRouteId;
          const routesDs = ancientTradeRoutesRef.current;
          if (routesDs && !viewer.isDestroyed()) {
            const updateRouteWidth = (entityId, hovered) => {
              if (!entityId) return;
              const routeObj = tradeRouteMapRef.current.get(entityId);
              const routeEnt = routesDs.entities.getById(entityId);
              if (!routeEnt?.polyline || !routeObj) return;
              const isSelected = routeObj.id === selectedTradeRouteIdRef.current;
              const style = getAntiqueRouteStyle(routeObj);
              const baseWidth = style.dashed ? 2.0 : 3.8;
              const activeWidth = style.dashed ? 3.0 : 4.8;
              routeEnt.polyline.width =
                isSelected || hovered ? activeWidth : baseWidth;
            };
            updateRouteWidth(prevHoverRouteId, false);
            updateRouteWidth(nextHoverRouteId, true);
          }
        }

        const nextHoverTerritoryId =
          !isKnownMarker && isKnownTerritory ? pickedId : null;
        if (nextHoverTerritoryId !== hoveredTerritoryIdRef.current) {
          hoveredTerritoryIdRef.current = nextHoverTerritoryId;
          if (restyleAncientBordersRef.current) {
            restyleAncientBordersRef.current();
          }
        }

        const nextHoverModernRouteId =
          !isKnownMarker && isKnownModernRoute ? pickedId : null;
        const prevHoverModernRouteId = hoveredModernRouteIdRef.current;
        if (nextHoverModernRouteId !== prevHoverModernRouteId) {
          hoveredModernRouteIdRef.current = nextHoverModernRouteId;
          const mRoutesDs = modernRoutesRef.current;
          if (mRoutesDs && !viewer.isDestroyed()) {
            const updateModernRouteWidth = (entityId, hovered) => {
              if (!entityId) return;
              const routeObj = modernRouteMapRef.current.get(entityId);
              const routeEnt = mRoutesDs.entities.getById(entityId);
              if (!routeEnt?.polyline || !routeObj) return;
              const isSelected = routeObj.id === selectedModernRouteIdRef.current;
              const baseW = 1.4;
              routeEnt.polyline.width = isSelected || hovered ? 2.4 : baseW;
            };
            updateModernRouteWidth(prevHoverModernRouteId, false);
            updateModernRouteWidth(nextHoverModernRouteId, true);
          }
        }

        const nextHoverModernTerritoryId =
          !isKnownMarker && isKnownModernTerritory ? pickedId : null;
        if (nextHoverModernTerritoryId !== hoveredModernTerritoryIdRef.current) {
          hoveredModernTerritoryIdRef.current = nextHoverModernTerritoryId;
          if (restyleModernBordersRef.current) {
            restyleModernBordersRef.current();
          }
        }

        viewer.scene.canvas.style.cursor = isKnownInteractive ? "pointer" : "";
      }, ScreenSpaceEventType.MOUSE_MOVE);

      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => {
          if (viewer && !viewer.isDestroyed()) {
            viewer.resize();
          }
        });
        resizeObserver.observe(container);
      }

      const handleWheel = (event) => {
        if (!viewer || viewer.isDestroyed()) return;
        event.preventDefault();
        event.stopPropagation();

        const delta = event.deltaY;
        if (!delta) return;

        const height = viewer.camera.positionCartographic.height;
        // Trackpad pinch on Windows/Chrome sets ctrlKey=true with smaller deltaY values
        const sensitivity = event.ctrlKey ? 0.015 : 0.0022;
        const clampedFactor = Math.min(Math.abs(delta) * sensitivity, 0.35);
        const zoomAmount = Math.max(height * clampedFactor, 250);

        if (delta < 0) {
          viewer.camera.zoomIn(zoomAmount);
        } else {
          viewer.camera.zoomOut(zoomAmount);
        }
      };

      container.addEventListener("wheel", handleWheel, {
        passive: false,
        capture: true,
      });

      const handleKeyDown = (event) => {
        if (!viewer || viewer.isDestroyed()) return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;

        const target = event.target;
        const tagName = target?.tagName?.toUpperCase();
        if (
          tagName === "INPUT" ||
          tagName === "TEXTAREA" ||
          tagName === "SELECT" ||
          target?.isContentEditable
        ) {
          return;
        }

        const { key, code } = event;
        if (key === "+" || key === "=" || code === "NumpadAdd") {
          event.preventDefault();
          const height = viewer.camera.positionCartographic.height;
          viewer.camera.zoomIn(height * 0.35);
        } else if (key === "-" || key === "_" || code === "NumpadSubtract") {
          event.preventDefault();
          const height = viewer.camera.positionCartographic.height;
          viewer.camera.zoomOut(height * 0.35);
        } else if (key === "0" || key === "r" || key === "R") {
          event.preventDefault();
          viewer.camera.flyTo({
            destination: Cartesian3.fromDegrees(
              78.96,
              20.59,
              defaultAltitudeRef.current
            ),
            duration: 1.2,
          });
        }
      };

      window.addEventListener("keydown", handleKeyDown);

      queueMicrotask(() => {
        if (!cancelled) {
          setIsReady(true);
        }
      });

      if (onReadyRef.current) {
        onReadyRef.current(viewer);
      }

      return () => {
        cancelled = true;
        isImpactRunningRef.current = false;
        impactRunIdRef.current += 1;
        setIsReady(false);
        container.removeEventListener("wheel", handleWheel, { capture: true });
        window.removeEventListener("keydown", handleKeyDown);
        window.removeEventListener("pointerup", markDragEnd);
        window.removeEventListener("pointercancel", markDragEnd);
        if (canvasEl) {
          canvasEl.removeEventListener("webglcontextlost", handleContextLost);
          canvasEl.removeEventListener("webglcontextrestored", handleContextRestored);
        }
        if (resizeObserver) {
          resizeObserver.disconnect();
        }
        if (handler && !handler.isDestroyed()) {
          handler.destroy();
        }
        if (viewer && !viewer.isDestroyed()) {
          try {
            viewer.scene.renderError.removeEventListener(handleRenderError);
          } catch {
            // ignore if scene already torn down
          }
          const gl = viewer.scene?.context?._gl || null;
          viewer.destroy();
          // Immediately release WebGL context slot so navigating between Cesium & Three.js never exhausts browser WebGL contexts
          try {
            gl?.getExtension("WEBGL_lose_context")?.loseContext();
          } catch {
            // ignore if context already lost
          }
        }
        viewerRef.current = null;
        markerMap.clear();
      };
    } catch (err) {
      const message = err?.message || "Failed to initialize CesiumJS 3D globe.";
      queueMicrotask(() => {
        if (!cancelled) {
          setError(message);
        }
      });

      return () => {
        cancelled = true;
        setIsReady(false);
        if (resizeObserver) {
          resizeObserver.disconnect();
        }
        if (handler && !handler.isDestroyed()) {
          handler.destroy();
        }
        if (viewer && !viewer.isDestroyed()) {
          viewer.destroy();
        }
        viewerRef.current = null;
        markerMap.clear();
      };
    }
  }, [containerRef]);

  // Sync point markers onto Cesium entities (batched via suspendEvents/resumeEvents & skipped when unchanged)
  const markersKey = Array.isArray(markers)
    ? markers
        .map(
          (m) =>
            `${m.id}:${m.category || ""}:${m.lat}:${m.lng}:${m.altitudeM || ""}:${m.tempC ?? ""}:${m.aqi ?? ""}:${m.precipitationMm ?? ""}:${m.magnitude ?? ""}`
        )
        .join("|")
    : "";
  const markersLatestRef = useRef(markers);
  useEffect(() => {
    markersLatestRef.current = markers;
  }, [markers]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return;

    const list = markersLatestRef.current;
    viewer.entities.suspendEvents();
    try {
      viewer.entities.removeAll();
      markerMapRef.current.clear();

      if (!Array.isArray(list) || list.length === 0) return;

      for (const marker of list) {
        if (typeof marker.lat !== "number" || typeof marker.lng !== "number") {
          continue;
        }
        const isSelected = marker.id === selectedMarkerId;
        const hasAltitude =
          typeof marker.altitudeM === "number" && marker.altitudeM > 0;
        const position = Cartesian3.fromDegrees(
          marker.lng,
          marker.lat,
          hasAltitude ? marker.altitudeM : 45000
        );
        const markerEyeOffset = SHARED_MARKER_EYE_OFFSET;

      // Antique gold diamond emblem for Monuments, Wonders & Landmarks
      if (marker.category === "ancient-monument") {
        const starUrl = getMonumentStarIconUrl(isSelected);
        const px = isSelected ? 12 : 9;
        if (starUrl) {
          viewer.entities.add({
            id: marker.id,
            name: marker.title || marker.name || "Ancient Monument",
            position,
            billboard: {
              image: starUrl,
              width: px,
              height: px,
              sizeInMeters: false,
              eyeOffset: markerEyeOffset,
              heightReference: HeightReference.NONE,
              disableDepthTestDistance: 0,
            },
          });
          markerMapRef.current.set(marker.id, marker);
          continue;
        }
      }

      // Wax-seal crimson wars & muted terracotta-umber calamities
      if (
        marker.category === "ancient-calamity" ||
        marker.category === "ancient-war"
      ) {
        const iconUrl =
          marker.category === "ancient-calamity"
            ? getCalamityDiamondIconUrl()
            : getWarCrossedDotIconUrl();
        const px = isSelected ? 12 : 9;
        if (iconUrl) {
          viewer.entities.add({
            id: marker.id,
            name: marker.title || marker.name || "Historical Event",
            position,
            billboard: {
              image: iconUrl,
              width: px,
              height: px,
              sizeInMeters: false,
              eyeOffset: markerEyeOffset,
              heightReference: HeightReference.NONE,
              disableDepthTestDistance: 0,
            },
          });
          markerMapRef.current.set(marker.id, marker);
          continue;
        }
      }

      // Ivory/parchment city dots with dark-bronze ring & muted archival heartland dots
      if (
        marker.category === "ancient-city" ||
        marker.category === "ancient-heartland"
      ) {
        const isMajorCapital =
          marker.category === "ancient-city" &&
          MAJOR_ANCIENT_CAPITAL_IDS.has(marker.id);
        const fillHex =
          marker.category === "ancient-city"
            ? isSelected
              ? "#f3ddb0"
              : "#efe3c6"
            : getArchivalCivColor(marker.civId || marker.id);
        const strokeHex =
          marker.category === "ancient-city"
            ? isSelected
              ? "#fff8e7"
              : "#4a3721"
            : "#4a3721";
        const px =
          marker.category === "ancient-city"
            ? isSelected
              ? isMajorCapital
                ? 9.5
                : 8
              : isMajorCapital
                ? 7
                : 6
            : isSelected
              ? 7
              : 4.5;
        const dotUrl = getCrispCircleDotUrl(fillHex, strokeHex, isSelected ? 5 : 4.5);
        if (dotUrl) {
          viewer.entities.add({
            id: marker.id,
            name: marker.title || marker.name || "Ancient Site",
            position,
            billboard: {
              image: dotUrl,
              width: px,
              height: px,
              sizeInMeters: false,
              eyeOffset: markerEyeOffset,
              heightReference: HeightReference.NONE,
              disableDepthTestDistance: 0,
            },
          });
          markerMapRef.current.set(marker.id, marker);
          continue;
        }
      }

      // Modern Earth minimal printed-atlas markers (crisp tiny charcoal/crimson dots & compact diamonds)
      if (
        marker.category === "modern-wonder" ||
        marker.category === "modern-milestone" ||
        marker.category === "modern-space" ||
        marker.category === "modern-city"
      ) {
        const isNight = showNightLights;
        let iconUrl;
        let px;
        if (marker.category === "modern-wonder") {
          iconUrl = getModernDiamondIconUrl(
            isNight
              ? isSelected
                ? "#7dd3fc"
                : "#38bdf8"
              : isSelected
                ? "#143852"
                : "#1f4e6e",
            isNight ? "#ffffff" : "#f2eee4"
          );
          px = isSelected ? 10 : 7.5;
        } else if (marker.category === "modern-milestone") {
          iconUrl = getModernDiamondIconUrl(
            isNight
              ? isSelected
                ? "#fde68a"
                : "#f59e0b"
              : isSelected
                ? "#b32d2e"
                : "#8c2d2d",
            isNight ? "#ffffff" : "#f2eee4"
          );
          px = isSelected ? 10 : 7.5;
        } else if (marker.category === "modern-space") {
          iconUrl = getCrispCircleDotUrl(
            isNight
              ? isSelected
                ? "#67e8f9"
                : "#06b6d4"
              : isSelected
                ? "#0f4c75"
                : "#1b6ca8",
            isNight ? "#ffffff" : "#f2eee4",
            4.5
          );
          px = isSelected ? 10 : 7.5;
        } else {
          iconUrl = getCrispCircleDotUrl(
            isNight
              ? isSelected
                ? "#38bdf8"
                : "#f8fafc"
              : isSelected
                ? "#9e2a2b"
                : "#2b3036",
            isNight ? "#020617" : "#f2eee4",
            4.5
          );
          px = isSelected ? 7.5 : 5;
        }
        if (iconUrl) {
          viewer.entities.add({
            id: marker.id,
            name: marker.title || marker.name || "Modern Landmark",
            position,
            billboard: {
              image: iconUrl,
              width: px,
              height: px,
              sizeInMeters: false,
              eyeOffset: markerEyeOffset,
              heightReference: HeightReference.NONE,
              disableDepthTestDistance: 0,
            },
          });
          markerMapRef.current.set(marker.id, marker);
          continue;
        }
      }

      const style = getMarkerStyle(marker, isSelected);

      viewer.entities.add({
        id: marker.id,
        name: marker.title || marker.name || "Earth Event",
        position,
        point: {
          pixelSize: style.pixelSize,
          color: style.color,
          outlineColor: style.outlineColor,
          outlineWidth: style.outlineWidth,
          heightReference: HeightReference.NONE,
          disableDepthTestDistance: 0,
        },
      });
      markerMapRef.current.set(marker.id, marker);
      }
    } finally {
      if (!viewer.isDestroyed()) {
        viewer.entities.resumeEvents();
      }
    }
  }, [isReady, markersKey, selectedMarkerId, showNightLights]);

  // Render optional 3D orbital ground-track ribbon (e.g., ISS orbit)
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    const removeOrbit = () => {
      if (orbitDataSourceRef.current && !viewer.isDestroyed()) {
        viewer.dataSources.remove(orbitDataSourceRef.current, true);
      }
      orbitDataSourceRef.current = null;
    };

    removeOrbit();

    if (!Array.isArray(orbitPath) || orbitPath.length < 2) {
      return undefined;
    }

    const flatCoords = [];
    for (const pt of orbitPath) {
      if (typeof pt.lat !== "number" || typeof pt.lng !== "number") continue;
      const altM =
        typeof pt.altitudeKm === "number" ? pt.altitudeKm * 1000 : 420000;
      flatCoords.push(pt.lng, pt.lat, altM);
    }

    if (flatCoords.length < 6) return undefined;

    const ds = new CustomDataSource("orbital-track");
    ds.entities.add({
      name: "Orbital Track",
      polyline: {
        positions: Cartesian3.fromDegreesArrayHeights(flatCoords),
        width: 4,
        arcType: ArcType.GEODESIC,
        clampToGround: false,
        material: new PolylineGlowMaterialProperty({
          glowPower: 0.28,
          color: Color.fromCssColorString("#22d3ee"),
        }),
      },
    });

    viewer.dataSources.add(ds);
    orbitDataSourceRef.current = ds;

    return () => {
      removeOrbit();
    };
  }, [isReady, orbitPath]);

  // Switch between Esri satellite and minimal-dark wireframe globe style
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    let cancelled = false;

    const cleanupMinimalDark = () => {
      if (graticuleLayerRef.current && !viewer.isDestroyed()) {
        viewer.imageryLayers.remove(graticuleLayerRef.current, true);
      }
      graticuleLayerRef.current = null;

      if (bordersDataSourceRef.current && !viewer.isDestroyed()) {
        viewer.dataSources.remove(bordersDataSourceRef.current, true);
      }
      bordersDataSourceRef.current = null;
    };

    if (globeStyle === "minimal-dark") {
      if (baseLayerRef.current) {
        baseLayerRef.current.show = false;
      }

      viewer.scene.globe.baseColor = Color.fromCssColorString("#060c18");
      viewer.scene.backgroundColor = Color.BLACK;
      viewer.scene.globe.showGroundAtmosphere = false;

      // Subtle translucent lat/lng graticule grid (below heatmap overlay)
      const graticuleProvider = new GridImageryProvider({
        cells: 8,
        color: Color.WHITE,
        glowWidth: 0,
        backgroundColor: Color.TRANSPARENT,
      });
      const graticuleIndex = Math.min(1, viewer.imageryLayers.length);
      const graticuleLayer = viewer.imageryLayers.addImageryProvider(
        graticuleProvider,
        graticuleIndex
      );
      graticuleLayer.alpha = 0.08;
      graticuleLayerRef.current = graticuleLayer;

      // Crisp white 3D polyline coastlines & country borders floating ON TOP of heatmap
      fetchWorldBordersGeoJson().then((geojson) => {
        if (!geojson || cancelled || viewer.isDestroyed()) return;
        const dataSource = buildBordersDataSource(geojson);
        viewer.dataSources.add(dataSource);
        bordersDataSourceRef.current = dataSource;
      });

      return () => {
        cancelled = true;
        cleanupMinimalDark();
      };
    }

    const hasPrehistoric = Boolean(
      prehistoricBlend?.baseUrl || prehistoricMapUrl
    );
    const revealEsri = Boolean(prehistoricBlend?.revealEsri);

    const cleanupAncientOverlays = () => {
      if (ancientParchmentLayerRef.current && !viewer.isDestroyed()) {
        viewer.imageryLayers.remove(ancientParchmentLayerRef.current, true);
      }
      ancientParchmentLayerRef.current = null;
      if (ancientGraticuleLayerRef.current && !viewer.isDestroyed()) {
        viewer.imageryLayers.remove(ancientGraticuleLayerRef.current, true);
      }
      ancientGraticuleLayerRef.current = null;
      if (containerRef.current) {
        containerRef.current.style.filter = "";
      }
    };

    const cleanupNatGeoBase = () => {
      if (natGeoBaseLayerRef.current && !viewer.isDestroyed()) {
        viewer.imageryLayers.remove(natGeoBaseLayerRef.current, true);
      }
      natGeoBaseLayerRef.current = null;
    };

    // Restore satellite mode (unless opaque prehistoric paleomap or NatGeo political globe is active)
    cleanupMinimalDark();
    cleanupAncientOverlays();
    cleanupNatGeoBase();

    const isNatGeoDeskGlobe =
      globeStyle === "modern-orbital" && !showNightLights;

    if (baseLayerRef.current) {
      baseLayerRef.current.show =
        !isNatGeoDeskGlobe && (!hasPrehistoric || revealEsri);
      if (globeStyle === "ancient-satellite") {
        // Aged vellum/parchment & muted antique slate-blue oceans on real 3D satellite relief
        baseLayerRef.current.brightness = 0.48;
        baseLayerRef.current.contrast = 1.2;
        baseLayerRef.current.saturation = 0.2;
        baseLayerRef.current.gamma = 0.98;
        baseLayerRef.current.hue = 0.06;
      } else if (globeStyle === "modern-orbital") {
        // Darkened rich navy-cobalt base beneath NASA VIIRS Black Marble Night Lights
        baseLayerRef.current.brightness = 0.34;
        baseLayerRef.current.contrast = 1.12;
        baseLayerRef.current.saturation = 0.65;
        baseLayerRef.current.gamma = 0.96;
        baseLayerRef.current.hue = 0;
      } else {
        // Atmosphere & standard satellite Earth: rich navy-cobalt oceans & crisp continental relief
        baseLayerRef.current.brightness = 1.0;
        baseLayerRef.current.contrast = 1.12;
        baseLayerRef.current.saturation = 1.14;
        baseLayerRef.current.gamma = 0.97;
        baseLayerRef.current.hue = 0;
      }
    }
    viewer.scene.globe.baseColor = Color.fromCssColorString(
      globeStyle === "ancient-satellite"
        ? "#0d0b08"
        : isNatGeoDeskGlobe
          ? "#59a9d6"
          : globeStyle === "modern-orbital"
            ? "#040b18"
            : "#0b1220"
    );
    viewer.scene.backgroundColor = Color.BLACK;
    viewer.scene.globe.showGroundAtmosphere =
      globeStyle === "ancient-satellite" || isNatGeoDeskGlobe
        ? false
        : !hasPrehistoric || revealEsri;

    if (viewer.scene.skyAtmosphere) {
      if (globeStyle === "ancient-satellite") {
        // Warm muted antique gold/brass armillary rim glow against obsidian space
        viewer.scene.skyAtmosphere.hueShift = -0.46;
        viewer.scene.skyAtmosphere.saturationShift = -0.24;
        viewer.scene.skyAtmosphere.brightnessShift = -0.22;
      } else if (isNatGeoDeskGlobe) {
        // Airy pale sky-blue halo around the bright political desk globe against pitch-black space
        viewer.scene.skyAtmosphere.hueShift = 0.02;
        viewer.scene.skyAtmosphere.saturationShift = -0.15;
        viewer.scene.skyAtmosphere.brightnessShift = 0.06;
      } else if (globeStyle === "modern-orbital") {
        viewer.scene.skyAtmosphere.hueShift = 0.04;
        viewer.scene.skyAtmosphere.saturationShift = 0.08;
        viewer.scene.skyAtmosphere.brightnessShift = 0.04;
      } else {
        // Luminous Rayleigh-blue horizon limb for Atmosphere & standard satellite Earth
        viewer.scene.skyAtmosphere.hueShift = 0.02;
        viewer.scene.skyAtmosphere.saturationShift = 0.08;
        viewer.scene.skyAtmosphere.brightnessShift = 0.04;
      }
    }

    if (isNatGeoDeskGlobe) {
      getNatGeoAtlasDataUrl().then((dataUrl) => {
        if (!dataUrl || cancelled || viewer.isDestroyed()) return;
        SingleTileImageryProvider.fromUrl(dataUrl, {
          rectangle: Rectangle.MAX_VALUE,
          tileWidth: 2048,
          tileHeight: 1024,
        })
          .then((provider) => {
            if (cancelled || viewer.isDestroyed()) return;
            cleanupNatGeoBase();
            const layer = viewer.imageryLayers.addImageryProvider(
              provider,
              Math.min(1, viewer.imageryLayers.length)
            );
            layer.alpha = 1.0;
            layer.contrast = 1.08;
            layer.saturation = 1.1;
            layer.gamma = 0.98;
            layer.magnificationFilter = TextureMagnificationFilter.LINEAR;
            layer.minificationFilter = TextureMinificationFilter.LINEAR;
            natGeoBaseLayerRef.current = layer;
          })
          .catch(() => {});
      });

      return () => {
        cancelled = true;
        cleanupNatGeoBase();
      };
    }

    if (globeStyle === "ancient-satellite") {
      // Subtle warm parchment CSS filter strictly on Ancient Earth's canvas container
      if (containerRef.current) {
        containerRef.current.style.filter =
          "sepia(0.32) contrast(1.06) brightness(0.88)";
      }

      // 1. Subtle warm vellum wash over the base satellite relief
      const washUrl = getAntiqueParchmentWashUrl();
      if (washUrl) {
        SingleTileImageryProvider.fromUrl(washUrl, {
          rectangle: Rectangle.MAX_VALUE,
          tileWidth: 64,
          tileHeight: 32,
        })
          .then((provider) => {
            if (cancelled || viewer.isDestroyed()) return;
            const washLayer = viewer.imageryLayers.addImageryProvider(
              provider,
              Math.min(1, viewer.imageryLayers.length)
            );
            washLayer.alpha = 0.12;
            ancientParchmentLayerRef.current = washLayer;
          })
          .catch(() => {});
      }

      // 2. Delicate warm bronze/ivory latitude-longitude graticule (alpha 0.12)
      const bronzeGraticule = new GridImageryProvider({
        cells: 6,
        color: Color.fromCssColorString("#d6be96"),
        glowWidth: 0,
        backgroundColor: Color.TRANSPARENT,
      });
      const gratLayer = viewer.imageryLayers.addImageryProvider(bronzeGraticule);
      gratLayer.alpha = 0.12;
      ancientGraticuleLayerRef.current = gratLayer;

      return () => {
        cancelled = true;
        cleanupAncientOverlays();
      };
    }

    return undefined;
  }, [
    isReady,
    globeStyle,
    showNightLights,
    prehistoricMapUrl,
    prehistoricBlend?.baseUrl,
    prehistoricBlend?.revealEsri,
    containerRef,
  ]);

  // Mount/unmount NASA GIBS VIIRS Black Marble Night Lights layer on Modern Earth
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    const removeNightLights = () => {
      if (nightLightsLayerRef.current && !viewer.isDestroyed()) {
        viewer.imageryLayers.remove(nightLightsLayerRef.current, true);
      }
      nightLightsLayerRef.current = null;
    };

    removeNightLights();

    if (globeStyle !== "modern-orbital" || !showNightLights) {
      return undefined;
    }

    try {
      const provider = new UrlTemplateImageryProvider({
        url: NASA_GIBS_BLACK_MARBLE_URL,
        maximumLevel: 8,
        credit: "NASA EOSDIS GIBS — VIIRS Black Marble",
      });
      const layer = viewer.imageryLayers.addImageryProvider(provider);
      layer.alpha = 0.86;
      layer.brightness = 1.25;
      layer.contrast = 1.18;
      layer.magnificationFilter = TextureMagnificationFilter.LINEAR;
      layer.minificationFilter = TextureMinificationFilter.LINEAR;
      nightLightsLayerRef.current = layer;
    } catch {
      // Gracefully fall back if tile provider fails
    }

    return () => {
      removeNightLights();
    };
  }, [isReady, globeStyle, showNightLights]);

  // Single crisp paleomap keyframe per era (no overlapping/double-vision blending)
  const blendBaseUrl = prehistoricBlend?.baseUrl || prehistoricMapUrl || null;
  const visualProfile = prehistoricBlend?.visualProfile || null;
  const blendBrightness =
    typeof visualProfile?.brightness === "number" ? visualProfile.brightness : 1;
  const blendContrast =
    typeof visualProfile?.contrast === "number" ? visualProfile.contrast : 1;
  const blendSaturation =
    typeof visualProfile?.saturation === "number" ? visualProfile.saturation : 1;
  const blendHue =
    typeof visualProfile?.hueShift === "number" ? visualProfile.hueShift : 0;
  const blendCloudAlpha =
    typeof visualProfile?.cloudAlpha === "number" ? visualProfile.cloudAlpha : 0;
  const blendSnowballAlpha =
    typeof visualProfile?.snowballAlpha === "number"
      ? visualProfile.snowballAlpha
      : typeof prehistoricBlend?.iceAlpha === "number"
        ? prehistoricBlend.iceAlpha
        : 0;
  const blendSouthPolarAlpha =
    typeof visualProfile?.southPolarAlpha === "number"
      ? visualProfile.southPolarAlpha
      : 0;
  const blendNorthPolarAlpha =
    typeof visualProfile?.northPolarAlpha === "number"
      ? visualProfile.northPolarAlpha
      : 0;
  const blendRevealEsri = Boolean(prehistoricBlend?.revealEsri);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    const pool = prehistoricPoolRef.current;
    const pending = prehistoricPendingRef.current;

    if (!blendBaseUrl) {
      for (const layer of pool.values()) {
        layer.show = false;
      }
      if (baseLayerRef.current && globeStyle === "satellite") {
        baseLayerRef.current.show = true;
      }
      viewer.scene.globe.showGroundAtmosphere = true;
      return undefined;
    }

    if (baseLayerRef.current) {
      baseLayerRef.current.show = blendRevealEsri;
    }
    viewer.scene.globe.enableLighting = false;
    viewer.scene.globe.showGroundAtmosphere = blendRevealEsri;
    viewer.scene.globe.baseColor = Color.fromCssColorString("#082038");

    let cancelled = false;

    const ensureLayer = (url) => {
      if (!url) return Promise.resolve(null);
      if (pool.has(url)) return Promise.resolve(pool.get(url));
      if (pending.has(url)) return pending.get(url);

      const loadPromise = SingleTileImageryProvider.fromUrl(url, {
        rectangle: Rectangle.MAX_VALUE,
      })
        .then((provider) => {
          if (viewer.isDestroyed()) return null;
          if (pool.has(url)) return pool.get(url);

          const layer = viewer.imageryLayers.addImageryProvider(provider);
          layer.magnificationFilter = TextureMagnificationFilter.LINEAR;
          layer.minificationFilter = TextureMinificationFilter.LINEAR;
          layer.show = false;
          layer.alpha = 0;
          pool.set(url, layer);
          return layer;
        })
        .catch((err) => {
          console.error(
            `[Prime Meridian] Failed to load paleomap "${url}":`,
            err
          );
          return null;
        })
        .finally(() => {
          pending.delete(url);
        });

      pending.set(url, loadPromise);
      return loadPromise;
    };

    const SPECIAL_KEYS = new Set([
      "__snowball_ice__",
      "__polar_south_ice__",
      "__polar_north_ice__",
      "__prehistoric_clouds__",
      "__chicxulub_wildfires__",
      "__chicxulub_winter__",
      "__chicxulub_recovery__",
    ]);

    const applyColorGrading = (layer) => {
      if (isImpactRunningRef.current) return;
      // Boost geological landmass/deep-ocean separation cleanly while respecting era profiles
      layer.brightness = blendBrightness;
      layer.contrast = Number((blendContrast * 1.1).toFixed(3));
      layer.saturation = Number((blendSaturation * 1.06).toFixed(3));
      layer.gamma = 0.98;
      layer.hue = blendHue;
    };

    const ensureProceduralLayer = (key, alphaNeeded, dataUrlFn) => {
      if (alphaNeeded <= 0.005) {
        return Promise.resolve(pool.get(key) || null);
      }
      if (pool.has(key)) {
        return Promise.resolve(pool.get(key));
      }
      if (pending.has(key)) {
        return pending.get(key);
      }

      const dataUrl = dataUrlFn();
      if (!dataUrl) return Promise.resolve(null);

      const loadPromise = SingleTileImageryProvider.fromUrl(dataUrl, {
        rectangle: Rectangle.MAX_VALUE,
      })
        .then((provider) => {
          if (viewer.isDestroyed()) return null;
          if (pool.has(key)) return pool.get(key);

          const layer = viewer.imageryLayers.addImageryProvider(provider);
          layer.magnificationFilter = TextureMagnificationFilter.LINEAR;
          layer.minificationFilter = TextureMinificationFilter.LINEAR;
          layer.show = false;
          layer.alpha = 0;
          pool.set(key, layer);
          return layer;
        })
        .catch(() => null)
        .finally(() => {
          pending.delete(key);
        });

      pending.set(key, loadPromise);
      return loadPromise;
    };

    const syncOptionalLayer = (layer, alpha, maxAlpha = 0.9) => {
      if (!layer) return;
      const clamped = Math.max(0, Math.min(maxAlpha, alpha));
      layer.show = clamped > 0.005;
      layer.alpha = clamped;
      if (layer.show) {
        viewer.imageryLayers.raiseToTop(layer);
      }
    };

    const applySingleLayer = (
      baseLayer,
      snowballLayer,
      southPolarLayer,
      northPolarLayer,
      cloudsLayer
    ) => {
      if (cancelled || viewer.isDestroyed() || !baseLayer) return;

      for (const [url, layer] of pool.entries()) {
        if (url !== blendBaseUrl && !SPECIAL_KEYS.has(url)) {
          layer.show = false;
        }
      }

      baseLayer.show = true;
      baseLayer.alpha = 1.0;
      applyColorGrading(baseLayer);
      viewer.imageryLayers.raiseToTop(baseLayer);

      syncOptionalLayer(
        snowballLayer || pool.get("__snowball_ice__") || null,
        blendSnowballAlpha,
        0.9
      );
      syncOptionalLayer(
        southPolarLayer || pool.get("__polar_south_ice__") || null,
        blendSouthPolarAlpha,
        0.9
      );
      syncOptionalLayer(
        northPolarLayer || pool.get("__polar_north_ice__") || null,
        blendNorthPolarAlpha,
        0.9
      );
      if (!isImpactRunningRef.current) {
        syncOptionalLayer(
          cloudsLayer || pool.get("__prehistoric_clouds__") || null,
          blendCloudAlpha,
          0.65
        );
      }
    };

    // Apply immediately when already cached in the pool (zero async lag)
    const cachedBase = pool.get(blendBaseUrl) || null;
    const cachedSnowball = pool.get("__snowball_ice__") || null;
    const cachedSouthPolar = pool.get("__polar_south_ice__") || null;
    const cachedNorthPolar = pool.get("__polar_north_ice__") || null;
    const cachedClouds = pool.get("__prehistoric_clouds__") || null;

    const needsLoad =
      !cachedBase ||
      (blendSnowballAlpha > 0.005 && !cachedSnowball) ||
      (blendSouthPolarAlpha > 0.005 && !cachedSouthPolar) ||
      (blendNorthPolarAlpha > 0.005 && !cachedNorthPolar) ||
      (blendCloudAlpha > 0.005 && !cachedClouds);

    if (!needsLoad) {
      applySingleLayer(
        cachedBase,
        cachedSnowball,
        cachedSouthPolar,
        cachedNorthPolar,
        cachedClouds
      );
      return undefined;
    }

    Promise.all([
      ensureLayer(blendBaseUrl),
      ensureProceduralLayer(
        "__snowball_ice__",
        blendSnowballAlpha,
        getSnowballIceDataUrl
      ),
      ensureProceduralLayer("__polar_south_ice__", blendSouthPolarAlpha, () =>
        getPolarIceDataUrl("south")
      ),
      ensureProceduralLayer("__polar_north_ice__", blendNorthPolarAlpha, () =>
        getPolarIceDataUrl("north")
      ),
      ensureProceduralLayer(
        "__prehistoric_clouds__",
        blendCloudAlpha,
        getPrehistoricCloudsDataUrl
      ),
    ]).then(
      ([
        baseLayer,
        snowballLayer,
        southPolarLayer,
        northPolarLayer,
        cloudsLayer,
      ]) => {
        applySingleLayer(
          baseLayer,
          snowballLayer,
          southPolarLayer,
          northPolarLayer,
          cloudsLayer
        );
      }
    );

    return () => {
      cancelled = true;
    };
  }, [
    isReady,
    blendBaseUrl,
    blendBrightness,
    blendContrast,
    blendSaturation,
    blendHue,
    blendCloudAlpha,
    blendSnowballAlpha,
    blendSouthPolarAlpha,
    blendNorthPolarAlpha,
    blendRevealEsri,
    globeStyle,
  ]);

  // Clean up prehistoric layer pool on viewer unmount
  useEffect(() => {
    const pool = prehistoricPoolRef.current;
    const pending = prehistoricPendingRef.current;
    return () => {
      pool.clear();
      pending.clear();
    };
  }, []);

  // Render optional GPlates PALEOMAP reconstructed coastlines (subtle turquoise shelf rim)
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    const removeCoastlines = () => {
      if (paleoCoastlinesRef.current && !viewer.isDestroyed()) {
        viewer.dataSources.remove(paleoCoastlinesRef.current, true);
      }
      paleoCoastlinesRef.current = null;
    };

    removeCoastlines();

    if (!paleoCoastlinesGeoJson) return undefined;

    const ds = buildBordersDataSource(paleoCoastlinesGeoJson, {
      name: "paleo-coastlines",
      color: Color.fromCssColorString("#22d3ee").withAlpha(0.28),
      width: 1.25,
      heightM: 12000,
    });
    viewer.dataSources.add(ds);
    paleoCoastlinesRef.current = ds;

    return () => {
      removeCoastlines();
    };
  }, [isReady, paleoCoastlinesGeoJson]);

  // Render optional North-South Polar Axis (NP -> SP) and faint Equator
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    const removePolarAxis = () => {
      if (polarAxisRef.current && !viewer.isDestroyed()) {
        viewer.dataSources.remove(polarAxisRef.current, true);
      }
      polarAxisRef.current = null;
    };

    removePolarAxis();

    if (!showPolarAxis) return undefined;

    const ds = new CustomDataSource("polar-axis");
    const AXIS_EXTENSION_M = 1800000;
    const northTip = Cartesian3.fromDegrees(0, 90, AXIS_EXTENSION_M);
    const southTip = Cartesian3.fromDegrees(0, -90, AXIS_EXTENSION_M);
    const axisColor = Color.fromCssColorString("#a5f3fc").withAlpha(0.65);
    const poleDotColor = Color.fromCssColorString("#67e8f9");

    // Straight rotational axis line passing through Earth from South Pole to North Pole
    ds.entities.add({
      name: "Polar Axis",
      polyline: {
        positions: [southTip, northTip],
        width: 1.5,
        arcType: ArcType.NONE,
        clampToGround: false,
        material: axisColor,
      },
    });

    // North Pole tip dot + N label
    ds.entities.add({
      name: "North Pole",
      position: northTip,
      point: {
        pixelSize: 6,
        color: poleDotColor,
        outlineColor: Color.WHITE,
        outlineWidth: 1.5,
      },
      label: {
        text: "N",
        font: "700 13px system-ui, -apple-system, sans-serif",
        fillColor: Color.fromCssColorString("#e0f2fe"),
        outlineColor: Color.fromCssColorString("#020617"),
        outlineWidth: 3,
        style: LabelStyle.FILL_AND_OUTLINE,
        pixelOffset: new Cartesian2(0, -12),
        horizontalOrigin: HorizontalOrigin.CENTER,
        verticalOrigin: VerticalOrigin.BOTTOM,
      },
    });

    // South Pole tip dot + S label
    ds.entities.add({
      name: "South Pole",
      position: southTip,
      point: {
        pixelSize: 6,
        color: poleDotColor,
        outlineColor: Color.WHITE,
        outlineWidth: 1.5,
      },
      label: {
        text: "S",
        font: "700 13px system-ui, -apple-system, sans-serif",
        fillColor: Color.fromCssColorString("#e0f2fe"),
        outlineColor: Color.fromCssColorString("#020617"),
        outlineWidth: 3,
        style: LabelStyle.FILL_AND_OUTLINE,
        pixelOffset: new Cartesian2(0, 12),
        horizontalOrigin: HorizontalOrigin.CENTER,
        verticalOrigin: VerticalOrigin.TOP,
      },
    });

    // Faint Equator ring (lat 0°) for orientation while spinning ancient Earths
    const equatorCoords = [];
    for (let lng = -180; lng <= 180; lng += 4) {
      equatorCoords.push(lng, 0, 15000);
    }
    ds.entities.add({
      name: "Equator",
      polyline: {
        positions: Cartesian3.fromDegreesArrayHeights(equatorCoords),
        width: 1,
        arcType: ArcType.GEODESIC,
        clampToGround: false,
        material: Color.WHITE.withAlpha(0.18),
      },
    });

    viewer.dataSources.add(ds);
    polarAxisRef.current = ds;

    return () => {
      removePolarAxis();
    };
  }, [isReady, showPolarAxis]);

  // Simple, guaranteed-visible 6-stage ~22s Chicxulub Impact (Stages 1-3 asteroid/flash + Stages 4-6 smoke/winter/recovery)
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    const runId = impactRunIdRef.current + 1;
    impactRunIdRef.current = runId;

    const SPECIAL_NON_BASE = new Set([
      "__snowball_ice__",
      "__polar_south_ice__",
      "__polar_north_ice__",
      "__prehistoric_clouds__",
    ]);

    const getVisiblePaleomapLayers = () => {
      const list = [];
      for (const [key, layer] of prehistoricPoolRef.current.entries()) {
        if (!SPECIAL_NON_BASE.has(key) && layer.show) {
          list.push(layer);
        }
      }
      return list;
    };

    const cleanupImpact = (savedState) => {
      isImpactRunningRef.current = false;
      if (impactDataSourceRef.current && !viewer.isDestroyed()) {
        viewer.dataSources.remove(impactDataSourceRef.current, true);
      }
      impactDataSourceRef.current = null;
      if (savedState?.baseLayers) {
        for (const { layer, brightness, saturation } of savedState.baseLayers) {
          if (layer && !viewer.isDestroyed()) {
            layer.brightness = brightness;
            layer.saturation = saturation;
          }
        }
      }
      const cloudsLayer = prehistoricPoolRef.current.get("__prehistoric_clouds__");
      if (cloudsLayer && savedState?.clouds && !viewer.isDestroyed()) {
        cloudsLayer.alpha = savedState.clouds.alpha;
        cloudsLayer.brightness = savedState.clouds.brightness;
        cloudsLayer.saturation = savedState.clouds.saturation;
        cloudsLayer.show = savedState.clouds.show;
      }
    };

    cleanupImpact(null);

    if (!chicxulubImpactKey) return undefined;

    isImpactRunningRef.current = true;

    const IMPACT_LAT = 21.4;
    const IMPACT_LNG = -89.5;
    const TOTAL_DURATION_SEC = 22.0;

    const cloudsAtStart = prehistoricPoolRef.current.get("__prehistoric_clouds__");
    const savedState = {
      baseLayers: getVisiblePaleomapLayers().map((layer) => ({
        layer,
        brightness: layer.brightness,
        saturation: layer.saturation,
      })),
      clouds: cloudsAtStart
        ? {
            alpha: cloudsAtStart.alpha,
            brightness: cloudsAtStart.brightness,
            saturation: cloudsAtStart.saturation,
            show: cloudsAtStart.show,
          }
        : null,
    };

    // Frame both the incoming SE asteroid in deep space and Yucatán Peninsula below
    viewer.camera.flyTo({
      destination: Cartesian3.fromDegrees(-74.0, 14.0, 20500000),
      duration: 1.4,
    });

    const asteroidImg = getAsteroidRockDataUrl();
    const plasmaImg = getPlasmaHeadDataUrl();
    const flashImg = getBlueWhiteFlashDataUrl();
    const smokePatchImg = getSimpleSmokePatchDataUrl();

    const ds = new CustomDataSource("chicxulub-impact");
    impactDataSourceRef.current = ds;
    viewer.dataSources.add(ds);

    const startPt = { lat: -10.0, lng: -26.0, alt: 14000000 };
    const freezeStartPt = { lat: 6.5, lng: -58.5, alt: 6500000 };
    const freezeEndPt = { lat: 8.2, lng: -62.0, alt: 5900000 };
    const atmoPt = { lat: 18.2, lng: -83.2, alt: 1000000 };
    const impactPt = { lat: IMPACT_LAT, lng: IMPACT_LNG, alt: 5000 };

    const interpGeo = (a, b, t) =>
      Cartesian3.fromDegrees(
        a.lng + (b.lng - a.lng) * t,
        a.lat + (b.lat - a.lat) * t,
        a.alt + (b.alt - a.alt) * t
      );

    let elapsedSec = 0;
    let rafId = null;
    let lastStageKey = "";
    const startTime = performance.now();

    const getBolidePos = () => {
      if (elapsedSec <= 2.0) {
        const t = Math.max(0, Math.min(1, elapsedSec / 2.0));
        const eased = 1 - Math.pow(1 - t, 2.2);
        return interpGeo(startPt, freezeStartPt, eased);
      }
      if (elapsedSec <= 7.0) {
        const t = (elapsedSec - 2.0) / 5.0;
        return interpGeo(freezeStartPt, freezeEndPt, t);
      }
      if (elapsedSec <= 7.75) {
        const t = (elapsedSec - 7.0) / 0.75;
        return interpGeo(freezeEndPt, atmoPt, t * t);
      }
      const t = Math.max(0, Math.min(1, (elapsedSec - 7.75) / 0.75));
      return interpGeo(atmoPt, impactPt, t);
    };

    const getAtmoTrailPositions = () => {
      const t = Math.max(0, Math.min(1, (elapsedSec - 7.75) / 0.75));
      const head = interpGeo(atmoPt, impactPt, t);
      const tail = interpGeo(atmoPt, impactPt, Math.max(0, t - 0.65));
      return [tail, head];
    };

    // Stage 1 & 2: Jagged tumbling rocky asteroid
    if (asteroidImg) {
      ds.entities.add({
        name: "Chicxulub Asteroid",
        position: new CallbackProperty(() => getBolidePos(), false),
        billboard: {
          show: new CallbackProperty(() => elapsedSec < 7.85, false),
          image: asteroidImg,
          width: new CallbackProperty(() => {
            if (elapsedSec <= 2.0) return 22 + (elapsedSec / 2.0) * 16;
            if (elapsedSec <= 7.0) return 38;
            return 36;
          }, false),
          height: new CallbackProperty(() => {
            if (elapsedSec <= 2.0) return 22 + (elapsedSec / 2.0) * 16;
            if (elapsedSec <= 7.0) return 38;
            return 36;
          }, false),
          rotation: new CallbackProperty(() => {
            if (elapsedSec <= 2.0) return elapsedSec * 0.55;
            if (elapsedSec <= 7.0) return 1.1 + (elapsedSec - 2.0) * 0.14;
            return 1.8 + (elapsedSec - 7.0) * 0.9;
          }, false),
          verticalOrigin: VerticalOrigin.CENTER,
          horizontalOrigin: HorizontalOrigin.CENTER,
          disableDepthTestDistance: 0,
        },
      });
    }

    // Stage 3: White-blue atmospheric entry streak (7.72s -> 8.54s)
    if (plasmaImg) {
      ds.entities.add({
        name: "Chicxulub Plasma Head",
        position: new CallbackProperty(() => getBolidePos(), false),
        billboard: {
          show: new CallbackProperty(
            () => elapsedSec >= 7.72 && elapsedSec < 8.54,
            false
          ),
          image: plasmaImg,
          width: new CallbackProperty(() => {
            const t = Math.max(0, Math.min(1, (elapsedSec - 7.72) / 0.78));
            return 20 + t * 40;
          }, false),
          height: new CallbackProperty(() => {
            const t = Math.max(0, Math.min(1, (elapsedSec - 7.72) / 0.78));
            return 20 + t * 40;
          }, false),
          verticalOrigin: VerticalOrigin.CENTER,
          horizontalOrigin: HorizontalOrigin.CENTER,
          disableDepthTestDistance: 0,
        },
      });
    }

    ds.entities.add({
      name: "Chicxulub Entry Streak",
      polyline: {
        show: new CallbackProperty(
          () => elapsedSec >= 7.75 && elapsedSec < 8.58,
          false
        ),
        positions: new CallbackProperty(() => getAtmoTrailPositions(), false),
        width: new CallbackProperty(() => {
          const t = Math.max(0, Math.min(1, (elapsedSec - 7.75) / 0.75));
          return 3.5 + t * 7;
        }, false),
        arcType: ArcType.NONE,
        material: new PolylineGlowMaterialProperty({
          glowPower: 0.36,
          color: new CallbackProperty(() => {
            const fade =
              elapsedSec <= 8.5
                ? 0.95
                : Math.max(0, 1 - (elapsedSec - 8.5) / 0.08);
            return Color.fromCssColorString("#E0F4FF").withAlpha(fade);
          }, false),
        }),
      },
    });

    const impactSurfacePos = Cartesian3.fromDegrees(IMPACT_LNG, IMPACT_LAT, 8000);

    // Impact Flash (8.48s -> 9.6s)
    if (flashImg) {
      ds.entities.add({
        name: "Chicxulub Impact Flash",
        position: impactSurfacePos,
        billboard: {
          show: new CallbackProperty(
            () => elapsedSec >= 8.48 && elapsedSec <= 9.65,
            false
          ),
          image: flashImg,
          width: new CallbackProperty(() => {
            const rise = Math.min(1, Math.max(0, (elapsedSec - 8.48) / 0.16));
            const decay = Math.max(0, 1 - Math.max(0, elapsedSec - 8.7) / 0.95);
            return (90 + rise * 370) * Math.max(0.2, decay);
          }, false),
          height: new CallbackProperty(() => {
            const rise = Math.min(1, Math.max(0, (elapsedSec - 8.48) / 0.16));
            const decay = Math.max(0, 1 - Math.max(0, elapsedSec - 8.7) / 0.95);
            return (90 + rise * 370) * Math.max(0.2, decay);
          }, false),
          color: new CallbackProperty(() => {
            const decay = Math.max(0, 1 - Math.max(0, elapsedSec - 8.68) / 0.97);
            return Color.WHITE.withAlpha(decay);
          }, false),
          verticalOrigin: VerticalOrigin.CENTER,
          horizontalOrigin: HorizontalOrigin.CENTER,
          disableDepthTestDistance: 0,
        },
      });
    }

    const smooth01 = (x) => {
      const c = Math.max(0, Math.min(1, x));
      return c * c * (3 - 2 * c);
    };

    // Stage 4: One simple, soft, dark charcoal-gray feathered smoke patch (300 km -> 3,500 km, alpha -> 0.78 -> 0)
    if (smokePatchImg) {
      ds.entities.add({
        name: "Chicxulub Smoke Patch",
        position: impactSurfacePos,
        ellipse: {
          show: new CallbackProperty(
            () => elapsedSec >= 8.5 && elapsedSec <= TOTAL_DURATION_SEC,
            false
          ),
          semiMajorAxis: new CallbackProperty(() => {
            const t = Math.max(0, Math.min(1, (elapsedSec - 8.5) / 4.0));
            const eased = 1 - Math.pow(1 - t, 2.0);
            return 300000 + eased * 3200000;
          }, false),
          semiMinorAxis: new CallbackProperty(() => {
            const t = Math.max(0, Math.min(1, (elapsedSec - 8.5) / 4.0));
            const eased = 1 - Math.pow(1 - t, 2.0);
            return 300000 + eased * 3200000;
          }, false),
          height: 16000,
          outline: false,
          material: new ImageMaterialProperty({
            image: smokePatchImg,
            transparent: true,
            color: new CallbackProperty(() => {
              let alpha = 0;
              if (elapsedSec >= 8.5 && elapsedSec < 12.5) {
                alpha = smooth01((elapsedSec - 8.5) / 2.2) * 0.78;
              } else if (elapsedSec >= 12.5 && elapsedSec < 17.5) {
                alpha = 0.78;
              } else if (elapsedSec >= 17.5) {
                alpha =
                  (1 - smooth01((elapsedSec - 17.5) / (TOTAL_DURATION_SEC - 17.5))) *
                  0.78;
              }
              return Color.WHITE.withAlpha(alpha);
            }, false),
          }),
        },
      });
    }

    const getStageInfo = (sec) => {
      if (sec < 2.0) {
        return {
          key: "stage1",
          label: "Stage 1 · Deep-Space Approach",
          showInfoCard: false,
        };
      }
      if (sec < 7.0) {
        return {
          key: "stage2",
          label: "Stage 2 · Chicxulub Asteroid",
          showInfoCard: true,
        };
      }
      if (sec < 8.5) {
        return {
          key: "stage3",
          label: "Stage 3 · Atmospheric Entry & Strike",
          showInfoCard: false,
        };
      }
      if (sec < 12.5) {
        return {
          key: "stage4",
          label: "Stage 4 · Spreading Smoke & Fire",
          showInfoCard: false,
        };
      }
      if (sec < 17.5) {
        return {
          key: "stage5",
          label: "Stage 5 · Impact Winter",
          showInfoCard: false,
        };
      }
      return {
        key: "stage6",
        label: "Stage 6 · Clearing & Recovery",
        showInfoCard: false,
      };
    };

    let prevShakeX = 0;
    let prevShakeY = 0;

    const animate = (now) => {
      if (runId !== impactRunIdRef.current || viewer.isDestroyed()) return;
      elapsedSec = (now - startTime) / 1000;

      const stage = getStageInfo(elapsedSec);
      if (stage.key !== lastStageKey) {
        lastStageKey = stage.key;
        if (onChicxulubStageChangeRef.current) {
          onChicxulubStageChangeRef.current(stage);
        }
      }

      // Subtle damped camera micro-shake on strike (8.5s -> 9.2s)
      if (elapsedSec >= 8.5 && elapsedSec <= 9.2) {
        const dt = elapsedSec - 8.5;
        const amp = Math.exp(-6.2 * dt) * 120000;
        const nextX = Math.sin(dt * 44) * amp;
        const nextY = Math.cos(dt * 57) * amp * 0.7;
        viewer.camera.moveRight(nextX - prevShakeX);
        viewer.camera.moveUp(nextY - prevShakeY);
        prevShakeX = nextX;
        prevShakeY = nextY;
      } else if (prevShakeX !== 0 || prevShakeY !== 0) {
        viewer.camera.moveRight(-prevShakeX);
        viewer.camera.moveUp(-prevShakeY);
        prevShakeX = 0;
        prevShakeY = 0;
      }

      // Stage 4 (8.5->12.5s): dim brightness -> 0.72
      // Stage 5 (12.5->17.5s): dim brightness 0.72 -> 0.35, saturation -> 0.25, CSS haze 0 -> 1 (hold ~2.5s)
      // Stage 6 (17.5->22.0s): restore brightness -> base, saturation -> base, CSS haze 1 -> 0
      let targetBrightRatio = 0; // 0 = base, 1 = 0.72, 2 = 0.35
      let hazeOpacity = 0;
      let satDrop = 0;

      if (elapsedSec >= 8.5 && elapsedSec < 12.5) {
        const t = smooth01((elapsedSec - 8.5) / 4.0);
        targetBrightRatio = t; // base -> 0.72
        satDrop = t * 0.25;
      } else if (elapsedSec >= 12.5 && elapsedSec < 17.5) {
        // Ramp into full Impact Winter (12.5 -> 14.6s) and hold ~2.5s (14.6 -> 17.5s)
        const t = smooth01((elapsedSec - 12.5) / 2.1);
        targetBrightRatio = 1 + t; // 0.72 -> 0.35
        satDrop = 0.25 + t * 0.75; // -> 0.25 final sat
        hazeOpacity = t;
      } else if (elapsedSec >= 17.5 && elapsedSec <= TOTAL_DURATION_SEC) {
        const rec = smooth01(
          (elapsedSec - 17.5) / (TOTAL_DURATION_SEC - 17.5)
        );
        targetBrightRatio = 2 * (1 - rec);
        satDrop = 1 - rec;
        hazeOpacity = 1 - rec;
      }

      for (const { layer, brightness, saturation } of savedState.baseLayers) {
        if (!layer || viewer.isDestroyed()) continue;
        const nextBright =
          targetBrightRatio <= 1
            ? brightness + (0.72 - brightness) * targetBrightRatio
            : 0.72 + (0.35 - 0.72) * (targetBrightRatio - 1);
        const nextSat = saturation + (0.25 - saturation) * satDrop;
        layer.brightness = Math.max(0.35, Math.min(1.05, nextBright));
        layer.saturation = Math.max(0.25, Math.min(1.3, nextSat));
      }

      // Wrap dusty winter haze strictly on the Earth's cloud layer (outer space stays pitch-black)
      const cloudsLayer = prehistoricPoolRef.current.get("__prehistoric_clouds__");
      if (cloudsLayer && savedState.clouds && !viewer.isDestroyed()) {
        cloudsLayer.show = true;
        cloudsLayer.alpha =
          savedState.clouds.alpha +
          (0.62 - savedState.clouds.alpha) * hazeOpacity;
        cloudsLayer.brightness =
          savedState.clouds.brightness +
          (0.45 - savedState.clouds.brightness) * hazeOpacity;
        cloudsLayer.saturation =
          savedState.clouds.saturation +
          (0.4 - savedState.clouds.saturation) * hazeOpacity;
      }

      if (elapsedSec >= TOTAL_DURATION_SEC) {
        cleanupImpact(savedState);
        if (onChicxulubCompleteRef.current) {
          onChicxulubCompleteRef.current();
        }
        return;
      }

      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      impactRunIdRef.current += 1;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (prevShakeX !== 0 || prevShakeY !== 0) {
        if (!viewer.isDestroyed()) {
          viewer.camera.moveRight(-prevShakeX);
          viewer.camera.moveUp(-prevShakeY);
        }
      }
      cleanupImpact(savedState);
    };
  }, [isReady, chicxulubImpactKey]);

  // Universal slow, calm ambient 3D globe rotation across all views/modes (pauses cleanly on drag/zoom/flight)
  useEffect(() => {
    const viewer = viewerRef.current;
    const container = containerRef.current;
    if (!isReady || !isAutoRotating || !viewer || viewer.isDestroyed() || !container) {
      return undefined;
    }

    const canvas = viewer.scene.canvas;
    let lastTime = performance.now();
    let isPointerHeld = false;
    let isIdlePaused = false;
    let resumeTimer = null;

    // Ensure manual rotation and zoom stay responsive alongside ambient spin
    viewer.scene.screenSpaceCameraController.enableRotate = true;
    viewer.scene.screenSpaceCameraController.enableZoom = true;

    const scheduleResume = () => {
      if (resumeTimer) clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => {
        if (!isPointerHeld) {
          isIdlePaused = false;
        }
      }, INTERACTION_RESUME_DELAY_MS);
    };

    const handleInteractionStart = () => {
      isPointerHeld = true;
      isIdlePaused = true;
      currentSpinRateRef.current = 0;
      if (resumeTimer) {
        clearTimeout(resumeTimer);
        resumeTimer = null;
      }
    };

    const handleInteractionEnd = () => {
      if (!isPointerHeld) return;
      isPointerHeld = false;
      scheduleResume();
    };

    const handleWheelPause = () => {
      isIdlePaused = true;
      currentSpinRateRef.current = 0;
      scheduleResume();
    };

    // Listen for all pointer buttons (left/right/middle drag), touch/pinch, and wheel zoom
    const inputHandler = new ScreenSpaceEventHandler(canvas);
    inputHandler.setInputAction(handleInteractionStart, ScreenSpaceEventType.LEFT_DOWN);
    inputHandler.setInputAction(handleInteractionStart, ScreenSpaceEventType.RIGHT_DOWN);
    inputHandler.setInputAction(handleInteractionStart, ScreenSpaceEventType.MIDDLE_DOWN);
    inputHandler.setInputAction(handleInteractionStart, ScreenSpaceEventType.PINCH_START);
    inputHandler.setInputAction(handleInteractionEnd, ScreenSpaceEventType.LEFT_UP);
    inputHandler.setInputAction(handleInteractionEnd, ScreenSpaceEventType.RIGHT_UP);
    inputHandler.setInputAction(handleInteractionEnd, ScreenSpaceEventType.MIDDLE_UP);
    inputHandler.setInputAction(handleInteractionEnd, ScreenSpaceEventType.PINCH_END);

    window.addEventListener("pointerup", handleInteractionEnd);
    window.addEventListener("pointercancel", handleInteractionEnd);
    container.addEventListener("wheel", handleWheelPause, {
      passive: true,
      capture: true,
    });

    const onPreUpdate = () => {
      if (document.hidden || viewer.isDestroyed() || !isAutoRotatingRef.current) return;
      const now = performance.now();
      const dtSec = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      if (
        !isPointerHeld &&
        !isIdlePaused &&
        !isFlyingRef.current &&
        !isImpactRunningRef.current
      ) {
        const targetRate = isPlayingRef.current
          ? PLAY_SPIN_RATE
          : IDLE_SPIN_RATE;
        currentSpinRateRef.current +=
          (targetRate - currentSpinRateRef.current) * Math.min(1, dtSec * 4);
        viewer.camera.rotate(
          Cartesian3.UNIT_Z,
          -currentSpinRateRef.current * dtSec
        );
        if (viewer.scene.requestRenderMode) {
          viewer.scene.requestRender();
        }
      }
    };

    viewer.scene.preUpdate.addEventListener(onPreUpdate);

    return () => {
      if (!viewer.isDestroyed()) {
        viewer.scene.preUpdate.removeEventListener(onPreUpdate);
      }
      if (!inputHandler.isDestroyed()) {
        inputHandler.destroy();
      }
      if (resumeTimer) clearTimeout(resumeTimer);
      window.removeEventListener("pointerup", handleInteractionEnd);
      window.removeEventListener("pointercancel", handleInteractionEnd);
      container.removeEventListener("wheel", handleWheelPause, { capture: true });
    };
  }, [isReady, isAutoRotating, containerRef]);

  // Mount/unmount optional imagery overlay cleanly
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    let cancelled = false;

    const removeCurrentOverlay = () => {
      if (overlayLayerRef.current && !viewer.isDestroyed()) {
        viewer.imageryLayers.remove(overlayLayerRef.current, true);
      }
      overlayLayerRef.current = null;
    };

    removeCurrentOverlay();

    if (!imageryOverlay?.url) {
      return undefined;
    }

    async function mountOverlay() {
      try {
        let provider = null;
        if (imageryOverlay.type === "single-tile") {
          provider = await SingleTileImageryProvider.fromUrl(
            imageryOverlay.url,
            {
              rectangle: Rectangle.MAX_VALUE,
              tileWidth: 1024,
              tileHeight: 512,
            }
          );
        } else if (imageryOverlay.type === "xyz") {
          provider = new UrlTemplateImageryProvider({
            url: imageryOverlay.url,
            maximumLevel: 7,
            credit: imageryOverlay.credit || undefined,
          });
        }

        if (!provider || cancelled || viewer.isDestroyed()) return;

        const layer = viewer.imageryLayers.addImageryProvider(provider);
        layer.alpha =
          typeof imageryOverlay.alpha === "number" ? imageryOverlay.alpha : 0.55;
        overlayLayerRef.current = layer;
      } catch {
        // Gracefully ignore overlay mount failure so base satellite imagery stays intact
      }
    }

    mountOverlay();

    return () => {
      cancelled = true;
      removeCurrentOverlay();
    };
  }, [isReady, imageryOverlay]);

  // Fly camera to requested target
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed() || !flyToTarget) return;

    const { lat, lng, altitude = 1500000 } = flyToTarget;
    if (typeof lat !== "number" || typeof lng !== "number") return;

    isFlyingRef.current = true;
    viewer.camera.flyTo({
      destination: Cartesian3.fromDegrees(lng, lat, altitude),
      duration: 1.5,
      complete: () => {
        isFlyingRef.current = false;
      },
      cancel: () => {
        isFlyingRef.current = false;
      },
    });
  }, [isReady, flyToTarget]);

  // Render real organic historical GeoJSON borders strictly for matched named civilizations (zero stray blobs)
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    let cancelled = false;

    const ancientCache = ancientSnapshotCacheRef.current;

    const hideAllAncientSnapshots = () => {
      for (const snap of ancientCache.values()) {
        snap.ds.show = false;
        snap.outlinesDs.show = false;
      }
      activeAncientUrlRef.current = null;
      ancientTerritoriesRef.current = null;
      ancientOutlinesRef.current = null;
      territoryMapRef.current = new Map();
      hoveredTerritoryIdRef.current = null;
      restyleAncientBordersRef.current = null;
    };

    if (!ancientBordersUrl) {
      hideAllAncientSnapshots();
      if (onBordersMatchedIdsRef.current) {
        onBordersMatchedIdsRef.current(new Set());
      }
      return undefined;
    }

    const restyleAll = () => {
      if (viewer.isDestroyed()) return;
      const selCivId = selectedTerritoryIdRef.current;
      const hoverId = hoveredTerritoryIdRef.current;
      const hoverEntry = hoverId ? territoryMapRef.current.get(hoverId) : null;
      const hoverCivId = hoverEntry?.civ?.id || null;
      const hasSelectedMatch =
        Boolean(selCivId) &&
        Array.from(territoryMapRef.current.values()).some(
          (e) => e.civ?.id === selCivId
        );

      const solidBrownBorder = Color.fromCssColorString("#4a2e14");
      const labelGoldFill = Color.fromCssColorString("#f0cf6b");

      for (const entry of territoryMapRef.current.values()) {
        const isSelected = Boolean(selCivId && entry.civ?.id === selCivId);
        const isHovered =
          entry.entity.id === hoverId ||
          Boolean(hoverCivId && entry.civ?.id === hoverCivId);

        // Continuous thin solid dark-brown border (#4a2e14, width 1.4 -> 2.0 selected, zero dashes)
        let fillAlpha = 0.18;
        let lineAlpha = 0.95;
        let lineWidth = 1.4;

        if (isSelected) {
          fillAlpha = 0.28;
          lineAlpha = 1.0;
          lineWidth = 2.0;
        } else if (isHovered) {
          fillAlpha = 0.24;
          lineAlpha = 0.98;
          lineWidth = 1.8;
        } else if (hasSelectedMatch) {
          fillAlpha = 0.11;
          lineAlpha = 0.68;
          lineWidth = 1.2;
        }

        if (entry.entity.polygon) {
          entry.entity.polygon.material = entry.baseColor.withAlpha(fillAlpha);
        }
        if (entry.entity.ellipse && entry.radialGlowUrl) {
          entry.entity.ellipse.material = new ImageMaterialProperty({
            image: entry.radialGlowUrl,
            transparent: true,
            color: Color.WHITE.withAlpha(
              isSelected ? 0.45 : isHovered ? 0.4 : hasSelectedMatch ? 0.18 : 0.28
            ),
          });
        }
        for (const outlineEntity of entry.outlineEntities) {
          if (outlineEntity?.polyline) {
            outlineEntity.polyline.width = lineWidth;
            outlineEntity.polyline.material =
              solidBrownBorder.withAlpha(lineAlpha);
          }
        }
        if (entry.labelEntity?.label) {
          entry.labelEntity.label.fillColor =
            isSelected || isHovered
              ? labelGoldFill.withAlpha(1.0)
              : labelGoldFill.withAlpha(hasSelectedMatch ? 0.72 : 1.0);
        }
      }
    };

    async function loadHistoricalBorders() {
      try {
        // Instant show-toggle when Ancient Earth snapshot is already cached (zero re-parse / Chaikin rebuild)
        if (ancientCache.has(ancientBordersUrl)) {
          const cached = ancientCache.get(ancientBordersUrl);
          if (cancelled || viewer.isDestroyed()) return;
          hideAllAncientSnapshots();
          cached.ds.show = true;
          cached.outlinesDs.show = true;
          activeAncientUrlRef.current = ancientBordersUrl;
          ancientTerritoriesRef.current = cached.ds;
          ancientOutlinesRef.current = cached.outlinesDs;
          territoryMapRef.current = cached.entriesMap;
          restyleAncientBordersRef.current = restyleAll;
          restyleAll();
          if (onBordersMatchedIdsRef.current) {
            onBordersMatchedIdsRef.current(cached.matchedIds);
          }
          return;
        }

        let geojson = cachedAncientBordersMap.get(ancientBordersUrl);
        if (!geojson) {
          const res = await fetch(ancientBordersUrl);
          if (!res.ok) return;
          geojson = await res.json();
          cachedAncientBordersMap.set(ancientBordersUrl, geojson);
        }
        if (cancelled || viewer.isDestroyed()) return;

        const activeCivs = Array.isArray(ancientActiveCivsRef.current)
          ? ancientActiveCivsRef.current
          : [];
        const allCivs = Array.isArray(ancientAllCivsRef.current)
          ? ancientAllCivsRef.current
          : activeCivs;

        // Strictly filter to real named civilizations, apply 2-pass Chaikin smoothing,
        // deduplicate per civilization so polygons & radial glows never double-stack
        const matchedFeatures = [];
        const radialGlowCandidates = [];
        const polygonCivIds = new Set();
        const matchedIds = new Set();
        const featureMetaByIdx = new Map();

        for (const feat of geojson.features || []) {
          const matchedCiv = matchGeoJsonPolityToCiv(
            feat.properties,
            activeCivs,
            allCivs
          );
          if (!matchedCiv) continue;

          const polityName = (
            feat.properties?.NAME ||
            feat.properties?.SUBJECTO ||
            matchedCiv.name
          ).trim();
          const subjectTo = (
            feat.properties?.SUBJECTO ||
            feat.properties?.PARTOF ||
            ""
          ).trim();

          matchedIds.add(matchedCiv.id);
          const shape = analyzeGeometryShape(feat.geometry);

          if (shape.isTinyOrSkinny) {
            radialGlowCandidates.push({
              civ: matchedCiv,
              polityName,
              subjectTo,
              centerLng: shape.centerLng,
              centerLat: shape.centerLat,
              radiusM: shape.radiusM,
            });
            continue;
          }

          polygonCivIds.add(matchedCiv.id);
          const smoothedGeometry = smoothGeoJsonGeometry(feat.geometry, 2);
          const featIdx = matchedFeatures.length;
          matchedFeatures.push({
            ...feat,
            geometry: smoothedGeometry,
            properties: {
              ...feat.properties,
              __pmFeatIdx: featIdx,
            },
          });
          featureMetaByIdx.set(featIdx, {
            civ: matchedCiv,
            polityName,
            subjectTo,
            geometry: smoothedGeometry,
            shape,
          });
        }

        // Deduplicate radial glows: skip any civ that already has a real polygon, and emit at most one glow per civ
        const seenRadialCivIds = new Set();
        const radialGlowPolities = [];
        for (const item of radialGlowCandidates) {
          if (
            polygonCivIds.has(item.civ.id) ||
            seenRadialCivIds.has(item.civ.id)
          ) {
            continue;
          }
          seenRadialCivIds.add(item.civ.id);
          radialGlowPolities.push(item);
        }

        if (matchedFeatures.length === 0 && radialGlowPolities.length === 0) {
          hideAllAncientSnapshots();
          if (onBordersMatchedIdsRef.current) {
            onBordersMatchedIdsRef.current(new Set());
          }
          return;
        }

        const filteredGeoJson = {
          type: "FeatureCollection",
          features: matchedFeatures,
        };

        // Load without clampToGround so ellipsoid geodesic polygons & hairlines never z-fight or slice
        const ds = await GeoJsonDataSource.load(filteredGeoJson, {
          clampToGround: false,
          fill: Color.TRANSPARENT,
          stroke: Color.TRANSPARENT,
        });
        if (cancelled || viewer.isDestroyed()) return;

        const outlinesDs = new CustomDataSource("ancient-borders-outlines");
        outlinesDs.entities.suspendEvents();
        ds.entities.suspendEvents();
        const nowTime = viewer.clock.currentTime;
        const nextMap = new Map();
        const outlinedFeatureIdxs = new Set();
        const entities = ds.entities.values;

        for (let i = 0; i < entities.length; i += 1) {
          const entity = entities[i];
          if (!entity.polygon) continue;

          const props = entity.properties
            ? entity.properties.getValue(nowTime)
            : {};
          const featIdx = props?.__pmFeatIdx;
          const meta = featureMetaByIdx.get(featIdx);
          if (!meta) continue;

          const baseHex = getArchivalCivColor(meta.civ.id);
          const baseColor = Color.fromCssColorString(baseHex);

          // Geodesic draped smooth polygon fill (subtle translucent watercolor wash)
          entity.polygon.height = 5000;
          entity.polygon.arcType = ArcType.GEODESIC;
          entity.polygon.outline = false;
          entity.polygon.material = baseColor.withAlpha(0.18);

          // Continuous thin solid dark-brown hairline border (#4a2e14, width 1.4, zero dashes)
          const solidBrownLine = Color.fromCssColorString("#4a2e14").withAlpha(0.95);
          const outlineEntities = [];
          if (!outlinedFeatureIdxs.has(featIdx)) {
            outlinedFeatureIdxs.add(featIdx);
            const rings = extractGeoJsonOuterRings(meta.geometry);
            for (const ring of rings) {
              if (!Array.isArray(ring) || ring.length < 3) continue;
              const flatDegHeights = [];
              for (const coord of ring) {
                if (
                  !Array.isArray(coord) ||
                  typeof coord[0] !== "number" ||
                  typeof coord[1] !== "number"
                ) {
                  continue;
                }
                flatDegHeights.push(coord[0], coord[1], 9000);
              }
              if (flatDegHeights.length < 9) continue;
              outlineEntities.push(
                outlinesDs.entities.add({
                  polyline: {
                    positions:
                      Cartesian3.fromDegreesArrayHeights(flatDegHeights),
                    width: 1.4,
                    arcType: ArcType.GEODESIC,
                    clampToGround: false,
                    material: solidBrownLine,
                  },
                })
              );
            }
          }

          nextMap.set(entity.id, {
            entity,
            outlineEntities,
            labelEntity: null,
            civ: meta.civ,
            polityName: meta.polityName,
            subjectTo: meta.subjectTo,
            baseHex,
            baseColor,
            shape: meta.shape,
          });
        }

        // Add soft feathered archival radial washes for skinny early river-valley polities
        for (let i = 0; i < radialGlowPolities.length; i += 1) {
          const item = radialGlowPolities[i];
          const baseHex = getArchivalCivColor(item.civ.id);
          const baseColor = Color.fromCssColorString(baseHex);
          const glowUrl = getRadialTerritoryGlowUrl(baseHex);
          if (!glowUrl) continue;

          const glowEntity = ds.entities.add({
            id: `ancient-radial-${item.civ.id}-${i}`,
            name: item.polityName,
            position: Cartesian3.fromDegrees(
              item.centerLng,
              item.centerLat,
              6000
            ),
            ellipse: {
              semiMajorAxis: item.radiusM,
              semiMinorAxis: item.radiusM,
              height: 6000,
              material: new ImageMaterialProperty({
                image: glowUrl,
                transparent: true,
                color: Color.WHITE.withAlpha(0.28),
              }),
            },
          });

          nextMap.set(glowEntity.id, {
            entity: glowEntity,
            outlineEntities: [],
            labelEntity: null,
            radialGlowUrl: glowUrl,
            civ: item.civ,
            polityName: item.polityName,
            subjectTo: item.subjectTo,
            baseHex,
            baseColor,
            shape: {
              centerLng: item.centerLng,
              centerLat: item.centerLat,
              bboxArea: 14,
            },
          });
        }

        // Attach shared outline entities + ONE crisp printed-atlas serif label per matched civilization
        const outlinesByCivId = new Map();
        const bestLabelAnchorByCivId = new Map();
        for (const entry of nextMap.values()) {
          if (entry.outlineEntities.length > 0) {
            const arr = outlinesByCivId.get(entry.civ.id) || [];
            arr.push(...entry.outlineEntities);
            outlinesByCivId.set(entry.civ.id, arr);
          }
          const area = entry.shape?.bboxArea || 0;
          const prevBest = bestLabelAnchorByCivId.get(entry.civ.id);
          if (!prevBest || area > prevBest.area) {
            bestLabelAnchorByCivId.set(entry.civ.id, {
              civ: entry.civ,
              lng: entry.shape?.centerLng ?? entry.civ.center?.lng,
              lat: entry.shape?.centerLat ?? entry.civ.center?.lat,
              area,
            });
          }
        }

        const labelEntityByCivId = new Map();
        for (const [civId, anchor] of bestLabelAnchorByCivId.entries()) {
          if (
            typeof anchor.lng !== "number" ||
            typeof anchor.lat !== "number"
          ) {
            continue;
          }
          const text = formatAtlasLabel(anchor.civ);
          if (!text) continue;

          // Keep global orbital view airy: hide tiny overlapping labels when zoomed far out
          const maxVisibleDist =
            anchor.area >= 40
              ? 30000000
              : anchor.area >= 12
                ? 22000000
                : 11500000;

          const labelEntity = outlinesDs.entities.add({
            position: Cartesian3.fromDegrees(anchor.lng, anchor.lat, 24000),
            label: {
              text,
              font:
                anchor.area >= 40
                  ? '500 13px Georgia, "Times New Roman", serif'
                  : '500 11.5px Georgia, "Times New Roman", serif',
              fillColor: Color.fromCssColorString("#f0cf6b"),
              outlineColor: Color.fromCssColorString("#000000"),
              outlineWidth: 4.8,
              style: LabelStyle.FILL_AND_OUTLINE,
              horizontalOrigin: HorizontalOrigin.CENTER,
              verticalOrigin: VerticalOrigin.CENTER,
              pixelOffset: SHARED_ANCIENT_LABEL_PIXEL_OFFSET,
              scaleByDistance: new NearFarScalar(3500000, 1.08, 24000000, 0.74),
              distanceDisplayCondition: new DistanceDisplayCondition(
                0,
                maxVisibleDist
              ),
              eyeOffset: SHARED_ANCIENT_LABEL_EYE_OFFSET,
              disableDepthTestDistance: 0,
            },
          });
          labelEntityByCivId.set(civId, labelEntity);
        }

        for (const entry of nextMap.values()) {
          if (entry.outlineEntities.length === 0) {
            entry.outlineEntities = outlinesByCivId.get(entry.civ.id) || [];
          }
          entry.labelEntity = labelEntityByCivId.get(entry.civ.id) || null;
        }

        ds.entities.resumeEvents();
        outlinesDs.entities.resumeEvents();

        await viewer.dataSources.add(ds);
        await viewer.dataSources.add(outlinesDs);
        if (cancelled || viewer.isDestroyed()) {
          ds.show = false;
          outlinesDs.show = false;
          ancientCache.set(ancientBordersUrl, {
            ds,
            outlinesDs,
            entriesMap: nextMap,
            matchedIds,
          });
          return;
        }

        ancientCache.set(ancientBordersUrl, {
          ds,
          outlinesDs,
          entriesMap: nextMap,
          matchedIds,
        });

        hideAllAncientSnapshots();
        ds.show = true;
        outlinesDs.show = true;
        activeAncientUrlRef.current = ancientBordersUrl;
        territoryMapRef.current = nextMap;
        restyleAncientBordersRef.current = restyleAll;
        restyleAll();

        ancientTerritoriesRef.current = ds;
        ancientOutlinesRef.current = outlinesDs;

        if (onBordersMatchedIdsRef.current) {
          onBordersMatchedIdsRef.current(matchedIds);
        }
      } catch (err) {
        console.error("Failed to load Ancient Earth GeoJSON borders:", err);
      }
    }

    loadHistoricalBorders();

    return () => {
      cancelled = true;
    };
  }, [isReady, ancientBordersUrl]);

  // Clean up all cached Ancient Earth borders on viewer unmount
  useEffect(() => {
    const ancientCache = ancientSnapshotCacheRef.current;
    return () => {
      const viewer = viewerRef.current;
      if (viewer && !viewer.isDestroyed()) {
        for (const snap of ancientCache.values()) {
          viewer.dataSources.remove(snap.ds, true);
          viewer.dataSources.remove(snap.outlinesDs, true);
        }
      }
      ancientCache.clear();
      activeAncientUrlRef.current = null;
      ancientTerritoriesRef.current = null;
      ancientOutlinesRef.current = null;
    };
  }, []);

  // Render Ancient Earth smooth spline-curved trade route arcs (memoized by route IDs + suspendEvents)
  const ancientTradeRoutesKey = Array.isArray(ancientTradeRoutes)
    ? ancientTradeRoutes.map((r) => r.id).join("|")
    : "";
  const ancientTradeRoutesLatestRef = useRef(ancientTradeRoutes);
  useEffect(() => {
    ancientTradeRoutesLatestRef.current = ancientTradeRoutes;
  }, [ancientTradeRoutes]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    const removeTradeRoutes = () => {
      if (ancientTradeRoutesRef.current && !viewer.isDestroyed()) {
        viewer.dataSources.remove(ancientTradeRoutesRef.current, true);
      }
      ancientTradeRoutesRef.current = null;
      tradeRouteMapRef.current.clear();
    };

    removeTradeRoutes();

    const routesToDraw = ancientTradeRoutesLatestRef.current;
    if (!Array.isArray(routesToDraw) || routesToDraw.length === 0) {
      return undefined;
    }

    const ds = new CustomDataSource("ancient-trade-routes");
    ds.entities.suspendEvents();

    for (const route of routesToDraw) {
      if (!Array.isArray(route.waypoints) || route.waypoints.length < 2) continue;
      const isSelected = route.id === selectedTradeRouteId;
      const style = getAntiqueRouteStyle(route);
      const routeColor = Color.fromCssColorString(
        isSelected ? style.selectedColor : style.color
      );
      const entityId = `ancient-route-${route.id}`;

      const smoothPts = sampleSmoothTradeCurve(route.waypoints, 60);
      if (smoothPts.length < 2) continue;

      const degHeights = [];
      const maxIdx = smoothPts.length - 1;
      for (let i = 0; i < smoothPts.length; i += 1) {
        const [lng, lat] = smoothPts[i];
        const t = i / maxIdx;
        const lift =
          22000 + Math.sin(t * Math.PI) * (isSelected ? 34000 : 20000);
        degHeights.push(lng, lat, lift);
      }

      const material = style.dashed
        ? new PolylineDashMaterialProperty({
            color: routeColor.withAlpha(isSelected ? 1.0 : 0.95),
            dashLength: style.dashLength || 14,
            dashPattern: 0b1111111111110000,
          })
        : new PolylineGlowMaterialProperty({
            glowPower: isSelected ? 0.16 : 0.1,
            color: routeColor.withAlpha(isSelected ? 1.0 : 0.95),
          });

      ds.entities.add({
        id: entityId,
        name: route.name,
        polyline: {
          positions: Cartesian3.fromDegreesArrayHeights(degHeights),
          width: style.dashed
            ? isSelected
              ? 3.0
              : 2.0
            : isSelected
              ? 4.8
              : 3.8,
          arcType: ArcType.GEODESIC,
          clampToGround: false,
          material,
        },
      });
      tradeRouteMapRef.current.set(entityId, route);
    }

    ds.entities.resumeEvents();
    viewer.dataSources.add(ds);
    ancientTradeRoutesRef.current = ds;

    return () => {
      removeTradeRoutes();
    };
  }, [isReady, ancientTradeRoutesKey, selectedTradeRouteId]);

  // Pre-cached 60fps Modern Earth historical border engine with smooth 600ms crossfade & midpoint label swap
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    let cancelled = false;
    const cache = snapshotCacheRef.current;
    const pending = snapshotPendingRef.current;

    const natGeoOuterLine = Color.fromCssColorString("#262b30");
    const natGeoSelectedLine = Color.fromCssColorString("#111418");
    const natGeoLabelInk = Color.fromCssColorString("#111418");
    const natGeoCreamHalo = Color.fromCssColorString("#f7f5f0").withAlpha(0.9);
    const nightLine = Color.fromCssColorString("#cbd5e1");
    const nightSelectedLine = Color.fromCssColorString("#38bdf8");
    const nightLabelInk = Color.fromCssColorString("#f1f5f9");
    const nightOutlineInk = Color.fromCssColorString("#020617");

    const cancelCrossfade = () => {
      if (crossfadeRafRef.current !== null) {
        window.cancelAnimationFrame(crossfadeRafRef.current);
        crossfadeRafRef.current = null;
      }
    };

    const syncEntryColors = (
      entry,
      fadeAlpha,
      isNight,
      selId,
      hoverId,
      hoverKey,
      isDynamicMode = false
    ) => {
      const isSelected = Boolean(
        selId && (entry.nation?.id === selId || entry.groupKey === selId)
      );
      const isHovered =
        entry.entity.id === hoverId ||
        Boolean(hoverKey && entry.groupKey === hoverKey);

      if (isNight) {
        const baseFillA = isSelected ? 0.24 : isHovered ? 0.14 : 0.04;
        const lineTarget = isSelected
          ? nightSelectedLine
          : isHovered
            ? Color.WHITE
            : nightLine;
        const baseLineA = isSelected ? 0.95 : isHovered ? 0.88 : 0.5;

        Color.clone(entry.baseTint, entry.liveFillColor);
        entry.liveFillColor.alpha = baseFillA * fadeAlpha;
        Color.clone(lineTarget, entry.liveOutlineColor);
        entry.liveOutlineColor.alpha = baseLineA * fadeAlpha;

        if (!isDynamicMode && entry.entity.polygon) {
          entry.entity.polygon.material = Color.clone(entry.liveFillColor);
          entry.entity.polygon.outlineColor = Color.clone(entry.liveOutlineColor);
        }

        if (entry.labelEntity?.label) {
          entry.labelEntity.label.fillColor = isSelected
            ? nightSelectedLine
            : nightLabelInk.withAlpha(0.88);
          entry.labelEntity.label.outlineColor = nightOutlineInk;
          entry.labelEntity.label.outlineWidth = 2.5;
        }
        return;
      }

      const baseFillA = isSelected
        ? 0.88
        : isHovered
          ? 0.84
          : entry.nation
            ? 0.78
            : 0.72;
      const lineTarget =
        isSelected || isHovered ? natGeoSelectedLine : natGeoOuterLine;
      const baseLineA = isSelected || isHovered ? 1.0 : 0.85;

      Color.clone(entry.baseTint, entry.liveFillColor);
      entry.liveFillColor.alpha = baseFillA * fadeAlpha;
      Color.clone(lineTarget, entry.liveOutlineColor);
      entry.liveOutlineColor.alpha = baseLineA * fadeAlpha;

      if (!isDynamicMode && entry.entity.polygon) {
        entry.entity.polygon.material = Color.clone(entry.liveFillColor);
        entry.entity.polygon.outlineColor = Color.clone(entry.liveOutlineColor);
      }

      if (entry.labelEntity?.label) {
        entry.labelEntity.label.fillColor = natGeoLabelInk;
        entry.labelEntity.label.outlineColor = natGeoCreamHalo;
        entry.labelEntity.label.outlineWidth = 3;
      }
    };

    // Switch polygons between static constant colors (0 idle per-frame callbacks!) and dynamic CallbackProperty (only during 600ms crossfade)
    const setSnapshotDynamicMode = (snap, isDynamic) => {
      if (!snap || snap.isDynamic === isDynamic) return;
      snap.isDynamic = isDynamic;
      snap.ds.entities.suspendEvents();
      try {
        for (const entry of snap.entriesMap.values()) {
          if (!entry.entity.polygon) continue;
          if (isDynamic) {
            entry.entity.polygon.material = entry.dynamicMaterial;
            entry.entity.polygon.outlineColor = entry.dynamicOutlineColor;
          } else {
            entry.entity.polygon.material = Color.clone(entry.liveFillColor);
            entry.entity.polygon.outlineColor = Color.clone(entry.liveOutlineColor);
          }
        }
      } finally {
        snap.ds.entities.resumeEvents();
      }
    };

    const syncSnapshotAlpha = (snap) => {
      if (!snap) return;
      const isNight = showNightLightsRef.current;
      const selId = selectedModernNationIdRef.current;
      const hoverId = hoveredModernTerritoryIdRef.current;
      const hoverEntry = hoverId ? snap.entriesMap.get(hoverId) : null;
      const hoverKey = hoverEntry?.groupKey || null;
      const fadeAlpha = snap.fadeRef.alpha;

      if (!snap.isDynamic) snap.ds.entities.suspendEvents();
      try {
        for (const oceanEnt of snap.oceanLabels) {
          oceanEnt.show = !isNight;
        }
        for (const entry of snap.entriesMap.values()) {
          syncEntryColors(
            entry,
            fadeAlpha,
            isNight,
            selId,
            hoverId,
            hoverKey,
            snap.isDynamic
          );
        }
      } finally {
        if (!snap.isDynamic) snap.ds.entities.resumeEvents();
      }
    };

    const bindActiveRestyler = (snap) => {
      if (!snap) {
        modernTerritoryMapRef.current = new Map();
        restyleModernBordersRef.current = null;
        return;
      }
      modernTerritoryMapRef.current = snap.entriesMap;
      modernTerritoriesRef.current = snap.ds;
      modernOutlinesRef.current = snap.labelsDs;

      let prevHoverKey = null;
      let prevSelId = null;
      let prevIsNight = null;

      restyleModernBordersRef.current = () => {
        if (viewer.isDestroyed()) return;
        const isNight = showNightLightsRef.current;
        const selId = selectedModernNationIdRef.current;
        const hoverId = hoveredModernTerritoryIdRef.current;
        const hoverEntry = hoverId ? snap.entriesMap.get(hoverId) : null;
        const hoverKey = hoverEntry?.groupKey || null;
        const fadeAlpha = snap.fadeRef.alpha;

        if (prevIsNight === isNight) {
          const dirty = new Set();
          if (prevHoverKey) dirty.add(prevHoverKey);
          if (hoverKey) dirty.add(hoverKey);
          if (prevSelId) dirty.add(prevSelId);
          if (selId) dirty.add(selId);
          for (const key of dirty) {
            const list = snap.entriesByGroup.get(key);
            if (!list) continue;
            for (const entry of list) {
              syncEntryColors(
                entry,
                fadeAlpha,
                isNight,
                selId,
                hoverId,
                hoverKey,
                snap.isDynamic
              );
            }
          }
          prevHoverKey = hoverKey;
          prevSelId = selId;
          return;
        }

        syncSnapshotAlpha(snap);
        prevHoverKey = hoverKey;
        prevSelId = selId;
        prevIsNight = isNight;
      };
    };

    const ensureSnapshotLoaded = (url) => {
      if (!url) return Promise.resolve(null);
      if (cache.has(url)) return Promise.resolve(cache.get(url));
      if (pending.has(url)) return pending.get(url);

      const loadPromise = (async () => {
        let geojson = cachedModernBordersMap.get(url);
        if (!geojson) {
          const res = await fetch(url);
          if (!res.ok) return null;
          geojson = await res.json();
          cachedModernBordersMap.set(url, geojson);
        }
        if (viewer.isDestroyed()) return null;

        const snapMeta = getModernBorderSnapshotByUrl(url);
        const snapYear = snapMeta?.year ?? 2010;
        const allNations = Array.isArray(modernAllNationsRef.current)
          ? modernAllNationsRef.current
          : [];
        const snapActiveNations = allNations.filter(
          (n) => snapYear >= n.startYear && snapYear <= n.endYear
        );

        const keptFeatures = [];
        const featureMetaByIdx = new Map();

        for (const feat of geojson.features || []) {
          if (!feat?.geometry || isIgnoredModernFeature(feat.properties)) {
            continue;
          }
          const matchedNation = matchModernGeoJsonToNation(
            feat.properties,
            snapActiveNations,
            allNations
          );
          const polityName = (
            feat.properties?.NAME ||
            feat.properties?.SUBJECTO ||
            matchedNation?.name ||
            ""
          ).trim();
          if (!polityName) continue;

          const subjectTo = (
            feat.properties?.SUBJECTO ||
            feat.properties?.PARTOF ||
            ""
          ).trim();
          const groupKey = matchedNation
            ? matchedNation.id
            : `polity:${polityName.toLowerCase()}`;
          const shape = analyzeGeometryShape(feat.geometry);
          const featIdx = keptFeatures.length;

          keptFeatures.push({
            ...feat,
            properties: {
              ...feat.properties,
              __pmModIdx: featIdx,
            },
          });
          featureMetaByIdx.set(featIdx, {
            nation: matchedNation,
            polityName,
            subjectTo,
            groupKey,
            geometry: feat.geometry,
            shape,
          });
        }

        if (keptFeatures.length === 0 || viewer.isDestroyed()) return null;

        const ds = await GeoJsonDataSource.load(
          { type: "FeatureCollection", features: keptFeatures },
          {
            clampToGround: false,
            fill: Color.TRANSPARENT,
            stroke: Color.TRANSPARENT,
          }
        );
        if (viewer.isDestroyed()) return null;

        const labelsDs = new CustomDataSource(`modern-labels-${snapYear}`);
        ds.entities.suspendEvents();
        labelsDs.entities.suspendEvents();
        const nowTime = viewer.clock.currentTime;
        const entriesMap = new Map();
        const entriesByGroup = new Map();
        const fadeRef = { alpha: 0 };

        for (const entity of ds.entities.values) {
          if (!entity.polygon) continue;
          const props = entity.properties
            ? entity.properties.getValue(nowTime)
            : {};
          const featIdx = props?.__pmModIdx;
          const meta = featureMetaByIdx.get(featIdx);
          if (!meta) continue;

          const tintHex = meta.nation?.color || getNatGeoTintHex(meta.groupKey);
          const baseTint = Color.fromCssColorString(tintHex);
          const liveFillColor = baseTint.withAlpha(meta.nation ? 0.78 : 0.72);
          const liveOutlineColor = natGeoOuterLine.withAlpha(0.85);

          const entry = {
            entity,
            labelEntity: null,
            nation: meta.nation,
            polityName: meta.polityName,
            subjectTo: meta.subjectTo,
            groupKey: meta.groupKey,
            tintHex,
            baseTint,
            liveFillColor,
            liveOutlineColor,
            dynamicMaterial: null,
            dynamicOutlineColor: null,
            geometry: meta.geometry,
            shape: meta.shape,
          };

          // Pre-create reusable dynamic callbacks (attached ONLY during 600ms crossfade, static constant colors when idle!)
          entry.dynamicMaterial = new ColorMaterialProperty(
            new CallbackProperty(() => entry.liveFillColor, false)
          );
          entry.dynamicOutlineColor = new CallbackProperty(
            () => entry.liveOutlineColor,
            false
          );

          entity.polygon.height = 0;
          entity.polygon.arcType = ArcType.GEODESIC;
          entity.polygon.outline = true;
          entity.polygon.outlineWidth = 1;
          entity.polygon.material = Color.clone(liveFillColor);
          entity.polygon.outlineColor = Color.clone(liveOutlineColor);

          entriesMap.set(entity.id, entry);
          const groupArr = entriesByGroup.get(meta.groupKey) || [];
          groupArr.push(entry);
          entriesByGroup.set(meta.groupKey, groupArr);
        }

        const bestAnchorByGroup = new Map();
        for (const entry of entriesMap.values()) {
          const area = entry.shape?.bboxArea || 0;
          const prev = bestAnchorByGroup.get(entry.groupKey);
          if (!prev || area > prev.area) {
            bestAnchorByGroup.set(entry.groupKey, {
              label: formatNatGeoLabel(
                entry.nation?.shortLabel || entry.polityName
              ),
              geometry: entry.geometry,
              fallbackLng: entry.shape?.centerLng ?? entry.nation?.center?.lng,
              fallbackLat: entry.shape?.centerLat ?? entry.nation?.center?.lat,
              area,
              isFeatured: Boolean(entry.nation),
            });
          }
        }

        const labelByGroup = new Map();
        for (const [groupKey, anchor] of bestAnchorByGroup.entries()) {
          const interior = computeVisualInteriorCenter(anchor.geometry);
          const lng = interior?.lng ?? anchor.fallbackLng;
          const lat = interior?.lat ?? anchor.fallbackLat;
          if (
            typeof lng !== "number" ||
            typeof lat !== "number" ||
            !anchor.label
          ) {
            continue;
          }
          // Generous distance cutoffs so major empires are immediately visible at default 18.5M zoom
          let maxDist;
          if (anchor.isFeatured || anchor.area >= 40) {
            maxDist = 30000000;
          } else if (anchor.area >= 12) {
            maxDist = 18000000;
          } else {
            maxDist = 12000000;
          }

          const labelEntity = labelsDs.entities.add({
            show: true,
            position: Cartesian3.fromDegrees(lng, lat, 35000),
            label: {
              show: true,
              text: anchor.label,
              font: '700 13px "Inter", "Segoe UI", sans-serif',
              fillColor: natGeoLabelInk,
              outlineColor: natGeoCreamHalo,
              outlineWidth: 3,
              style: LabelStyle.FILL_AND_OUTLINE,
              horizontalOrigin: HorizontalOrigin.CENTER,
              verticalOrigin: VerticalOrigin.CENTER,
              pixelOffset: SHARED_MODERN_LABEL_PIXEL_OFFSET,
              eyeOffset: SHARED_MODERN_LABEL_EYE_OFFSET,
              scaleByDistance: new NearFarScalar(3500000, 1.0, 26000000, 0.74),
              distanceDisplayCondition: new DistanceDisplayCondition(0, maxDist),
              disableDepthTestDistance: 0,
            },
          });
          labelByGroup.set(groupKey, labelEntity);
        }

        const oceanLabels = [];
        for (const ocean of NATGEO_OCEAN_LABELS) {
          oceanLabels.push(
            labelsDs.entities.add({
              show: !showNightLightsRef.current,
              position: Cartesian3.fromDegrees(ocean.lng, ocean.lat, 20000),
              label: {
                show: true,
                text: formatNatGeoLabel(ocean.name),
                font: 'italic 500 12px Georgia, "Times New Roman", serif',
                fillColor: Color.fromCssColorString("#235270").withAlpha(0.55),
                style: LabelStyle.FILL,
                horizontalOrigin: HorizontalOrigin.CENTER,
                verticalOrigin: VerticalOrigin.CENTER,
                scaleByDistance: new NearFarScalar(
                  5000000,
                  1.04,
                  28000000,
                  0.76
                ),
                distanceDisplayCondition: new DistanceDisplayCondition(
                  0,
                  30000000
                ),
                disableDepthTestDistance: 0,
              },
            })
          );
        }

        for (const entry of entriesMap.values()) {
          entry.labelEntity = labelByGroup.get(entry.groupKey) || null;
        }

        ds.entities.resumeEvents();
        labelsDs.entities.resumeEvents();
        ds.show = false;
        labelsDs.show = false;
        await viewer.dataSources.add(ds);
        await viewer.dataSources.add(labelsDs);
        if (viewer.isDestroyed()) return null;

        const record = {
          url,
          ds,
          labelsDs,
          entriesMap,
          entriesByGroup,
          oceanLabels,
          fadeRef,
          isDynamic: false,
        };
        cache.set(url, record);
        return record;
      })()
        .catch((err) => {
          console.error("Failed to cache Modern Earth border snapshot:", url, err);
          return null;
        })
        .finally(() => {
          pending.delete(url);
        });

      pending.set(url, loadPromise);
      return loadPromise;
    };

    // If borders toggled OFF, simply hide cached snapshots instantaneously (zero destroy!)
    if (!modernBordersUrl) {
      cancelCrossfade();
      for (const snap of cache.values()) {
        snap.ds.show = false;
        snap.labelsDs.show = false;
        snap.fadeRef.alpha = 0;
      }
      activeSnapshotUrlRef.current = null;
      bindActiveRestyler(null);
      return undefined;
    }

    // Background idle prefetch queue prioritizing upcoming snapshots in playback order
    let prefetchTimer = null;
    const schedulePrefetch = (currentUrl) => {
      const idx = MODERN_BORDER_SNAPSHOTS.findIndex((s) => s.url === currentUrl);
      const ordered =
        idx >= 0
          ? [
              ...MODERN_BORDER_SNAPSHOTS.slice(idx + 1),
              ...MODERN_BORDER_SNAPSHOTS.slice(0, idx),
            ]
          : MODERN_BORDER_SNAPSHOTS;

      const nextToWarm = ordered.find(
        (s) => !cache.has(s.url) && !pending.has(s.url)
      );
      if (!nextToWarm || cancelled || viewer.isDestroyed()) return;

      const runWarm = () => {
        if (cancelled || viewer.isDestroyed()) return;
        ensureSnapshotLoaded(nextToWarm.url).then(() => {
          if (!cancelled && !viewer.isDestroyed()) {
            prefetchTimer = setTimeout(() => schedulePrefetch(currentUrl), 220);
          }
        });
      };

      if (typeof window.requestIdleCallback === "function") {
        prefetchTimer = window.requestIdleCallback(runWarm, { timeout: 900 });
      } else {
        prefetchTimer = setTimeout(runWarm, 220);
      }
    };

    // Smoothly transition from currently visible snapshot to modernBordersUrl
    ensureSnapshotLoaded(modernBordersUrl).then((incoming) => {
      if (cancelled || viewer.isDestroyed() || !incoming) return;

      const prevUrl = activeSnapshotUrlRef.current;
      const outgoing =
        prevUrl && prevUrl !== modernBordersUrl ? cache.get(prevUrl) : null;
      activeSnapshotUrlRef.current = modernBordersUrl;

      cancelCrossfade();

      // Hide any stale intermediate snapshots from rapid scrubbing
      for (const [url, snap] of cache.entries()) {
        if (url !== modernBordersUrl && url !== prevUrl) {
          snap.ds.show = false;
          snap.labelsDs.show = false;
          snap.fadeRef.alpha = 0;
        }
      }

      if (!outgoing || !outgoing.ds.show) {
        setSnapshotDynamicMode(incoming, false);
        incoming.fadeRef.alpha = 1.0;
        syncSnapshotAlpha(incoming);
        incoming.ds.show = true;
        incoming.labelsDs.show = true;
        bindActiveRestyler(incoming);
        schedulePrefetch(modernBordersUrl);
        return;
      }

      // Crossfade over 600ms: switch ONLY the 2 transitioning snapshots into dynamic mode, then back to static constant colors on completion
      const CROSSFADE_MS = 600;
      const startTime = performance.now();
      let swappedLabels = false;

      incoming.fadeRef.alpha = 0;
      setSnapshotDynamicMode(outgoing, true);
      setSnapshotDynamicMode(incoming, true);
      syncSnapshotAlpha(outgoing);
      syncSnapshotAlpha(incoming);
      outgoing.ds.show = true;
      incoming.ds.show = true;
      // Ensure whichever snapshot had visible labels stays visible until midpoint swap
      outgoing.labelsDs.show = true;
      incoming.labelsDs.show = false;

      const stepFade = (now) => {
        if (cancelled || viewer.isDestroyed()) return;
        const t = Math.min(1, (now - startTime) / CROSSFADE_MS);
        const eased = t * t * (3 - 2 * t);

        outgoing.fadeRef.alpha = 1 - eased;
        incoming.fadeRef.alpha = eased;
        syncSnapshotAlpha(outgoing);
        syncSnapshotAlpha(incoming);

        if (!swappedLabels && t >= 0.5) {
          swappedLabels = true;
          outgoing.labelsDs.show = false;
          incoming.labelsDs.show = true;
          bindActiveRestyler(incoming);
        }

        if (t < 1) {
          crossfadeRafRef.current = window.requestAnimationFrame(stepFade);
        } else {
          crossfadeRafRef.current = null;
          outgoing.ds.show = false;
          outgoing.labelsDs.show = false;
          outgoing.fadeRef.alpha = 0;
          setSnapshotDynamicMode(outgoing, false);

          incoming.fadeRef.alpha = 1;
          setSnapshotDynamicMode(incoming, false);
          syncSnapshotAlpha(incoming);
          if (!swappedLabels) {
            incoming.labelsDs.show = true;
            bindActiveRestyler(incoming);
          }
          schedulePrefetch(modernBordersUrl);
        }
      };

      crossfadeRafRef.current = window.requestAnimationFrame(stepFade);
    });

    return () => {
      cancelled = true;
      if (prefetchTimer !== null) {
        if (typeof window.cancelIdleCallback === "function") {
          try {
            window.cancelIdleCallback(prefetchTimer);
          } catch {
            // fallback timer id
          }
        }
        clearTimeout(prefetchTimer);
      }
    };
  }, [isReady, modernBordersUrl]);

  // Clean up all cached Modern Earth snapshots on viewer unmount
  useEffect(() => {
    const cache = snapshotCacheRef.current;
    const pending = snapshotPendingRef.current;
    return () => {
      if (crossfadeRafRef.current !== null) {
        window.cancelAnimationFrame(crossfadeRafRef.current);
        crossfadeRafRef.current = null;
      }
      const viewer = viewerRef.current;
      if (viewer && !viewer.isDestroyed()) {
        for (const snap of cache.values()) {
          viewer.dataSources.remove(snap.ds, true);
          viewer.dataSources.remove(snap.labelsDs, true);
        }
      }
      cache.clear();
      pending.clear();
      activeSnapshotUrlRef.current = null;
      modernTerritoriesRef.current = null;
      modernOutlinesRef.current = null;
    };
  }, []);

  // Render Modern Earth toggleable Shipping, Flight & Submarine Fiber-Optic curves (memoized by active IDs)
  const modernRoutesKey = Array.isArray(modernRoutes)
    ? modernRoutes.map((r) => r.id).join("|")
    : "";
  const modernRoutesLatestRef = useRef(modernRoutes);
  useEffect(() => {
    modernRoutesLatestRef.current = modernRoutes;
  }, [modernRoutes]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    const removeModernRoutes = () => {
      if (modernRoutesRef.current && !viewer.isDestroyed()) {
        viewer.dataSources.remove(modernRoutesRef.current, true);
      }
      modernRoutesRef.current = null;
      modernRouteMapRef.current.clear();
    };

    removeModernRoutes();

    const routesToDraw = modernRoutesLatestRef.current;
    if (!Array.isArray(routesToDraw) || routesToDraw.length === 0) {
      return undefined;
    }

    const ds = new CustomDataSource("modern-global-routes");
    ds.entities.suspendEvents();

    for (const route of routesToDraw) {
      if (!Array.isArray(route.waypoints) || route.waypoints.length < 2) continue;
      const isSelected = route.id === selectedModernRouteId;
      const entityId = `modern-route-${route.id}`;

      const smoothPts = sampleSmoothTradeCurve(route.waypoints, 60);
      if (smoothPts.length < 2) continue;

      const isFlight = route.category === "flights";
      const isCable = route.category === "cables";
      const isNight = showNightLights;

      const baseHex = isNight
        ? isFlight
          ? isSelected
            ? "#bae6fd"
            : "#38bdf8"
          : isCable
            ? isSelected
              ? "#ddd6fe"
              : "#a78bfa"
            : isSelected
              ? "#6ee7b7"
              : "#10b981"
        : isFlight
          ? isSelected
            ? "#0c4a6e"
            : "#ffffff"
          : isCable
            ? isSelected
              ? "#312e81"
              : "#4c3d82"
            : isSelected
              ? "#0f2d42"
              : "#1f4e6e";
      const routeColor = Color.fromCssColorString(baseHex);

      const degHeights = [];
      const maxIdx = smoothPts.length - 1;
      for (let i = 0; i < smoothPts.length; i += 1) {
        const [lng, lat] = smoothPts[i];
        const t = i / maxIdx;
        const arcPeak = isFlight ? 56000 : isCable ? 18000 : 24000;
        const baseLift = isFlight ? 32000 : 18000;
        const lift = baseLift + Math.sin(t * Math.PI) * arcPeak;
        degHeights.push(lng, lat, lift);
      }

      // Thin, crisp deep-navy dashed shipping hairlines & airy flight/cable arcs over sky-blue oceans
      const material =
        !isFlight || isCable
          ? new PolylineDashMaterialProperty({
              color: routeColor.withAlpha(isSelected ? 0.95 : 0.72),
              dashLength: isCable ? 12 : 10,
              dashPattern: 0b1111111111000000,
            })
          : routeColor.withAlpha(isSelected ? 0.95 : 0.75);

      const baseWidth = 1.4;

      ds.entities.add({
        id: entityId,
        name: route.name,
        polyline: {
          positions: Cartesian3.fromDegreesArrayHeights(degHeights),
          width: isSelected ? 2.4 : baseWidth,
          arcType: ArcType.GEODESIC,
          clampToGround: false,
          material,
        },
      });
      modernRouteMapRef.current.set(entityId, route);
    }

    ds.entities.resumeEvents();
    viewer.dataSources.add(ds);
    modernRoutesRef.current = ds;

    return () => {
      removeModernRoutes();
    };
  }, [isReady, modernRoutesKey, selectedModernRouteId, showNightLights]);

  return { viewerRef, error };
}
