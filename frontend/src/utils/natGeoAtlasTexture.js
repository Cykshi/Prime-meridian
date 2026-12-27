// High-resolution 4096x2048 equirectangular National Geographic political desk-globe base generator
// Uses local Natural Earth 50m land polygons (/ancient/world-land-50m.geojson) — zero paid APIs.
// Oceans: airy cerulean sky-blue (#67b3dc -> #4fa0cf) with subtle bathymetry & shelf shading + faint #3a7ca5 graticule.
// Land: warm ivory / alabaster (#f2eee4) with crisp thin #3b596b coastal outline.

const LAND_GEOJSON_URL = "/ancient/world-land-50m.geojson";
let cachedNatGeoAtlasPromise = null;

function createSeededRandom(seedInit) {
  let seed = seedInit;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function projectToCanvas(lng, lat, width, height) {
  const x = ((lng + 180) / 360) * width;
  const y = ((90 - lat) / 180) * height;
  return [x, y];
}

function traceLandPaths(ctx, features, width, height) {
  ctx.beginPath();
  for (const feat of features) {
    const geom = feat?.geometry;
    if (!geom?.coordinates) continue;

    const polygons =
      geom.type === "Polygon"
        ? [geom.coordinates]
        : geom.type === "MultiPolygon"
          ? geom.coordinates
          : [];

    for (const poly of polygons) {
      for (const ring of poly) {
        if (!Array.isArray(ring) || ring.length < 3) continue;
        let prevLng = null;
        for (let i = 0; i < ring.length; i += 1) {
          const [lng, lat] = ring[i];
          const [x, y] = projectToCanvas(lng, lat, width, height);
          if (i === 0 || (prevLng !== null && Math.abs(lng - prevLng) > 180)) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
          prevLng = lng;
        }
        ctx.closePath();
      }
    }
  }
}

export function getNatGeoAtlasDataUrl() {
  if (cachedNatGeoAtlasPromise) return cachedNatGeoAtlasPromise;

  cachedNatGeoAtlasPromise = (async () => {
    const res = await fetch(LAND_GEOJSON_URL);
    if (!res.ok) {
      throw new Error(`Failed to fetch Natural Earth land coastlines (${res.status})`);
    }
    const landGeoJson = await res.json();
    const features = landGeoJson.features || [];

    const width = 2048;
    const height = 1024;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const nextRand = createSeededRandom(1888); // National Geographic Society founded 1888

    // 1. Airy cerulean / sky-blue ocean base (#67b3dc -> #4fa0cf)
    const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
    oceanGrad.addColorStop(0.0, "#75bce1");
    oceanGrad.addColorStop(0.18, "#67b3dc");
    oceanGrad.addColorStop(0.5, "#59a9d6");
    oceanGrad.addColorStop(0.82, "#4fa0cf");
    oceanGrad.addColorStop(1.0, "#75bce1");
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle organic bathymetry basin & ridge shading across deep oceans
    for (let i = 0; i < 95; i += 1) {
      const cx = nextRand() * width;
      const cy = nextRand() * height;
      const r = 130 + nextRand() * 380;
      const isShallow = i % 2 === 0;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(
        0,
        isShallow ? "rgba(138, 204, 236, 0.14)" : "rgba(52, 126, 174, 0.13)"
      );
      g.addColorStop(1, "rgba(95, 172, 214, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Soft continental-shelf pale sky-turquoise halo around every coastline
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    traceLandPaths(ctx, features, width, height);

    ctx.strokeStyle = "rgba(164, 220, 242, 0.24)";
    ctx.lineWidth = 10;
    ctx.stroke();

    ctx.strokeStyle = "rgba(184, 230, 247, 0.34)";
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.strokeStyle = "rgba(206, 239, 250, 0.45)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // 3. Faint cartographic graticule lines (15° grid in #3a7ca5 at alpha 0.25)
    ctx.save();
    ctx.strokeStyle = "rgba(58, 124, 165, 0.25)";
    ctx.lineWidth = 1.1;
    for (let lng = -165; lng <= 180; lng += 15) {
      const x = ((lng + 180) / 360) * width;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let lat = -75; lat <= 75; lat += 15) {
      const y = ((90 - lat) / 180) * height;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Subtle Equator (0°) & Prime Meridian (0°) accent hairlines
    ctx.strokeStyle = "rgba(44, 102, 140, 0.36)";
    ctx.lineWidth = 1.4;
    const eqY = height / 2;
    ctx.beginPath();
    ctx.moveTo(0, eqY);
    ctx.lineTo(width, eqY);
    ctx.stroke();

    // Dashed Tropics of Cancer & Capricorn (±23.5°)
    ctx.setLineDash([9, 7]);
    ctx.strokeStyle = "rgba(58, 124, 165, 0.26)";
    ctx.lineWidth = 1.05;
    for (const tLat of [23.5, -23.5]) {
      const ty = ((90 - tLat) / 180) * height;
      ctx.beginPath();
      ctx.moveTo(0, ty);
      ctx.lineTo(width, ty);
      ctx.stroke();
    }
    ctx.restore();

    // 4. Clean warm ivory / alabaster land base (#f2eee4)
    ctx.save();
    traceLandPaths(ctx, features, width, height);
    ctx.clip();

    const landGrad = ctx.createLinearGradient(0, 0, 0, height);
    landGrad.addColorStop(0.0, "#ede9df");
    landGrad.addColorStop(0.22, "#f2eee4");
    landGrad.addColorStop(0.5, "#f5f1e8");
    landGrad.addColorStop(0.78, "#f2eee4");
    landGrad.addColorStop(1.0, "#ede9df");
    ctx.fillStyle = landGrad;
    ctx.fillRect(0, 0, width, height);

    // Ultra-subtle relief tone variation so neutral continents feel like fine printed atlas paper
    for (let i = 0; i < 110; i += 1) {
      const cx = nextRand() * width;
      const cy = nextRand() * height;
      const r = 80 + nextRand() * 240;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(
        0,
        i % 2 === 0 ? "rgba(220, 212, 196, 0.14)" : "rgba(255, 253, 248, 0.16)"
      );
      g.addColorStop(1, "rgba(242, 238, 228, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 5. Crisp, thin coastal outline (#3b596b, ~1.0px on globe)
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    traceLandPaths(ctx, features, width, height);
    ctx.strokeStyle = "rgba(59, 89, 107, 0.88)";
    ctx.lineWidth = 1.0;
    ctx.stroke();
    ctx.restore();

    return canvas.toDataURL("image/jpeg", 0.92);
  })().catch((err) => {
    cachedNatGeoAtlasPromise = null;
    console.error("Failed to generate National Geographic desk globe base:", err);
    return null;
  });

  return cachedNatGeoAtlasPromise;
}
