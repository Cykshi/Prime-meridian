import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, "../frontend/public/textures/outerspace");
fs.mkdirSync(OUT_DIR, { recursive: true });

const USER_AGENT =
  "PrimeMeridianBot/1.0 (https://github.com/prime-meridian; educational astronomy visualization)";

const ASSETS = [
  {
    out: "orion_nebula.jpg",
    titles: [
      "File:Orion Nebula - Hubble 2006 mosaic 18000.jpg",
      "File:Orion_Nebula_-_Hubble_2006_mosaic_18000.jpg",
    ],
    wikiPage: "Orion_Nebula",
    source: "NASA/ESA Hubble (M42)",
  },
  {
    out: "pillars_of_creation.jpg",
    titles: [
      "File:Pillars of Creation (NIRCam Image).jpg",
      "File:Pillars_of_Creation_(NIRCam_Image).jpg",
      "File:Eagle nebula pillars.jpg",
    ],
    wikiPage: "Pillars_of_Creation",
    source: "NASA/ESA/CSA JWST NIRCam (M16)",
  },
  {
    out: "carina_nebula.jpg",
    titles: [
      "File:Carina Nebula by Webb (2022).png",
      "File:Cosmic Cliffs in the Carina Nebula (NIRCam Image).jpg",
      "File:Carina Nebula (NIRCam Image).jpg",
      "File:Carina Nebula.jpg",
      "File:NGC 3324 (NIRCam) (weic2205a).tif",
    ],
    wikiPage: "NGC_3324",
    source: "NASA/ESA/CSA JWST Cosmic Cliffs",
  },
  {
    out: "crab_nebula.jpg",
    titles: [
      "File:Crab Nebula.jpg",
      "File:Crab_Nebula.jpg",
      "File:Crab Nebula (NIRCam and MIRI Image).jpg",
    ],
    wikiPage: "Crab_Nebula",
    source: "NASA/ESA Hubble / JWST (M1)",
  },
  {
    out: "helix_nebula.jpg",
    titles: [
      "File:NGC7293 (2004).jpg",
      "File:Comets Kick up Dust in Helix Nebula (PIA09178).jpg",
      "File:Helix Nebula - NGC 7293.jpg",
    ],
    wikiPage: "Helix_Nebula",
    source: "NASA/ESA Hubble (NGC 7293)",
  },
  {
    out: "andromeda.jpg",
    titles: [
      "File:Andromeda Galaxy (with h-alpha).jpg",
      "File:Andromeda Galaxy 560mm FL.jpg",
      "File:M31 09-01-2011 (cropped).jpg",
    ],
    wikiPage: "Andromeda_Galaxy",
    source: "Astrophotography / NASA (M31)",
  },
  {
    out: "sombrero_galaxy.jpg",
    titles: [
      "File:M104 ngc4594 sombrero galaxy hi-res.jpg",
      "File:Sombrero Galaxy in infrared light (MIRI Image).jpg",
    ],
    wikiPage: "Sombrero_Galaxy",
    source: "NASA/ESA Hubble (M104)",
  },
  {
    out: "whirlpool_galaxy.jpg",
    titles: [
      "File:Messier51 sRGB.jpg",
      "File:Whirlpool Galaxy (M51) - Hubble.jpg",
      "File:M51 Whirlpool Galaxy.jpg",
    ],
    wikiPage: "Whirlpool_Galaxy",
    source: "NASA/ESA Hubble (M51)",
  },
  {
    out: "centaurus_a.jpg",
    titles: [
      "File:Centaurus A.jpg",
      "File:Centaurus A (ESO).jpg",
      "File:NGC 5128 Centaurus A.jpg",
    ],
    wikiPage: "Centaurus_A",
    source: "ESO / NASA (NGC 5128)",
  },
];

function isValidImageBuffer(buf) {
  if (!buf || buf.length < 20480) return false;
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng =
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isWebp =
    buf.length > 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP";
  return isJpg || isPng || isWebp;
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
  });
  if (!res.ok) return null;
  return res.json();
}

async function resolveCommonsThumbUrl(title) {
  const api = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(
    title
  )}&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=1280&format=json`;
  const json = await fetchJson(api);
  const pages = json?.query?.pages;
  if (!pages) return null;
  for (const p of Object.values(pages)) {
    const info = p?.imageinfo?.[0];
    if (!info) continue;
    const url = info.thumburl || info.url;
    if (url && /\.(jpe?g|png|webp)(\?|$)/i.test(url)) {
      return url;
    }
  }
  return null;
}

async function resolveWikipediaLeadImageUrl(wikiPage) {
  const api = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
    wikiPage
  )}`;
  const json = await fetchJson(api);
  if (!json) return null;
  // Prefer thumbnail (~1000px) or original if reasonable
  const thumb = json.thumbnail?.source;
  if (thumb) {
    // Request a crisp 1024px wide thumbnail from Wikimedia
    return thumb.replace(/\/\d+px-/, "/1024px-");
  }
  return json.originalimage?.source || null;
}

async function downloadBuffer(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    redirect: "follow",
  });
  if (!res.ok) return null;
  const ab = await res.arrayBuffer();
  return Buffer.from(ab);
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  let ok = 0;
  let failed = 0;

  for (const asset of ASSETS) {
    const outPath = path.join(OUT_DIR, asset.out);
    if (fs.existsSync(outPath)) {
      const existing = fs.readFileSync(outPath);
      if (isValidImageBuffer(existing)) {
        console.log(
          `[CACHED] ${asset.out} (${(existing.length / 1024).toFixed(1)} KB) — ${asset.source}`
        );
        ok += 1;
        continue;
      }
    }

    let buf = null;
    let usedUrl = null;

    for (const title of asset.titles) {
      const url = await resolveCommonsThumbUrl(title);
      if (url) {
        buf = await downloadBuffer(url);
        if (isValidImageBuffer(buf)) {
          usedUrl = url;
          break;
        }
        buf = null;
      }
      await sleep(250);
    }

    if (!buf && asset.wikiPage) {
      const wikiUrl = await resolveWikipediaLeadImageUrl(asset.wikiPage);
      if (wikiUrl) {
        buf = await downloadBuffer(wikiUrl);
        if (isValidImageBuffer(buf)) {
          usedUrl = wikiUrl;
        } else {
          buf = null;
        }
      }
    }

    if (buf) {
      fs.writeFileSync(outPath, buf);
      console.log(
        `[OK] ${asset.out} (${(buf.length / 1024).toFixed(1)} KB) — ${asset.source} (${usedUrl})`
      );
      ok += 1;
    } else {
      console.error(`[FAIL] ${asset.out} — could not download verified image`);
      failed += 1;
    }

    await sleep(300);
  }

  console.log(`\nDone: ${ok}/${ASSETS.length} verified OK, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main();
