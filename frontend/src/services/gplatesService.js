const GPLATES_COASTLINES_URL =
  "https://gws.gplates.org/reconstruct/coastlines/";
const PALEOMAP_MAX_TIME = 750;

const coastlineCache = new Map();
const pendingRequests = new Map();

export function normalizeGPlatesTime(mya) {
  const clamped = Math.max(0, Math.min(PALEOMAP_MAX_TIME, mya));
  if (clamped <= 20) {
    return Math.round(clamped);
  }
  return Math.round(clamped / 5) * 5;
}

export async function getPaleoCoastlines(mya) {
  const time = normalizeGPlatesTime(mya);

  if (coastlineCache.has(time)) {
    return coastlineCache.get(time);
  }

  if (pendingRequests.has(time)) {
    return pendingRequests.get(time);
  }

  const url = `${GPLATES_COASTLINES_URL}?time=${time}&model=PALEOMAP`;
  const promise = fetch(url)
    .then((res) => {
      if (!res.ok) {
        throw new Error(`GPlates coastline fetch failed: HTTP ${res.status}`);
      }
      return res.json();
    })
    .then((geojson) => {
      coastlineCache.set(time, geojson);
      return geojson;
    })
    .catch((err) => {
      console.error(`[Prime Meridian] GPlates coastline error (${time} Ma):`, err);
      return null;
    })
    .finally(() => {
      pendingRequests.delete(time);
    });

  pendingRequests.set(time, promise);
  return promise;
}
