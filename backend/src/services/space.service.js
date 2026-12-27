const { cache } = require("../utils/cache");
const { httpClient, createUpstreamError } = require("../utils/httpClient");

const ISS_NOW_URL = "https://api.wheretheiss.at/v1/satellites/25544";
const ISS_POSITIONS_URL =
  "https://api.wheretheiss.at/v1/satellites/25544/positions";
const NASA_NEOWS_URL = "https://api.nasa.gov/neo/rest/v1/feed";
const CELESTRAK_STATIONS_URL =
  "https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle";
const CELESTRAK_HST_URL =
  "https://celestrak.org/NORAD/elements/gp.php?CATNR=20580&FORMAT=tle";

const ISS_TTL_MS = 10 * 1000; // 10 seconds
const ISS_ORBIT_TTL_MS = 60 * 1000; // 60 seconds
const ASTEROIDS_TTL_MS = 30 * 60 * 1000; // 30 minutes
const TLE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const EARTH_CATALOG_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours (respects CelesTrak GP rate policy)

const EARTH_CATALOG_GROUPS = [
  { group: "stations", category: "stations", agency: "International / CNSA", limit: 25 },
  { group: "visual", category: "satellites", agency: "Global / Science", limit: 45 },
  { group: "science", category: "satellites", agency: "NASA / ESA / JAXA", limit: 35 },
  { group: "gps-ops", category: "satellites", agency: "US Space Force (GPS)", limit: 32 },
  { group: "weather", category: "satellites", agency: "NOAA / EUMETSAT / JMA", limit: 30 },
  { group: "geo", category: "satellites", agency: "GEO Belt Operators", limit: 55 },
  { group: "starlink", category: "satellites", agency: "SpaceX Starlink", limit: 300 },
  { group: "cosmos-1408-debris", category: "debris", agency: "Cosmos-1408 ASAT Debris", limit: 55 },
  { group: "fengyun-1c-debris", category: "debris", agency: "Fengyun-1C Debris", limit: 55 },
  { group: "cosmos-2251-debris", category: "debris", agency: "Cosmos-2251 Collision Debris", limit: 50 },
  { group: "iridium-33-debris", category: "debris", agency: "Iridium-33 Collision Debris", limit: 50 },
];

async function getIssPosition() {
  const cacheKey = "space:iss:now";
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  try {
    const { data } = await httpClient.get(ISS_NOW_URL);
    const payload = {
      id: "iss-25544",
      name: "International Space Station (ISS)",
      category: "iss",
      lat: Number(data.latitude),
      lng: Number(data.longitude),
      altitudeKm: Number(Number(data.altitude).toFixed(2)),
      velocityKmh: Number(Number(data.velocity).toFixed(1)),
      visibility: data.visibility || "unknown",
      footprintKm: Number(Number(data.footprint || 0).toFixed(1)),
      observedAt: data.timestamp
        ? new Date(data.timestamp * 1000).toISOString()
        : new Date().toISOString(),
      source: "WhereTheISS.at",
      dataType: "telemetry",
    };

    cache.set(cacheKey, payload, ISS_TTL_MS);
    return { ...payload, cached: false };
  } catch (err) {
    throw createUpstreamError("WhereTheISS.at API", err);
  }
}

