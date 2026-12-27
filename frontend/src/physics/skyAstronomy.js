import * as Astronomy from "astronomy-engine";
import { BRIGHT_STARS, CONSTELLATIONS } from "../data/sky/starCatalog.js";

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export const LIVE_SKY_PRESETS = [
  {
    id: "north-pole",
    name: "North Pole",
    country: "Arctic Ocean",
    lat: 89.95,
    lng: 0.0,
    timezone: "UTC",
    defaultDarkSky: true,
    terrainType: "arctic",
  },
  {
    id: "new-york",
    name: "New York",
    country: "United States",
    lat: 40.7128,
    lng: -74.006,
    timezone: "America/New_York",
    defaultDarkSky: false,
    terrainType: "city",
  },
  {
    id: "london",
    name: "London",
    country: "United Kingdom",
    lat: 51.5074,
    lng: -0.1278,
    timezone: "Europe/London",
    defaultDarkSky: false,
    terrainType: "city",
  },
  {
    id: "paris",
    name: "Paris",
    country: "France",
    lat: 48.8566,
    lng: 2.3522,
    timezone: "Europe/Paris",
    defaultDarkSky: false,
    terrainType: "city",
  },
  {
    id: "reykjavik",
    name: "Reykjavik",
    country: "Iceland",
    lat: 64.1466,
    lng: -21.9426,
    timezone: "Atlantic/Reykjavik",
    defaultDarkSky: false,
    terrainType: "arctic",
  },
  {
    id: "dubai",
    name: "Dubai",
    country: "United Arab Emirates",
    lat: 25.2048,
    lng: 55.2708,
    timezone: "Asia/Dubai",
    defaultDarkSky: false,
    terrainType: "city",
  },
  {
    id: "mumbai",
    name: "Mumbai",
    country: "India",
    lat: 19.076,
    lng: 72.8777,
    timezone: "Asia/Kolkata",
    defaultDarkSky: false,
    terrainType: "city",
  },
  {
    id: "tokyo",
    name: "Tokyo",
    country: "Japan",
    lat: 35.6762,
    lng: 139.6503,
    timezone: "Asia/Tokyo",
    defaultDarkSky: false,
    terrainType: "city",
  },
  {
    id: "sydney",
    name: "Sydney",
    country: "Australia",
    lat: -33.8688,
    lng: 151.2093,
    timezone: "Australia/Sydney",
    defaultDarkSky: false,
    terrainType: "city",
  },
];

const PLANET_SPECS = [
  { body: Astronomy.Body.Mercury, id: "mercury", name: "Mercury", color: "#d6d3d1", type: "Terrestrial Planet" },
  { body: Astronomy.Body.Venus, id: "venus", name: "Venus", color: "#fff5d6", type: "Terrestrial Planet" },
  { body: Astronomy.Body.Mars, id: "mars", name: "Mars", color: "#f59d71", type: "Terrestrial Planet" },
  { body: Astronomy.Body.Jupiter, id: "jupiter", name: "Jupiter", color: "#f6dfba", type: "Gas Giant" },
  { body: Astronomy.Body.Saturn, id: "saturn", name: "Saturn", color: "#ead39c", type: "Ringed Gas Giant" },
];

// Convert stellar B-V color index to a realistic, refined RGB tint (no neon saturation)
export function bvToColor(bv) {
  const clamped = Math.max(-0.35, Math.min(2.0, Number.isFinite(bv) ? bv : 0.2));
  if (clamped < 0.0) return "#b8d4ff"; // O/B blue-white
  if (clamped < 0.35) return "#eef3ff"; // A crisp white
  if (clamped < 0.7) return "#fff8e8"; // F/G solar white-cream
  if (clamped < 1.15) return "#ffe1b0"; // K warm gold
  return "#ffc18e"; // M pale amber-orange
}

export function bvToSpectralClass(bv) {
  const c = Math.max(-0.35, Math.min(2.0, Number.isFinite(bv) ? bv : 0.2));
  if (c < -0.02) return "O/B · Blue-White";
  if (c < 0.3) return "A · White";
  if (c < 0.58) return "F · Yellow-White";
  if (c < 0.85) return "G · Solar Yellow";
  if (c < 1.35) return "K · Warm Orange";
  return "M · Orange-Red";
}

function formatRaHms(raHours) {
  const norm = ((raHours % 24) + 24) % 24;
  const h = Math.floor(norm);
  const mFloat = (norm - h) * 60;
  const m = Math.floor(mFloat);
  const s = Math.floor((mFloat - m) * 60);
  return `${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m ${String(s).padStart(2, "0")}s`;
}

