import * as THREE from "three";
import { AU_KM, BODY_BY_ID, EARTH_RADIUS_KM, MISSION_BY_ID } from "./spaceCatalog.js";

const EARTH_SCENE_R = 8.5;

/**
 * Standard Gravitational Parameters mu = G * M (km^3 / s^2)
 */
export const MU_KM3_S2 = {
  sun: 1.3271244e11,
  mercury: 2.2032e4,
  venus: 3.2485859e5,
  earth: 3.9860044e5,
  moon: 4.9048695e3,
  mars: 4.282837e4,
  ceres: 6.26325e1,
  jupiter: 1.26686534e8,
  saturn: 3.7931187e7,
  uranus: 5.793939e6,
  neptune: 6.836529e6,
  pluto: 8.71e2,
};

/**
 * Physical mean radii (km) for computing surface clearance & periapsis
 */
export const BODY_RADIUS_KM = {
  sun: 696340,
  mercury: 2439.7,
  venus: 6051.8,
  earth: 6371.0,
  moon: 1737.4,
  mars: 3389.5,
  ceres: 469.7,
  jupiter: 69911,
  saturn: 58232,
  uranus: 25362,
  neptune: 24622,
  pluto: 1188.3,
};

/**
 * Mean heliocentric orbital speed of each planet (km/s), used for vector gravity-assist
 * transformation: v_helio = v_planet + v_rel
 */
export const PLANET_ORBITAL_SPEED_KMS = {
  mercury: 47.36,
  venus: 35.02,
  earth: 29.78,
  moon: 1.022, // relative to Earth
  mars: 24.07,
  ceres: 17.9,
  jupiter: 13.07,
  saturn: 9.68,
  uranus: 6.8,
  neptune: 5.43,
  pluto: 4.67,
};

/**
 * Semi-major axes (km) relative to primary body for Laplace Sphere-of-Influence calculation
 */
const BODY_SMA_KM = {
  mercury: 0.387098 * AU_KM,
  venus: 0.723332 * AU_KM,
  earth: 1.0 * AU_KM,
  moon: 384400, // primary is Earth
  mars: 1.523679 * AU_KM,
  ceres: 2.7675 * AU_KM,
  jupiter: 5.2044 * AU_KM,
  saturn: 9.5826 * AU_KM,
  uranus: 19.2184 * AU_KM,
  neptune: 30.11 * AU_KM,
  pluto: 39.482 * AU_KM,
};

/**
 * Real Laplace Sphere of Influence radius: r_SOI = a * (m_body / M_primary)^(2/5)
 */
export function computeLaplaceSoiKm(bodyId) {
  if (bodyId === "sun") return Infinity;
  const sma = BODY_SMA_KM[bodyId];
  const muBody = MU_KM3_S2[bodyId];
  if (!sma || !muBody) return 500000;
  const primaryId = bodyId === "moon" ? "earth" : "sun";
  const muPrimary = MU_KM3_S2[primaryId];
  return sma * Math.pow(muBody / muPrimary, 0.4);
}

export const LAPLACE_SOI_KM = Object.fromEntries(
  Object.keys(BODY_SMA_KM).map((id) => [id, computeLaplaceSoiKm(id)])
);

/**
 * Inverse of auToSceneRadius(au) = 115 + au^0.56 * 280
 */
function sceneRadiusToAu(sceneR) {
  if (sceneR <= 115.01) {
    // Smooth inner-corona mapping inside Mercury's orbit down to solar surface (sceneR=42 -> 0.00465 AU)
    const frac = THREE.MathUtils.clamp((sceneR - 42) / (115 - 42), 0, 1);
    return 0.00465 + Math.pow(frac, 1.5) * 0.04;
  }
  return Math.pow((sceneR - 115) / 280, 1 / 0.56);
}

/**
 * Vis-Viva Equation:
 *  - Bound elliptical / circular (a > 0): v(r) = sqrt(mu * (2/r - 1/a))
 *  - Parabolic escape (mode === 'parabolic'): v_esc(r) = sqrt(2 * mu / r)
 *  - Hyperbolic escape / flyby (vInf >= 0): v(r) = sqrt(vInf^2 + 2 * mu / r)
 */
export function visVivaElliptical(mu, rKm, aKm) {
  const safeR = Math.max(100, rKm);
  const term = 2 / safeR - 1 / Math.max(safeR * 0.505, aKm);
  return Math.sqrt(Math.max(1e-6, mu * Math.max(1e-9, term)));
}

export function visVivaParabolic(mu, rKm) {
  return Math.sqrt((2 * mu) / Math.max(100, rKm));
}

export function visVivaHyperbolic(mu, rKm, vInfKms) {
  return Math.sqrt(vInfKms * vInfKms + (2 * mu) / Math.max(100, rKm));
}

/**
 * Format simulation time-compression factor k (simulated seconds per 1 real second)
 */
export function formatTimeScale(simSecPerRealSec) {
  if (!Number.isFinite(simSecPerRealSec) || simSecPerRealSec <= 0) return "1s = 1s";
  if (simSecPerRealSec < 90) return `1s = ${Math.round(simSecPerRealSec)} sec`;
  const mins = simSecPerRealSec / 60;
  if (mins < 90) return `1s = ${mins < 10 ? mins.toFixed(1) : Math.round(mins)} min`;
  const hrs = mins / 60;
  if (hrs < 36) return `1s = ${hrs < 10 ? hrs.toFixed(1) : Math.round(hrs)} hrs`;
  const days = hrs / 24;
  if (days < 450) return `1s = ${days < 10 ? days.toFixed(1) : Math.round(days)} days`;
  const yrs = days / 365.25;
  return `1s = ${yrs.toFixed(1)} yrs`;
}

/**
 * Format live radial distance r from dominant SOI body (km inside planetary SOI, AU for Sun)
 */
export function formatRadialDistance(rKm, soiBodyId) {
  if (!Number.isFinite(rKm)) return "—";
  if (soiBodyId === "sun") {
    const au = rKm / AU_KM;
    if (au < 0.08) return `${(rKm / 1e6).toFixed(2)}M km`;
    return `${au < 10 ? au.toFixed(2) : au.toFixed(1)} AU`;
  }
  if (rKm >= 1e6) return `${(rKm / 1e6).toFixed(2)}M km`;
  return `${Math.round(rKm).toLocaleString()} km`;
}

export function formatReplayTargetDist(km) {
  if (!Number.isFinite(km) || km <= 50) return "IN ORBIT";
  const au = km / AU_KM;
  if (au >= 0.12) return `${au.toFixed(2)} AU`;
  if (km >= 1000000) return `${(km / 1000000).toFixed(2)}M km`;
  return `${Math.round(km).toLocaleString()} km`;
}

function vecFromBody(bodyPositions, bodyId) {
  const bp = bodyPositions?.get(bodyId);
  if (!bp?.scene) return new THREE.Vector3();
  return new THREE.Vector3(bp.scene[0], bp.scene[1], bp.scene[2]);
}

function getBodySceneRadius(bodyId) {
  return BODY_BY_ID.get(bodyId)?.sceneRadius || 6.0;
}

/**
 * Binary search cumulative time table for exact s(t_phys) Keplerian lookup (O(log N), 60fps zero-alloc).
 */
function lookupIndexByCumTime(cumTimes, targetT) {
  const n = cumTimes.length;
  if (n <= 1) return { i0: 0, i1: 0, alpha: 0 };
  if (targetT <= cumTimes[0]) return { i0: 0, i1: 1, alpha: 0 };
  const last = n - 1;
  if (targetT >= cumTimes[last]) return { i0: last - 1, i1: last, alpha: 1 };

  let lo = 0;
  let hi = last;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cumTimes[mid] <= targetT) lo = mid;
    else hi = mid;
  }
  const span = cumTimes[hi] - cumTimes[lo];
  const alpha = span > 1e-12 ? (targetT - cumTimes[lo]) / span : 0;
  return { i0: lo, i1: hi, alpha: THREE.MathUtils.clamp(alpha, 0, 1) };
}

/**
 * Build a physically integrated trajectory leg:
 * Given dense samples [{ pos, rKm, vSoiKms, vHelioKms, soiBodyId, gravityPhase, physStepKm }],
 * integrates exact Keplerian physical time:
 *     dt_phys_i = ds_phys_i / v_mid_i
 * and locks a constant simulation time-compression factor k = totalPhysSec / realDurationSec
 * across the leg so Vis-Viva speedups & slowdowns (Kepler's 2nd Law) remain 100% authentic.
 */
function compilePhysicsLeg({
  samples,
  realDurationSec,
  title,
  dateLabel,
  stageNum,
  totalStages,
  camDistance,
  camPitch,
  camYawOffset,
  targetName,
  targetDistStartKm,
  targetDistEndKm,
  isFlybyLeg = false,
  fixedTimeScaleOverride = null,
}) {
  const count = samples.length;
  const cumPhysSec = new Float64Array(count);
  cumPhysSec[0] = 0;

  for (let i = 1; i < count; i += 1) {
    const prev = samples[i - 1];
    const cur = samples[i];
    const vMid = Math.max(0.05, (prev.vSoiKms + cur.vSoiKms) * 0.5);
    const dsKm = Math.max(1, cur.physStepKm || 1000);
    cumPhysSec[i] = cumPhysSec[i - 1] + dsKm / vMid;
  }

  const totalPhysSec = Math.max(1, cumPhysSec[count - 1]);
  const timeScale = fixedTimeScaleOverride || totalPhysSec / Math.max(0.25, realDurationSec);

  return {
    samples,
    cumPhysSec,
    totalPhysSec,
    realDurationSec,
    timeScale, // simulated seconds per 1 real second (constant across this leg!)
    title,
    dateLabel,
    stageNum,
    totalStages,
    camDistance,
    camPitch,
    camYawOffset,
    targetName,
    targetDistStartKm,
    targetDistEndKm,
    isFlybyLeg,
  };
}

/**
 * Assemble a list of compiled physics legs into a unified Replay Plan with:
 *  - Pre-sampled full 3D spline points for zero-allocation progressive trail drawRange
 *  - Exact real-time -> leg -> physical time -> Keplerian binary-search evaluation at 60fps
 */
