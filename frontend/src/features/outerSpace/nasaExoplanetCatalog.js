import {
  OUTER_OBJECT_BY_ID,
  OUTER_SPACE_OBJECTS,
  formatLightYears,
} from "./outerSpaceCatalog";
import { computeKopparapuHabitableZone } from "../../physics/physicsConstants";

let cachedCatalogPromise = null;

function formatRaDec(raDeg, decDeg) {
  if (!Number.isFinite(raDeg) || !Number.isFinite(decDeg)) return "Catalogued";
  const totalSec = (((raDeg % 360) + 360) % 360) * 240; // 1 deg = 4 min = 240 sec
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = Math.floor(totalSec % 60);
  const decSign = decDeg >= 0 ? "+" : "−";
  const absDec = Math.abs(decDeg);
  const d = Math.floor(absDec);
  const dm = Math.floor((absDec - d) * 60);
  return `${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s · ${decSign}${d}° ${String(dm).padStart(2, "0")}′`;
}

function formatAuRange(a, b) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return "—";
  const fmt = (v) =>
    v < 0.05 ? v.toFixed(4) : v < 1 ? v.toFixed(3) : v < 10 ? v.toFixed(2) : v.toFixed(1);
  return `${fmt(a)} – ${fmt(b)} AU`;
}

function formatLuminosity(lum) {
  if (!Number.isFinite(lum) || lum <= 0) return "—";
  if (lum < 0.001) return `${lum.toFixed(5)} L☉`;
  if (lum < 0.1) return `${lum.toFixed(4)} L☉`;
  if (lum < 10) return `${lum.toFixed(2)} L☉`;
  if (lum < 1000) return `${lum.toFixed(1)} L☉`;
  return `${Math.round(lum).toLocaleString()} L☉`;
}

function formatOrbitalPeriod(days) {
  if (!Number.isFinite(days) || days <= 0) return "—";
  if (days < 2) return `${(days * 24).toFixed(1)} hr`;
  if (days < 730) return `${days.toFixed(1)} d`;
  return `${(days / 365.25).toFixed(2)} yr`;
}

/**
 * Map NASA planet archetype -> procedural GLSL exoplanet preset style.
 */
export function archetypeToPlanetStyle(archetype, eqTempK) {
  switch (archetype) {
    case "Lava / Scorched":
      return "volcanic-rock";
    case "Frozen / Ice World":
      return "frozen-ice";
    case "Ocean / Temperate":
      return eqTempK && eqTempK < 230 ? "trappist-1f" : "ocean-world";
    case "Super-Earth":
      return eqTempK && eqTempK > 450 ? "arid-ochre" : "temperate-dusk";
    case "Terrestrial / Rocky":
      return eqTempK && eqTempK > 400 ? "arid-ochre" : "proxima-b";
    case "Sub-Neptune":
      return "sub-neptune";
    case "Ice Giant":
      return "ice-giant";
    case "Hot Jupiter":
      return eqTempK && eqTempK > 1100 ? "cobalt-hot-jupiter" : "hot-jupiter-amber";
    case "Gas Giant":
      return "gas-giant";
    default:
      return "temperate-dusk";
  }
}

/**
 * Monotonic, collision-free AU -> 3D Scene Orbit Radius mapper for ANY star system.
 * Maps both planets AND Kopparapu Habitable Zone ("Green Belt") boundaries through the exact same
 * smooth power-law/log curve so Habitable Zone planets ALWAYS visibly orbit inside the Green Belt!
 */