async function getIssOrbit() {
  const cacheKey = "space:iss:orbit";
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  // WhereTheISS.at /positions accepts up to 10 timestamps per call.
  // Span -15 min to +75 min (10-min intervals) to trace a full ~90-minute orbit.
  const nowSec = Math.floor(Date.now() / 1000);
  const timestamps = [];
  for (let i = -1; i < 9; i += 1) {
    timestamps.push(nowSec + i * 600);
  }

  try {
    const { data } = await httpClient.get(ISS_POSITIONS_URL, {
      params: { timestamps: timestamps.join(",") },
    });

    const rows = Array.isArray(data) ? data : [];
    const points = rows
      .map((row) => ({
        lat: Number(row.latitude),
        lng: Number(row.longitude),
        altitudeKm: Number(Number(row.altitude).toFixed(2)),
        velocityKmh: Number(Number(row.velocity).toFixed(1)),
        observedAt: row.timestamp
          ? new Date(row.timestamp * 1000).toISOString()
          : null,
      }))
      .filter((p) => !Number.isNaN(p.lat) && !Number.isNaN(p.lng));

    const payload = {
      id: "iss-25544-orbit",
      count: points.length,
      points,
      fetchedAt: new Date().toISOString(),
      source: "WhereTheISS.at",
    };

    cache.set(cacheKey, payload, ISS_ORBIT_TTL_MS);
    return { ...payload, cached: false };
  } catch (err) {
    throw createUpstreamError("WhereTheISS.at Orbit API", err);
  }
}

async function getNearEarthObjects() {
  const today = new Date().toISOString().split("T")[0];
  const cacheKey = `space:asteroids:${today}`;
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const apiKey = (process.env.NASA_API_KEY || "DEMO_KEY").trim();

  try {
    const { data } = await httpClient.get(NASA_NEOWS_URL, {
      params: {
        start_date: today,
        end_date: today,
        api_key: apiKey,
      },
    });

    const byDate = data?.near_earth_objects || {};
    const rawList = Object.values(byDate).flat();

    const asteroids = rawList
      .map((neo) => {
        const approach = Array.isArray(neo.close_approach_data)
          ? neo.close_approach_data[0]
          : null;
        const meters = neo.estimated_diameter?.meters;
        const avgDiameterM =
          meters &&
          typeof meters.estimated_diameter_min === "number" &&
          typeof meters.estimated_diameter_max === "number"
            ? Math.round(
                (meters.estimated_diameter_min +
                  meters.estimated_diameter_max) /
                  2
              )
            : null;

        const velocityKmh = approach?.relative_velocity?.kilometers_per_hour
          ? Math.round(Number(approach.relative_velocity.kilometers_per_hour))
          : null;
        const missDistanceKm = approach?.miss_distance?.kilometers
          ? Math.round(Number(approach.miss_distance.kilometers))
          : null;

        return {
          id: String(neo.id),
          name: String(neo.name || "Unknown NEO").replace(/[()]/g, "").trim(),
          diameterM: avgDiameterM,
          velocityKmh,
          missDistanceKm,
          isPotentiallyHazardous: Boolean(neo.is_potentially_hazardous_asteroid),
          closeApproachAt:
            approach?.close_approach_date_full ||
            approach?.close_approach_date ||
            today,
          source: "NASA NeoWs",
          sourceUrl: neo.nasa_jpl_url || null,
        };
      })
      .sort(
        (a, b) =>
          (a.missDistanceKm ?? Number.MAX_SAFE_INTEGER) -
          (b.missDistanceKm ?? Number.MAX_SAFE_INTEGER)
      );

    const payload = {
      date: today,
      count: asteroids.length,
      hazardousCount: asteroids.filter((a) => a.isPotentiallyHazardous).length,
      fetchedAt: new Date().toISOString(),
      asteroids,
    };

    cache.set(cacheKey, payload, ASTEROIDS_TTL_MS);
    return { ...payload, cached: false };
  } catch (err) {
    throw createUpstreamError("NASA NeoWs API", err);
  }
}

const TRACKED_CATNRS = new Map([
  ["25544", { id: "iss", displayName: "ISS (ZARYA)" }],
  ["48274", { id: "tiangong", displayName: "CSS (TIANGONG)" }],
  ["20580", { id: "hubble", displayName: "HST (HUBBLE)" }],
]);