function assembleReplayPlan({
  id,
  name,
  agency,
  isEarthLaunch,
  trailColor,
  spotlightBodyIds,
  waypoints,
  legs,
}) {
  const totalDurationSec = legs.reduce((acc, l) => acc + l.realDurationSec, 0);
  const legTimeWindows = [];
  let tCursor = 0;
  const sampledPoints = [];
  const legSampleOffsets = [];

  for (let lIdx = 0; lIdx < legs.length; lIdx += 1) {
    const leg = legs[lIdx];
    const tStart = tCursor / totalDurationSec;
    tCursor += leg.realDurationSec;
    const tEnd = tCursor / totalDurationSec;
    legTimeWindows.push({ tStart, tEnd, leg });

    legSampleOffsets.push(sampledPoints.length);
    for (let s = 0; s < leg.samples.length; s += 1) {
      if (lIdx > 0 && s === 0) continue; // avoid duplicate stitch point
      sampledPoints.push(leg.samples[s].pos.clone());
    }
  }

  const totalSampleCount = sampledPoints.length;

  function evaluateAt(uRaw) {
    const u = THREE.MathUtils.clamp(uRaw, 0, 1);
    let winIdx = legTimeWindows.length - 1;
    for (let i = 0; i < legTimeWindows.length; i += 1) {
      if (u <= legTimeWindows[i].tEnd || i === legTimeWindows.length - 1) {
        winIdx = i;
        break;
      }
    }
    const win = legTimeWindows[winIdx];
    const leg = win.leg;
    const nextLeg = legTimeWindows[Math.min(legTimeWindows.length - 1, winIdx + 1)].leg;

    // Linear real-time fraction inside this leg -> constant k -> exact physical time t_phys!
    const realFrac = THREE.MathUtils.clamp(
      (u - win.tStart) / Math.max(1e-6, win.tEnd - win.tStart),
      0,
      1
    );
    const tPhys = realFrac * leg.totalPhysSec;

    // Invert Keplerian cumulative time table via binary search -> s(t_phys)
    const { i0, i1, alpha } = lookupIndexByCumTime(leg.cumPhysSec, tPhys);
    const s0 = leg.samples[i0];
    const s1 = leg.samples[i1];

    const position = new THREE.Vector3().lerpVectors(s0.pos, s1.pos, alpha);
    const tangent = new THREE.Vector3().subVectors(s1.pos, s0.pos);
    if (tangent.lengthSq() < 1e-8) {
      const fallbackIdx = Math.min(leg.samples.length - 1, i1 + 1);
      tangent.subVectors(leg.samples[fallbackIdx].pos, s0.pos);
    }
    if (tangent.lengthSq() < 1e-8) tangent.set(1, 0, 0);
    tangent.normalize();

    const rKm = THREE.MathUtils.lerp(s0.rKm, s1.rKm, alpha);
    const velocityKms = THREE.MathUtils.lerp(s0.vSoiKms, s1.vSoiKms, alpha);
    const helioVelocityKms = THREE.MathUtils.lerp(s0.vHelioKms, s1.vHelioKms, alpha);
    const soiBodyId = alpha < 0.5 ? s0.soiBodyId : s1.soiBodyId;
    const gravityPhase = alpha < 0.5 ? s0.gravityPhase : s1.gravityPhase;

    // Compute exact progressive trail vertex count matching the Keplerian position!
    const localIdxFloat = i0 + alpha;
    const baseOffset = legSampleOffsets[winIdx];
    const adjustedLocal = winIdx > 0 ? Math.max(0, localIdxFloat - 1) : localIdxFloat;
    const trailDrawCount = Math.max(
      2,
      Math.min(totalSampleCount, Math.floor(baseOffset + adjustedLocal) + 2)
    );

    const targetDistKm = Math.max(
      0,
      Math.round(THREE.MathUtils.lerp(leg.targetDistStartKm, leg.targetDistEndKm, realFrac))
    );

    return {
      position,
      tangent,
      trailDrawCount,
      stage: {
        stageNum: leg.stageNum,
        totalStages: leg.totalStages,
        title: leg.title,
      },
      stageIndex: winIdx,
      totalStages: leg.totalStages,
      velocityKms,
      helioVelocityKms,
      rKm,
      soiBodyId,
      gravityBody: soiBodyId.toUpperCase(),
      gravityPhase,
      timeScaleSecPerSec: leg.timeScale,
      dateLabel: leg.dateLabel,
      targetDistKm,
      targetName: leg.targetName,
      camDistance: THREE.MathUtils.lerp(leg.camDistance, nextLeg.camDistance, realFrac * 0.45),
      camPitch: THREE.MathUtils.lerp(leg.camPitch, nextLeg.camPitch, realFrac * 0.45),
      camYawOffset: THREE.MathUtils.lerp(leg.camYawOffset, nextLeg.camYawOffset, realFrac),
    };
  }

  return {
    id,
    name,
    agency,
    isEarthLaunch,
    durationSec: totalDurationSec,
    trailColor,
    spotlightBodyIds,
    sampledPoints,
    waypoints,
    legs,
    evaluateAt,
  };
}

// ============================================================================
//  PHYSICAL LEG GENERATORS (ELLIPTICAL, HYPERBOLIC FLYBY, HELIOCENTRIC CRUISE)
// ============================================================================

/**
 * Generate a physically exact sequence of Earth Orbit-Raising elliptical loops
 * (e.g., ISRO Mangalyaan MOM's 6 burns or Chandrayaan-2's 5 burns).
 * Each loop has real perigee r_p and progressively raised apogee r_a, using exact
 * Vis-Viva v(r) = sqrt(mu_earth * (2/r - 1/a)) and Keplerian ds/v integration so
 * perigee whips fast (~10+ km/s) and apogee slows naturally (~0.4–2.2 km/s)!
 */
function buildOrbitRaisingEllipsesSamples(
  earthPos,
  exitDir,
  apogeeAltKmList,
  perigeeAltKm = 250,
  maxVisualApogee = 44
) {
  const up = new THREE.Vector3(0, 1, 0);
  const fwd = exitDir.clone().setY(0).normalize();
  if (fwd.lengthSq() < 0.01) fwd.set(1, 0, 0);
  const right = new THREE.Vector3().crossVectors(up, fwd).normalize();

  const muE = MU_KM3_S2.earth;
  const maxPhysApogeeKm = apogeeAltKmList[apogeeAltKmList.length - 1] + EARTH_RADIUS_KM;
  const rPerigeeKm = EARTH_RADIUS_KM + perigeeAltKm;
  const visPerigeeR = EARTH_SCENE_R * 1.24;

  const samples = [];
  let prevR = rPerigeeKm;
  let prevTheta = Math.PI;

  for (let loop = 0; loop < apogeeAltKmList.length; loop += 1) {
    const rApogeeKm = EARTH_RADIUS_KM + apogeeAltKmList[loop];
    const aKm = (rPerigeeKm + rApogeeKm) * 0.5;
    const e = (rApogeeKm - rPerigeeKm) / (rApogeeKm + rPerigeeKm);

    const visFrac = Math.pow(rApogeeKm / maxPhysApogeeKm, 0.62);
    const visApogeeR = visPerigeeR + 5.5 + visFrac * (maxVisualApogee - visPerigeeR - 5.5);
    const visA = (visPerigeeR + visApogeeR) * 0.5;
    const visB = Math.sqrt(visPerigeeR * visApogeeR);
    const visShift = (visApogeeR - visPerigeeR) * 0.5;
    const tilt = 0.14 + loop * 0.025;

    const steps = 44;
    const endStep = loop === apogeeAltKmList.length - 1 ? steps - 3 : steps;

    for (let s = 0; s <= endStep; s += 1) {
      if (loop > 0 && s === 0) continue;
      // Eccentric anomaly E goes from 0 (perigee!) -> PI (apogee!) -> 2*PI (next perigee!)
      const E = (s / steps) * Math.PI * 2;
      const rKm = aKm * (1 - e * Math.cos(E));
      // True anomaly nu for physical arc length ds = sqrt(dr^2 + (r * dnu)^2)
      const nu = Math.atan2(Math.sqrt(1 - e * e) * Math.sin(E), Math.cos(E) - e);
      // Visual ellipse: E=0 at -fwd (perigee near Earth), E=PI at +fwd (high apogee!)
      const lx = -Math.cos(E) * visA + visShift;
      const lz = Math.sin(E) * visB;
      const ly = Math.sin(E) * visB * tilt;

      const pos = earthPos
        .clone()
        .addScaledVector(fwd, lx)
        .addScaledVector(right, lz)
        .addScaledVector(up, ly);

      const vSoiKms = visVivaElliptical(muE, rKm, aKm);
      const vHelioKms = PLANET_ORBITAL_SPEED_KMS.earth + vSoiKms * 0.25 * Math.cos(E);

      let physStepKm = 0;
      if (samples.length > 0) {
        let dNu = nu - prevTheta;
        while (dNu < -Math.PI) dNu += Math.PI * 2;
        while (dNu > Math.PI) dNu -= Math.PI * 2;
        const dr = rKm - prevR;
        const rMid = (rKm + prevR) * 0.5;
        physStepKm = Math.hypot(dr, rMid * dNu);
      }
      prevR = rKm;
      prevTheta = nu;

      const nearPerigee = Math.cos(E) > 0.55;
      const nearApogee = Math.cos(E) < -0.55;
      const phase = nearPerigee
        ? `LOOP ${loop + 1}/${apogeeAltKmList.length} · PERIGEE BURN`
        : nearApogee
          ? `LOOP ${loop + 1}/${apogeeAltKmList.length} · APOGEE COAST`
          : `LOOP ${loop + 1}/${apogeeAltKmList.length} · ELLIPTICAL ORBIT`;

      samples.push({
        pos,
        rKm,
        vSoiKms,
        vHelioKms,
        soiBodyId: "earth",
        gravityPhase: phase,
        physStepKm,
      });
    }
  }

  return samples;
}

/**
 * Generate Earth Hyperbolic Escape leg from parking perigee (r_p ~ 6,620 km) out to
 * Earth's Laplace SOI boundary (r_SOI = 924,600 km) using exact hyperbolic Vis-Viva:
 *     v(r) = sqrt(v_inf^2 + 2 * mu_earth / r)
 */
function buildEarthEscapeSamples(startPos, earthPos, exitDir, vInfKms = 3.2, isParabolic = false) {
  const up = new THREE.Vector3(0, 1, 0);
  const fwd = exitDir.clone().normalize();
  const side = new THREE.Vector3().crossVectors(up, fwd);
  if (side.lengthSq() < 0.001) side.set(1, 0, 0);
  side.normalize();

  const muE = MU_KM3_S2.earth;
  const rStartKm = EARTH_RADIUS_KM + 260;
  const rSoiKm = LAPLACE_SOI_KM.earth;

  const p0 = startPos
    ? startPos.clone()
    : earthPos
        .clone()
        .addScaledVector(side, -EARTH_SCENE_R * 1.15)
        .addScaledVector(up, 1.0);
  const pMid = earthPos
    .clone()
    .addScaledVector(fwd, 18)
    .addScaledVector(side, -4.5)
    .addScaledVector(up, 2.2);
  const pEnd = earthPos
    .clone()
    .addScaledVector(fwd, 38)
    .addScaledVector(side, -2.0)
    .addScaledVector(up, 3.2);

  const curve = new THREE.CatmullRomCurve3([p0, pMid, pEnd], false, "centripetal", 0.5);
  const steps = 40;
  const samples = [];
  let prevR = rStartKm;

  for (let i = 0; i <= steps; i += 1) {
    const f = i / steps;
    const pos = curve.getPoint(f);
    // Exponential radial stretch from parking perigee out to Earth's 924,600 km Laplace SOI
    const rKm = rStartKm * Math.pow(rSoiKm / rStartKm, Math.pow(f, 1.15));
    const vSoiKms = isParabolic
      ? visVivaParabolic(muE, rKm)
      : visVivaHyperbolic(muE, rKm, vInfKms);
    const vHelioKms = PLANET_ORBITAL_SPEED_KMS.earth + Math.min(vInfKms, vSoiKms * 0.45);
    const physStepKm = i === 0 ? 0 : Math.max(200, Math.abs(rKm - prevR) * 1.12);
    prevR = rKm;

    const crossedSoi = rKm >= rSoiKm * 0.96;
    samples.push({
      pos,
      rKm,
      vSoiKms,
      vHelioKms,
      soiBodyId: crossedSoi ? "sun" : "earth",
      gravityPhase: crossedSoi
        ? "EXITED EARTH SOI → HELIOCENTRIC"
        : f < 0.25
          ? "INJECTION BURN (PERIGEE)"
          : "ESCAPING EARTH LAPLACE SOI",
      physStepKm,
    });
  }

  return samples;
}

/**
 * Generate a Heliocentric Cruise / Hohmann Transfer leg (Sun-dominant SOI)
 * curving smoothly around the Sun with exact heliocentric Vis-Viva velocity:
 *   - Elliptical transfer: v(r) = sqrt(mu_sun * (2/r - 1/a))
 *   - Hyperbolic interstellar escape: v(r) = sqrt(v_inf_sun^2 + 2*mu_sun/r)
 */
