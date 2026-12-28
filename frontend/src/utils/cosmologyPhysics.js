/**
 * Prime Meridian — Exact Closed-Form Flat ΛCDM Cosmology & Local Group Kinematics
 *
 * Planck 2018 (TT,TE,EE+lowE+lensing+BAO) flat ΛCDM parameters:
 *   H0      = 67.4 km / s / Mpc
 *   Ωm      = 0.315
 *   ΩΛ      = 0.685
 *   T_CMB0  = 2.7255 K (Fixsen 2009 COBE/FIRAS)
 *
 * Model note: Late-time radiation density (Ωr ~ 9.2e-5) is neglected for Δt >= 0,
 * which shifts present universe age t0 by < 0.002 Gyr (~0.015%).
 *
 * Strictly separates:
 *   1. Unbound deep-field expansion via exact closed-form Friedmann solution a(t)
 *   2. Self-consistent Milky Way kinematics (v0 = 230 km/s at R0 = 8.2 kpc; Ωp = 27 km/s/kpc)
 *   3. Local Group M31 radial two-body infall (d0 = 2.54 Mly, vr0 = -110 km/s, M_LG = 2.5e12 M☉)
 */

const TWO_PI = Math.PI * 2;

export const SI_CONSTANTS = Object.freeze({
  PARSEC_M: 3.085677581491367e16, // IAU 2012 exact (m)
  MPC_KM: 3.085677581491367e19, // 1 Mpc in km
  LY_M: 9.4607304725808e15, // 1 Julian light-year in m
  LY_KM: 9.4607304725808e12, // 1 Julian light-year in km
  JULIAN_YEAR_S: 365.25 * 86400, // 31,557,600 s
  // Exact conversion: 1 (km/s) = 1.0227121650537077e-3 kpc / Myr
  KM_S_TO_KPC_PER_MYR: 1.0227121650537077e-3,
  SOLAR_MU_KM3_S2: 1.3271244e11, // GM_sun (km^3 / s^2)
});

export const COSMO_PARAMS = Object.freeze({
  H0: 67.4, // km s^-1 Mpc^-1 (Planck 2018)
  OMEGA_M: 0.315,
  OMEGA_L: 0.685,
  T_CMB0: 2.7255, // Kelvin
  // Self-consistent Milky Way kinematics
  SOLAR_RADIUS_KPC: 8.2, // R0 (kpc)
  SOLAR_VEL_KMS: 230.0, // v0 (km/s) -> T0 = 219.03 Myr
  SPIRAL_PATTERN_KMS_KPC: 27.0, // Ωp (km/s/kpc) -> Tp = 227.55 Myr
  // Local Group M31 (Andromeda) radial two-body infall
  M31_D0_MLY: 2.54, // 2.54 Mly (~778 kpc)
  M31_VR0_KMS: -110.0, // -110 km/s radial approach
  M31_CAP_MLY: 0.15, // Simplified radial two-body cap (~first close approach)
  LOCAL_GROUP_MASS_SOLAR: 2.5e12, // M_LG (~2.5e12 M☉)
});

// Exact H0 in Gyr^-1: H0 * (1e9 * JULIAN_YEAR_S) / MPC_KM ≈ 0.068930417 Gyr^-1
export const H0_GYR =
  (COSMO_PARAMS.H0 * 1e9 * SI_CONSTANTS.JULIAN_YEAR_S) / SI_CONSTANTS.MPC_KM;

// Exact closed-form present age of flat matter+Lambda universe (Ωr neglected, Δt0 < 0.002 Gyr)
// t0 = (2 / (3 * H0_GYR * sqrt(ΩΛ))) * asinh(sqrt(ΩΛ / Ωm)) ≈ 13.796 Gyr
export const T0_GYR =
  (2 / (3 * H0_GYR * Math.sqrt(COSMO_PARAMS.OMEGA_L))) *
  Math.asinh(Math.sqrt(COSMO_PARAMS.OMEGA_L / COSMO_PARAMS.OMEGA_M));

