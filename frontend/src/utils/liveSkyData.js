import {
  twoline2satrec,
  propagate,
  gstime,
  eciToEcf,
  ecfToLookAngles,
} from "satellite.js";

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

const API_BASE = (import.meta.env?.VITE_API_BASE_URL || "http://localhost:5000/api/v1").replace(
  /\/$/,
  ""
);

const TLE_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const NOAA_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

const NOAA_KP_URL =
  "https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json";
const NOAA_OVATION_URL =
  "https://services.swpc.noaa.gov/json/ovation_aurora_latest.json";

// Fresh real CelesTrak GP TLEs as graceful offline/rate-limit fallback
const FALLBACK_TLES = [
  {
    catnr: "25544",
    id: "iss",
    name: "ISS (ZARYA)",
    line1: "1 25544U 98067A   26360.66968306  .00005637  00000+0  10664-3 0  9991",
    line2: "2 25544  51.6322  67.3895 0006565 170.3643 189.7473 15.50007816601598",
  },
  {
    catnr: "48274",
    id: "tiangong",
    name: "CSS (TIANGONG)",
    line1: "1 48274U 21035A   26360.88300727  .00007913  00000+0  10106-3 0  9998",
    line2: "2 48274  41.4680 230.9529 0005742 144.7984 215.3234 15.59469632323261",
  },
  {
    catnr: "20580",
    id: "hubble",
    name: "HST (HUBBLE)",
    line1: "1 20580U 90037B   26360.86803429  .00002980  00000+0  84499-4 0  9997",
    line2: "2 20580  28.4712 201.7019 0002337 121.7083 238.3742 15.32696015818147",
  },
];

const SAT_COLORS = {
  iss: "#7dd3fc",
  tiangong: "#fde68a",
  hubble: "#e9d5ff",
};

const SAT_TYPES = {
  iss: "Orbital Space Station · LEO",
  tiangong: "Chinese Space Station · LEO",
  hubble: "Space Telescope · LEO",
};

let cachedTles = null;
let cachedTlesAt = 0;

let cachedNoaa = null;
let cachedNoaaAt = 0;

function clampLat(lat) {
  return Math.max(-89.95, Math.min(89.95, lat));
}

function compileSatRecords(rawList) {
  const compiled = [];
  for (const item of rawList) {
    if (!item?.line1 || !item?.line2) continue;
    try {
      const satrec = twoline2satrec(item.line1, item.line2);
      if (satrec && !satrec.error) {
        compiled.push({
          ...item,
          satrec,
          color: SAT_COLORS[item.id] || "#e2e8f0",
          type: SAT_TYPES[item.id] || "Artificial Satellite",
        });
      }
    } catch {
      // Skip malformed TLE cleanly
    }
  }
  return compiled;
}

/**
 * Fetch and cache (30 min) live TLEs for ISS, Tiangong (CSS), and Hubble (HST).
 * Uses backend proxy (/api/v1/space/tles) to avoid CelesTrak CORS blocks,
 * with graceful fallback to verified TLEs if backend/network is offline.
 */
export async function fetchTrackedSatellites() {
  const now = Date.now();
  if (cachedTles && now - cachedTlesAt < TLE_CACHE_TTL_MS) {
    return cachedTles;
  }

  try {
    const res = await fetch(`${API_BASE}/space/tles`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.satellites) && data.satellites.length > 0) {
        cachedTles = compileSatRecords(data.satellites);
        cachedTlesAt = now;
        return cachedTles;
      }
    }
  } catch {
    // Fall through gracefully to verified fallback TLEs
  }

  cachedTles = compileSatRecords(FALLBACK_TLES);
  cachedTlesAt = now;
  return cachedTles;
}