function buildHeliocentricLegSamples({
  startPos,
  endPos,
  steps = 64,
  arcBulge = 0.1,
  yBow = 8,
  isHyperbolic = false,
  vInfSunKms = 16.5,
  semiMajorAuOverride = null,
  phaseLabel = "HELIOCENTRIC CRUISE",
  vHelioStartHint = null,
  vHelioEndHint = null,
}) {
  const r1 = Math.hypot(startPos.x, startPos.z) || 1;
  const r2 = Math.hypot(endPos.x, endPos.z) || 1;
  const a1 = Math.atan2(-startPos.z, startPos.x);
  let a2 = Math.atan2(-endPos.z, endPos.x);

  let dAng = a2 - a1;
  while (dAng < -Math.PI) dAng += Math.PI * 2;
  while (dAng > Math.PI) dAng -= Math.PI * 2;
  if (Math.abs(dAng) < 0.22) {
    dAng = dAng >= 0 ? Math.max(0.36, dAng) : Math.min(-0.36, dAng);
  }
  a2 = a1 + dAng;

  const ctrl = [startPos.clone()];
  const innerSteps = 10;
  for (let i = 1; i < innerSteps; i += 1) {
    const t = i / innerSteps;
    const smoothT = t * t * (3 - 2 * t);
    const ang = a1 + (a2 - a1) * t;
    const baseR = r1 + (r2 - r1) * smoothT;
    const r = Math.max(54, baseR + Math.sin(t * Math.PI) * Math.max(r1, r2) * arcBulge);
    const y = THREE.MathUtils.lerp(startPos.y, endPos.y, t) + Math.sin(t * Math.PI) * yBow;
    ctrl.push(new THREE.Vector3(Math.cos(ang) * r, y, -Math.sin(ang) * r));
  }
  ctrl.push(endPos.clone());

  const curve = new THREE.CatmullRomCurve3(ctrl, false, "centripetal", 0.5);
  const muSun = MU_KM3_S2.sun;

  // Estimate physical semi-major axis of this heliocentric transfer ellipse
  const auStart = Math.max(0.046, sceneRadiusToAu(r1));
  const auEnd = Math.max(0.046, sceneRadiusToAu(r2));
  const minAu = Math.min(auStart, auEnd);
  const maxAu = Math.max(auStart, auEnd);
  const aTransferKm =
    (semiMajorAuOverride || Math.max(0.35, (minAu + maxAu) * 0.52)) * AU_KM;

  const samples = [];
  let prevRkm = auStart * AU_KM;
  let prevAng = a1;

  for (let i = 0; i <= steps; i += 1) {
    const f = i / steps;
    const pos = curve.getPoint(f);
    const sR = Math.hypot(pos.x, pos.z);
    const au = Math.max(0.046, sceneRadiusToAu(sR));
    const rKm = au * AU_KM;
    const ang = Math.atan2(-pos.z, pos.x);

    let vHelio = isHyperbolic
      ? visVivaHyperbolic(muSun, rKm, vInfSunKms)
      : visVivaElliptical(muSun, rKm, Math.max(rKm * 0.52, aTransferKm));

    // Gently blend into exact post-slingshot heliocentric speed if provided for continuity
    if (Number.isFinite(vHelioStartHint) && Number.isFinite(vHelioEndHint)) {
      const hint = THREE.MathUtils.lerp(vHelioStartHint, vHelioEndHint, f);
      vHelio = THREE.MathUtils.lerp(vHelio, hint, 0.35);
    }

    let physStepKm = 0;
    if (i > 0) {
      let dTheta = ang - prevAng;
      while (dTheta < -Math.PI) dTheta += Math.PI * 2;
      while (dTheta > Math.PI) dTheta -= Math.PI * 2;
      const dr = rKm - prevRkm;
      const rMid = (rKm + prevRkm) * 0.5;
      physStepKm = Math.max(1e5, Math.hypot(dr, rMid * dTheta));
    }
    prevRkm = rKm;
    prevAng = ang;

    samples.push({
      pos,
      rKm,
      vSoiKms: vHelio,
      vHelioKms: vHelio,
      soiBodyId: "sun",
      gravityPhase: phaseLabel,
      physStepKm,
    });
  }

  return samples;
}

/**
 * Generate a TRUE Hyperbolic Planetary Gravity-Assist Flyby leg inside a planet's Laplace SOI!
 *  - Planet-relative speed is strictly symmetric via hyperbolic Vis-Viva:
 *        v_rel(r) = sqrt(v_inf^2 + 2 * mu_planet / r)
 *    peaking sharply at periapsis r_min!
 *  - Heliocentric speed uses real vector addition:
 *        v_helio = |v_planet + v_rel(theta)|
 *    rotating v_rel through the true hyperbolic bending angle delta = 2 * asin(1 / e)
 *    so outer-planet slingshots (Voyager at Jupiter/Saturn) genuinely gain heliocentric
 *    speed, while inner-planet gravity-braking (Parker/BepiColombo at Venus) genuinely sheds it!
 */
function buildGravityAssistFlybySamples({
  planetId,
  planetPos,
  inboundDir,
  outboundDir,
  vInfKms = 10.2,
  periapsisKm = null,
  assistSign = 1, // +1 = prograde slingshot boost (Voyager), -1 = gravity braking (Parker at Venus)
  steps = 48,
}) {
  const muP = MU_KM3_S2[planetId] || MU_KM3_S2.jupiter;
  const rPlanetKm = BODY_RADIUS_KM[planetId] || 69911;
  const rSoiKm = LAPLACE_SOI_KM[planetId] || 48.2e6;
  const rMinKm = periapsisKm || rPlanetKm * 3.2;
  const vPlanetKms = PLANET_ORBITAL_SPEED_KMS[planetId] || 13.07;

  // True hyperbolic eccentricity e = 1 + (r_p * v_inf^2) / mu, turning angle delta = 2 * asin(1 / e)
  const eHyp = Math.max(1.06, 1 + (rMinKm * vInfKms * vInfKms) / muP);
  const halfTurn = Math.asin(Math.min(0.95, 1 / eHyp));
  const deltaRad = 2 * halfTurn;

  // Inbound & outbound angles relative to planet's orbital velocity vector v_planet:
  // Passing behind the planet (+1) swings v_rel forward toward +v_planet (boosting v_helio!).
  // Passing ahead of the planet (-1) swings v_rel away from +v_planet (braking v_helio!).
  const alphaCenter = Math.PI * 0.52;
  const alphaIn = assistSign > 0 ? alphaCenter + deltaRad * 0.5 : alphaCenter - deltaRad * 0.5;
  const alphaOut = assistSign > 0 ? alphaCenter - deltaRad * 0.5 : alphaCenter + deltaRad * 0.5;

  // Build crisp 3D hyperbola curve grazing the planet in scene space
  const sceneR = getBodySceneRadius(planetId);
  const sceneClearance = Math.max(sceneR * 1.95, 12.5);
  const sceneSoiVis = Math.max(sceneR * 4.6, 46);

  const inVec = inboundDir.clone().normalize();
  const outVec = outboundDir.clone().normalize();
  const bisector = new THREE.Vector3().subVectors(outVec, inVec);
  if (bisector.lengthSq() < 0.01) bisector.set(-inVec.z, 0.2, inVec.x);
  bisector.normalize();

  const pEntry = planetPos.clone().addScaledVector(inVec, -sceneSoiVis);
  const pPeri = planetPos.clone().addScaledVector(bisector, sceneClearance);
  const pExit = planetPos.clone().addScaledVector(outVec, sceneSoiVis);

  const curve = new THREE.CatmullRomCurve3([pEntry, pPeri, pExit], false, "centripetal", 0.5);
  const samples = [];
  let prevR = rSoiKm;

  for (let i = 0; i <= steps; i += 1) {
    const f = i / steps; // 0 = SOI entry, 0.5 = periapsis, 1 = SOI exit
    const pos = curve.getPoint(f);
    // Symmetric hyperbolic radial distance profile: r_SOI -> r_min (sharp dip) -> r_SOI
    const distFromPeri = Math.abs(f - 0.5) * 2; // 1 -> 0 -> 1
    const rKm = rMinKm * Math.pow(rSoiKm / rMinKm, Math.pow(distFromPeri, 1.35));

    // Exact hyperbolic Vis-Viva relative to the flyby planet (symmetric v_in == v_out!)
    const vRelKms = visVivaHyperbolic(muP, rKm, vInfKms);

    // Smooth hyperbolic deflection rotation of v_rel across periapsis
    const turnS = 0.5 + 0.5 * Math.tanh((f - 0.5) * 5.2);
    const alpha = THREE.MathUtils.lerp(alphaIn, alphaOut, turnS);
    // Vector sum |v_planet + v_rel| in the heliocentric frame!
    const vHelioKms = Math.sqrt(
      vPlanetKms * vPlanetKms +
        vRelKms * vRelKms +
        2 * vPlanetKms * vRelKms * Math.cos(alpha)
    );

    const physStepKm =
      i === 0 ? 0 : Math.max(5000, Math.hypot(rKm - prevR, rMinKm * 0.35));
    prevR = rKm;

    const nearPeri = distFromPeri < 0.18;
    const isOutbound = f > 0.55;
    const gravityPhase = nearPeri
      ? assistSign > 0
        ? "PERIAPSIS SLINGSHOT PEAK"
        : "PERIAPSIS GRAVITY BRAKING"
      : isOutbound
        ? assistSign > 0
          ? "OUTBOUND BOOST · EXITING SOI"
          : "OUTBOUND BRAKING · EXITING SOI"
        : "INBOUND HYPERBOLIC APPROACH";

    samples.push({
      pos,
      rKm,
      vSoiKms: vRelKms,
      vHelioKms,
      soiBodyId: planetId,
      gravityPhase,
      physStepKm,
    });
  }

  return {
    samples,
    entryPos: pEntry,
    periPos: pPeri,
    exitPos: pExit,
    vHelioExitKms: samples[samples.length - 1].vHelioKms,
  };
}

/**
 * Generate a Planetary / Lunar Orbital Capture Leg inside target body's Laplace SOI:
 * Incoming hyperbolic approach -> Retrograde Orbit Insertion Burn at periapsis -> Bound capture orbit
 */
