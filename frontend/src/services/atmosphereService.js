import { apiRequest } from "./apiClient";

const RAINVIEWER_MAPS_URL =
  "https://api.rainviewer.com/public/weather-maps.json";
const OPEN_METEO_GEOCODE_URL =
  "https://geocoding-api.open-meteo.com/v1/search";
const OPEN_METEO_AQI_URL =
  "https://air-quality-api.open-meteo.com/v1/air-quality";
const OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast";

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

/**
 * Search any city worldwide via Open-Meteo's free Geocoding API.
 */
export async function searchGlobalCities(query, signal) {
  const trimmed = (query || "").trim();
  if (trimmed.length < 2) return [];
  const url = `${OPEN_METEO_GEOCODE_URL}?name=${encodeURIComponent(
    trimmed
  )}&count=6&language=en&format=json`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Geocoding error (${res.status})`);
  const data = await res.json();
  const rows = Array.isArray(data?.results) ? data.results : [];
  return rows.map((item) => ({
    geoId: String(item.id),
    name: item.name,
    admin1: item.admin1 || "",
    country: item.country || "",
    title: [item.name, item.country].filter(Boolean).join(", "),
    subtitle: [item.admin1, item.country].filter(Boolean).join(", "),
    lat: item.latitude,
    lng: item.longitude,
  }));
}

/**
 * On-demand live fetch for any searched city in Air Quality, Weather & Temp, or Precipitation.
 */
export async function fetchCityAtmosphereData(city, type, signal) {
  const lat = Number(city.lat);
  const lng = Number(city.lng);
  const slug = `custom-${city.geoId || `${lat.toFixed(2)}-${lng.toFixed(2)}`}`;

  if (type === "air-quality") {
    const url = `${OPEN_METEO_AQI_URL}?latitude=${lat.toFixed(
      4
    )}&longitude=${lng.toFixed(4)}&current=us_aqi,pm2_5,pm10&timezone=auto`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`Air quality fetch failed (${res.status})`);
    const data = await res.json();
    const cur = data?.current || {};
    return {
      id: slug,
      title: city.title || city.name,
      category: "air-quality",
      lat,
      lng,
      aqi: typeof cur.us_aqi === "number" ? cur.us_aqi : null,
      pm25: typeof cur.pm2_5 === "number" ? cur.pm2_5 : null,
      pm10: typeof cur.pm10 === "number" ? cur.pm10 : null,
      observedAt: cur.time || null,
      source: "Open-Meteo",
      dataType: "live search",
      pinned: true,
    };
  }

  const currentFields =
    type === "precipitation"
      ? "precipitation,rain,showers,snowfall,cloud_cover,temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code"
      : "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,precipitation,cloud_cover";

  const url = `${OPEN_METEO_FORECAST_URL}?latitude=${lat.toFixed(
    4
  )}&longitude=${lng.toFixed(4)}&current=${currentFields}&timezone=auto`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Weather fetch failed (${res.status})`);
  const data = await res.json();
  const cur = data?.current || {};

  return {
    id: slug,
    title: city.title || city.name,
    category: type,
    lat,
    lng,
    tempC:
      typeof cur.temperature_2m === "number" ? cur.temperature_2m : null,
    apparentTempC:
      typeof cur.apparent_temperature === "number"
        ? cur.apparent_temperature
        : null,
    humidityPct:
      typeof cur.relative_humidity_2m === "number"
        ? cur.relative_humidity_2m
        : null,
    precipitationMm:
      typeof cur.precipitation === "number" ? cur.precipitation : null,
    rainMm: typeof cur.rain === "number" ? cur.rain : null,
    showersMm: typeof cur.showers === "number" ? cur.showers : null,
    snowfallCm: typeof cur.snowfall === "number" ? cur.snowfall : null,
    cloudCoverPct:
      typeof cur.cloud_cover === "number" ? cur.cloud_cover : null,
    windKmh:
      typeof cur.wind_speed_10m === "number" ? cur.wind_speed_10m : null,
    weatherCode:
      typeof cur.weather_code === "number" ? cur.weather_code : null,
    observedAt: cur.time || null,
    source: "Open-Meteo",
    dataType: "live search",
    pinned: true,
  };
}
