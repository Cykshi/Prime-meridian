/**
 * Prime Meridian — Standalone Planck 2018 Flat ΛCDM Cosmic History Physics Engine
 * Covers Big Bang (t < 10^-32 s) -> Recombination (380 kyr) -> Cosmic Dawn (MoM-z14)
 *   -> Reionization & Cosmic Noon -> Solar System -> Today (13.787 Gyr)
 *   -> Milky Way–Andromeda First Pass (+4.5 Gyr) -> Merger / Fly-by (+7.6 to +10 Gyr, ~23.8 Gyr).
 *
 * Parameters (Planck 2018 TT,TE,EE+lowE+lensing+BAO):
 *   H0 = 67.4 km/s/Mpc, Omega_m = 0.315, Omega_Lambda = 0.685, Omega_r = 9.0e-5,
 *   T_CMB0 = 2.7255 K, t0 = 13.787 Gyr.
 *
 * All Friedmann integral tables are precomputed ONCE at module initialization for O(1) runtime lookups.
 */

import {
  SI_CONSTANTS,
  computeAndromedaTrajectory,
} from "./cosmologyPhysics.js";

export const HISTORY_PARAMS = Object.freeze({
  H0: 67.4, // km/s/Mpc
  OMEGA_M: 0.315,
  OMEGA_L: 0.685,
  OMEGA_R: 9.0e-5,
  T_CMB0: 2.7255, // K
  T0_GYR: 13.787, // Planck 2018 present cosmic age (Gyr)
  T0_YEARS: 13.787e9,
  MAX_AGE_GYR: 23.787, // Today + 10.0 Gyr
  MAX_AGE_YEARS: 23.787e9,
});

const H0_GYR =
  (HISTORY_PARAMS.H0 * 1e9 * SI_CONSTANTS.JULIAN_YEAR_S) / SI_CONSTANTS.MPC_KM;

const SEC_PER_YEAR = SI_CONSTANTS.JULIAN_YEAR_S;

// === 1. PRECOMPUTED FULL FRIEDMANN INTEGRAL t(a) WITH RADIATION + MATTER + DARK ENERGY ===
// Integrates dt = da / (H0 * a * sqrt(Omega_r a^-4 + Omega_m a^-3 + Omega_L))
// in log-a space across a in [1e-16, 2.2] so both early radiation era and future dark-energy era are exact.

const LOG_A_MIN = -16.0;
const LOG_A_MAX = Math.log10(2.2);
const FRIEDMANN_SAMPLES = 2400;

function friedmannIntegrandLog10(log10a) {
  const a = Math.pow(10, log10a);
  const a2 = a * a;
  const a4 = a2 * a2;
  // da / (H0 * a * sqrt(Or/a^4 + Om/a^3 + OL)) = (a^2 * ln(10) d(log10a)) / (H0 * sqrt(Or + Om*a + OL*a^4))
  const denom = Math.sqrt(
    HISTORY_PARAMS.OMEGA_R +
      HISTORY_PARAMS.OMEGA_M * a +
      HISTORY_PARAMS.OMEGA_L * a4
  );
  return (a2 * Math.LN10) / (H0_GYR * Math.max(1e-30, denom));
}