function buildTargetCaptureSamples({
  targetBodyId,
  targetPos,
  entryPos,
  finalPos,
  vInfKms = 2.6,
  periAltKm = 400,
  apoAltKm = 12000,
  steps = 44,
}) {
  const muT = MU_KM3_S2[targetBodyId] || MU_KM3_S2.mars;
  const rBodyKm = BODY_RADIUS_KM[targetBodyId] || 3389.5;
  const rSoiKm = LAPLACE_SOI_KM[targetBodyId] || 577200;
  const rPeriKm = rBodyKm + periAltKm;
  const rApoKm = rBodyKm + apoAltKm;
  const aCaptureKm = (rPeriKm + rApoKm) * 0.5;
  const vPlanetKms = PLANET_ORBITAL_SPEED_KMS[targetBodyId] || 24.07;

  const sceneR = getBodySceneRadius(targetBodyId);
  const periVisDir = new THREE.Vector3().subVectors(finalPos, targetPos).normalize();
  if (periVisDir.lengthSq() < 0.01) periVisDir.set(1, 0, 0);
  const side = new THREE.Vector3(-periVisDir.z, 0.25, periVisDir.x).normalize();

  const pPeri = targetPos.clone().addScaledVector(side, sceneR * 1.48);
  const pMidCap = targetPos
    .clone()
    .addScaledVector(periVisDir, -sceneR * 1.65)
    .addScaledVector(side, -sceneR * 0.8);

  const curve = new THREE.CatmullRomCurve3(
    [entryPos.clone(), pPeri, pMidCap, finalPos.clone()],
    false,
    "centripetal",
    0.5
  );

  const samples = [];
  let prevR = rSoiKm;

  for (let i = 0; i <= steps; i += 1) {
    const f = i / steps;
    const pos = curve.getPoint(f);
    let rKm;
    let vSoiKms;
    let gravityPhase;

    if (f < 0.45) {
      // Hyperbolic approach from Laplace SOI down to periapsis insertion point
      const hf = f / 0.45;
      rKm = rPeriKm * Math.pow(rSoiKm / rPeriKm, Math.pow(1 - hf, 1.35));
      vSoiKms = visVivaHyperbolic(muT, rKm, vInfKms);
      gravityPhase = hf > 0.78 ? "ORBIT INSERTION RETRO-BURN" : "ENTERING LAPLACE SOI";
    } else {
      // Bound elliptical capture orbit via elliptical Vis-Viva
      const cf = (f - 0.45) / 0.55;
      const E = cf * Math.PI; // periapsis -> apoapsis/operational orbit
      const e = (rApoKm - rPeriKm) / Math.max(1, rApoKm + rPeriKm);
      rKm = aCaptureKm * (1 - e * Math.cos(E));
      vSoiKms = visVivaElliptical(muT, rKm, aCaptureKm);
      gravityPhase = cf < 0.22 ? "ORBITAL CAPTURE COMPLETE" : "OPERATIONAL CAPTURE ORBIT";
    }

    const vHelioKms =
      targetBodyId === "moon"
        ? PLANET_ORBITAL_SPEED_KMS.earth + vSoiKms * 0.4
        : vPlanetKms + vSoiKms * 0.35;

    const physStepKm = i === 0 ? 0 : Math.max(400, Math.abs(rKm - prevR) * 1.25 + rPeriKm * 0.14);
    prevR = rKm;

    samples.push({
      pos,
      rKm,
      vSoiKms,
      vHelioKms,
      soiBodyId: targetBodyId,
      gravityPhase,
      physStepKm,
    });
  }

  return samples;
}

// ============================================================================
//  UNIVERSAL EARTH-ORBIT LAUNCH GENERATOR (100% OF STATIONS & SATELLITES)
//  Duration: 16–18s at 1x | Pure Earth Vis-Viva + Hohmann Transfer Ellipse
// ============================================================================

function buildEarthOrbitLaunchPlan(targetObj, bodyPositions, liveTargetPos) {
  const earthPos = vecFromBody(bodyPositions, "earth");
  const relEnd = liveTargetPos.clone().sub(earthPos);
  const targetOrbitR = Math.max(EARTH_SCENE_R + 1.1, relEnd.length());
  const targetAltKm = Math.max(220, targetObj.altitudeKm || 420);
  const muE = MU_KM3_S2.earth;

  const rSurfaceKm = EARTH_RADIUS_KM;
  const rParkKm = EARTH_RADIUS_KM + Math.min(200, targetAltKm * 0.55);
  const rTargetKm = EARTH_RADIUS_KM + targetAltKm;
  const aHohmannKm = (rParkKm + rTargetKm) * 0.5;

  const radialDir = relEnd.clone().normalize();
  if (radialDir.lengthSq() < 0.001) radialDir.set(1, 0, 0);
  const worldUp = new THREE.Vector3(0, 1, 0);
  let planeNormal = new THREE.Vector3().crossVectors(radialDir, worldUp);
  if (planeNormal.lengthSq() < 0.01) planeNormal.set(0, 0, 1);
  planeNormal.normalize();

  const rawInc =
    targetObj.inclinationDeg ??
    (targetObj.rawSat?.satrec?.inclo ? (targetObj.rawSat.satrec.inclo * 180) / Math.PI : 51.6);
  const incTilt = THREE.MathUtils.clamp(((rawInc - 51.6) * Math.PI) / 180, -0.7, 0.7);
  planeNormal.applyAxisAngle(radialDir, incTilt).normalize();
  const tangentDir = new THREE.Vector3().crossVectors(planeNormal, radialDir).normalize();

  const parkingVisR = Math.min(targetOrbitR * 0.92, EARTH_SCENE_R + 1.15);
  const isHighOrbit = targetAltKm > 2500;
  const regimeName =
    targetAltKm > 30000 ? "GEO ORBIT" : targetAltKm > 5000 ? "MEO ORBIT" : "LEO ORBIT";
  const baseCamDist = Math.max(18, Math.min(54, targetOrbitR * 1.65));

  const pointOnPlane = (theta, visR) => {
    const dir = radialDir
      .clone()
      .multiplyScalar(Math.cos(theta))
      .addScaledVector(tangentDir, Math.sin(theta));
    return earthPos.clone().addScaledVector(dir, visR);
  };

  // Sweep angles for 4 clean physical legs ending strictly at theta = 0 (liveTargetPos)
  const totalSweep = isHighOrbit ? Math.PI * 2.1 : Math.PI * 1.65;
  const th0 = -totalSweep;
  const th1 = th0 + totalSweep * 0.16; // end of ascent
  const th2 = th0 + totalSweep * 0.42; // end of parking LEO
  const th3 = th0 + totalSweep * 0.84; // end of Hohmann transfer (180 deg ellipse)
  const th4 = 0; // exact liveTargetPos

  // Leg 1: Surface Launch & Gravity Turn Ascent (r: 6,371 -> rParkKm)
  const leg1Samples = [];
  const vParkKms = visVivaElliptical(muE, rParkKm, rParkKm);
  for (let i = 0; i <= 28; i += 1) {
    const f = i / 28;
    const smooth = f * f * (3 - 2 * f);
    const theta = THREE.MathUtils.lerp(th0, th1, f);
    const visR = THREE.MathUtils.lerp(EARTH_SCENE_R * 1.005, parkingVisR, smooth);
    const rKm = THREE.MathUtils.lerp(rSurfaceKm, rParkKm, smooth);
    // Rocket acceleration from Earth rotational speed (0.46 km/s) -> circular parking speed (7.78 km/s)
    const vSoiKms = 0.46 + (vParkKms - 0.46) * Math.pow(f, 0.72);
    const physStepKm = i === 0 ? 0 : 75;
    leg1Samples.push({
      pos: pointOnPlane(theta, visR),
      rKm,
      vSoiKms,
      vHelioKms: PLANET_ORBITAL_SPEED_KMS.earth,
      soiBodyId: "earth",
      gravityPhase: f < 0.45 ? "SURFACE ASCENT (MAX-Q)" : "GRAVITY TURN · MECO",
      physStepKm,
    });
  }

  // Leg 2: Parking LEO Circular Coast (Vis-Viva circular orbit)
  const leg2Samples = [];
  const dTh2 = th2 - th1;
  for (let i = 0; i <= 26; i += 1) {
    const f = i / 26;
    const theta = th1 + dTh2 * f;
    const physStepKm = i === 0 ? 0 : (rParkKm * Math.abs(dTh2)) / 26;
    leg2Samples.push({
      pos: pointOnPlane(theta, parkingVisR),
      rKm: rParkKm,
      vSoiKms: vParkKms,
      vHelioKms: PLANET_ORBITAL_SPEED_KMS.earth,
      soiBodyId: "earth",
      gravityPhase: "LOW EARTH PARKING ORBIT",
      physStepKm,
    });
  }

  // Leg 3: Hohmann Transfer Ellipse (Exact Vis-Viva: v(r) = sqrt(mu*(2/r - 1/a_hohmann)))
  const leg3Samples = [];
  const dTh3 = th3 - th2;
  const eHoh = (rTargetKm - rParkKm) / Math.max(1, rTargetKm + rParkKm);
  let prevR3 = rParkKm;
  for (let i = 0; i <= 48; i += 1) {
    const f = i / 48;
    const E = f * Math.PI; // perigee (0) -> apogee (PI)
    const rKm = aHohmannKm * (1 - eHoh * Math.cos(E));
    const visFrac = (1 - Math.cos(E)) * 0.5;
    const visR = THREE.MathUtils.lerp(parkingVisR, targetOrbitR, visFrac);
    const theta = th2 + dTh3 * f;
    const vSoiKms = visVivaElliptical(muE, rKm, aHohmannKm);
    const dr = rKm - prevR3;
    const rMid = (rKm + prevR3) * 0.5;
    const physStepKm = i === 0 ? 0 : Math.hypot(dr, (rMid * Math.PI) / 48);
    prevR3 = rKm;
    leg3Samples.push({
      pos: pointOnPlane(theta, visR),
      rKm,
      vSoiKms,
      vHelioKms: PLANET_ORBITAL_SPEED_KMS.earth,
      soiBodyId: "earth",
      gravityPhase:
        f < 0.15
          ? "PERIGEE TRANSFER BURN (Δv₁)"
          : isHighOrbit
            ? "HOHMANN TRANSFER ELLIPSE"
            : "PHASING TRANSFER ELLIPSE",
      physStepKm,
    });
  }

  // Leg 4: Operational Circularization (Exact Vis-Viva circular orbit at target altitude)
  const leg4Samples = [];
  const vTargetKms = visVivaElliptical(muE, rTargetKm, rTargetKm);
  const dTh4 = th4 - th3;
  for (let i = 0; i <= 26; i += 1) {
    const f = i / 26;
    const theta = th3 + dTh4 * f;
    const pos = i === 26 ? liveTargetPos.clone() : pointOnPlane(theta, targetOrbitR);
    const physStepKm = i === 0 ? 0 : (rTargetKm * Math.abs(dTh4)) / 26;
    leg4Samples.push({
      pos,
      rKm: rTargetKm,
      vSoiKms: vTargetKms,
      vHelioKms: PLANET_ORBITAL_SPEED_KMS.earth,
      soiBodyId: "earth",
      gravityPhase: f < 0.25 ? "APOGEE CIRCULARIZATION (Δv₂)" : `OPERATIONAL ${regimeName}`,
      physStepKm,
    });
  }

  // Target total duration: 17 seconds at 1x (within 16–18s spec)
  const targetName = `${Math.round(targetAltKm).toLocaleString()} km ${regimeName}`;
  const legs = [
    compilePhysicsLeg({
      samples: leg1Samples,
      realDurationSec: 3.6,
      title: "LAUNCH & GRAVITY TURN ASCENT",
      dateLabel: "T+00:00 – T+08:40",
      stageNum: 1,
      totalStages: 4,
      camDistance: 17,
      camPitch: 0.34,
      camYawOffset: 0.2,
      targetName,
      targetDistStartKm: Math.max(420, targetAltKm * 1.4),
      targetDistEndKm: Math.max(240, targetAltKm * 1.05),
    }),
    compilePhysicsLeg({
      samples: leg2Samples,
      realDurationSec: 3.4,
      title: "STAGE SEPARATION & PARKING LEO",
      dateLabel: "T+09:00 – T+45:00",
      stageNum: 2,
      totalStages: 4,
      camDistance: Math.max(20, targetOrbitR * 1.25),
      camPitch: 0.4,
      camYawOffset: 0.55,
      targetName,
      targetDistStartKm: Math.max(240, targetAltKm * 1.05),
      targetDistEndKm: Math.max(150, targetAltKm * 0.82),
    }),
    compilePhysicsLeg({
      samples: leg3Samples,
      realDurationSec: 6.2,
      title: isHighOrbit ? "HOHMANN TRANSFER ELLIPSE" : "PHASING & ORBIT RAISING",
      dateLabel: isHighOrbit ? "TRANSFER ELLIPSE" : "ORBIT RAISING",
      stageNum: 3,
      totalStages: 4,
      camDistance: baseCamDist,
      camPitch: 0.44,
      camYawOffset: 0.9,
      targetName,
      targetDistStartKm: Math.max(150, targetAltKm * 0.82),
      targetDistEndKm: Math.max(20, targetAltKm * 0.12),
    }),
    compilePhysicsLeg({
      samples: leg4Samples,
      realDurationSec: 3.8,
      title: `${regimeName} CIRCULARIZATION`,
      dateLabel: "LIVE OPERATIONAL ORBIT",
      stageNum: 4,
      totalStages: 4,
      camDistance: Math.max(14, targetOrbitR * 0.9),
      camPitch: 0.36,
      camYawOffset: 1.15,
      targetName,
      targetDistStartKm: Math.max(20, targetAltKm * 0.12),
      targetDistEndKm: 0,
    }),
  ];

  const waypoints = [
    { pos: leg1Samples[0].pos.clone(), label: "Launch Site", color: "#fb923c" },
    { pos: leg3Samples[0].pos.clone(), label: "Hohmann Burn Δv₁", color: "#38bdf8" },
    { pos: liveTargetPos.clone(), label: `${targetObj.name} Live Orbit`, color: "#34d399" },
  ];

  return assembleReplayPlan({
    id: targetObj.id,
    name: targetObj.name,
    agency: targetObj.agency || "Earth Orbit",
    isEarthLaunch: true,
    trailColor: targetObj.category === "stations" ? "#38bdf8" : "#67e8f9",
    spotlightBodyIds: new Set(["earth"]),
    waypoints,
    legs,
  });
}

