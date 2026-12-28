/**
 * Prime Meridian — Shared Scientifically Accurate Keplerian Orbital Mechanics Engine
 *
 * Reused identically across:
 *   - `/solar-system` (full interactive Solar System)
 *   - Outer Space mini Solar System (`solMiniSystem.js`)
 *   - Outer Space exoplanet star systems (flagship + 4,877 NASA Exoplanet Archive systems)
 *
 * Implements:
 *   - Kepler's Third Law: T_years = sqrt(a^3 / M_star)
 *   - Kepler's Second Law: M = E - e*sin(E) solved via Newton-Raphson -> true anomaly nu & r(E)
 *   - Vis-Viva equation: v = sqrt(mu * (2/r - 1/a)) in real SI units (km/s)
 *   - Standard 3D ecliptic orbital elements (i, Omega, omega) -> Three.js Y-up right-handed frame
 *     (X = xEc, Y = zEc, Z = -yEc) with true prograde CCW motion viewed from +Y.
 *   - Exact radial compression `mapAU(rAU)` applied identically to planet positions & orbit curves.
 */

export const TWO_PI = Math.PI * 2;
export const DEG2RAD = Math.PI / 180;

export const AU_METERS = 149_597_870_700; // IAU 2012 exact (m)
export const AU_KM = 149_597_870.7;
export const MU_SUN_M3_S2 = 1.32712440018e20; // GM_sun (m^3 / s^2)
export const SIDEREAL_YEAR_DAYS = 365.256363;
export const J2000_JD = 2451545.0; // 2000-01-01T12:00:00Z

export function wrap2Pi(rad) {
  const m = rad % TWO_PI;
  return m < 0 ? m + TWO_PI : m;
}

export function dateToJulianDate(date = new Date()) {
  const ms = date instanceof Date ? date.getTime() : Number(date);
  if (!Number.isFinite(ms)) return J2000_JD;
  return ms / 86400000 + 2440587.5;
}

/**
 * Exact current UTC Julian Date down to sub-second precision (never stripped to midnight).
 */
export function getLiveJD() {
  return Date.now() / 86400000 + 2440587.5;
}

export function julianDateToDate(jd) {
  const safeJd = Number.isFinite(jd) ? jd : J2000_JD;
  return new Date((safeJd - 2440587.5) * 86400000);
}

/**
 * Kepler's Third Law: T_years = sqrt(a_AU^3 / M_star_solar).
 * Returns exact orbital period in Julian/sidereal days.
 */
export function computeKeplerPeriodDays(aAU, hostMassSolar = 1.0) {
  const safeA = Math.max(1e-4, Number(aAU) || 1.0);
  const safeM = Math.max(0.01, Number(hostMassSolar) || 1.0);
  const tYears = Math.sqrt((safeA * safeA * safeA) / safeM);
  return tYears * SIDEREAL_YEAR_DAYS;
}

/**
 * Solve Kepler's equation M = E - e * sin(E) via Newton-Raphson.
 * Handles eccentricities safely across [0, 0.98] with residual < 1e-12 and zero NaN.
 */
export function solveKeplerNewton(M, e) {
  const ecc = Math.min(Math.max(Number(e) || 0, 0), 0.98);
  const m = wrap2Pi(Number.isFinite(M) ? M : 0);
  if (ecc < 1e-12) return m;

  let E = ecc > 0.8 ? Math.PI : m;
  for (let i = 0; i < 10; i += 1) {
    const f = E - ecc * Math.sin(E) - m;
    const fp = 1 - ecc * Math.cos(E);
    const dE = f / Math.max(1e-12, fp);
    E -= dE;
    if (Math.abs(dE) < 1e-12) break;
  }
  return E;
}

/**
 * Vis-Viva instantaneous orbital speed in real km/s from physical r (AU), a (AU), and M_star (M_sun).
 */
export function computeVisVivaKms(rAU, aAU, hostMassSolar = 1.0) {
  const safeR = Math.max(1e-6, Number(rAU) || 1.0);
  const safeA = Math.max(1e-6, Number(aAU) || 1.0);
  const safeM = Math.max(0.01, Number(hostMassSolar) || 1.0);
  const mu = MU_SUN_M3_S2 * safeM;
  const rMeters = safeR * AU_METERS;
  const aMeters = safeA * AU_METERS;
  const v2 = mu * Math.max(0, 2 / rMeters - 1 / aMeters);
  return Math.sqrt(v2) / 1000;
}

