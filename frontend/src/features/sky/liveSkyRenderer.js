import {
  MILKY_WAY_POINTS,
  PRECOMPUTED_CONSTELLATIONS,
  PRECOMPUTED_STARS,
  eqToHorizInto,
} from "../../physics/skyAstronomy.js";

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpRgb(c1, c2, t) {
  const ct = clamp(t, 0, 1);
  return [
    Math.round(lerp(c1[0], c2[0], ct)),
    Math.round(lerp(c1[1], c2[1], ct)),
    Math.round(lerp(c1[2], c2[2], ct)),
  ];
}

function rgbStr(c, a = 1) {
  return a >= 0.999 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

// Physically-grounded Earth-surface atmospheric sky palette stops indexed by Sun altitude (deg)
// Night uses deep atmospheric midnight-blue (#060b16 -> #0d1829) with natural airglow — never pitch-black space
const SKY_STOPS = [
  { alt: -18, zenith: [6, 11, 22], mid: [9, 18, 34], horizon: [13, 24, 41] },       // Atmospheric Night (#060b16 -> #0d1829)
  { alt: -12, zenith: [9, 17, 36], mid: [18, 30, 58], horizon: [36, 48, 76] },      // Astronomical Twilight
  { alt: -6, zenith: [15, 30, 68], mid: [42, 54, 98], horizon: [154, 94, 92] },     // Nautical Twilight (cobalt -> rose/amber)
  { alt: 0, zenith: [22, 48, 102], mid: [78, 94, 138], horizon: [236, 146, 92] },   // Sunrise / Sunset (indigo -> peach/amber)
  { alt: 6, zenith: [28, 74, 146], mid: [82, 138, 202], horizon: [242, 194, 144] }, // Golden Hour
  { alt: 16, zenith: [26, 86, 166], mid: [78, 148, 214], horizon: [186, 222, 245] },// Crisp Daylight -> pale horizon haze
  { alt: 55, zenith: [19, 76, 154], mid: [68, 142, 214], horizon: [196, 228, 248] },// High Sun Daylight
];

function sampleSkyPalette(sunAltDeg) {
  if (sunAltDeg <= SKY_STOPS[0].alt) return SKY_STOPS[0];
  const last = SKY_STOPS[SKY_STOPS.length - 1];
  if (sunAltDeg >= last.alt) return last;

  for (let i = 0; i < SKY_STOPS.length - 1; i += 1) {
    const a = SKY_STOPS[i];
    const b = SKY_STOPS[i + 1];
    if (sunAltDeg >= a.alt && sunAltDeg <= b.alt) {
      const t = (sunAltDeg - a.alt) / (b.alt - a.alt);
      return {
        zenith: lerpRgb(a.zenith, b.zenith, t),
        mid: lerpRgb(a.mid, b.mid, t),
        horizon: lerpRgb(a.horizon, b.horizon, t),
      };
    }
  }
  return last;
}

// Deterministic dome cloud wisps (azimuth, altitude, angular width, height, alpha weight)
const CLOUD_WISPS = (() => {
  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const wisps = [];
  for (let i = 0; i < 42; i += 1) {
    wisps.push({
      azRad: rand() * Math.PI * 2,
      altRad: (6 + rand() * 72) * DEG2RAD,
      rxFactor: 0.12 + rand() * 0.24,
      ryFactor: 0.04 + rand() * 0.08,
      driftRate: (0.0008 + rand() * 0.0014) * (i % 2 === 0 ? 1 : 0.7),
      threshold: (i / 42) * 0.92,
      density: 0.22 + rand() * 0.34,
    });
  }
  return wisps;
})();

// Pre-computed vertical aurora curtain ray templates (allocated ONCE outside rAF for locked 60fps)
const AURORA_CURTAIN_BANDS = [
  { bandOffset: 0.0, altLift: 0.0, phase: 0.0, speed: 0.42, rayCount: 44, weight: 1.0 },
  { bandOffset: 0.35, altLift: 0.22, phase: 2.1, speed: 0.31, rayCount: 34, weight: 0.72 },
  { bandOffset: -0.25, altLift: 0.42, phase: 4.3, speed: 0.25, rayCount: 26, weight: 0.52 },
];

const AURORA_RAYS_BY_BAND = AURORA_CURTAIN_BANDS.map((band, bIdx) => {
  let seed = 7919 + bIdx * 1013;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const rays = [];
  for (let i = 0; i < band.rayCount; i += 1) {
    rays.push({
      u: i / band.rayCount, // 0..1 across curtain azimuth span
      jitter: (rand() - 0.5) * 0.02,
      heightScale: 0.72 + rand() * 0.55,
      widthScale: 0.75 + rand() * 0.65,
      shimmerPhase: rand() * Math.PI * 2,
      shimmerSpeed: 0.7 + rand() * 0.9,
      violetTip: 0.45 + rand() * 0.55,
    });
  }
  return rays;
});

// Pre-computed deterministic 360° horizon silhouette profiles (altDeg per 1° azimuth, allocated ONCE)
const TERRAIN_PROFILES = (() => {
  const arctic = new Float32Array(360);
  const mountain = new Float32Array(360);
  const city = new Float32Array(360);
  const cityLights = [];

  // 1. Arctic Ridge: crisp sculpted snow/ice mountain ridges & open glacial fjord valleys
  for (let d = 0; d < 360; d += 1) {
    const r = d * DEG2RAD;
    const ridgeA = Math.abs(Math.sin(r * 3 + 0.4)) * 2.1;
    const ridgeB = Math.abs(Math.sin(r * 7 - 1.1)) * 1.15;
    const crags = Math.abs(Math.cos(r * 17 + 0.7)) * 0.55;
    const valleyMask = 0.55 + 0.45 * Math.cos(r * 2 - 0.6);
    arctic[d] = 0.35 + (ridgeA + ridgeB + crags) * valleyMask;
  }

  // 2. Atacama / Mountain: broad Andean volcanic ridges + flat desert mesa + subtle observatory dome
  for (let d = 0; d < 360; d += 1) {
    const r = d * DEG2RAD;
    const cordillera =
      Math.max(0, Math.sin(r * 2 - 0.8)) * 2.8 +
      Math.abs(Math.sin(r * 5 + 1.4)) * 1.2 +
      Math.sin(r * 11 + 0.3) * 0.35;
    let h = 0.55 + cordillera;
    // Minimal observatory dome silhouette around 205° (SSW)
    const domeDist = Math.abs(d - 205);
    if (domeDist <= 3) {
      h = Math.max(h, 2.3 + Math.sqrt(Math.max(0, 9 - domeDist * domeDist)) * 0.42);
    }
    mountain[d] = h;
  }

  // 3. Urban Skyline: minimal low-profile metropolitan skyline clusters separated by gentle hills
  let seed = 9187;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let d = 0; d < 360; d += 1) {
    const r = d * DEG2RAD;
    city[d] = 0.32 + Math.abs(Math.sin(r * 3 + 0.2)) * 0.55;
  }

  // Place sleek architectural blocks in 3 horizon clusters (South-East, South-West, North-West)
  const clusters = [
    { start: 138, end: 172, maxH: 3.4 },
    { start: 190, end: 228, maxH: 4.0 },
    { start: 295, end: 325, maxH: 2.8 },
    { start: 30, end: 56, maxH: 2.4 },
  ];
  for (const cl of clusters) {
    let cursor = cl.start;
    while (cursor < cl.end) {
      const span = 2 + Math.floor(rand() * 3); // 2°..4° wide building block
      const centerWeight =
        Math.sin(((cursor - cl.start) / (cl.end - cl.start)) * Math.PI);
      const bHeight =
        0.95 + (0.45 + rand() * 0.55) * cl.maxH * (0.42 + 0.58 * centerWeight);
      for (let d = cursor; d < Math.min(cl.end, cursor + span); d += 1) {
        city[d % 360] = Math.max(city[d % 360], bHeight);
      }
      // Subtle spire on tallest towers
      if (bHeight > 3.2 && cursor + 1 < cl.end) {
        city[(cursor + 1) % 360] = bHeight + 0.65;
      }
      // Subtle warm horizon window pinpricks for night sky grounding
      if (rand() > 0.35) {
        cityLights.push({
          azRad: (cursor + span * 0.5) * DEG2RAD,
          altRad: Math.max(0.45, bHeight * (0.35 + rand() * 0.45)) * DEG2RAD,
          warm: rand() > 0.3,
        });
      }
      cursor += span + (rand() > 0.6 ? 1 : 0);
    }
  }

  return { arctic, mountain, city, cityLights };
})();

