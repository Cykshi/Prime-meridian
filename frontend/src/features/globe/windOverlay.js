import { Cartesian2, Cartesian3, SceneTransforms } from "cesium";

const PARTICLE_COUNT = 480;
const WIND_ALTITUDE_M = 25000;

const SPEED_BUCKET_STYLES = [
  "rgba(56, 189, 248, 0.65)",  // 0: deep sky blue calm (<4 m/s)
  "rgba(45, 212, 191, 0.78)",  // 1: emerald-cyan breeze (4-8 m/s)
  "rgba(250, 204, 21, 0.85)",  // 2: bright yellow (8-13 m/s)
  "rgba(249, 115, 22, 0.88)",  // 3: vivid orange gale (13-19 m/s)
  "rgba(239, 68, 68, 0.9)",    // 4: storm red (19+ m/s)
];

function getSpeedBucket(speedMs) {
  if (speedMs >= 19) return 4;
  if (speedMs >= 13) return 3;
  if (speedMs >= 8) return 2;
  if (speedMs >= 4) return 1;
  return 0;
}

/**
 * Bilinear interpolation on the regular global (u, v) wind grid (m/s).
 * Writes directly into a reusable scratch object to avoid per-particle heap allocations.
 */
function sampleGridWindInto(lat, lng, grid, out) {
  const { nx, ny, lo1, la1, dx, dy, u, v } = grid;

  const normLng = (((lng - lo1) % 360) + 360) % 360;
  const fi = normLng / dx;
  const i0 = Math.floor(fi) % nx;
  const i1 = (i0 + 1) % nx;
  const fx = fi - Math.floor(fi);

  const rawFj = (la1 - lat) / dy;
  const fj = Math.max(0, Math.min(ny - 1.0001, rawFj));
  const j0 = Math.floor(fj);
  const j1 = Math.min(j0 + 1, ny - 1);
  const fy = fj - j0;

  const idx00 = j0 * nx + i0;
  const idx10 = j0 * nx + i1;
  const idx01 = j1 * nx + i0;
  const idx11 = j1 * nx + i1;

  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;

  const uVal =
    (u[idx00] || 0) * w00 +
    (u[idx10] || 0) * w10 +
    (u[idx01] || 0) * w01 +
    (u[idx11] || 0) * w11;
  const vVal =
    (v[idx00] || 0) * w00 +
    (v[idx10] || 0) * w10 +
    (v[idx01] || 0) * w01 +
    (v[idx11] || 0) * w11;

  out.u = uVal;
  out.v = vVal;
  out.speed = Math.hypot(uVal, vVal);
}

function resetParticle(p, minLat, latSpan) {
  p.lat = minLat + Math.random() * latSpan;
  p.lng = -180 + Math.random() * 360;
  p.age = Math.floor(Math.random() * 45);
  p.maxAge = 55 + Math.floor(Math.random() * 55);
}

function isFrontHemisphere(worldPos, cameraPos) {
  const dot = Cartesian3.dot(worldPos, cameraPos);
  const pointMagSq = Cartesian3.magnitudeSquared(worldPos);
  return dot > pointMagSq * 0.88;
}

/**
 * Renders ~480 flowing, speed-colored wind streamlines projected onto the live Cesium globe
 * from a real Open-Meteo GFS/ECMWF (u, v) global vector grid.
 * Optimized with zero per-frame DOM reflows, reusable scratch vectors, and 5 batched color strokes.
 */
