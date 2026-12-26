const { cache } = require("../utils/cache");
const { httpClient, createUpstreamError } = require("../utils/httpClient");

const OPEN_METEO_WEATHER_URL = "https://api.open-meteo.com/v1/forecast";
const OPEN_METEO_AQI_URL =
  "https://air-quality-api.open-meteo.com/v1/air-quality";

const ATMOSPHERE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const WIND_GRID_TTL_MS = 15 * 60 * 1000; // 15 minutes

// Global 30°×20° wind grid: lat 60..-60 (ny=7), lng -180..150 (nx=12) => 84 points in 1 request
const WIND_GRID_META = {
  nx: 12,
  ny: 7,
  lo1: -180,
  la1: 60,
  dx: 30,
  dy: 20,
};

const WIND_GRID_POINTS = [];
for (let j = 0; j < WIND_GRID_META.ny; j += 1) {
  const lat = WIND_GRID_META.la1 - j * WIND_GRID_META.dy;
  for (let i = 0; i < WIND_GRID_META.nx; i += 1) {
    const lng = WIND_GRID_META.lo1 + i * WIND_GRID_META.dx;
    WIND_GRID_POINTS.push({ lat, lng });
  }
}

const GLOBAL_STATIONS = [
  { id: "new-delhi", title: "New Delhi, India", lat: 28.6139, lng: 77.209 },
  { id: "mumbai", title: "Mumbai, India", lat: 19.076, lng: 72.8777 },
  { id: "tokyo", title: "Tokyo, Japan", lat: 35.6762, lng: 139.6503 },
  { id: "beijing", title: "Beijing, China", lat: 39.9042, lng: 116.4074 },
  { id: "singapore", title: "Singapore", lat: 1.3521, lng: 103.8198 },
  { id: "jakarta", title: "Jakarta, Indonesia", lat: -6.2088, lng: 106.8456 },
  { id: "bangkok", title: "Bangkok, Thailand", lat: 13.7563, lng: 100.5018 },
  { id: "seoul", title: "Seoul, South Korea", lat: 37.5665, lng: 126.978 },
  { id: "dubai", title: "Dubai, UAE", lat: 25.2048, lng: 55.2708 },
  { id: "riyadh", title: "Riyadh, Saudi Arabia", lat: 24.7136, lng: 46.6753 },
  { id: "london", title: "London, UK", lat: 51.5072, lng: -0.1276 },
  { id: "paris", title: "Paris, France", lat: 48.8566, lng: 2.3522 },
  { id: "berlin", title: "Berlin, Germany", lat: 52.52, lng: 13.405 },
  { id: "madrid", title: "Madrid, Spain", lat: 40.4168, lng: -3.7038 },
  { id: "reykjavik", title: "Reykjavik, Iceland", lat: 64.1466, lng: -21.9426 },
  { id: "moscow", title: "Moscow, Russia", lat: 55.7558, lng: 37.6173 },
  { id: "istanbul", title: "Istanbul, Turkey", lat: 41.0082, lng: 28.9784 },
  { id: "new-york", title: "New York, USA", lat: 40.7128, lng: -74.006 },
  { id: "los-angeles", title: "Los Angeles, USA", lat: 34.0522, lng: -118.2437 },
  { id: "chicago", title: "Chicago, USA", lat: 41.8781, lng: -87.6298 },
  { id: "toronto", title: "Toronto, Canada", lat: 43.6532, lng: -79.3832 },
  { id: "mexico-city", title: "Mexico City, Mexico", lat: 19.4326, lng: -99.1332 },
  { id: "anchorage", title: "Anchorage, USA", lat: 61.2181, lng: -149.9003 },
  { id: "sao-paulo", title: "São Paulo, Brazil", lat: -23.5505, lng: -46.6333 },
  { id: "buenos-aires", title: "Buenos Aires, Argentina", lat: -34.6037, lng: -58.3816 },
  { id: "lima", title: "Lima, Peru", lat: -12.0464, lng: -77.0428 },
  { id: "cairo", title: "Cairo, Egypt", lat: 30.0444, lng: 31.2357 },
  { id: "nairobi", title: "Nairobi, Kenya", lat: -1.2921, lng: 36.8219 },
  { id: "lagos", title: "Lagos, Nigeria", lat: 6.5244, lng: 3.3792 },
  { id: "johannesburg", title: "Johannesburg, South Africa", lat: -26.2041, lng: 28.0473 },
  { id: "sydney", title: "Sydney, Australia", lat: -33.8688, lng: 151.2093 },
  { id: "auckland", title: "Auckland, New Zealand", lat: -36.8509, lng: 174.7645 },
];

const LAT_LIST = GLOBAL_STATIONS.map((s) => s.lat).join(",");
const LNG_LIST = GLOBAL_STATIONS.map((s) => s.lng).join(",");

