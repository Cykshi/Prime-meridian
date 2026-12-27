// NASA-style Air Temperature ramp: deep icy blue -> cool blue -> pale cream -> orange -> crimson -> dark maroon
const THERMAL_STOPS = [
  { value: -5, color: [11, 60, 138] },   // #0b3c8a
  { value: 5, color: [59, 130, 196] },   // #3b82c4
  { value: 15, color: [243, 230, 201] }, // #f3e6c9
  { value: 24, color: [232, 111, 36] },  // #e86f24
  { value: 32, color: [158, 18, 18] },   // #9e1212
  { value: 40, color: [26, 3, 3] },      // #1a0303
];

// NASA Earthdata / Inferno-inspired AQI ramp: charcoal -> violet -> magenta-crimson -> orange -> luminous yellow
const AQI_STOPS = [
  { value: 0, color: [30, 27, 41] },     // #1e1b29
  { value: 25, color: [30, 27, 41] },    // #1e1b29
  { value: 50, color: [91, 44, 131] },   // #5b2c83
  { value: 100, color: [184, 46, 90] },  // #b82e5a
  { value: 150, color: [236, 107, 54] }, // #ec6b36
  { value: 200, color: [246, 208, 77] }, // #f6d04d
];

function interpolateColor(value, stops) {
  if (value <= stops[0].value) return stops[0].color;
  const last = stops[stops.length - 1];
  if (value >= last.value) return last.color;

  for (let i = 0; i < stops.length - 1; i += 1) {
    const a = stops[i];
    const b = stops[i + 1];
    if (value >= a.value && value <= b.value) {
      const span = b.value - a.value || 1;
      const t = (value - a.value) / span;
      return [
        Math.round(a.color[0] + (b.color[0] - a.color[0]) * t),
        Math.round(a.color[1] + (b.color[1] - a.color[1]) * t),
        Math.round(a.color[2] + (b.color[2] - a.color[2]) * t),
      ];
    }
  }

  return last.color;
}

/**
 * Generates an equirectangular transparent PNG data URL (lng: -180..180, lat: -90..90)
 * aligned with Cesium's GeographicTilingScheme for smooth global thermal or AQI overlays.
 */
export function generateHeatmapDataUrl(
  points,
  mode = "weather",
  width = 1024,
  height = 512
) {
  if (
    typeof document === "undefined" ||
    !Array.isArray(points) ||
    points.length === 0
  ) {
    return null;
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, width, height);

  const isAqi = mode === "air-quality";
  const stops = isAqi ? AQI_STOPS : THERMAL_STOPS;
  const radius = width * 0.115;
  const centerAlpha = 0.88;
  const midAlpha = 0.5;

  const paintBlob = (cx, cy, r, rgb) => {
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${centerAlpha})`);
    grad.addColorStop(0.48, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${midAlpha})`);
    grad.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };

  for (const pt of points) {
    if (typeof pt.lat !== "number" || typeof pt.lng !== "number") continue;

    const rawVal = isAqi ? pt.aqi : pt.tempC;
    if (typeof rawVal !== "number" || Number.isNaN(rawVal)) continue;

    const x = ((pt.lng + 180) / 360) * width;
    const y = ((90 - pt.lat) / 180) * height;
    const rgb = interpolateColor(rawVal, stops);

    paintBlob(x, y, radius, rgb);

    // Seamless wrap across the antimeridian (-180 / +180)
    if (x - radius < 0) {
      paintBlob(x + width, y, radius, rgb);
    } else if (x + radius > width) {
      paintBlob(x - width, y, radius, rgb);
    }
  }

  return canvas.toDataURL("image/png");
}
