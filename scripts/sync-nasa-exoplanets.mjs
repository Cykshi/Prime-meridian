import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.resolve(
  __dirname,
  "../frontend/public/data/nasa_exoplanets.json"
);

const TAP_URL =
  "https://exoplanetarchive.ipac.caltech.edu/TAP/sync?query=select+pl_name,hostname,sy_snum,sy_pnum,discoverymethod,disc_year,disc_facility,pl_orbper,pl_orbsmax,pl_orbeccen,pl_orbincl,pl_rade,pl_bmasse,pl_eqt,st_spectype,st_teff,st_rad,st_mass,st_lum,ra,dec,sy_dist+from+pscomppars&format=json";

const PARSEC_TO_LY = 3.26156;
const DEG2RAD = Math.PI / 180;

// Anchor Solar System position in Outer Space Milky Way coordinate frame
const SOLAR_SCENE_POS = [265, 6, 155];

function roundNum(val, decimals = 3) {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) {
    return null;
  }
  const f = 10 ** decimals;
  return Math.round(Number(val) * f) / f;
}

function estimateStarTempK(row) {
  if (Number.isFinite(Number(row.st_teff)) && Number(row.st_teff) > 1000) {
    return Math.round(Number(row.st_teff));
  }
  const spec = String(row.st_spectype || "").trim().toUpperCase();
  const c = spec[0];
  if (c === "O") return 32000;
  if (c === "B") return 15000;
  if (c === "A") return 8800;
  if (c === "F") return 6600;
  if (c === "G") return 5750;
  if (c === "K") return 4600;
  if (c === "M") return 3300;
  if (c === "L" || c === "T") return 2100;
  return 5500;
}

function computeStarLuminosity(row, tempK) {
  // NASA st_lum is log10(L / L_sun)
  if (row.st_lum !== null && row.st_lum !== undefined && Number.isFinite(Number(row.st_lum))) {
    const lum = 10 ** Number(row.st_lum);
    if (Number.isFinite(lum) && lum > 1e-6 && lum < 1e7) {
      return lum;
    }
  }
  const stRad =
    Number.isFinite(Number(row.st_rad)) && Number(row.st_rad) > 0
      ? Number(row.st_rad)
      : Math.max(0.12, Math.min(2.2, (tempK / 5778) ** 1.2));
  const lum = stRad * stRad * (tempK / 5778) ** 4;
  return Math.max(0.0001, Math.min(1e6, lum));
}

function classifyPlanetArchetype(rade, bmasse, eqt, inHz) {
  const r = Number.isFinite(rade) ? rade : null;
  const m = Number.isFinite(bmasse) ? bmasse : null;
  const t = Number.isFinite(eqt) ? eqt : null;

  // Estimate radius from mass if missing
  const effR =
    r !== null
      ? r
      : m !== null
        ? m < 2
          ? Math.pow(m, 0.28)
          : m < 10
            ? 1.2 * Math.pow(m, 0.27)
            : m < 100
              ? 2.2 * Math.pow(m / 10, 0.45)
              : 11.0
        : 2.0;

  if (effR >= 6.0 || (m !== null && m >= 55)) {
    if (t !== null && t >= 900) return "Hot Jupiter";
    return "Gas Giant";
  }
  if (effR >= 3.2 || (m !== null && m >= 16)) {
    return "Ice Giant";
  }
  if (effR >= 1.75) {
    return "Sub-Neptune";
  }
  // Terrestrial / Super-Earth regime (R < 1.75 R_earth)
  if (t !== null && t >= 750) {
    return "Lava / Scorched";
  }
  if (t !== null && t <= 180) {
    return "Frozen / Ice World";
  }
  if (inHz || (t !== null && t >= 215 && t <= 325)) {
    return "Ocean / Temperate";
  }
  if (effR >= 1.25) {
    return "Super-Earth";
  }
  return "Terrestrial / Rocky";
}

