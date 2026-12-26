// Procedural photorealistic <canvas> textures for the 6-stage orbital Chicxulub impact sequence
// Zero flat UI discs, zero outlined geometric rings — organic fBM noise & feathered radial sprites.

const cache = {};

function hash2D(ix, iy, seed) {
  let n =
    Math.imul(ix, 374761393) +
    Math.imul(iy, 668265263) +
    Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, y, periodX, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const x0 = periodX ? ((ix % periodX) + periodX) % periodX : ix;
  const x1 = periodX ? (((ix + 1) % periodX) + periodX) % periodX : ix + 1;

  const v00 = hash2D(x0, iy, seed);
  const v10 = hash2D(x1, iy, seed);
  const v01 = hash2D(x0, iy + 1, seed);
  const v11 = hash2D(x1, iy + 1, seed);

  const a = v00 + (v10 - v00) * ux;
  const b = v01 + (v11 - v01) * ux;
  return a + (b - a) * uy;
}

function fbm(x, y, octaves, periodX, seed) {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    value +=
      amp *
      smoothNoise(
        x * freq,
        y * freq,
        periodX ? periodX * freq : 0,
        seed + i * 31
      );
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return value / norm;
}

// Stage 1: Irregular, jagged, asymmetric faceted rocky asteroid
export function getAsteroidRockDataUrl() {
  if (cache.asteroid) return cache.asteroid;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const pts = [
    [22, 54],
    [34, 30],
    [54, 24],
    [72, 32],
    [94, 28],
    [110, 48],
    [104, 72],
    [88, 86],
    [72, 80],
    [54, 98],
    [32, 92],
    [18, 74],
  ];

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
  ctx.clip();

  ctx.fillStyle = "#181412";
  ctx.fillRect(0, 0, size, size);

  const facets = [
    { poly: [[22, 54], [34, 30], [54, 24], [62, 50], [42, 62]], color: "#6e6156" },
    { poly: [[54, 24], [72, 32], [94, 28], [82, 54], [62, 50]], color: "#4d433b" },
    { poly: [[34, 30], [54, 24], [48, 42]], color: "#9c8d7e" },
    { poly: [[82, 54], [94, 28], [110, 48], [104, 72]], color: "#26201d" },
    { poly: [[42, 62], [62, 50], [82, 54], [72, 80], [54, 98]], color: "#2d2622" },
    { poly: [[18, 74], [22, 54], [42, 62], [54, 98], [32, 92]], color: "#1c1715" },
    { poly: [[72, 80], [82, 54], [104, 72], [88, 86]], color: "#100d0c" },
  ];

  for (const f of facets) {
    ctx.beginPath();
    ctx.moveTo(f.poly[0][0], f.poly[0][1]);
    for (let i = 1; i < f.poly.length; i += 1) {
      ctx.lineTo(f.poly[i][0], f.poly[i][1]);
    }
    ctx.closePath();
    ctx.fillStyle = f.color;
    ctx.fill();
  }

  const imgData = ctx.getImageData(0, 0, size, size);
  const d = imgData.data;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      if (d[idx + 3] === 0) continue;
      const grit = (fbm(x / 10, y / 10, 3, 0, 199) - 0.5) * 42;
      d[idx] = Math.max(0, Math.min(255, d[idx] + grit));
      d[idx + 1] = Math.max(0, Math.min(255, d[idx + 1] + grit * 0.92));
      d[idx + 2] = Math.max(0, Math.min(255, d[idx + 2] + grit * 0.85));
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const craters = [
    { x: 48, y: 46, r: 7 },
    { x: 74, y: 44, r: 5.5 },
    { x: 60, y: 68, r: 8.5 },
    { x: 38, y: 74, r: 5 },
    { x: 86, y: 64, r: 6 },
  ];
  for (const c of craters) {
    const cg = ctx.createRadialGradient(c.x + 1.5, c.y + 1.5, 0.5, c.x, c.y, c.r);
    cg.addColorStop(0.0, "rgba(8, 6, 5, 0.72)");
    cg.addColorStop(0.7, "rgba(18, 14, 12, 0.45)");
    cg.addColorStop(1.0, "rgba(155, 140, 125, 0.25)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  cache.asteroid = canvas.toDataURL("image/png");
  return cache.asteroid;
}

// Stage 1B: Blue-white / orange-white atmospheric entry plasma head
export function getPlasmaHeadDataUrl() {
  if (cache.plasma) return cache.plasma;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
  grad.addColorStop(0.16, "rgba(224, 244, 255, 0.96)");
  grad.addColorStop(0.36, "rgba(147, 215, 255, 0.58)");
  grad.addColorStop(0.62, "rgba(255, 168, 76, 0.26)");
  grad.addColorStop(1.0, "rgba(255, 120, 40, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  cache.plasma = canvas.toDataURL("image/png");
  return cache.plasma;
}

// Stage 2A: Pure blinding white-blue thermal flash (#FFFFFF -> #E0F4FF)
export function getBlueWhiteFlashDataUrl() {
  if (cache.blueWhiteFlash) return cache.blueWhiteFlash;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
  grad.addColorStop(0.24, "rgba(255, 255, 255, 0.96)");
  grad.addColorStop(0.48, "rgba(224, 244, 255, 0.68)");
  grad.addColorStop(0.75, "rgba(224, 244, 255, 0.20)");
  grad.addColorStop(1.0, "rgba(224, 244, 255, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  cache.blueWhiteFlash = canvas.toDataURL("image/png");
  return cache.blueWhiteFlash;
}

// Stage 2B: Glowing white-yellow vapor dome (#FFFBE0 -> #FFD000) with organic billowy edges
export function getVaporDomeDataUrl() {
  if (cache.vaporDome) return cache.vaporDome;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const imgData = ctx.createImageData(size, size);
  const d = imgData.data;
  const half = size / 2;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist >= 1.0) continue;

      const billow = fbm(x / 26, y / 26, 4, 0, 202);
      const warped = dist + (billow - 0.5) * 0.28;
      if (warped >= 0.96) continue;

      const fade = Math.max(0, 1 - Math.max(0, (warped - 0.3) / 0.66));
      const t = Math.min(1, warped / 0.85);
      // #FFFBE0 (255, 251, 224) -> #FFD000 (255, 208, 0)
      const r = 255;
      const g = Math.round(251 - t * 43);
      const b = Math.round(224 * (1 - t));
      const a = Math.min(245, Math.round(fade * fade * (0.65 + 0.35 * billow) * 245));

      const idx = (y * size + x) * 4;
      d[idx] = r;
      d[idx + 1] = g;
      d[idx + 2] = b;
      d[idx + 3] = a;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  cache.vaporDome = canvas.toDataURL("image/png");
  return cache.vaporDome;
}

// Stage 2C: Subtle translucent cloud-clearing shockwave ring (NO harsh pink outline)
export function getShockwaveRingDataUrl() {
  if (cache.shockRing) return cache.shockRing;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const imgData = ctx.createImageData(size, size);
  const d = imgData.data;
  const half = size / 2;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 0.52 || dist > 0.98) continue;

      const n = fbm(x / 22, y / 22, 3, 0, 314);
      const ringCenter = 0.78 + (n - 0.5) * 0.08;
      const band = Math.exp(-Math.pow((dist - ringCenter) / 0.09, 2));
      const a = Math.round(band * (0.55 + 0.45 * n) * 165);

      const idx = (y * size + x) * 4;
      d[idx] = 236;
      d[idx + 1] = 246;
      d[idx + 2] = 255;
      d[idx + 3] = a;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  cache.shockRing = canvas.toDataURL("image/png");
  return cache.shockRing;
}

// Stage 3A: Molten orange-red/yellow core (#FF5E00, #FFD000) ringed by churning gray-brown/black ejecta wall
export function getEjectaCurtainDataUrl() {
  if (cache.ejectaCurtain) return cache.ejectaCurtain;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const imgData = ctx.createImageData(size, size);
  const d = imgData.data;
  const half = size / 2;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist >= 1.0) continue;

      const wx = fbm(x / 32, y / 32, 3, 0, 501) - 0.5;
      const wy = fbm(x / 32, y / 32, 3, 0, 523) - 0.5;
      const turb = fbm(x / 24 + wx * 1.6, y / 24 + wy * 1.6, 4, 0, 547);
      const crack = fbm(x / 12, y / 12, 3, 0, 571);

      const warped = dist + (turb - 0.5) * 0.48 + (crack - 0.5) * 0.14;
      if (warped >= 0.95) continue;

      const edge = Math.max(0, 1 - Math.max(0, (warped - 0.28) / 0.67));
      const density = edge * edge * (0.42 + 0.58 * turb);

      const molten = Math.max(0, 1 - warped / 0.45) * (0.55 + 0.65 * crack);
      const yellowCore = Math.max(0, 1 - warped / 0.22);

      // Churning gray-brown & black ejecta wall (#2B2623 .. #6E5D4F) + molten (#FF5E00, #FFD000)
      const wallR = 36 + turb * 66;
      const wallG = 32 + turb * 54;
      const wallB = 29 + turb * 44;

      const r = Math.min(255, Math.round(wallR * (1 - molten) + 255 * molten));
      const g = Math.min(
        255,
        Math.round(wallG * (1 - molten) + (94 + 114 * yellowCore) * molten)
      );
      const b = Math.min(255, Math.round(wallB * (1 - molten) + 12 * yellowCore));
      const a = Math.min(248, Math.round(density * 245));

      const idx = (y * size + x) * 4;
      d[idx] = r;
      d[idx + 1] = g;
      d[idx + 2] = b;
      d[idx + 3] = a;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  cache.ejectaCurtain = canvas.toDataURL("image/png");
  return cache.ejectaCurtain;
}

// Stage 3B: Murky brown-teal mega-tsunami sediment ring (#3E6061, #6E5D46)
export function getTsunamiSedimentDataUrl() {
  if (cache.tsunamiSediment) return cache.tsunamiSediment;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const imgData = ctx.createImageData(size, size);
  const d = imgData.data;
  const half = size / 2;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 0.25 || dist >= 0.98) continue;

      const n = fbm(x / 24, y / 24, 4, 0, 619);
      const warped = dist + (n - 0.5) * 0.26;
      const ring = Math.exp(-Math.pow((warped - 0.66) / 0.19, 2));
      if (ring < 0.04) continue;

      // Blend #3E6061 (62, 96, 97) and #6E5D46 (110, 93, 70)
      const r = Math.round(62 + n * 48);
      const g = Math.round(96 - n * 3);
      const b = Math.round(97 - n * 27);
      const a = Math.round(ring * (0.45 + 0.55 * n) * 185);

      const idx = (y * size + x) * 4;
      d[idx] = r;
      d[idx + 1] = g;
      d[idx + 2] = b;
      d[idx + 3] = a;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  cache.tsunamiSediment = canvas.toDataURL("image/png");
  return cache.tsunamiSediment;
}