function sampleTerrainAltDeg(profile, azDeg, isCity) {
  const norm = ((azDeg % 360) + 360) % 360;
  const idx0 = Math.floor(norm) % 360;
  if (isCity) return profile[idx0];
  const idx1 = (idx0 + 1) % 360;
  const frac = norm - Math.floor(norm);
  return profile[idx0] * (1 - frac) + profile[idx1] * frac;
}

// Pre-allocated camera basis & scratch vectors (zero per-frame heap allocations)
const camBasis = {
  fx: 0, fy: 0, fz: 1,
  rx: 1, ry: 0, rz: 0,
  ux: 0, uy: 1, uz: 0,
};
const scratchHoriz = { altRad: 0, azRad: 0 };
const scratchProj = { x: 0, y: 0, visible: false };
const scratchProjB = { x: 0, y: 0, visible: false };

// Reusable hit-target slot pool (zero per-frame heap allocations even with all 612 stars clickable)
const HIT_SLOT_POOL = [];
let hitSlotCursor = 0;

function recordHitTarget(hitTargets, x, y, hitRadius, priority, id) {
  let slot = HIT_SLOT_POOL[hitSlotCursor];
  if (!slot) {
    slot = { x: 0, y: 0, hitRadius: 18, priority: 1, id: "" };
    HIT_SLOT_POOL[hitSlotCursor] = slot;
  }
  hitSlotCursor += 1;
  slot.x = x;
  slot.y = y;
  slot.hitRadius = hitRadius;
  slot.priority = priority;
  slot.id = id;
  hitTargets.push(slot);
}

// Minimalist 1px circular + 4-tick crosshair lock-on reticle drawn around hovered star/object
function drawHoverReticle(ctx, x, y, baseR, labelText) {
  const ringR = Math.max(8, baseR + 6);
  const tickInner = ringR + 2;
  const tickOuter = ringR + 5.5;

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "rgba(125, 211, 252, 0.78)";
  ctx.lineWidth = 1;

  ctx.beginPath();
  ctx.arc(x, y, ringR, 0, Math.PI * 2);
  ctx.stroke();

  // Four crisp hairline crosshair ticks
  ctx.beginPath();
  ctx.moveTo(x - tickOuter, y);
  ctx.lineTo(x - tickInner, y);
  ctx.moveTo(x + tickInner, y);
  ctx.lineTo(x + tickOuter, y);
  ctx.moveTo(x, y - tickOuter);
  ctx.lineTo(x, y - tickInner);
  ctx.moveTo(x, y + tickInner);
  ctx.lineTo(x, y + tickOuter);
  ctx.stroke();

  if (labelText) {
    ctx.font = '500 10px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(224, 242, 254, 0.92)";
    ctx.fillText(labelText, x + tickOuter + 5, y);
  }
  ctx.restore();
}

function updateCameraBasis(viewAzRad, viewAltRad) {
  const cosAlt = Math.cos(viewAltRad);
  const sinAlt = Math.sin(viewAltRad);
  const sinAz = Math.sin(viewAzRad);
  const cosAz = Math.cos(viewAzRad);

  // Unit vector pointing toward (viewAz, viewAlt): x = East, y = Zenith, z = North
  camBasis.fx = cosAlt * sinAz;
  camBasis.fy = sinAlt;
  camBasis.fz = cosAlt * cosAz;

  // East-pointing right vector when facing North: right = (cosAz, 0, -sinAz)
  camBasis.rx = cosAz;
  camBasis.ry = 0;
  camBasis.rz = -sinAz;

  // Orthonormal camera up = cross(forward, right) -> always points toward Zenith even at 90°!
  camBasis.ux = -sinAlt * sinAz;
  camBasis.uy = cosAlt;
  camBasis.uz = -sinAlt * cosAz;
}

/**
 * Stereographic dome projection from (altRad, azRad) onto canvas (x, y).
 * Natural, distortion-free 360° horizon and Zenith framing at any FOV (35°..115°).
 */
function projectAltAzInto(altRad, azRad, width, height, focal, out) {
  const cosAlt = Math.cos(altRad);
  const px = cosAlt * Math.sin(azRad);
  const py = Math.sin(altRad);
  const pz = cosAlt * Math.cos(azRad);

  const dotF = px * camBasis.fx + py * camBasis.fy + pz * camBasis.fz;
  if (dotF <= -0.65) {
    out.visible = false;
    return false;
  }

  const dotR = px * camBasis.rx + py * camBasis.ry + pz * camBasis.rz;
  const dotU = px * camBasis.ux + py * camBasis.uy + pz * camBasis.uz;

  const denom = 1 + dotF;
  const k = (2 * focal) / denom;
  const x = width * 0.5 + dotR * k;
  const y = height * 0.5 - dotU * k;

  out.x = x;
  out.y = y;
  out.visible = x >= -160 && x <= width + 160 && y >= -160 && y <= height + 160;
  return out.visible;
}

/**
 * Render one full 60fps frame of the live 360° sky dome and populate `hitTargets`
 * with clickable celestial objects (Sun, Moon, planets, named bright stars).
 */
