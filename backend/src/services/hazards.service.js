const { cache } = require("../utils/cache");
const { httpClient, createUpstreamError } = require("../utils/httpClient");

const EONET_VOLCANOES_URL =
  "https://eonet.gsfc.nasa.gov/api/v3/events?category=volcanoes&status=open";
const EONET_WILDFIRES_URL =
  "https://eonet.gsfc.nasa.gov/api/v3/events?category=wildfires&status=open&days=15&limit=60";
const EONET_STORMS_FLOODS_URL =
  "https://eonet.gsfc.nasa.gov/api/v3/events?category=severeStorms,floods&status=all&days=15&limit=100";
const USGS_EARTHQUAKES_URL =
  "https://earthquake.usgs.gov/fdsnws/event/1/query";
const WIKIPEDIA_SUMMARY_BASE =
  "https://en.wikipedia.org/api/rest_v1/page/summary";
const WIKIPEDIA_SEARCH_URL = "https://en.wikipedia.org/w/api.php";
const GOOGLE_NEWS_RSS_URL = "https://news.google.com/rss/search";

const EONET_FEED_TTL_MS = 10 * 60 * 1000; // 10 minutes
const DETAILS_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAJOR_FIRE_SOURCES = new Set(["InciWeb", "NASA_EO", "EO", "IRWIN"]);

function extractLatestPoint(geometryList) {
  if (!Array.isArray(geometryList) || geometryList.length === 0) {
    return null;
  }

  // Prefer the most recent Point geometry
  for (let i = geometryList.length - 1; i >= 0; i -= 1) {
    const geom = geometryList[i];
    if (
      geom?.type === "Point" &&
      Array.isArray(geom.coordinates) &&
      geom.coordinates.length >= 2
    ) {
      const [lng, lat] = geom.coordinates;
      if (typeof lat === "number" && typeof lng === "number") {
        return {
          lat,
          lng,
          observedAt: geom.date || null,
          magnitudeValue:
            typeof geom.magnitudeValue === "number" ? geom.magnitudeValue : null,
          magnitudeUnit: geom.magnitudeUnit || null,
        };
      }
    }
  }

  return null;
}

function cleanWikiQuery(title, category) {
  let cleaned = String(title || "").replace(/\u00a0/g, " ").trim();

  if (category === "earthquakes") {
    // Strip "M 4.6 - 183 km SE of " prefix to focus on the geographic region
    cleaned = cleaned.replace(/^M\s*[\d.]+\s*-\s*/i, "");
    cleaned = cleaned.replace(/^\d+\s*km\s+[NSEW]{1,3}\s+of\s+/i, "");
  } else if (category === "volcanoes") {
    // Strip trailing ", Country" for direct summary lookup, keep volcano name
    cleaned = cleaned.split(",")[0].trim();
  }

  return cleaned || String(title || "").trim();
}