// Self-consistent Milky Way angular rates (rad / Myr)
export const OMEGA_SOL_RAD_PER_MYR =
  (COSMO_PARAMS.SOLAR_VEL_KMS * SI_CONSTANTS.KM_S_TO_KPC_PER_MYR) /
  COSMO_PARAMS.SOLAR_RADIUS_KPC; // 0.0286858 rad/Myr -> T0 = 219.03 Myr
export const SOLAR_ORBIT_PERIOD_MYR = TWO_PI / OMEGA_SOL_RAD_PER_MYR; // 219.035 Myr

export const OMEGA_PATTERN_RAD_PER_MYR =
  COSMO_PARAMS.SPIRAL_PATTERN_KMS_KPC * SI_CONSTANTS.KM_S_TO_KPC_PER_MYR; // 0.0276132 rad/Myr -> Tp = 227.543 Myr
export const SPIRAL_PATTERN_PERIOD_MYR = TWO_PI / OMEGA_PATTERN_RAD_PER_MYR;

// Unit conversions for M31 two-body integration in (Mly, Myr)
const MYR_SEC = 1e6 * SI_CONSTANTS.JULIAN_YEAR_S;
const MLY_KM = 1e6 * SI_CONSTANTS.LY_KM;
const KMS_TO_MLY_PER_MYR = MYR_SEC / MLY_KM; // ~3.33564e-6 Mly/Myr per km/s
const MU_LG_MLY3_MYR2 =
  SI_CONSTANTS.SOLAR_MU_KM3_S2 *
  COSMO_PARAMS.LOCAL_GROUP_MASS_SOLAR *
  ((MYR_SEC * MYR_SEC) / (MLY_KM * MLY_KM * MLY_KM));

export const MAX_COSMIC_DELTA_YEARS = 10e9; // +10 Gyr

export const COSMIC_TIME_PRESETS = Object.freeze([
  { id: "today", label: "Today", deltaYears: 0 },
  { id: "1m", label: "+1M yrs", deltaYears: 1e6 },
  { id: "100m", label: "+100M yrs", deltaYears: 1e8 },
  { id: "1b", label: "+1B yrs", deltaYears: 1e9 },
  { id: "4.5b", label: "+4.5B yrs", deltaYears: 4.5e9 },
  { id: "10b", label: "+10B yrs", deltaYears: 10e9 },
]);

export const COSMIC_PLAYBACK_SPEEDS = Object.freeze([
  { id: "1m", label: "1M/s", yearsPerSec: 1e6, caption: "1 sec = 1 million years" },
  { id: "25m", label: "25M/s", yearsPerSec: 25e6, caption: "1 sec = 25 million years" },
  { id: "100m", label: "100M/s", yearsPerSec: 100e6, caption: "1 sec = 100 million years" },
  { id: "250m", label: "250M/s", yearsPerSec: 250e6, caption: "1 sec = 250 million years" },
]);

/**
 * Exact closed-form flat ΛCDM scale factor a(t) at deltaYears from today.
 * Handles deltaYears >= -13e9 safely with zero NaN/Infinity.
 */
export function computeClosedFormScaleFactor(deltaYears) {
  if (!Number.isFinite(deltaYears) || deltaYears === 0) return 1.0;
  const deltaGyr = Math.max(-13.0, Math.min(50.0, deltaYears / 1e9));
  const tGyr = Math.max(0.05, T0_GYR + deltaGyr);
  const coeff = Math.cbrt(COSMO_PARAMS.OMEGA_M / COSMO_PARAMS.OMEGA_L);
  const arg = 1.5 * H0_GYR * Math.sqrt(COSMO_PARAMS.OMEGA_L) * tGyr;
  const s = Math.sinh(arg);
  const a = coeff * Math.pow(Math.max(1e-12, s), 2 / 3);
  return Number.isFinite(a) ? Math.max(1e-4, a) : 1.0;
}

/**
 * Normalize angle cleanly into [0, 2π) for Three.js float32 precision.
 */
