import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, "../frontend/public/textures/space");
fs.mkdirSync(OUT_DIR, { recursive: true });

const USER_AGENT =
  "PrimeMeridianBot/1.0 (https://github.com/prime-meridian; educational astronomy visualization)";

// 1. Direct Solar System Scope CC BY 4.0 equirectangular 2K textures
const SSS_BASE = "https://www.solarsystemscope.com/textures/download";
const SSS_FILES = [
  { out: "sun.jpg", url: `${SSS_BASE}/2k_sun.jpg`, source: "Solar System Scope 2K" },
  { out: "mercury.jpg", url: `${SSS_BASE}/2k_mercury.jpg`, source: "Solar System Scope 2K" },
  { out: "venus.jpg", url: `${SSS_BASE}/2k_venus_atmosphere.jpg`, source: "Solar System Scope 2K" },
  { out: "earth_day.jpg", url: `${SSS_BASE}/2k_earth_daymap.jpg`, source: "Solar System Scope 2K" },
  { out: "earth_night.jpg", url: `${SSS_BASE}/2k_earth_nightmap.jpg`, source: "Solar System Scope 2K" },
  { out: "earth_clouds.jpg", url: `${SSS_BASE}/2k_earth_clouds.jpg`, source: "Solar System Scope 2K" },
  { out: "moon.jpg", url: `${SSS_BASE}/2k_moon.jpg`, source: "Solar System Scope 2K" },
  { out: "mars.jpg", url: `${SSS_BASE}/2k_mars.jpg`, source: "Solar System Scope 2K" },
  { out: "jupiter.jpg", url: `${SSS_BASE}/2k_jupiter.jpg`, source: "Solar System Scope 2K" },
  { out: "saturn.jpg", url: `${SSS_BASE}/2k_saturn.jpg`, source: "Solar System Scope 2K" },
  { out: "saturn_ring.png", url: `${SSS_BASE}/2k_saturn_ring_alpha.png`, source: "Solar System Scope 2K" },
  { out: "uranus.jpg", url: `${SSS_BASE}/2k_uranus.jpg`, source: "Solar System Scope 2K" },
  { out: "neptune.jpg", url: `${SSS_BASE}/2k_neptune.jpg`, source: "Solar System Scope 2K" },
  { out: "ceres.jpg", url: `${SSS_BASE}/2k_ceres_fictional.jpg`, source: "Solar System Scope 2K" },
  { out: "haumea.jpg", url: `${SSS_BASE}/2k_haumea_fictional.jpg`, source: "Solar System Scope 2K" },
  { out: "makemake.jpg", url: `${SSS_BASE}/2k_makemake_fictional.jpg`, source: "Solar System Scope 2K" },
  { out: "eris.jpg", url: `${SSS_BASE}/2k_eris_fictional.jpg`, source: "Solar System Scope 2K" },
  { out: "milky_way.jpg", url: `${SSS_BASE}/2k_stars_milky_way.jpg`, source: "Solar System Scope 2K" },
];