function decodeXmlEntities(str) {
  return String(str || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function extractTag(block, tagName) {
  const regex = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const match = block.match(regex);
  return match ? decodeXmlEntities(match[1]) : null;
}

async function fetchWikipediaSummary(title, category) {
  const cleaned = cleanWikiQuery(title, category);
  if (!cleaned) {
    return { imageUrl: null, summary: null, wikiUrl: null };
  }

  const fetchBySlug = async (slug) => {
    const { data } = await httpClient.get(
      `${WIKIPEDIA_SUMMARY_BASE}/${encodeURIComponent(slug)}`
    );
    if (!data || data.type === "disambiguation" || !data.extract) {
      return null;
    }
    return {
      imageUrl: data.thumbnail?.source || data.originalimage?.source || null,
      summary: data.extract || null,
      wikiUrl: data.content_urls?.desktop?.page || null,
    };
  };

  // 1. Try direct REST summary lookup
  try {
    const direct = await fetchBySlug(cleaned);
    if (direct) return direct;
  } catch {
    // Fall through to Wikipedia search lookup
  }

  // 2. Resolve canonical Wikipedia article title via MediaWiki search API
  try {
    const searchQuery =
      category === "volcanoes" ? `${cleaned} volcano` : cleaned;
    const { data } = await httpClient.get(WIKIPEDIA_SEARCH_URL, {
      params: {
        action: "query",
        list: "search",
        srsearch: searchQuery,
        srlimit: 1,
        format: "json",
      },
    });

    const topTitle = data?.query?.search?.[0]?.title;
    if (!topTitle) {
      return { imageUrl: null, summary: null, wikiUrl: null };
    }

    const resolved = await fetchBySlug(topTitle);
    return resolved || { imageUrl: null, summary: null, wikiUrl: null };
  } catch {
    return { imageUrl: null, summary: null, wikiUrl: null };
  }
}

async function fetchRelatedNews(title, category) {
  const cleaned = cleanWikiQuery(title, category);
  if (!cleaned) return [];

  const query =
    category === "earthquakes"
      ? `${cleaned} earthquake`
      : category === "volcanoes"
        ? `${cleaned} volcano`
        : category === "wildfires"
          ? `${cleaned} wildfire`
          : category === "storms"
            ? `${cleaned} storm OR flood`
            : cleaned;

  try {
    const { data } = await httpClient.get(GOOGLE_NEWS_RSS_URL, {
      params: {
        q: query,
        hl: "en-US",
        gl: "US",
        ceid: "US:en",
      },
      responseType: "text",
      headers: {
        Accept: "application/rss+xml, application/xml, text/xml",
      },
    });

    if (typeof data !== "string" || !data.includes("<item>")) {
      return [];
    }

    const items = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
    let match = itemRegex.exec(data);

    while (match && items.length < 3) {
      const block = match[1];
      const rawTitle = extractTag(block, "title");
      const url = extractTag(block, "link");
      const source = extractTag(block, "source") || "Google News";
      const pubDateRaw = extractTag(block, "pubDate");
      const parsedDate = pubDateRaw ? new Date(pubDateRaw) : null;
      const publishedAt =
        parsedDate && !Number.isNaN(parsedDate.getTime())
          ? parsedDate.toISOString()
          : null;

      if (rawTitle && url) {
        // Strip trailing " - Source Name" duplication from Google News titles
        const cleanTitle = rawTitle.replace(/\s+-\s+[^-]+$/, "").trim();
        items.push({
          title: cleanTitle || rawTitle,
          url,
          source,
          publishedAt,
        });
      }

      match = itemRegex.exec(data);
    }

    return items;
  } catch {
    return [];
  }
}

async function getEventDetails({ title, category = "hazards", lat, lng }) {
  const normalizedTitle = String(title || "").trim();
  const normalizedCategory = String(category || "hazards").toLowerCase();
  const cacheKey = `hazards:details:${normalizedCategory}:${normalizedTitle.toLowerCase()}`;

  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const [wiki, news] = await Promise.all([
    fetchWikipediaSummary(normalizedTitle, normalizedCategory),
    fetchRelatedNews(normalizedTitle, normalizedCategory),
  ]);

  const payload = {
    query: normalizedTitle,
    category: normalizedCategory,
    lat: typeof lat === "number" && !Number.isNaN(lat) ? lat : null,
    lng: typeof lng === "number" && !Number.isNaN(lng) ? lng : null,
    imageUrl: wiki.imageUrl,
    summary: wiki.summary,
    wikiUrl: wiki.wikiUrl,
    news,
    fetchedAt: new Date().toISOString(),
  };

  cache.set(cacheKey, payload, DETAILS_TTL_MS);
  return { ...payload, cached: false };
}

async function getActiveVolcanoes() {
  const cacheKey = "hazards:volcanoes:open";
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  try {
    const { data } = await httpClient.get(EONET_VOLCANOES_URL);
    const rawEvents = Array.isArray(data?.events) ? data.events : [];

    const events = rawEvents
      .map((event) => {
        const point = extractLatestPoint(event.geometry);
        if (!point) return null;

        const primarySource =
          Array.isArray(event.sources) && event.sources.length > 0
            ? event.sources[0]
            : null;

        return {
          id: String(event.id),
          title: event.title || "Active Volcanic Event",
          category: "volcanoes",
          lat: point.lat,
          lng: point.lng,
          observedAt: point.observedAt,
          source: "NASA EONET",
          dataType: "observation",
          sourceUrl: primarySource?.url || event.link || null,
        };
      })
      .filter(Boolean);

    const payload = {
      category: "volcanoes",
      count: events.length,
      fetchedAt: new Date().toISOString(),
      events,
    };

    cache.set(cacheKey, payload);
    return { ...payload, cached: false };
  } catch (err) {
    throw createUpstreamError("NASA EONET", err);
  }
}

async function getRecentEarthquakes({ minMagnitude = 4.0, days = 7 } = {}) {
  const safeMinMag = Math.min(Math.max(Number(minMagnitude) || 4.0, 0), 9.5);
  const safeDays = Math.min(Math.max(Math.floor(Number(days) || 7), 1), 30);

  const cacheKey = `hazards:earthquakes:${safeMinMag}:${safeDays}`;
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const startDate = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);
  const starttime = startDate.toISOString().split("T")[0];

  try {
    const { data } = await httpClient.get(USGS_EARTHQUAKES_URL, {
      params: {
        format: "geojson",
        starttime,
        minmagnitude: safeMinMag,
        orderby: "time",
        limit: 100,
      },
    });

    const features = Array.isArray(data?.features) ? data.features : [];

    const events = features
      .map((feature) => {
        const coords = feature?.geometry?.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) return null;

        const [lng, lat, depthKm] = coords;
        if (typeof lat !== "number" || typeof lng !== "number") return null;

        const props = feature.properties || {};
        const observedAt =
          typeof props.time === "number"
            ? new Date(props.time).toISOString()
            : null;

        return {
          id: String(feature.id),
          title: props.title || props.place || "Seismic Event",
          category: "earthquakes",
          magnitude: typeof props.mag === "number" ? props.mag : null,
          depthKm:
            typeof depthKm === "number" ? Number(depthKm.toFixed(1)) : null,
          lat,
          lng,
          observedAt,
          source: "USGS",
          dataType: "observation",
          sourceUrl: props.url || null,
        };
      })
      .filter(Boolean);

    const payload = {
      category: "earthquakes",
      minMagnitude: safeMinMag,
      days: safeDays,
      count: events.length,
      fetchedAt: new Date().toISOString(),
      events,
    };

    cache.set(cacheKey, payload);
    return { ...payload, cached: false };
  } catch (err) {
    throw createUpstreamError("USGS Earthquake API", err);
  }
}