async function fetchBaseWeatherStations() {
  const cacheKey = "atmosphere:weather:global";
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  try {
    const { data } = await httpClient.get(OPEN_METEO_WEATHER_URL, {
      params: {
        latitude: LAT_LIST,
        longitude: LNG_LIST,
        current:
          "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_direction_10m,weather_code",
      },
    });

    const rows = Array.isArray(data) ? data : [data];

    const stations = GLOBAL_STATIONS.map((station, idx) => {
      const current = rows[idx]?.current || {};
      return {
        id: station.id,
        title: station.title,
        category: "weather",
        lat: station.lat,
        lng: station.lng,
        tempC:
          typeof current.temperature_2m === "number"
            ? current.temperature_2m
            : null,
        humidityPct:
          typeof current.relative_humidity_2m === "number"
            ? current.relative_humidity_2m
            : null,
        precipitationMm:
          typeof current.precipitation === "number"
            ? current.precipitation
            : null,
        windKmh:
          typeof current.wind_speed_10m === "number"
            ? current.wind_speed_10m
            : null,
        windDeg:
          typeof current.wind_direction_10m === "number"
            ? current.wind_direction_10m
            : null,
        weatherCode:
          typeof current.weather_code === "number"
            ? current.weather_code
            : null,
        observedAt: current.time || null,
        source: "Open-Meteo",
        dataType: "observation",
      };
    });

    const payload = {
      category: "weather",
      count: stations.length,
      fetchedAt: new Date().toISOString(),
      stations,
    };

    cache.set(cacheKey, payload, ATMOSPHERE_TTL_MS);
    return { ...payload, cached: false };
  } catch (err) {
    throw createUpstreamError("Open-Meteo Weather API", err);
  }
}

async function getGlobalWeather() {
  return fetchBaseWeatherStations();
}

async function getGlobalAirQuality() {
  const cacheKey = "atmosphere:air-quality:global";
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  try {
    const { data } = await httpClient.get(OPEN_METEO_AQI_URL, {
      params: {
        latitude: LAT_LIST,
        longitude: LNG_LIST,
        current: "us_aqi,pm2_5,pm10",
      },
    });

    const rows = Array.isArray(data) ? data : [data];

    const stations = GLOBAL_STATIONS.map((station, idx) => {
      const current = rows[idx]?.current || {};
      return {
        id: station.id,
        title: station.title,
        category: "air-quality",
        lat: station.lat,
        lng: station.lng,
        aqi: typeof current.us_aqi === "number" ? current.us_aqi : null,
        pm25: typeof current.pm2_5 === "number" ? current.pm2_5 : null,
        pm10: typeof current.pm10 === "number" ? current.pm10 : null,
        observedAt: current.time || null,
        source: "Open-Meteo",
        dataType: "observation",
      };
    }).sort((a, b) => (b.aqi ?? -1) - (a.aqi ?? -1));

    const payload = {
      category: "air-quality",
      count: stations.length,
      fetchedAt: new Date().toISOString(),
      stations,
    };

    cache.set(cacheKey, payload, ATMOSPHERE_TTL_MS);
    return { ...payload, cached: false };
  } catch (err) {
    throw createUpstreamError("Open-Meteo Air Quality API", err);
  }
}

async function getGlobalPrecipitation() {
  const base = await fetchBaseWeatherStations();
  const stations = base.stations
    .map((s) => ({ ...s, category: "precipitation" }))
    .sort((a, b) => {
      const precipDiff = (b.precipitationMm ?? -1) - (a.precipitationMm ?? -1);
      if (precipDiff !== 0) return precipDiff;
      return (b.humidityPct ?? -1) - (a.humidityPct ?? -1);
    });

  return {
    category: "precipitation",
    count: stations.length,
    fetchedAt: base.fetchedAt,
    cached: base.cached,
    stations,
  };
}

async function getGlobalWindGrid() {
  const cacheKey = "atmosphere:wind-grid:global";
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  try {
    const { data } = await httpClient.get(OPEN_METEO_WEATHER_URL, {
      params: {
        latitude: WIND_GRID_POINTS.map((p) => p.lat).join(","),
        longitude: WIND_GRID_POINTS.map((p) => p.lng).join(","),
        current: "wind_speed_10m,wind_direction_10m",
        wind_speed_unit: "ms",
      },
    });

    const rows = Array.isArray(data) ? data : [data];
    const u = [];
    const v = [];
    const speed = [];
    let observedAt = null;

    for (const row of rows) {
      const current = row?.current || {};
      if (!observedAt && current.time) {
        observedAt = current.time;
      }
      const spd =
        typeof current.wind_speed_10m === "number"
          ? current.wind_speed_10m
          : 0;
      const deg =
        typeof current.wind_direction_10m === "number"
          ? current.wind_direction_10m
          : 0;
      const rad = (deg * Math.PI) / 180;

      u.push(Number((-spd * Math.sin(rad)).toFixed(2)));
      v.push(Number((-spd * Math.cos(rad)).toFixed(2)));
      speed.push(Number(spd.toFixed(2)));
    }

    const payload = {
      ...WIND_GRID_META,
      count: u.length,
      u,
      v,
      speed,
      observedAt,
      fetchedAt: new Date().toISOString(),
      source: "Open-Meteo Global Model (GFS/ECMWF)",
    };

    cache.set(cacheKey, payload, WIND_GRID_TTL_MS);
    return { ...payload, cached: false };
  } catch (err) {
    throw createUpstreamError("Open-Meteo Global Wind Grid API", err);
  }
}

module.exports = {
  getGlobalWeather,
  getGlobalAirQuality,
  getGlobalPrecipitation,
  getGlobalWindGrid,
};
