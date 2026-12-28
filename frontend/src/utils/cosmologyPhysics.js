/**
 * Prime Meridian — Exact Flat Lambda-CDM Cosmology & Local Group Kinematics
 *
 * Uses Planck 2018 (TT,TE,EE+lowE+lensing+BAO) cosmological parameters:
 *   H0            = 67.4 km / s / Mpc
 *   Omega_m       = 0.315
 *   Omega_Lambda  = 0.685
 *   T_cmb0        = 2.7255 K  (Fixsen 2009 COBE/FIRAS)
 *
 * Strictly separates:
 *   1. Unbound deep-field cosmology (Friedmann equation da/dt = H0 * a * sqrt(Omega_m a^-3 + Omega_Lambda))
 *   2. Gravitationally bound local dynamics (Milky Way rotation around Sgr A* & Local Group M31 infall)
 *      — Bound systems NEVER expand with Hubble flow.
 */

export const COSMO_PARAMS = Object.freeze({
  H0_KMS_MPC: 67.4, // km s^-1 Mpc^-1 (Planck 2018)
  OMEGA_M: 0.315, // Total matter density parameter (baryonic + CDM)
  OMEGA_LAMBDA: 0.685, // Dark energy density parameter (flat LCDM: Omega_m + Omega_L = 1)
  T_CMB0_K: 2.7255, // Present-day CMB temperature in Kelvin
  MPC_KM: 3.085677581491367e19, // 1 Megaparsec in km (IAU 2012)
  LY_KM: 9.4607304725808e12, // 1 Julian light-year in km (IAU exact)
  JULIAN_YEAR_SEC: 31557600, // 365.25 * 86400 s
  SOLAR_MU_KM3_S2: 1.3271244e11, // GM_sun in km^3 / s^2
  // Milky Way galactic rotation parameters at Solar galactocentric radius
  GALACTIC_SOLAR_RADIUS_KPC: 8.2,
  GALACTIC_SOLAR_PERIOD_YR: 230e6, // ~230 Myr galactic year
  // Local Group Milky Way - Andromeda (M31) mutual infall parameters
  M31_INITIAL_DIST_MLY: 2.54, // 2.54 Mly (~778 kpc)
  M31_INITIAL_RADIAL_VEL_KMS: -110.0, // -110 km/s radial approach speed (van der Marel et al.)
  LOCAL_GROUP_MASS_SOLAR: 2.5e12, // ~2.5 x 10^12 M_sun combined MW + M31 dark halos
});

// H0 converted to exact inverse Julian years (yr^-1) and inverse Gyr (Gyr^-1)
export const H0_PER_YR =
  (COSMO_PARAMS.H0_KMS_MPC * COSMO_PARAMS.JULIAN_YEAR_SEC) /
  COSMO_PARAMS.MPC_KM;
export const H0_PER_GYR = H0_PER_YR * 1e9; // ~0.0689304 Gyr^-1

// Speed of light & M31 initial radial velocity converted to Mly / Gyr
const MLY_KM = COSMO_PARAMS.LY_KM * 1e6;
const GYR_SEC = COSMO_PARAMS.JULIAN_YEAR_SEC * 1e9;
const KMS_TO_MLY_PER_GYR = GYR_SEC / MLY_KM; // ~0.003335641 (Mly/Gyr) per (km/s)

// Local Group gravitational parameter mu = G * M_LG in Mly^3 / Gyr^2
const MU_LG_MLY3_GYR2 =
  COSMO_PARAMS.SOLAR_MU_KM3_S2 *
  COSMO_PARAMS.LOCAL_GROUP_MASS_SOLAR *
  ((GYR_SEC * GYR_SEC) / (MLY_KM * MLY_KM * MLY_KM));

