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
 * Single-Source-of-Truth 3D Galaxy Trajectories (`getGalaxyStateAtEpoch`):
 *   - Shared MW–M31 barycentric Local Group frame (anchored at MW(0) = [0,0,0])
 *   - Bound Local Group members (MW, LMC, SMC, M31, M33) NEVER expand with a(t)
 *   - LMC & binary companion SMC orbit MW on a high-inclination (~78 deg) polar
 *     decaying spiral and softly accrete into the MW halo around ~2.0–2.5 Gyr
 *   - M33 (Triangulum) orbits the moving M31 center in both Merger & Fly-by modes
 *   - Unbound external galaxies (Centaurus A, Whirlpool, Sombrero, M87, TON 618)
 *     expand strictly radially in physical units FIRST: r_phys(t) = a(t) * r0_phys,
 *     then map through strictly monotonic log compression `mapGalaxyDistToScene`.
 */

const TWO_PI = Math.PI * 2;

export const SI_CONSTANTS = Object.freeze({
  PARSEC_M: 3.085677581491367e16, // IAU 2012 exact (m)
  MPC_KM: 3.085677581491367e19, // 1 Mpc in km
  LY_M: 9.4607304725808e15, // 1 Julian light-year in m
  LY_KM: 9.4607304725808e12, // 1 Julian light-year in km
  JULIAN_YEAR_S: 365.25 * 86400, // 31,557,600 s
  KM_S_TO_KPC_PER_MYR: 1.0227121650537077e-3,
  SOLAR_MU_KM3_S2: 1.3271244e11, // GM_sun (km^3 / s^2)
});

export const COSMO_PARAMS = Object.freeze({
  H0: 67.4, // km s^-1 Mpc^-1 (Planck 2018)
  OMEGA_M: 0.315,
  OMEGA_L: 0.685,
  T_CMB0: 2.7255, // Kelvin
  SOLAR_RADIUS_KPC: 8.2, // R0 (kpc)
  SOLAR_VEL_KMS: 230.0, // v0 (km/s) -> T0 = 219.03 Myr
  SPIRAL_PATTERN_KMS_KPC: 27.0, // Ωp (km/s/kpc) -> Tp = 227.55 Myr
  M31_D0_MLY: 2.54, // 2.54 Mly (~778 kpc)
  M31_VR0_KMS: -110.0, // -110 km/s radial approach today
  MW_MASS_SOLAR: 1.15e12,
  M31_MASS_SOLAR: 1.5e12,
  LOCAL_GROUP_MASS_SOLAR: 2.65e12, // M_MW + M_M31
});

// Mass fractions for MW–M31 shared barycenter
export const MW_BARY_FRAC =
  COSMO_PARAMS.M31_MASS_SOLAR /
  (COSMO_PARAMS.MW_MASS_SOLAR + COSMO_PARAMS.M31_MASS_SOLAR); // ~0.566
export const M31_BARY_FRAC = 1 - MW_BARY_FRAC; // ~0.434

export const H0_GYR =
  (COSMO_PARAMS.H0 * 1e9 * SI_CONSTANTS.JULIAN_YEAR_S) / SI_CONSTANTS.MPC_KM;

export const T0_GYR =
  (2 / (3 * H0_GYR * Math.sqrt(COSMO_PARAMS.OMEGA_L))) *
  Math.asinh(Math.sqrt(COSMO_PARAMS.OMEGA_L / COSMO_PARAMS.OMEGA_M));

export const OMEGA_SOL_RAD_PER_MYR =
  (COSMO_PARAMS.SOLAR_VEL_KMS * SI_CONSTANTS.KM_S_TO_KPC_PER_MYR) /
  COSMO_PARAMS.SOLAR_RADIUS_KPC;
export const SOLAR_ORBIT_PERIOD_MYR = TWO_PI / OMEGA_SOL_RAD_PER_MYR;

export const OMEGA_PATTERN_RAD_PER_MYR =
  COSMO_PARAMS.SPIRAL_PATTERN_KMS_KPC * SI_CONSTANTS.KM_S_TO_KPC_PER_MYR;
export const SPIRAL_PATTERN_PERIOD_MYR = TWO_PI / OMEGA_PATTERN_RAD_PER_MYR;