// Stage 3C: Soft crimson-orange upper-atmosphere re-entry heating halo (#FF4500, low alpha)
export function getReentryHaloDataUrl() {
  if (cache.reentryHalo) return cache.reentryHalo;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0.0, "rgba(255, 69, 0, 0.34)");
  grad.addColorStop(0.45, "rgba(255, 69, 0, 0.22)");
  grad.addColorStop(0.78, "rgba(205, 52, 12, 0.09)");
  grad.addColorStop(1.0, "rgba(180, 40, 10, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  cache.reentryHalo = canvas.toDataURL("image/png");
  return cache.reentryHalo;
}

// Stage 4A: Dark crusted charcoal crater (#2B2422) with faint orange fissures under thick soot (#2A2A2D, #4F4B47)
export function getCrustedCraterSootDataUrl() {
  if (cache.crustedSoot) return cache.crustedSoot;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const imgData = ctx.createImageData(size, size);
  const d = imgData.data;
  const half = size / 2;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist >= 1.0) continue;

      const wx = fbm(x / 30, y / 30, 3, 0, 709) - 0.5;
      const wy = fbm(x / 30, y / 30, 3, 0, 727) - 0.5;
      const soot = fbm(x / 22 + wx * 1.7, y / 22 + wy * 1.7, 4, 0, 743);
      const crack = fbm(x / 10, y / 10, 3, 0, 761);

      const warped = dist + (soot - 0.5) * 0.5;
      if (warped >= 0.95) continue;

      const edge = Math.max(0, 1 - Math.max(0, (warped - 0.25) / 0.7));
      const density = edge * edge * (0.4 + 0.6 * soot);

      // Faint glowing orange fissures only deep near crusted crater center
      const fissure =
        Math.max(0, 1 - warped / 0.3) *
        Math.pow(Math.max(0, crack - 0.52) / 0.48, 2.0);

      // #2A2A2D (42,42,45) .. #4F4B47 (79,75,71) + #2B2422 (43,36,34)
      const r = Math.min(255, Math.round(42 + soot * 38 + fissure * 210));
      const g = Math.min(255, Math.round(39 + soot * 36 + fissure * 85));
      const b = Math.min(255, Math.round(39 + soot * 32 + fissure * 18));
      const a = Math.min(242, Math.round(density * 240));

      const idx = (y * size + x) * 4;
      d[idx] = r;
      d[idx + 1] = g;
      d[idx + 2] = b;
      d[idx + 3] = a;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  cache.crustedSoot = canvas.toDataURL("image/png");
  return cache.crustedSoot;
}