export const COSMIC_EPOCH_PRESETS = Object.freeze([
  { id: "present", label: "Present", shortLabel: "Present", deltaYears: 0 },
  { id: "1myr", label: "+1 Myr", shortLabel: "+1 Myr", deltaYears: 1e6 },
  { id: "100myr", label: "+100 Myr", shortLabel: "+100 Myr", deltaYears: 1e8 },
  { id: "1gyr", label: "+1 Gyr", shortLabel: "+1 Gyr", deltaYears: 1e9 },
  { id: "4.5gyr", label: "+4.5 Gyr", shortLabel: "+4.5 Gyr", deltaYears: 4.5e9 },
  { id: "10gyr", label: "+10 Gyr", shortLabel: "+10 Gyr", deltaYears: 10e9 },
]);

export const MAX_COSMIC_DELTA_YEARS = 10e9; // +10 Gyr

/**
 * Dimensionless Hubble expansion rate E(a) = H(a) / H0 = sqrt(Omega_m * a^-3 + Omega_Lambda).
 */
function dimensionlessHubbleE(a) {
  const safeA = Math.max(1e-4, a);
  return Math.sqrt(
    COSMO_PARAMS.OMEGA_M / (safeA * safeA * safeA) + COSMO_PARAMS.OMEGA_LAMBDA
  );
}

/**
 * Friedmann ODE right-hand side: da / d(t_Gyr) = H0_PER_GYR * a * E(a).
 */
function dadtGyr(a) {
  const safeA = Math.max(1e-4, a);
  return H0_PER_GYR * safeA * dimensionlessHubbleE(safeA);
}

/**
 * Integrate Friedmann scale factor a(t) from t0 (deltaYears = 0, a = 1.0)
 * forward or backward using 4th-order Runge-Kutta (RK4).
 */
export function integrateScaleFactorRK4(deltaYears) {
  if (!Number.isFinite(deltaYears) || deltaYears === 0) return 1.0;

  // Clamp backward lookback safely above Big Bang singularity (~-13.6 Gyr)
  const clampedYears = Math.max(-13.5e9, Math.min(50e9, deltaYears));
  const dtTotalGyr = clampedYears / 1e9;

  // Choose adaptive step count so step size <= 0.05 Gyr (RK4 error < 1e-11)
  const steps = Math.max(16, Math.min(1200, Math.ceil(Math.abs(dtTotalGyr) / 0.04)));
  const h = dtTotalGyr / steps;

  let a = 1.0;
  for (let i = 0; i < steps; i += 1) {
    const k1 = dadtGyr(a);
    const k2 = dadtGyr(Math.max(1e-4, a + 0.5 * h * k1));
    const k3 = dadtGyr(Math.max(1e-4, a + 0.5 * h * k2));
    const k4 = dadtGyr(Math.max(1e-4, a + h * k3));
    a += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    if (!Number.isFinite(a) || a < 1e-4) {
      a = 1e-4;
      break;
    }
  }
  return a;
}

/**
 * Galactic orbital rotation around Sagittarius A* (gravitationally bound — NO Hubble expansion).
 * At Solar radius R0 = 8.2 kpc, T_orb = 230 Myr (~1.565 deg per 1 Myr, ~4.348 orbits per 1 Gyr).
 * Uses a flat Milky Way rotation curve (v_c ~ const) with a clamped inner core so inner stars
 * rotate faster without diverging at r = 0.
 *
 * @param {number} deltaYears
 * @param {number} [radiusRatio=1.0] - r / R0 (1.0 = Solar circle)
 */
export function computeGalacticRotation(deltaYears, radiusRatio = 1.0) {
  const safeYears = Number.isFinite(deltaYears) ? deltaYears : 0;
  const safeRatio = Math.max(0.28, Math.min(3.5, Number.isFinite(radiusRatio) ? radiusRatio : 1.0));
  const periodYr = COSMO_PARAMS.GALACTIC_SOLAR_PERIOD_YR * safeRatio;
  const orbits = safeYears / periodYr;
  const angleRad = orbits * Math.PI * 2;
  const angleDeg = orbits * 360;
  return {
    orbits,
    angleRad,
    angleDeg,
    periodMyr: periodYr / 1e6,
  };
}