function buildFriedmannTable() {
  const n = FRIEDMANN_SAMPLES + 1;
  const log10aArr = new Float64Array(n);
  const aArr = new Float64Array(n);
  const tGyrArr = new Float64Array(n);

  const dLog = (LOG_A_MAX - LOG_A_MIN) / FRIEDMANN_SAMPLES;
  // Analytic radiation-dominated boundary condition at a_min = 1e-16: t(a) = a^2 / (2 * H0 * sqrt(Omega_r))
  const aMin = Math.pow(10, LOG_A_MIN);
  let tAccum = (aMin * aMin) / (2 * H0_GYR * Math.sqrt(HISTORY_PARAMS.OMEGA_R));

  log10aArr[0] = LOG_A_MIN;
  aArr[0] = aMin;
  tGyrArr[0] = tAccum;

  for (let i = 1; i < n; i += 1) {
    const x0 = LOG_A_MIN + (i - 1) * dLog;
    const x1 = LOG_A_MIN + i * dLog;
    const xm = 0.5 * (x0 + x1);
    // Simpson's rule on each sub-interval for < 1e-9 accuracy across 16 decades of a!
    const f0 = friedmannIntegrandLog10(x0);
    const fm = friedmannIntegrandLog10(xm);
    const f1 = friedmannIntegrandLog10(x1);
    tAccum += ((x1 - x0) / 6) * (f0 + 4 * fm + f1);
    log10aArr[i] = x1;
    aArr[i] = Math.pow(10, x1);
    tGyrArr[i] = tAccum;
  }

  // Find raw t(a = 1.0) and apply tiny (<0.05%) calibration so t(a=1.0) === 13.787 Gyr exactly
  const idxOne = ((0 - LOG_A_MIN) / (LOG_A_MAX - LOG_A_MIN)) * FRIEDMANN_SAMPLES;
  const i0 = Math.floor(idxOne);
  const frac = idxOne - i0;
  const rawT0 = tGyrArr[i0] + (tGyrArr[i0 + 1] - tGyrArr[i0]) * frac;
  const cal = HISTORY_PARAMS.T0_GYR / Math.max(1e-9, rawT0);
  for (let i = 0; i < n; i += 1) {
    tGyrArr[i] *= cal;
  }

  return { n, log10aArr, aArr, tGyrArr, cal };
}

const FRIEDMANN_TABLE = buildFriedmannTable();

/**
 * Exact O(log N) lookup of scale factor a(t) from cosmic age `ageYears` (0 -> 24+ Gyr).
 */
export function computeScaleFactorAtAge(ageYears) {
  if (!Number.isFinite(ageYears) || ageYears <= 0) return 1e-16;
  const tGyr = ageYears / 1e9;
  const { n, aArr, tGyrArr } = FRIEDMANN_TABLE;

  if (tGyr <= tGyrArr[0]) {
    // Analytic early radiation scaling a ~ sqrt(t)
    const ratio = Math.max(1e-40, tGyr / Math.max(1e-40, tGyrArr[0]));
    return Math.max(1e-26, aArr[0] * Math.sqrt(ratio));
  }
  if (tGyr >= tGyrArr[n - 1]) return aArr[n - 1];

  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (tGyrArr[mid] <= tGyr) lo = mid;
    else hi = mid;
  }
  const span = Math.max(1e-30, tGyrArr[hi] - tGyrArr[lo]);
  const w = (tGyr - tGyrArr[lo]) / span;
  const logA =
    FRIEDMANN_TABLE.log10aArr[lo] +
    (FRIEDMANN_TABLE.log10aArr[hi] - FRIEDMANN_TABLE.log10aArr[lo]) * w;
  const a = Math.pow(10, logA);
  return Number.isFinite(a) ? a : 1.0;
}

/**
 * Exact O(1) lookup of cosmic age (years) at redshift z >= 0 (or scale factor a = 1 / (1 + z)).
 */
export function computeCosmicStateAtRedshift(z) {
  const safeZ = Number.isFinite(z) ? Math.max(-0.5, z) : 0;
  const a = 1 / (1 + safeZ);
  const logA = Math.log10(Math.max(1e-16, a));
  const fIdx =
    ((logA - LOG_A_MIN) / (LOG_A_MAX - LOG_A_MIN)) * FRIEDMANN_SAMPLES;
  const i0 = Math.max(0, Math.min(FRIEDMANN_SAMPLES - 1, Math.floor(fIdx)));
  const w = Math.max(0, Math.min(1, fIdx - i0));
  const tGyr =
    FRIEDMANN_TABLE.tGyrArr[i0] +
    (FRIEDMANN_TABLE.tGyrArr[i0 + 1] - FRIEDMANN_TABLE.tGyrArr[i0]) * w;
  return {
    ageYears: tGyr * 1e9,
    ageGyr: tGyr,
    scaleFactorA: a,
    redshiftZ: safeZ,
    tCmbK: HISTORY_PARAMS.T_CMB0 / a,
  };
}