/**
 * Convert orbital polar coordinates (rAU, true anomaly nu) and 3D orientation angles (radians)
 * into heliocentric/astrocentric ecliptic coordinates and Three.js Y-up right-handed coordinates:
 *   X = xEc, Y = zEc, Z = -yEc (prograde CCW when looking down from +Y).
 * Applies monotonic radial compression `mapAU(rAU)` strictly radially.
 */
export function evalOrbitFromTrueAnomalyInto(
  rAU,
  nu,
  incRad,
  raanRad,
  argPeriRad,
  mapAU,
  out
) {
  const u = argPeriRad + nu;
  const cosO = Math.cos(raanRad);
  const sinO = Math.sin(raanRad);
  const cosU = Math.cos(u);
  const sinU = Math.sin(u);
  const cosI = Math.cos(incRad);
  const sinI = Math.sin(incRad);

  // Standard ecliptic coordinates (AU)
  const xEc = rAU * (cosO * cosU - sinO * sinU * cosI);
  const yEc = rAU * (sinO * cosU + cosO * sinU * cosI);
  const zEc = rAU * (sinU * sinI);

  // Three.js Y-up right-handed frame (prograde orbits move CCW from +Y North Ecliptic Pole)
  const xAu = xEc;
  const yAu = zEc;
  const zAu = -yEc;

  const rScene = typeof mapAU === "function" ? mapAU(rAU) : rAU;
  const scale = rAU > 1e-12 ? rScene / rAU : 0;

  out.xAu = xAu;
  out.yAu = yAu;
  out.zAu = zAu;
  out.rAU = rAU;
  out.rScene = rScene;
  out.sx = xAu * scale;
  out.sy = yAu * scale;
  out.sz = zAu * scale;
  out.nu = wrap2Pi(nu);
  return out;
}

/**
 * Zero-allocation hot-path Keplerian evaluator at simulation Julian Date `simJD`.
 * Writes full physical + compressed Three.js coordinates directly into caller-owned `out`.
 *
 * `el` fields:
 *   aAU (or a), e, incDeg, raanDeg, argPeriDeg,
 *   meanAnomaly0Deg (or M0Rad), epochJD (defaults J2000_JD),
 *   periodDays (optional; falls back to Kepler's 3rd Law),
 *   hostMassSolar (defaults 1.0)
 */
export function evalKeplerOrbitInto(el, simJD, mapAU, out) {
  const aAU = Math.max(1e-4, Number(el.aAU ?? el.a) || 1.0);
  const ecc = Math.min(Math.max(Number(el.e) || 0, 0), 0.98);
  const hostMass = Math.max(0.01, Number(el.hostMassSolar) || 1.0);
  const periodDays =
    Number.isFinite(el.periodDays) && el.periodDays > 0
      ? el.periodDays
      : computeKeplerPeriodDays(aAU, hostMass);

  const epochJD = Number.isFinite(el.epochJD) ? el.epochJD : J2000_JD;
  const M0 = Number.isFinite(el.M0Rad)
    ? el.M0Rad
    : (Number(el.meanAnomaly0Deg) || 0) * DEG2RAD;

  const M = wrap2Pi(M0 + (TWO_PI / periodDays) * (simJD - epochJD));
  const E = solveKeplerNewton(M, ecc);
  const nu =
    2 *
    Math.atan2(
      Math.sqrt(1 + ecc) * Math.sin(E * 0.5),
      Math.sqrt(1 - ecc) * Math.cos(E * 0.5)
    );
  const rAU = aAU * (1 - ecc * Math.cos(E));

  const incRad = Number.isFinite(el.incRad) ? el.incRad : (Number(el.incDeg) || 0) * DEG2RAD;
  const raanRad = Number.isFinite(el.raanRad) ? el.raanRad : (Number(el.raanDeg) || 0) * DEG2RAD;
  const argPeriRad = Number.isFinite(el.argPeriRad)
    ? el.argPeriRad
    : (Number(el.argPeriDeg) || 0) * DEG2RAD;

  evalOrbitFromTrueAnomalyInto(rAU, nu, incRad, raanRad, argPeriRad, mapAU, out);
  out.M = M;
  out.E = E;
  out.velocityKms = computeVisVivaKms(rAU, aAU, hostMass);
  return out;
}

