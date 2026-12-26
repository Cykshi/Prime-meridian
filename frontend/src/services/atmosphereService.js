import { apiRequest } from "./apiClient";

const RAINVIEWER_MAPS_URL =
  "https://api.rainviewer.com/public/weather-maps.json";

export function fetchGlobalWeather(signal) {
  return apiRequest("/atmosphere/weather", { signal });
}

export function fetchGlobalAirQuality(signal) {
  return apiRequest("/atmosphere/air-quality", { signal });
}

export function fetchGlobalPrecipitation(signal) {
  return apiRequest("/atmosphere/precipitation", { signal });
}

export function getWindGrid(signal) {
  return apiRequest("/atmosphere/wind-grid", { signal });
}

export async function fetchRainViewerRadarUrl(signal) {
  try {
    const response = await fetch(RAINVIEWER_MAPS_URL, { signal });
    if (!response.ok) return null;
    const data = await response.json();
    const host = data?.host;
    const pastFrames = data?.radar?.past;
    if (!host || !Array.isArray(pastFrames) || pastFrames.length === 0) {
      return null;
    }
    const latest = pastFrames[pastFrames.length - 1];
    if (!latest?.path) return null;
    return `${host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`;
  } catch (err) {
    if (err.name === "AbortError") throw err;
    return null;
  }
}