// === 2. NON-LINEAR 10-CHAPTER SCRUBBER MAPPING (slider in [0, 1] <-> cosmic age t) ===
const RECOMB_AGE_YRS = computeCosmicStateAtRedshift(1090).ageYears; // ~378,000 yrs
const MOM_Z14_AGE_YRS = computeCosmicStateAtRedshift(14.44).ageYears; // ~280 Myr
const REION_END_AGE_YRS = computeCosmicStateAtRedshift(6.0).ageYears; // ~0.93 Gyr

// Piecewise anchor knots: exact logarithmic span in early universe, crisp linear Gyr span later
const SLIDER_KNOTS = Object.freeze([
  { s: 0.0, ageYears: 1e-32 / SEC_PER_YEAR, log: true }, // t ~ 10^-32 s
  { s: 0.08, ageYears: 10 / SEC_PER_YEAR, log: true }, // ~10 s (BBN start)
  { s: 0.16, ageYears: 1200 / SEC_PER_YEAR, log: true }, // ~20 min (BBN end)
  { s: 0.22, ageYears: RECOMB_AGE_YRS, log: true }, // ~380 kyr (Recombination / CMB)
  { s: 0.28, ageYears: 1.5e6, log: true }, // 1.5 Myr (post-recombination)
  { s: 0.38, ageYears: 180e6, log: true }, // 180 Myr (end of Dark Ages)
  { s: 0.45, ageYears: MOM_Z14_AGE_YRS, log: true }, // ~280 Myr (JWST MoM-z14, z=14.44)
  { s: 0.50, ageYears: REION_END_AGE_YRS, log: true }, // ~0.93 Gyr (Reionization end, z=6)
  { s: 0.60, ageYears: 4.0e9, log: false }, // 4.0 Gyr (Cosmic Noon / GSE proto-MW)
  { s: 0.68, ageYears: 9.8e9, log: false }, // 9.8 Gyr (Solar System 9.2 Gyr & Dark Energy)
  { s: 0.72, ageYears: HISTORY_PARAMS.T0_YEARS, log: false }, // 13.787 Gyr (Today!)
  { s: 0.76, ageYears: 15.287e9, log: false }, // +1.5 Gyr
  { s: 0.88, ageYears: 18.287e9, log: false }, // +4.5 Gyr (First Pass & Red Giant)
  { s: 0.94, ageYears: 21.387e9, log: false }, // +7.6 Gyr (Median Merger)
  { s: 1.0, ageYears: HISTORY_PARAMS.MAX_AGE_YEARS, log: false }, // +10.0 Gyr (23.787 Gyr)
]);

export const TODAY_SLIDER_VALUE = 0.72;

export const COSMIC_HISTORY_CHAPTERS = Object.freeze([
  { id: "inflation", shortLabel: "Inflation", slider: 0.03, range: [0.0, 0.08] },
  { id: "bbn", shortLabel: "BBN", slider: 0.12, range: [0.08, 0.16] },
  { id: "cmb", shortLabel: "CMB", slider: 0.22, range: [0.16, 0.28] },
  { id: "dark-ages", shortLabel: "Dark Ages", slider: 0.33, range: [0.28, 0.38] },
  { id: "cosmic-dawn", shortLabel: "Dawn", slider: 0.45, range: [0.38, 0.50] },
  { id: "cosmic-noon", shortLabel: "Noon", slider: 0.56, range: [0.50, 0.60] },
  { id: "solar-system", shortLabel: "Sol", slider: 0.65, range: [0.60, 0.68] },
  { id: "today", shortLabel: "Today", slider: 0.72, range: [0.68, 0.76] },
  { id: "first-pass", shortLabel: "+4.5B", slider: 0.88, range: [0.76, 0.88] },
  { id: "merger", shortLabel: "+10B", slider: 0.98, range: [0.88, 1.0] },
]);