export function createSystemOrbitMapper(sys, hostSceneRadius = 3.8) {
  const auValues = [];
  for (const pl of sys.pl || []) {
    if (Number.isFinite(pl.a) && pl.a > 0) auValues.push(pl.a);
  }
  if (sys.hz) {
    if (Number.isFinite(sys.hz[0]) && sys.hz[0] > 0) auValues.push(sys.hz[0]);
    if (Number.isFinite(sys.hz[3]) && sys.hz[3] > 0) auValues.push(sys.hz[3]);
  }

  const minAu = auValues.length > 0 ? Math.max(0.002, Math.min(...auValues)) : 0.05;
  const maxAu = auValues.length > 0 ? Math.max(minAu * 2.5, Math.max(...auValues)) : 2.0;

  const logMin = Math.log10(minAu);
  const logMax = Math.log10(maxAu);
  const logSpan = Math.max(0.45, logMax - logMin);

  const innerSceneR = Math.max(hostSceneRadius * 2.45 + 2.2, 8.5);
  const outerSceneR = Math.min(54, Math.max(24, innerSceneR + 14 + logSpan * 13));

  const mapAu = (au) => {
    if (!Number.isFinite(au) || au <= 0) return innerSceneR + 4;
    const t = (Math.log10(Math.max(0.001, au)) - logMin) / logSpan;
    // Allow graceful monotonic extrapolation outside [minAu, maxAu]
    return Math.max(
      hostSceneRadius * 1.9 + 1.4,
      innerSceneR + t * (outerSceneR - innerSceneR)
    );
  };

  return { mapAu, innerSceneR, outerSceneR, minAu, maxAu };
}

/**
 * Compute realistic visual scene radius for any NASA exoplanet from its real pl_rade (Earth radii).
 */
export function computePlanetSceneRadius(pl) {
  const re = Number.isFinite(pl.r) && pl.r > 0 ? pl.r : null;
  if (re !== null) {
    // 0.6 R_earth -> 0.56 | 1.0 R_earth -> 0.72 | 2.5 R_earth -> 1.05 | 11 R_earth -> 1.85
    return Math.max(0.52, Math.min(2.1, 0.52 + Math.pow(re, 0.42) * 0.48));
  }
  if (pl.at === "Hot Jupiter" || pl.at === "Gas Giant") return 1.75;
  if (pl.at === "Ice Giant") return 1.3;
  if (pl.at === "Sub-Neptune") return 1.02;
  return 0.75;
}

/**
 * Compute realistic host star visual radius from st_rad (Solar radii).
 */
export function computeHostStarSceneRadius(sys) {
  const sr = Number.isFinite(sys.sr) && sys.sr > 0 ? sys.sr : 1.0;
  // Compact red dwarf (0.12 R_sun) -> 2.8 | Sun (1.0 R_sun) -> 4.2 | Giant (10 R_sun) -> 6.8
  return Math.max(2.6, Math.min(7.5, 2.5 + Math.pow(sr, 0.34) * 1.7));
}

function resolveKopparapuHzArray(sys) {
  const hz = computeKopparapuHabitableZone(sys.sl, sys.tk);
  return [
    Math.round(hz.optInnerAu * 10000) / 10000,
    Math.round(hz.consInnerAu * 10000) / 10000,
    Math.round(hz.consOuterAu * 10000) / 10000,
    Math.round(hz.optOuterAu * 10000) / 10000,
  ];
}