/**
 * Sample an orbit ellipse curve strictly aligned with `evalKeplerOrbitInto` + `mapAU`.
 * Returns `{ positions: Float32Array, nuAngles: Float32Array, count }` (closed loop with `segments + 1` vertices).
 */
export function sampleKeplerOrbitCurve(el, mapAU, segments = 180) {
  const aAU = Math.max(1e-4, Number(el.aAU ?? el.a) || 1.0);
  const ecc = Math.min(Math.max(Number(el.e) || 0, 0), 0.98);
  const incRad = Number.isFinite(el.incRad) ? el.incRad : (Number(el.incDeg) || 0) * DEG2RAD;
  const raanRad = Number.isFinite(el.raanRad) ? el.raanRad : (Number(el.raanDeg) || 0) * DEG2RAD;
  const argPeriRad = Number.isFinite(el.argPeriRad)
    ? el.argPeriRad
    : (Number(el.argPeriDeg) || 0) * DEG2RAD;

  const count = segments + 1;
  const positions = new Float32Array(count * 3);
  const nuAngles = new Float32Array(count);
  const tmp = {};

  for (let i = 0; i <= segments; i += 1) {
    // Sample evenly in eccentric anomaly E so high-eccentricity curves stay crisp near perihelion & aphelion
    const E = (i / segments) * TWO_PI;
    const nu =
      2 *
      Math.atan2(
        Math.sqrt(1 + ecc) * Math.sin(E * 0.5),
        Math.sqrt(1 - ecc) * Math.cos(E * 0.5)
      );
    const rAU = aAU * (1 - ecc * Math.cos(E));
    evalOrbitFromTrueAnomalyInto(rAU, nu, incRad, raanRad, argPeriRad, mapAU, tmp);
    positions[i * 3] = tmp.sx;
    positions[i * 3 + 1] = tmp.sy;
    positions[i * 3 + 2] = tmp.sz;
    nuAngles[i] = tmp.nu;
  }

  return { positions, nuAngles, count };
}

/**
 * Compute comfortable normalized exoplanet simulation rate (days per real second)
 * from a star system's shortest planetary period so innermost planets orbit cleanly
 * in ~9-12 seconds while outer siblings obey exact Keplerian period ratios.
 */
export function computeExoSystemDaysPerSec(planets) {
  let shortest = Infinity;
  if (Array.isArray(planets)) {
    for (let i = 0; i < planets.length; i += 1) {
      const p = planets[i];
      const pd =
        Number.isFinite(p.orbitalPeriodDays) && p.orbitalPeriodDays > 0
          ? p.orbitalPeriodDays
          : Number.isFinite(p.periodDays) && p.periodDays > 0
            ? p.periodDays
            : Number.isFinite(p.semiMajorAxisAu) && p.semiMajorAxisAu > 0
              ? computeKeplerPeriodDays(p.semiMajorAxisAu, p.hostMassSolar || 1)
              : Infinity;
      if (pd < shortest) shortest = pd;
    }
  }
  if (!Number.isFinite(shortest) || shortest <= 0) return 1.5;
  // Innermost planet completes 1 full orbit in ~10 seconds (0.10 * shortestPeriodDays per real second)
  return shortest * 0.1;
}

/**
 * NASA / JPL J2000 (JD 2451545.0) Heliocentric Ecliptic Orbital Elements for all
 * Solar System planets & dwarf planets. Shared identically between `/solar-system`
 * and Outer Space's embedded mini Solar System so planetary alignments match 1:1.
 *
 * meanAnomaly0Deg = L0 - varpi (wrapped to [0, 360)) at J2000.0
 */