function normalizeAngleRad(rad) {
  const m = rad % TWO_PI;
  return m < 0 ? m + TWO_PI : m;
}

/**
 * Precomputed fixed sub-step (dt = 5 Myr <= 10 Myr) RK4 checkpoint table for
 * Andromeda (M31) radial two-body infall from t = 0 to +10 Gyr (2,000 steps).
 * Pure radial two-body gravity: d²r/dt² = -G * M_LG / r², cleanly capped & flagged
 * once d <= 0.15 Mly (~first close approach) so it never hits 0, flips sign, or returns NaN.
 */
const M31_STEP_MYR = 5.0; // Strictly <= 10 Myr fixed sub-step
const M31_MAX_MYR = 10000.0; // +10 Gyr
const M31_CHECKPOINTS = (() => {
  const steps = Math.round(M31_MAX_MYR / M31_STEP_MYR);
  const dArr = new Float64Array(steps + 1);
  const vArr = new Float64Array(steps + 1);
  const capArr = new Uint8Array(steps + 1);

  let r = COSMO_PARAMS.M31_D0_MLY;
  let v = COSMO_PARAMS.M31_VR0_KMS * KMS_TO_MLY_PER_MYR; // Mly / Myr
  let capped = 0;

  dArr[0] = r;
  vArr[0] = v;
  capArr[0] = 0;

  const accel = (rad) => {
    const safeR = Math.max(COSMO_PARAMS.M31_CAP_MLY, rad);
    return -MU_LG_MLY3_MYR2 / (safeR * safeR);
  };

  for (let i = 1; i <= steps; i += 1) {
    if (capped) {
      dArr[i] = COSMO_PARAMS.M31_CAP_MLY;
      vArr[i] = 0;
      capArr[i] = 1;
      continue;
    }

    const h = M31_STEP_MYR;
    const k1r = v;
    const k1v = accel(r);

    const r2 = Math.max(COSMO_PARAMS.M31_CAP_MLY, r + 0.5 * h * k1r);
    const v2 = v + 0.5 * h * k1v;
    const k2r = v2;
    const k2v = accel(r2);

    const r3 = Math.max(COSMO_PARAMS.M31_CAP_MLY, r + 0.5 * h * k2r);
    const v3 = v + 0.5 * h * k2v;
    const k3r = v3;
    const k3v = accel(r3);

    const r4 = Math.max(COSMO_PARAMS.M31_CAP_MLY, r + h * k3r);
    const v4 = v + h * k3v;
    const k4r = v4;
    const k4v = accel(r4);

    r += (h / 6) * (k1r + 2 * k2r + 2 * k3r + k4r);
    v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);

    if (!Number.isFinite(r) || r <= COSMO_PARAMS.M31_CAP_MLY) {
      r = COSMO_PARAMS.M31_CAP_MLY;
      v = 0;
      capped = 1;
    }

    dArr[i] = r;
    vArr[i] = v;
    capArr[i] = capped;
  }

  return { steps, dArr, vArr, capArr };
})();

/**
 * Evaluate M31 radial two-body infall state at deltaYears using fixed <= 10 Myr sub-step RK4.
 * For small forward offsets (0..5 Myr) or backward lookback, runs exact local RK4 directly.
 */