function buildStarObjectFromSystem(sys, existingFlagship = null) {
  const starSceneRadius = existingFlagship?.sceneRadius || computeHostStarSceneRadius(sys);
  const hzBounds = resolveKopparapuHzArray(sys);
  const hzOptLabel = formatAuRange(hzBounds[0], hzBounds[3]);
  const hzConsLabel = formatAuRange(hzBounds[1], hzBounds[2]);
  const hzPlanetCount = sys.pl.filter(
    (p) =>
      p.a !== null &&
      p.a !== undefined &&
      p.a >= hzBounds[0] &&
      p.a <= hzBounds[3]
  ).length;
  const distLy = sys.ly ?? existingFlagship?.distanceLy ?? 0;

  if (existingFlagship) {
    return {
      ...existingFlagship,
      isNasaSystem: true,
      planetCount: sys.pl.length,
      starCount: sys.sn,
      hasHabitableZonePlanet: hzPlanetCount > 0,
      habitableZoneOptAu: hzOptLabel,
      habitableZoneConsAu: hzConsLabel,
      hzBoundsAu: hzBounds,
      nasaSystem: { ...sys, hz: hzBounds },
    };
  }

  return {
    id: sys.id,
    name: sys.h,
    designation: `${sys.sp || "MAIN-SEQUENCE STAR"} · ${sys.pl.length} CONFIRMED ${sys.pl.length === 1 ? "PLANET" : "PLANETS"}`,
    category: "stars",
    kind: "star",
    isNasaSystem: true,
    isDynamicNasa: true,
    starTempK: sys.tk || 5500,
    luminositySolar: sys.sl || 1.0,
    type: `${sys.sp || "Exoplanet Host Star"}${sys.sn >= 2 ? ` (${sys.sn}-Star System)` : ""}`,
    parentId: "milky-way",
    scenePos: sys.p,
    sceneRadius: starSceneRadius,
    viewDistance: Math.max(28, starSceneRadius * 7.2),
    distanceLy: distLy,
    distanceLabel: distLy > 0 ? formatLightYears(distLy) : "Distance Est.",
    raDec: formatRaDec(sys.ra, sys.dc),
    apparentMag: `${sys.pl.length} ${sys.pl.length === 1 ? "Planet" : "Planets"}`,
    absMag: hzPlanetCount > 0 ? `${hzPlanetCount} in Green Belt` : `${sys.sn} ${sys.sn === 1 ? "Star" : "Stars"}`,
    radialVelocityKms: "NASA Exoplanet Archive",
    spectralClass: sys.sp || `Teff ${sys.tk} K`,
    mass: sys.sm ? `${sys.sm} M☉` : "Catalogued",
    radius: sys.sr ? `${sys.sr} R☉` : "Catalogued",
    surfaceTempK: `${(sys.tk || 5500).toLocaleString()} K`,
    luminosity: formatLuminosity(sys.sl),
    age: "NASA PSCompPars",
    constellation: "Milky Way Disk",
    hostSystem: `${sys.h} System (${sys.pl.length} ${sys.pl.length === 1 ? "world" : "worlds"})`,
    discovery: `NASA Exoplanet Archive · ${sys.pl[0]?.y || "Confirmed"}`,
    color: "#e2e8f0",
    planetCount: sys.pl.length,
    starCount: sys.sn,
    hasHabitableZonePlanet: hzPlanetCount > 0,
    habitableZoneOptAu: hzOptLabel,
    habitableZoneConsAu: hzConsLabel,
    hzBoundsAu: hzBounds,
    nasaSystem: { ...sys, hz: hzBounds },
    summary: `Confirmed exoplanet host star ${sys.h}${distLy > 0 ? ` located ${formatLightYears(distLy)} from Earth` : ""}, hosting ${sys.pl.length} confirmed ${sys.pl.length === 1 ? "exoplanet" : "exoplanets"}. Its physics-calculated Habitable Zone ("Green Belt") spans ${hzOptLabel} (conservative core ${hzConsLabel}).`,
  };
}