// ============================================================================
//  CURATED DEEP-SPACE / LUNAR / LAGRANGE PHYSICS BLUEPRINTS (ALL 36 PROBES)
// ============================================================================

const MISSION_PHYSICS_CONFIG = {
  mangalyaan: {
    color: "#fb923c",
    targetName: "Mars",
    targetBodyId: "mars",
    orbitRaisingApogeesKm: [23566, 40186, 71636, 78276, 118642, 192874],
    orbitRaisingDurationSec: 11.5, // Constant k across all 6 loops!
    vInfEarthKms: 3.27,
    launchDate: "NOV 5, 2013",
    orbitRaiseDate: "NOV 2013 (6 BURNS)",
    tmiDate: "DEC 1, 2013",
    cruiseDate: "JAN – AUG 2014",
    arrivalDate: "SEP 24, 2014",
    capturePeriAltKm: 422,
    captureApoAltKm: 76993,
    captureVInfKms: 2.65,
  },
  "voyager-1": {
    color: "#38bdf8",
    targetName: "Interstellar Space",
    targetBodyId: "sun",
    launchDate: "SEP 5, 1977",
    vInfEarthKms: 9.8,
    flybys: [
      { bodyId: "jupiter", date: "MAR 1979", vInfKms: 10.6, periapsisKm: 348890, assistSign: 1, title: "JUPITER GRAVITY ASSIST", dur: 5.5 },
      { bodyId: "saturn", date: "NOV 1980", vInfKms: 11.4, periapsisKm: 184300, assistSign: 1, title: "SATURN & TITAN FLYBY", dur: 5.5 },
    ],
    interstellar: { date: "2012 – NOW", vInfSunKms: 16.99, dur: 6.5 },
  },
  "voyager-2": {
    color: "#7dd3fc",
    targetName: "Interstellar Space",
    targetBodyId: "sun",
    launchDate: "AUG 20, 1977",
    vInfEarthKms: 9.4,
    flybys: [
      { bodyId: "jupiter", date: "JUL 1979", vInfKms: 9.9, periapsisKm: 721670, assistSign: 1, title: "JUPITER GRAVITY ASSIST", dur: 3.4 },
      { bodyId: "saturn", date: "AUG 1981", vInfKms: 10.4, periapsisKm: 161000, assistSign: 1, title: "SATURN RING-PLANE ASSIST", dur: 3.4 },
      { bodyId: "uranus", date: "JAN 1986", vInfKms: 14.7, periapsisKm: 107000, assistSign: 1, title: "URANUS GRAVITY ASSIST", dur: 3.2 },
      { bodyId: "neptune", date: "AUG 1989", vInfKms: 16.8, periapsisKm: 29240, assistSign: 1, title: "NEPTUNE & TRITON FLYBY", dur: 3.2 },
    ],
    interstellar: { date: "2018 – NOW", vInfSunKms: 15.37, dur: 3.8 },
  },
  "new-horizons": {
    color: "#67e8f9",
    targetName: "Pluto & Kuiper Belt",
    targetBodyId: "pluto",
    launchDate: "JAN 19, 2006",
    vInfEarthKms: 12.6,
    flybys: [
      { bodyId: "jupiter", date: "FEB 2007", vInfKms: 18.8, periapsisKm: 2304535, assistSign: 1, title: "JUPITER GRAVITY ASSIST (+4 KM/S)", dur: 5.5 },
      { bodyId: "pluto", date: "JUL 2015", vInfKms: 13.78, periapsisKm: 13690, assistSign: 1, title: "PLUTO–CHARON FLYBY", dur: 4.8 },
    ],
    interstellar: { date: "2019 – NOW", vInfSunKms: 13.7, dur: 5.8 },
  },
  juno: {
    color: "#38bdf8",
    targetName: "Jupiter",
    targetBodyId: "jupiter",
    launchDate: "AUG 5, 2011",
    vInfEarthKms: 5.6,
    flybys: [
      { bodyId: "earth", date: "OCT 2013", vInfKms: 10.3, periapsisKm: 6930, assistSign: 1, title: "EARTH GRAVITY ASSIST (+7.3 KM/S)", dur: 5.2 },
    ],
    capture: { bodyId: "jupiter", date: "JUL 4, 2016", vInfKms: 5.6, periAltKm: 4200, apoAltKm: 3200000, dur: 5.8 },
  },
  "europa-clipper": {
    color: "#67e8f9",
    targetName: "Jupiter / Europa",
    targetBodyId: "jupiter",
    launchDate: "OCT 14, 2024",
    vInfEarthKms: 6.4,
    flybys: [
      { bodyId: "mars", date: "MAR 2025", vInfKms: 5.9, periapsisKm: 4270, assistSign: 1, title: "MARS GRAVITY ASSIST", dur: 5.0 },
      { bodyId: "earth", date: "DEC 2026", vInfKms: 11.4, periapsisKm: 9500, assistSign: 1, title: "EARTH MEGA GRAVITY ASSIST", dur: 5.2 },
    ],
    cruiseEnd: { date: "2027 – 2030", semiMajorAu: 3.1, dur: 6.2, title: "JOVIAN INTERPLANETARY CRUISE" },
  },
  juice: {
    color: "#93c5fd",
    targetName: "Jupiter / Ganymede",
    targetBodyId: "jupiter",
    launchDate: "APR 14, 2023",
    vInfEarthKms: 3.1,
    flybys: [
      { bodyId: "moon", date: "AUG 2024", vInfKms: 2.9, periapsisKm: 2490, assistSign: -1, title: "LUNAR–EARTH ASSIST (LEGA)", dur: 4.5 },
      { bodyId: "venus", date: "AUG 2025", vInfKms: 8.6, periapsisKm: 6600, assistSign: 1, title: "VENUS GRAVITY ASSIST", dur: 4.8 },
      { bodyId: "earth", date: "SEP 2026", vInfKms: 9.8, periapsisKm: 9200, assistSign: 1, title: "EARTH GRAVITY ASSIST", dur: 4.6 },
    ],
    cruiseEnd: { date: "2027 – 2031", semiMajorAu: 3.1, dur: 5.2, title: "CRUISE TO JUPITER" },
  },
  "parker-solar-probe": {
    color: "#fb923c",
    targetName: "Solar Corona",
    targetBodyId: "sun",
    launchDate: "AUG 12, 2018",
    vInfEarthKms: 12.2,
    flybys: [
      { bodyId: "venus", date: "OCT 2018 – 2021", vInfKms: 17.5, periapsisKm: 6880, assistSign: -1, title: "VENUS GRAVITY BRAKING #1–4", dur: 4.6 },
      { bodyId: "venus", date: "NOV 2024", vInfKms: 20.4, periapsisKm: 6430, assistSign: -1, title: "VENUS GRAVITY BRAKING #7", dur: 4.4 },
    ],
    solarDive: { date: "DEC 2024 – NOW", periAu: 0.0459, apoAu: 0.73, dur: 6.4, title: "SOLAR CORONA PERIHELION DIVE (192 KM/S)" },
  },
  "solar-orbiter": {
    color: "#facc15",
    targetName: "Solar Polar Orbit",
    targetBodyId: "sun",
    launchDate: "FEB 10, 2020",
    vInfEarthKms: 4.2,
    flybys: [
      { bodyId: "venus", date: "DEC 2020", vInfKms: 12.4, periapsisKm: 13500, assistSign: -1, title: "VENUS GRAVITY BRAKING #1", dur: 5.2 },
      { bodyId: "earth", date: "NOV 2021", vInfKms: 9.2, periapsisKm: 6830, assistSign: -1, title: "EARTH GRAVITY ASSIST", dur: 4.8 },
      { bodyId: "venus", date: "FEB 2025", vInfKms: 14.1, periapsisKm: 6450, assistSign: -1, title: "VENUS INCLINATION CRANK (17°)", dur: 5.2 },
    ],
    solarDive: { date: "2025 – NOW", periAu: 0.28, apoAu: 0.91, dur: 5.6, title: "INCLINED SOLAR POLAR ORBIT" },
  },
  bepicolombo: {
    color: "#67e8f9",
    targetName: "Mercury",
    targetBodyId: "mercury",
    launchDate: "OCT 20, 2018",
    vInfEarthKms: 3.6,
    flybys: [
      { bodyId: "venus", date: "2020 – 2021", vInfKms: 10.6, periapsisKm: 6600, assistSign: -1, title: "DUAL VENUS GRAVITY BRAKING", dur: 5.6 },
      { bodyId: "mercury", date: "2021 – 2025", vInfKms: 7.4, periapsisKm: 2640, assistSign: -1, title: "6× MERCURY BRAKING FLYBYS", dur: 5.4 },
    ],
    capture: { bodyId: "mercury", date: "2026", vInfKms: 2.2, periAltKm: 480, apoAltKm: 1500, dur: 5.4 },
  },
  "dawn-ceres": {
    color: "#94a3b8",
    targetName: "Ceres",
    targetBodyId: "ceres",
    launchDate: "SEP 27, 2007",
    vInfEarthKms: 3.4,
    flybys: [
      { bodyId: "mars", date: "FEB 2009", vInfKms: 5.1, periapsisKm: 3940, assistSign: 1, title: "MARS GRAVITY ASSIST", dur: 5.2 },
    ],
    capture: { bodyId: "ceres", date: "MAR 2015", vInfKms: 0.45, periAltKm: 35, apoAltKm: 4000, dur: 5.8 },
  },
  psyche: {
    color: "#fbbf24",
    targetName: "16 Psyche",
    targetBodyId: "sun",
    launchDate: "OCT 13, 2023",
    vInfEarthKms: 4.1,
    flybys: [
      { bodyId: "mars", date: "MAY 2026", vInfKms: 5.4, periapsisKm: 6500, assistSign: 1, title: "MARS GRAVITY ASSIST", dur: 5.4 },
    ],
    cruiseEnd: { date: "2026 – 2029", semiMajorAu: 2.4, dur: 6.8, title: "SOLAR-ELECTRIC SPIRAL → 16 PSYCHE" },
  },
  lucy: {
    color: "#f472b6",
    targetName: "Jupiter L4 Trojans",
    targetBodyId: "jupiter",
    launchDate: "OCT 16, 2021",
    vInfEarthKms: 4.4,
    flybys: [
      { bodyId: "earth", date: "OCT 2022 – DEC 2024", vInfKms: 8.6, periapsisKm: 6720, assistSign: 1, title: "DUAL EARTH GRAVITY ASSISTS", dur: 5.8 },
    ],
    cruiseEnd: { date: "2025 – 2027", semiMajorAu: 3.3, dur: 6.8, title: "L4 TROJAN ASTEROID TOUR" },
  },
  "osiris-apex": {
    color: "#34d399",
    targetName: "99942 Apophis",
    targetBodyId: "earth",
    launchDate: "SEP 8, 2016",
    vInfEarthKms: 5.4,
    flybys: [
      { bodyId: "earth", date: "SEP 2023", vInfKms: 7.1, periapsisKm: 7150, assistSign: 1, title: "BENNU SAMPLE DROP & EARTH ASSIST", dur: 5.6 },
    ],
    cruiseEnd: { date: "2024 – 2029", semiMajorAu: 1.05, dur: 6.4, title: "EXTENDED CRUISE → APOPHIS" },
  },
  hera: {
    color: "#a78bfa",
    targetName: "Didymos–Dimorphos",
    targetBodyId: "mars",
    launchDate: "OCT 7, 2024",
    vInfEarthKms: 3.9,
    flybys: [
      { bodyId: "mars", date: "MAR 2025", vInfKms: 6.1, periapsisKm: 8400, assistSign: 1, title: "MARS & DEIMOS FLYBY ASSIST", dur: 5.4 },
    ],
    cruiseEnd: { date: "2025 – 2026", semiMajorAu: 1.64, dur: 6.4, title: "DIDYMOS BINARY RENDEZVOUS" },
  },
  "tianwen-2": {
    color: "#fb7185",
    targetName: "469219 Kamoʻoalewa",
    targetBodyId: "earth",
    launchDate: "MAY 2025",
    vInfEarthKms: 3.1,
    flybys: [],
    cruiseEnd: { date: "2025 – 2026", semiMajorAu: 1.03, dur: 9.0, title: "QUASI-SATELLITE RENDEZVOUS" },
  },
  "chandrayaan-2": {
    color: "#fbbf24",
    targetName: "Moon",
    targetBodyId: "moon",
    orbitRaisingApogeesKm: [45163, 54829, 71792, 89472, 142975],
    orbitRaisingDurationSec: 8.6,
    launchDate: "JUL 22, 2019",
    orbitRaiseDate: "JUL – AUG 2019 (5 BURNS)",
    tliDate: "AUG 14, 2019",
    arrivalDate: "AUG 20, 2019",
    capturePeriAltKm: 100,
    captureApoAltKm: 100,
    captureVInfKms: 0.92,
  },
};