const MYR_SEC = 1e6 * SI_CONSTANTS.JULIAN_YEAR_S;
const MLY_KM = 1e6 * SI_CONSTANTS.LY_KM;
const KMS_TO_MLY_PER_MYR = MYR_SEC / MLY_KM; // ~3.33564e-6 Mly/Myr per km/s
const MU_LG_MLY3_MYR2 =
  SI_CONSTANTS.SOLAR_MU_KM3_S2 *
  COSMO_PARAMS.LOCAL_GROUP_MASS_SOLAR *
  ((MYR_SEC * MYR_SEC) / (MLY_KM * MLY_KM * MLY_KM));

export const MAX_COSMIC_DELTA_YEARS = 10e9; // +10 Gyr

export const COSMIC_OUTCOMES = Object.freeze([
  { id: "merger", label: "Merger (~50%)" },
  { id: "flyby", label: "Fly-by (~50%)" },
]);

export const COSMIC_TIME_PRESETS = Object.freeze([
  { id: "today", label: "Today", deltaYears: 0 },
  { id: "1m", label: "+1M", deltaYears: 1e6 },
  { id: "100m", label: "+100M", deltaYears: 1e8 },
  { id: "1b", label: "+1B", deltaYears: 1e9 },
  { id: "4.5b", label: "+4.5B", deltaYears: 4.5e9 },
  { id: "10b", label: "+10B", deltaYears: 10e9 },
]);

export const COSMIC_PLAYBACK_SPEEDS = Object.freeze([
  { id: "1m", label: "1M/s", yearsPerSec: 1e6, caption: "1 sec = 1 million years" },
  { id: "25m", label: "25M/s", yearsPerSec: 25e6, caption: "1 sec = 25 million years" },
  { id: "100m", label: "100M/s", yearsPerSec: 100e6, caption: "1 sec = 100 million years" },
  { id: "250m", label: "250M/s", yearsPerSec: 250e6, caption: "1 sec = 250 million years" },
]);

// === VECTOR HELPERS (ZERO DEPENDENCIES, PURE MATH) ===
function vNorm(v) {
  const m = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / m, v[1] / m, v[2] / m];
}