export function computeAndromedaInfall(deltaYears) {
  const d0 = COSMO_PARAMS.M31_D0_MLY;
  const v0Kms = COSMO_PARAMS.M31_VR0_KMS;
  const safeYears = Number.isFinite(deltaYears)
    ? Math.max(-5e9, Math.min(50e9, deltaYears))
    : 0;

  if (safeYears === 0) {
    return {
      distanceMly: d0,
      closedMly: 0,
      distanceFraction: 1.0,
      radialVelocityKms: v0Kms,
      isCapped: false,
      isMerged: false,
      phaseLabel: "Closing in",
    };
  }

  const deltaMyr = safeYears / 1e6;

  // Fast exact interpolation inside precomputed 5 Myr RK4 checkpoint table (0 < deltaMyr <= 10,000)
  if (deltaMyr > 0 && deltaMyr <= M31_MAX_MYR) {
    const exactIdx = deltaMyr / M31_STEP_MYR;
    const i0 = Math.min(M31_CHECKPOINTS.steps - 1, Math.floor(exactIdx));
    const frac = exactIdx - i0;
    const r0 = M31_CHECKPOINTS.dArr[i0];
    const r1 = M31_CHECKPOINTS.dArr[i0 + 1];
    const v0 = M31_CHECKPOINTS.vArr[i0];
    const v1 = M31_CHECKPOINTS.vArr[i0 + 1];
    const isCapped =
      M31_CHECKPOINTS.capArr[i0] === 1 ||
      (M31_CHECKPOINTS.capArr[i0 + 1] === 1 && frac > 0.5);

    // For very fine sub-step precision (e.g. +1 Myr), Hermite-blend using exact velocity
    const h = M31_STEP_MYR;
    const t2 = frac * frac;
    const t3 = t2 * frac;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + frac;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    const rInterp = isCapped
      ? COSMO_PARAMS.M31_CAP_MLY
      : Math.max(
          COSMO_PARAMS.M31_CAP_MLY,
          h00 * r0 + h10 * h * v0 + h01 * r1 + h11 * h * v1
        );
    const vInterp = isCapped ? 0 : v0 + (v1 - v0) * frac;
    const closedMly = Math.max(0, d0 - rInterp);

    return {
      distanceMly: rInterp,
      closedMly,
      distanceFraction: Math.max(0.04, rInterp / d0),
      radialVelocityKms: vInterp / KMS_TO_MLY_PER_MYR,
      isCapped,
      isMerged: isCapped,
      phaseLabel: isCapped
        ? "Near close approach"
        : rInterp < 0.75
          ? "Tidal approach"
          : "Closing in",
    };
  }

  // Fallback exact fixed <= 10 Myr RK4 for negative lookback or > 10 Gyr
  const steps = Math.max(16, Math.ceil(Math.abs(deltaMyr) / 5.0));
  const h = deltaMyr / steps;
  let r = d0;
  let v = v0Kms * KMS_TO_MLY_PER_MYR;
  let isCapped = false;
  const accel = (rad) => {
    const safeR = Math.max(COSMO_PARAMS.M31_CAP_MLY, rad);
    return -MU_LG_MLY3_MYR2 / (safeR * safeR);
  };
  for (let i = 0; i < steps; i += 1) {
    if (h > 0 && isCapped) break;
    const k1r = v;
    const k1v = accel(r);
    const r2 = Math.max(COSMO_PARAMS.M31_CAP_MLY, r + 0.5 * h * k1r);
    const v2 = v + 0.5 * h * k1v;
    const k2r = v2;
    const k2v = accel(r2);
    const r3 = Math.max(COSMO_PARAMS.M31_CAP_MLY, r + 0.5 * h * k2r);
    const v3 = v + 0.5 * h * k2v;
    const k3r = v3;
    const k3v = accel(r3);
    const r4 = Math.max(COSMO_PARAMS.M31_CAP_MLY, r + h * k3r);
    const v4 = v + h * k3v;
    const k4r = v4;
    const k4v = accel(r4);
    r += (h / 6) * (k1r + 2 * k2r + 2 * k3r + k4r);
    v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
    if (h > 0 && (!Number.isFinite(r) || r <= COSMO_PARAMS.M31_CAP_MLY)) {
      r = COSMO_PARAMS.M31_CAP_MLY;
      v = 0;
      isCapped = true;
    }
  }
  const safeR = Number.isFinite(r) ? Math.max(COSMO_PARAMS.M31_CAP_MLY, r) : d0;
  return {
    distanceMly: safeR,
    closedMly: d0 - safeR,
    distanceFraction: Math.max(0.04, Math.min(2.5, safeR / d0)),
    radialVelocityKms: Number.isFinite(v) ? v / KMS_TO_MLY_PER_MYR : v0Kms,
    isCapped,
    isMerged: isCapped,
    phaseLabel: isCapped
      ? "Near close approach"
      : deltaMyr < 0
        ? "Past separation"
        : "Closing in",
  };
}