function computeSatLookAngle(satrec, latDeg, lngDeg, date) {
  const safeLat = clampLat(latDeg);
  const pv = propagate(satrec, date);
  if (!pv || !pv.position || typeof pv.position === "boolean") {
    return null;
  }

  const gmst = gstime(date);
  const observerGd = {
    longitude: lngDeg * DEG2RAD,
    latitude: safeLat * DEG2RAD,
    height: 0.05, // 50m above sea level in km
  };

  const positionEcf = eciToEcf(pv.position, gmst);
  const lookAngles = ecfToLookAngles(observerGd, positionEcf);

  const altDeg = lookAngles.elevation * RAD2DEG;
  const azDeg = ((lookAngles.azimuth * RAD2DEG) % 360 + 360) % 360;
  const rangeKm = lookAngles.rangeSat;

  let speedKms = 7.66;
  if (pv.velocity && typeof pv.velocity !== "boolean") {
    speedKms = Math.hypot(pv.velocity.x, pv.velocity.y, pv.velocity.z);
  }

  if (!Number.isFinite(altDeg) || !Number.isFinite(azDeg)) {
    return null;
  }

  return {
    altDeg,
    azDeg,
    altRad: altDeg * DEG2RAD,
    azRad: azDeg * DEG2RAD,
    rangeKm,
    speedKms,
  };
}

/**
 * Propagate ISS, Tiangong, and Hubble to exact live Altitude, Azimuth, Range & Speed.
 * Computes a smooth dotted trajectory arc (-5 min to +5 min) whenever a station is above the horizon.
 */
export function propagateTrackedSatellites(satellites, lat, lng, date) {
  if (!Array.isArray(satellites) || satellites.length === 0) return [];

  const results = [];
  const baseMs = date.getTime();

  for (const sat of satellites) {
    const look = computeSatLookAngle(sat.satrec, lat, lng, date);
    if (!look) continue;

    let arcPoints = null;
    if (look.altDeg > -2) {
      arcPoints = [];
      // -5 min to +5 min in 30-second steps (21 sample points)
      for (let dtSec = -300; dtSec <= 300; dtSec += 30) {
        const pt = computeSatLookAngle(
          sat.satrec,
          lat,
          lng,
          new Date(baseMs + dtSec * 1000)
        );
        if (pt && pt.altDeg > -4) {
          arcPoints.push({ altRad: pt.altRad, azRad: pt.azRad, altDeg: pt.altDeg });
        }
      }
    }

    results.push({
      id: sat.id,
      catnr: sat.catnr,
      name: sat.name,
      type: sat.type,
      color: sat.color,
      isSatellite: true,
      mag: sat.id === "iss" ? -3.0 : sat.id === "tiangong" ? -1.8 : 1.5,
      altDeg: look.altDeg,
      azDeg: look.azDeg,
      altRad: look.altRad,
      azRad: look.azRad,
      rangeKm: Math.round(look.rangeKm),
      speedKms: Math.round(look.speedKms * 100) / 100,
      isVisible: look.altDeg > 0,
      arcPoints,
    });
  }

  return results;
}

/**
 * Compute ISS pass status: currently overhead, or exact time until next rise above horizon (up to 24h scan).
 */
export function computeIssPassStatus(satellites, lat, lng, startDate) {
  const iss = Array.isArray(satellites)
    ? satellites.find((s) => s.id === "iss")
    : null;
  if (!iss?.satrec) {
    return { status: "none", label: "ISS · BELOW HORIZON" };
  }

  const nowLook = computeSatLookAngle(iss.satrec, lat, lng, startDate);
  if (nowLook && nowLook.altDeg > 0) {
    return {
      status: "overhead",
      altDeg: Math.round(nowLook.altDeg),
      label: `ISS · OVERHEAD NOW (${Math.round(nowLook.altDeg)}° ALT)`,
    };
  }

  // Note: ISS inclination is 51.6°; above ~68° latitude it never rises above the horizon
  if (Math.abs(lat) > 68) {
    return { status: "none", label: "ISS · BELOW HORIZON (51.6° ORBIT)" };
  }

  const baseMs = startDate.getTime();
  // Coarse 2-minute scan up to 24 hours ahead
  for (let min = 2; min <= 1440; min += 2) {
    const t = new Date(baseMs + min * 60 * 1000);
    const look = computeSatLookAngle(iss.satrec, lat, lng, t);
    if (look && look.altDeg > 0) {
      const h = Math.floor(min / 60);
      const m = min % 60;
      const timeStr = h > 0 ? `${h}h ${m}m` : `${m}m`;
      return {
        status: "upcoming",
        minutesUntil: min,
        label: `ISS · NEXT PASS IN ${timeStr}`,
      };
    }
  }

  return { status: "none", label: "ISS · BELOW HORIZON" };
}