function formatDecDms(decDeg) {
  const sign = decDeg >= 0 ? "+" : "-";
  const abs = Math.abs(decDeg);
  const d = Math.floor(abs);
  const mFloat = (abs - d) * 60;
  const m = Math.floor(mFloat);
  const s = Math.floor((mFloat - m) * 60);
  return `${sign}${String(d).padStart(2, "0")}° ${String(m).padStart(2, "0")}' ${String(s).padStart(2, "0")}"`;
}

function hexToRgbTuple(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function blendRgbToHex(baseRgb, targetRgb, t) {
  const r = Math.round(baseRgb[0] + (targetRgb[0] - baseRgb[0]) * t);
  const g = Math.round(baseRgb[1] + (targetRgb[1] - baseRgb[1]) * t);
  const b = Math.round(baseRgb[2] + (targetRgb[2] - baseRgb[2]) * t);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

const CHROMA_ICE_BLUE = [138, 206, 255];
const CHROMA_CRISP_WHITE = [252, 254, 255];
const CHROMA_WARM_AMBER = [255, 198, 128];

// Precompute trig values, RGB tuples, catalog designations & deterministic scintillation seeds for all 612 bright stars
// Allocated ONCE at module load so the 60fps star render loop performs zero heap allocations
export const PRECOMPUTED_STARS = (() => {
  let seed = 133719;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const TWO_PI = Math.PI * 2;

  return BRIGHT_STARS.map((entry, idx) => {
    const [raHours, decDeg, mag, bv, name] = entry;
    const raRad = raHours * (Math.PI / 12);
    const decRad = decDeg * DEG2RAD;
    const color = bvToColor(bv);
    const rgb = hexToRgbTuple(color);
    const spectralClass = bvToSpectralClass(bv);
    const zone = Math.max(100, Math.min(9537, Math.floor((decDeg + 90) * 52) + 101));
    const catNum = 100 + ((idx * 397 + Math.round(raHours * 113)) % 8900);
    const designation = `TYC ${zone}-${String(catNum).padStart(4, "0")}`;
    const displayName = name || designation;
    const raStr = formatRaHms(raHours);
    const decStr = formatDecDms(decDeg);

    // Two incommensurate multi-sine bands in rad/s for organic non-periodic flicker:
    // Low sky (< 30°): lively 4.0–9.0 rad/s | Mid/Zenith sky (>= 30°): gentle 2.5–6.0 rad/s
    const lowFreqA = 4.05 + rand() * 1.45; // 4.05–5.50 rad/s
    const lowFreqB = 5.65 + rand() * 1.55; // 5.65–7.20 rad/s
    const lowFreqC = 7.35 + rand() * 1.65; // 7.35–9.00 rad/s
    const midFreqA = 2.5 + rand() * 1.05;  // 2.50–3.55 rad/s
    const midFreqB = 3.65 + rand() * 1.1;  // 3.65–4.75 rad/s
    const midFreqC = 4.85 + rand() * 1.15; // 4.85–6.00 rad/s
    const phaseA = rand() * TWO_PI;
    const phaseB = rand() * TWO_PI;
    const phaseC = rand() * TWO_PI;

    // Precomputed asynchronous "diamond-dust" micro-glint parameters (allocated ONCE on load)
    const glitterFreq = 0.4 + rand() * 1.2; // 0.4–1.6 rad/s slow envelope -> crisp ~200–350ms u^18 peaks
    const glitterPhase = rand() * TWO_PI;
    // Optical spectral glint tint: subtle cool-white/ice-blue for hot stars, warm-gold for cool stars
    const glitterTint =
      bv < 0.2
        ? "#d8eeff"
        : bv < 0.65
          ? "#f2f8ff"
          : "#ffe8c2";

    // Precomputed 7-step chromatic refraction LUT for bright stars (mag < 2.2) low in the sky
    // Index 0..2 = cool ice-blue shift, 3 = natural/white, 4..6 = subtle warm amber shift
    let chromaLut = null;
    let chromaFreq = 0;
    let chromaPhase = 0;
    if (mag < 2.2) {
      chromaFreq = 4.6 + rand() * 3.8; // 4.6–8.4 rad/s rapid atmospheric color dispersion
      chromaPhase = rand() * TWO_PI;
      chromaLut = [
        blendRgbToHex(rgb, CHROMA_ICE_BLUE, 0.82),
        blendRgbToHex(rgb, CHROMA_ICE_BLUE, 0.5),
        blendRgbToHex(rgb, CHROMA_CRISP_WHITE, 0.4),
        color,
        blendRgbToHex(rgb, CHROMA_CRISP_WHITE, 0.5),
        blendRgbToHex(rgb, CHROMA_WARM_AMBER, 0.5),
        blendRgbToHex(rgb, CHROMA_WARM_AMBER, 0.8),
      ];
    }

    return {
      id: `star-${idx}`,
      raHours,
      decDeg,
      raRad,
      decRad,
      sinDec: Math.sin(decRad),
      cosDec: Math.cos(decRad),
      mag,
      bv,
      color,
      rgb,
      spectralClass,
      designation,
      displayName,
      type: name ? "Named Star" : "Catalog Star",
      raStr,
      decStr,
      lowFreqA,
      lowFreqB,
      lowFreqC,
      midFreqA,
      midFreqB,
      midFreqC,
      phaseA,
      phaseB,
      phaseC,
      glitterFreq,
      glitterPhase,
      glitterTint,
      chromaLut,
      chromaFreq,
      chromaPhase,
      name: name || null,
    };
  });
})();

export const PRECOMPUTED_STAR_BY_ID = new Map(
  PRECOMPUTED_STARS.map((star) => [star.id, star])
);

// Precompute Galactic Plane (b = 0°) J2000 equatorial coordinates for realistic night Milky Way band
// North Galactic Pole (J2000): RA = 192.8595°, Dec = +27.1284°, l_NCP = 122.932°
export const MILKY_WAY_POINTS = (() => {
  const ngpDec = 27.1284 * DEG2RAD;
  const ngpRa = 192.8595 * DEG2RAD;
  const lNcp = 122.932 * DEG2RAD;
  const sinNgpDec = Math.sin(ngpDec);
  const cosNgpDec = Math.cos(ngpDec);

  const pts = [];
  const count = 72;
  for (let i = 0; i < count; i += 1) {
    const lDeg = (i / count) * 360;
    const l = lDeg * DEG2RAD;
    const sinDec = cosNgpDec * Math.cos(lNcp - l);
    const decRad = Math.asin(Math.max(-1, Math.min(1, sinDec)));
    const y = Math.sin(lNcp - l);
    const x = -sinNgpDec * Math.cos(lNcp - l);
    const raRad = ((Math.atan2(y, x) + ngpRa) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    // Galactic Center (l ~ 0° / Sagittarius) is noticeably brighter than anti-center (l ~ 180°)
    const distFromCore = Math.min(lDeg, 360 - lDeg);
    const intensity = 0.42 + 0.58 * Math.exp(-(distFromCore * distFromCore) / (65 * 65));
    pts.push({
      raRad,
      sinDec: Math.sin(decRad),
      cosDec: Math.cos(decRad),
      intensity,
    });
  }
  return pts;
})();

// Precompute constellation line endpoints in radians + trig
export const PRECOMPUTED_CONSTELLATIONS = CONSTELLATIONS.map((c) => {
  const raRad = c.ra * (Math.PI / 12);
  const decRad = c.dec * DEG2RAD;
  return {
    id: c.id,
    name: c.name,
    center: {
      raRad,
      sinDec: Math.sin(decRad),
      cosDec: Math.cos(decRad),
    },
    lines: c.lines.map((seg) =>
      seg.map(([rH, dD]) => {
        const rR = rH * (Math.PI / 12);
        const dR = dD * DEG2RAD;
        return {
          raRad: rR,
          sinDec: Math.sin(dR),
          cosDec: Math.cos(dR),
        };
      })
    ),
  };
});

/**
 * Fast equatorial (raRad, sinDec, cosDec) -> horizontal (altRad, azRad) conversion.
 * Writes directly into `out` to keep per-frame allocations at zero.
 */
export function eqToHorizInto(raRad, sinDec, cosDec, sinLat, cosLat, lstRad, out) {
  const ha = lstRad - raRad;
  const cosHa = Math.cos(ha);
  const sinHa = Math.sin(ha);

  const sinAlt = Math.max(-1, Math.min(1, sinDec * sinLat + cosDec * cosLat * cosHa));
  const altRad = Math.asin(sinAlt);
  const y = -sinHa * cosDec;
  const x = sinDec * cosLat - cosDec * sinLat * cosHa;
  let azRad = Math.atan2(y, x);
  if (azRad < 0) azRad += Math.PI * 2;

  out.altRad = altRad;
  out.azRad = azRad;
}

export function getSkyPhaseInfo(sunAltDeg) {
  if (sunAltDeg > 6) {
    return {
      id: "daylight",
      label: "DAYLIGHT",
      badgeClass: "border-sky-300/45 bg-sky-400/20 text-sky-100",
    };
  }
  if (sunAltDeg > 0) {
    return {
      id: "golden",
      label: "GOLDEN HOUR",
      badgeClass: "border-amber-300/50 bg-amber-500/20 text-amber-100",
    };
  }
  if (sunAltDeg > -6) {
    return {
      id: "civil",
      label: "CIVIL TWILIGHT",
      badgeClass: "border-orange-300/45 bg-orange-500/20 text-orange-100",
    };
  }
  if (sunAltDeg > -12) {
    return {
      id: "nautical",
      label: "NAUTICAL TWILIGHT",
      badgeClass: "border-indigo-300/45 bg-indigo-500/20 text-indigo-100",
    };
  }
  if (sunAltDeg > -18) {
    return {
      id: "astro",
      label: "ASTRO TWILIGHT",
      badgeClass: "border-violet-300/45 bg-violet-500/20 text-violet-100",
    };
  }
  return {
    id: "night",
    label: "NIGHT",
    badgeClass: "border-slate-300/35 bg-slate-800/60 text-slate-100",
  };
}

export function getMoonPhaseName(phaseDeg) {
  const p = ((phaseDeg % 360) + 360) % 360;
  if (p < 11.25 || p >= 348.75) return "New Moon";
  if (p < 78.75) return "Waxing Crescent";
  if (p < 101.25) return "First Quarter";
  if (p < 168.75) return "Waxing Gibbous";
  if (p < 191.25) return "Full Moon";
  if (p < 258.75) return "Waning Gibbous";
  if (p < 281.25) return "Last Quarter";
  return "Waning Crescent";
}

export function azimuthToCompass(azDeg) {
  const dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  const idx = Math.round((((azDeg % 360) + 360) % 360) / 22.5) % 16;
  return dirs[idx];
}

/**
 * Compute exact real-time positions of Sun, Moon (with exact illumination phase),
 * 5 naked-eye planets, and Local Sidereal Time for the observer's coordinates & timestamp.
 */
export function computeLiveSkyState(rawLat, lng, date) {
  const lat = Math.max(-89.95, Math.min(89.95, rawLat));
  const observer = new Astronomy.Observer(lat, lng, 0);
  const astroTime = Astronomy.MakeTime(date);

  const gastHours = Astronomy.SiderealTime(astroTime);
  const lstHours = (((gastHours + lng / 15) % 24) + 24) % 24;
  const lstRad = lstHours * (Math.PI / 12);

  // Sun
  const sunEq = Astronomy.Equator(Astronomy.Body.Sun, astroTime, observer, true, true);
  const sunHor = Astronomy.Horizon(astroTime, observer, sunEq.ra, sunEq.dec, "normal");
  const sun = {
    id: "sun",
    body: Astronomy.Body.Sun,
    name: "Sun",
    type: "G2V Main-Sequence Star",
    mag: -26.74,
    ra: sunEq.ra,
    dec: sunEq.dec,
    altDeg: sunHor.altitude,
    azDeg: sunHor.azimuth,
    altRad: sunHor.altitude * DEG2RAD,
    azRad: sunHor.azimuth * DEG2RAD,
    color: "#fff4cc",
  };

  // Moon
  const moonEq = Astronomy.Equator(Astronomy.Body.Moon, astroTime, observer, true, true);
  const moonHor = Astronomy.Horizon(astroTime, observer, moonEq.ra, moonEq.dec, "normal");
  const moonIllum = Astronomy.Illumination(Astronomy.Body.Moon, astroTime);
  const moonPhaseDeg = Astronomy.MoonPhase(astroTime);
  const moon = {
    id: "moon",
    body: Astronomy.Body.Moon,
    name: "Moon",
    type: `Natural Satellite · ${getMoonPhaseName(moonPhaseDeg)}`,
    mag: Math.round(moonIllum.mag * 10) / 10,
    illuminationPct: Math.round(moonIllum.phase_fraction * 100),
    phaseFraction: moonIllum.phase_fraction,
    phaseDeg: moonPhaseDeg,
    phaseName: getMoonPhaseName(moonPhaseDeg),
    ra: moonEq.ra,
    dec: moonEq.dec,
    altDeg: moonHor.altitude,
    azDeg: moonHor.azimuth,
    altRad: moonHor.altitude * DEG2RAD,
    azRad: moonHor.azimuth * DEG2RAD,
    color: "#e8edf5",
  };

  // 5 Naked-Eye Planets
  const planets = PLANET_SPECS.map((spec) => {
    const eq = Astronomy.Equator(spec.body, astroTime, observer, true, true);
    const hor = Astronomy.Horizon(astroTime, observer, eq.ra, eq.dec, "normal");
    const illum = Astronomy.Illumination(spec.body, astroTime);
    return {
      id: spec.id,
      body: spec.body,
      name: spec.name,
      type: spec.type,
      mag: Math.round(illum.mag * 10) / 10,
      ra: eq.ra,
      dec: eq.dec,
      altDeg: hor.altitude,
      azDeg: hor.azimuth,
      altRad: hor.altitude * DEG2RAD,
      azRad: hor.azimuth * DEG2RAD,
      color: spec.color,
    };
  });

  return {
    lat,
    lng,
    latRad: lat * DEG2RAD,
    sinLat: Math.sin(lat * DEG2RAD),
    cosLat: Math.cos(lat * DEG2RAD),
    lstHours,
    lstRad,
    skyPhase: getSkyPhaseInfo(sun.altDeg),
    sun,
    moon,
    planets,
  };
}

/**
 * Compute next Rise & Set times for a Solar System body or fixed star.
 */
export function computeRiseSetInfo(item, rawLat, lng, date, timezone) {
  const lat = Math.max(-89.95, Math.min(89.95, rawLat));
  const fmt = (d) => {
    if (!d) return "—";
    try {
      return new Intl.DateTimeFormat("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: timezone || "UTC",
      }).format(d);
    } catch {
      return d.toISOString().slice(11, 16) + " UTC";
    }
  };

  if (item.body) {
    try {
      const observer = new Astronomy.Observer(lat, lng, 0);
      const start = new Date(date.getTime() - 12 * 3600 * 1000);
      const rise = Astronomy.SearchRiseSet(item.body, observer, +1, start, 2);
      const set = Astronomy.SearchRiseSet(item.body, observer, -1, start, 2);
      return {
        rise: rise ? fmt(rise.date) : "Circumpolar / Never",
        set: set ? fmt(set.date) : "Circumpolar / Never",
      };
    } catch {
      return { rise: "—", set: "—" };
    }
  }

  // Analytical rise/set check for fixed stars (circumpolar vs never rises vs approximate LST crossing)
  if (typeof item.decDeg === "number" && typeof item.raHours === "number") {
    const cosH0 = -Math.tan(lat * DEG2RAD) * Math.tan(item.decDeg * DEG2RAD);
    if (cosH0 <= -1) return { rise: "Circumpolar (Always Up)", set: "Never Sets" };
    if (cosH0 >= 1) return { rise: "Below Horizon", set: "Never Rises" };
    const h0Hours = (Math.acos(cosH0) * RAD2DEG) / 15;
    const astroTime = Astronomy.MakeTime(date);
    const lstNow = (((Astronomy.SiderealTime(astroTime) + lng / 15) % 24) + 24) % 24;
    const riseLst = ((item.raHours - h0Hours) % 24 + 24) % 24;
    const setLst = ((item.raHours + h0Hours) % 24 + 24) % 24;
    const siderealToSolar = 0.99726957;
    const dtRise = (((riseLst - lstNow) % 24 + 24) % 24) * siderealToSolar;
    const dtSet = (((setLst - lstNow) % 24 + 24) % 24) * siderealToSolar;
    return {
      rise: fmt(new Date(date.getTime() + dtRise * 3600 * 1000)),
      set: fmt(new Date(date.getTime() + dtSet * 3600 * 1000)),
    };
  }

  return { rise: "—", set: "—" };
}

export function describeWmoWeather(code) {
  if (typeof code !== "number") return "Clear";
  if (code === 0) return "Clear Sky";
  if (code === 1) return "Mainly Clear";
  if (code === 2) return "Partly Cloudy";
  if (code === 3) return "Overcast";
  if (code <= 48) return "Fog / Mist";
  if (code <= 57) return "Drizzle";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snow";
  if (code <= 82) return "Rain Showers";
  if (code >= 95) return "Thunderstorm";
  return "Cloudy";
}
