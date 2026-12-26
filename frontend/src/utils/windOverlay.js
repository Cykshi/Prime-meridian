import { Cartesian3, SceneTransforms } from "cesium";

const PARTICLE_COUNT = 750;
const WIND_ALTITUDE_M = 25000;

function getSpeedColor(speedMs) {
  if (speedMs >= 19) return "rgba(239, 68, 68, 0.9)";   // storm red
  if (speedMs >= 13) return "rgba(249, 115, 22, 0.88)"; // vivid orange gale
  if (speedMs >= 8) return "rgba(250, 204, 21, 0.85)";  // bright yellow
  if (speedMs >= 4) return "rgba(45, 212, 191, 0.78)";  // emerald-cyan breeze
  return "rgba(56, 189, 248, 0.65)";                    // deep sky blue calm
}

/**
 * Bilinear interpolation on the regular global (u, v) wind grid (m/s).
 * Wraps longitude seamlessly around ±180° and clamps latitude to grid bounds.
 */
function sampleGridWind(lat, lng, grid) {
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

  return { u: uVal, v: vVal, speed: Math.hypot(uVal, vVal) };
}

function spawnParticle(grid) {
  const minLat = grid.la1 - (grid.ny - 1) * grid.dy;
  const maxLat = grid.la1;
  const lat = minLat + Math.random() * (maxLat - minLat);
  const lng = -180 + Math.random() * 360;
  return {
    lat,
    lng,
    age: Math.floor(Math.random() * 45),
    maxAge: 55 + Math.floor(Math.random() * 55),
  };
}

function isFrontHemisphere(worldPos, cameraPos) {
  const dot = Cartesian3.dot(worldPos, cameraPos);
  const pointMagSq = Cartesian3.magnitudeSquared(worldPos);
  return dot > pointMagSq * 0.88;
}

/**
 * Renders ~750 flowing, speed-colored wind streamlines projected onto the live Cesium globe
 * from a real Open-Meteo GFS/ECMWF (u, v) global vector grid.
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
  const particles = Array.from({ length: PARTICLE_COUNT }, () =>
    spawnParticle(windGrid)
  );

  const syncSize = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nextW = Math.max(1, Math.floor(rect.width * dpr));
    const nextH = Math.max(1, Math.floor(rect.height * dpr));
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

  let rafId = null;
  let stopped = false;

  const step = () => {
    if (stopped || viewer.isDestroyed()) return;

    const rect = canvas.getBoundingClientRect();
    const cameraPos = viewer.camera.positionWC;
    const cameraDir = viewer.camera.directionWC;

    // Clear trails cleanly when the camera moves/zooms so ribbons never smear
    const cameraMoved =
      !Cartesian3.equalsEpsilon(cameraPos, prevCameraPos, 1e-4, 50) ||
      !Cartesian3.equalsEpsilon(cameraDir, prevCameraDir, 1e-4, 1e-4);

    if (cameraMoved) {
      ctx.clearRect(0, 0, rect.width, rect.height);
      Cartesian3.clone(cameraPos, prevCameraPos);
      Cartesian3.clone(cameraDir, prevCameraDir);
    } else {
      // Gentle ribbon fade each frame (earth.nullschool.net effect)
      ctx.save();
      ctx.globalCompositeOperation = "destination-in";
      ctx.fillStyle = "rgba(0, 0, 0, 0.89)";
      ctx.fillRect(0, 0, rect.width, rect.height);
      ctx.restore();
    }

    ctx.lineCap = "round";
    ctx.lineWidth = 1.25;

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.age += 1;

      if (p.age > p.maxAge || p.lat < minLat || p.lat > maxLat) {
        particles[i] = spawnParticle(windGrid);
        continue;
      }

      const { u, v, speed } = sampleGridWind(p.lat, p.lng, windGrid);
      if (speed < 0.25) {
        particles[i] = spawnParticle(windGrid);
        continue;
      }

      const prevLat = p.lat;
      const prevLng = p.lng;

      // Convert m/s into smooth angular step per frame
      const stepScale = 0.042;
      const cosLat = Math.max(Math.cos((p.lat * Math.PI) / 180), 0.28);
      p.lng += (u * stepScale) / cosLat;
      p.lat += v * stepScale;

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
        scratchFrom
      );
      const ptTo = SceneTransforms.worldToWindowCoordinates(
        viewer.scene,
        scratchTo
      );

      if (!ptFrom || !ptTo) continue;

      const dx = ptTo.x - ptFrom.x;
      const dy = ptTo.y - ptFrom.y;
      if (dx * dx + dy * dy > 2500) continue;

      ctx.strokeStyle = getSpeedColor(speed);
      ctx.beginPath();
      ctx.moveTo(ptFrom.x, ptFrom.y);
      ctx.lineTo(ptTo.x, ptTo.y);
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
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
  };
}
