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

// 90 major global cities across every continent (batched in chunks of 45 -> 2 fast parallel Open-Meteo requests)
const GLOBAL_STATIONS = [
  // North America (15)
  { id: "new-york", title: "New York, USA", lat: 40.7128, lng: -74.006 },
  { id: "los-angeles", title: "Los Angeles, USA", lat: 34.0522, lng: -118.2437 },
  { id: "chicago", title: "Chicago, USA", lat: 41.8781, lng: -87.6298 },
  { id: "san-francisco", title: "San Francisco, USA", lat: 37.7749, lng: -122.4194 },
  { id: "miami", title: "Miami, USA", lat: 25.7617, lng: -80.1918 },
  { id: "houston", title: "Houston, USA", lat: 29.7604, lng: -95.3698 },
  { id: "seattle", title: "Seattle, USA", lat: 47.6062, lng: -122.3321 },
  { id: "denver", title: "Denver, USA", lat: 39.7392, lng: -104.9903 },
  { id: "phoenix", title: "Phoenix, USA", lat: 33.4484, lng: -112.074 },
  { id: "atlanta", title: "Atlanta, USA", lat: 33.749, lng: -84.388 },
  { id: "anchorage", title: "Anchorage, USA", lat: 61.2181, lng: -149.9003 },
  { id: "toronto", title: "Toronto, Canada", lat: 43.6532, lng: -79.3832 },
  { id: "vancouver", title: "Vancouver, Canada", lat: 49.2827, lng: -123.1207 },
  { id: "montreal", title: "Montreal, Canada", lat: 45.5017, lng: -73.5673 },
  { id: "mexico-city", title: "Mexico City, Mexico", lat: 19.4326, lng: -99.1332 },

  // Central & South America (11)
  { id: "sao-paulo", title: "São Paulo, Brazil", lat: -23.5505, lng: -46.6333 },
  { id: "rio-de-janeiro", title: "Rio de Janeiro, Brazil", lat: -22.9068, lng: -43.1729 },
  { id: "buenos-aires", title: "Buenos Aires, Argentina", lat: -34.6037, lng: -58.3816 },
  { id: "lima", title: "Lima, Peru", lat: -12.0464, lng: -77.0428 },
  { id: "bogota", title: "Bogotá, Colombia", lat: 4.711, lng: -74.0721 },
  { id: "santiago", title: "Santiago, Chile", lat: -33.4489, lng: -70.6693 },
  { id: "caracas", title: "Caracas, Venezuela", lat: 10.4806, lng: -66.9036 },
  { id: "quito", title: "Quito, Ecuador", lat: -0.1807, lng: -78.4678 },
  { id: "montevideo", title: "Montevideo, Uruguay", lat: -34.9011, lng: -56.1645 },
  { id: "panama-city", title: "Panama City, Panama", lat: 8.9824, lng: -79.5199 },
  { id: "havana", title: "Havana, Cuba", lat: 23.1136, lng: -82.3666 },

  // Europe (18)
  { id: "london", title: "London, UK", lat: 51.5072, lng: -0.1276 },
  { id: "paris", title: "Paris, France", lat: 48.8566, lng: 2.3522 },
  { id: "berlin", title: "Berlin, Germany", lat: 52.52, lng: 13.405 },
  { id: "madrid", title: "Madrid, Spain", lat: 40.4168, lng: -3.7038 },
  { id: "rome", title: "Rome, Italy", lat: 41.9028, lng: 12.4964 },
  { id: "amsterdam", title: "Amsterdam, Netherlands", lat: 52.3676, lng: 4.9041 },
  { id: "zurich", title: "Zurich, Switzerland", lat: 47.3769, lng: 8.5417 },
  { id: "vienna", title: "Vienna, Austria", lat: 48.2082, lng: 16.3738 },
  { id: "prague", title: "Prague, Czechia", lat: 50.0755, lng: 14.4378 },
  { id: "warsaw", title: "Warsaw, Poland", lat: 52.2297, lng: 21.0122 },
  { id: "stockholm", title: "Stockholm, Sweden", lat: 59.3293, lng: 18.0686 },
  { id: "oslo", title: "Oslo, Norway", lat: 59.9139, lng: 10.7522 },
  { id: "reykjavik", title: "Reykjavik, Iceland", lat: 64.1466, lng: -21.9426 },
  { id: "dublin", title: "Dublin, Ireland", lat: 53.3498, lng: -6.2603 },
  { id: "lisbon", title: "Lisbon, Portugal", lat: 38.7223, lng: -9.1393 },
  { id: "athens", title: "Athens, Greece", lat: 37.9838, lng: 23.7275 },
  { id: "kyiv", title: "Kyiv, Ukraine", lat: 50.4501, lng: 30.5234 },
  { id: "moscow", title: "Moscow, Russia", lat: 55.7558, lng: 37.6173 },

  // Africa (12)
  { id: "cairo", title: "Cairo, Egypt", lat: 30.0444, lng: 31.2357 },
  { id: "nairobi", title: "Nairobi, Kenya", lat: -1.2921, lng: 36.8219 },
  { id: "lagos", title: "Lagos, Nigeria", lat: 6.5244, lng: 3.3792 },
  { id: "johannesburg", title: "Johannesburg, South Africa", lat: -26.2041, lng: 28.0473 },
  { id: "cape-town", title: "Cape Town, South Africa", lat: -33.9249, lng: 18.4241 },
  { id: "casablanca", title: "Casablanca, Morocco", lat: 33.5731, lng: -7.5898 },
  { id: "algiers", title: "Algiers, Algeria", lat: 36.7538, lng: 3.0588 },
  { id: "tunis", title: "Tunis, Tunisia", lat: 36.8065, lng: 10.1815 },
  { id: "addis-ababa", title: "Addis Ababa, Ethiopia", lat: 9.032, lng: 38.7469 },
  { id: "accra", title: "Accra, Ghana", lat: 5.6037, lng: -0.187 },
  { id: "kinshasa", title: "Kinshasa, DR Congo", lat: -4.4419, lng: 15.2663 },
  { id: "dakar", title: "Dakar, Senegal", lat: 14.7167, lng: -17.4677 },

  // Middle East & Central Asia (8)
  { id: "istanbul", title: "Istanbul, Turkey", lat: 41.0082, lng: 28.9784 },
  { id: "dubai", title: "Dubai, UAE", lat: 25.2048, lng: 55.2708 },
  { id: "riyadh", title: "Riyadh, Saudi Arabia", lat: 24.7136, lng: 46.6753 },
  { id: "doha", title: "Doha, Qatar", lat: 25.2854, lng: 51.531 },
  { id: "tehran", title: "Tehran, Iran", lat: 35.6892, lng: 51.389 },
  { id: "muscat", title: "Muscat, Oman", lat: 23.588, lng: 58.3829 },
  { id: "almaty", title: "Almaty, Kazakhstan", lat: 43.222, lng: 76.8512 },
  { id: "tashkent", title: "Tashkent, Uzbekistan", lat: 41.2995, lng: 69.2401 },

  // South Asia (10)
  { id: "new-delhi", title: "New Delhi, India", lat: 28.6139, lng: 77.209 },
  { id: "mumbai", title: "Mumbai, India", lat: 19.076, lng: 72.8777 },
  { id: "bengaluru", title: "Bengaluru, India", lat: 12.9716, lng: 77.5946 },
  { id: "kolkata", title: "Kolkata, India", lat: 22.5726, lng: 88.3639 },
  { id: "chennai", title: "Chennai, India", lat: 13.0827, lng: 80.2707 },
  { id: "hyderabad", title: "Hyderabad, India", lat: 17.385, lng: 78.4867 },
  { id: "karachi", title: "Karachi, Pakistan", lat: 24.8607, lng: 67.0011 },
  { id: "lahore", title: "Lahore, Pakistan", lat: 31.5204, lng: 74.3587 },
  { id: "dhaka", title: "Dhaka, Bangladesh", lat: 23.8103, lng: 90.4125 },
  { id: "kathmandu", title: "Kathmandu, Nepal", lat: 27.7172, lng: 85.324 },

  // East & Southeast Asia (12)
  { id: "tokyo", title: "Tokyo, Japan", lat: 35.6762, lng: 139.6503 },
  { id: "osaka", title: "Osaka, Japan", lat: 34.6937, lng: 135.5023 },
  { id: "seoul", title: "Seoul, South Korea", lat: 37.5665, lng: 126.978 },
  { id: "beijing", title: "Beijing, China", lat: 39.9042, lng: 116.4074 },
  { id: "shanghai", title: "Shanghai, China", lat: 31.2304, lng: 121.4737 },
  { id: "hong-kong", title: "Hong Kong", lat: 22.3193, lng: 114.1694 },
  { id: "taipei", title: "Taipei, Taiwan", lat: 25.033, lng: 121.5654 },
  { id: "singapore", title: "Singapore", lat: 1.3521, lng: 103.8198 },
  { id: "bangkok", title: "Bangkok, Thailand", lat: 13.7563, lng: 100.5018 },
  { id: "jakarta", title: "Jakarta, Indonesia", lat: -6.2088, lng: 106.8456 },
  { id: "manila", title: "Manila, Philippines", lat: 14.5995, lng: 120.9842 },
  { id: "ho-chi-minh", title: "Ho Chi Minh City, Vietnam", lat: 10.8231, lng: 106.6297 },

  // Oceania (4)
  { id: "sydney", title: "Sydney, Australia", lat: -33.8688, lng: 151.2093 },
  { id: "melbourne", title: "Melbourne, Australia", lat: -37.8136, lng: 144.9631 },
  { id: "perth", title: "Perth, Australia", lat: -31.9505, lng: 115.8605 },
  { id: "auckland", title: "Auckland, New Zealand", lat: -36.8509, lng: 174.7645 },
];