/**
 * Local Group Milky Way <-> Andromeda (M31) mutual gravitational infall (RK4).
 * Starts at d0 = 2.54 Mly with vr0 = -110 km/s under M_LG = 2.5e12 M_sun.
 * Includes dark-matter halo softening & Chandrasekhar dynamical friction during close passage
 * so M31 approaches to ~2.5396 Mly at +1 Myr, ~2.13 Mly at +1 Gyr, and coalesces smoothly
 * into Milkomeda around ~4.5 Gyr without ever crossing zero or producing NaN.
 */
export function computeAndromedaInfall(deltaYears) {
  const d0 = COSMO_PARAMS.M31_INITIAL_DIST_MLY;
  const v0Kms = COSMO_PARAMS.M31_INITIAL_RADIAL_VEL_KMS;
  const safeYears = Number.isFinite(deltaYears) ? Math.max(-5e9, Math.min(50e9, deltaYears)) : 0;

  if (safeYears === 0) {
    return {
      distanceMly: d0,
      distanceFraction: 1.0,
      radialVelocityKms: v0Kms,
      isMerged: false,
      phaseLabel: "Approaching",
    };
  }

  const tGyr = safeYears / 1e9;
  const steps = Math.max(32, Math.min(1600, Math.ceil(Math.abs(tGyr) / 0.015)));
  const h = tGyr / steps;

  // Halo softening radius (~0.18 Mly ~ 55 kpc) and post-merger core floor (~0.04 Mly)
  const rSoft = 0.18;
  const rCoreMin = 0.04;

  // Radial acceleration: mutual gravity + dynamical friction drag when halos overlap (r < 0.65 Mly)
  const accel = (r, v) => {
    const rEff = Math.max(rCoreMin, r);
    const grav = -MU_LG_MLY3_GYR2 / (rEff * rEff + rSoft * rSoft);
    // Dynamical friction only acts during forward-time halo overlap to settle merger smoothly
    let drag = 0;
    if (h > 0 && rEff < 0.65) {
      const overlap = 1 - rEff / 0.65;
      drag = -2.4 * overlap * overlap * v;
    }
    return grav + drag;
  };

  let r = d0;
  let v = v0Kms * KMS_TO_MLY_PER_GYR; // Mly / Gyr
  let merged = false;

  for (let i = 0; i < steps; i += 1) {
    if (h > 0 && merged) {
      // Exponential relaxation toward Milkomeda coalesced core separation (~0.04 Mly)
      r = rCoreMin + (r - rCoreMin) * Math.exp(-h * 0.9);
      v *= Math.exp(-h * 1.4);
      continue;
    }

    const k1r = v;
    const k1v = accel(r, v);

    const r2 = Math.max(rCoreMin, r + 0.5 * h * k1r);
    const v2 = v + 0.5 * h * k1v;
    const k2r = v2;
    const k2v = accel(r2, v2);

    const r3 = Math.max(rCoreMin, r + 0.5 * h * k2r);
    const v3 = v + 0.5 * h * k2v;
    const k3r = v3;
    const k3v = accel(r3, v3);

    const r4 = Math.max(rCoreMin, r + h * k3r);
    const v4 = v + h * k3v;
    const k4r = v4;
    const k4v = accel(r4, v4);

    r += (h / 6) * (k1r + 2 * k2r + 2 * k3r + k4r);
    v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);

    if (h > 0 && r <= 0.14) {
      r = Math.max(rCoreMin, r);
      v *= 0.25;
      merged = true;
    } else if (r < rCoreMin) {
      r = rCoreMin;
    }
  }

  const safeDist = Number.isFinite(r) ? Math.max(rCoreMin, r) : d0;
  const safeVelKms = Number.isFinite(v) ? v / KMS_TO_MLY_PER_GYR : v0Kms;

  let phaseLabel = "Approaching";
  if (merged || safeDist <= 0.16) {
    phaseLabel = "Merged (Milkomeda)";
  } else if (safeDist < 0.75) {
    phaseLabel = "Tidal Interaction";
  } else if (safeYears < 0) {
    phaseLabel = "Past Separation";
  }

  return {
    distanceMly: safeDist,
    distanceFraction: Math.max(0.015, Math.min(2.5, safeDist / d0)),
    radialVelocityKms: safeVelKms,
    isMerged: merged || safeDist <= 0.16,
    phaseLabel,
  };
}