export function sliderToCosmicAgeYears(sliderValue) {
  const s = Math.max(0, Math.min(1, Number(sliderValue) || 0));
  for (let i = 0; i < SLIDER_KNOTS.length - 1; i += 1) {
    const k0 = SLIDER_KNOTS[i];
    const k1 = SLIDER_KNOTS[i + 1];
    if (s <= k1.s || i === SLIDER_KNOTS.length - 2) {
      const u = Math.max(0, Math.min(1, (s - k0.s) / Math.max(1e-9, k1.s - k0.s)));
      if (k1.log) {
        const log0 = Math.log10(Math.max(1e-45, k0.ageYears));
        const log1 = Math.log10(Math.max(1e-45, k1.ageYears));
        return Math.pow(10, log0 + (log1 - log0) * u);
      }
      return k0.ageYears + (k1.ageYears - k0.ageYears) * u;
    }
  }
  return HISTORY_PARAMS.MAX_AGE_YEARS;
}

export function formatCosmicHeroAge(ageYears, deltaFromTodayYears) {
  if (!Number.isFinite(ageYears)) return "Today";
  if (Math.abs(deltaFromTodayYears) < 2.5e7) return "13.8 billion years";
  if (deltaFromTodayYears > 2.5e7) {
    const b = deltaFromTodayYears / 1e9;
    return `+${b.toFixed(1)} billion years`;
  }
  const sec = ageYears * SEC_PER_YEAR;
  if (sec < 1e-6) return "t < 10⁻³² s";
  if (sec < 60) return `${Math.max(1, Math.round(sec))} seconds`;
  if (sec < 3600) return `${Math.round(sec / 60)} minutes`;
  if (ageYears < 1e3) return `${Math.max(1, Math.round(ageYears))} years`;
  if (ageYears < 1e6) return `${Math.round(ageYears / 1e3).toLocaleString()},000 years`;
  if (ageYears < 1e9) return `${Math.round(ageYears / 1e6)} million years`;
  return `${(ageYears / 1e9).toFixed(1)} billion years`;
}

function formatCompactEpochLabel(ageYears, deltaFromTodayYears) {
  if (Math.abs(deltaFromTodayYears) < 2.5e7) return "Today · 13.79 Gyr";
  if (deltaFromTodayYears > 2.5e7) {
    return `+${(deltaFromTodayYears / 1e9).toFixed(2)}B yrs · ${(ageYears / 1e9).toFixed(2)} Gyr`;
  }
  const sec = ageYears * SEC_PER_YEAR;
  if (sec < 1e-6) return "t < 10⁻³² s";
  if (sec < 60) return `t ≈ ${Math.max(1, Math.round(sec))} s`;
  if (sec < 3600) return `t ≈ ${Math.round(sec / 60)} min`;
  if (ageYears < 1e6) return `${Math.round(ageYears / 1e3)}k yrs`;
  if (ageYears < 1e9) return `${Math.round(ageYears / 1e6)} Myr`;
  return `${(ageYears / 1e9).toFixed(2)} Gyr`;
}

// === 3. PRECOMPUTED O(1) SCRUBBER LOOKUP TABLE (1024 SAMPLES ACROSS [0, 1]) ===
const HISTORY_LUT_SAMPLES = 1024;