function buildStandardMarsConfig(mission) {
  const dates = {
    "mars-express": ["JUN 2003", "DEC 2003"],
    mro: ["AUG 2005", "MAR 2006"],
    maven: ["NOV 2013", "SEP 2014"],
    tgo: ["MAR 2016", "OCT 2016"],
    hope: ["JUL 2020", "FEB 2021"],
    "tianwen-1": ["JUL 2020", "FEB 2021"],
    escapade: ["NOV 2025", "SEP 2026"],
  };
  const [launchDate, arrivalDate] = dates[mission.id] || ["LAUNCH", "ARRIVAL"];
  return {
    color: mission.color || "#38bdf8",
    targetName: "Mars",
    targetBodyId: "mars",
    launchDate,
    vInfEarthKms: 3.15,
    flybys: [],
    capture: {
      bodyId: "mars",
      date: arrivalDate,
      vInfKms: 2.65,
      periAltKm: Math.min(800, mission.altitudeKm || 300),
      apoAltKm: Math.max(400, mission.altitudeKm || 4200),
      dur: 6.2,
    },
  };
}

/**
 * Build a true 18–22s Cislunar (Moon) or Sun–Earth Lagrange (L1/L2) physical replay plan
 */
function buildLunarOrLagrangePlan(mission, bodyPositions, liveTargetPos) {
  const earthPos = vecFromBody(bodyPositions, "earth");
  const isLagrange = mission.lagrange === "L1" || mission.lagrange === "L2";
  const cfg = MISSION_PHYSICS_CONFIG[mission.id] || null;
  const exitDir = new THREE.Vector3().subVectors(liveTargetPos, earthPos).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3().crossVectors(up, exitDir);
  if (side.lengthSq() < 0.001) side.set(1, 0, 0);
  side.normalize();

  const legs = [];
  const waypoints = [{ pos: earthPos.clone(), label: "Earth Launch", color: "#fb923c" }];
  const spotlightBodyIds = new Set(["sun", "earth"]);
  if (!isLagrange) spotlightBodyIds.add("moon");

  const muE = MU_KM3_S2.earth;
  let cursorPos = earthPos.clone().addScaledVector(side, -EARTH_SCENE_R * 1.05);

  if (isLagrange) {
    // 4-leg Sun-Earth L1/L2 Halo Transfer (total 20s at 1x)
    const dates = {
      jwst: ["DEC 25, 2021", "DEC 26, 2021", "JAN 2022", "JAN 24, 2022"],
      euclid: ["JUL 1, 2023", "JUL 2, 2023", "JUL 2023", "JUL 28, 2023"],
      soho: ["DEC 2, 1995", "DEC 3, 1995", "JAN 1996", "FEB 14, 1996"],
      dscovr: ["FEB 11, 2015", "FEB 12, 2015", "APR 2015", "JUN 8, 2015"],
      "swfo-l1": ["SEP 2025", "SEP 2025", "NOV 2025", "JAN 2026"],
    };
    const [d1, d2, d3, d4] = dates[mission.id] || ["LAUNCH", "DEPARTURE", "TRANSFER", "HALO"];
    const targetLabel = `Sun–Earth ${mission.lagrange}`;

    // Leg 1: Direct Injection Departure (6,600 km -> 350,000 km inside Earth SOI)
    const pMid1 = earthPos.clone().addScaledVector(exitDir, 30).addScaledVector(side, -5);
    const pSoi = earthPos.clone().addScaledVector(exitDir, 62).addScaledVector(up, 3);
    const leg1Curve = new THREE.CatmullRomCurve3([cursorPos, pMid1, pSoi], false, "centripetal", 0.5);
    const leg1Samples = [];
    let prevR = EARTH_RADIUS_KM + 250;
    for (let i = 0; i <= 36; i += 1) {
      const f = i / 36;
      const rKm = (EARTH_RADIUS_KM + 250) * Math.pow(LAPLACE_SOI_KM.earth / (EARTH_RADIUS_KM + 250), Math.pow(f, 1.15));
      const vSoiKms = visVivaParabolic(muE, rKm);
      leg1Samples.push({
        pos: leg1Curve.getPoint(f),
        rKm,
        vSoiKms,
        vHelioKms: PLANET_ORBITAL_SPEED_KMS.earth + (mission.lagrange === "L2" ? 0.3 : -0.3),
        soiBodyId: "earth",
        gravityPhase: f < 0.25 ? "DIRECT ESCAPE INJECTION" : "CLIMBING EARTH GRAVITY WELL",
        physStepKm: i === 0 ? 0 : Math.max(500, Math.abs(rKm - prevR) * 1.05),
      });
      prevR = rKm;
    }

    // Leg 2: Crossing Laplace SOI -> L1/L2 Transfer Coast (924,600 km -> 1,500,000 km)
    const pApproach = liveTargetPos.clone().addScaledVector(side, 7).addScaledVector(up, 2.5);
    const leg2Curve = new THREE.CatmullRomCurve3(
      [pSoi, pSoi.clone().lerp(pApproach, 0.5).addScaledVector(side, 6), pApproach],
      false,
      "centripetal",
      0.5
    );
    const leg2Samples = [];
    for (let i = 0; i <= 36; i += 1) {
      const f = i / 36;
      const rEarthKm = THREE.MathUtils.lerp(LAPLACE_SOI_KM.earth, 1500000, f);
      const rSunKm = AU_KM + (mission.lagrange === "L2" ? rEarthKm : -rEarthKm);
      const vHelioKms = visVivaElliptical(MU_KM3_S2.sun, rSunKm, rSunKm);
      const vRelEarth = THREE.MathUtils.lerp(0.95, 0.28, f);
      leg2Samples.push({
        pos: leg2Curve.getPoint(f),
        rKm: rSunKm,
        vSoiKms: vRelEarth,
        vHelioKms,
        soiBodyId: "sun",
        gravityPhase: `SUN–EARTH ${mission.lagrange} TRANSFER`,
        physStepKm: i === 0 ? 0 : (1500000 - LAPLACE_SOI_KM.earth) / 36,
      });
    }

    // Leg 3: Halo Orbit Insertion around L1/L2 ending at liveTargetPos
    const leg3Samples = [];
    const haloCenter = liveTargetPos.clone().addScaledVector(side, -3.5);
    for (let i = 0; i <= 32; i += 1) {
      const f = i / 32;
      const ang = f * Math.PI * 1.5;
      const pos =
        i === 32
          ? liveTargetPos.clone()
          : haloCenter
              .clone()
              .addScaledVector(side, Math.cos(ang) * 4.2)
              .addScaledVector(up, Math.sin(ang) * 3.4);
      const rSunKm = AU_KM + (mission.lagrange === "L2" ? 1500000 : -1500000);
      const vHelioKms = visVivaElliptical(MU_KM3_S2.sun, rSunKm, rSunKm);
      leg3Samples.push({
        pos,
        rKm: rSunKm,
        vSoiKms: 0.42 + Math.sin(ang) * 0.08,
        vHelioKms,
        soiBodyId: "sun",
        gravityPhase: `SUN–EARTH ${mission.lagrange} HALO ORBIT`,
        physStepKm: i === 0 ? 0 : 38000,
      });
    }

    waypoints.push(
      { pos: pSoi.clone(), label: "Earth Laplace SOI (924k km)", color: "#38bdf8" },
      { pos: liveTargetPos.clone(), label: `${mission.name} · ${targetLabel}`, color: "#34d399" }
    );

    legs.push(
      compilePhysicsLeg({
        samples: leg1Samples,
        realDurationSec: 6.2,
        title: "LAUNCH & PARABOLIC ESCAPE BURN",
        dateLabel: d1,
        stageNum: 1,
        totalStages: 3,
        camDistance: 46,
        camPitch: 0.44,
        camYawOffset: 0.3,
        targetName: targetLabel,
        targetDistStartKm: 1500000,
        targetDistEndKm: 575000,
      }),
      compilePhysicsLeg({
        samples: leg2Samples,
        realDurationSec: 7.4,
        title: `${mission.lagrange} DEEP-SPACE TRANSFER`,
        dateLabel: d2 === d3 ? d2 : `${d2} – ${d3}`,
        stageNum: 2,
        totalStages: 3,
        camDistance: 78,
        camPitch: 0.48,
        camYawOffset: 0.7,
        targetName: targetLabel,
        targetDistStartKm: 575000,
        targetDistEndKm: 120000,
      }),
      compilePhysicsLeg({
        samples: leg3Samples,
        realDurationSec: 6.4,
        title: `${mission.lagrange} HALO ORBIT INSERTION`,
        dateLabel: d4,
        stageNum: 3,
        totalStages: 3,
        camDistance: 34,
        camPitch: 0.42,
        camYawOffset: 1.05,
        targetName: targetLabel,
        targetDistStartKm: 120000,
        targetDistEndKm: 0,
      })
    );

    return assembleReplayPlan({
      id: mission.id,
      name: mission.name,
      agency: mission.agency || "Lagrange Observatory",
      isEarthLaunch: false,
      trailColor: mission.color || "#fde047",
      spotlightBodyIds,
      waypoints,
      legs,
    });
  }

  // === CISLUNAR (MOON) MISSIONS (18–22s at 1x) ===
  const moonPos = vecFromBody(bodyPositions, "moon");
  const lunarDir = new THREE.Vector3().subVectors(moonPos, earthPos).normalize();
  const apogees = cfg?.orbitRaisingApogeesKm || [38000, 95000];
  const loopSamples = buildOrbitRaisingEllipsesSamples(
    earthPos,
    lunarDir,
    apogees,
    220,
    cfg ? 32 : 24
  );
  cursorPos = loopSamples[loopSamples.length - 1].pos.clone();

  // Translunar Injection & Ballistic Transfer from Earth to Moon's 66,180 km Laplace SOI
  const moonSoiEntry = moonPos
    .clone()
    .addScaledVector(lunarDir, -14)
    .addScaledVector(side, 5);
  const tliMid = cursorPos.clone().lerp(moonSoiEntry, 0.5).addScaledVector(side, 10).addScaledVector(up, 3.5);
  const tliCurve = new THREE.CatmullRomCurve3([cursorPos, tliMid, moonSoiEntry], false, "centripetal", 0.5);
  const aTliKm = (EARTH_RADIUS_KM + 220 + 384400) * 0.5;
  const tliSamples = [];
  let prevR = EARTH_RADIUS_KM + 1800;
  for (let i = 0; i <= 40; i += 1) {
    const f = i / 40;
    const rKm = THREE.MathUtils.lerp(EARTH_RADIUS_KM + 1800, 384400 - LAPLACE_SOI_KM.moon, Math.pow(f, 0.92));
    const vSoiKms = visVivaElliptical(muE, rKm, aTliKm);
    tliSamples.push({
      pos: tliCurve.getPoint(f),
      rKm,
      vSoiKms,
      vHelioKms: PLANET_ORBITAL_SPEED_KMS.earth,
      soiBodyId: "earth",
      gravityPhase: f < 0.2 ? "TRANS-LUNAR INJECTION (TLI)" : "CISLUNAR TRANSFER CORRIDOR",
      physStepKm: i === 0 ? 0 : Math.max(1000, Math.abs(rKm - prevR) * 1.06),
    });
    prevR = rKm;
  }

  // Lunar SOI Capture -> Operational Lunar Orbit
  const captureSamples = buildTargetCaptureSamples({
    targetBodyId: "moon",
    targetPos: moonPos,
    entryPos: moonSoiEntry,
    finalPos: liveTargetPos,
    vInfKms: cfg?.captureVInfKms || 0.95,
    periAltKm: cfg?.capturePeriAltKm || Math.min(200, mission.altitudeKm || 100),
    apoAltKm: cfg?.captureApoAltKm || Math.max(100, mission.altitudeKm || 1200),
    steps: 40,
  });

  waypoints.push(
    { pos: moonSoiEntry.clone(), label: "Lunar Laplace SOI (66k km)", color: "#fde047" },
    { pos: liveTargetPos.clone(), label: `${mission.name} Lunar Orbit`, color: "#34d399" }
  );

  legs.push(
    compilePhysicsLeg({
      samples: loopSamples,
      realDurationSec: cfg?.orbitRaisingDurationSec || 7.0,
      title: `${apogees.length}× EARTH ORBIT-RAISING BURNS`,
      dateLabel: cfg?.orbitRaiseDate || "ORBIT RAISING",
      stageNum: 1,
      totalStages: 3,
      camDistance: 48,
      camPitch: 0.56,
      camYawOffset: 0.35,
      targetName: "Moon",
      targetDistStartKm: 384400,
      targetDistEndKm: 320000,
    }),
    compilePhysicsLeg({
      samples: tliSamples,
      realDurationSec: 6.8,
      title: "TRANS-LUNAR INJECTION (TLI)",
      dateLabel: cfg?.tliDate || "CISLUNAR CRUISE",
      stageNum: 2,
      totalStages: 3,
      camDistance: 64,
      camPitch: 0.5,
      camYawOffset: 0.72,
      targetName: "Moon",
      targetDistStartKm: 320000,
      targetDistEndKm: 66180,
    }),
    compilePhysicsLeg({
      samples: captureSamples,
      realDurationSec: 6.2,
      title: "LUNAR ORBIT INSERTION (LOI)",
      dateLabel: cfg?.arrivalDate || "LUNAR CAPTURE",
      stageNum: 3,
      totalStages: 3,
      camDistance: 20,
      camPitch: 0.42,
      camYawOffset: 1.08,
      targetName: "Moon",
      targetDistStartKm: 66180,
      targetDistEndKm: 0,
    })
  );

  return assembleReplayPlan({
    id: mission.id,
    name: mission.name,
    agency: mission.agency || "Lunar Mission",
    isEarthLaunch: false,
    trailColor: mission.color || "#7dd3fc",
    spotlightBodyIds,
    waypoints,
    legs,
  });
}