function slugify(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function computeLogScenePos(raDeg, decDeg, distLy) {
  const ra = (Number.isFinite(raDeg) ? raDeg : 0) * DEG2RAD;
  const dec = (Number.isFinite(decDeg) ? decDeg : 0) * DEG2RAD;
  const d = Math.max(1.5, Number.isFinite(distLy) ? distLy : 450);

  // Smooth log-compressed galactic radius relative to Solar System [265, 6, 155]:
  // 4.24 ly -> ~34 units, 40 ly -> ~88 units, 500 ly -> ~195 units, 5,000 ly -> ~340 units
  const sceneR = 16 + Math.log10(1 + d * 0.42) * 118;
  const cosDec = Math.cos(dec);
  const dx = Math.cos(ra) * cosDec * sceneR;
  const dy = Math.sin(dec) * sceneR * 0.48; // Mild vertical compression to sit naturally inside Milky Way disk
  const dz = Math.sin(ra) * cosDec * sceneR;

  return [
    roundNum(SOLAR_SCENE_POS[0] + dx, 2),
    roundNum(SOLAR_SCENE_POS[1] + dy, 2),
    roundNum(SOLAR_SCENE_POS[2] + dz, 2),
  ];
}

// Keep flagship coordinates & IDs synced seamlessly with outerSpaceCatalog.js (zero duplicates!)
const FLAGSHIP_HOST_MAP = {
  "Proxima Cen": {
    id: "proxima-centauri",
    scenePos: [295, -4, 185],
    planetIds: { "Proxima Cen b": "proxima-b" },
  },
  "TRAPPIST-1": {
    id: "trappist-1",
    scenePos: [335, 14, 125],
    planetIds: {
      "TRAPPIST-1 b": "trappist-1b",
      "TRAPPIST-1 c": "trappist-1c",
      "TRAPPIST-1 d": "trappist-1d",
      "TRAPPIST-1 e": "trappist-1e",
      "TRAPPIST-1 f": "trappist-1f",
      "TRAPPIST-1 g": "trappist-1g",
      "TRAPPIST-1 h": "trappist-1h",
    },
  },
  "Kepler-186": {
    id: "kepler-186",
    scenePos: [365, 32, 195],
    planetIds: { "Kepler-186 f": "kepler-186f" },
  },
  "HD 189733": {
    id: "hd-189733",
    scenePos: [315, -22, 90],
    planetIds: { "HD 189733 b": "hd-189733b" },
  },
};

async function main() {
  console.log("Fetching confirmed NASA Exoplanet Archive (pscomppars) via TAP API...");
  const res = await fetch(TAP_URL, {
    headers: {
      "User-Agent": "PrimeMeridian-AstrophysicsSync/1.0",
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(`NASA TAP API returned HTTP ${res.status}: ${res.statusText}`);
  }

  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("NASA TAP API returned empty dataset.");
  }

  console.log(`Downloaded ${rows.length} confirmed exoplanet records. Grouping by host star...`);

  const hostMap = new Map();

  for (const row of rows) {
    const hostname = String(row.hostname || "").trim();
    const plName = String(row.pl_name || "").trim();
    if (!hostname || !plName) continue;

    let sys = hostMap.get(hostname);
    if (!sys) {
      const distPc =
        row.sy_dist !== null && row.sy_dist !== undefined && Number.isFinite(Number(row.sy_dist))
          ? Number(row.sy_dist)
          : null;
      const distLy = distPc !== null ? roundNum(distPc * PARSEC_TO_LY, 2) : null;
      const ra = roundNum(row.ra, 4);
      const dec = roundNum(row.dec, 4);
      const tempK = estimateStarTempK(row);
      const lum = computeStarLuminosity(row, tempK);

      // Kopparapu et al. (2014) Teff- and Luminosity-scaled Habitable Zone ("Green Belt") in AU
      const tStar = Math.max(2600, Math.min(7200, tempK)) - 5780;
      const evalSeff = (s0, a, b, c, d) =>
        Math.max(0.05, s0 + a * tStar + b * tStar ** 2 + c * tStar ** 3 + d * tStar ** 4);
      const hzInOpt = roundNum(Math.sqrt(lum / evalSeff(1.776, 2.136e-4, 2.533e-8, -1.332e-11, -3.097e-15)), 4);
      const hzInCons = roundNum(Math.sqrt(lum / evalSeff(1.107, 1.332e-4, 1.58e-8, -8.308e-12, -1.931e-15)), 4);
      const hzOutCons = roundNum(Math.sqrt(lum / evalSeff(0.356, 6.171e-5, 1.698e-9, -3.198e-12, -5.575e-16)), 4);
      const hzOutOpt = roundNum(Math.sqrt(lum / evalSeff(0.32, 5.547e-5, 1.526e-9, -2.874e-12, -5.011e-16)), 4);

      const flagship = FLAGSHIP_HOST_MAP[hostname] || null;
      const id = flagship ? flagship.id : `nasa-star-${slugify(hostname)}`;
      const scenePos = flagship
        ? flagship.scenePos
        : computeLogScenePos(ra, dec, distLy);

      sys = {
        id,
        h: hostname, // host name
        fs: flagship ? 1 : 0, // flagship flag
        sn: Math.max(1, Number(row.sy_snum) || 1), // star count
        sp: row.st_spectype ? String(row.st_spectype).trim() : null,
        tk: tempK, // st_teff (K)
        sr: roundNum(row.st_rad, 3), // st_rad (R_sun)
        sm: roundNum(row.st_mass, 3), // st_mass (M_sun)
        sl: roundNum(lum, 5), // linear luminosity (L_sun)
        ra,
        dc: dec,
        ly: distLy,
        p: scenePos, // [x, y, z] in Milky Way frame
        hz: [hzInOpt, hzInCons, hzOutCons, hzOutOpt], // [optIn, consIn, consOut, optOut] AU
        pl: [],
      };
      hostMap.set(hostname, sys);
    }

    // Avoid duplicate planet entries if pscomppars ever repeats a pl_name
    if (sys.pl.some((existing) => existing.n === plName)) continue;

    const flagship = FLAGSHIP_HOST_MAP[hostname] || null;
    const plId =
      flagship?.planetIds?.[plName] || `nasa-pl-${slugify(plName)}`;

    const orbPer = roundNum(row.pl_orbper, 3);
    let sma = roundNum(row.pl_orbsmax, 4);
    // Estimate semi-major axis via Kepler's 3rd Law if missing: a = (P_yr^2 * M_star)^(1/3)
    if (sma === null && orbPer !== null && orbPer > 0) {
      const mStar = sys.sm || 1.0;
      const pYr = orbPer / 365.25;
      sma = roundNum(Math.cbrt(pYr * pYr * mStar), 4);
    }
    const ecc = roundNum(
      row.pl_orbeccen !== null && row.pl_orbeccen !== undefined
        ? Math.max(0, Math.min(0.88, Number(row.pl_orbeccen)))
        : 0,
      3
    );
    const inc = roundNum(row.pl_orbincl, 2);
    const rade = roundNum(row.pl_rade, 2);
    const bmasse = roundNum(row.pl_bmasse, 2);
    let eqt = roundNum(row.pl_eqt, 0);
    // Estimate equilibrium temp if missing: T_eq ~= 278 * L^(1/4) / sqrt(a)
    if (eqt === null && sma !== null && sma > 0) {
      eqt = Math.round((278 * Math.pow(sys.sl, 0.25)) / Math.sqrt(sma));
    }

    const [hzInOpt, , , hzOutOpt] = sys.hz;
    const inHz =
      sma !== null &&
      hzInOpt !== null &&
      hzOutOpt !== null &&
      sma >= hzInOpt &&
      sma <= hzOutOpt;

    const archetype = classifyPlanetArchetype(rade, bmasse, eqt, inHz);

    sys.pl.push({
      id: plId,
      n: plName,
      m: row.discoverymethod ? String(row.discoverymethod).trim() : null,
      y: Number.isFinite(Number(row.disc_year)) ? Number(row.disc_year) : null,
      f: row.disc_facility ? String(row.disc_facility).trim() : null,
      op: orbPer, // days
      a: sma, // AU
      e: ecc, // eccentricity
      i: inc, // inclination deg
      r: rade, // R_earth
      ms: bmasse, // M_earth
      t: eqt, // equilibrium temp K
      at: archetype,
      hz: inHz ? 1 : 0,
    });
  }

  // Sort each system's planets by semi-major axis (innermost -> outermost), and sort systems by distance (nearest first)
  const systems = Array.from(hostMap.values());
  let totalPlanets = 0;
  let hzPlanetCount = 0;
  let multiPlanetSystems = 0;

  for (const sys of systems) {
    sys.pl.sort((a, b) => (a.a ?? 9999) - (b.a ?? 9999));
    totalPlanets += sys.pl.length;
    if (sys.pl.length >= 2) multiPlanetSystems += 1;
    for (const pl of sys.pl) {
      if (pl.hz) hzPlanetCount += 1;
    }
  }

  systems.sort((a, b) => (a.ly ?? 999999) - (b.ly ?? 999999));

  const payload = {
    meta: {
      source: "NASA Exoplanet Archive (pscomppars)",
      syncedAt: new Date().toISOString(),
      systemCount: systems.length,
      planetCount: totalPlanets,
      multiPlanetSystems,
      habitableZonePlanets: hzPlanetCount,
    },
    systems,
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload));

  const sizeMb = (fs.statSync(OUT_PATH).size / (1024 * 1024)).toFixed(2);
  console.log(
    `Saved ${OUT_PATH} (${sizeMb} MB): ${systems.length} host star systems, ${totalPlanets} confirmed exoplanets (${multiPlanetSystems} multi-planet systems, ${hzPlanetCount} Habitable Zone planets).`
  );
}

main().catch((err) => {
  console.error("Failed to sync NASA Exoplanet Archive:", err);
  process.exit(1);
});
