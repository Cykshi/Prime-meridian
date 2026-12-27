/**
 * Shared IAU / CODATA Physical Constants & Analytical Astrophysics Functions
 * Single source of truth across Solar System, Outer Space, Live Sky, and Overview.
 */

// Fundamental physical & astronomical constants (IAU 2012/2015, CODATA 2018)
export const G_SI = 6.6743e-11; // m^3 kg^-1 s^-2
export const C_KMS = 299792.458; // km/s (exact)
export const C_KMH = C_KMS * 3600; // 1,079,252,848.8 km/h
export const AU_KM = 149597870.7; // km (exact IAU 2012 definition)
export const LD_KM = 384400; // mean Earth-Moon semi-major axis (km)
export const JULIAN_YEAR_DAYS = 365.25;
export const JULIAN_YEAR_HOURS = JULIAN_YEAR_DAYS * 24; // 8,766 hours (exact IAU Julian year)
export const JULIAN_YEAR_SEC = JULIAN_YEAR_HOURS * 3600; // 31,557,600 s
export const LY_KM = C_KMS * JULIAN_YEAR_SEC; // 9.4607304725808e12 km
export const PARSEC_TO_LY = 3.261563777;
export const J2000_JD = 2451545.0; // 2000-01-01T12:00:00Z
export const UNIX_EPOCH_JD = 2440587.5; // 1970-01-01T00:00:00Z

// Planetary & Stellar mean radii (km)
export const SOLAR_RADIUS_KM = 696340;
export const EARTH_RADIUS_KM = 6371.0;
export const MOON_RADIUS_KM = 1737.4;
export const JUPITER_RADIUS_KM = 69911.0;
export const SUN_TO_EARTH_RADIUS = SOLAR_RADIUS_KM / EARTH_RADIUS_KM; // 109.29838
export const JUPITER_TO_EARTH_RADIUS = JUPITER_RADIUS_KM / EARTH_RADIUS_KM; // 10.97332

// Earth semi-major axis in AU (IAU/JPL J2000)
export const EARTH_SMA_AU = 1.000001018;

// Standard gravitational parameters mu = G * M (km^3 / s^2)
export const MU_KM3_S2 = {
  sun: 1.3271244e11,
  mercury: 2.2032e4,
  venus: 3.2485859e5,
  earth: 3.986004418e5,
  moon: 4.9048695e3,
  mars: 4.282837e4,
  ceres: 6.26325e1,
  jupiter: 1.26686534e8,
  saturn: 3.7931187e7,
  uranus: 5.793939e6,
  neptune: 6.836529e6,
  pluto: 8.71e2,
};

// Schwarzschild radius per solar mass: r_s(1 M_sun) = 2 * G * M_sun / c^2 = 2.95325008 km
export const SCHWARZSCHILD_KM_PER_SOLAR_MASS =
  (2 * MU_KM3_S2.sun) / (C_KMS * C_KMS);

/**
 * Exact Julian Date (UTC) from a JS Date object.
 * Verifies: 2000-01-01T12:00:00Z -> 2451545.0 (J2000.0).
 */
export function dateToJulianDate(date) {
  const ms = date instanceof Date ? date.getTime() : Number(date);
  if (!Number.isFinite(ms)) return J2000_JD;
  return ms / 86400000 + UNIX_EPOCH_JD;
}

/**
 * Exact Vis-Viva Equation for bound elliptical / circular orbits (a > 0):
 *   v(r) = sqrt(mu * (2/r - 1/a))
 * Safely guards against negative radicands and division by zero.
 */
export function visVivaElliptical(mu, rKm, aKm) {
  if (!Number.isFinite(mu) || mu <= 0 || !Number.isFinite(rKm) || rKm <= 0) {
    return 0;
  }
  const safeR = Math.max(100, rKm);
  const safeA = Number.isFinite(aKm) && aKm > 0 ? Math.max(safeR * 0.5005, aKm) : safeR;
  const radicand = mu * (2 / safeR - 1 / safeA);
  return Math.sqrt(Math.max(0, radicand));
}

/**
 * Exact Parabolic Escape Velocity (a = infinity):
 *   v_esc(r) = sqrt(2 * mu / r)
 */
export function visVivaParabolic(mu, rKm) {
  if (!Number.isFinite(mu) || mu <= 0 || !Number.isFinite(rKm) || rKm <= 0) {
    return 0;
  }
  return Math.sqrt((2 * mu) / Math.max(100, rKm));
}

/**
 * Exact Hyperbolic Trajectory Velocity (a < 0, excess speed v_inf >= 0):
 *   v(r) = sqrt(v_inf^2 + 2 * mu / r)
 */
export function visVivaHyperbolic(mu, rKm, vInfKms = 0) {
  if (!Number.isFinite(mu) || mu <= 0 || !Number.isFinite(rKm) || rKm <= 0) {
    return 0;
  }
  const vInf = Number.isFinite(vInfKms) ? Math.abs(vInfKms) : 0;
  return Math.sqrt(vInf * vInf + (2 * mu) / Math.max(100, rKm));
}

/**
 * Robust Kepler Equation Solver: M = E - e * sin(E)
 * Uses Halley's third-order method with Danby-style initialization so it converges
 * to < 1e-10 rad even for extreme comet eccentricities (e -> 0.995).
 */