/**
 * Pure state evaluator at deltaYears from today (J2000).
 * Guaranteed finite, zero per-frame accumulation drift, zero NaN/Infinity across all epochs.
 */
export function computeCosmicState(deltaYears = 0) {
  const safeDeltaYears = Number.isFinite(deltaYears)
    ? Math.max(-13e9, Math.min(50e9, deltaYears))
    : 0;
  const deltaMyr = safeDeltaYears / 1e6;
  const deltaGyr = safeDeltaYears / 1e9;

  // 1. Exact closed-form flat ΛCDM cosmology
  const scaleFactor = computeClosedFormScaleFactor(safeDeltaYears);
  const expansionPercent = (scaleFactor - 1.0) * 100.0;
  const hubbleParameter =
    COSMO_PARAMS.H0 *
    Math.sqrt(
      COSMO_PARAMS.OMEGA_M * Math.pow(scaleFactor, -3) + COSMO_PARAMS.OMEGA_L
    );
  const cmbTempK = COSMO_PARAMS.T_CMB0 / scaleFactor;
  const universeAgeGyr = Math.max(0.05, T0_GYR + deltaGyr);

  // 2. Self-consistent Milky Way kinematics (pure state function of deltaYears, modulo 2π)
  const solOrbits = deltaMyr / SOLAR_ORBIT_PERIOD_MYR;
  const solTotalAngleRad = OMEGA_SOL_RAD_PER_MYR * deltaMyr;
  const solAngleRad = normalizeAngleRad(solTotalAngleRad);
  const solAngleDeg = (solTotalAngleRad * 180) / Math.PI;

  const patternTotalAngleRad = OMEGA_PATTERN_RAD_PER_MYR * deltaMyr;
  const patternAngleRad = normalizeAngleRad(patternTotalAngleRad);

  // 3. Local Group M31 (Andromeda) radial two-body infall
  const m31 = computeAndromedaInfall(safeDeltaYears);

  const isMergerRegime = deltaGyr > 3.5;

  return {
    deltaYears: safeDeltaYears,
    deltaMyr,
    deltaGyr,
    scaleFactor,
    expansionPercent,
    hubbleParameter,
    cmbTempK,
    universeAgeGyr,
    cosmologicalRedshiftShift: scaleFactor,
    // Milky Way kinematics (zero coupling to scaleFactor a(t))
    solOrbits,
    solAngleRad,
    solAngleDeg,
    patternAngleRad,
    // Legacy aliases preserved for smooth engine compatibility
    galacticAngleRad: solAngleRad,
    galacticAngleDeg: solAngleDeg,
    galacticOrbits: solOrbits,
    // M31 Local Group infall
    m31DistanceMly: m31.distanceMly,
    m31ClosedMly: m31.closedMly,
    m31DistanceFraction: m31.distanceFraction,
    m31RadialVelocityKms: m31.radialVelocityKms,
    m31IsCapped: m31.isCapped,
    m31IsMerged: m31.isMerged,
    m31PhaseLabel: m31.phaseLabel,
    // Regime metadata
    isMergerRegime,
    modelRegimeLabel: isMergerRegime
      ? "Simplified Extrapolation · M31 Tidal / Merger Uncertainty"
      : "Isolated Disk + Two-Body LG Estimate",
  };
}

/**
 * Plain-English human-friendly formatting for offset badges and dynamic narratives.
 */
export function formatPlainTimeOffset(deltaYears) {
  if (!Number.isFinite(deltaYears) || Math.abs(deltaYears) < 1e3) {
    return "Today";
  }
  const absY = Math.abs(deltaYears);
  const sign = deltaYears > 0 ? "+" : "−";
  if (absY >= 1e9) {
    const b = absY / 1e9;
    const str = b >= 10 ? b.toFixed(1) : b.toFixed(2);
    return `${sign}${str} billion yrs from today`;
  }
  if (absY >= 1e6) {
    const m = absY / 1e6;
    const str = m >= 100 ? Math.round(m).toString() : m >= 10 ? m.toFixed(1) : m.toFixed(2);
    return `${sign}${str} million yrs from today`;
  }
  return `${sign}${Math.round(absY / 1e3)} thousand yrs from today`;
}