async function getActiveWildfires() {
  const cacheKey = "hazards:wildfires:major:15d";
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  try {
    const { data } = await httpClient.get(EONET_WILDFIRES_URL);
    const rawEvents = Array.isArray(data?.events) ? data.events : [];

    const normalized = rawEvents
      .map((event) => {
        const point = extractLatestPoint(event.geometry);
        if (!point) return null;

        const primarySource =
          Array.isArray(event.sources) && event.sources.length > 0
            ? event.sources[0]
            : null;
        const sourceId = primarySource?.id || "";
        const firstGeomMag =
          typeof event.geometry?.[0]?.magnitudeValue === "number"
            ? event.geometry[0].magnitudeValue
            : null;
        const magnitudeValue = point.magnitudeValue ?? firstGeomMag;
        const magnitudeUnit =
          point.magnitudeUnit || event.geometry?.[0]?.magnitudeUnit || null;

        return {
          id: String(event.id),
          title: event.title || "Active Wildfire",
          category: "wildfires",
          lat: point.lat,
          lng: point.lng,
          observedAt: point.observedAt,
          magnitudeValue,
          magnitudeUnit,
          source: "NASA EONET",
          dataType: "observation",
          sourceUrl: primarySource?.url || event.link || null,
          _isMajorSource: MAJOR_FIRE_SOURCES.has(sourceId),
        };
      })
      .filter(Boolean);

    // Filter for major wildfires (magnitude >= 500, or major agency reports if magnitude missing)
    const majorFires = normalized.filter(
      (fire) =>
        (typeof fire.magnitudeValue === "number" && fire.magnitudeValue >= 500) ||
        (fire.magnitudeValue === null && fire._isMajorSource)
    );

    const pool = majorFires.length > 0 ? majorFires : normalized;

    const events = pool
      .sort((a, b) => {
        const magA = typeof a.magnitudeValue === "number" ? a.magnitudeValue : -1;
        const magB = typeof b.magnitudeValue === "number" ? b.magnitudeValue : -1;
        if (magB !== magA) return magB - magA;
        const timeA = a.observedAt ? new Date(a.observedAt).getTime() : 0;
        const timeB = b.observedAt ? new Date(b.observedAt).getTime() : 0;
        return timeB - timeA;
      })
      .slice(0, 25)
      .map(({ _isMajorSource, ...clean }) => clean);

    const payload = {
      category: "wildfires",
      count: events.length,
      fetchedAt: new Date().toISOString(),
      events,
    };

    cache.set(cacheKey, payload, EONET_FEED_TTL_MS);
    return { ...payload, cached: false };
  } catch (err) {
    throw createUpstreamError("NASA EONET", err);
  }
}

async function getActiveStormsAndFloods() {
  const cacheKey = "hazards:storms:all:15d";
  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  try {
    const { data } = await httpClient.get(EONET_STORMS_FLOODS_URL);
    const rawEvents = Array.isArray(data?.events) ? data.events : [];

    const events = rawEvents
      .map((event) => {
        const point = extractLatestPoint(event.geometry);
        if (!point) return null;

        const primarySource =
          Array.isArray(event.sources) && event.sources.length > 0
            ? event.sources[0]
            : null;

        const eonetCategory =
          Array.isArray(event.categories) && event.categories.length > 0
            ? event.categories[0]
            : null;
        const subCategory =
          eonetCategory?.id === "floods" ||
          /flood/i.test(eonetCategory?.title || "")
            ? "Floods"
            : "Severe Storms";

        return {
          id: String(event.id),
          title: event.title || "Active Storm / Flood Event",
          category: "storms",
          subCategory,
          lat: point.lat,
          lng: point.lng,
          observedAt: point.observedAt,
          source: "NASA EONET",
          dataType: "observation",
          sourceUrl: primarySource?.url || event.link || null,
        };
      })
      .filter(Boolean)
      .sort((a, b) => {
        const timeA = a.observedAt ? new Date(a.observedAt).getTime() : 0;
        const timeB = b.observedAt ? new Date(b.observedAt).getTime() : 0;
        return timeB - timeA;
      });

    const payload = {
      category: "storms",
      count: events.length,
      fetchedAt: new Date().toISOString(),
      events,
    };

    cache.set(cacheKey, payload, EONET_FEED_TTL_MS);
    return { ...payload, cached: false };
  } catch (err) {
    throw createUpstreamError("NASA EONET", err);
  }
}

module.exports = {
  getActiveVolcanoes,
  getActiveWildfires,
  getActiveStormsAndFloods,
  getRecentEarthquakes,
  getEventDetails,
};