/**
 * Fetch and cache (15 min) live NOAA SWPC Kp-index & OVATION auroral oval probability grid.
 */
export async function fetchNoaaSpaceWeather() {
  const now = Date.now();
  if (cachedNoaa && now - cachedNoaaAt < NOAA_CACHE_TTL_MS) {
    return cachedNoaa;
  }

  let kp = 2.0;
  let kpObservedAt = null;
  let ovationGrid = null; // 360 x 181 Uint8Array indexed by lon (0..359) * 181 + (lat + 90)
  let ovationTime = null;

  const [kpRes, ovationRes] = await Promise.allSettled([
    fetch(NOAA_KP_URL),
    fetch(NOAA_OVATION_URL),
  ]);

  if (kpRes.status === "fulfilled" && kpRes.value.ok) {
    try {
      const rows = await kpRes.value.json();
      if (Array.isArray(rows) && rows.length > 0) {
        // Modern NOAA SWPC JSON array of objects: [{ time_tag, kp, observed }]
        let picked = null;
        for (let i = rows.length - 1; i >= 0; i -= 1) {
          const row = rows[i];
          if (row && typeof row === "object" && !Array.isArray(row)) {
            if (row.observed === "observed" || row.observed === "estimated") {
              picked = row;
              break;
            }
          }
        }
        if (!picked) {
          picked = rows[rows.length - 1];
        }
        const rawKp = Array.isArray(picked) ? Number(picked[1]) : Number(picked?.kp);
        if (Number.isFinite(rawKp)) {
          kp = Math.round(rawKp * 10) / 10;
          kpObservedAt = Array.isArray(picked) ? picked[0] : picked?.time_tag || null;
        }
      }
    } catch {
      // Keep default fallback Kp
    }
  }

  if (ovationRes.status === "fulfilled" && ovationRes.value.ok) {
    try {
      const ov = await ovationRes.value.json();
      if (Array.isArray(ov?.coordinates)) {
        const grid = new Uint8Array(360 * 181);
        for (let i = 0; i < ov.coordinates.length; i += 1) {
          const pt = ov.coordinates[i];
          if (!Array.isArray(pt) || pt.length < 3) continue;
          const lonIdx = (((Math.round(pt[0]) % 360) + 360) % 360);
          const latIdx = Math.max(0, Math.min(180, Math.round(pt[1]) + 90));
          const val = Math.max(0, Math.min(100, Math.round(pt[2])));
          grid[lonIdx * 181 + latIdx] = val;
        }
        ovationGrid = grid;
        ovationTime = ov["Observation Time"] || ov["Forecast Time"] || null;
      }
    } catch {
      // Gracefully fall back to Kp-driven geomagnetic oval model
    }
  }

  cachedNoaa = {
    kp,
    kpObservedAt,
    ovationGrid,
    ovationTime,
    fetchedAt: new Date(now).toISOString(),
  };
  cachedNoaaAt = now;
  return cachedNoaa;
}

function sampleOvationGrid(grid, latDeg, lngDeg) {
  if (!grid) return null;
  const lonIdx = (((Math.round(lngDeg) % 360) + 360) % 360);
  const latIdx = Math.max(0, Math.min(180, Math.round(latDeg) + 90));
  return grid[lonIdx * 181 + latIdx];
}

/**
 * Evaluate local aurora probability & sky geometry from live NOAA OVATION grid + Kp-index.
 * Supports Polar cap (North Pole 89.95° N -> distant glowing horizon ring),
 * Auroral Oval (Tromsø, Svalbard, Reykjavik -> sweeping high curtains),
 * and Mid-latitude equatorward horizon glow during geomagnetic storms.
 */