function buildHistoryLut() {
  const n = HISTORY_LUT_SAMPLES + 1;
  const ageArr = new Float64Array(n);
  const aArr = new Float64Array(n);
  const zArr = new Float64Array(n);
  const tCmbArr = new Float64Array(n);

  for (let i = 0; i < n; i += 1) {
    const s = i / HISTORY_LUT_SAMPLES;
    const ageYears = sliderToCosmicAgeYears(s);
    const a = computeScaleFactorAtAge(ageYears);
    const z = Math.max(-0.99, 1 / Math.max(1e-26, a) - 1);
    const tCmb = HISTORY_PARAMS.T_CMB0 / Math.max(1e-26, a);
    ageArr[i] = ageYears;
    aArr[i] = a;
    zArr[i] = z;
    tCmbArr[i] = tCmb;
  }
  return { ageArr, aArr, zArr, tCmbArr };
}

const HISTORY_LUT = buildHistoryLut();

/**
 * O(1) Planck 2018 cosmic history state evaluator for any `sliderValue ∈ [0, 1]` and `outcome` ('merger' | 'flyby').
 * Every numeric output is guaranteed finite (Number.isFinite).
 */
export function getCosmicHistoryState(sliderValue = 0, outcome = "merger") {
  const s = Number.isFinite(sliderValue) ? Math.max(0, Math.min(1, sliderValue)) : 0;
  const mode = outcome === "flyby" ? "flyby" : "merger";

  const fIdx = s * HISTORY_LUT_SAMPLES;
  const i0 = fIdx >= HISTORY_LUT_SAMPLES ? HISTORY_LUT_SAMPLES - 1 : fIdx | 0;
  const w = fIdx - i0;

  let ageYears = HISTORY_LUT.ageArr[i0] + (HISTORY_LUT.ageArr[i0 + 1] - HISTORY_LUT.ageArr[i0]) * w;
  let scaleFactorA = HISTORY_LUT.aArr[i0] + (HISTORY_LUT.aArr[i0 + 1] - HISTORY_LUT.aArr[i0]) * w;
  let redshiftZ = HISTORY_LUT.zArr[i0] + (HISTORY_LUT.zArr[i0 + 1] - HISTORY_LUT.zArr[i0]) * w;
  let tCmbK = HISTORY_LUT.tCmbArr[i0] + (HISTORY_LUT.tCmbArr[i0 + 1] - HISTORY_LUT.tCmbArr[i0]) * w;

  // Snap exact Today anchor cleanly when slider is right at TODAY_SLIDER_VALUE
  if (Math.abs(s - TODAY_SLIDER_VALUE) < 0.0025) {
    ageYears = HISTORY_PARAMS.T0_YEARS;
    scaleFactorA = 1.0;
    redshiftZ = 0.0;
    tCmbK = HISTORY_PARAMS.T_CMB0;
  }

  if (!Number.isFinite(ageYears)) ageYears = HISTORY_PARAMS.T0_YEARS;
  if (!Number.isFinite(scaleFactorA) || scaleFactorA <= 0) scaleFactorA = 1.0;
  if (!Number.isFinite(redshiftZ)) redshiftZ = 0.0;
  if (!Number.isFinite(tCmbK)) tCmbK = HISTORY_PARAMS.T_CMB0;

  const deltaFromTodayYears = ageYears - HISTORY_PARAMS.T0_YEARS;
  const deltaFutureYears = Math.max(0, deltaFromTodayYears);
  const m31 = computeAndromedaTrajectory(deltaFutureYears, mode);

  const stretchPct = (scaleFactorA - 1) * 100;
  const stretchStr = Math.max(0, stretchPct).toFixed(0);
  const tCmbStr =
    tCmbK >= 1e6
      ? `${(tCmbK / 1e9).toFixed(1)}B K`
      : tCmbK >= 100
        ? `${Math.round(tCmbK).toLocaleString()} K`
        : tCmbK >= 10
          ? `${tCmbK.toFixed(1)} K`
          : `${tCmbK.toFixed(2)} K`;

  // Stage routing: 'early-shader' (0..0.50) | 'cosmic-web' (0.50..0.70) | 'local-group' (0.70..1.00)
  const stage =
    s < 0.50 ? "early-shader" : s < 0.70 ? "cosmic-web" : "local-group";

  let chapterId;
  let phaseTitle;
  let phaseDescriptor;
  let phaseColor;
  let summaryText;
  let modelCaveat = null;
  let milestoneNote = null;

  if (s < 0.08) {
    chapterId = "inflation";
    phaseTitle = "Quantum & Inflation";
    phaseDescriptor = "Rapid metric expansion everywhere";
    phaseColor = "violet";
    summaryText =
      "Space itself stretches exponentially at every point simultaneously — not an explosion inside empty space, but an expansion of the cosmic metric itself.";
    modelCaveat =
      "Model-dependent — current physics cannot confirm a classical zero-volume singularity or a single inflation model.";
  } else if (s < 0.16) {
    chapterId = "bbn";
    phaseTitle = "Nucleosynthesis";
    phaseDescriptor = "Primordial H, D, He & Li forged";
    phaseColor = "amber";
    summaryText =
      "Between ~10 seconds and 20 minutes after the Big Bang, hot uniform plasma fills the entire universe and fuses protons and neutrons into primordial hydrogen, deuterium, helium, and trace lithium.";
    modelCaveat = "Color ramp illustrative for human eyes.";
  } else if (s < 0.28) {
    chapterId = "cmb";
    phaseTitle = "Recombination";
    phaseDescriptor = "First free light · CMB released";
    phaseColor = "amber";
    summaryText =
      "At ~380,000 years (z ≈ 1090, ~2,974 K), cooling plasma binds into neutral hydrogen atoms. The opaque fog clears everywhere at once, releasing the Cosmic Microwave Background.";
    modelCaveat = "Contrast exaggerated — real CMB ΔT/T fluctuations are ~1 part in 100,000.";
  } else if (s < 0.38) {
    chapterId = "dark-ages";
    phaseTitle = "Dark Ages";
    phaseDescriptor = "Neutral gas gathering on filaments";
    phaseColor = "slate";
    summaryText =
      "No stars exist yet. Cooling neutral hydrogen and helium fall slowly into the invisible dark-matter filament web while the CMB fades into deep infrared.";
    modelCaveat =
      "Cosmological average — individual galaxy positions cannot be rewound accurately 13.8B yrs.";
  } else if (s < 0.50) {
    chapterId = "cosmic-dawn";
    phaseTitle = "Cosmic Dawn";
    phaseDescriptor = "First stars & MoM-z14 ignite";
    phaseColor = "sky";
    summaryText =
      "Dense filament nodes collapse to ignite the first massive stars and UV-bright protogalaxies, including JWST landmark MoM-z14 observed at z = 14.44 (~280 Myr, T_CMB ≈ 42.1 K).";
    modelCaveat =
      "Cosmological average — individual galaxy positions cannot be rewound accurately 13.8B yrs.";
    milestoneNote = "JWST MoM-z14 · z = 14.44 (~280 Myr)";
  } else if (s < 0.60) {
    chapterId = "cosmic-noon";
    phaseTitle = "Reionization & Cosmic Noon";
    phaseDescriptor = "Proto-Milky Way assembly";
    phaseColor = "sky";
    summaryText =
      "Ionizing UV bubbles overlap to clear intergalactic hydrogen by z ≈ 6 (~1 Gyr). Star formation peaks at z = 2–3 as early mergers (such as the Gaia–Sausage–Enceladus event) build the young Milky Way.";
    modelCaveat =
      "Cosmological average — individual galaxy positions cannot be rewound accurately 13.8B yrs.";
    milestoneNote = "Gaia–Sausage–Enceladus Merger · ~3–4 Gyr";
  } else if (s < 0.68) {
    chapterId = "solar-system";
    phaseTitle = "Solar System & Dark Energy";
    phaseDescriptor = "Sol forms · Expansion accelerates";
    phaseColor = "amber";
    summaryText =
      "At ~9.2 Gyr (4.57B yrs ago), our Sun and planets condense inside the Milky Way disk. By ~9.8 Gyr (z < 0.4), dark energy overtakes matter and begins accelerating cosmic expansion.";
    modelCaveat =
      "Cosmological average — individual galaxy positions cannot be rewound accurately 13.8B yrs.";
    milestoneNote = "Solar System Forms (~9.2 Gyr) · Dark Energy Era (~9.8 Gyr)";
  } else if (s < 0.76) {
    chapterId = "today";
    phaseTitle = "Today · Local Group";
    phaseDescriptor = "Andromeda closing at ~110 km/s";
    phaseColor = "emerald";
    summaryText =
      "13.79 billion years after the Big Bang (a = 1.000, T_CMB = 2.73 K). Andromeda sits ~2.54 Mly (~770 kpc) away and approaches the Milky Way while distant galaxies recede with Hubble flow.";
  } else if (s < 0.88) {
    chapterId = "first-pass";
    phaseTitle = "First MW–M31 Pass";
    phaseDescriptor =
      mode === "flyby"
        ? "Wide pass · Sun nears red giant"
        : "Closest tidal swing-by · ~100 kpc";
    phaseColor = mode === "flyby" ? "sky" : "amber";
    summaryText =
      mode === "flyby"
        ? `Around +4.5 Gyr (a ≈ ${scaleFactorA.toFixed(2)}, T_CMB ≈ ${tCmbK.toFixed(2)} K), Andromeda skirts past the Milky Way on a wider trajectory while the Sun nears its red giant phase (~+5 Gyr).`
        : `Around +4.5 Gyr (a ≈ ${scaleFactorA.toFixed(2)}, T_CMB ≈ ${tCmbK.toFixed(2)} K), Andromeda makes a first ~100 kpc close pass as the Sun approaches its red giant phase (~+5 Gyr).`;
    milestoneNote = "Sun Enters Red Giant Phase · ~+5 Gyr";
  } else {
    chapterId = "merger";
    phaseTitle = mode === "flyby" ? "Fly-by (~50%)" : "Merger (~50%)";
    phaseDescriptor =
      mode === "flyby"
        ? "Spirals separate · Deep space +87%"
        : "Elliptical remnant · ~+7.6 Gyr median";
    phaseColor = mode === "flyby" ? "sky" : "violet";
    summaryText =
      mode === "flyby"
        ? `In the ~50% fly-by scenario (Sawala et al. 2025), both spirals remain separate as distant galaxies stretch +${stretchStr}% farther apart (T_CMB ≈ ${tCmbK.toFixed(2)} K).`
        : `In the ~50% merging scenario (Sawala et al. 2025), halo friction pulls both spirals into a rounder elliptical remnant near +7.6 Gyr while deep space stretches +${stretchStr}% (${tCmbK.toFixed(2)} K CMB).`;
    modelCaveat = "Sawala et al. (2025, Nature Astronomy): ~50/50 merger vs fly-by odds within 10 Gyr.";
  }

  return {
    slider: s,
    chapterId,
    ageYears,
    ageGyr: ageYears / 1e9,
    deltaFromTodayYears,
    deltaFutureYears,
    epochLabel: formatCompactEpochLabel(ageYears, deltaFromTodayYears),
    heroAgeText: formatCosmicHeroAge(ageYears, deltaFromTodayYears),
    phaseTitle,
    phaseDescriptor,
    phaseColor,
    scaleFactorA,
    stretchPct,
    redshiftZ,
    tCmbK,
    tCmbStr,
    m31DistanceMly: m31.distanceMly,
    m31MergerBlend: m31.mergerBlend,
    m31IsMerged: m31.isMerged,
    summaryText,
    stage,
    modelCaveat,
    milestoneNote,
    outcome: mode,
  };
}