export function formatCompactEpochPill(deltaYears) {
  if (!Number.isFinite(deltaYears) || Math.abs(deltaYears) < 1e3) return "Today";
  const absY = Math.abs(deltaYears);
  const sign = deltaYears > 0 ? "+" : "−";
  if (absY >= 1e9) {
    const b = absY / 1e9;
    return `${sign}${b >= 10 ? b.toFixed(1) : b.toFixed(2)}B yrs`;
  }
  if (absY >= 1e6) {
    const m = absY / 1e6;
    return `${sign}${m >= 100 ? Math.round(m) : m >= 10 ? m.toFixed(1) : m.toFixed(2)}M yrs`;
  }
  return `${sign}${Math.round(absY / 1e3)}k yrs`;
}

export function formatM31ClosedDistance(closedMly) {
  if (!Number.isFinite(closedMly) || closedMly <= 0) return "0 ly";
  if (closedMly < 0.01) {
    const ly = Math.round(closedMly * 1e6);
    return `${ly.toLocaleString()} ly`;
  }
  if (closedMly < 0.1) {
    return `${Math.round(closedMly * 1e3).toLocaleString()}k ly`;
  }
  return `${closedMly.toFixed(2)}M ly`;
}

/**
 * Plain-English dynamic narrative driven strictly by exact solver outputs (zero hardcoded numbers).
 */
export function buildCosmicNarrative(state) {
  if (!state || Math.abs(state.deltaYears) < 1e3) {
    return `You're viewing today — ${T0_GYR.toFixed(1)} billion years after the Big Bang. Press Play or pick a future jump below to watch time move.`;
  }
  const absMyr = Math.abs(state.deltaMyr);
  const pctStr =
    state.expansionPercent < 1
      ? state.expansionPercent.toFixed(3)
      : state.expansionPercent.toFixed(1);
  const closedStr = formatM31ClosedDistance(state.m31ClosedMly);

  if (absMyr < 50) {
    return `Cosmic expansion is barely measurable yet (+${pctStr}%). The Sun has moved ${state.solAngleDeg.toFixed(1)}° around the Milky Way and Andromeda is ${closedStr} closer.`;
  }
  if (state.deltaGyr <= 3.5) {
    return `Distant galaxies are ${pctStr}% farther apart as space stretches. Gravity keeps the Milky Way intact (${state.solOrbits.toFixed(2)} solar laps), while pulling Andromeda ${closedStr} closer.`;
  }
  return `Distant space has stretched by ${pctStr}%. Past ~3.5B years, our galaxy view is a simplified preview — Andromeda's gravity will begin reshaping the Milky Way.`;
}

// Piecewise slider mapping so Today, 1B, 4.5B, and 10B yrs sit at intuitive visual ticks
export function sliderToDeltaYears(u) {
  const clamped = Math.max(0, Math.min(1, Number(u) || 0));
  if (clamped <= 0.001) return 0;
  // Purely monotonic smooth power curve: u = 0 -> 0, u = 0.35 -> ~1B, u = 0.68 -> ~4.5B, u = 1.0 -> 10B
  return Math.min(MAX_COSMIC_DELTA_YEARS, MAX_COSMIC_DELTA_YEARS * Math.pow(clamped, 2.2));
}

export function deltaYearsToSlider(deltaYears) {
  if (!Number.isFinite(deltaYears) || deltaYears <= 0) return 0;
  const frac = Math.max(0, Math.min(1, deltaYears / MAX_COSMIC_DELTA_YEARS));
  return Math.pow(frac, 1 / 2.2);
}

// Backward-compatible alias
export const formatCosmicEpoch = formatCompactEpochPill;