export function computeLocalAuroraProfile(spaceWeather, lat, lng) {
  const safeLat = clampLat(lat);
  const absLat = Math.abs(safeLat);
  const kp = typeof spaceWeather?.kp === "number" ? spaceWeather.kp : 2.0;
  const grid = spaceWeather?.ovationGrid || null;

  // 1. Sample exact overhead & surrounding horizon ring (±14° latitude) from NOAA OVATION grid
  let overheadProb = 0;
  let maxHorizonProb = 0;
  let peakOvalAzDeg = safeLat >= 0 ? 0 : 180; // default poleward

  if (grid) {
    overheadProb = sampleOvationGrid(grid, safeLat, lng) || 0;

    // Sample a ring of points around the observer (~100-300 km altitude aurora is visible up to ~10° away)
    const offsets = [
      { dLat: 6, dLng: 0, az: 0 },
      { dLat: 10, dLng: 0, az: 0 },
      { dLat: -6, dLng: 0, az: 180 },
      { dLat: -10, dLng: 0, az: 180 },
      { dLat: -14, dLng: 0, az: 180 },
      { dLat: 0, dLng: 12, az: 90 },
      { dLat: 0, dLng: -12, az: 270 },
    ];
    for (const off of offsets) {
      const sampleLat = Math.max(-89, Math.min(89, safeLat + off.dLat));
      const p = sampleOvationGrid(grid, sampleLat, lng + off.dLng) || 0;
      if (p > maxHorizonProb) {
        maxHorizonProb = p;
        peakOvalAzDeg = off.az;
      }
    }

    // At the North Pole (~89.95° N), sample the full 70°–76° N auroral oval encircling the horizon
    if (absLat >= 82) {
      const ovalLat = safeLat >= 0 ? 73 - Math.min(kp, 6) * 1.1 : -(73 - Math.min(kp, 6) * 1.1);
      let ringSum = 0;
      let ringMax = 0;
      for (let lon = 0; lon < 360; lon += 30) {
        const p = sampleOvationGrid(grid, ovalLat, lon) || 0;
        ringSum += p;
        if (p > ringMax) ringMax = p;
      }
      maxHorizonProb = Math.max(maxHorizonProb, Math.round(ringMax * 0.85 + (ringSum / 12) * 0.15));
    }
  }

  // 2. Geomagnetic oval baseline boost so high-Arctic / oval locations still reflect real Kp cleanly
  const ovalPeakLat = 71 - Math.min(kp, 8) * 1.8; // ~67° at Kp 2, ~60° at Kp 6
  const distFromOval = Math.abs(absLat - ovalPeakLat);
  const kpModelProb = Math.round(
    Math.max(0, Math.min(95, (18 + kp * 13) * Math.exp(-(distFromOval * distFromOval) / (11 * 11))))
  );

  const probabilityPct = grid
    ? Math.max(overheadProb, Math.round(maxHorizonProb * 0.85), Math.round(kpModelProb * 0.55))
    : kpModelProb;

  // Determine sky curtain geometry mode
  let mode = "none";
  let baseAltDeg = 8;
  let topAltDeg = 34;
  let visible = false;

  if (absLat >= 82) {
    // North / South Pole: wide glowing distant auroral oval wrapping 360° around the outer horizon ring
    mode = "pole";
    visible = probabilityPct >= 5 || kp >= 1.0;
    baseAltDeg = 4;
    topAltDeg = Math.min(46, 18 + kp * 3.8);
  } else if (absLat >= 62 && (probabilityPct >= 8 || kp >= 1.0)) {
    // Inside Auroral Oval (Tromsø, Reykjavik, Svalbard): sweeping curtains arching high across the sky
    mode = "oval";
    visible = true;
    baseAltDeg = 14;
    topAltDeg = Math.min(78, 42 + kp * 5.2 + probabilityPct * 0.25);
  } else if (probabilityPct >= 14 || (absLat >= 50 && kp >= 4.5)) {
    // Equatorward storm visibility: glowing curtains along the poleward horizon
    mode = "horizon";
    visible = true;
    baseAltDeg = 4;
    topAltDeg = Math.min(38, 14 + kp * 3.2);
  }

  const intensity = visible
    ? Math.max(0.24, Math.min(1.0, 0.22 + (probabilityPct / 100) * 0.65 + (kp / 9) * 0.3))
    : 0;

  return {
    kp,
    probabilityPct: Math.max(0, Math.min(100, probabilityPct)),
    visible,
    mode,
    baseAltDeg,
    topAltDeg,
    intensity,
    dominantAzDeg: peakOvalAzDeg,
    ovationTime: spaceWeather?.ovationTime || null,
  };
}