// 2. Real NASA / JPL / USGS global cylindrical/equirectangular mosaics via Wikimedia Commons API
const COMMONS_MOONS = [
  {
    out: "io.jpg",
    titles: [
      "File:Io_highest_resolution_true_color.jpg",
      "File:Io_Galileo-Voyager_Global_Mosaic.jpg",
    ],
    search: "Io cylindrical map Galileo Voyager mosaic",
    source: "NASA/USGS Galileo-Voyager",
  },
  {
    out: "europa.jpg",
    titles: [
      "File:Europa_cylindrical_map.jpg",
      "File:Map_of_Europa_by_Björn_Jónsson.jpg",
      "File:PIA19048_realistic_color_Europa_mosaic_edited.jpg",
    ],
    search: "Europa cylindrical map NASA USGS mosaic",
    source: "NASA/JPL Galileo",
  },
  {
    out: "ganymede.jpg",
    titles: [
      "File:Ganymede_map_NASA_JPL_Voyager.jpg",
      "File:Ganymede_USGS_map.jpg",
      "File:Ganymede_surface_map.jpg",
    ],
    search: "Ganymede map NASA JPL Voyager USGS global mosaic",
    source: "NASA/USGS Voyager-Galileo",
  },
  {
    out: "callisto.jpg",
    titles: [
      "File:Callisto_map_NASA_JPL_Voyager.jpg",
      "File:Callisto_USGS_map.jpg",
      "File:Callisto_map.jpg",
    ],
    search: "Callisto map NASA JPL Voyager USGS mosaic",
    source: "NASA/USGS Voyager-Galileo",
  },
  {
    out: "titan.jpg",
    titles: [
      "File:2009 Map of Titan cylindrical projection.jpg",
      "File:PIA22770-SaturnMoon-Titan-Surface-20181206.jpg",
    ],
    search: "Titan cylindrical projection",
    source: "NASA/JPL Cassini",
  },
  {
    out: "enceladus.jpg",
    titles: [
      "File:Color map of Enceladus PIA18435 Nov. 2014.jpg",
      "File:Enceladus Color Map.jpg",
    ],
    search: "Enceladus PIA18435",
    source: "NASA/JPL Cassini",
  },
  {
    out: "mimas.jpg",
    titles: [
      "File:Map of Mimas 2010-02 PIA12780.jpg",
      "File:PIA18437-SaturnMoon-Mimas-GlobalMap-20140729.jpg",
    ],
    search: "Mimas PIA12780",
    source: "NASA/JPL Cassini",
  },
  {
    out: "rhea.jpg",
    titles: [
      "File:Color map of Rhea PIA18438 Nov. 2014.jpg",
      "File:Map of Rhea cropped.jpg",
    ],
    search: "Rhea PIA18438",
    source: "NASA/JPL Cassini",
  },
  {
    out: "iapetus.jpg",
    titles: [
      "File:Color map of Iapetus PIA18436 Nov. 2014.jpg",
      "File:Iapetus Color Map.jpg",
    ],
    search: "Iapetus PIA18436",
    source: "NASA/JPL Cassini",
  },
  {
    out: "phobos.jpg",
    titles: [
      "File:Phobos Viking Mosaic DLRcontrol 7200.jpg",
      "File:USGS-Phobos-MarsMoon-Map.png",
    ],
    search: "Phobos Viking Mosaic",
    source: "NASA/DLR Viking",
  },
  {
    out: "deimos.jpg",
    titles: [
      "File:Deimos color map.jpg",
      "File:Deimos map by Askaniy.png",
    ],
    search: "Deimos color map",
    source: "NASA/USGS Viking",
  },
  {
    out: "triton.jpg",
    titles: [
      "File:Triton map no grid.jpg",
      "File:PIA18668 Map of Triton.jpg",
    ],
    search: "Triton map no grid",
    source: "NASA/JPL Voyager 2",
  },
  {
    out: "pluto.jpg",
    titles: [
      "File:Pluto color mapmosaic.jpg",
      "File:Pluto_New_Horizons_Global_Mosaic_300m_Jul2017_8bit.jpg",
    ],
    search: "Pluto color mapmosaic",
    source: "NASA/JHUAPL New Horizons",
  },
  {
    out: "charon.jpg",
    titles: [
      "File:Cpmap cyl PS717 HR 180.jpg",
      "File:Charon map iau1803c.jpg",
      "File:Map projection of Charon (iau1803a).jpg",
    ],
    search: "Charon map iau1803c",
    source: "NASA/JHUAPL New Horizons",
  },
];

function isValidImageBuffer(buf, filename) {
  const minBytes = filename === "saturn_ring.png" ? 8192 : 15360;
  if (!buf || buf.length < minBytes) return false;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng =
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (filename.endsWith(".png")) return isPng;
  return isJpeg || isPng;
}

async function fetchBuffer(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
}

async function queryCommonsImageUrl(title) {
  const api = `https://commons.wikimedia.org/w/api.php?action=query&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=1024&format=json&titles=${encodeURIComponent(
    title
  )}`;
  const res = await fetch(api, { headers: { "User-Agent": USER_AGENT } });
  if (!res.ok) return null;
  const data = await res.json();
  const pages = data?.query?.pages || {};
  for (const page of Object.values(pages)) {
    if (page.missing !== undefined) continue;
    const info = page.imageinfo?.[0];
    if (!info) continue;
    if (info.mime && !info.mime.startsWith("image/")) continue;
    // Prefer 1024px thumburl for fast 2:1 loading, or full url if smaller
    const url = info.thumburl || info.url;
    if (url) {
      return {
        url,
        title: page.title,
        aspect: info.width && info.height ? info.width / info.height : 2,
      };
    }
  }
  return null;
}