function parseTleBlocks(rawText) {
  const lines = String(rawText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out = [];
  for (let i = 0; i + 2 < lines.length; i += 1) {
    if (lines[i + 1].startsWith("1 ") && lines[i + 2].startsWith("2 ")) {
      const catnr = lines[i + 1].slice(2, 7).trim();
      const meta = TRACKED_CATNRS.get(catnr);
      if (meta) {
        out.push({
          catnr,
          id: meta.id,
          name: meta.displayName,
          tleName: lines[i],
          line1: lines[i + 1],
          line2: lines[i + 2],
        });
      }
      i += 2;
    }
  }
  return out;
}

async function getTrackedTles() {
  const cacheKey = "space:tles:tracked";
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  try {
    const [stationsRes, hstRes] = await Promise.all([
      httpClient.get(CELESTRAK_STATIONS_URL, { responseType: "text" }),
      httpClient.get(CELESTRAK_HST_URL, { responseType: "text" }),
    ]);

    const combined = `${stationsRes.data || ""}\n${hstRes.data || ""}`;
    const byCat = new Map();
    for (const sat of parseTleBlocks(combined)) {
      byCat.set(sat.catnr, sat);
    }

    const payload = {
      count: byCat.size,
      satellites: Array.from(byCat.values()),
      fetchedAt: new Date().toISOString(),
      source: "CelesTrak GP TLE",
    };

    cache.set(cacheKey, payload, TLE_TTL_MS);
    return { ...payload, cached: false };
  } catch (err) {
    throw createUpstreamError("CelesTrak TLE API", err);
  }
}

function parseAllTleBlocks(rawText) {
  const lines = String(rawText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out = [];
  for (let i = 0; i + 2 < lines.length; i += 1) {
    if (lines[i + 1].startsWith("1 ") && lines[i + 2].startsWith("2 ")) {
      const catnr = lines[i + 1].slice(2, 7).trim();
      out.push({
        catnr,
        name: lines[i].replace(/\s+/g, " ").trim(),
        line1: lines[i + 1],
        line2: lines[i + 2],
      });
      i += 2;
    }
  }
  return out;
}

function sampleEvenly(list, limit) {
  if (!Array.isArray(list) || list.length <= limit) return list || [];
  const step = list.length / limit;
  const out = [];
  for (let i = 0; i < limit; i += 1) {
    out.push(list[Math.floor(i * step)]);
  }
  return out;
}

async function getEarthOrbitalCatalog() {
  const cacheKey = "space:earth-catalog:gp:v1";
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const results = await Promise.allSettled(
    EARTH_CATALOG_GROUPS.map(async (spec) => {
      const url = `https://celestrak.org/NORAD/elements/gp.php?GROUP=${encodeURIComponent(
        spec.group
      )}&FORMAT=tle`;
      const { data } = await httpClient.get(url, {
        responseType: "text",
        timeout: 12000,
      });
      const parsed = parseAllTleBlocks(data);
      const sampled = sampleEvenly(parsed, spec.limit);
      return sampled.map((sat) => ({
        ...sat,
        group: spec.group,
        category: spec.category,
        agency: spec.agency,
      }));
    })
  );

  const byCat = new Map();
  let groupsLoaded = 0;
  for (const res of results) {
    if (res.status !== "fulfilled") continue;
    if (res.value.length > 0) groupsLoaded += 1;
    for (const sat of res.value) {
      // Keep higher-priority earlier group classification (e.g., stations before visual/starlink)
      if (!byCat.has(sat.catnr)) {
        byCat.set(sat.catnr, sat);
      }
    }
  }

  const objects = Array.from(byCat.values());
  if (objects.length === 0) {
    throw createUpstreamError(
      "CelesTrak GP Earth Catalog",
      new Error("All CelesTrak GP group fetches failed or returned empty.")
    );
  }

  const payload = {
    count: objects.length,
    groupsLoaded,
    fetchedAt: new Date().toISOString(),
    source: "CelesTrak GP TLE",
    objects,
  };

  cache.set(cacheKey, payload, EARTH_CATALOG_TTL_MS);
  return { ...payload, cached: false };
}

module.exports = {
  getIssPosition,
  getIssOrbit,
  getNearEarthObjects,
  getTrackedTles,
  getEarthOrbitalCatalog,
};