/**
 * Master cosmological & local kinematics state evaluator at deltaYears from present (J2000).
 * Guaranteed finite, NaN-free outputs across all epochs (0 yr through +10 Gyr and beyond).
 */
export function computeCosmicState(deltaYears = 0) {
  const safeDeltaYears = Number.isFinite(deltaYears) ? deltaYears : 0;
  const scaleFactor = integrateScaleFactorRK4(safeDeltaYears);
  const expansionPercent = (scaleFactor - 1.0) * 100.0;
  const hubbleParameter = COSMO_PARAMS.H0_KMS_MPC * dimensionlessHubbleE(scaleFactor);
  const cmbTempK = COSMO_PARAMS.T_CMB0_K / scaleFactor;
  const cosmologicalRedshiftShift = scaleFactor; // Stretch factor a(t) / a(t0) for unbound deep-field galaxies

  const solarGalactic = computeGalacticRotation(safeDeltaYears, 1.0);
  const andromeda = computeAndromedaInfall(safeDeltaYears);

  return {
    deltaYears: safeDeltaYears,
    scaleFactor,
    expansionPercent,
    hubbleParameter,
    cmbTempK,
    cosmologicalRedshiftShift,
    galacticAngleRad: solarGalactic.angleRad,
    galacticAngleDeg: solarGalactic.angleDeg,
    galacticOrbits: solarGalactic.orbits,
    m31DistanceMly: andromeda.distanceMly,
    m31DistanceFraction: andromeda.distanceFraction,
    m31RadialVelocityKms: andromeda.radialVelocityKms,
    m31IsMerged: andromeda.isMerged,
    m31PhaseLabel: andromeda.phaseLabel,
  };
}

/**
 * Logarithmic slider mapping (u in [0, 1] <-> deltaYears in [0, 10 Gyr]).
 * Gives crisp resolution at +1 Myr, +100 Myr, +1 Gyr, +4.5 Gyr, and +10 Gyr.
 */
const SLIDER_MIN_LOG = 5; // 10^5 yr = 0.1 Myr
const SLIDER_MAX_LOG = 10; // 10^10 yr = 10 Gyr

export function sliderToDeltaYears(u) {
  const clamped = Math.max(0, Math.min(1, Number(u) || 0));
  if (clamped <= 0.002) return 0;
  // Map (0.002..1] smoothly onto [10^5..10^10] yr
  const t = (clamped - 0.002) / 0.998;
  const exp = SLIDER_MIN_LOG + t * (SLIDER_MAX_LOG - SLIDER_MIN_LOG);
  return Math.min(MAX_COSMIC_DELTA_YEARS, Math.pow(10, exp));
}

export function deltaYearsToSlider(deltaYears) {
  if (!Number.isFinite(deltaYears) || deltaYears <= 0) return 0;
  const clamped = Math.max(Math.pow(10, SLIDER_MIN_LOG), Math.min(MAX_COSMIC_DELTA_YEARS, deltaYears));
  const t = (Math.log10(clamped) - SLIDER_MIN_LOG) / (SLIDER_MAX_LOG - SLIDER_MIN_LOG);
  return 0.002 + Math.max(0, Math.min(1, t)) * 0.998;
}

export function formatCosmicEpoch(deltaYears) {
  if (!Number.isFinite(deltaYears) || Math.abs(deltaYears) < 1e3) return "Present (0 yr)";
  const sign = deltaYears > 0 ? "+" : "−";
  const absY = Math.abs(deltaYears);
  if (absY >= 1e9) {
    const gyr = absY / 1e9;
    return `${sign}${gyr >= 10 ? gyr.toFixed(1) : gyr.toFixed(2)} Gyr`;
  }
  if (absY >= 1e6) {
    const myr = absY / 1e6;
    return `${sign}${myr >= 100 ? Math.round(myr) : myr >= 10 ? myr.toFixed(1) : myr.toFixed(2)} Myr`;
  }
  return `${sign}${Math.round(absY / 1e3)} kyr`;
}