async function searchCommonsEquirectangular(searchQuery) {
  const api = `https://commons.wikimedia.org/w/api.php?action=query&list=search&srnamespace=6&srlimit=10&format=json&srsearch=${encodeURIComponent(
    searchQuery
  )}`;
  const res = await fetch(api, { headers: { "User-Agent": USER_AGENT } });
  if (!res.ok) return [];
  const data = await res.json();
  const hits = data?.query?.search || [];
  const candidates = [];
  for (const h of hits) {
    const title = h.title || "";
    if (!/\.(jpe?g|png)$/i.test(title)) continue;
    if (/diagram|label|nomenclature|geolog|albedo_chart|svg/i.test(title)) continue;
    const info = await queryCommonsImageUrl(title);
    if (info) candidates.push(info);
  }
  // Prefer wide cylindrical/equirectangular aspect ratio (~2:1)
  candidates.sort((a, b) => Math.abs(a.aspect - 2.0) - Math.abs(b.aspect - 2.0));
  return candidates;
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

const summary = [];

console.log(`Downloading real space textures to ${OUT_DIR}...\n`);

// Step 1: Solar System Scope 2K maps
for (const item of SSS_FILES) {
  const dest = path.join(OUT_DIR, item.out);
  if (fs.existsSync(dest)) {
    const existing = fs.readFileSync(dest);
    if (isValidImageBuffer(existing, item.out)) {
      summary.push({
        file: item.out,
        kb: (existing.length / 1024).toFixed(1),
        status: "CACHED",
        source: item.source,
      });
      continue;
    }
  }
  try {
    const buf = await fetchBuffer(item.url);
    if (!isValidImageBuffer(buf, item.out)) {
      throw new Error(`Invalid image or <15KB (${buf.length} bytes)`);
    }
    fs.writeFileSync(dest, buf);
    summary.push({
      file: item.out,
      kb: (buf.length / 1024).toFixed(1),
      status: "OK",
      source: item.source,
    });
  } catch (err) {
    summary.push({
      file: item.out,
      kb: "0",
      status: `FAIL: ${err.message}`,
      source: item.source,
    });
  }
}

// Step 2: NASA / JPL / USGS Moon & Pluto/Charon maps from Wikimedia Commons
for (const item of COMMONS_MOONS) {
  const dest = path.join(OUT_DIR, item.out);
  if (fs.existsSync(dest)) {
    const existing = fs.readFileSync(dest);
    if (isValidImageBuffer(existing, item.out)) {
      summary.push({
        file: item.out,
        kb: (existing.length / 1024).toFixed(1),
        status: "CACHED",
        source: item.source,
      });
      continue;
    }
  }

  let saved = false;
  let lastErr = "Not found";
  let resolvedTitle = "";

  // Try curated canonical NASA titles first
  for (const title of item.titles) {
    const info = await queryCommonsImageUrl(title);
    if (!info) continue;
    try {
      const buf = await fetchBuffer(info.url);
      if (isValidImageBuffer(buf, item.out)) {
        fs.writeFileSync(dest, buf);
        resolvedTitle = info.title;
        summary.push({
          file: item.out,
          kb: (buf.length / 1024).toFixed(1),
          status: "OK",
          source: `${item.source} (${resolvedTitle})`,
        });
        saved = true;
        break;
      }
    } catch (err) {
      lastErr = err.message;
    }
    await sleep(200);
  }

  // Fallback to live Commons API search if canonical title wasn't present
  if (!saved) {
    const candidates = await searchCommonsEquirectangular(item.search);
    for (const c of candidates) {
      try {
        const buf = await fetchBuffer(c.url);
        if (isValidImageBuffer(buf, item.out)) {
          fs.writeFileSync(dest, buf);
          resolvedTitle = c.title;
          summary.push({
            file: item.out,
            kb: (buf.length / 1024).toFixed(1),
            status: "OK (SEARCH)",
            source: `${item.source} (${resolvedTitle})`,
          });
          saved = true;
          break;
        }
      } catch (err) {
        lastErr = err.message;
      }
      await sleep(200);
    }
  }

  if (!saved) {
    summary.push({
      file: item.out,
      kb: "0",
      status: `FAIL: ${lastErr}`,
      source: item.source,
    });
  }
  await sleep(250);
}

console.table(summary);
const failed = summary.filter((s) => s.status.startsWith("FAIL"));
console.log(
  `\nTotal: ${summary.length} | Verified OK: ${summary.length - failed.length} | Failed: ${failed.length}`
);
if (failed.length > 0) {
  process.exitCode = 1;
}
