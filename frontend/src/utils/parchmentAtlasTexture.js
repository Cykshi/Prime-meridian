// High-resolution equirectangular aged-parchment & hand-inked cartography atlas generator
// Uses local Natural Earth 50m land polygons (/ancient/world-land-50m.geojson) — zero paid APIs.

const LAND_GEOJSON_URL = "/ancient/world-land-50m.geojson";
let cachedParchmentAtlasPromise = null;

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

function drawCompassRose(ctx, cx, cy, outerR, rayLen) {
  ctx.save();
  // 16 faint portolan rhumb rays radiating across the ocean
  ctx.strokeStyle = "rgba(74, 54, 32, 0.13)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 16; i += 1) {
    const angle = (i * Math.PI) / 8;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(angle) * rayLen, cy + Math.sin(angle) * rayLen);
    ctx.stroke();
  }

  // Ornamental compass ring + 8-point engraved wind star
  ctx.strokeStyle = "rgba(74, 54, 32, 0.28)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, outerR * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = "rgba(74, 54, 32, 0.24)";
  ctx.beginPath();
  for (let i = 0; i < 16; i += 1) {
    const r = i % 2 === 0 ? (i % 4 === 0 ? outerR * 1.15 : outerR * 0.78) : outerR * 0.22;
    const angle = (i * Math.PI) / 8 - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function getAntiqueParchmentAtlasDataUrl() {
  if (cachedParchmentAtlasPromise) return cachedParchmentAtlasPromise;

  cachedParchmentAtlasPromise = (async () => {
    const res = await fetch(LAND_GEOJSON_URL);
    if (!res.ok) {
      throw new Error(`Failed to fetch Natural Earth land coastlines (${res.status})`);
    }
    const landGeoJson = await res.json();
    const features = landGeoJson.features || [];

    const width = 4096;
    const height = 2048;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const nextRand = createSeededRandom(1492);

    // 1. Warm muted tea-stained parchment ocean base (#cbb893 -> #bcae91)
    const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
    oceanGrad.addColorStop(0.0, "#b8a786");
    oceanGrad.addColorStop(0.18, "#c5b492");
    oceanGrad.addColorStop(0.5, "#cfc09f");
    oceanGrad.addColorStop(0.82, "#c5b492");
    oceanGrad.addColorStop(1.0, "#b8a786");
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, width, height);

    // Organic aged-vellum mottling across ocean surface
    for (let i = 0; i < 130; i += 1) {
      const cx = nextRand() * width;
      const cy = nextRand() * height;
      const r = 120 + nextRand() * 360;
      const warm = i % 2 === 0;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(
        0,
        warm ? "rgba(226, 211, 178, 0.16)" : "rgba(156, 138, 104, 0.14)"
      );
      g.addColorStop(1, "rgba(198, 182, 148, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Portolan rhumb-line networks & compass roses across major oceans
    const roses = [
      { lng: -36, lat: 26, r: 34, rays: 950 }, // North Atlantic
      { lng: -16, lat: -22, r: 30, rays: 850 }, // South Atlantic
      { lng: 74, lat: -14, r: 34, rays: 950 }, // Indian Ocean
      { lng: -138, lat: 10, r: 36, rays: 1050 }, // Central Pacific
      { lng: 158, lat: -18, r: 28, rays: 800 }, // Coral/South Pacific
    ];
    for (const rose of roses) {
      const [rx, ry] = projectToCanvas(rose.lng, rose.lat, width, height);
      drawCompassRose(ctx, rx, ry, rose.r, rose.rays);
    }

    // 3. Delicate bronze-ink latitude/longitude graticule (15° grid + Equator & Tropics)
    ctx.save();
    ctx.strokeStyle = "rgba(90, 66, 40, 0.16)";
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

    // Subtle double-ruled Equator (0°)
    const eqY = height / 2;
    ctx.strokeStyle = "rgba(74, 52, 28, 0.26)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, eqY - 1.5);
    ctx.lineTo(width, eqY - 1.5);
    ctx.moveTo(0, eqY + 1.5);
    ctx.lineTo(width, eqY + 1.5);
    ctx.stroke();

    // Dashed Tropics of Cancer & Capricorn (±23.5°)
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = "rgba(90, 66, 40, 0.22)";
    ctx.lineWidth = 1.1;
    for (const tLat of [23.5, -23.5]) {
      const ty = ((90 - tLat) / 180) * height;
      ctx.beginPath();
      ctx.moveTo(0, ty);
      ctx.lineTo(width, ty);
      ctx.stroke();
    }
    ctx.restore();

    // 4. Concentric engraved coastal sepia water-shading bands outside every shoreline
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    traceLandPaths(ctx, features, width, height);

    ctx.strokeStyle = "rgba(68, 54, 36, 0.08)";
    ctx.lineWidth = 14;
    ctx.stroke();

    ctx.strokeStyle = "rgba(68, 54, 36, 0.12)";
    ctx.lineWidth = 7.5;
    ctx.stroke();

    ctx.strokeStyle = "rgba(64, 48, 30, 0.19)";
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.restore();

    // 5. Luminous warm aged-vellum landmasses (#efe1c0 -> #dec99d) clipped to 50m coastlines
    ctx.save();
    traceLandPaths(ctx, features, width, height);
    ctx.clip();

    const landGrad = ctx.createLinearGradient(0, 0, 0, height);
    landGrad.addColorStop(0.0, "#dcc79b");
    landGrad.addColorStop(0.2, "#e8d8b6");
    landGrad.addColorStop(0.5, "#efe1c2");
    landGrad.addColorStop(0.8, "#e6d4ae");
    landGrad.addColorStop(1.0, "#dac498");
    ctx.fillStyle = landGrad;
    ctx.fillRect(0, 0, width, height);

    // Organic aged vellum patina & warm sepia mottling inside continents
    for (let i = 0; i < 180; i += 1) {
      const cx = nextRand() * width;
      const cy = nextRand() * height;
      const r = 70 + nextRand() * 260;
      const isDarkStain = i % 2 === 0;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(
        0,
        isDarkStain ? "rgba(186, 152, 98, 0.15)" : "rgba(252, 244, 224, 0.22)"
      );
      g.addColorStop(1, "rgba(232, 216, 182, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle interior parchment fiber grain lines
    ctx.strokeStyle = "rgba(110, 82, 48, 0.04)";
    ctx.lineWidth = 1;
    for (let y = 0; y < height; y += 6) {
      ctx.beginPath();
      ctx.moveTo(0, y + (nextRand() - 0.5) * 2);
      ctx.lineTo(width, y + (nextRand() - 0.5) * 2);
      ctx.stroke();
    }
    ctx.restore();

    // 6. Crisp copperplate hand-inked dark-sepia coastlines (#2e2012)
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    traceLandPaths(ctx, features, width, height);
    ctx.strokeStyle = "rgba(46, 32, 18, 0.9)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // 7. Subtle paper-fiber stipple across the entire vellum sheet
    ctx.save();
    for (let i = 0; i < 3500; i += 1) {
      const x = nextRand() * width;
      const y = nextRand() * height;
      const w = 1 + nextRand() * 2.5;
      ctx.fillStyle =
        i % 3 === 0
          ? "rgba(84, 62, 36, 0.055)"
          : "rgba(248, 238, 214, 0.05)";
      ctx.fillRect(x, y, w, 1.2);
    }
    ctx.restore();

    return canvas.toDataURL("image/jpeg", 0.92);
  })().catch((err) => {
    cachedParchmentAtlasPromise = null;
    console.error("Failed to generate antique parchment atlas texture:", err);
    return null;
  });

  return cachedParchmentAtlasPromise;
}