export function solveKeplerEquation(meanAnomalyRad, eccentricity) {
  const e = Math.max(0, Math.min(0.995, Number(eccentricity) || 0));
  let M = (Number(meanAnomalyRad) || 0) % (Math.PI * 2);
  if (M < 0) M += Math.PI * 2;
  if (e < 1e-8) return M;

  // Fold M into [0, PI] for guaranteed monotonic convergence
  const mirror = M > Math.PI;
  const mFold = mirror ? Math.PI * 2 - M : M;

  // Smart initial guess (Danby / high-eccentricity safe)
  let E = e < 0.8 ? mFold + e * Math.sin(mFold) : Math.PI * 0.5;
  if (mFold < 0.1 && e > 0.85) {
    E = Math.cbrt(6 * mFold);
  }

  for (let i = 0; i < 16; i += 1) {
    const sinE = Math.sin(E);
    const cosE = Math.cos(E);
    const f = E - e * sinE - mFold;
    if (Math.abs(f) < 1e-10) break;
    const f1 = 1 - e * cosE;
    const f2 = e * sinE;
    const denom = f1 - (f * f2) / (2 * Math.max(1e-8, f1));
    const delta = f / Math.max(1e-8, denom);
    E = Math.max(0, Math.min(Math.PI, E - delta));
    if (Math.abs(delta) < 1e-10) break;
  }

  return mirror ? Math.PI * 2 - E : E;
}

/**
 * Schwarzschild radius r_s = 2GM/c^2 in km for a given mass in solar masses.
 */
export function computeSchwarzschildRadiusKm(massSolar) {
  if (!Number.isFinite(massSolar) || massSolar <= 0) return 0;
  return SCHWARZSCHILD_KM_PER_SOLAR_MASS * massSolar;
}

/**
 * Schwarzschild Gravitational Time Dilation (safely clamped strictly outside r_s):
 *  - Stationary hovering observer: dt_earth / dt_local = 1 / sqrt(1 - r_s / r)
 *  - Circular orbital observer (only exists for r > 1.5 r_s): 1 / sqrt(1 - 1.5 * r_s / r)
 *  - Escape velocity (% of c): sqrt(r_s / r) * 100
 */
export function computeSchwarzschildDilation(rOverRsRaw) {
  const rOverRs = Math.max(1.0001, Number.isFinite(rOverRsRaw) ? rOverRsRaw : 100);
  const stationaryRate = Math.sqrt(Math.max(1e-6, 1 - 1 / rOverRs));
  const stationaryFactor = 1 / stationaryRate;
  const circularRate =
    rOverRs > 1.5005 ? Math.sqrt(Math.max(1e-6, 1 - 1.5 / rOverRs)) : null;
  const circularFactor = circularRate !== null ? 1 / circularRate : null;
  const escapeVelPctC = Math.min(99.995, Math.sqrt(1 / rOverRs) * 100);

  return {
    rOverRs,
    stationaryRate,
    stationaryFactor,
    circularRate,
    circularFactor,
    escapeVelPctC,
    insidePhotonSphere: rOverRs <= 1.5,
    insideIsco: rOverRs < 3.0,
  };
}

/**
 * Kopparapu et al. (2013, 2014) Temperature- & Luminosity-Scaled Habitable Zone ("Green Belt").
 * Valid across Teff in [2600 K, 7200 K] (clamped smoothly outside range).
 * For Sol (1.0 L_sun, 5778 K):
 *   - Optimistic HZ (Recent Venus -> Early Mars):  0.75 – 1.77 AU
 *   - Conservative HZ (Runaway -> Max Greenhouse): 0.95 – 1.68 AU
 */
const KOPPARAPU_COEFFS = {
  recentVenus: { s0: 1.776, a: 2.136e-4, b: 2.533e-8, c: -1.332e-11, d: -3.097e-15 },
  runawayGreenhouse: { s0: 1.107, a: 1.332e-4, b: 1.58e-8, c: -8.308e-12, d: -1.931e-15 },
  maxGreenhouse: { s0: 0.356, a: 6.171e-5, b: 1.698e-9, c: -3.198e-12, d: -5.575e-16 },
  earlyMars: { s0: 0.32, a: 5.547e-5, b: 1.526e-9, c: -2.874e-12, d: -5.011e-16 },
};

function evalKopparapuSeff(coeff, tStar) {
  const t2 = tStar * tStar;
  const sEff =
    coeff.s0 +
    coeff.a * tStar +
    coeff.b * t2 +
    coeff.c * t2 * tStar +
    coeff.d * t2 * t2;
  return Math.max(0.05, sEff);
}

export function computeKopparapuHabitableZone(lumSolar, teffK = 5778) {
  const L = Math.max(1e-5, Number.isFinite(lumSolar) ? lumSolar : 1.0);
  const clampedT = Math.max(2600, Math.min(7200, Number.isFinite(teffK) ? teffK : 5778));
  const tStar = clampedT - 5780;

  const sOptIn = evalKopparapuSeff(KOPPARAPU_COEFFS.recentVenus, tStar);
  const sConsIn = evalKopparapuSeff(KOPPARAPU_COEFFS.runawayGreenhouse, tStar);
  const sConsOut = evalKopparapuSeff(KOPPARAPU_COEFFS.maxGreenhouse, tStar);
  const sOptOut = evalKopparapuSeff(KOPPARAPU_COEFFS.earlyMars, tStar);

  return {
    optInnerAu: Math.sqrt(L / sOptIn),
    consInnerAu: Math.sqrt(L / sConsIn),
    consOuterAu: Math.sqrt(L / sConsOut),
    optOuterAu: Math.sqrt(L / sOptOut),
  };
}
