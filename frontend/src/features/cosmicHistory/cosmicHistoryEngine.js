import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  evalGalaxySceneInto,
  getGalaxyStateAtEpoch,
  LOCAL_GROUP_BARYCENTER_SCENE,
  MAX_COSMIC_DELTA_YEARS,
  EXTERNAL_GALAXY_SPECS,
} from "../../utils/cosmologyPhysics.js";
import {
  getCosmicHistoryState,
  TODAY_SLIDER_VALUE,
} from "../../utils/cosmicHistoryPhysics.js";
import {
  blackbodyKelvinToLinearRGB,
  createCircularStarPointTexture,
  createSoftGlowTexture,
} from "../outerSpace/outerSpaceShaders.js";

function createRng(seedInit) {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function clamp01(x) {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Stage 3 scene scale maps Outer Space's ~2800-unit Local Group coords cleanly into ~220-unit theater
const LG_SCALE = 0.085;
const BARY_X = LOCAL_GROUP_BARYCENTER_SCENE[0] * LG_SCALE;
const BARY_Y = LOCAL_GROUP_BARYCENTER_SCENE[1] * LG_SCALE;
const BARY_Z = LOCAL_GROUP_BARYCENTER_SCENE[2] * LG_SCALE;

// === 1. FULL-VIEWPORT EARLY-UNIVERSE MEDIUM SHADER (NO "BALL IN EMPTY SPACE") ===
function createEarlyMediumQuad() {
  const geo = new THREE.PlaneGeometry(2, 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uInflationWeight: { value: 1 },
      uBbnWeight: { value: 0 },
      uRecombWeight: { value: 0 },
      uClearing: { value: 0 },
      uMetricScale: { value: 1 },
      uAspect: { value: 1.77 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.999, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec2 vUv;
      uniform float uTime;
      uniform float uInflationWeight;
      uniform float uBbnWeight;
      uniform float uRecombWeight;
      uniform float uClearing;
      uniform float uMetricScale;
      uniform float uAspect;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise2(p);
          p = p * 2.03 + vec2(17.1, 31.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);

        // --- A. Quantum & Inflation: Full-viewport expanding metric lattice (every point stretches) ---
        float logZoom = fract(uTime * 0.22 + uMetricScale * 1.4);
        float z1 = pow(2.0, logZoom);
        float z2 = pow(2.0, fract(logZoom + 0.5));
        float w1 = sin(logZoom * 3.14159265);
        float w2 = sin(fract(logZoom + 0.5) * 3.14159265);

        vec2 warp = vec2(
          fbm(p * 2.2 + vec2(uTime * 0.06, -uTime * 0.04)) - 0.5,
          fbm(p * 2.2 + vec2(-uTime * 0.05, uTime * 0.07) + 9.4) - 0.5
        ) * 0.14;

        vec2 g1 = abs(fract((p + warp) * 5.0 * z1) - 0.5);
        vec2 g2 = abs(fract((p + warp) * 5.0 * z2) - 0.5);
        float line1 = smoothstep(0.032, 0.005, min(g1.x, g1.y));
        float line2 = smoothstep(0.032, 0.005, min(g2.x, g2.y));
        float lattice = (line1 * w1 + line2 * w2) * 0.58;
        float qFluct = fbm((p + warp) * 4.5 + uTime * 0.09);

        vec3 inflationCol = mix(
          vec3(0.025, 0.032, 0.085),
          vec3(0.11, 0.13, 0.28),
          qFluct
        ) + vec3(0.28, 0.44, 0.72) * lattice * (0.45 + 0.55 * qFluct);

        // --- B. Nucleosynthesis (BBN): Uniform hot white-yellow-amber plasma filling full viewport ---
        float bbnWave = fbm(p * 3.4 + vec2(uTime * 0.08, uTime * 0.05));
        float bbnFine = fbm(p * 9.5 - vec2(uTime * 0.12, -uTime * 0.07));
        float bbnDensity = clamp(0.68 + 0.22 * bbnWave + 0.12 * bbnFine, 0.0, 1.0);
        vec3 bbnCol = mix(
          vec3(0.92, 0.54, 0.16),
          vec3(1.0, 0.94, 0.78),
          smoothstep(0.45, 0.96, bbnDensity)
        );

        // --- C. Recombination (~3,000 K cooling amber-reddish-orange fog clearing everywhere) ---
        float recNoise = fbm(p * 4.0 + vec2(uTime * 0.03, -uTime * 0.02));
        vec3 recombCol = mix(
          vec3(0.58, 0.21, 0.06),
          vec3(0.95, 0.58, 0.22),
          recNoise
        ) * (1.0 - 0.45 * uClearing);

        float totalW = uInflationWeight + uBbnWeight + uRecombWeight;
        if (totalW <= 0.001) discard;

        vec3 col =
          (inflationCol * uInflationWeight +
            bbnCol * uBbnWeight +
            recombCol * uRecombWeight) /
          max(0.001, totalW);

        // Gentle edge vignette only so HUD typography stays legible, never creating a sphere/ball silhouette
        float vig = 1.0 - 0.16 * dot(p, p);
        col *= clamp(vig, 0.78, 1.0);

        float alpha = clamp(totalW * (1.0 - uClearing), 0.0, 1.0);
        if (alpha <= 0.002) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, geo, mat };
}

// === 2. ENVELOPING 360-DEGREE PLANCK-STYLE CMB ANISOTROPY SKY SPHERE ===
function createCmbSkySphere() {
  const geo = new THREE.SphereGeometry(2200, 48, 32);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uOpacity: { value: 0 },
      uCoolShift: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec3 vDir;
      uniform float uOpacity;
      uniform float uCoolShift;
      uniform float uTime;

      float hash31(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise3(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
              mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
              mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      float fbm3(vec3 p) {
        float v = 0.0;
        float a = 0.52;
        for (int i = 0; i < 5; i++) {
          v += a * noise3(p);
          p = p * 2.08 + vec3(7.3, 13.1, 5.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        if (uOpacity <= 0.002) discard;
        vec3 d = normalize(vDir);
        // Acoustic peak angular scale (~1 deg mottling + large-scale quadrupole/octupole structure)
        float n = fbm3(d * 6.5 + vec3(0.0, uTime * 0.004, 0.0));
        float fine = fbm3(d * 17.0 - vec3(4.2, 2.1, 8.8));
        float deltaT = clamp((n * 0.65 + fine * 0.35 - 0.5) * 2.4 + 0.5, 0.0, 1.0);

        // Restrained NASA/Planck scientific anisotropy palette (cool slate-blue troughs -> warm ochre/amber peaks)
        vec3 coldCol = vec3(0.06, 0.14, 0.30);
        vec3 midCol = vec3(0.18, 0.30, 0.38);
        vec3 warmCol = vec3(0.76, 0.44, 0.15);
        vec3 hotCol = vec3(0.95, 0.72, 0.34);

        vec3 planckCol = deltaT < 0.5
          ? mix(coldCol, midCol, deltaT * 2.0)
          : deltaT < 0.8
            ? mix(midCol, warmCol, (deltaT - 0.5) / 0.3)
            : mix(warmCol, hotCol, (deltaT - 0.8) / 0.2);

        // As universe cools into Dark Ages, red-shift & dim smoothly into deep obsidian
        vec3 cooledCol = mix(planckCol, vec3(0.08, 0.04, 0.03) * (0.5 + deltaT), uCoolShift);
        gl_FragColor = vec4(cooledCol * (0.72 * uOpacity), uOpacity);
      }
    `,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -6;
  return { mesh, geo, mat };
}

// === 3. COSMIC WEB FILAMENTS + COSMIC DAWN PROTOGALAXIES (STAGE 1 -> 2) ===
function createCosmicWebStage(starTex) {
  const group = new THREE.Group();
  const rng = createRng(13787);

  // Generate 18 dark-matter halo nodes connected by curved filaments
  const nodeCount = 18;
  const nodes = [];
  for (let i = 0; i < nodeCount; i += 1) {
    const u = rng();
    const v = rng();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = 35 + Math.pow(rng(), 0.7) * 170;
    nodes.push([
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi) * 0.72,
      r * Math.sin(phi) * Math.sin(theta),
    ]);
  }
  // Ensure one central node anchors the condensing proto-Milky Way
  nodes[0] = [0, 0, 0];

  // Build filament pairs between nearest neighbors
  const edges = [];
  for (let i = 0; i < nodeCount; i += 1) {
    const dists = [];
    for (let j = 0; j < nodeCount; j += 1) {
      if (i === j) continue;
      const dx = nodes[i][0] - nodes[j][0];
      const dy = nodes[i][1] - nodes[j][1];
      const dz = nodes[i][2] - nodes[j][2];
      dists.push({ j, d: Math.hypot(dx, dy, dz) });
    }
    dists.sort((a, b) => a.d - b.d);
    for (let k = 0; k < 3; k += 1) {
      const j = dists[k].j;
      if (i < j) edges.push([i, j]);
    }
  }

  // Dark matter filament haze points
  const dmCount = 4200;
  const dmPos = new Float32Array(dmCount * 3);
  const dmCol = new Float32Array(dmCount * 3);
  for (let i = 0; i < dmCount; i += 1) {
    const edge = edges[i % edges.length];
    const a = nodes[edge[0]];
    const b = nodes[edge[1]];
    const t = rng();
    const spread = 4.5 + 9.0 * Math.sin(t * Math.PI);
    const px = a[0] + (b[0] - a[0]) * t + (rng() - 0.5) * spread * 2;
    const py = a[1] + (b[1] - a[1]) * t + (rng() - 0.5) * spread * 1.6;
    const pz = a[2] + (b[2] - a[2]) * t + (rng() - 0.5) * spread * 2;
    dmPos[i * 3] = px;
    dmPos[i * 3 + 1] = py;
    dmPos[i * 3 + 2] = pz;

    const shade = 0.35 + 0.5 * rng();
    dmCol[i * 3] = 0.24 * shade;
    dmCol[i * 3 + 1] = 0.36 * shade;
    dmCol[i * 3 + 2] = 0.62 * shade;
  }

  const dmGeo = new THREE.BufferGeometry();
  dmGeo.setAttribute("position", new THREE.BufferAttribute(dmPos, 3));
  dmGeo.setAttribute("color", new THREE.BufferAttribute(dmCol, 3));
  const dmMat = new THREE.PointsMaterial({
    size: 2.8,
    map: starTex,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const dmPoints = new THREE.Points(dmGeo, dmMat);
  group.add(dmPoints);

  // Cosmic Dawn & Cosmic Noon UV-bright protogalaxies concentrated near filament nodes
  const pgCount = 1400;
  const pgPos = new Float32Array(pgCount * 3);
  const pgCol = new Float32Array(pgCount * 3);
  for (let i = 0; i < pgCount; i += 1) {
    const node = nodes[i % nodeCount];
    const r = Math.pow(rng(), 1.8) * 32;
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    pgPos[i * 3] = node[0] + r * Math.sin(ph) * Math.cos(th);
    pgPos[i * 3 + 1] = node[1] + r * Math.cos(ph) * 0.7;
    pgPos[i * 3 + 2] = node[2] + r * Math.sin(ph) * Math.sin(th);

    const kelvin = 7500 + rng() * 11000;
    const rgb = blackbodyKelvinToLinearRGB(kelvin);
    const bVal = 0.55 + 0.45 * rng();
    pgCol[i * 3] = rgb[0] * bVal;
    pgCol[i * 3 + 1] = rgb[1] * bVal;
    pgCol[i * 3 + 2] = rgb[2] * bVal;
  }

  const pgGeo = new THREE.BufferGeometry();
  pgGeo.setAttribute("position", new THREE.BufferAttribute(pgPos, 3));
  pgGeo.setAttribute("color", new THREE.BufferAttribute(pgCol, 3));
  const pgMat = new THREE.PointsMaterial({
    size: 2.3,
    map: starTex,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const pgPoints = new THREE.Points(pgGeo, pgMat);
  group.add(pgPoints);

  // Subtle Gaia–Sausage–Enceladus dwarf accretion stream (active ~3-4 Gyr)
  const gseCount = 650;
  const gsePos = new Float32Array(gseCount * 3);
  const gseCol = new Float32Array(gseCount * 3);
  for (let i = 0; i < gseCount; i += 1) {
    const t = i / gseCount;
    const ang = t * Math.PI * 2.6;
    const rad = 42 * (1 - t * 0.78) + (rng() - 0.5) * 4.5;
    gsePos[i * 3] = Math.cos(ang) * rad;
    gsePos[i * 3 + 1] = (1 - t) * 18 * Math.sin(ang * 0.7) + (rng() - 0.5) * 3.2;
    gsePos[i * 3 + 2] = Math.sin(ang) * rad;
    const rgb = blackbodyKelvinToLinearRGB(5200 + rng() * 3500);
    gseCol[i * 3] = rgb[0];
    gseCol[i * 3 + 1] = rgb[1];
    gseCol[i * 3 + 2] = rgb[2];
  }
  const gseGeo = new THREE.BufferGeometry();
  gseGeo.setAttribute("position", new THREE.BufferAttribute(gsePos, 3));
  gseGeo.setAttribute("color", new THREE.BufferAttribute(gseCol, 3));
  const gseMat = new THREE.PointsMaterial({
    size: 2.0,
    map: starTex,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const gsePoints = new THREE.Points(gseGeo, gseMat);
  group.add(gsePoints);

  return {
    group,
    dmMat,
    pgMat,
    gsePoints,
    gseMat,
    geometries: [dmGeo, pgGeo, gseGeo],
    materials: [dmMat, pgMat, gseMat],
  };
}

// === 4. LIGHTWEIGHT SPIRAL GALAXY & ELLIPTICAL REMNANT BUILDERS ===
function createSpiralGalaxyMesh(opts) {
  const {
    starCount = 5500,
    radius = 22,
    arms = 2,
    twist = 3.2,
    bulgeRatio = 0.24,
    thickness = 1.6,
    warmBias = 0.0,
    seed = 42,
    starTex,
    glowTex,
  } = opts;
  const rng = createRng(seed);
  const group = new THREE.Group();

  const positions = new Float32Array(starCount * 3);
  const colors = new Float32Array(starCount * 3);

  for (let i = 0; i < starCount; i += 1) {
    const isBulge = i < starCount * bulgeRatio;
    let x;
    let y;
    let z;
    let kelvin;
    let lum;
    if (isBulge) {
      const r = Math.pow(rng(), 2.1) * radius * 0.28;
      const th = rng() * Math.PI * 2;
      const ph = Math.acos(2 * rng() - 1);
      x = r * Math.sin(ph) * Math.cos(th);
      y = r * Math.cos(ph) * 0.55;
      z = r * Math.sin(ph) * Math.sin(th);
      kelvin = 4200 + rng() * 1400;
      lum = 0.72 + 0.28 * rng();
    } else {
      const rNorm = Math.pow(rng(), 0.78);
      const r = (0.14 + 0.86 * rNorm) * radius;
      const armIdx = i % arms;
      const baseAngle = (armIdx / arms) * Math.PI * 2;
      const spread = (0.28 + 0.55 * rNorm) * (rng() - 0.5) * 2.1;
      const angle = baseAngle + Math.log(1 + rNorm * 4.5) * twist + spread;
      x = Math.cos(angle) * r;
      z = Math.sin(angle) * r;
      y = (rng() - 0.5) * thickness * (1.2 - 0.7 * rNorm);
      kelvin =
        (5600 + rNorm * 5800 + (rng() - 0.5) * 2600) * (1 - warmBias * 0.35);
      lum = (0.45 + 0.55 * rng()) * (1.0 - 0.45 * rNorm);
    }

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    const rgb = blackbodyKelvinToLinearRGB(kelvin);
    colors[i * 3] = rgb[0] * lum;
    colors[i * 3 + 1] = rgb[1] * lum;
    colors[i * 3 + 2] = rgb[2] * lum;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 1.55,
    map: starTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geo, mat);
  group.add(points);

  const coreMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: new THREE.Color(0xffe6c4),
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coreSprite = new THREE.Sprite(coreMat);
  coreSprite.scale.set(radius * 0.95, radius * 0.95, 1);
  group.add(coreSprite);

  return { group, points, mat, coreMat, coreSprite, geometries: [geo], materials: [mat, coreMat] };
}

function createEllipticalRemnant(starTex, glowTex) {
  const rng = createRng(7600);
  const group = new THREE.Group();
  const count = 4800;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);

  for (let i = 0; i < count; i += 1) {
    // Hernquist-like triaxial elliptical profile
    const u = rng();
    const r = (Math.pow(u, 1.9) * 34) / (1.0 + 0.15 * u);
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th) * 1.18;
    pos[i * 3 + 1] = r * Math.cos(ph) * 0.82;
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th) * 0.96;

    const kelvin = 3900 + rng() * 1900;
    const rgb = blackbodyKelvinToLinearRGB(kelvin);
    const b = 0.55 + 0.45 * (1 - Math.min(1, r / 34));
    col[i * 3] = rgb[0] * b;
    col[i * 3 + 1] = rgb[1] * b;
    col[i * 3 + 2] = rgb[2] * b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size: 1.7,
    map: starTex,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  group.add(new THREE.Points(geo, mat));

  const coreMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: new THREE.Color(0xffdfb2),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const core = new THREE.Sprite(coreMat);
  core.scale.set(36, 36, 1);
  group.add(core);

  return { group, mat, coreMat, geometries: [geo], materials: [mat, coreMat] };
}

function createTextLabelSprite(text, colorHex = "#cbd5e1") {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = "600 22px Inter, system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0,0,0,0.92)";
  ctx.shadowBlur = 10;
  ctx.fillStyle = colorHex;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(42, 8.4, 1);
  sprite.renderOrder = 12;
  return { sprite, tex, mat };
}

function createDistantStarfield(starTex) {
  const rng = createRng(2018);
  const count = 2400;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const r = 900 + rng() * 900;
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph);
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    const rgb = blackbodyKelvinToLinearRGB(3600 + rng() * 9000);
    const lum = 0.25 + 0.65 * Math.pow(rng(), 2.2);
    col[i * 3] = rgb[0] * lum;
    col[i * 3 + 1] = rgb[1] * lum;
    col[i * 3 + 2] = rgb[2] * lum;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size: 4.5,
    map: starTex,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return { points: new THREE.Points(geo, mat), geo, mat };
}

function buildGalaxyPathLine(galaxyId, outcome, colorHex, opacity = 0.32) {
  const pts = [];
  const samples = 80;
  for (let i = 0; i <= samples; i += 1) {
    const t = (i / samples) * MAX_COSMIC_DELTA_YEARS;
    const st = getGalaxyStateAtEpoch(galaxyId, t, outcome);
    pts.push(
      new THREE.Vector3(
        st.posScene[0] * LG_SCALE - BARY_X,
        st.posScene[1] * LG_SCALE - BARY_Y,
        st.posScene[2] * LG_SCALE - BARY_Z
      )
    );
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const smoothPts = curve.getPoints(120);
  const geo = new THREE.BufferGeometry().setFromPoints(smoothPts);
  const mat = new THREE.LineDashedMaterial({
    color: colorHex,
    dashSize: 3.5,
    gapSize: 2.5,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const line = new THREE.Line(geo, mat);
  line.computeLineDistances();
  return { line, geo, mat, baseOpacity: opacity };
}

// === MAIN ENGINE FACTORY ===
export function createCosmicHistoryEngine(container) {
  const width = Math.max(1, container.clientWidth || window.innerWidth);
  const height = Math.max(1, container.clientHeight || window.innerHeight);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x02040a);

  const camera = new THREE.PerspectiveCamera(46, width / height, 0.5, 6000);
  camera.position.set(16, 138, 225);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.screenSpacePanning = true;
  controls.zoomToCursor = true;
  controls.minDistance = 24;
  controls.maxDistance = 950;
  controls.target.set(0, 0, 0);

  let userInteractedAt = -999;
  const onControlsStart = () => {
    userInteractedAt = performance.now();
  };
  controls.addEventListener("start", onControlsStart);

  // Shared textures
  const starTex = createCircularStarPointTexture();
  const warmGlowTex = createSoftGlowTexture([1.0, 0.95, 0.85], [0.85, 0.62, 0.35]);
  const coolGlowTex = createSoftGlowTexture([0.92, 0.97, 1.0], [0.42, 0.68, 1.0]);

  const disposables = {
    geometries: [],
    materials: [],
    textures: [starTex, warmGlowTex, coolGlowTex],
  };

  // --- Stage 1: Full-viewport early medium + enveloping CMB sky sphere ---
  const earlyQuad = createEarlyMediumQuad();
  earlyQuad.mat.uniforms.uAspect.value = width / height;
  scene.add(earlyQuad.mesh);
  disposables.geometries.push(earlyQuad.geo);
  disposables.materials.push(earlyQuad.mat);

  const cmbSky = createCmbSkySphere();
  scene.add(cmbSky.mesh);
  disposables.geometries.push(cmbSky.geo);
  disposables.materials.push(cmbSky.mat);

  // Distant starfield (appears after Dark Ages)
  const distantStars = createDistantStarfield(starTex);
  scene.add(distantStars.points);
  disposables.geometries.push(distantStars.geo);
  disposables.materials.push(distantStars.mat);

  // --- Stage 1.5 / 2: Cosmic Web + Proto-Galaxies + GSE Accretion ---
  const cosmicWeb = createCosmicWebStage(starTex);
  scene.add(cosmicWeb.group);
  disposables.geometries.push(...cosmicWeb.geometries);
  disposables.materials.push(...cosmicWeb.materials);

  // --- Stage 2 / 3: Local Group & External Hubble-Flow Galaxies ---
  const localGroup = new THREE.Group();
  scene.add(localGroup);

  const milkyWay = createSpiralGalaxyMesh({
    starCount: 6200,
    radius: 22,
    arms: 2,
    twist: 3.1,
    bulgeRatio: 0.24,
    thickness: 1.4,
    seed: 101,
    starTex,
    glowTex: warmGlowTex,
  });
  milkyWay.group.rotation.set(0.18, 0.2, 0.12);
  localGroup.add(milkyWay.group);
  disposables.geometries.push(...milkyWay.geometries);
  disposables.materials.push(...milkyWay.materials);

  // Quiet golden Sol marker blip in Milky Way Orion Arm (appears ~9.2 Gyr)
  const solMat = new THREE.SpriteMaterial({
    map: warmGlowTex,
    color: new THREE.Color(0xffe7a8),
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const solBlip = new THREE.Sprite(solMat);
  solBlip.position.set(8.6, 0.3, 3.2);
  solBlip.scale.set(4.8, 4.8, 1);
  milkyWay.group.add(solBlip);
  disposables.materials.push(solMat);

  const andromeda = createSpiralGalaxyMesh({
    starCount: 6600,
    radius: 27,
    arms: 2,
    twist: 3.5,
    bulgeRatio: 0.27,
    thickness: 1.7,
    warmBias: 0.12,
    seed: 202,
    starTex,
    glowTex: warmGlowTex,
  });
  andromeda.group.rotation.set(0.95, 0.45, -0.35);
  localGroup.add(andromeda.group);
  disposables.geometries.push(...andromeda.geometries);
  disposables.materials.push(...andromeda.materials);

  const triangulum = createSpiralGalaxyMesh({
    starCount: 1600,
    radius: 10,
    arms: 2,
    twist: 2.5,
    bulgeRatio: 0.18,
    thickness: 1.0,
    seed: 303,
    starTex,
    glowTex: coolGlowTex,
  });
  triangulum.group.rotation.set(0.55, -0.4, 0.25);
  localGroup.add(triangulum.group);
  disposables.geometries.push(...triangulum.geometries);
  disposables.materials.push(...triangulum.materials);

  const lmc = createSpiralGalaxyMesh({
    starCount: 900,
    radius: 6.2,
    arms: 1,
    twist: 1.4,
    bulgeRatio: 0.35,
    thickness: 1.3,
    seed: 404,
    starTex,
    glowTex: coolGlowTex,
  });
  localGroup.add(lmc.group);
  disposables.geometries.push(...lmc.geometries);
  disposables.materials.push(...lmc.materials);

  const smc = createSpiralGalaxyMesh({
    starCount: 550,
    radius: 4.0,
    arms: 1,
    twist: 1.1,
    bulgeRatio: 0.45,
    thickness: 1.1,
    seed: 505,
    starTex,
    glowTex: coolGlowTex,
  });
  localGroup.add(smc.group);
  disposables.geometries.push(...smc.geometries);
  disposables.materials.push(...smc.materials);

  const remnant = createEllipticalRemnant(starTex, warmGlowTex);
  localGroup.add(remnant.group);
  disposables.geometries.push(...remnant.geometries);
  disposables.materials.push(...remnant.materials);

  // External Hubble-flow galaxies (Centaurus A, M51, M104, M87)
  const externalDisplayIds = ["centaurus-a", "whirlpool-galaxy", "sombrero-galaxy", "m87-star"];
  const externalNodes = [];
  for (let i = 0; i < externalDisplayIds.length; i += 1) {
    const id = externalDisplayIds[i];
    const spec = EXTERNAL_GALAXY_SPECS[id];
    const spriteMat = new THREE.SpriteMaterial({
      map: i % 2 === 0 ? warmGlowTex : coolGlowTex,
      color: new THREE.Color(i === 3 ? 0xf5d6a6 : 0xcce0ff),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sprite = new THREE.Sprite(spriteMat);
    const sz = id === "m87-star" ? 18 : 13;
    sprite.scale.set(sz, sz, 1);
    localGroup.add(sprite);
    disposables.materials.push(spriteMat);

    const lbl = createTextLabelSprite(spec?.name || id, "#94a3b8");
    localGroup.add(lbl.sprite);
    disposables.textures.push(lbl.tex);
    disposables.materials.push(lbl.mat);

    const trail = buildGalaxyPathLine(id, "merger", 0x64748b, 0.2);
    localGroup.add(trail.line);
    disposables.geometries.push(trail.geo);
    disposables.materials.push(trail.mat);

    externalNodes.push({ id, sprite, spriteMat, lbl, trail });
  }

  // Labels for primary Local Group galaxies
  const mwLabel = createTextLabelSprite("Milky Way", "#e2e8f0");
  const m31Label = createTextLabelSprite("Andromeda (M31)", "#fde68a");
  const m33Label = createTextLabelSprite("M33", "#93c5fd");
  const lmcLabel = createTextLabelSprite("LMC / SMC", "#94a3b8");
  const remnantLabel = createTextLabelSprite("Milkomeda Remnant", "#fcd34d");
  for (const l of [mwLabel, m31Label, m33Label, lmcLabel, remnantLabel]) {
    localGroup.add(l.sprite);
    disposables.textures.push(l.tex);
    disposables.materials.push(l.mat);
  }

  // Prebuilt Merger vs Fly-by M31 & MW trajectory curves (zero per-frame geometry rebuilds)
  const pathsMerger = [
    buildGalaxyPathLine("andromeda", "merger", 0xf59e0b, 0.38),
    buildGalaxyPathLine("milky-way", "merger", 0x38bdf8, 0.28),
    buildGalaxyPathLine("lmc", "merger", 0x94a3b8, 0.22),
  ];
  const pathsFlyby = [
    buildGalaxyPathLine("andromeda", "flyby", 0x38bdf8, 0.38),
    buildGalaxyPathLine("milky-way", "flyby", 0x94a3b8, 0.28),
    buildGalaxyPathLine("lmc", "flyby", 0x94a3b8, 0.22),
  ];
  for (const p of [...pathsMerger, ...pathsFlyby]) {
    localGroup.add(p.line);
    disposables.geometries.push(p.geo);
    disposables.materials.push(p.mat);
  }

  // Pre-allocated scratch buffers (ZERO per-frame allocations in rAF loop)
  const scratchMw = { sx: 0, sy: 0, sz: 0, opacity: 1, mergedFraction: 0, active: true };
  const scratchM31 = { sx: 0, sy: 0, sz: 0, opacity: 1, mergedFraction: 0, active: true };
  const scratchM33 = { sx: 0, sy: 0, sz: 0, opacity: 1, mergedFraction: 0, active: true };
  const scratchLmc = { sx: 0, sy: 0, sz: 0, opacity: 1, mergedFraction: 0, active: true };
  const scratchSmc = { sx: 0, sy: 0, sz: 0, opacity: 1, mergedFraction: 0, active: true };
  const scratchExt = { sx: 0, sy: 0, sz: 0, opacity: 1, mergedFraction: 0, active: true };
  const desiredCamPos = new THREE.Vector3(16, 138, 225);
  const desiredTarget = new THREE.Vector3(0, 0, 0);

  let currentSlider = 0;
  let currentOutcome = "merger";
  let lastStage = "";
  let camTransitionUntil = 0;

  function applyStateToScene(s, outcome, elapsedSec) {
    const state = getCosmicHistoryState(s, outcome);

    // 1. Stage 1 Full-Viewport Early Medium (Inflation -> BBN -> Recombination)
    const wInf = 1.0 - smoothstep(0.06, 0.11, s);
    const wBbn = smoothstep(0.06, 0.10, s) * (1.0 - smoothstep(0.14, 0.19, s));
    const wRec = smoothstep(0.14, 0.19, s) * (1.0 - smoothstep(0.24, 0.30, s));
    const clearing = smoothstep(0.20, 0.29, s);

    earlyQuad.mat.uniforms.uTime.value = elapsedSec;
    earlyQuad.mat.uniforms.uInflationWeight.value = wInf;
    earlyQuad.mat.uniforms.uBbnWeight.value = wBbn;
    earlyQuad.mat.uniforms.uRecombWeight.value = wRec;
    earlyQuad.mat.uniforms.uClearing.value = clearing;
    earlyQuad.mat.uniforms.uMetricScale.value = s * 10.0;
    earlyQuad.mesh.visible = wInf + wBbn + wRec > 0.002 && clearing < 0.998;

    // 2. Enveloping 360° CMB Sky Sphere (peaking at Recombination, cooling into Dark Ages)
    const cmbOp = smoothstep(0.18, 0.23, s) * (1.0 - smoothstep(0.29, 0.40, s));
    cmbSky.mat.uniforms.uOpacity.value = cmbOp;
    cmbSky.mat.uniforms.uCoolShift.value = smoothstep(0.25, 0.38, s);
    cmbSky.mat.uniforms.uTime.value = elapsedSec;
    cmbSky.mesh.visible = cmbOp > 0.002;

    // 3. Distant Background Starfield (emerges after Cosmic Dawn)
    const starOp = smoothstep(0.37, 0.52, s) * 0.82;
    distantStars.mat.opacity = starOp;
    distantStars.points.visible = starOp > 0.002;

    // 4. Cosmic Web + Protogalaxies + GSE Accretion (Dark Ages -> Cosmic Dawn -> Cosmic Noon)
    const dmOp = smoothstep(0.29, 0.38, s) * (1.0 - smoothstep(0.57, 0.70, s)) * 0.38;
    const pgOp = smoothstep(0.38, 0.46, s) * (1.0 - smoothstep(0.58, 0.70, s)) * 0.85;
    const gseOp = smoothstep(0.51, 0.56, s) * (1.0 - smoothstep(0.60, 0.66, s)) * 0.65;
    cosmicWeb.dmMat.opacity = dmOp;
    cosmicWeb.pgMat.opacity = pgOp;
    cosmicWeb.gseMat.opacity = gseOp;
    cosmicWeb.group.visible = dmOp + pgOp + gseOp > 0.002;

    // Gentle cosmological expansion scale across Stage 1.5 -> 2
    const webScale = 0.62 + smoothstep(0.30, 0.70, s) * 0.72;
    cosmicWeb.group.scale.setScalar(webScale);
    cosmicWeb.group.rotation.y = elapsedSec * 0.015;
    cosmicWeb.gsePoints.rotation.y = elapsedSec * 0.14;

    // 5. Stage 2 -> 3 Local Group & Proto-Milky Way Condensation
    const mwFadeIn = smoothstep(0.50, 0.64, s);
    const lgFadeIn = smoothstep(0.66, 0.72, s);
    const futureYears = state.deltaFutureYears;

    localGroup.visible = mwFadeIn > 0.002;

    if (localGroup.visible) {
      evalGalaxySceneInto("milky-way", futureYears, outcome, scratchMw);
      evalGalaxySceneInto("andromeda", futureYears, outcome, scratchM31);
      evalGalaxySceneInto("triangulum", futureYears, outcome, scratchM33);
      evalGalaxySceneInto("lmc", futureYears, outcome, scratchLmc);
      evalGalaxySceneInto("smc", futureYears, outcome, scratchSmc);

      // Blend Milky Way from center (Stage 2 proto-MW) into its Local Group position as Stage 3 enters
      const mwX = (scratchMw.sx * LG_SCALE - BARY_X) * lgFadeIn;
      const mwY = (scratchMw.sy * LG_SCALE - BARY_Y) * lgFadeIn;
      const mwZ = (scratchMw.sz * LG_SCALE - BARY_Z) * lgFadeIn;

      const m31X = scratchM31.sx * LG_SCALE - BARY_X;
      const m31Y = scratchM31.sy * LG_SCALE - BARY_Y;
      const m31Z = scratchM31.sz * LG_SCALE - BARY_Z;

      const m33X = scratchM33.sx * LG_SCALE - BARY_X;
      const m33Y = scratchM33.sy * LG_SCALE - BARY_Y;
      const m33Z = scratchM33.sz * LG_SCALE - BARY_Z;

      const lmcX = scratchLmc.sx * LG_SCALE - BARY_X;
      const lmcY = scratchLmc.sy * LG_SCALE - BARY_Y;
      const lmcZ = scratchLmc.sz * LG_SCALE - BARY_Z;

      const smcX = scratchSmc.sx * LG_SCALE - BARY_X;
      const smcY = scratchSmc.sy * LG_SCALE - BARY_Y;
      const smcZ = scratchSmc.sz * LG_SCALE - BARY_Z;

      const mergerBlend = outcome === "merger" ? state.m31MergerBlend : 0;
      const diskSurvival = 1.0 - mergerBlend * 0.82;

      // Milky Way grows from proto-disk (0.65x) at Cosmic Noon to full spiral by Solar System / Today
      const mwGrowth = 0.62 + 0.38 * smoothstep(0.52, 0.68, s);
      milkyWay.group.position.set(mwX, mwY, mwZ);
      milkyWay.group.scale.setScalar(mwGrowth);
      milkyWay.group.rotation.y = 0.2 + elapsedSec * 0.045;
      milkyWay.mat.opacity = mwFadeIn * 0.92 * diskSurvival;
      milkyWay.coreMat.opacity = mwFadeIn * 0.62 * diskSurvival;

      // Sol marker lights up gently at ~9.2 Gyr (s ~ 0.64-0.76)
      const solOp = smoothstep(0.61, 0.65, s) * (1.0 - smoothstep(0.75, 0.82, s)) * 0.9;
      solMat.opacity = solOp;
      solBlip.visible = solOp > 0.01;

      // Andromeda (M31)
      andromeda.group.position.set(m31X, m31Y, m31Z);
      andromeda.group.rotation.y = 0.45 - elapsedSec * 0.038;
      andromeda.mat.opacity = lgFadeIn * 0.92 * diskSurvival;
      andromeda.coreMat.opacity = lgFadeIn * 0.65 * diskSurvival;
      andromeda.group.visible = lgFadeIn * diskSurvival > 0.01;

      // Triangulum (M33)
      triangulum.group.position.set(m33X, m33Y, m33Z);
      triangulum.group.rotation.y = -0.4 + elapsedSec * 0.06;
      triangulum.mat.opacity = lgFadeIn * 0.85;
      triangulum.coreMat.opacity = lgFadeIn * 0.48;
      triangulum.group.visible = lgFadeIn > 0.01;

      // LMC & SMC (sink and fade into MW halo by +2.5 Gyr)
      lmc.group.position.set(lmcX, lmcY, lmcZ);
      lmc.mat.opacity = lgFadeIn * scratchLmc.opacity * 0.85;
      lmc.coreMat.opacity = lgFadeIn * scratchLmc.opacity * 0.45;
      lmc.group.visible = lmc.mat.opacity > 0.01;

      smc.group.position.set(smcX, smcY, smcZ);
      smc.mat.opacity = lgFadeIn * scratchSmc.opacity * 0.8;
      smc.coreMat.opacity = lgFadeIn * scratchSmc.opacity * 0.4;
      smc.group.visible = smc.mat.opacity > 0.01;

      // Milkomeda Elliptical Remnant (Merger outcome near +7.6 Gyr)
      remnant.group.position.set(
        (mwX + m31X) * 0.5,
        (mwY + m31Y) * 0.5,
        (mwZ + m31Z) * 0.5
      );
      remnant.group.rotation.y = elapsedSec * 0.015;
      remnant.mat.opacity = lgFadeIn * mergerBlend * 0.94;
      remnant.coreMat.opacity = lgFadeIn * mergerBlend * 0.72;
      remnant.group.visible = remnant.mat.opacity > 0.01;

      // Labels
      const lblOp = smoothstep(0.69, 0.73, s);
      mwLabel.sprite.position.set(mwX, mwY + 18, mwZ);
      mwLabel.mat.opacity = lblOp * (1 - mergerBlend * 0.9) * 0.88;
      mwLabel.sprite.visible = mwLabel.mat.opacity > 0.02;

      m31Label.sprite.position.set(m31X, m31Y + 23, m31Z);
      m31Label.mat.opacity = lblOp * (1 - mergerBlend * 0.9) * 0.9;
      m31Label.sprite.visible = m31Label.mat.opacity > 0.02;

      m33Label.sprite.position.set(m33X, m33Y + 11, m33Z);
      m33Label.mat.opacity = lblOp * 0.65;
      m33Label.sprite.visible = m33Label.mat.opacity > 0.02;

      lmcLabel.sprite.position.set(lmcX, lmcY - 10, lmcZ);
      lmcLabel.mat.opacity = lblOp * scratchLmc.opacity * 0.65;
      lmcLabel.sprite.visible = lmcLabel.mat.opacity > 0.02;

      remnantLabel.sprite.position.set(
        remnant.group.position.x,
        remnant.group.position.y + 28,
        remnant.group.position.z
      );
      remnantLabel.mat.opacity = lblOp * smoothstep(0.45, 0.8, mergerBlend) * 0.95;
      remnantLabel.sprite.visible = remnantLabel.mat.opacity > 0.02;

      // Trajectory tracks (Merger vs Fly-by prebuilt lines)
      const trackFade = smoothstep(0.70, 0.74, s);
      const isFlyby = outcome === "flyby";
      for (let i = 0; i < pathsMerger.length; i += 1) {
        pathsMerger[i].line.visible = !isFlyby && trackFade > 0.02;
        pathsMerger[i].mat.opacity = pathsMerger[i].baseOpacity * trackFade;
      }
      for (let i = 0; i < pathsFlyby.length; i += 1) {
        pathsFlyby[i].line.visible = isFlyby && trackFade > 0.02;
        pathsFlyby[i].mat.opacity = pathsFlyby[i].baseOpacity * trackFade;
      }

      // External Hubble-Flow Galaxies (Centaurus A, M51, M104, M87)
      for (let i = 0; i < externalNodes.length; i += 1) {
        const node = externalNodes[i];
        evalGalaxySceneInto(node.id, futureYears, outcome, scratchExt);
        const ex = scratchExt.sx * LG_SCALE - BARY_X;
        const ey = scratchExt.sy * LG_SCALE - BARY_Y;
        const ez = scratchExt.sz * LG_SCALE - BARY_Z;
        node.sprite.position.set(ex, ey, ez);
        node.spriteMat.opacity = lgFadeIn * 0.78;
        node.sprite.visible = lgFadeIn > 0.02;

        node.lbl.sprite.position.set(ex, ey + 13, ez);
        node.lbl.mat.opacity = lblOp * 0.62;
        node.lbl.sprite.visible = node.lbl.mat.opacity > 0.02;

        node.trail.line.visible = trackFade > 0.02;
        node.trail.mat.opacity = node.trail.baseOpacity * trackFade;
      }
    }

    // Gentle automatic framing when switching between major visual stages (never fights user drag)
    if (state.stage !== lastStage) {
      lastStage = state.stage;
      if (state.stage === "early-shader") {
        desiredCamPos.set(0, 45, 195);
        desiredTarget.set(0, 0, 0);
      } else if (state.stage === "cosmic-web") {
        desiredCamPos.set(22, 68, 155);
        desiredTarget.set(0, 0, 0);
      } else {
        desiredCamPos.set(20, 145, 240);
        desiredTarget.set(0, 0, 0);
      }
      if (performance.now() - userInteractedAt > 2500) {
        camTransitionUntil = performance.now() + 1400;
      }
    }
  }

  let rafId = 0;
  let disposed = false;
  const startTime = performance.now();

  function animate(now) {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);
    const elapsedSec = (now - startTime) * 0.001;

    applyStateToScene(currentSlider, currentOutcome, elapsedSec);

    if (now < camTransitionUntil && now - userInteractedAt > 1200) {
      camera.position.lerp(desiredCamPos, 0.045);
      controls.target.lerp(desiredTarget, 0.06);
    }

    controls.update();
    renderer.render(scene, camera);
  }

  rafId = requestAnimationFrame(animate);

  function onResize() {
    if (disposed) return;
    const w = Math.max(1, container.clientWidth || window.innerWidth);
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    earlyQuad.mat.uniforms.uAspect.value = w / h;
  }

  const ro = new ResizeObserver(onResize);
  ro.observe(container);

  return {
    setState(sliderValue, outcome) {
      currentSlider = clamp01(Number(sliderValue) || 0);
      currentOutcome = outcome === "flyby" ? "flyby" : "merger";
    },
    resetCamera() {
      userInteractedAt = -999;
      if (currentSlider >= TODAY_SLIDER_VALUE - 0.04) {
        desiredCamPos.set(20, 145, 240);
      } else if (currentSlider >= 0.5) {
        desiredCamPos.set(22, 68, 155);
      } else {
        desiredCamPos.set(0, 45, 195);
      }
      desiredTarget.set(0, 0, 0);
      camTransitionUntil = performance.now() + 1200;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener("start", onControlsStart);
      controls.dispose();
      for (const g of disposables.geometries) g.dispose();
      for (const m of disposables.materials) m.dispose();
      for (const t of disposables.textures) t.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