export function renderLiveSkyFrame(
  ctx,
  width,
  height,
  skyState,
  view,
  options,
  hitTargets,
  elapsedSec
) {
  hitTargets.length = 0;
  hitSlotCursor = 0;

  const { viewAzRad, viewAltRad, fovDeg } = view;
  const {
    showConstellations,
    showLabels,
    showGrid,
    showClouds,
    showAurora,
    darkSky,
    terrainType,
    cloudCoverPct,
    selectedId,
    hoveredId,
    satellites,
    auroraProfile,
  } = options;

  updateCameraBasis(viewAzRad, viewAltRad);
  const minDim = Math.min(width, height);
  const focal = (minDim * 0.5) / Math.tan((fovDeg * 0.5) * DEG2RAD);

  const sunAltDeg = skyState.sun.altDeg;
  const palette = sampleSkyPalette(sunAltDeg);
  const activeTerrain =
    terrainType === "arctic"
      ? TERRAIN_PROFILES.arctic
      : terrainType === "mountain"
        ? TERRAIN_PROFILES.mountain
        : TERRAIN_PROFILES.city;
  const isCityTerrain = terrainType !== "arctic" && terrainType !== "mountain";

  // 1. Physically-grounded atmospheric gradient aligned to Zenith -> Horizon
  const zenithProj = { x: 0, y: 0, visible: false };
  const nadirProj = { x: 0, y: 0, visible: false };
  projectAltAzInto(Math.PI * 0.499, viewAzRad, width, height, focal, zenithProj);
  projectAltAzInto(0, viewAzRad, width, height, focal, nadirProj);

  const gradTopY = Math.min(0, zenithProj.y);
  const gradBotY = Math.max(height * 0.65, nadirProj.y);
  const skyGrad = ctx.createLinearGradient(0, gradTopY, 0, gradBotY);
  skyGrad.addColorStop(0.0, rgbStr(palette.zenith));
  skyGrad.addColorStop(0.56, rgbStr(palette.mid));
  skyGrad.addColorStop(1.0, rgbStr(palette.horizon));
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle natural atmospheric horizon airglow (night) / pale Rayleigh mist (daylight) along 0°..14°
  const airglowTop = { x: 0, y: 0, visible: false };
  const airglowBot = { x: 0, y: 0, visible: false };
  projectAltAzInto(15 * DEG2RAD, viewAzRad, width, height, focal, airglowTop);
  projectAltAzInto(0, viewAzRad, width, height, focal, airglowBot);
  if (airglowBot.y > airglowTop.y) {
    const bandGrad = ctx.createLinearGradient(0, airglowTop.y, 0, airglowBot.y + 8);
    if (sunAltDeg < -6) {
      // Natural atmospheric airglow near horizon so night always feels grounded on Earth
      bandGrad.addColorStop(0.0, "rgba(38, 68, 102, 0)");
      bandGrad.addColorStop(0.65, "rgba(42, 74, 108, 0.14)");
      bandGrad.addColorStop(1.0, "rgba(64, 104, 134, 0.24)");
    } else if (sunAltDeg > 10) {
      // Crisp daylight pale horizon atmospheric scattering mist
      bandGrad.addColorStop(0.0, "rgba(220, 240, 255, 0)");
      bandGrad.addColorStop(0.6, "rgba(220, 240, 255, 0.14)");
      bandGrad.addColorStop(1.0, "rgba(232, 246, 255, 0.34)");
    } else {
      // Twilight horizon luminance band
      bandGrad.addColorStop(0.0, "rgba(244, 178, 132, 0)");
      bandGrad.addColorStop(0.65, "rgba(244, 178, 132, 0.14)");
      bandGrad.addColorStop(1.0, "rgba(252, 198, 146, 0.28)");
    }
    ctx.fillStyle = bandGrad;
    ctx.fillRect(
      0,
      Math.max(0, airglowTop.y),
      width,
      Math.max(0, airglowBot.y - Math.max(0, airglowTop.y) + 12)
    );
  }

  // Warm solar twilight / golden-hour directional scattering glow near the Sun's azimuth
  if (sunAltDeg > -14 && sunAltDeg < 22) {
    const sunGlowFactor =
      sunAltDeg < 0
        ? clamp((sunAltDeg + 14) / 14, 0, 1) * 0.55
        : clamp(1 - sunAltDeg / 22, 0.15, 0.72);
    const glowAlt = Math.max(-0.04, skyState.sun.altRad);
    if (projectAltAzInto(glowAlt, skyState.sun.azRad, width, height, focal, scratchProj)) {
      const r = Math.max(width, height) * 0.52;
      const sunGlow = ctx.createRadialGradient(
        scratchProj.x,
        scratchProj.y,
        0,
        scratchProj.x,
        scratchProj.y,
        r
      );
      sunGlow.addColorStop(0.0, `rgba(255, 194, 128, ${0.42 * sunGlowFactor})`);
      sunGlow.addColorStop(0.35, `rgba(232, 134, 92, ${0.22 * sunGlowFactor})`);
      sunGlow.addColorStop(1.0, "rgba(232, 134, 92, 0)");
      ctx.fillStyle = sunGlow;
      ctx.fillRect(0, 0, width, height);
    }
  }

  // Smooth star visibility curve: 0 in full daylight, ramping smoothly across twilight (-2° -> -14°)
  const starVisibility = clamp((-2 - sunAltDeg) / 12, 0, 1);

  // City Sky vs Dark Sky (Bortle 1) light-pollution scaling
  const nightDarkness = clamp((-4 - sunAltDeg) / 12, 0, 1);
  const milkyWayScale = darkSky ? 1.0 : 0.16;

  // 2. Subtle realistic Milky Way band at deep twilight / night
  if (starVisibility > 0.25) {
    const mwAlpha = ((starVisibility - 0.25) / 0.75) * milkyWayScale;
    for (let i = 0; i < MILKY_WAY_POINTS.length; i += 1) {
      const pt = MILKY_WAY_POINTS[i];
      eqToHorizInto(
        pt.raRad,
        pt.sinDec,
        pt.cosDec,
        skyState.sinLat,
        skyState.cosLat,
        skyState.lstRad,
        scratchHoriz
      );
      if (scratchHoriz.altRad < -0.05) continue;
      if (!projectAltAzInto(scratchHoriz.altRad, scratchHoriz.azRad, width, height, focal, scratchProj)) {
        continue;
      }
      const rad = focal * 0.22;
      const g = ctx.createRadialGradient(
        scratchProj.x,
        scratchProj.y,
        0,
        scratchProj.x,
        scratchProj.y,
        rad
      );
      const a = 0.042 * pt.intensity * mwAlpha;
      g.addColorStop(0.0, `rgba(186, 206, 236, ${a})`);
      g.addColorStop(0.5, `rgba(148, 174, 214, ${a * 0.45})`);
      g.addColorStop(1.0, "rgba(148, 174, 214, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(scratchProj.x, scratchProj.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2b. Grounded NOAA SWPC Aurora Curtains (only in nautical/astro twilight & night: sunAlt < -6°)
  if (showAurora && auroraProfile?.visible && sunAltDeg < -6) {
    const auroraNightFade = clamp((-6 - sunAltDeg) / 8, 0, 1);
    const cityAtten = darkSky ? 1.0 : 0.68;
    const totalStrength = auroraProfile.intensity * auroraNightFade * cityAtten;

    if (totalStrength > 0.03) {
      const isPoleMode = auroraProfile.mode === "pole";
      const isOvalMode = auroraProfile.mode === "oval";
      const azSpanRad = isPoleMode
        ? Math.PI * 2
        : isOvalMode
          ? Math.PI * 1.45
          : Math.PI * 0.95;
      const azCenterRad = isPoleMode
        ? 0
        : (auroraProfile.dominantAzDeg || 0) * DEG2RAD;
      const baseAltDeg = auroraProfile.baseAltDeg || 8;
      const topAltDeg = auroraProfile.topAltDeg || 38;
      const altRangeDeg = Math.max(10, topAltDeg - baseAltDeg);

      ctx.save();
      ctx.globalCompositeOperation = "screen";

      for (let b = 0; b < AURORA_CURTAIN_BANDS.length; b += 1) {
        const band = AURORA_CURTAIN_BANDS[b];
        const rays = AURORA_RAYS_BY_BAND[b];

        for (let i = 0; i < rays.length; i += 1) {
          const ray = rays[i];
          const uNorm = ray.u + ray.jitter;
          const azRad = isPoleMode
            ? (uNorm * Math.PI * 2 + Math.sin(elapsedSec * band.speed + uNorm * 12) * 0.03)
            : azCenterRad + (uNorm - 0.5) * azSpanRad;

          // Organic meandering ribbon ripple in altitude
          const wave =
            Math.sin(uNorm * 10 + elapsedSec * band.speed + band.phase) * 3.8 +
            Math.cos(uNorm * 19 - elapsedSec * band.speed * 0.7 + band.phase) * 2.1;

          const rayBaseDeg = clamp(
            baseAltDeg + band.altLift * altRangeDeg * 0.55 + wave,
            2,
            78
          );
          const rayTopDeg = clamp(
            rayBaseDeg + altRangeDeg * 0.52 * ray.heightScale,
            rayBaseDeg + 6,
            88
          );

          const okBot = projectAltAzInto(
            rayBaseDeg * DEG2RAD,
            azRad,
            width,
            height,
            focal,
            scratchProj
          );
          const okTop = projectAltAzInto(
            rayTopDeg * DEG2RAD,
            azRad,
            width,
            height,
            focal,
            scratchProjB
          );
          if (!okBot && !okTop) continue;

          // Edge taper for non-polar bands so curtains dissolve organically into the sky
          const edgeFade = isPoleMode
            ? 0.72 + 0.28 * Math.sin(uNorm * Math.PI * 4 + elapsedSec * 0.15)
            : Math.sin(clamp(uNorm, 0, 1) * Math.PI);
          const shimmer =
            0.55 + 0.45 * Math.sin(elapsedSec * ray.shimmerSpeed + ray.shimmerPhase);
          const rayAlpha = clamp(
            0.34 * totalStrength * band.weight * edgeFade * shimmer,
            0,
            0.42
          );
          if (rayAlpha < 0.015) continue;

          const grad = ctx.createLinearGradient(
            scratchProj.x,
            scratchProj.y,
            scratchProjB.x,
            scratchProjB.y
          );
          grad.addColorStop(0.0, "rgba(52, 211, 153, 0)");
          // Pale oxygen emerald-green base (#34d399)
          grad.addColorStop(0.22, `rgba(52, 211, 153, ${rayAlpha})`);
          grad.addColorStop(0.55, `rgba(52, 211, 153, ${rayAlpha * 0.58})`);
          // Soft high-altitude violet/rose upper tips (#a855f7 / #f43f5e)
          grad.addColorStop(
            0.8,
            ray.violetTip > 0.65
              ? `rgba(168, 85, 247, ${rayAlpha * 0.42})`
              : `rgba(244, 63, 94, ${rayAlpha * 0.28})`
          );
          grad.addColorStop(1.0, "rgba(168, 85, 247, 0)");

          ctx.strokeStyle = grad;
          ctx.lineCap = "round";
          ctx.lineWidth = clamp(focal * 0.036 * ray.widthScale, 8, 34);
          ctx.beginPath();
          ctx.moveTo(scratchProj.x, scratchProj.y);
          ctx.lineTo(scratchProjB.x, scratchProjB.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  // 2c. City Sky Light Pollution Dome (warm sodium-amber horizon glow 0° -> 25° when darkSky is OFF)
  if (!darkSky && nightDarkness > 0.05) {
    const horizonRef = { x: 0, y: 0, visible: false };
    const midRef = { x: 0, y: 0, visible: false };
    projectAltAzInto(0, viewAzRad, width, height, focal, horizonRef);
    projectAltAzInto(26 * DEG2RAD, viewAzRad, width, height, focal, midRef);
    if (horizonRef.y > midRef.y) {
      const domeGrad = ctx.createLinearGradient(0, midRef.y, 0, horizonRef.y + 12);
      domeGrad.addColorStop(0.0, "rgba(218, 152, 84, 0)");
      domeGrad.addColorStop(0.55, `rgba(212, 144, 82, ${0.11 * nightDarkness})`);
      domeGrad.addColorStop(1.0, `rgba(232, 162, 92, ${0.26 * nightDarkness})`);
      ctx.fillStyle = domeGrad;
      ctx.fillRect(0, Math.max(0, midRef.y), width, height - Math.max(0, midRef.y));
    }
  }

  // 3. Optional faint Alt/Az Coordinate Grid
  if (showGrid) {
    ctx.save();
    ctx.strokeStyle =
      sunAltDeg > 2
        ? "rgba(255, 255, 255, 0.16)"
        : "rgba(165, 205, 240, 0.14)";
    ctx.lineWidth = 1;

    // Altitude circles (15°, 30°, 45°, 60°, 75°)
    for (let altDeg = 15; altDeg <= 75; altDeg += 15) {
      const altR = altDeg * DEG2RAD;
      ctx.beginPath();
      let started = false;
      for (let azDeg = 0; azDeg <= 360; azDeg += 6) {
        const ok = projectAltAzInto(altR, azDeg * DEG2RAD, width, height, focal, scratchProj);
        if (!ok) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(scratchProj.x, scratchProj.y);
          started = true;
        } else {
          ctx.lineTo(scratchProj.x, scratchProj.y);
        }
      }
      ctx.stroke();
    }

    // Azimuth meridians every 30°
    for (let azDeg = 0; azDeg < 360; azDeg += 30) {
      const azR = azDeg * DEG2RAD;
      ctx.beginPath();
      let started = false;
      for (let altDeg = 0; altDeg <= 90; altDeg += 5) {
        const ok = projectAltAzInto(altDeg * DEG2RAD, azR, width, height, focal, scratchProj);
        if (!ok) {
          started = false;
          continue;
        }
        if (!started) {
          ctx.moveTo(scratchProj.x, scratchProj.y);
          started = true;
        } else {
          ctx.lineTo(scratchProj.x, scratchProj.y);
        }
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Constellation Stick-Figures (fade naturally with sky brightness)
  if (showConstellations && starVisibility > 0.08) {
    ctx.save();
    ctx.strokeStyle = `rgba(176, 212, 244, ${0.26 * starVisibility})`;
    ctx.lineWidth = 1;
    ctx.beginPath();

    for (let c = 0; c < PRECOMPUTED_CONSTELLATIONS.length; c += 1) {
      const con = PRECOMPUTED_CONSTELLATIONS[c];
      for (let s = 0; s < con.lines.length; s += 1) {
        const seg = con.lines[s];
        for (let k = 0; k < seg.length - 1; k += 1) {
          const pA = seg[k];
          const pB = seg[k + 1];
          eqToHorizInto(pA.raRad, pA.sinDec, pA.cosDec, skyState.sinLat, skyState.cosLat, skyState.lstRad, scratchHoriz);
          if (scratchHoriz.altRad < -0.04) continue;
          const okA = projectAltAzInto(scratchHoriz.altRad, scratchHoriz.azRad, width, height, focal, scratchProj);
          if (!okA) continue;

          eqToHorizInto(pB.raRad, pB.sinDec, pB.cosDec, skyState.sinLat, skyState.cosLat, skyState.lstRad, scratchHoriz);
          if (scratchHoriz.altRad < -0.04) continue;
          const okB = projectAltAzInto(scratchHoriz.altRad, scratchHoriz.azRad, width, height, focal, scratchProjB);
          if (!okB) continue;

          const dx = scratchProjB.x - scratchProj.x;
          const dy = scratchProjB.y - scratchProj.y;
          if (dx * dx + dy * dy > width * width * 0.45) continue;

          ctx.moveTo(scratchProj.x, scratchProj.y);
          ctx.lineTo(scratchProjB.x, scratchProjB.y);
        }
      }
    }
    ctx.stroke();

    if (showLabels) {
      ctx.font = '500 10px "Inter", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = `rgba(180, 212, 242, ${0.46 * starVisibility})`;
      for (let c = 0; c < PRECOMPUTED_CONSTELLATIONS.length; c += 1) {
        const con = PRECOMPUTED_CONSTELLATIONS[c];
        eqToHorizInto(
          con.center.raRad,
          con.center.sinDec,
          con.center.cosDec,
          skyState.sinLat,
          skyState.cosLat,
          skyState.lstRad,
          scratchHoriz
        );
        if (scratchHoriz.altRad < 0.04) continue;
        if (!projectAltAzInto(scratchHoriz.altRad, scratchHoriz.azRad, width, height, focal, scratchProj)) {
          continue;
        }
        ctx.fillText(con.name.toUpperCase(), scratchProj.x, scratchProj.y);
      }
    }
    ctx.restore();
  }

  // 5. Real Bright Star Catalog (612 stars; City Sky caps faint stars to mag <= 3.2, Dark Sky reveals full Bortle 1 catalog)
  // Physically realistic atmospheric scintillation + refined "diamond-dust" micro-glint & tapered 4-point cross flares.
  if (starVisibility > 0.02) {
    const baseLimit = -1.5 + starVisibility * 6.7; // reaches mag 5.2 in full Dark Sky night
    const magLimit = darkSky ? baseLimit : Math.min(baseLimit, 3.2);
    // Tone down diamond glitter automatically in twilight/daylight and City Sky light pollution
    const glitterEnv = nightDarkness * (darkSky ? 1.0 : 0.35);

    for (let i = 0; i < PRECOMPUTED_STARS.length; i += 1) {
      const star = PRECOMPUTED_STARS[i];
      if (star.mag > magLimit) break; // catalog is sorted brightest-first!

      eqToHorizInto(
        star.raRad,
        star.sinDec,
        star.cosDec,
        skyState.sinLat,
        skyState.cosLat,
        skyState.lstRad,
        scratchHoriz
      );
      const altDegNow = scratchHoriz.altRad * RAD2DEG;
      if (altDegNow <= 0.05) continue;

      // Clip cleanly above the dark foreground horizon silhouette so no star peeks below ground
      const azDegNow = ((scratchHoriz.azRad * RAD2DEG) % 360 + 360) % 360;
      const horizonClipAlt = sampleTerrainAltDeg(activeTerrain, azDegNow, isCityTerrain);
      if (altDegNow < horizonClipAlt) continue;

      if (!projectAltAzInto(scratchHoriz.altRad, scratchHoriz.azRad, width, height, focal, scratchProj)) {
        continue;
      }

      // Atmospheric extinction near the horizon (stronger near horizon in City Sky due to light dome)
      const extFactor = clamp(altDegNow / (darkSky ? 10 : 22), darkSky ? 0.32 : 0.16, 1);

      // Resting alpha sits in 0.55–0.75 for bright stars (never 1.0 clamped) so positive flashes truly sparkle
      const magNorm = clamp((magLimit - star.mag) / 4.8, 0, 1);
      const restingAlpha = (0.32 + magNorm * 0.43) * starVisibility * extFactor; // up to ~0.75 resting
      const baseRadius = clamp(2.45 - star.mag * 0.4, 0.65, 2.95);

      let alpha = restingAlpha;
      let radius = baseRadius;
      let peakFlare = 0;
      let diamondPeak = 0;
      let dustPeak = 0;
      let starFill = star.color;

      // Top ~40% of visible stars (mag < 4.2) twinkle organically; faint background stars stay calm
      if (star.mag < 4.2) {
        // Continuous altitude-driven scintillation amplitude:
        // Low sky (< 30°): amp ~0.65 | Mid sky (30°–65°): amp ~0.40 | Zenith (> 65°): amp ~0.22
        let airmassAmp;
        if (altDegNow < 22) {
          airmassAmp = 0.65;
        } else if (altDegNow < 30) {
          airmassAmp = 0.65 - ((altDegNow - 22) / 8) * 0.25; // 0.65 -> 0.40
        } else if (altDegNow < 65) {
          airmassAmp = 0.40 - ((altDegNow - 30) / 35) * 0.18; // 0.40 -> 0.22
        } else {
          airmassAmp = 0.22;
        }

        // Gentle taper near mag 3.4 -> 4.2 so there's no hard cutoff
        const magWeight = star.mag <= 3.3 ? 1 : (4.2 - star.mag) / 0.9;
        const amp = airmassAmp * magWeight;

        // Smooth blend between fast low-sky flicker (4–9 rad/s) and mid/zenith shimmer (2.5–6 rad/s)
        const lowBlend = clamp((34 - altDegNow) / 12, 0, 1);
        let wave;
        if (lowBlend > 0.99) {
          wave =
            0.52 * Math.sin(elapsedSec * star.lowFreqA + star.phaseA) +
            0.33 * Math.sin(elapsedSec * star.lowFreqB + star.phaseB) +
            0.15 * Math.sin(elapsedSec * star.lowFreqC + star.phaseC);
        } else if (lowBlend < 0.01) {
          wave =
            0.55 * Math.sin(elapsedSec * star.midFreqA + star.phaseA) +
            0.32 * Math.sin(elapsedSec * star.midFreqB + star.phaseB) +
            0.13 * Math.sin(elapsedSec * star.midFreqC + star.phaseC);
        } else {
          const wLow =
            0.52 * Math.sin(elapsedSec * star.lowFreqA + star.phaseA) +
            0.33 * Math.sin(elapsedSec * star.lowFreqB + star.phaseB) +
            0.15 * Math.sin(elapsedSec * star.lowFreqC + star.phaseC);
          const wMid =
            0.55 * Math.sin(elapsedSec * star.midFreqA + star.phaseA) +
            0.32 * Math.sin(elapsedSec * star.midFreqB + star.phaseB) +
            0.13 * Math.sin(elapsedSec * star.midFreqC + star.phaseC);
          wave = wMid + (wLow - wMid) * lowBlend;
        }

        // Dynamic alpha modulation across 0.20 -> 1.00 (never clipped flat at 1.0!)
        alpha = clamp(restingAlpha + wave * amp * 0.62 * starVisibility, 0.2 * starVisibility, 1.0);

        // Real core radius pulse: 0.75x on dips -> up to 1.45x on scintillation peaks
        const radiusScale = clamp(1 + wave * amp * 0.65, 0.75, 1.45);
        radius = baseRadius * radiusScale;

        // Positive glint strength for soft halo on bright peaks
        if (wave > 0.2 && star.mag < 2.6) {
          peakFlare = clamp((wave - 0.2) * amp * 1.4, 0, 1);
        }

        // Top 15% scintillation peak trigger for hairline 4-point diamond cross flare on bright stars (mag < 2.2)
        if (star.mag < 2.2 && glitterEnv > 0.05) {
          const twinkleNorm = clamp(0.5 + 0.5 * wave, 0, 1);
          if (twinkleNorm > 0.85) {
            diamondPeak = ((twinkleNorm - 0.85) / 0.15) * glitterEnv;
          }
        }

        // Subtle blue / crisp-white / warm-amber chromatic scintillation on low bright stars (mag < 2.2, alt < 30°)
        if (star.chromaLut && altDegNow < 30) {
          const chromaStrength = clamp((30 - altDegNow) / 24, 0, 1);
          const chromaSignal =
            (0.6 * Math.sin(elapsedSec * star.chromaFreq + star.chromaPhase) +
              0.4 * wave) *
            chromaStrength;
          const lutIdx = clamp(Math.round((chromaSignal + 1) * 3), 0, 6);
          starFill = star.chromaLut[lutIdx];
        }
      }

      // Fine background "diamond-dust" micro-glints across medium-to-faint starfield (mag 2.5–5.2)
      // Sharp u^18 envelope stays calm ~95% of the time and fires a brief ~200–350ms crisp pinpoint flash
      if (star.mag >= 2.5 && star.mag <= 5.2 && glitterEnv > 0.06) {
        const u = 0.5 + 0.5 * Math.sin(elapsedSec * star.glitterFreq + star.glitterPhase);
        const u2 = u * u;
        const u4 = u2 * u2;
        const u8 = u4 * u4;
        const env = u8 * u8 * u2 * glitterEnv * extFactor; // exact u^18 with 5 multiplies
        if (env > 0.08) {
          dustPeak = clamp(env, 0, 1);
          alpha = Math.max(alpha, clamp(0.42 + dustPeak * 0.53, 0, 0.95));
          starFill = star.glitterTint;
        }
      }

      // Soft optical halo on 1st-magnitude stars + dynamic pinpoint flare on scintillation peaks
      if ((star.mag < 1.35 || peakFlare > 0.08) && starVisibility > 0.25) {
        const haloAlpha = clamp(
          (star.mag < 1.35 ? alpha * 0.24 : 0) + peakFlare * 0.3 * starVisibility,
          0,
          0.5
        );
        const haloR = radius * (2.2 + peakFlare * 1.4);
        ctx.globalAlpha = haloAlpha;
        ctx.fillStyle = starFill;
        ctx.beginPath();
        ctx.arc(scratchProj.x, scratchProj.y, haloR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Core star disc
      ctx.globalAlpha = alpha;
      ctx.fillStyle = starFill;
      ctx.beginPath();
      ctx.arc(scratchProj.x, scratchProj.y, radius, 0, Math.PI * 2);
      ctx.fill();

      // 5a. Tapered hairline 4-point diamond cross flare on bright star peaks (mag < 2.2, top 15% of curve)
      // Drawn with 3 concentric zero-allocation hairline strokes fading to 0 alpha at tips + white-hot pinpoint
      if (diamondPeak > 0.02) {
        const magFactor = clamp((2.2 - star.mag) / 3.6, 0.22, 1);
        const flareLen = (4 + 7 * magFactor) * (0.45 + 0.55 * diamondPeak); // 4px..11px
        const sx = scratchProj.x;
        const sy = scratchProj.y;

        ctx.strokeStyle = starFill;
        // Outer tapered hairline tips (faint fade-out)
        ctx.lineWidth = 0.7;
        ctx.globalAlpha = diamondPeak * 0.24;
        ctx.beginPath();
        ctx.moveTo(sx - flareLen, sy);
        ctx.lineTo(sx + flareLen, sy);
        ctx.moveTo(sx, sy - flareLen);
        ctx.lineTo(sx, sy + flareLen);
        ctx.stroke();

        // Mid-arm cross
        const midLen = flareLen * 0.62;
        ctx.lineWidth = 0.9;
        ctx.globalAlpha = diamondPeak * 0.52;
        ctx.beginPath();
        ctx.moveTo(sx - midLen, sy);
        ctx.lineTo(sx + midLen, sy);
        ctx.moveTo(sx, sy - midLen);
        ctx.lineTo(sx, sy + midLen);
        ctx.stroke();

        // Inner bright 1px cross core
        const innerLen = flareLen * 0.32;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.0;
        ctx.globalAlpha = diamondPeak * 0.86;
        ctx.beginPath();
        ctx.moveTo(sx - innerLen, sy);
        ctx.lineTo(sx + innerLen, sy);
        ctx.moveTo(sx, sy - innerLen);
        ctx.lineTo(sx, sy + innerLen);
        ctx.stroke();

        // Crisp white-hot 1–1.5px diamond pinpoint center
        ctx.fillStyle = "#ffffff";
        ctx.globalAlpha = clamp(0.75 + diamondPeak * 0.25, 0, 1);
        ctx.beginPath();
        ctx.arc(sx, sy, 1.0 + diamondPeak * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5b. Fine background "diamond-dust" 2–4px micro-glint flash on medium-to-faint stars (mag 2.5–5.2)
      if (dustPeak > 0.08) {
        const microLen = 2.0 + dustPeak * 2.0; // 2px..4px
        const sx = scratchProj.x;
        const sy = scratchProj.y;

        ctx.strokeStyle = star.glitterTint;
        ctx.lineWidth = 0.75;
        ctx.globalAlpha = dustPeak * 0.68;
        ctx.beginPath();
        ctx.moveTo(sx - microLen, sy);
        ctx.lineTo(sx + microLen, sy);
        ctx.moveTo(sx, sy - microLen);
        ctx.lineTo(sx, sy + microLen);
        ctx.stroke();

        // Tiny crisp white-hot glint center
        ctx.fillStyle = "#ffffff";
        ctx.globalAlpha = clamp(0.65 + dustPeak * 0.3, 0, 0.95);
        ctx.beginPath();
        ctx.arc(sx, sy, 0.85 + dustPeak * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }

      // Register EVERY visible star (bright AND small/faint) for 18px hover & click inspection
      const isSel = selectedId === star.id;
      const isHov = hoveredId === star.id;
      const hasStaticLabel = showLabels && star.name && star.mag <= 1.35 && starVisibility > 0.3;

      if (isSel) {
        ctx.globalAlpha = 0.92;
        ctx.strokeStyle = "#7dd3fc";
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(scratchProj.x, scratchProj.y, Math.max(7, radius + 5), 0, Math.PI * 2);
        ctx.stroke();
      } else if (isHov) {
        drawHoverReticle(
          ctx,
          scratchProj.x,
          scratchProj.y,
          radius,
          hasStaticLabel ? null : star.displayName
        );
      }

      if (hasStaticLabel) {
        ctx.globalAlpha = 0.72 * starVisibility;
        ctx.font = '500 10px "Inter", system-ui, sans-serif';
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#e2e8f0";
        ctx.fillText(star.name, scratchProj.x + radius + 5, scratchProj.y);
      }

      recordHitTarget(
        hitTargets,
        scratchProj.x,
        scratchProj.y,
        18,
        star.name ? 2 : 1,
        star.id
      );
    }
    ctx.globalAlpha = 1;
  }

  // 6. Five Naked-Eye Planets (completely rock-steady — planets don't twinkle!)
  for (let i = 0; i < skyState.planets.length; i += 1) {
    const p = skyState.planets[i];
    if (p.altDeg <= 0.05) continue;
    const planetClipAlt = sampleTerrainAltDeg(activeTerrain, p.azDeg, isCityTerrain);
    if (p.altDeg < planetClipAlt) continue;

    // Bright planets (Venus/Jupiter) remain visible in twilight; dimmer planets emerge as sky darkens
    const planetVis =
      p.id === "venus"
        ? clamp((4 - sunAltDeg) / 8, 0.12, 1)
        : p.id === "jupiter"
          ? clamp((0 - sunAltDeg) / 8, 0, 1)
          : starVisibility;
    if (planetVis <= 0.04) continue;

    if (!projectAltAzInto(p.altRad, p.azRad, width, height, focal, scratchProj)) {
      continue;
    }

    const r = clamp(3.8 - p.mag * 0.45, 2.2, 5.2);
    const isSel = selectedId === p.id;

    ctx.save();
    ctx.globalAlpha = planetVis;
    // Soft luminous planetary disc glow
    const pg = ctx.createRadialGradient(
      scratchProj.x,
      scratchProj.y,
      0,
      scratchProj.x,
      scratchProj.y,
      r * 3.2
    );
    pg.addColorStop(0, p.color);
    pg.addColorStop(0.35, p.color + "55");
    pg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(scratchProj.x, scratchProj.y, r * 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Crisp planet core
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(scratchProj.x, scratchProj.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle iconic tilted ring for Saturn
    if (p.id === "saturn") {
      ctx.strokeStyle = "rgba(234, 211, 156, 0.78)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(scratchProj.x, scratchProj.y, r * 2.1, r * 0.65, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (isSel) {
      ctx.strokeStyle = "#7dd3fc";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(scratchProj.x, scratchProj.y, r + 6, 0, Math.PI * 2);
      ctx.stroke();
    } else if (hoveredId === p.id) {
      drawHoverReticle(ctx, scratchProj.x, scratchProj.y, r, null);
    }

    if (showLabels) {
      ctx.font = '600 10.5px "Inter", system-ui, sans-serif';
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#f8fafc";
      ctx.fillText(p.name.toUpperCase(), scratchProj.x + r + 7, scratchProj.y);
    }
    ctx.restore();

    recordHitTarget(hitTargets, scratchProj.x, scratchProj.y, 18, 3, p.id);
  }

  // 7. Moon (with exact real-time illumination phase & bright-limb orientation toward the Sun!)
  const moon = skyState.moon;
  if (moon.altDeg > -1.5 && projectAltAzInto(moon.altRad, moon.azRad, width, height, focal, scratchProj)) {
    const mx = scratchProj.x;
    const my = scratchProj.y;
    const moonR = clamp(focal * 0.015, 9, 19);

    // Compute exact on-screen direction from Moon toward Sun so lit crescent faces the Sun!
    let sunAngle = 0;
    if (projectAltAzInto(skyState.sun.altRad, skyState.sun.azRad, width, height, focal, scratchProjB)) {
      sunAngle = Math.atan2(scratchProjB.y - my, scratchProjB.x - mx);
    }

    const dayFade = sunAltDeg > 6 ? 0.58 : 1.0;

    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(sunAngle);

    // Subtle atmospheric moonlight halo at night
    if (sunAltDeg < 2 && moon.phaseFraction > 0.08) {
      const mg = ctx.createRadialGradient(0, 0, moonR * 0.8, 0, 0, moonR * 3.8);
      mg.addColorStop(0, `rgba(218, 232, 250, ${0.24 * moon.phaseFraction})`);
      mg.addColorStop(1, "rgba(218, 232, 250, 0)");
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(0, 0, moonR * 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dark side (subtle earthshine at night, blends with sky in daylight)
    ctx.beginPath();
    ctx.arc(0, 0, moonR, 0, Math.PI * 2);
    ctx.fillStyle = sunAltDeg > 4 ? "rgba(180, 208, 235, 0.14)" : "rgba(24, 34, 52, 0.72)";
    ctx.fill();

    // Lit portion oriented cleanly toward +X (Sun direction after rotation)
    const f = clamp(moon.phaseFraction, 0, 1);
    if (f > 0.01) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, moonR, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = `rgba(242, 245, 250, ${0.96 * dayFade})`;
      // Right semicircle (+X side facing Sun)
      ctx.beginPath();
      ctx.arc(0, 0, moonR, -Math.PI * 0.5, Math.PI * 0.5, false);

      // Terminator ellipse separating lit & dark halves
      const k = 1 - 2 * f; // +1 at New, 0 at Quarter, -1 at Full
      const rx = Math.abs(k) * moonR;
      if (k >= 0) {
        // Crescent: carve inward on +X side
        ctx.ellipse(0, 0, rx, moonR, 0, Math.PI * 0.5, -Math.PI * 0.5, true);
      } else {
        // Gibbous: bulge outward into -X side
        ctx.ellipse(0, 0, rx, moonR, 0, Math.PI * 0.5, -Math.PI * 0.5, false);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    if (selectedId === "moon") {
      ctx.strokeStyle = "#7dd3fc";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(mx, my, moonR + 6, 0, Math.PI * 2);
      ctx.stroke();
    } else if (hoveredId === "moon") {
      drawHoverReticle(ctx, mx, my, moonR, null);
    }

    if (showLabels) {
      ctx.font = '600 10.5px "Inter", system-ui, sans-serif';
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#f8fafc";
      ctx.fillText(`MOON (${moon.illuminationPct}%)`, mx + moonR + 8, my);
    }

    recordHitTarget(hitTargets, mx, my, Math.max(20, moonR + 6), 4, "moon");
  }

  // 8. Sun (with realistic atmospheric glare & crisp solar disc)
  const sun = skyState.sun;
  if (sun.altDeg > -1.5 && projectAltAzInto(sun.altRad, sun.azRad, width, height, focal, scratchProj)) {
    const sx = scratchProj.x;
    const sy = scratchProj.y;
    const sunR = clamp(focal * 0.016, 10, 20);
    const lowSunWarmth = clamp(1 - sun.altDeg / 14, 0, 1);

    const glareR = sunR * 7.5;
    const sg = ctx.createRadialGradient(sx, sy, sunR * 0.4, sx, sy, glareR);
    sg.addColorStop(0.0, "rgba(255, 252, 238, 0.98)");
    sg.addColorStop(
      0.22,
      `rgba(255, ${Math.round(236 - lowSunWarmth * 55)}, ${Math.round(188 - lowSunWarmth * 85)}, 0.55)`
    );
    sg.addColorStop(
      0.55,
      `rgba(255, ${Math.round(212 - lowSunWarmth * 70)}, ${Math.round(145 - lowSunWarmth * 75)}, 0.16)`
    );
    sg.addColorStop(1.0, "rgba(255, 210, 140, 0)");

    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, glareR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = lowSunWarmth > 0.6 ? "#ffe3b0" : "#fffdf2";
    ctx.beginPath();
    ctx.arc(sx, sy, sunR, 0, Math.PI * 2);
    ctx.fill();

    if (selectedId === "sun") {
      ctx.strokeStyle = "#fde68a";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, sunR + 6, 0, Math.PI * 2);
      ctx.stroke();
    } else if (hoveredId === "sun") {
      drawHoverReticle(ctx, sx, sy, sunR, null);
    }

    if (showLabels) {
      ctx.font = '600 10.5px "Inter", system-ui, sans-serif';
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#fffbeb";
      ctx.fillText("SUN", sx + sunR + 8, sy);
    }

    recordHitTarget(hitTargets, sx, sy, Math.max(20, sunR + 8), 4, "sun");
  }

  // 8b. Live Overhead Satellites (ISS, Tiangong, Hubble) with dotted -5m..+5m orbital arc
  if (Array.isArray(satellites) && satellites.length > 0) {
    for (let s = 0; s < satellites.length; s += 1) {
      const sat = satellites[s];
      if (!sat.isVisible) continue;

      // Subtle dotted trajectory arc (-5 min to +5 min)
      if (Array.isArray(sat.arcPoints) && sat.arcPoints.length >= 2) {
        ctx.save();
        ctx.setLineDash([3, 5]);
        ctx.strokeStyle =
          selectedId === sat.id
            ? "rgba(125, 211, 252, 0.85)"
            : "rgba(186, 230, 253, 0.42)";
        ctx.lineWidth = selectedId === sat.id ? 1.5 : 1.1;
        ctx.beginPath();
        let started = false;
        for (let k = 0; k < sat.arcPoints.length; k += 1) {
          const ap = sat.arcPoints[k];
          if (ap.altDeg < 0) {
            started = false;
            continue;
          }
          const ok = projectAltAzInto(
            ap.altRad,
            ap.azRad,
            width,
            height,
            focal,
            scratchProj
          );
          if (!ok) {
            started = false;
            continue;
          }
          if (!started) {
            ctx.moveTo(scratchProj.x, scratchProj.y);
            started = true;
          } else {
            ctx.lineTo(scratchProj.x, scratchProj.y);
          }
        }
        ctx.stroke();
        ctx.restore();
      }

      if (!projectAltAzInto(sat.altRad, sat.azRad, width, height, focal, scratchProj)) {
        continue;
      }

      const sx = scratchProj.x;
      const sy = scratchProj.y;
      const isSel = selectedId === sat.id;

      ctx.save();
      const pulse = 0.85 + 0.15 * Math.sin(elapsedSec * 4 + s * 2);
      const glowR = isSel ? 16 : 12;
      const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, glowR);
      sg.addColorStop(0, sat.color);
      sg.addColorStop(0.4, `${sat.color}66`);
      sg.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = sg;
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(sx, sy, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Crisp bright moving satellite diamond pin
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(sx, sy - 4.2);
      ctx.lineTo(sx + 4.2, sy);
      ctx.lineTo(sx, sy + 4.2);
      ctx.lineTo(sx - 4.2, sy);
      ctx.closePath();
      ctx.fill();

      if (isSel) {
        ctx.strokeStyle = "#7dd3fc";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(sx, sy, 9, 0, Math.PI * 2);
        ctx.stroke();
      } else if (hoveredId === sat.id) {
        drawHoverReticle(ctx, sx, sy, 4, null);
      }

      if (showLabels) {
        ctx.font = '700 10px "Inter", system-ui, sans-serif';
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle = sat.color;
        ctx.fillText(sat.name, sx + 9, sy);
      }
      ctx.restore();

      recordHitTarget(hitTargets, sx, sy, 18, 3, sat.id);
    }
  }

  // 9. Live Weather / Cloud Cover Layer (Open-Meteo real cloud_cover %)
  // Soft atmospheric wisps that never flatten or obscure bright star twinkling through thin/partial cover
  if (showClouds && cloudCoverPct > 3) {
    const coverNorm = clamp(cloudCoverPct / 100, 0, 1);
    const cloudRgb =
      sunAltDeg > 6
        ? [244, 248, 255]
        : sunAltDeg > -4
          ? [236, 178, 152]
          : [28, 42, 68];
    // At night, keep clouds airy and translucent so twinkling stars remain lively through partial cover
    const nightCloudScale = sunAltDeg < -4 ? 0.42 : 1.0;

    for (let i = 0; i < CLOUD_WISPS.length; i += 1) {
      const w = CLOUD_WISPS[i];
      if (w.threshold > coverNorm) continue;

      const az = w.azRad + elapsedSec * w.driftRate;
      if (!projectAltAzInto(w.altRad, az, width, height, focal, scratchProj)) {
        continue;
      }

      const rx = focal * w.rxFactor * (0.85 + coverNorm * 0.45);
      const ry = focal * w.ryFactor * (0.85 + coverNorm * 0.45);
      const alpha = w.density * (0.24 + coverNorm * 0.5) * nightCloudScale;

      ctx.save();
      ctx.translate(scratchProj.x, scratchProj.y);
      ctx.scale(1, ry / rx);
      const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      cg.addColorStop(0.0, rgbStr(cloudRgb, alpha));
      cg.addColorStop(0.55, rgbStr(cloudRgb, alpha * 0.45));
      cg.addColorStop(1.0, rgbStr(cloudRgb, 0));
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 10. Grounded Dark Foreground Horizon Silhouette (Arctic Ridge / Mountain / Urban Skyline)
  const terrainPts = [];
  const baseHorizonPts = [];
  const viewAzDegCenter = ((viewAzRad * RAD2DEG) % 360 + 360) % 360;
  const stepDeg = isCityTerrain ? 1 : 2;

  for (let off = -140; off <= 140; off += stepDeg) {
    const azDeg = ((viewAzDegCenter + off) % 360 + 360) % 360;
    const azRad = azDeg * DEG2RAD;
    const hDeg = sampleTerrainAltDeg(activeTerrain, azDeg, isCityTerrain);

    if (projectAltAzInto(hDeg * DEG2RAD, azRad, width, height, focal, scratchProj)) {
      terrainPts.push({ x: scratchProj.x, y: scratchProj.y });
    }
    if (off % 2 === 0 && projectAltAzInto(0, azRad, width, height, focal, scratchProjB)) {
      baseHorizonPts.push({ x: scratchProjB.x, y: scratchProjB.y });
    }
  }

  if (terrainPts.length >= 2) {
    terrainPts.sort((a, b) => a.x - b.x);
    let minTerrainY = height;
    for (let i = 0; i < terrainPts.length; i += 1) {
      if (terrainPts[i].y < minTerrainY) minTerrainY = terrainPts[i].y;
    }

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-40, height + 40);
    ctx.lineTo(terrainPts[0].x - 40, terrainPts[0].y);
    for (let i = 0; i < terrainPts.length; i += 1) {
      ctx.lineTo(terrainPts[i].x, terrainPts[i].y);
    }
    const lastTerrain = terrainPts[terrainPts.length - 1];
    ctx.lineTo(lastTerrain.x + 40, lastTerrain.y);
    ctx.lineTo(width + 40, height + 40);
    ctx.closePath();

    // Grounded earth-foreground tone (deep slate/navy silhouette rather than flat #000)
    const groundGrad = ctx.createLinearGradient(0, Math.max(0, minTerrainY - 6), 0, height);
    if (terrainType === "arctic") {
      groundGrad.addColorStop(0.0, sunAltDeg > 4 ? "#172536" : "#0b1422");
      groundGrad.addColorStop(0.45, sunAltDeg > 4 ? "#0f1a28" : "#070e18");
      groundGrad.addColorStop(1.0, "#040810");
    } else if (terrainType === "mountain") {
      groundGrad.addColorStop(0.0, sunAltDeg > 4 ? "#1d1a1c" : "#0c111b");
      groundGrad.addColorStop(0.45, "#080c14");
      groundGrad.addColorStop(1.0, "#04070d");
    } else {
      groundGrad.addColorStop(0.0, sunAltDeg > 4 ? "#151d2a" : "#0a101b");
      groundGrad.addColorStop(0.45, "#070b14");
      groundGrad.addColorStop(1.0, "#03060c");
    }
    ctx.fillStyle = groundGrad;
    ctx.fill();

    // Subtle atmospheric ridge highlight along silhouette crest
    ctx.beginPath();
    for (let i = 0; i < terrainPts.length; i += 1) {
      if (i === 0) ctx.moveTo(terrainPts[i].x, terrainPts[i].y);
      else ctx.lineTo(terrainPts[i].x, terrainPts[i].y);
    }
    ctx.strokeStyle =
      terrainType === "arctic"
        ? sunAltDeg > 4
          ? "rgba(218, 238, 255, 0.45)"
          : "rgba(162, 212, 245, 0.28)"
        : sunAltDeg > 4
          ? "rgba(220, 236, 252, 0.24)"
          : "rgba(148, 178, 212, 0.18)";
    ctx.lineWidth = terrainType === "arctic" ? 1.25 : 1.0;
    ctx.stroke();

    // Tiny subtle warm skyline lights at night for urban presets
    if (terrainType === "city" && sunAltDeg < -4) {
      const lightAlpha = clamp((-4 - sunAltDeg) / 8, 0, 1) * (darkSky ? 0.35 : 0.72);
      const lights = TERRAIN_PROFILES.cityLights;
      for (let i = 0; i < lights.length; i += 1) {
        const l = lights[i];
        if (!projectAltAzInto(l.altRad, l.azRad, width, height, focal, scratchProj)) {
          continue;
        }
        if (scratchProj.x < 8 || scratchProj.x > width - 8) continue;
        ctx.fillStyle = l.warm
          ? `rgba(253, 218, 152, ${lightAlpha})`
          : `rgba(214, 232, 252, ${lightAlpha * 0.8})`;
        ctx.fillRect(scratchProj.x - 0.8, scratchProj.y - 0.8, 1.6, 1.6);
      }
    }

    ctx.restore();
  }

  // 11. Gliding Observatory Horizontal Compass Ruler (along 0° horizon or pinned cleanly when looking near zenith)
  const horizonCenterProj = { x: width * 0.5, y: height * 0.8, visible: false };
  projectAltAzInto(0, viewAzRad, width, height, focal, horizonCenterProj);
  const compassPinned = !horizonCenterProj.visible || horizonCenterProj.y > height - 112;
  const pinnedY = height - 118;

  // Faint 0° astronomical horizon reference baseline
  if (!compassPinned && baseHorizonPts.length >= 2) {
    baseHorizonPts.sort((a, b) => a.x - b.x);
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < baseHorizonPts.length; i += 1) {
      if (i === 0) ctx.moveTo(baseHorizonPts[i].x, baseHorizonPts[i].y);
      else ctx.lineTo(baseHorizonPts[i].x, baseHorizonPts[i].y);
    }
    ctx.strokeStyle = "rgba(186, 218, 248, 0.24)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  } else if (compassPinned) {
    ctx.save();
    const rulerGrad = ctx.createLinearGradient(width * 0.12, 0, width * 0.88, 0);
    rulerGrad.addColorStop(0, "rgba(186, 218, 248, 0)");
    rulerGrad.addColorStop(0.2, "rgba(186, 218, 248, 0.22)");
    rulerGrad.addColorStop(0.8, "rgba(186, 218, 248, 0.22)");
    rulerGrad.addColorStop(1, "rgba(186, 218, 248, 0)");
    ctx.strokeStyle = rulerGrad;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(width * 0.12, pinnedY);
    ctx.lineTo(width * 0.88, pinnedY);
    ctx.stroke();
    ctx.restore();
  }

  const CARDINAL_BY_DEG = {
    0: { label: "N", major: true },
    45: { label: "NE", major: false },
    90: { label: "E", major: true },
    135: { label: "SE", major: false },
    180: { label: "S", major: true },
    225: { label: "SW", major: false },
    270: { label: "W", major: true },
    315: { label: "NW", major: false },
  };

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  // Smooth gliding ticks every 5°, medium ticks every 15°, labeled cardinals every 45°
  const pxPerDegPinned = (width * 0.72) / Math.max(45, fovDeg * 1.15);
  for (let azDeg = 0; azDeg < 360; azDeg += 5) {
    let tx;
    let ty;
    let edgeAlpha;

    if (!compassPinned) {
      if (!projectAltAzInto(0, azDeg * DEG2RAD, width, height, focal, scratchProj)) {
        continue;
      }
      if (scratchProj.x < 28 || scratchProj.x > width - 28) continue;
      if (scratchProj.y > height - 96) continue;
      tx = scratchProj.x;
      ty = scratchProj.y;
      edgeAlpha = clamp(Math.min(tx - 28, width - 28 - tx) / 70, 0, 1);
    } else {
      let diff = ((azDeg - viewAzDegCenter + 540) % 360) - 180;
      tx = width * 0.5 + diff * pxPerDegPinned;
      if (tx < width * 0.14 || tx > width * 0.86) continue;
      ty = pinnedY;
      edgeAlpha = clamp(
        Math.min(tx - width * 0.14, width * 0.86 - tx) / 75,
        0,
        1
      );
    }

    const cardinal = CARDINAL_BY_DEG[azDeg];
    const is15 = azDeg % 15 === 0;
    const tickH = cardinal?.major ? 9 : cardinal ? 7 : is15 ? 5 : 3;

    ctx.strokeStyle = cardinal?.major
      ? `rgba(226, 242, 255, ${0.8 * edgeAlpha})`
      : cardinal
        ? `rgba(186, 214, 240, ${0.58 * edgeAlpha})`
        : is15
          ? `rgba(168, 198, 226, ${0.34 * edgeAlpha})`
          : `rgba(148, 178, 206, ${0.18 * edgeAlpha})`;
    ctx.lineWidth = cardinal?.major ? 1.4 : 1;
    ctx.beginPath();
    ctx.moveTo(tx, ty - tickH * 0.45);
    ctx.lineTo(tx, ty + tickH * 0.55);
    ctx.stroke();

    if (cardinal) {
      ctx.font = cardinal.major
        ? '700 11px "Orbitron", "Inter", system-ui, sans-serif'
        : '600 9.5px "Inter", system-ui, sans-serif';
      ctx.fillStyle =
        cardinal.label === "N"
          ? `rgba(125, 211, 252, ${0.98 * edgeAlpha})`
          : cardinal.major
            ? `rgba(241, 245, 249, ${0.92 * edgeAlpha})`
            : `rgba(194, 214, 234, ${0.72 * edgeAlpha})`;
      ctx.fillText(cardinal.label, tx, ty + 7);
    } else if (is15 && fovDeg < 88 && azDeg % 30 === 0) {
      ctx.font = '500 8.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = `rgba(168, 194, 220, ${0.42 * edgeAlpha})`;
      ctx.fillText(`${azDeg}°`, tx, ty + 6);
    }
  }

  // Subtle centered heading caret on the compass ruler marking exact viewer azimuth
  const caretY = compassPinned ? pinnedY : Math.min(height - 102, horizonCenterProj.y);
  if (caretY < height - 96 && caretY > 80) {
    ctx.fillStyle = "rgba(125, 211, 252, 0.88)";
    ctx.beginPath();
    ctx.moveTo(width * 0.5, caretY - 7);
    ctx.lineTo(width * 0.5 - 3.5, caretY - 12);
    ctx.lineTo(width * 0.5 + 3.5, caretY - 12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