// Stage 4B: Equirectangular wildfire pinprick clusters (#FF4500) across Americas + dirty-amber jet-stream haze (#8F7D6A, #5C534A)
export function getWildfiresAndHazeDataUrl() {
  if (cache.wildfiresHaze) return cache.wildfiresHaze;
  const width = 512;
  const height = 256;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, width, height);

  // Dirty-amber / brownish-gray jet-stream haze bands (#8F7D6A, #5C534A)
  const imgData = ctx.createImageData(width, height);
  const d = imgData.data;
  const periodX = 6;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const nx = (x / width) * periodX;
      const ny = (y / height) * 8;
      const band = fbm(nx, ny, 4, periodX, 811);
      if (band < 0.44) continue;
      const strength = (band - 0.44) / 0.56;
      const r = Math.round(92 + strength * 51); // #5C534A -> #8F7D6A
      const g = Math.round(83 + strength * 42);
      const b = Math.round(74 + strength * 32);
      const a = Math.round(strength * strength * 155);
      const idx = (y * width + x) * 4;
      d[idx] = r;
      d[idx + 1] = g;
      d[idx + 2] = b;
      d[idx + 3] = a;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  // Subtle tiny amber-orange wildfire pinprick clusters (#FF4500) across North & South America
  const fireRegions = [
    // North America (Cretaceous Western Interior / Gulf margins)
    { lngMin: -115, lngMax: -68, latMin: 24, latMax: 52, count: 48 },
    // South America
    { lngMin: -78, lngMax: -42, latMin: -32, latMax: 8, count: 32 },
  ];

  let seed = 6604;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (const reg of fireRegions) {
    for (let i = 0; i < reg.count; i += 1) {
      const lng = reg.lngMin + rand() * (reg.lngMax - reg.lngMin);
      const lat = reg.latMin + rand() * (reg.latMax - reg.latMin);
      const px = ((lng + 180) / 360) * width;
      const py = ((90 - lat) / 180) * height;
      const r = 1.6 + rand() * 3.2;

      const fg = ctx.createRadialGradient(px, py, 0, px, py, r);
      fg.addColorStop(0.0, "rgba(255, 195, 70, 0.95)");
      fg.addColorStop(0.45, "rgba(255, 69, 0, 0.78)");
      fg.addColorStop(1.0, "rgba(255, 69, 0, 0.0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  cache.wildfiresHaze = canvas.toDataURL("image/png");
  return cache.wildfiresHaze;
}

// Stage 4: Simple, soft dark charcoal-gray feathered smoke patch with subtle warm amber crater core
export function getSimpleSmokePatchDataUrl() {
  if (cache.simpleSmokePatch) return cache.simpleSmokePatch;
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const c = size / 2;
  // Soft dark charcoal-gray feathered outer smoke
  const smokeGrad = ctx.createRadialGradient(c, c, 0, c, c, c);
  smokeGrad.addColorStop(0.0, "rgba(38, 34, 32, 0.96)");
  smokeGrad.addColorStop(0.32, "rgba(44, 40, 38, 0.88)");
  smokeGrad.addColorStop(0.62, "rgba(54, 49, 46, 0.56)");
  smokeGrad.addColorStop(0.84, "rgba(58, 52, 48, 0.20)");
  smokeGrad.addColorStop(1.0, "rgba(58, 52, 48, 0.0)");
  ctx.fillStyle = smokeGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle warm amber glow at ground zero crater core
  const emberGrad = ctx.createRadialGradient(c, c, 0, c, c, c * 0.3);
  emberGrad.addColorStop(0.0, "rgba(255, 145, 38, 0.72)");
  emberGrad.addColorStop(0.45, "rgba(218, 88, 22, 0.34)");
  emberGrad.addColorStop(1.0, "rgba(218, 88, 22, 0.0)");
  ctx.fillStyle = emberGrad;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.3, 0, Math.PI * 2);
  ctx.fill();

  cache.simpleSmokePatch = canvas.toDataURL("image/png");
  return cache.simpleSmokePatch;
}

// Stage 4: Pre-baked 1024x512 equirectangular localized Gulf/Americas ash plume + crusted crater + wildfires + jet-stream haze
export function getImpactPlumeLayerDataUrl() {
  if (cache.impactPlumeLayer) return cache.impactPlumeLayer;
  const width = 1024;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const imgData = ctx.createImageData(width, height);
  const d = imgData.data;
  const periodX = 8;

  // Yucatán center on equirectangular grid (21.4° N, -89.5° W)
  const cx = ((-89.5 + 180) / 360) * width;
  const cy = ((90 - 21.4) / 180) * height;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const nx = (x / width) * periodX;
      const ny = (y / height) * 8;
      const hazeNoise = fbm(nx, ny, 4, periodX, 811);

      // Distance from Yucatán crater in normalized plume radii
      let dx = (x - cx) / 155;
      if (dx > width / 310) dx -= width / 155;
      if (dx < -width / 310) dx += width / 155;
      const dy = (y - cy) / 115;
      const dist = Math.sqrt(dx * dx + dy * dy);

      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      // Dirty-amber / brownish-gray jet-stream haze bands across hemisphere (#5C534A -> #8F7D6A)
      if (hazeNoise > 0.45 && dist < 2.6) {
        const hs = ((hazeNoise - 0.45) / 0.55) * Math.max(0, 1 - dist / 2.6);
        r = 92 + hs * 51;
        g = 83 + hs * 42;
        b = 74 + hs * 32;
        a = hs * hs * 155;
      }

      // Localized churning black-and-ash-gray soot cloud + crusted charcoal crater fissures
      if (dist < 1.25) {
        const turb = fbm(x / 24, y / 24, 4, periodX * 4, 743);
        const crack = fbm(x / 10, y / 10, 3, 0, 761);
        const warped = dist + (turb - 0.5) * 0.42;
        if (warped < 1.05) {
          const edge = Math.max(0, 1 - Math.max(0, (warped - 0.28) / 0.77));
          const sootA = edge * edge * (0.45 + 0.55 * turb) * 238;
          const fissure =
            Math.max(0, 1 - warped / 0.24) *
            Math.pow(Math.max(0, crack - 0.5) / 0.5, 1.8);
          const sr = Math.min(255, 40 + turb * 40 + fissure * 215);
          const sg = Math.min(255, 37 + turb * 36 + fissure * 90);
          const sb = Math.min(255, 37 + turb * 32 + fissure * 20);

          const blend = Math.min(1, sootA / 255);
          r = r * (1 - blend) + sr * blend;
          g = g * (1 - blend) + sg * blend;
          b = b * (1 - blend) + sb * blend;
          a = Math.max(a, sootA);
        }
      }

      if (a > 1) {
        const idx = (y * width + x) * 4;
        d[idx] = Math.round(r);
        d[idx + 1] = Math.round(g);
        d[idx + 2] = Math.round(b);
        d[idx + 3] = Math.min(245, Math.round(a));
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);

  // Subtle baked-in amber-orange wildfire pinprick clusters (#FF4500) across North & South America
  const fireRegions = [
    { lngMin: -116, lngMax: -66, latMin: 24, latMax: 52, count: 54 },
    { lngMin: -78, lngMax: -42, latMin: -32, latMax: 8, count: 36 },
  ];

  let seed = 6604;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (const reg of fireRegions) {
    for (let i = 0; i < reg.count; i += 1) {
      const lng = reg.lngMin + rand() * (reg.lngMax - reg.lngMin);
      const lat = reg.latMin + rand() * (reg.latMax - reg.latMin);
      const px = ((lng + 180) / 360) * width;
      const py = ((90 - lat) / 180) * height;
      const rad = 2.2 + rand() * 4.0;

      const fg = ctx.createRadialGradient(px, py, 0, px, py, rad);
      fg.addColorStop(0.0, "rgba(255, 200, 80, 0.95)");
      fg.addColorStop(0.45, "rgba(255, 69, 0, 0.78)");
      fg.addColorStop(1.0, "rgba(255, 69, 0, 0.0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  cache.impactPlumeLayer = canvas.toDataURL("image/png");
  return cache.impactPlumeLayer;
}

// Stage 5: Seamless 1024x512 swirling soot-brown / dark gray / muted ochre shroud (#4A4643, #6B6158, #8C7C6B) + dusty frost (#CFD4D8)
export function getImpactWinterShroudDataUrl() {
  if (cache.winterShroud) return cache.winterShroud;
  const width = 1024;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const imgData = ctx.createImageData(width, height);
  const d = imgData.data;
  const periodX = 8;

  for (let y = 0; y < height; y += 1) {
    const latDeg = Math.abs(90 - (y / height) * 180);
    const polarFrost = Math.max(0, Math.min(1, (latDeg - 58) / 22));
    const zonalStretch = 1.0 + 0.4 * Math.sin((y / height) * Math.PI);

    for (let x = 0; x < width; x += 1) {
      const nx = (x / width) * periodX;
      const ny = (y / height) * 5.0 * zonalStretch;
      const swirl = fbm(nx, ny, 4, periodX, 404);
      const streak = fbm(nx * 2, ny * 1.4 + swirl * 1.1, 3, periodX * 2, 777);
      const mix = 0.58 * swirl + 0.42 * streak;

      // #4A4643 (74,70,67) -> #6B6158 (107,97,88) -> #8C7C6B (140,124,107)
      let r = 74 + mix * 66;
      let g = 70 + mix * 54;
      let b = 67 + mix * 40;

      // Dusty grayish-white frost hints (#CFD4D8 = 207, 212, 216) at high latitudes
      const frostAmt = polarFrost * (0.35 + 0.5 * streak);
      r = r * (1 - frostAmt) + 207 * frostAmt;
      g = g * (1 - frostAmt) + 212 * frostAmt;
      b = b * (1 - frostAmt) + 216 * frostAmt;

      const a = Math.round((0.7 + 0.28 * mix) * 255);
      const idx = (y * width + x) * 4;
      d[idx] = Math.round(r);
      d[idx + 1] = Math.round(g);
      d[idx + 2] = Math.round(b);
      d[idx + 3] = a;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  cache.winterShroud = canvas.toDataURL("image/png");
  return cache.winterShroud;
}

// Stage 6: Patchy, dirty white-gray clearing clouds (#C2C6C9) with subtle ash-tan clearing breaks
export function getAcidRainClearingDataUrl() {
  if (cache.acidRain) return cache.acidRain;
  const width = 512;
  const height = 256;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const imgData = ctx.createImageData(width, height);
  const d = imgData.data;
  const periodX = 8;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const nx = (x / width) * periodX;
      const ny = (y / height) * 5.5;
      const patch = fbm(nx, ny, 4, periodX, 919);
      if (patch < 0.42) continue;

      const t = (patch - 0.42) / 0.58;
      // Dirty white-gray clouds #C2C6C9 (194, 198, 201) with faint ash-tan #9E9489
      const r = Math.round(166 + t * 32);
      const g = Math.round(164 + t * 36);
      const b = Math.round(162 + t * 40);
      const a = Math.round(t * t * 210);

      const idx = (y * width + x) * 4;
      d[idx] = r;
      d[idx + 1] = g;
      d[idx + 2] = b;
      d[idx + 3] = a;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  cache.acidRain = canvas.toDataURL("image/png");
  return cache.acidRain;
}