function vCross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function vDot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function vAdd(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function vSub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function vScale(v, s) {
  return [v[0] * s, v[1] * s, v[2] * s];
}

function vLen(v) {
  return Math.hypot(v[0], v[1], v[2]);
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-9, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Strictly monotonic C-infinity log compression from true physical distance (Mly) -> Three.js scene units.
 * Derivative d/dr = 620 / (0.06 + r) > 0 for all r >= 0.
 * Guarantees strict radial ordering:
 *   MW (0) < LMC (814) < SMC (907) < M31 (2337) < M33 (2454) < Centaurus A (3288)
 *     < Whirlpool (3875) < Sombrero (3877) < M87 (4212) < TON 618 (7479)
 */
export function mapGalaxyDistToScene(distMly) {
  if (!Number.isFinite(distMly) || distMly <= 0) return 0;
  return 620 * Math.log1p(distMly / 0.06);
}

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

function normalizeAngleRad(rad) {
  const m = rad % TWO_PI;
  return m < 0 ? m + TWO_PI : m;
}

/**
 * 2D Planar + Vertical Lift RK4 Two-Body + Dynamical Friction Integrator for M31 (Andromeda).
 * Grounded in Sawala et al. (2025, Nature Astronomy):
 *  - 'merger' (~50%): first close pass ~4.5 Gyr (~0.36 Mly), halo friction turnaround, coalescence ~7.6 Gyr.
 *  - 'flyby'  (~50%): wider pass ~4.5 Gyr (~0.56 Mly) and arcs cleanly back outward through 10 Gyr.
 */
const M31_STEP_MYR = 5.0; // Strictly <= 10 Myr fixed sub-step
const M31_MAX_MYR = 10000.0; // +10 Gyr

function buildM31Table(outcome) {
  const isMerger = outcome !== "flyby";
  const steps = Math.round(M31_MAX_MYR / M31_STEP_MYR);
  const xArr = new Float64Array(steps + 1);
  const yArr = new Float64Array(steps + 1);
  const vxArr = new Float64Array(steps + 1);
  const vyArr = new Float64Array(steps + 1);
  const dArr = new Float64Array(steps + 1);

  const d0 = COSMO_PARAMS.M31_D0_MLY;
  const vtKms = isMerger ? 58.0 : 86.0;
  const rSoft = isMerger ? 0.24 : 0.28;
  const dragCoeff = isMerger ? 0.00046 : 0.00005;
  const haloOverlapR = 1.05;
  const muEff = MU_LG_MLY3_MYR2 * (isMerger ? 0.905 : 0.85);

  let x = d0;
  let y = 0;
  let vx = COSMO_PARAMS.M31_VR0_KMS * KMS_TO_MLY_PER_MYR;
  let vy = vtKms * KMS_TO_MLY_PER_MYR;

  xArr[0] = x;
  yArr[0] = y;
  vxArr[0] = vx;
  vyArr[0] = vy;
  dArr[0] = d0;

  const accel = (px, py, pvx, pvy) => {
    const r2 = px * px + py * py;
    const r = Math.sqrt(r2);
    const denom = Math.pow(r2 + rSoft * rSoft, 1.5);
    let ax = (-muEff * px) / denom;
    let ay = (-muEff * py) / denom;
    if (r < haloOverlapR) {
      const overlap = 1 - r / haloOverlapR;
      const drag = dragCoeff * (0.25 + 1.85 * overlap * overlap);
      ax -= drag * pvx;
      ay -= drag * pvy;
    }
    return [ax, ay];
  };

  for (let i = 1; i <= steps; i += 1) {
    const h = M31_STEP_MYR;
    const [a1x, a1y] = accel(x, y, vx, vy);

    const x2 = x + 0.5 * h * vx;
    const y2 = y + 0.5 * h * vy;
    const vx2 = vx + 0.5 * h * a1x;
    const vy2 = vy + 0.5 * h * a1y;
    const [a2x, a2y] = accel(x2, y2, vx2, vy2);

    const x3 = x + 0.5 * h * vx2;
    const y3 = y + 0.5 * h * vy2;
    const vx3 = vx + 0.5 * h * a2x;
    const vy3 = vy + 0.5 * h * a2y;
    const [a3x, a3y] = accel(x3, y3, vx3, vy3);

    const x4 = x + h * vx3;
    const y4 = y + h * vy3;
    const vx4 = vx + h * a3x;
    const vy4 = vy + h * a3y;
    const [a4x, a4y] = accel(x4, y4, vx4, vy4);

    x += (h / 6) * (vx + 2 * vx2 + 2 * vx3 + vx4);
    y += (h / 6) * (vy + 2 * vy2 + 2 * vy3 + vy4);
    vx += (h / 6) * (a1x + 2 * a2x + 2 * a3x + a4x);
    vy += (h / 6) * (a1y + 2 * a2y + 2 * a3y + a4y);

    // Smooth core relaxation into Milkomeda barycenter (~7.4 -> 10 Gyr) without zero-singularity kick
    if (isMerger && i * M31_STEP_MYR >= 7400) {
      const relax = Math.exp(-h * 0.0022);
      x *= relax;
      y *= relax;
      vx *= relax;
      vy *= relax;
    }

    const rNow = Math.hypot(x, y);
    xArr[i] = x;
    yArr[i] = y;
    vxArr[i] = vx;
    vyArr[i] = vy;
    dArr[i] = rNow;
  }

  return { steps, xArr, yArr, vxArr, vyArr, dArr };
}

const M31_TABLES = {
  merger: buildM31Table("merger"),
  flyby: buildM31Table("flyby"),
};

/**
 * Evaluate Andromeda (M31) relative two-body trajectory (MW -> M31) at deltaYears.
 */
export function computeAndromedaTrajectory(deltaYears, outcome = "merger") {
  const mode = outcome === "flyby" ? "flyby" : "merger";
  const d0 = COSMO_PARAMS.M31_D0_MLY;
  const table = M31_TABLES[mode];
  const safeYears = Number.isFinite(deltaYears)
    ? Math.max(0, Math.min(MAX_COSMIC_DELTA_YEARS, deltaYears))
    : 0;
  const deltaMyr = safeYears / 1e6;
  const deltaGyr = deltaMyr / 1000;

  if (deltaMyr === 0) {
    return {
      outcome: mode,
      distanceMly: d0,
      rawSepMly: d0,
      closedMly: 0,
      distanceFraction: 1.0,
      radialVelocityKms: COSMO_PARAMS.M31_VR0_KMS,
      localAlong: 1.0,
      localPerp: 0.0,
      localLift: 0.0,
      tangentAlong: -1.0,
      tangentPerp: 0.25,
      mergerBlend: 0.0,
      phaseId: "today",
      phaseLabel: "Closing in",
      isMerged: false,
    };
  }

  const exactIdx = deltaMyr / M31_STEP_MYR;
  const i0 = Math.min(table.steps - 1, Math.floor(exactIdx));
  const frac = exactIdx - i0;

  // Smooth cubic Hermite interpolation inside 5 Myr checkpoints
  const h = M31_STEP_MYR;
  const t2 = frac * frac;
  const t3 = t2 * frac;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + frac;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  const x =
    h00 * table.xArr[i0] +
    h10 * h * table.vxArr[i0] +
    h01 * table.xArr[i0 + 1] +
    h11 * h * table.vxArr[i0 + 1];
  const y =
    h00 * table.yArr[i0] +
    h10 * h * table.vyArr[i0] +
    h01 * table.yArr[i0 + 1] +
    h11 * h * table.vyArr[i0 + 1];
  const vx = table.vxArr[i0] + (table.vxArr[i0 + 1] - table.vxArr[i0]) * frac;
  const vy = table.vyArr[i0] + (table.vyArr[i0 + 1] - table.vyArr[i0]) * frac;

  const rawSepMly = Math.hypot(x, y);
  const distMly = Math.max(0.01, rawSepMly);
  const radialVelMlyMyr = rawSepMly > 1e-6 ? (x * vx + y * vy) / rawSepMly : 0;
  const radialVelocityKms = radialVelMlyMyr / KMS_TO_MLY_PER_MYR;

  const vMag = Math.max(1e-8, Math.hypot(vx, vy));
  const tangentAlong = vx / vMag;
  const tangentPerp = vy / vMag;

  const localAlong = x / d0;
  const localPerp = y / d0;
  const mergerBlend = mode === "merger" ? smoothstep(6.2, 8.2, deltaGyr) : 0.0;
  const localLift =
    0.075 *
    Math.sin(Math.min(Math.PI * 1.5, deltaGyr * 0.52)) *
    (1 - mergerBlend);

  let phaseId;
  let phaseLabel;
  if (mode === "merger") {
    if (deltaGyr < 3.8) {
      phaseId = "approach";
      phaseLabel = "Closing in";
    } else if (deltaGyr < 5.1) {
      phaseId = "first-pass";
      phaseLabel = "First close pass";
    } else if (deltaGyr < 6.8) {
      phaseId = "swing-back";
      phaseLabel = "Swinging back";
    } else if (deltaGyr < 8.1) {
      phaseId = "merging";
      phaseLabel = "Merging (~7.6B yrs)";
    } else {
      phaseId = "remnant";
      phaseLabel = "Elliptical remnant";
    }
  } else if (deltaGyr < 3.8) {
    phaseId = "approach";
    phaseLabel = "Closing in";
  } else if (deltaGyr < 5.3) {
    phaseId = "wide-pass";
    phaseLabel = "Wide fly-by pass";
  } else {
    phaseId = "receding-orbit";
    phaseLabel = "Wide orbit";
  }

  return {
    outcome: mode,
    distanceMly: distMly,
    rawSepMly,
    closedMly: Math.max(0, d0 - distMly),
    distanceFraction: Math.max(0, rawSepMly / d0),
    radialVelocityKms,
    localAlong,
    localPerp,
    localLift,
    tangentAlong,
    tangentPerp,
    mergerBlend,
    phaseId,
    phaseLabel,
    isMerged: mergerBlend > 0.65,
  };
}

// === SINGLE-SOURCE-OF-TRUTH GALAXY KINEMATICS & EXPANSION GEOMETRY ===

// Orthonormal basis for MW <-> M31 orbital plane (aligned with catalog M31 direction [1550, 260, -1100])
const M31_DIR0 = vNorm([1550, 260, -1100]);
const M31_PERP = vNorm(vCross([0, 1, 0], M31_DIR0));
const M31_LIFT = vNorm(vCross(M31_DIR0, M31_PERP));
const M31_TODAY_SCENE_DIST = mapGalaxyDistToScene(COSMO_PARAMS.M31_D0_MLY);
const M31_TODAY_PHYS_VEC = vScale(M31_DIR0, COSMO_PARAMS.M31_D0_MLY);
const M31_TODAY_SCENE_VEC = vScale(M31_DIR0, M31_TODAY_SCENE_DIST);

// Stationary MW–M31 barycenter in scene & physical coordinates (anchored so MW(0) = [0, 0, 0])
export const LOCAL_GROUP_BARYCENTER_PHYS = Object.freeze(
  vScale(M31_TODAY_PHYS_VEC, MW_BARY_FRAC)
);
export const LOCAL_GROUP_BARYCENTER_SCENE = Object.freeze(
  vScale(M31_TODAY_SCENE_VEC, MW_BARY_FRAC)
);

// LMC near-polar (~78 deg inclination relative to MW disk) orbital basis
const LMC_DIST0_MLY = 0.163;
const SMC_DIST0_MLY = 0.199;
const LMC_DIR0 = vNorm([-560, -210, 440]);
const SMC_DIR0 = vNorm([-450, -305, 595]);
// Construct orbital tangent strongly inclined over the MW poles (near-polar ~78 deg, avoiding MW disk & Sol)
const MW_DISK_POLE = vNorm([0.089, 0.974, 0.208]); // Matches MW tilt (0.21, 0, -0.09)
const LMC_POLAR_U = LMC_DIR0;
const LMC_POLAR_V = vNorm(
  vAdd(
    vScale(vSub(MW_DISK_POLE, vScale(LMC_POLAR_U, vDot(MW_DISK_POLE, LMC_POLAR_U))), 0.96),
    vScale(vNorm(vCross(MW_DISK_POLE, LMC_POLAR_U)), 0.28)
  )
);

// SMC binary companion offset relative to LMC at Today (t = 0)
const LMC_TODAY_SCENE_VEC = vScale(LMC_DIR0, mapGalaxyDistToScene(LMC_DIST0_MLY));
const SMC_TODAY_SCENE_VEC = vScale(SMC_DIR0, mapGalaxyDistToScene(SMC_DIST0_MLY));
const SMC_BIN0_SCENE = vSub(SMC_TODAY_SCENE_VEC, LMC_TODAY_SCENE_VEC);
const SMC_BIN_SCENE_R0 = vLen(SMC_BIN0_SCENE);
const SMC_BIN_U = vNorm(SMC_BIN0_SCENE);
const SMC_BIN_V = vNorm(vCross(LMC_POLAR_U, SMC_BIN_U));

const LMC_TODAY_PHYS_VEC = vScale(LMC_DIR0, LMC_DIST0_MLY);
const SMC_TODAY_PHYS_VEC = vScale(SMC_DIR0, SMC_DIST0_MLY);
const SMC_BIN_PHYS_R0 = vLen(vSub(SMC_TODAY_PHYS_VEC, LMC_TODAY_PHYS_VEC));

// Triangulum (M33) gently inclined (~24 deg) wide companion orbit attached to moving M31 center
const M33_REL0_DIR = vNorm([370, -120, 340]);
const M33_ORBIT_SCENE_R = 450; // Cleanly outside M31's 340 disk radius & strictly M31 < M33 < Centaurus A
const M33_ORBIT_PHYS_R = 0.72; // ~220 kpc physical M31–M33 separation
const M33_PLANE_NORMAL = vNorm([-0.14, 0.91, 0.39]); // ~24 deg inclination
const M33_ORBIT_U = M33_REL0_DIR;
const M33_ORBIT_V = vNorm(vCross(M33_PLANE_NORMAL, M33_ORBIT_U));

// Unbound external galaxies expanding strictly radially with Hubble flow r_phys(t) = a(t) * r0_phys
export const EXTERNAL_GALAXY_SPECS = Object.freeze({
  "centaurus-a": Object.freeze({
    id: "centaurus-a",
    name: "Centaurus A",
    dist0Mly: 12.0,
    dir: Object.freeze(vNorm([-1750, -340, 1280])),
  }),
  "whirlpool-galaxy": Object.freeze({
    id: "whirlpool-galaxy",
    name: "Whirlpool Galaxy (M51)",
    dist0Mly: 31.0,
    dir: Object.freeze(vNorm([1280, 620, 1780])),
  }),
  "sombrero-galaxy": Object.freeze({
    id: "sombrero-galaxy",
    name: "Sombrero Galaxy (M104)",
    dist0Mly: 31.1,
    dir: Object.freeze(vNorm([-1450, -220, -1820])),
  }),
  "m87-star": Object.freeze({
    id: "m87-star",
    name: "M87 (Virgo)",
    dist0Mly: 53.5,
    dir: Object.freeze(vNorm([-2650, 480, -450])),
  }),
  "ton-618": Object.freeze({
    id: "ton-618",
    name: "TON 618",
    dist0Mly: 10400.0,
    dir: Object.freeze(vNorm([2850, -520, -2250])),
  }),
});

export const BOUND_LOCAL_GROUP_IDS = Object.freeze([
  "milky-way",
  "lmc",
  "smc",
  "andromeda",
  "triangulum",
]);

export const EXTERNAL_GALAXY_IDS = Object.freeze(Object.keys(EXTERNAL_GALAXY_SPECS));

export const ALL_TRACKED_GALAXY_IDS = Object.freeze([
  ...BOUND_LOCAL_GROUP_IDS,
  ...EXTERNAL_GALAXY_IDS,
]);

function evalMwM31BarycentricPair(deltaYears, outcome) {
  const m31 = computeAndromedaTrajectory(deltaYears, outcome);
  const d0 = COSMO_PARAMS.M31_D0_MLY;
  // Physical separation vector MW -> M31 (Mly)
  const relPhys = [
    (m31.localAlong * M31_DIR0[0] +
      m31.localPerp * M31_PERP[0] +
      m31.localLift * M31_LIFT[0]) *
      d0,
    (m31.localAlong * M31_DIR0[1] +
      m31.localPerp * M31_PERP[1] +
      m31.localLift * M31_LIFT[1]) *
      d0,
    (m31.localAlong * M31_DIR0[2] +
      m31.localPerp * M31_PERP[2] +
      m31.localLift * M31_LIFT[2]) *
      d0,
  ];
  const rPhys = vLen(relPhys);
  const rScene =
    mapGalaxyDistToScene(rPhys) *
    (1 - smoothstep(0.76, 0.99, m31.mergerBlend) * 0.96);
  const relScene = rPhys > 1e-8 ? vScale(relPhys, rScene / rPhys) : [0, 0, 0];

  const mwPosPhys = vSub(LOCAL_GROUP_BARYCENTER_PHYS, vScale(relPhys, MW_BARY_FRAC));
  const m31PosPhys = vAdd(LOCAL_GROUP_BARYCENTER_PHYS, vScale(relPhys, M31_BARY_FRAC));

  const mwPosScene = vSub(LOCAL_GROUP_BARYCENTER_SCENE, vScale(relScene, MW_BARY_FRAC));
  const m31PosScene = vAdd(LOCAL_GROUP_BARYCENTER_SCENE, vScale(relScene, M31_BARY_FRAC));

  return {
    m31,
    mwPosPhys,
    m31PosPhys,
    mwPosScene,
    m31PosScene,
  };
}

/**
 * SINGLE SOURCE OF TRUTH for ALL galaxy 3D positions & trajectory curves.
 * Both the live animation loop AND the trajectory curve builder call this exact function,
 * guaranteeing every galaxy sits strictly on its drawn path across 0 -> 10 Gyr!
 *
 * Returns: { posPhys, posScene, visiblePhase, active, mergedFraction, opacity, isBound }
 */
export function getGalaxyStateAtEpoch(galaxyId, deltaYears = 0, outcome = "merger") {
  const safeYears = Number.isFinite(deltaYears)
    ? Math.max(0, Math.min(MAX_COSMIC_DELTA_YEARS, deltaYears))
    : 0;
  const deltaGyr = safeYears / 1e9;
  const mode = outcome === "flyby" ? "flyby" : "merger";

  // 1. Unbound External Galaxies: physical radial Hubble flow FIRST -> monotonic log compression
  const extSpec = EXTERNAL_GALAXY_SPECS[galaxyId];
  if (extSpec) {
    const a = computeClosedFormScaleFactor(safeYears);
    const rPhys = a * extSpec.dist0Mly;
    const rScene = mapGalaxyDistToScene(rPhys);
    return {
      posPhys: vScale(extSpec.dir, rPhys),
      posScene: vScale(extSpec.dir, rScene),
      visiblePhase: deltaGyr < 1e-4 ? "Today" : "Hubble flow expansion",
      active: true,
      mergedFraction: 0,
      opacity: 1,
      isBound: false,
      distPhysMly: rPhys,
      distScene: rScene,
    };
  }

  // 2. Shared MW–M31 Barycentric Local Group Frame (NEVER scales by a(t))
  const pair = evalMwM31BarycentricPair(safeYears, mode);

  if (galaxyId === "milky-way") {
    return {
      posPhys: pair.mwPosPhys,
      posScene: pair.mwPosScene,
      visiblePhase: pair.m31.isMerged ? "Milkomeda remnant" : "Bound Local Group",
      active: true,
      mergedFraction: pair.m31.mergerBlend,
      opacity: 1,
      isBound: true,
    };
  }

  if (galaxyId === "andromeda") {
    return {
      posPhys: pair.m31PosPhys,
      posScene: pair.m31PosScene,
      visiblePhase: pair.m31.phaseLabel,
      active: true,
      mergedFraction: pair.m31.mergerBlend,
      opacity: 1,
      isBound: true,
    };
  }

  // 3. LMC: Near-polar (~78 deg) decaying spiral relative to moving MW center -> accretes ~2.0-2.5 Gyr
  if (galaxyId === "lmc" || galaxyId === "smc") {
    const accreteGyr = 2.4;
    const uDecay = Math.min(1, deltaGyr / accreteGyr);
    // Smooth Chandrasekhar dynamical friction radius decay (stays cleanly outside MW core & Solar System early)
    const decayCurve = Math.pow(Math.max(0.04, 1 - 0.86 * uDecay * uDecay), 0.88);
    const rLmcPhys = LMC_DIST0_MLY * decayCurve;
    const rLmcScene = mapGalaxyDistToScene(rLmcPhys);
    // Increasing angular speed as orbital radius shrinks (~1.35 polar sweeps before accretion)
    const thetaLmc = TWO_PI * (0.44 * Math.min(deltaGyr, accreteGyr) + 0.085 * Math.pow(Math.min(deltaGyr, accreteGyr), 2));
    const cosT = Math.cos(thetaLmc);
    const sinT = Math.sin(thetaLmc);
    const lmcDirNow = [
      LMC_POLAR_U[0] * cosT + LMC_POLAR_V[0] * sinT,
      LMC_POLAR_U[1] * cosT + LMC_POLAR_V[1] * sinT,
      LMC_POLAR_U[2] * cosT + LMC_POLAR_V[2] * sinT,
    ];
    const lmcPosPhys = vAdd(pair.mwPosPhys, vScale(lmcDirNow, rLmcPhys));
    const lmcPosScene = vAdd(pair.mwPosScene, vScale(lmcDirNow, rLmcScene));

    if (galaxyId === "lmc") {
      const mergedFraction = smoothstep(1.9, 2.55, deltaGyr);
      const opacity = 1 - smoothstep(1.95, 2.6, deltaGyr);
      return {
        posPhys: lmcPosPhys,
        posScene: lmcPosScene,
        visiblePhase:
          deltaGyr < 1.9
            ? "Polar decaying orbit"
            : deltaGyr < 2.55
              ? "Accreting into MW halo"
              : "Accreted into Milky Way",
        active: deltaGyr < 2.6,
        mergedFraction,
        opacity,
        isBound: true,
      };
    }

    // SMC: Gravitationally bound binary companion orbiting LMC as both sink into MW halo
    const smcTheta = 3.6 * Math.min(deltaGyr, accreteGyr);
    const binScale = Math.max(0.28, 1 - 0.58 * uDecay);
    const cosB = Math.cos(smcTheta);
    const sinB = Math.sin(smcTheta);
    const binDir = [
      SMC_BIN_U[0] * cosB + SMC_BIN_V[0] * sinB,
      SMC_BIN_U[1] * cosB + SMC_BIN_V[1] * sinB,
      SMC_BIN_U[2] * cosB + SMC_BIN_V[2] * sinB,
    ];
    const smcPosPhys = vAdd(lmcPosPhys, vScale(binDir, SMC_BIN_PHYS_R0 * binScale));
    const smcPosScene = vAdd(lmcPosScene, vScale(binDir, SMC_BIN_SCENE_R0 * binScale));
    const mergedFraction = smoothstep(1.85, 2.5, deltaGyr);
    const opacity = 1 - smoothstep(1.88, 2.52, deltaGyr);
    return {
      posPhys: smcPosPhys,
      posScene: smcPosScene,
      visiblePhase:
        deltaGyr < 1.85
          ? "LMC binary companion"
          : deltaGyr < 2.5
            ? "Accreting into MW halo"
            : "Accreted into Milky Way",
      active: deltaGyr < 2.52,
      mergedFraction,
      opacity,
      isBound: true,
    };
  }

  // 4. Triangulum (M33): Wide gently inclined companion orbit attached to moving M31 center
  if (galaxyId === "triangulum") {
    const thetaM33 = 1.08 * deltaGyr; // ~5.8 Gyr outer halo orbital period around M31
    const cosM = Math.cos(thetaM33);
    const sinM = Math.sin(thetaM33);
    const relDir = [
      M33_ORBIT_U[0] * cosM + M33_ORBIT_V[0] * sinM,
      M33_ORBIT_U[1] * cosM + M33_ORBIT_V[1] * sinM,
      M33_ORBIT_U[2] * cosM + M33_ORBIT_V[2] * sinM,
    ];
    return {
      posPhys: vAdd(pair.m31PosPhys, vScale(relDir, M33_ORBIT_PHYS_R)),
      posScene: vAdd(pair.m31PosScene, vScale(relDir, M33_ORBIT_SCENE_R)),
      visiblePhase:
        mode === "merger" && pair.m31.isMerged
          ? "Orbiting Milkomeda"
          : "M31 companion orbit",
      active: true,
      mergedFraction: 0,
      opacity: 1,
      isBound: true,
    };
  }

  // Fallback
  return {
    posPhys: [0, 0, 0],
    posScene: [0, 0, 0],
    visiblePhase: "Unknown",
    active: true,
    mergedFraction: 0,
    opacity: 1,
    isBound: true,
  };
}

/**
 * Sample 3D scene path vertices using the EXACT `getGalaxyStateAtEpoch` evaluator.
 */
export function sampleGalaxyPathScene(
  galaxyId,
  outcome = "merger",
  { minYears = 0, maxYears = MAX_COSMIC_DELTA_YEARS, samples = 96 } = {}
) {
  const pts = [];
  const span = Math.max(0, maxYears - minYears);
  for (let i = 0; i <= samples; i += 1) {
    const deltaYears = minYears + (i / samples) * span;
    const st = getGalaxyStateAtEpoch(galaxyId, deltaYears, outcome);
    pts.push({
      deltaYears,
      posScene: st.posScene,
      opacity: st.opacity,
      active: st.active,
    });
  }
  return pts;
}

/**
 * Pure state evaluator at deltaYears from today (J2000) for either 'merger' or 'flyby'.
 * Guaranteed finite, zero per-frame accumulation drift, zero NaN/Infinity across all epochs.
 */
export function computeCosmicState(deltaYears = 0, outcome = "merger") {
  const safeDeltaYears = Number.isFinite(deltaYears)
    ? Math.max(0, Math.min(MAX_COSMIC_DELTA_YEARS, deltaYears))
    : 0;
  const deltaMyr = safeDeltaYears / 1e6;
  const deltaGyr = safeDeltaYears / 1e9;
  const mode = outcome === "flyby" ? "flyby" : "merger";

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

  // 3. Two-outcome curved M31 trajectory (Sawala et al. 2025)
  const m31 = computeAndromedaTrajectory(safeDeltaYears, mode);
  const isMergerRegime = deltaGyr > 3.5;

  return {
    deltaYears: safeDeltaYears,
    deltaMyr,
    deltaGyr,
    outcome: mode,
    scaleFactor,
    expansionPercent,
    hubbleParameter,
    cmbTempK,
    universeAgeGyr,
    cosmologicalRedshiftShift: scaleFactor,
    // Milky Way kinematics (strictly bound at a = 1)
    solOrbits,
    solAngleRad,
    solAngleDeg,
    patternAngleRad,
    galacticAngleRad: solAngleRad,
    galacticAngleDeg: solAngleDeg,
    galacticOrbits: solOrbits,
    // M31 curved trajectory & remnant morph
    m31DistanceMly: m31.distanceMly,
    m31ClosedMly: m31.closedMly,
    m31DistanceFraction: m31.distanceFraction,
    m31RadialVelocityKms: m31.radialVelocityKms,
    m31MergerBlend: m31.mergerBlend,
    m31PhaseId: m31.phaseId,
    m31PhaseLabel: m31.phaseLabel,
    m31IsMerged: m31.isMerged,
    isMergerRegime,
  };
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

export function sliderToDeltaYears(u) {
  const clamped = Math.max(0, Math.min(1, Number(u) || 0));
  if (clamped <= 0.001) return 0;
  return Math.min(MAX_COSMIC_DELTA_YEARS, MAX_COSMIC_DELTA_YEARS * Math.pow(clamped, 2.2));
}

export function epochToSlider(deltaYears) {
  if (!Number.isFinite(deltaYears) || deltaYears <= 0) return 0;
  const frac = Math.max(0, Math.min(1, deltaYears / MAX_COSMIC_DELTA_YEARS));
  return Math.pow(frac, 1 / 2.2);
}

export const deltaYearsToSlider = epochToSlider;

// Mathematically exact tick positions computed from the EXACT same `epochToSlider` function as the thumb
export const COSMIC_SLIDER_TICKS = Object.freeze([
  { id: "today", label: "Today", deltaYears: 0, pct: epochToSlider(0) * 100 },
  { id: "1b", label: "1B", deltaYears: 1e9, pct: epochToSlider(1e9) * 100 },
  { id: "4.5b", label: "4.5B", deltaYears: 4.5e9, pct: epochToSlider(4.5e9) * 100 },
  { id: "10b", label: "10B yrs", deltaYears: 10e9, pct: epochToSlider(10e9) * 100 },
]);

export const formatCosmicEpoch = formatCompactEpochPill;