const BATCH_SIZE = 45;

function chunkArray(arr, size) {
  const chunks = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

const STATION_BATCHES = chunkArray(GLOBAL_STATIONS, BATCH_SIZE);

async function fetchBatchedOpenMeteo(url, currentFields) {
  const responses = await Promise.all(
    STATION_BATCHES.map((batch) =>
      httpClient.get(url, {
        params: {
          latitude: batch.map((s) => s.lat).join(","),
          longitude: batch.map((s) => s.lng).join(","),
          current: currentFields,
        },
      })
    )
  );
  const rows = [];
  for (const res of responses) {
    const data = res?.data;
    if (Array.isArray(data)) {
      rows.push(...data);
    } else if (data) {
      rows.push(data);
    }
  }
  return rows;
}

async function fetchBaseWeatherStations() {
  const cacheKey = "atmosphere:weather:global:v2";
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  try {
    const rows = await fetchBatchedOpenMeteo(
      OPEN_METEO_WEATHER_URL,
      "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,rain,showers,snowfall,cloud_cover,wind_speed_10m,wind_direction_10m,weather_code"
    );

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
        apparentTempC:
          typeof current.apparent_temperature === "number"
            ? current.apparent_temperature
            : null,
        humidityPct:
          typeof current.relative_humidity_2m === "number"
            ? current.relative_humidity_2m
            : null,
        precipitationMm:
          typeof current.precipitation === "number"
            ? current.precipitation
            : null,
        rainMm:
          typeof current.rain === "number" ? current.rain : null,
        showersMm:
          typeof current.showers === "number" ? current.showers : null,
        snowfallCm:
          typeof current.snowfall === "number" ? current.snowfall : null,
        cloudCoverPct:
          typeof current.cloud_cover === "number" ? current.cloud_cover : null,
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
  const cacheKey = "atmosphere:air-quality:global:v2";
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  try {
    const rows = await fetchBatchedOpenMeteo(
      OPEN_METEO_AQI_URL,
      "us_aqi,pm2_5,pm10"
    );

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