export function startWindParticlesOverlay(canvas, viewer, windGrid) {
  if (
    !canvas ||
    !viewer ||
    viewer.isDestroyed() ||
    !windGrid ||
    !Array.isArray(windGrid.u) ||
    windGrid.u.length === 0
  ) {
    return () => {};
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  const minLat = windGrid.la1 - (windGrid.ny - 1) * windGrid.dy;
  const maxLat = windGrid.la1;
  const latSpan = maxLat - minLat;

  const particles = Array.from({ length: PARTICLE_COUNT }, () => {
    const p = { lat: 0, lng: 0, age: 0, maxAge: 80 };
    resetParticle(p, minLat, latSpan);
    return p;
  });

  let viewWidth = 1;
  let viewHeight = 1;

  const syncSize = () => {
    const rect = canvas.getBoundingClientRect();
    viewWidth = Math.max(1, rect.width);
    viewHeight = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const nextW = Math.max(1, Math.floor(viewWidth * dpr));
    const nextH = Math.max(1, Math.floor(viewHeight * dpr));
    if (canvas.width !== nextW || canvas.height !== nextH) {
      canvas.width = nextW;
      canvas.height = nextH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  syncSize();
  window.addEventListener("resize", syncSize);

  const prevCameraPos = new Cartesian3();
  const prevCameraDir = new Cartesian3();
  const scratchFrom = new Cartesian3();
  const scratchTo = new Cartesian3();
  const scratchScreenFrom = new Cartesian2();
  const scratchScreenTo = new Cartesian2();
  const scratchWind = { u: 0, v: 0, speed: 0 };

  // Pre-allocated flat coordinate buckets (5 buckets -> 5 ctx.stroke() calls/frame instead of 750!)
  const buckets = Array.from({ length: SPEED_BUCKET_STYLES.length }, () => []);

  let rafId = null;
  let stopped = false;

  const step = () => {
    if (stopped || viewer.isDestroyed()) return;

    const cameraPos = viewer.camera.positionWC;
    const cameraDir = viewer.camera.directionWC;

    // Clear trails cleanly when the camera moves/zooms so ribbons never smear
    const cameraMoved =
      !Cartesian3.equalsEpsilon(cameraPos, prevCameraPos, 1e-4, 50) ||
      !Cartesian3.equalsEpsilon(cameraDir, prevCameraDir, 1e-4, 1e-4);

    if (cameraMoved) {
      ctx.clearRect(0, 0, viewWidth, viewHeight);
      Cartesian3.clone(cameraPos, prevCameraPos);
      Cartesian3.clone(cameraDir, prevCameraDir);
    } else {
      ctx.save();
      ctx.globalCompositeOperation = "destination-in";
      ctx.fillStyle = "rgba(0, 0, 0, 0.89)";
      ctx.fillRect(0, 0, viewWidth, viewHeight);
      ctx.restore();
    }

    for (let b = 0; b < buckets.length; b += 1) {
      buckets[b].length = 0;
    }

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.age += 1;

      if (p.age > p.maxAge || p.lat < minLat || p.lat > maxLat) {
        resetParticle(p, minLat, latSpan);
        continue;
      }

      sampleGridWindInto(p.lat, p.lng, windGrid, scratchWind);
      if (scratchWind.speed < 0.25) {
        resetParticle(p, minLat, latSpan);
        continue;
      }

      const prevLat = p.lat;
      const prevLng = p.lng;

      const stepScale = 0.042;
      const cosLat = Math.max(Math.cos((p.lat * Math.PI) / 180), 0.28);
      p.lng += (scratchWind.u * stepScale) / cosLat;
      p.lat += scratchWind.v * stepScale;

      if (p.lng > 180) p.lng -= 360;
      if (p.lng < -180) p.lng += 360;

      Cartesian3.fromDegrees(
        prevLng,
        prevLat,
        WIND_ALTITUDE_M,
        undefined,
        scratchFrom
      );
      Cartesian3.fromDegrees(
        p.lng,
        p.lat,
        WIND_ALTITUDE_M,
        undefined,
        scratchTo
      );

      if (
        !isFrontHemisphere(scratchFrom, cameraPos) ||
        !isFrontHemisphere(scratchTo, cameraPos)
      ) {
        continue;
      }

      const ptFrom = SceneTransforms.worldToWindowCoordinates(
        viewer.scene,
        scratchFrom,
        scratchScreenFrom
      );
      const ptTo = SceneTransforms.worldToWindowCoordinates(
        viewer.scene,
        scratchTo,
        scratchScreenTo
      );

      if (!ptFrom || !ptTo) continue;

      const dx = ptTo.x - ptFrom.x;
      const dy = ptTo.y - ptFrom.y;
      if (dx * dx + dy * dy > 2500) continue;

      const bucket = buckets[getSpeedBucket(scratchWind.speed)];
      bucket.push(ptFrom.x, ptFrom.y, ptTo.x, ptTo.y);
    }

    ctx.lineCap = "round";
    ctx.lineWidth = 1.25;

    for (let b = 0; b < buckets.length; b += 1) {
      const segs = buckets[b];
      if (segs.length === 0) continue;
      ctx.strokeStyle = SPEED_BUCKET_STYLES[b];
      ctx.beginPath();
      for (let j = 0; j < segs.length; j += 4) {
        ctx.moveTo(segs[j], segs[j + 1]);
        ctx.lineTo(segs[j + 2], segs[j + 3]);
      }
      ctx.stroke();
    }

    rafId = window.requestAnimationFrame(step);
  };

  rafId = window.requestAnimationFrame(step);

  return () => {
    stopped = true;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
    }
    window.removeEventListener("resize", syncSize);
    ctx.clearRect(0, 0, viewWidth, viewHeight);
  };
}