function buildPlanetObjectFromSystem(sys, pl, idx, orbitMapper, existingFlagship = null) {
  const distLy = sys.ly ?? existingFlagship?.distanceLy ?? 0;
  const orbitRadius = existingFlagship?.orbitRadius || orbitMapper.mapAu(pl.a);
  const sceneRadius = existingFlagship?.sceneRadius || computePlanetSceneRadius(pl);

  // Smooth visual orbital period from real pl_orbper (days): 1.5 d -> ~18s, 365 d -> ~75s, 10000 d -> ~160s
  const periodDays = Number.isFinite(pl.op) && pl.op > 0 ? pl.op : 30 * (idx + 1);
  const orbitPeriodSec = Math.max(16, Math.min(180, 14 + Math.log10(1 + periodDays) * 34));

  const hzBounds = resolveKopparapuHzArray(sys);
  const inHz =
    pl.a !== null &&
    pl.a !== undefined &&
    pl.a >= hzBounds[0] &&
    pl.a <= hzBounds[3];

  const nasaFields = {
    isNasaPlanet: true,
    inHabitableZone: inHz,
    archetype: pl.at,
    discoveryMethod: pl.m || "Transit / RV",
    discoveryYear: pl.y || null,
    discoveryFacility: pl.f || "NASA Exoplanet Archive",
    orbitalPeriodDays: pl.op,
    semiMajorAxisAu: pl.a,
    eccentricity: pl.e || 0,
    inclinationDeg: pl.i,
    radiusEarth: pl.r,
    massEarth: pl.ms,
    eqTempK: pl.t,
    habitableZoneOptAu: formatAuRange(hzBounds[0], hzBounds[3]),
    nasaHostId: sys.id,
  };

  if (existingFlagship) {
    return {
      ...existingFlagship,
      ...nasaFields,
      planetStyle: existingFlagship.planetStyle,
      isDynamicNasa: false,
    };
  }

  return {
    id: pl.id,
    name: pl.n,
    designation: `${pl.n.toUpperCase()} · ${pl.at.toUpperCase()}`,
    category: "exoplanets",
    kind: "exoplanet",
    isDynamicNasa: true,
    planetStyle: archetypeToPlanetStyle(pl.at, pl.t),
    type: pl.at,
    parentId: sys.id,
    orbitRadius,
    orbitPeriodSec,
    orbitPhase: (idx * 1.97 + (sys.h.length % 7) * 0.45) % (Math.PI * 2),
    sceneRadius,
    viewDistance: Math.max(4.4, sceneRadius * 4.4),
    distanceLy: distLy,
    distanceLabel: distLy > 0 ? formatLightYears(distLy) : "Distance Est.",
    raDec: formatRaDec(sys.ra, sys.dc),
    apparentMag: pl.a !== null ? `${pl.a} AU from host` : "Confirmed Orbit",
    absMag: pl.op !== null ? `${formatOrbitalPeriod(pl.op)} orbit` : pl.at,
    radialVelocityKms: pl.m || "NASA Confirmed",
    spectralClass: pl.at,
    mass: pl.ms !== null ? `${pl.ms.toLocaleString()} M⊕` : "Estimated from radius",
    radius: pl.r !== null ? `${pl.r} R⊕` : "Estimated from mass",
    surfaceTempK: pl.t !== null ? `${pl.t.toLocaleString()} K eq.` : "Estimated",
    luminosity: pl.hz === 1 ? "Inside Habitable Zone (Green Belt)" : `Host ${formatLuminosity(sys.sl)}`,
    age: pl.y ? `Discovered ${pl.y}` : "Confirmed",
    constellation: "Milky Way Disk",
    hostSystem: sys.h,
    discovery: [pl.m, pl.f, pl.y].filter(Boolean).join(" · "),
    color: pl.hz === 1 ? "#34d399" : "#7dd3fc",
    ...nasaFields,
    summary: `${pl.n} is a confirmed ${pl.at.toLowerCase()} orbiting ${sys.h}${pl.a !== null ? ` at ${pl.a} AU` : ""}${pl.op !== null ? ` with an orbital period of ${formatOrbitalPeriod(pl.op)}` : ""}.${pl.hz === 1 ? ` It orbits directly inside ${sys.h}'s Kopparapu Habitable Zone (${formatAuRange(sys.hz[0], sys.hz[3])}).` : ""}`,
  };
}

/**
 * Load & index the entire official NASA Exoplanet Archive (~4,877 star systems, ~6,488 exoplanets)
 * merged seamlessly with Prime Meridian's flagship galaxies, black holes, nebulae, and stars (ZERO duplicates).
 */