// ============================================================================
//  UNIVERSAL ENTRYPOINT: buildMissionReplayPlan
// ============================================================================

export function buildMissionReplayPlan(targetObj, bodyPositions, liveTargetPos) {
  if (!targetObj || !bodyPositions || !liveTargetPos) return null;

  const mission = MISSION_BY_ID.get(targetObj.id) || null;
  const isEarthSat =
    !mission ||
    targetObj.id === "proba-3" ||
    (targetObj.parentId === "earth" && !mission?.lagrange);

  if (isEarthSat) {
    return buildEarthOrbitLaunchPlan(targetObj, bodyPositions, liveTargetPos);
  }

  if (mission.lagrange === "L1" || mission.lagrange === "L2" || mission.parentId === "moon") {
    return buildLunarOrLagrangePlan(mission, bodyPositions, liveTargetPos);
  }

  // === INTERPLANETARY / DEEP-SPACE MISSIONS (24–30s at 1x) ===
  const cfg =
    MISSION_PHYSICS_CONFIG[mission.id] ||
    (mission.parentId === "mars" ? buildStandardMarsConfig(mission) : null) || {
      color: mission.color || "#38bdf8",
      targetName: BODY_BY_ID.get(mission.parentId)?.name || "Deep Space",
      targetBodyId: BODY_BY_ID.get(mission.parentId)?.id || "sun",
      launchDate: "LAUNCH",
      vInfEarthKms: 3.4,
      flybys: [],
      capture:
        mission.parentId && BODY_BY_ID.has(mission.parentId) && mission.parentId !== "sun"
          ? {
              bodyId: mission.parentId,
              date: "ORBITAL CAPTURE",
              vInfKms: 2.8,
              periAltKm: 500,
              apoAltKm: 8000,
              dur: 6.2,
            }
          : null,
      cruiseEnd:
        !mission.parentId || mission.parentId === "sun"
          ? { date: "HELIOCENTRIC CRUISE", semiMajorAu: 1.8, dur: 9.0, title: "DEEP-SPACE CRUISE" }
          : null,
    };

  const earthPos = vecFromBody(bodyPositions, "earth");
  const spotlightBodyIds = new Set(["sun", "earth"]);
  const waypoints = [{ pos: earthPos.clone(), label: "Earth Launch", color: "#fb923c" }];
  const legs = [];

  // Precompute target span for clean countdown distance telemetry
  const targetAu =
    typeof mission.heliocentricAu === "number"
      ? mission.heliocentricAu
      : BODY_BY_ID.get(cfg.targetBodyId)?.orbitAu || 1.52;
  const totalMissionSpanKm = Math.max(
    75e6,
    Math.abs(targetAu - 1.0) * AU_KM + targetAu * 0.35 * AU_KM
  );

  // Determine first destination direction for Earth departure
  const flybys = cfg.flybys || [];
  const firstAnchorPos =
    flybys.length > 0
      ? vecFromBody(bodyPositions, flybys[0].bodyId)
      : cfg.capture
        ? vecFromBody(bodyPositions, cfg.capture.bodyId)
        : liveTargetPos;
  const earthExitDir = new THREE.Vector3().subVectors(firstAnchorPos, earthPos).normalize();

  // Count total stages cleanly upfront
  const hasLoops = Boolean(cfg.orbitRaisingApogeesKm?.length);
  const hasFinalCapture = Boolean(cfg.capture || cfg.capturePeriAltKm);
  const hasFinalInterstellar = Boolean(cfg.interstellar);
  const hasFinalSolarDive = Boolean(cfg.solarDive);
  const hasFinalCruiseEnd = Boolean(cfg.cruiseEnd);
  const totalStages =
    (hasLoops ? 1 : 0) +
    1 + // Earth Escape / TMI
    flybys.length * 2 + // Cruise to flyby + Flyby SOI
    (hasFinalCapture ? (flybys.length === 0 ? 2 : 2) : 0) + // Cruise + Capture
    (hasFinalInterstellar ? 1 : 0) +
    (hasFinalSolarDive ? 1 : 0) +
    (hasFinalCruiseEnd ? 1 : 0);

  let stageNum = 1;
  let cursorPos = null;

  // 1. Optional Earth Orbit-Raising Slingshot Loops (Mangalyaan MOM's 6 real elliptical burns!)
  if (hasLoops) {
    const loopSamples = buildOrbitRaisingEllipsesSamples(
      earthPos,
      earthExitDir,
      cfg.orbitRaisingApogeesKm,
      247,
      44
    );
    cursorPos = loopSamples[loopSamples.length - 1].pos.clone();
    legs.push(
      compilePhysicsLeg({
        samples: loopSamples,
        realDurationSec: cfg.orbitRaisingDurationSec || 11.5,
        title: `${cfg.orbitRaisingApogeesKm.length}× EARTH ORBIT-RAISING SLINGSHOTS`,
        dateLabel: cfg.orbitRaiseDate || cfg.launchDate,
        stageNum,
        totalStages,
        camDistance: 62,
        camPitch: 0.58,
        camYawOffset: 0.35,
        targetName: cfg.targetName,
        targetDistStartKm: totalMissionSpanKm,
        targetDistEndKm: totalMissionSpanKm * 0.96,
      })
    );
    stageNum += 1;
  }

  // 2. Earth Hyperbolic Escape through Earth's 924,600 km Laplace SOI
  const escapeSamples = buildEarthEscapeSamples(
    cursorPos,
    earthPos,
    earthExitDir,
    cfg.vInfEarthKms || 3.4
  );
  cursorPos = escapeSamples[escapeSamples.length - 1].pos.clone();
  waypoints.push({ pos: cursorPos.clone(), label: "Earth Laplace SOI (924k km)", color: "#38bdf8" });

  legs.push(
    compilePhysicsLeg({
      samples: escapeSamples,
      realDurationSec: hasLoops ? 3.8 : 4.8,
      title: hasLoops ? "TRANS-MARS INJECTION (TMI)" : "LAUNCH & EARTH SOI ESCAPE",
      dateLabel: cfg.tmiDate || cfg.launchDate,
      stageNum,
      totalStages,
      camDistance: 58,
      camPitch: 0.48,
      camYawOffset: 0.5,
      targetName: cfg.targetName,
      targetDistStartKm: hasLoops ? totalMissionSpanKm * 0.96 : totalMissionSpanKm,
      targetDistEndKm: totalMissionSpanKm * 0.88,
    })
  );
  stageNum += 1;

  let prevHelioSpeed = null;

  // 3. Interplanetary Cruise Legs + True Hyperbolic Planetary Gravity Assists
  for (let i = 0; i < flybys.length; i += 1) {
    const fb = flybys[i];
    spotlightBodyIds.add(fb.bodyId);
    const pPos = vecFromBody(bodyPositions, fb.bodyId);
    const nextPos =
      i + 1 < flybys.length
        ? vecFromBody(bodyPositions, flybys[i + 1].bodyId)
        : cfg.capture
          ? vecFromBody(bodyPositions, cfg.capture.bodyId)
          : liveTargetPos;

    const inboundDir = new THREE.Vector3().subVectors(pPos, cursorPos).normalize();
    const outboundDir = new THREE.Vector3().subVectors(nextPos, pPos).normalize();

    const flybyRes = buildGravityAssistFlybySamples({
      planetId: fb.bodyId,
      planetPos: pPos,
      inboundDir,
      outboundDir,
      vInfKms: fb.vInfKms,
      periapsisKm: fb.periapsisKm,
      assistSign: fb.assistSign,
      steps: 48,
    });

    // Heliocentric cruise leg into this planet's Laplace SOI
    const cruiseSamples = buildHeliocentricLegSamples({
      startPos: cursorPos,
      endPos: flybyRes.entryPos,
      steps: 56,
      arcBulge: 0.11,
      yBow: (i % 2 === 0 ? 1 : -1) * 12,
      isHyperbolic: i > 0 && fb.assistSign > 0 && (mission.id === "voyager-1" || mission.id === "voyager-2" || mission.id === "new-horizons"),
      vInfSunKms: prevHelioSpeed ? Math.max(12, prevHelioSpeed * 0.72) : 14.5,
      vHelioStartHint: prevHelioSpeed,
      vHelioEndHint: flybyRes.samples[0].vHelioKms,
      phaseLabel: `HELIOCENTRIC CRUISE → ${fb.bodyId.toUpperCase()}`,
    });

    const fracA = 0.88 - (i / Math.max(1, flybys.length + 1)) * 0.65;
    const fracB = 0.88 - ((i + 0.65) / Math.max(1, flybys.length + 1)) * 0.65;
    const fracC = 0.88 - ((i + 1) / Math.max(1, flybys.length + 1)) * 0.65;

    legs.push(
      compilePhysicsLeg({
        samples: cruiseSamples,
        realDurationSec: flybys.length >= 3 ? 2.0 : 3.6,
        title: `HELIOCENTRIC CRUISE → ${fb.bodyId.toUpperCase()}`,
        dateLabel: "INTERPLANETARY",
        stageNum,
        totalStages,
        camDistance: 175,
        camPitch: 0.52,
        camYawOffset: 0.65 + i * 0.3,
        targetName: cfg.targetName,
        targetDistStartKm: totalMissionSpanKm * fracA,
        targetDistEndKm: totalMissionSpanKm * fracB,
      })
    );
    stageNum += 1;

    // Planetary Laplace SOI Hyperbolic Slingshot leg!
    waypoints.push({
      pos: flybyRes.periPos.clone(),
      label: `${fb.bodyId.toUpperCase()} Gravity Assist`,
      color: "#fde047",
    });

    legs.push(
      compilePhysicsLeg({
        samples: flybyRes.samples,
        realDurationSec: fb.dur || 4.8,
        title: fb.title,
        dateLabel: fb.date,
        stageNum,
        totalStages,
        camDistance: Math.max(68, getBodySceneRadius(fb.bodyId) * 5.8),
        camPitch: 0.45,
        camYawOffset: 0.85 + i * 0.3,
        targetName: cfg.targetName,
        targetDistStartKm: totalMissionSpanKm * fracB,
        targetDistEndKm: totalMissionSpanKm * fracC,
        isFlybyLeg: true,
      })
    );
    stageNum += 1;

    cursorPos = flybyRes.exitPos.clone();
    prevHelioSpeed = flybyRes.vHelioExitKms;
  }

  // 4. Final Destination Leg: Planetary Capture OR Solar Corona Dive OR Interstellar Escape OR Cruise Rendezvous
  if (hasFinalCapture) {
    const capBodyId = cfg.capture?.bodyId || cfg.targetBodyId;
    spotlightBodyIds.add(capBodyId);
    const tPos = vecFromBody(bodyPositions, capBodyId);
    const inDir = new THREE.Vector3().subVectors(tPos, cursorPos).normalize();
    const soiEntryVis = Math.max(getBodySceneRadius(capBodyId) * 4.4, 34);
    const soiEntryPos = tPos.clone().addScaledVector(inDir, -soiEntryVis);

    const cruiseToTarget = buildHeliocentricLegSamples({
      startPos: cursorPos,
      endPos: soiEntryPos,
      steps: 64,
      arcBulge: 0.12,
      yBow: 10,
      phaseLabel: `HELIOCENTRIC TRANSFER → ${capBodyId.toUpperCase()}`,
    });

    legs.push(
      compilePhysicsLeg({
        samples: cruiseToTarget,
        realDurationSec: hasLoops ? 6.2 : 8.5,
        title: `HELIOCENTRIC HOHMANN TRANSFER`,
        dateLabel: cfg.cruiseDate || "INTERPLANETARY CRUISE",
        stageNum,
        totalStages,
        camDistance: 175,
        camPitch: 0.54,
        camYawOffset: 1.0,
        targetName: cfg.targetName,
        targetDistStartKm: totalMissionSpanKm * 0.82,
        targetDistEndKm: LAPLACE_SOI_KM[capBodyId] || 577200,
      })
    );
    stageNum += 1;

    const captureSamples = buildTargetCaptureSamples({
      targetBodyId: capBodyId,
      targetPos: tPos,
      entryPos: soiEntryPos,
      finalPos: liveTargetPos,
      vInfKms: cfg.capture?.vInfKms || cfg.captureVInfKms || 2.65,
      periAltKm: cfg.capture?.periAltKm || cfg.capturePeriAltKm || 400,
      apoAltKm: cfg.capture?.apoAltKm || cfg.captureApoAltKm || 12000,
      steps: 48,
    });

    waypoints.push({
      pos: liveTargetPos.clone(),
      label: `${mission.name} · ${cfg.targetName} Orbit`,
      color: "#34d399",
    });

    legs.push(
      compilePhysicsLeg({
        samples: captureSamples,
        realDurationSec: cfg.capture?.dur || 5.8,
        title: `${capBodyId.toUpperCase()} ORBITAL CAPTURE`,
        dateLabel: cfg.capture?.date || cfg.arrivalDate || "ORBIT INSERTION",
        stageNum,
        totalStages,
        camDistance: Math.max(32, getBodySceneRadius(capBodyId) * 5.2),
        camPitch: 0.42,
        camYawOffset: 1.35,
        targetName: cfg.targetName,
        targetDistStartKm: LAPLACE_SOI_KM[capBodyId] || 577200,
        targetDistEndKm: 0,
      })
    );
  } else if (hasFinalSolarDive) {
    // Parker Solar Probe / Solar Orbiter high-eccentricity heliocentric dive obeying Vis-Viva!
    const sd = cfg.solarDive;
    const periKm = sd.periAu * AU_KM;
    const apoKm = sd.apoAu * AU_KM;
    const aKm = (periKm + apoKm) * 0.5;
    const e = (apoKm - periKm) / (apoKm + periKm);

    const diveDir = liveTargetPos.clone().normalize();
    if (diveDir.lengthSq() < 0.01) diveDir.set(1, 0, 0);
    const side = new THREE.Vector3(-diveDir.z, 0.12, diveDir.x).normalize();
    const visPeriR = 54;

    const pPeri = diveDir.clone().multiplyScalar(-visPeriR).addScaledVector(side, 22);
    const diveCurve = new THREE.CatmullRomCurve3(
      [cursorPos.clone(), pPeri, liveTargetPos.clone()],
      false,
      "centripetal",
      0.5
    );
    const diveSamples = [];
    let prevR = apoKm;
    for (let i = 0; i <= 60; i += 1) {
      const f = i / 60;
      const E = Math.PI + f * Math.PI * 1.45; // apohelion -> perihelion whip -> outbound
      const rKm = aKm * (1 - e * Math.cos(E));
      const vHelioKms = visVivaElliptical(MU_KM3_S2.sun, rKm, aKm);
      diveSamples.push({
        pos: i === 60 ? liveTargetPos.clone() : diveCurve.getPoint(f),
        rKm,
        vSoiKms: vHelioKms,
        vHelioKms,
        soiBodyId: "sun",
        gravityPhase:
          rKm < periKm * 1.85 ? "SOLAR CORONA PERIHELION WHIP" : "INNER HELIOSPHERE ELLIPSE",
        physStepKm: i === 0 ? 0 : Math.max(2e5, Math.abs(rKm - prevR) * 1.35 + periKm * 0.12),
      });
      prevR = rKm;
    }

    waypoints.push({
      pos: liveTargetPos.clone(),
      label: `${mission.name} · Solar Perihelion`,
      color: "#fb923c",
    });

    legs.push(
      compilePhysicsLeg({
        samples: diveSamples,
        realDurationSec: sd.dur || 7.2,
        title: sd.title,
        dateLabel: sd.date,
        stageNum,
        totalStages,
        camDistance: 138,
        camPitch: 0.44,
        camYawOffset: 1.4,
        targetName: cfg.targetName,
        targetDistStartKm: apoKm,
        targetDistEndKm: 0,
      })
    );
  } else if (hasFinalInterstellar) {
    // Voyager 1 / 2 / New Horizons hyperbolic solar-escape cruise
    const inter = cfg.interstellar;
    const interSamples = buildHeliocentricLegSamples({
      startPos: cursorPos,
      endPos: liveTargetPos,
      steps: 64,
      arcBulge: 0.06,
      yBow: 14,
      isHyperbolic: true,
      vInfSunKms: inter.vInfSunKms,
      phaseLabel: `HYPERBOLIC INTERSTELLAR ESCAPE (v∞ = ${inter.vInfSunKms.toFixed(1)} KM/S)`,
    });
    waypoints.push({
      pos: liveTargetPos.clone(),
      label: `${mission.name} · Live Position`,
      color: "#34d399",
    });
    legs.push(
      compilePhysicsLeg({
        samples: interSamples,
        realDurationSec: inter.dur || 5.5,
        title: "HELIOPAUSE & INTERSTELLAR ESCAPE",
        dateLabel: inter.date,
        stageNum,
        totalStages,
        camDistance: 230,
        camPitch: 0.54,
        camYawOffset: 1.5,
        targetName: cfg.targetName,
        targetDistStartKm: totalMissionSpanKm * 0.25,
        targetDistEndKm: 0,
      })
    );
  } else if (hasFinalCruiseEnd) {
    const ce = cfg.cruiseEnd;
    const endSamples = buildHeliocentricLegSamples({
      startPos: cursorPos,
      endPos: liveTargetPos,
      steps: 60,
      arcBulge: 0.1,
      yBow: 10,
      semiMajorAuOverride: ce.semiMajorAu,
      phaseLabel: ce.title,
    });
    waypoints.push({
      pos: liveTargetPos.clone(),
      label: `${mission.name} · Live Position`,
      color: "#34d399",
    });
    legs.push(
      compilePhysicsLeg({
        samples: endSamples,
        realDurationSec: ce.dur || 6.5,
        title: ce.title,
        dateLabel: ce.date,
        stageNum,
        totalStages,
        camDistance: 175,
        camPitch: 0.52,
        camYawOffset: 1.4,
        targetName: cfg.targetName,
        targetDistStartKm: totalMissionSpanKm * 0.35,
        targetDistEndKm: 0,
      })
    );
  }

  return assembleReplayPlan({
    id: mission.id,
    name: mission.name,
    agency: mission.agency || "Deep Space",
    isEarthLaunch: false,
    trailColor: cfg.color || mission.color || "#38bdf8",
    spotlightBodyIds,
    waypoints,
    legs,
  });
}