export const SOLAR_SYSTEM_ELEMENTS = Object.freeze({
  mercury: Object.freeze({
    id: "mercury",
    name: "Mercury",
    aAU: 0.38709893,
    e: 0.20563069,
    incDeg: 7.00487,
    raanDeg: 48.33167,
    argPeriDeg: 29.12478,
    meanAnomaly0Deg: 174.7948,
    periodDays: 87.9691,
    epochJD: J2000_JD,
    hostMassSolar: 1.0,
    obliquityDeg: 0.034,
    spinSign: 1,
    siderealPeriodSec: 5067014.4, // 58.646 d
    spinRateVisual: 0.04,
  }),
  venus: Object.freeze({
    id: "venus",
    name: "Venus",
    aAU: 0.72333199,
    e: 0.00677323,
    incDeg: 3.39471,
    raanDeg: 76.68069,
    argPeriDeg: 54.85229,
    meanAnomaly0Deg: 50.4467,
    periodDays: 224.7008,
    epochJD: J2000_JD,
    hostMassSolar: 1.0,
    obliquityDeg: 177.36, // Retrograde axial tilt
    spinSign: -1,
    siderealPeriodSec: -20996798.4, // -243.0185 d (retrograde)
    spinRateVisual: -0.025,
  }),
  earth: Object.freeze({
    id: "earth",
    name: "Earth",
    aAU: 1.00000011,
    e: 0.01671022,
    incDeg: 0.00005,
    raanDeg: -11.26064,
    argPeriDeg: 114.20783,
    meanAnomaly0Deg: 357.51716,
    periodDays: 365.25636,
    epochJD: J2000_JD,
    hostMassSolar: 1.0,
    obliquityDeg: 23.439,
    spinSign: 1,
    siderealPeriodSec: 86164.0905, // 23h 56m 4.09s sidereal day
    spinRateVisual: 0.22,
  }),
  mars: Object.freeze({
    id: "mars",
    name: "Mars",
    aAU: 1.52366231,
    e: 0.09341233,
    incDeg: 1.85061,
    raanDeg: 49.57854,
    argPeriDeg: 286.4623,
    meanAnomaly0Deg: 19.41248,
    periodDays: 686.97959,
    epochJD: J2000_JD,
    hostMassSolar: 1.0,
    obliquityDeg: 25.19,
    spinSign: 1,
    siderealPeriodSec: 88642.68, // 24h 37m 22.7s
    spinRateVisual: 0.21,
  }),
  ceres: Object.freeze({
    id: "ceres",
    name: "Ceres",
    aAU: 2.7675,
    e: 0.075823,
    incDeg: 10.593,
    raanDeg: 80.3055,
    argPeriDeg: 73.5976,
    meanAnomaly0Deg: 77.372,
    periodDays: 1681.63,
    epochJD: J2000_JD,
    hostMassSolar: 1.0,
    obliquityDeg: 4.0,
    spinSign: 1,
    siderealPeriodSec: 32667.0, // 9.074 h
    spinRateVisual: 0.32,
  }),
  jupiter: Object.freeze({
    id: "jupiter",
    name: "Jupiter",
    aAU: 5.20336301,
    e: 0.04839266,
    incDeg: 1.3053,
    raanDeg: 100.55615,
    argPeriDeg: 274.1977,
    meanAnomaly0Deg: 19.65053,
    periodDays: 4332.589,
    epochJD: J2000_JD,
    hostMassSolar: 1.0,
    obliquityDeg: 3.13,
    spinSign: 1,
    siderealPeriodSec: 35730.0, // 9h 55m 30s
    spinRateVisual: 0.36,
  }),
  saturn: Object.freeze({
    id: "saturn",
    name: "Saturn",
    aAU: 9.53707032,
    e: 0.0541506,
    incDeg: 2.48446,
    raanDeg: 113.71504,
    argPeriDeg: 338.7169,
    meanAnomaly0Deg: 317.51238,
    periodDays: 10755.7,
    epochJD: J2000_JD,
    hostMassSolar: 1.0,
    obliquityDeg: 26.73,
    spinSign: 1,
    siderealPeriodSec: 38361.6, // 10h 39m 22s
    spinRateVisual: 0.33,
  }),
  uranus: Object.freeze({
    id: "uranus",
    name: "Uranus",
    aAU: 19.19126393,
    e: 0.04716771,
    incDeg: 0.76986,
    raanDeg: 74.22988,
    argPeriDeg: 96.73436,
    meanAnomaly0Deg: 142.2679,
    periodDays: 30685.4,
    epochJD: J2000_JD,
    hostMassSolar: 1.0,
    obliquityDeg: 97.77, // Sideways retrograde axial tilt
    spinSign: -1,
    siderealPeriodSec: -62064.0, // -17h 14m 24s (retrograde)
    spinRateVisual: -0.26,
  }),
  neptune: Object.freeze({
    id: "neptune",
    name: "Neptune",
    aAU: 30.06896348,
    e: 0.00858587,
    incDeg: 1.76917,
    raanDeg: 131.72169,
    argPeriDeg: 273.24966,
    meanAnomaly0Deg: 259.90868,
    periodDays: 60189.0,
    epochJD: J2000_JD,
    hostMassSolar: 1.0,
    obliquityDeg: 28.32,
    spinSign: 1,
    siderealPeriodSec: 57996.0, // 16h 6m 36s
    spinRateVisual: 0.27,
  }),
  pluto: Object.freeze({
    id: "pluto",
    name: "Pluto",
    aAU: 39.48168677,
    e: 0.24880766,
    incDeg: 17.14175,
    raanDeg: 110.30347,
    argPeriDeg: 113.76329,
    meanAnomaly0Deg: 14.86205,
    periodDays: 90560.0,
    epochJD: J2000_JD,
    hostMassSolar: 1.0,
    obliquityDeg: 122.53,
    spinSign: -1,
    siderealPeriodSec: -551856.0, // -6.387 d (retrograde)
    spinRateVisual: -0.08,
  }),
  haumea: Object.freeze({
    id: "haumea",
    name: "Haumea",
    aAU: 43.13,
    e: 0.19126,
    incDeg: 28.19,
    raanDeg: 121.9,
    argPeriDeg: 239.0,
    meanAnomaly0Deg: 209.0,
    periodDays: 103774.0,
    epochJD: J2000_JD,
    hostMassSolar: 1.0,
    obliquityDeg: 126.0,
    spinSign: 1,
    siderealPeriodSec: 14094.0, // 3.915 h
    spinRateVisual: 0.42,
  }),
  makemake: Object.freeze({
    id: "makemake",
    name: "Makemake",
    aAU: 45.79,
    e: 0.159,
    incDeg: 29.0,
    raanDeg: 79.38,
    argPeriDeg: 296.0,
    meanAnomaly0Deg: 165.5,
    periodDays: 111845.0,
    epochJD: J2000_JD,
    hostMassSolar: 1.0,
    obliquityDeg: 29.0,
    spinSign: 1,
    siderealPeriodSec: 82188.0, // 22.83 h
    spinRateVisual: 0.14,
  }),
  eris: Object.freeze({
    id: "eris",
    name: "Eris",
    aAU: 67.78,
    e: 0.44068,
    incDeg: 44.04,
    raanDeg: 35.95,
    argPeriDeg: 151.64,
    meanAnomaly0Deg: 204.16,
    periodDays: 204199.0,
    epochJD: J2000_JD,
    hostMassSolar: 1.0,
    obliquityDeg: 78.0,
    spinSign: 1,
    siderealPeriodSec: 93240.0, // 25.9 h
    spinRateVisual: 0.12,
  }),
});

/**
 * 1P/Halley 2061 Apparition Osculating Elements (JPL Horizons: perihelion 2061-07-28, q ≈ 0.593 AU).
 */
export const HALLEY_PERIHELION_2061_JD = dateToJulianDate(
  new Date(Date.UTC(2061, 6, 28, 0, 0, 0))
);

export const HALLEY_COMET_ELEMENTS = Object.freeze({
  id: "comet-1p-halley",
  name: "1P/Halley",
  aAU: 17.737,
  e: 0.96658,
  incDeg: 162.26,
  raanDeg: 58.42,
  argPeriDeg: 111.33,
  meanAnomaly0Deg: 0,
  periodDays: computeKeplerPeriodDays(17.737, 1.0),
  epochJD: HALLEY_PERIHELION_2061_JD,
  hostMassSolar: 1.0,
});