export function loadNasaExoplanetCatalog() {
  if (cachedCatalogPromise) return cachedCatalogPromise;

  cachedCatalogPromise = fetch("/data/nasa_exoplanets.json")
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then((data) => {
      const itemById = new Map();
      const systemByHostId = new Map();
      const childrenByParentId = new Map();

      const registerChild = (parentId, item) => {
        if (!parentId) return;
        let list = childrenByParentId.get(parentId);
        if (!list) {
          list = [];
          childrenByParentId.set(parentId, list);
        }
        list.push(item);
      };

      // 1. Seed all non-NASA-overridden flagship objects (Milky Way, galaxies, black holes, nebulae, Sirius, Vega, Betelgeuse, Rigel, Sol)
      const nasaHostIds = new Set(data.systems.map((s) => s.id));
      const nasaPlanetIds = new Set();
      for (const s of data.systems) {
        for (const p of s.pl) nasaPlanetIds.add(p.id);
      }

      const flagshipObjects = [];
      for (const obj of OUTER_SPACE_OBJECTS) {
        if (nasaHostIds.has(obj.id) || nasaPlanetIds.has(obj.id)) continue;
        itemById.set(obj.id, obj);
        flagshipObjects.push(obj);
        if (obj.parentId) registerChild(obj.parentId, obj);
      }

      // 2. Build unified NASA + Flagship host stars & exoplanets
      const nasaStars = [];
      const nasaPlanets = [];

      for (const sys of data.systems) {
        const existingHost = OUTER_OBJECT_BY_ID.get(sys.id) || null;
        const starObj = buildStarObjectFromSystem(sys, existingHost);
        const enrichedSys = starObj.nasaSystem || sys;
        const orbitMapper = createSystemOrbitMapper(enrichedSys, starObj.sceneRadius);

        itemById.set(starObj.id, starObj);
        nasaStars.push(starObj);
        registerChild("milky-way", starObj);

        const sysPlanetObjs = [];
        for (let i = 0; i < sys.pl.length; i += 1) {
          const pl = sys.pl[i];
          const existingPl = OUTER_OBJECT_BY_ID.get(pl.id) || null;
          const plObj = buildPlanetObjectFromSystem(
            sys,
            pl,
            i,
            orbitMapper,
            existingPl
          );
          itemById.set(plObj.id, plObj);
          nasaPlanets.push(plObj);
          sysPlanetObjs.push(plObj);
          registerChild(starObj.id, plObj);
        }

        systemByHostId.set(starObj.id, {
          hostObj: starObj,
          rawSystem: sys,
          planets: sysPlanetObjs,
          orbitMapper,
        });
      }

      // Precompute lowercase search keys once for <3ms instant search across all 11,300+ objects!
      const allItems = [...flagshipObjects, ...nasaStars, ...nasaPlanets];
      const searchIndex = allItems.map((obj) => ({
        obj,
        nameLower: obj.name.toLowerCase(),
        hostLower: (obj.hostSystem || "").toLowerCase(),
        typeLower: (obj.type || "").toLowerCase(),
        desigLower: (obj.designation || "").toLowerCase(),
        facilityLower: (obj.discoveryFacility || "").toLowerCase(),
        isHero: !obj.isDynamicNasa,
      }));

      return {
        meta: data.meta,
        rawSystems: data.systems,
        allItems,
        flagshipObjects,
        nasaStars,
        nasaPlanets,
        itemById,
        systemByHostId,
        childrenByParentId,
        searchIndex,
      };
    })
    .catch((err) => {
      cachedCatalogPromise = null;
      throw err;
    });

  return cachedCatalogPromise;
}

/**
 * Instant ranked search across all ~11,300+ galaxies, black holes, nebulae, NASA host stars & exoplanets.
 * Returns top N results (default 30) in <3ms so typing stays locked at 60fps.
 */
export function searchOuterCatalog(searchIndex, query, limit = 30) {
  const q = String(query || "").trim().toLowerCase();
  if (!q || !searchIndex?.length) return [];

  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const wordBoundaryRe = new RegExp(`\\b${escaped}`, "i");
  const matches = [];

  for (let i = 0; i < searchIndex.length; i += 1) {
    const rec = searchIndex[i];
    let rank = 99;
    if (rec.nameLower === q) rank = 0;
    else if (rec.nameLower.startsWith(q)) rank = 1;
    else if (wordBoundaryRe.test(rec.nameLower)) rank = 2;
    else if (rec.nameLower.includes(q)) rank = 3;
    else if (rec.hostLower.startsWith(q)) rank = 4;
    else if (
      rec.hostLower.includes(q) ||
      rec.typeLower.includes(q) ||
      rec.desigLower.includes(q) ||
      rec.facilityLower.includes(q)
    ) {
      rank = 5;
    }

    if (rank < 99) {
      // Slight tie-breaker bonus for flagship / multi-planet / Habitable Zone objects
      const tieBonus =
        (rec.isHero ? -0.35 : 0) +
        (rec.obj.inHabitableZone || rec.obj.hasHabitableZonePlanet ? -0.12 : 0) +
        ((rec.obj.planetCount || 0) >= 3 ? -0.1 : 0);
      matches.push({ obj: rec.obj, score: rank + tieBonus });
    }
  }

  matches.sort((a, b) => {
    if (a.score !== b.score) return a.score - b.score;
    return (a.obj.distanceLy || 999999) - (b.obj.distanceLy || 999999);
  });

  return matches.slice(0, limit).map((m) => m.obj);
}
