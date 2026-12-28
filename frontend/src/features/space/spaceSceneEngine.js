import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { propagate } from "satellite.js";
import {
  ACTIVE_COMETS,
  ACTIVE_MISSIONS,
  AU_KM,
  BODY_BY_ID,
  CELESTIAL_BODIES,
  COMET_BY_ID,
  EARTH_RADIUS_KM,
  LD_KM,
  METEOR_SHOWERS,
  METEOR_SHOWER_BY_ID,
  MISSION_BY_ID,
  auToSceneRadius,
  computeCometPhysicalStateAtDate,
  computeCometTrueAnomalyAtDate,
  computeMissionPosition,
  computeSolarSystemPositions,
  earthAltitudeKmToSceneRadius,
  getHighlightedShowerId,
  isSpacecraftLaunchedAt,
  propagateEarthSatellitesInPlace,
  updateSolarSystemPositionsInPlace,
} from "./spaceCatalog.js";
import {
  SOLAR_SYSTEM_ELEMENTS,
  TWO_PI,
  dateToJulianDate,
  getLiveJD,
  julianDateToDate,
  sampleKeplerOrbitCurve,
} from "../../utils/keplerOrbit.js";
import { buildMissionReplayPlan } from "../../physics/missionTrajectoryEngine.js";
import {
  SPACE_TEXTURE_URLS,
  createAtmosphericRimMaterial,
  createCircularStarTexture,
  createCometObject,
  createDeformedAsteroidGeometry,
  createEarthCloudsMaterial,
  createEarthSurfaceMaterial,
  createGlowSpriteTexture,
  createHeliosphereEnvelope,
  createKuiperBeltParticleField,
  createOortCloudParticleShell,
  createPhotographicRingMesh,
  createPhotographicSunMaterial,
  createPotatoMoonGeometry,
  createRealMilkyWayBackdrop,
  createSolarCoronaTexture,
  createSolarProminences,
  createSpaceEnvironmentMap,
  createZodiacalGasVeil,
} from "./planetShaders.js";
import { createHabitableZoneRing } from "../outerSpace/outerSpaceShaders.js";
import {
  createDebrisFragmentGeometry,
  createHeroSpacecraftModel,
  createMiniSatelliteGeometry,
} from "./spacecraftModels.js";

const DEG2RAD = Math.PI / 180;
const EARTH_HERO_IDS = new Set(["iss", "tiangong", "hubble"]);

function createRng(seedInit) {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildOrbitLine(points, colorHex, opacity = 0.14) {
  const geo = new THREE.BufferGeometry().setFromPoints(points);
  const mat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  return new THREE.Line(geo, mat);
}

const EARTH_CATEGORY_COLORS = {
  stations: new THREE.Color("#38bdf8"),
  debris: new THREE.Color("#f87171"),
  "gps-ops": new THREE.Color("#fde047"),
  geo: new THREE.Color("#c084fc"),
  weather: new THREE.Color("#34d399"),
  visual: new THREE.Color("#e0f2fe"),
  science: new THREE.Color("#67e8f9"),
  starlink: new THREE.Color("#cbd5e1"),
};

// Fresh revision timestamp per module evaluation so React cleanly disposes & remounts the WebGL scene on HMR edits
export const SPACE_SCENE_ENGINE_REV = Date.now();

/**
 * Create and mount the photorealistic 60fps Three.js Solar System, PBR Spacecraft & Flight Engine.
 */
export function createSpaceSceneEngine(container, callbacks) {
  const {
    onFlightUpdate,
    onSelectObject,
    onEmptyClick,
    onHoverChange,
    onArrival,
    onReplayUpdate,
  } = callbacks;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#000000");

  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);
  // Generous far plane (260000) prevents clipping at outer Kuiper/Oort/Heliosphere distances while keeping close-up precision
  const camera = new THREE.PerspectiveCamera(46, width / height, 0.08, 260000);
  const GLOBAL_MAX_DISTANCE = 28000;

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  // Cap DPR at 1.25 for crisp visuals without 4x retina fragment fill bottlenecks
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.25);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const texLoader = new THREE.TextureLoader();
  const loadPhotoTex = (key, isColor = true) => {
    const url = SPACE_TEXTURE_URLS[key];
    const tex = texLoader.load(url);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = maxAniso;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  };

  // Lightweight procedural space PMREM environment map for gleaming gold Kapton foil & silver hulls
  const envRt = createSpaceEnvironmentMap(renderer);
  scene.environment = envRt.texture;

  // Lightweight HDR render target (samples: 0) + half-res UnrealBloomPass (~6x lower GPU fill, identical crisp look)
  const msaaTarget = new THREE.WebGLRenderTarget(
    Math.max(1, Math.round(width * pixelRatio)),
    Math.max(1, Math.round(height * pixelRatio)),
    {
      type: THREE.HalfFloatType,
      samples: 0,
    }
  );
  const composer = new EffectComposer(renderer, msaaTarget);
  composer.setPixelRatio(pixelRatio);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2))),
    0.34, // restrained tight optical glow
    0.48, // crisp radius
    1.08  // strict HDR threshold: only solar corona & trajectory cores bloom, zero planet wash
  );
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  // Dramatic NASA-style solar illumination: strong Sun PointLight + ultra-low 0.045 ambient for crisp crescent terminators
  const sunLight = new THREE.PointLight("#fff8eb", 3.85, 0, 0);
  sunLight.position.set(0, 0, 0);
  scene.add(sunLight);
  scene.add(new THREE.AmbientLight("#4c648e", 0.045));

  const circularPointTex = createCircularStarTexture();

  // === 1. REAL PHOTOGRAPHIC MILKY WAY SKYBOX (milky_way.jpg on inverted radius-60000 sphere) ===
  const milkyWayTex = loadPhotoTex("milky_way", true);
  const backdropGroup = createRealMilkyWayBackdrop(milkyWayTex, circularPointTex);
  scene.add(backdropGroup);

  // === 2. DEFORMED 3D ROCKY ASTEROID BELT, KUIPER BELT & ACTIVE COMETS ===
  const asteroidBeltsGroup = new THREE.Group();
  scene.add(asteroidBeltsGroup);
  const rockGeo = createDeformedAsteroidGeometry();

  function buildInstancedRockyBelt(
    count,
    minAu,
    maxAu,
    ySpread,
    baseColorHex,
    minScale,
    maxScale,
    seedVal
  ) {
    const rng = createRng(seedVal);
    const mat = new THREE.MeshStandardMaterial({
      color: baseColorHex,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.08,
    });
    const inst = new THREE.InstancedMesh(rockGeo, mat, count);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i += 1) {
      const au = minAu + rng() * (maxAu - minAu);
      const r = auToSceneRadius(au);
      const ang = rng() * Math.PI * 2;
      const y = (rng() - 0.5) * ySpread;
      dummy.position.set(Math.cos(ang) * r, y, -Math.sin(ang) * r);
      dummy.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
      const sc = minScale + rng() * (maxScale - minScale);
      dummy.scale.set(
        sc,
        sc * (0.65 + rng() * 0.5),
        sc * (0.7 + rng() * 0.5)
      );
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    return inst;
  }

  const mainBeltMesh = buildInstancedRockyBelt(
    550,
    2.15,
    3.35,
    18,
    "#8e857a",
    0.6,
    1.85,
    55101
  );
  const kuiperBeltMesh = buildInstancedRockyBelt(
    420,
    31.5,
    48.0,
    58,
    "#96afc8",
    0.95,
    2.55,
    77213
  );
  asteroidBeltsGroup.add(mainBeltMesh);
  asteroidBeltsGroup.add(kuiperBeltMesh);

  // Fine sunlit warm gold-amber cosmic dust band weaving through the Main Asteroid Belt (NatGeo wide-angle feel)
  const mainBeltDustPoints = (() => {
    const rng = createRng(88421);
    const dustCount = 1400;
    const pos = new Float32Array(dustCount * 3);
    const col = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i += 1) {
      const au = 2.05 + rng() * 1.4;
      const r = auToSceneRadius(au);
      const ang = rng() * Math.PI * 2;
      const y = (rng() + rng() - 1) * 14;
      pos[i * 3] = Math.cos(ang) * r;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = -Math.sin(ang) * r;
      const warm = 0.55 + rng() * 0.45;
      col[i * 3] = 0.9 * warm;
      col[i * 3 + 1] = 0.77 * warm;
      col[i * 3 + 2] = 0.56 * warm;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      map: circularPointTex,
      size: 2.6,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return new THREE.Points(geo, mat);
  })();
  asteroidBeltsGroup.add(mainBeltDustPoints);

  // Visible Outer Kuiper Belt (8,600+ pale icy blue-grey particles spanning past Neptune, Pluto & Eris)
  const kuiperBeltParticles = createKuiperBeltParticleField(
    circularPointTex,
    auToSceneRadius
  );
  asteroidBeltsGroup.add(kuiperBeltParticles);

  // Expansive 3D Spherical Oort Cloud shell (6,000 ultra-fine icy particles enveloping the outer Solar System)
  const oortCloudParticles = createOortCloudParticleShell(circularPointTex);
  asteroidBeltsGroup.add(oortCloudParticles);

  // Subtle volumetric ecliptic zodiacal dust & interplanetary gas veil + outer Heliosphere / Heliopause cavity
  const zodiacalGasVeil = createZodiacalGasVeil();
  asteroidBeltsGroup.add(zodiacalGasVeil.group);

  const heliosphereEnvelope = createHeliosphereEnvelope();
  asteroidBeltsGroup.add(heliosphereEnvelope.mesh);

  // Solar System Kopparapu (2014) Habitable Zone ("Green Belt") for Sol (1.0 L_sun, 5778 K):
  // Optimistic: 0.75 – 1.77 AU (Recent Venus -> Early Mars) | Conservative Core: 0.95 – 1.68 AU (Runaway -> Max Greenhouse)
  const solarHabitableZoneRing = createHabitableZoneRing(
    auToSceneRadius(0.75),
    auToSceneRadius(0.95),
    auToSceneRadius(1.68),
    auToSceneRadius(1.77)
  );
  solarHabitableZoneRing.visible = true;
  scene.add(solarHabitableZoneRing);

  // Photorealistic volumetric solar-system comets (soft coma + dual volumetric particle tails + invisible hit-spheres)
  const comets = ACTIVE_COMETS.map((cfg, idx) => {
    const obj = createCometObject(
      cfg.id,
      cfg.name,
      auToSceneRadius(cfg.semiMajorAu),
      cfg.eccentricity,
      cfg.inclinationDeg,
      cfg.raanDeg,
      cfg.phase0,
      cfg.periodSec,
      idx + 1
    );
    obj.semiMajorAu = cfg.semiMajorAu;
    obj.orbitalVelocityKms = cfg.orbitalVelocityKms;
    scene.add(obj.group);
    return obj;
  });
  const cometById = new Map(comets.map((c) => [c.id, c]));

  // === 3. BOILING SUN, MULTI-LAYER EARTH, BUMP-MAPPED PLANETS & HAIRLINE ORBITS ===
  const bodyMeshes = new Map();
  const bodyGroups = new Map();
  const planetOrbitLines = [];
  const moonOrbitLines = [];
  const planetOrbitGroup = new THREE.Group();
  scene.add(planetOrbitGroup);

  let sunShaderMat = null;
  let sunStarburstSprite = null;
  let earthCloudsMesh = null;
  const ringUniformTargets = [];

  // True 1x LIVE real-time UTC planetary clock on initial load (zero drift, visibilitychange resynced)
  const LIVE_DAYS_PER_SEC = 1 / 86400;
  let isLiveClock = true;
  let orbitPlaying = true;
  let timeScaleDaysPerSec = LIVE_DAYS_PER_SEC;
  let simJD = getLiveJD();
  let simJdTarget = null;
  let simulationDate = julianDateToDate(simJD);
  let bodyPositions = computeSolarSystemPositions(simJD);

  // GPU shader for directional depth-cued elliptical orbits (zero per-frame geometry rebuilds!)
  const ORBIT_TRAIL_VERT = `
    attribute float aNu;
    varying float vNu;
    void main() {
      vNu = aNu;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;
  const ORBIT_TRAIL_FRAG = `
    uniform float uPlanetNu;
    uniform float uOpacity;
    uniform vec3 uBaseColor;
    uniform vec3 uTrailColor;
    varying float vNu;
    void main() {
      float behind = mod(uPlanetNu - vNu + 6.2831853, 6.2831853) / 6.2831853;
      float cue = 0.28 + 0.72 * pow(1.0 - behind, 2.2);
      vec3 col = mix(uBaseColor, uTrailColor, pow(1.0 - behind, 3.0)) * cue;
      gl_FragColor = vec4(col, uOpacity);
    }
  `;

  for (const body of CELESTIAL_BODIES) {
    const group = new THREE.Group();
    const pos = bodyPositions.get(body.id)?.scene || [0, 0, 0];
    group.position.set(pos[0], pos[1], pos[2]);
    scene.add(group);
    bodyGroups.set(body.id, group);

      const segs =
      body.id === "earth" ||
      body.id === "sun" ||
      body.id === "jupiter" ||
      body.id === "saturn" ||
      body.id === "mars" ||
      body.id === "moon"
        ? 64
        : 56;

    // Irregular potato-shaped geometry for Phobos, Deimos & small dwarf-planet moons; triaxial Haumea
    let geo;
    if (body.id === "phobos") {
      geo = createPotatoMoonGeometry(body.sceneRadius, 1.3);
    } else if (body.id === "deimos") {
      geo = createPotatoMoonGeometry(body.sceneRadius, 4.7);
    } else if (body.irregular) {
      let seed = 3.1;
      for (let ci = 0; ci < body.id.length; ci += 1) {
        seed += body.id.charCodeAt(ci) * 0.37;
      }
      geo = createPotatoMoonGeometry(body.sceneRadius, seed);
    } else {
      geo = new THREE.SphereGeometry(body.sceneRadius, segs, Math.round(segs * 0.75));
      if (body.id === "haumea") {
        geo.scale(1.42, 0.78, 1.05);
      }
    }

    let mat;

    if (body.id === "sun") {
      const sunTex = loadPhotoTex("sun", true);
      sunShaderMat = createPhotographicSunMaterial(sunTex);
      mat = sunShaderMat;
    } else if (body.id === "earth") {
      const dayMap = loadPhotoTex("earth_day", true);
      const nightMap = loadPhotoTex("earth_night", true);
      const cloudMap = loadPhotoTex("earth_clouds", true);
      mat = createEarthSurfaceMaterial(dayMap, nightMap);

      // Independent slowly rotating real earth_clouds.jpg sphere
      earthCloudsMesh = new THREE.Mesh(
        new THREE.SphereGeometry(body.sceneRadius * 1.012, 64, 48),
        createEarthCloudsMaterial(cloudMap)
      );
      earthCloudsMesh.rotation.z = (body.axialTiltDeg || 0) * DEG2RAD;
      group.add(earthCloudsMesh);

      // Thin Rayleigh-scattering blue Fresnel rim glow
      const atmoMesh = new THREE.Mesh(
        new THREE.SphereGeometry(body.sceneRadius * 1.042, 64, 48),
        createAtmosphericRimMaterial([0.36, 0.72, 1.0], 0.76, 3.4)
      );
      group.add(atmoMesh);
    } else {
      const texKey = SPACE_TEXTURE_URLS[body.id]
        ? body.id
        : body.fallbackTexture || "charon";
      const photoMap = loadPhotoTex(texKey, true);
      const isGasGiant =
        body.id === "jupiter" ||
        body.id === "saturn" ||
        body.id === "venus" ||
        body.id === "uranus" ||
        body.id === "neptune";
      // Linear bump map for physically accurate surface relief without sRGB gamma distortion
      const bumpScale = isGasGiant
        ? 0.0
        : body.id === "mars"
          ? 0.24
          : body.id === "moon" || body.id === "mercury" || body.id === "mimas" || body.id === "phobos"
            ? 0.2
            : 0.15;

      const matOpts = {
        map: photoMap,
        roughness: isGasGiant ? 0.84 : 0.94,
        metalness: 0.0,
        envMapIntensity: 0.04,
      };
      if (bumpScale > 0) {
        const linearBumpMap = loadPhotoTex(texKey, false);
        matOpts.bumpMap = linearBumpMap;
        matOpts.bumpScale = bumpScale;
      }
      mat = new THREE.MeshStandardMaterial(matOpts);

      // Authentic atmospheric Fresnel haze shells on Titan, Venus & Mars
      if (body.id === "titan" || body.id === "venus") {
        const hazeShell = new THREE.Mesh(
          new THREE.SphereGeometry(body.sceneRadius * 1.05, 48, 36),
          createAtmosphericRimMaterial([0.96, 0.72, 0.34], 0.65, 3.0)
        );
        group.add(hazeShell);
      } else if (body.id === "mars") {
        const marsRim = new THREE.Mesh(
          new THREE.SphereGeometry(body.sceneRadius * 1.032, 48, 36),
          createAtmosphericRimMaterial([0.88, 0.44, 0.22], 0.34, 3.6)
        );
        group.add(marsRim);
      }
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.z = (body.axialTiltDeg || 0) * DEG2RAD;
    mesh.userData = { id: body.id, kind: "body" };
    group.add(mesh);
    bodyMeshes.set(body.id, mesh);

    // Real Sun corona halo + subtle photographic starburst spikes + arched prominences
    if (body.id === "sun") {
      sunStarburstSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: createSolarCoronaTexture(),
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          toneMapped: false,
        })
      );
      sunStarburstSprite.scale.set(body.sceneRadius * 6.4, body.sceneRadius * 6.4, 1);
      group.add(sunStarburstSprite);

      const outerCorona = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: createGlowSpriteTexture(
            "rgba(255, 224, 158, 0.26)",
            "rgba(255, 148, 52, 0.09)"
          ),
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        })
      );
      outerCorona.scale.set(body.sceneRadius * 9.8, body.sceneRadius * 9.8, 1);
      group.add(outerCorona);

      group.add(createSolarProminences(body.sceneRadius));
    }

    // Real photographic saturn_ring.png + ultra-delicate tilted Uranus ice rings with planetary shadow casting
    if (body.hasRings) {
      const ringTex = body.id === "saturn" ? loadPhotoTex("saturn_ring", true) : null;
      const ringObj = createPhotographicRingMesh(
        ringTex,
        body.ringInner,
        body.ringOuter,
        body.sceneRadius,
        body.id === "uranus"
      );
      mesh.add(ringObj.mesh);
      ringUniformTargets.push({ bodyId: body.id, material: ringObj.material });
    }

    // Exact 3D inclined elliptical orbital curves sampled from shared `keplerOrbit.js`
    // (guarantees planets glide strictly along their drawn orbits with GPU-driven trailing depth-cue!)
    if (body.category === "planet" && body.orbitAu > 0) {
      const el = SOLAR_SYSTEM_ELEMENTS[body.id];
      if (el) {
        const sampled = sampleKeplerOrbitCurve(el, auToSceneRadius, 180);
        const orbitGeo = new THREE.BufferGeometry();
        orbitGeo.setAttribute("position", new THREE.BufferAttribute(sampled.positions, 3));
        orbitGeo.setAttribute("aNu", new THREE.BufferAttribute(sampled.nuAngles, 1));
        const initNu = bodyPositions.get(body.id)?.nu || 0;
        const orbitMat = new THREE.ShaderMaterial({
          uniforms: {
            uPlanetNu: { value: initNu },
            uOpacity: { value: 0.32 },
            uBaseColor: { value: new THREE.Color("#cbd5e1") },
            uTrailColor: { value: new THREE.Color("#f1f5f9") },
          },
          vertexShader: ORBIT_TRAIL_VERT,
          fragmentShader: ORBIT_TRAIL_FRAG,
          transparent: true,
          depthWrite: false,
        });
        const line = new THREE.Line(orbitGeo, orbitMat);
        line.userData.bodyId = body.id;
        planetOrbitGroup.add(line);
        planetOrbitLines.push(line);
      }
    }

    // Delicate hairline moon orbit rings
    if (body.category === "moons" && body.parentId) {
      const parentGroup = bodyGroups.get(body.parentId);
      if (parentGroup) {
        const r = body.localOrbitSceneRadius;
        const pts = [];
        for (let i = 0; i <= 96; i += 1) {
          const a = (i / 96) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(a) * r, 0, -Math.sin(a) * r));
        }
        const line = buildOrbitLine(pts, "#cbd5e1", 0.16);
        parentGroup.add(line);
        moonOrbitLines.push(line);
      }
    }
  }

  // === 4. DETAILED 3D PBR ACTIVE 2026 PROBES & PLANETARY ORBITERS ===
  const probeMeshes = new Map();
  const probeBeaconSprites = new Map();
  const probePositions = new Map();
  const beaconTex = createGlowSpriteTexture(
    "rgba(255, 255, 255, 0.95)",
    "rgba(125, 211, 252, 0.55)",
    "rgba(125, 211, 252, 0)"
  );

  for (const mission of ACTIVE_MISSIONS) {
    const g = new THREE.Group();
    const model = createHeroSpacecraftModel(mission.id);
    // Clean scale so hero probes look great both in orbit and up close when visited
    const modelScale =
      mission.id === "jwst" || mission.id === "juno" || mission.id === "voyager-1" || mission.id === "voyager-2"
        ? 0.48
        : 0.36;
    model.scale.setScalar(modelScale);
    g.add(model);

    // Subtle distance-scaled locator beacon that fades out on close-up so the real PBR model shines cleanly
    const beaconMat = new THREE.SpriteMaterial({
      map: beaconTex,
      color: mission.color || "#7dd3fc",
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    const beacon = new THREE.Sprite(beaconMat);
    beacon.scale.set(1.25, 1.25, 1);
    g.add(beacon);

    g.userData = { id: mission.id, kind: "mission" };
    scene.add(g);
    probeMeshes.set(mission.id, g);
    probeBeaconSprites.set(mission.id, beacon);
  }

  // === 5. EARTH ORBITAL 3-TIER AUTOMATIC LOD (HERO PBR MODELS + INSTANCED 3D SILHOUETTES + WIDE POINTS) ===
  const earthGroup = bodyGroups.get("earth");
  let earthSatellites = [];
  let earthSatFilterCategory = "all";

  // Tier 1: Real 3D PBR Hero Spacecraft Models in Earth Orbit (Hubble, ISS, Tiangong)
  const earthHeroModels = new Map();
  const earthHeroBeacons = new Map();
  for (const heroId of EARTH_HERO_IDS) {
    const g = new THREE.Group();
    const model = createHeroSpacecraftModel(heroId);
    const heroScale = heroId === "iss" ? 0.28 : heroId === "tiangong" ? 0.25 : 0.28;
    model.scale.setScalar(heroScale);
    g.add(model);

    const bSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: beaconTex,
        color: heroId === "hubble" ? "#fde047" : "#38bdf8",
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    bSprite.scale.set(0.95, 0.95, 1);
    g.add(bSprite);
    g.visible = false;
    earthGroup?.add(g);
    earthHeroModels.set(heroId, g);
    earthHeroBeacons.set(heroId, bSprite);
  }

  // Dynamic close-up PBR model when inspecting/flying to any non-hero Earth satellite
  const dynamicEarthOrbiter = createHeroSpacecraftModel("generic-orbiter");
  dynamicEarthOrbiter.scale.setScalar(0.22);
  dynamicEarthOrbiter.visible = false;
  earthGroup?.add(dynamicEarthOrbiter);

  // Tier 2 (Mid-Range Earth Orbit): Instanced 3D Mini-Satellite Silhouettes & Tumbling Metallic Debris Fragments
  const miniSatGeo = createMiniSatelliteGeometry();
  const debrisGeo = createDebrisFragmentGeometry();
  let earthSatSilhouetteMesh = null;
  let earthDebrisMesh = null;
  let earthSatIndices = [];
  let earthDebrisIndices = [];

  // Tier 3 (Wide / Interplanetary): Lightweight Glowing Points Swarm
  let earthWidePoints = null;
  let earthWidePosAttr = null;

  const satDummy = new THREE.Object3D();
  const satZeroScale = new THREE.Vector3(0, 0, 0);
  const satSilScale = new THREE.Vector3(0.11, 0.11, 0.11);
  const debrisFragScale = new THREE.Vector3(0.095, 0.095, 0.095);

  function disposeEarthCloudMeshes() {
    if (earthSatSilhouetteMesh && earthGroup) {
      earthGroup.remove(earthSatSilhouetteMesh);
      earthSatSilhouetteMesh.material.dispose();
      earthSatSilhouetteMesh = null;
    }
    if (earthDebrisMesh && earthGroup) {
      earthGroup.remove(earthDebrisMesh);
      earthDebrisMesh.material.dispose();
      earthDebrisMesh = null;
    }
    if (earthWidePoints && earthGroup) {
      earthGroup.remove(earthWidePoints);
      earthWidePoints.geometry.dispose();
      earthWidePoints.material.dispose();
      earthWidePoints = null;
      earthWidePosAttr = null;
    }
  }

  function setEarthSatellites(satList) {
    disposeEarthCloudMeshes();
    earthSatellites = Array.isArray(satList) ? satList : [];
    earthSatIndices = [];
    earthDebrisIndices = [];

    if (earthSatellites.length === 0 || !earthGroup) return;

    for (let i = 0; i < earthSatellites.length; i += 1) {
      const s = earthSatellites[i];
      if (EARTH_HERO_IDS.has(s.id)) continue;
      if (s.category === "debris") earthDebrisIndices.push(i);
      else earthSatIndices.push(i);
    }

    // Mid-range 3D mini-satellite instanced mesh (gold/metallic sun-lit silhouettes)
    if (earthSatIndices.length > 0) {
      const satMat = new THREE.MeshStandardMaterial({
        color: "#ffffff",
        metalness: 0.82,
        roughness: 0.3,
        envMapIntensity: 1.4,
      });
      const inst = new THREE.InstancedMesh(miniSatGeo, satMat, earthSatIndices.length);
      inst.frustumCulled = false;
      for (let k = 0; k < earthSatIndices.length; k += 1) {
        const s = earthSatellites[earthSatIndices[k]];
        const col =
          EARTH_CATEGORY_COLORS[s.category] ||
          EARTH_CATEGORY_COLORS[s.group] ||
          EARTH_CATEGORY_COLORS.starlink;
        inst.setColorAt(k, col);
      }
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      earthGroup.add(inst);
      earthSatSilhouetteMesh = inst;
    }

    // Mid-range tumbling metallic space debris fragments
    if (earthDebrisIndices.length > 0) {
      const debMat = new THREE.MeshStandardMaterial({
        color: "#f87171",
        metalness: 0.86,
        roughness: 0.36,
        envMapIntensity: 1.2,
      });
      const inst = new THREE.InstancedMesh(debrisGeo, debMat, earthDebrisIndices.length);
      inst.frustumCulled = false;
      earthGroup.add(inst);
      earthDebrisMesh = inst;
    }

    // Wide-range crisp glowing points (used when camera > 125 units from Earth)
    const ptPositions = new Float32Array(earthSatellites.length * 3);
    const ptColors = new Float32Array(earthSatellites.length * 3);
    for (let i = 0; i < earthSatellites.length; i += 1) {
      const s = earthSatellites[i];
      const col =
        EARTH_CATEGORY_COLORS[s.category] ||
        EARTH_CATEGORY_COLORS[s.group] ||
        EARTH_CATEGORY_COLORS.starlink;
      ptColors[i * 3] = col.r;
      ptColors[i * 3 + 1] = col.g;
      ptColors[i * 3 + 2] = col.b;
    }
    const ptGeo = new THREE.BufferGeometry();
    earthWidePosAttr = new THREE.BufferAttribute(ptPositions, 3);
    ptGeo.setAttribute("position", earthWidePosAttr);
    ptGeo.setAttribute("color", new THREE.BufferAttribute(ptColors, 3));
    const ptMat = new THREE.PointsMaterial({
      map: circularPointTex,
      size: 3.2,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    earthWidePoints = new THREE.Points(ptGeo, ptMat);
    earthWidePoints.frustumCulled = false;
    earthGroup.add(earthWidePoints);

    propagateEarthSatellitesInPlace(earthSatellites, new Date(), 8.5);
    syncEarthSatLod(0, true);
  }

  // Unified main-screen HUD layer toggles (Orbits/Green Belt/Satellites/Debris/Meteors/Belts ON, Labels OFF by default)
  const layerVisibility = {
    orbits: true,
    habitableZone: true,
    labels: false,
    satellites: true,
    debris: true,
    meteors: true,
    belts: true,
  };

  function isLayerAllowedForCategory(category) {
    if (category === "debris") return layerVisibility.debris;
    if (category === "stations" || category === "satellites" || category === "probes") {
      return layerVisibility.satellites;
    }
    if (category === "meteors") return layerVisibility.meteors;
    return true;
  }

  function isCategoryVisible(category, activeFilter) {
    if (!isLayerAllowedForCategory(category)) return false;
    if (activeFilter === "all" || activeFilter === "planets" || activeFilter === "dwarf") {
      return true;
    }
    return category === activeFilter;
  }

  function syncEarthSatLod(timeSec, forceWideUpdate = false) {
    if (earthSatellites.length === 0) return;

    const ep = bodyPositions.get("earth");
    const camToEarth = ep
      ? Math.hypot(
          camera.position.x - ep.scene[0],
          camera.position.y - ep.scene[1],
          camera.position.z - ep.scene[2]
        )
      : 999;

    const useWidePoints = camToEarth >= 125;

    // 1. Update 3D Hero Models (ISS, Tiangong, Hubble)
    const replayHideAllSats = Boolean(activeReplay);
    for (let i = 0; i < earthSatellites.length; i += 1) {
      const s = earthSatellites[i];
      if (!EARTH_HERO_IDS.has(s.id)) continue;
      const g = earthHeroModels.get(s.id);
      if (!g) continue;
      const launched = isSpacecraftLaunchedAt(s, simulationDate);
      const vis =
        !replayHideAllSats &&
        launched &&
        (isCategoryVisible(s.category, earthSatFilterCategory) ||
          s.id === currentFocusId ||
          s.id === selectedId);
      g.visible = vis;
      if (vis) {
        g.position.set(s.localScene[0], s.localScene[1], s.localScene[2]);
        // Orient spacecraft gently relative to Earth nadir while drifting cleanly
        g.lookAt(ep ? ep.scene[0] : 0, ep ? ep.scene[1] : 0, ep ? ep.scene[2] : 0);
        g.rotateY(Math.PI * 0.5);
        const b = earthHeroBeacons.get(s.id);
        if (b) {
          const dist = camera.position.distanceTo(
            tmpTargetVec.set(
              (ep?.scene[0] || 0) + s.localScene[0],
              (ep?.scene[1] || 0) + s.localScene[1],
              (ep?.scene[2] || 0) + s.localScene[2]
            )
          );
          // Fade out locator halo up close so the bare gleaming 3D spacecraft model stands crisp!
          b.material.opacity = THREE.MathUtils.clamp((dist - 2.6) / 6.0, 0, 0.85);
          const sc = THREE.MathUtils.clamp(dist * 0.045, 0.35, 1.35);
          b.scale.set(sc, sc, 1);
        }
      }
    }

    // Dynamic close-up PBR model for any non-hero selected/focused Earth satellite
    const activeNonHeroSat =
      (!EARTH_HERO_IDS.has(currentFocusId) &&
        earthSatellites.find((s) => s.id === currentFocusId)) ||
      (!EARTH_HERO_IDS.has(selectedId) &&
        earthSatellites.find((s) => s.id === selectedId));
    if (
      !replayHideAllSats &&
      activeNonHeroSat &&
      isSpacecraftLaunchedAt(activeNonHeroSat, simulationDate) &&
      activeNonHeroSat.category !== "debris" &&
      camToEarth < 80
    ) {
      dynamicEarthOrbiter.visible = true;
      dynamicEarthOrbiter.position.set(
        activeNonHeroSat.localScene[0],
        activeNonHeroSat.localScene[1],
        activeNonHeroSat.localScene[2]
      );
      dynamicEarthOrbiter.lookAt(ep ? ep.scene[0] : 0, ep ? ep.scene[1] : 0, ep ? ep.scene[2] : 0);
    } else {
      dynamicEarthOrbiter.visible = false;
    }

    // 2. Toggle Mid-Range 3D Silhouettes/Debris vs Wide Lightweight Points
    if (earthSatSilhouetteMesh) earthSatSilhouetteMesh.visible = !replayHideAllSats && !useWidePoints;
    if (earthDebrisMesh) earthDebrisMesh.visible = !replayHideAllSats && !useWidePoints;
    if (earthWidePoints) earthWidePoints.visible = !replayHideAllSats && useWidePoints;

    if (!replayHideAllSats && !useWidePoints) {
      if (earthSatSilhouetteMesh) {
        for (let k = 0; k < earthSatIndices.length; k += 1) {
          const s = earthSatellites[earthSatIndices[k]];
          const show =
            isSpacecraftLaunchedAt(s, simulationDate) &&
            isCategoryVisible(s.category, earthSatFilterCategory) &&
            s.id !== activeNonHeroSat?.id;
          satDummy.position.set(s.localScene[0], s.localScene[1], s.localScene[2]);
          if (!show) {
            satDummy.scale.copy(satZeroScale);
          } else {
            satDummy.rotation.set(0, Math.atan2(s.localScene[0], s.localScene[2]), 0.25);
            satDummy.scale.copy(satSilScale);
          }
          satDummy.updateMatrix();
          earthSatSilhouetteMesh.setMatrixAt(k, satDummy.matrix);
        }
        earthSatSilhouetteMesh.instanceMatrix.needsUpdate = true;
      }

      if (earthDebrisMesh) {
        for (let k = 0; k < earthDebrisIndices.length; k += 1) {
          const s = earthSatellites[earthDebrisIndices[k]];
          const show =
            isSpacecraftLaunchedAt(s, simulationDate) &&
            isCategoryVisible("debris", earthSatFilterCategory);
          satDummy.position.set(s.localScene[0], s.localScene[1], s.localScene[2]);
          if (!show) {
            satDummy.scale.copy(satZeroScale);
          } else {
            // Subtle irregular tumbling of metallic debris fragments
            satDummy.rotation.set(
              timeSec * 0.9 + k * 1.3,
              timeSec * 1.2 + k * 0.7,
              k * 0.5
            );
            satDummy.scale.copy(debrisFragScale);
          }
          satDummy.updateMatrix();
          earthDebrisMesh.setMatrixAt(k, satDummy.matrix);
        }
        earthDebrisMesh.instanceMatrix.needsUpdate = true;
      }
    }

    if (!replayHideAllSats && (useWidePoints || forceWideUpdate) && earthWidePosAttr) {
      const arr = earthWidePosAttr.array;
      for (let i = 0; i < earthSatellites.length; i += 1) {
        const s = earthSatellites[i];
        const show =
          isSpacecraftLaunchedAt(s, simulationDate) &&
          isCategoryVisible(s.category, earthSatFilterCategory);
        if (show) {
          arr[i * 3] = s.localScene[0];
          arr[i * 3 + 1] = s.localScene[1];
          arr[i * 3 + 2] = s.localScene[2];
        } else {
          arr[i * 3] = 999999;
          arr[i * 3 + 1] = 999999;
          arr[i * 3 + 2] = 999999;
        }
      }
      earthWidePosAttr.needsUpdate = true;
    }
  }

  // === 5B. REAL 3D ANNUAL METEOROID STREAMS (GPU-ANIMATED DUSTY PARTICLE RIBBONS) ===
  const meteorStreamsGroup = new THREE.Group();
  scene.add(meteorStreamsGroup);
  const highlightedShowerId = getHighlightedShowerId(new Date());
  const earthOrbitSceneR = auToSceneRadius(1.0);
  const meteorStreamEntries = new Map();

  const METEOR_STREAM_VERT = `
    uniform float uTime;
    uniform float uFlowSpeed;
    uniform float uParamP;
    uniform float uEcc;
    uniform float uNu0;
    uniform float uInc;
    uniform float uNodeLon;
    uniform float uPointScale;
    attribute float aPhase;
    attribute vec3 aSpread;
    attribute float aSize;
    attribute float aBright;
    varying float vBright;

    void main() {
      float theta = mod(aPhase + uTime * uFlowSpeed, 1.0) * 6.2831853;
      float r = uParamP / max(0.22, 1.0 + uEcc * cos(theta + uNu0));
      float lx = r * cos(theta);
      float lz = -r * sin(theta);
      float ty = -lz * sin(uInc);
      float tz = lz * cos(uInc);
      float wx = lx * cos(uNodeLon) + tz * sin(uNodeLon);
      float wz = -lx * sin(uNodeLon) + tz * cos(uNodeLon);

      vec3 worldPos = vec3(wx, ty, wz) + aSpread;
      vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
      vBright = aBright;
      gl_PointSize = clamp(aSize * uPointScale * (340.0 / max(28.0, -mvPos.z)), 1.4, 5.2);
      gl_Position = projectionMatrix * mvPos;
    }
  `;

  const METEOR_STREAM_FRAG = `
    uniform vec3 uColor;
    uniform float uOpacity;
    varying float vBright;

    void main() {
      vec2 uv = gl_PointCoord - vec2(0.5);
      float d = length(uv);
      if (d > 0.5) discard;
      float soft = smoothstep(0.5, 0.05, d);
      float core = smoothstep(0.24, 0.0, d);
      vec3 col = mix(uColor, vec3(1.0, 0.98, 0.92), core * 0.55);
      gl_FragColor = vec4(col, soft * uOpacity * vBright);
    }
  `;

  function evalShowerPoint(cfg, theta) {
    const r = cfg.paramP / Math.max(0.22, 1 + cfg.visEcc * Math.cos(theta + cfg.nu0));
    const lx = r * Math.cos(theta);
    const lz = -r * Math.sin(theta);
    const ty = -lz * Math.sin(cfg.incRad);
    const tz = lz * Math.cos(cfg.incRad);
    const wx = lx * Math.cos(cfg.nodeLonRad) + tz * Math.sin(cfg.nodeLonRad);
    const wz = -lx * Math.sin(cfg.nodeLonRad) + tz * Math.cos(cfg.nodeLonRad);
    return new THREE.Vector3(wx, ty, wz);
  }

  METEOR_SHOWERS.forEach((shower, sIdx) => {
    const isHighlighted = shower.id === highlightedShowerId;
    const nodeLonRad = shower.eclipticLonDeg * DEG2RAD;
    // Preserve authentic inclination sense while keeping retrograde streams cleanly readable in 3D
    const incDegVis =
      shower.inclinationDeg > 90
        ? 180 - Math.min(168, shower.inclinationDeg) + 18
        : Math.min(72, shower.inclinationDeg);
    const incRad = (shower.inclinationDeg > 90 ? -1 : 1) * incDegVis * DEG2RAD;
    const visEcc = Math.min(0.62, Math.max(0.38, shower.eccentricity * 0.72));
    const nu0 = 1.55 + (sIdx % 3) * 0.14;
    const paramP = earthOrbitSceneR * (1 + visEcc * Math.cos(nu0));
    const flowDir = shower.inclinationDeg > 90 ? -1 : 1;
    const cfg = { paramP, visEcc, nu0, incRad, nodeLonRad };

    const streamGroup = new THREE.Group();
    const rng = createRng(91000 + sIdx * 977);
    const count = 360;
    const dummyPos = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const spreads = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const brights = new Float32Array(count);

    for (let i = 0; i < count; i += 1) {
      phases[i] = i / count + (rng() - 0.5) * 0.015;
      const spreadR = (rng() + rng()) * 4.2;
      const spreadAng = rng() * Math.PI * 2;
      spreads[i * 3] = Math.cos(spreadAng) * spreadR;
      spreads[i * 3 + 1] = (rng() - 0.5) * 5.0;
      spreads[i * 3 + 2] = Math.sin(spreadAng) * spreadR;
      sizes[i] = 1.1 + rng() * 1.65;
      brights[i] = 0.42 + rng() * 0.58;
    }

    const ptGeo = new THREE.BufferGeometry();
    ptGeo.setAttribute("position", new THREE.BufferAttribute(dummyPos, 3));
    ptGeo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    ptGeo.setAttribute("aSpread", new THREE.BufferAttribute(spreads, 3));
    ptGeo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    ptGeo.setAttribute("aBright", new THREE.BufferAttribute(brights, 1));
    ptGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 2500);

    const streamMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uFlowSpeed: { value: flowDir * (0.011 + (shower.entrySpeedKms / 71) * 0.01) },
        uParamP: { value: paramP },
        uEcc: { value: visEcc },
        uNu0: { value: nu0 },
        uInc: { value: incRad },
        uNodeLon: { value: nodeLonRad },
        uPointScale: { value: isHighlighted ? 1.18 : 0.92 },
        uColor: { value: new THREE.Color(shower.color || "#93c5fd") },
        uOpacity: { value: isHighlighted ? 0.62 : 0.24 },
      },
      vertexShader: METEOR_STREAM_VERT,
      fragmentShader: METEOR_STREAM_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particles = new THREE.Points(ptGeo, streamMat);
    particles.frustumCulled = false;
    streamGroup.add(particles);

    const curvePts = [];
    const pickPts = [];
    for (let i = 0; i <= 128; i += 1) {
      const p = evalShowerPoint(cfg, (i / 128) * Math.PI * 2);
      curvePts.push(p);
      if (i % 6 === 0) pickPts.push(p);
    }
    const guideLine = buildOrbitLine(
      curvePts,
      shower.color || "#93c5fd",
      isHighlighted ? 0.28 : 0.09
    );
    streamGroup.add(guideLine);

    // Subtle dusty intersection node where the stream crosses Earth's 1.0 AU orbit
    const nodePos = evalShowerPoint(cfg, 0);
    const nodeSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: beaconTex,
        color: shower.color || "#fde68a",
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: isHighlighted ? 0.72 : 0.35,
        depthWrite: false,
      })
    );
    nodeSprite.position.copy(nodePos);
    nodeSprite.scale.set(isHighlighted ? 14 : 9, isHighlighted ? 14 : 9, 1);
    streamGroup.add(nodeSprite);

    meteorStreamsGroup.add(streamGroup);
    meteorStreamEntries.set(shower.id, {
      shower,
      group: streamGroup,
      material: streamMat,
      guideLine,
      nodeSprite,
      nodePos,
      pickPts,
      curvePts,
      isHighlighted,
    });
  });

  // === 5C. LIVE NEAR-EARTH ASTEROIDS (TUMBLING 3D ROCKY NEOs NEAR EARTH'S ORBIT) ===
  const neoGroup = new THREE.Group();
  earthGroup?.add(neoGroup);
  let neoCatalog = [];
  const neoEntries = new Map();

  function clearNeoMeshes() {
    for (const entry of neoEntries.values()) {
      neoGroup.remove(entry.group);
      neoGroup.remove(entry.arcLine);
      entry.rockMesh.geometry.dispose();
      entry.rockMesh.material.dispose();
      entry.beacon.material.dispose();
      entry.arcLine.geometry.dispose();
      entry.arcLine.material.dispose();
    }
    neoEntries.clear();
  }

  function setNearEarthAsteroids(neoList) {
    clearNeoMeshes();
    neoCatalog = Array.isArray(neoList) ? neoList : [];
    if (!earthGroup || neoCatalog.length === 0) return;

    const neoBaseTex = loadPhotoTex("phobos", true);

    neoCatalog.forEach((neo, idx) => {
      const rng = createRng(62000 + idx * 541);
      // Place NEOs cleanly across the Earth–Moon approach corridor (26 to 66 units, clear of GEO at 28.5)
      const approachRadius =
        26.5 + Math.min(40, Math.pow(Math.max(0.08, neo.missDistLd || 3.5), 0.42) * 12.5);
      const azim = (idx * 2.399963) % (Math.PI * 2); // golden-angle distribution around Earth
      const elev = (rng() - 0.5) * 0.92;
      const ca = new THREE.Vector3(
        Math.cos(azim) * Math.cos(elev) * approachRadius,
        Math.sin(elev) * approachRadius,
        -Math.sin(azim) * Math.cos(elev) * approachRadius
      );

      // Build perpendicular approach tangent for realistic grazing flyby arc
      const upRef = Math.abs(ca.y / approachRadius) > 0.85 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const tangent = new THREE.Vector3().crossVectors(ca, upRef).normalize();
      const tiltAxis = ca.clone().normalize();
      tangent.applyAxisAngle(tiltAxis, (rng() - 0.5) * 2.2);
      const bendDir = ca.clone().normalize().multiplyScalar(-1);

      const arcHalfSpan = 34 + rng() * 20;
      const evalArc = (u) => {
        // u in [-1, 1], closest approach at u = 0
        const p = ca
          .clone()
          .addScaledVector(tangent, u * arcHalfSpan)
          .addScaledVector(bendDir, -u * u * 7.5);
        return p;
      };

      const arcPts = [];
      for (let k = 0; k <= 48; k += 1) {
        arcPts.push(evalArc(-1 + (k / 48) * 2));
      }
      const arcLine = buildOrbitLine(
        arcPts,
        neo.isPha ? "#fb923c" : "#fcd34d",
        0.16
      );
      arcLine.visible = earthSatFilterCategory === "meteors";
      neoGroup.add(arcLine);

      const g = new THREE.Group();
      // Size rock visually proportional to log(diameter) while staying sleek & clickable
      const rockR = THREE.MathUtils.clamp(
        0.34 + Math.log10(Math.max(10, neo.diameterM || 50)) * 0.14,
        0.42,
        0.95
      );
      const rockGeoNeo = createPotatoMoonGeometry(rockR, 11.7 + idx * 3.13);
      const rockMat = new THREE.MeshStandardMaterial({
        map: neoBaseTex,
        bumpMap: neoBaseTex,
        bumpScale: 0.16,
        color: neo.isPha ? "#c8b29b" : "#b5aca2",
        roughness: 0.94,
        metalness: 0.0,
        envMapIntensity: 0.05,
      });
      const rockMesh = new THREE.Mesh(rockGeoNeo, rockMat);
      rockMesh.userData = { id: neo.id, kind: "neo" };
      g.add(rockMesh);

      const beacon = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: beaconTex,
          color: neo.isPha ? "#fb923c" : "#fde047",
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
        })
      );
      beacon.scale.set(1.5, 1.5, 1);
      g.add(beacon);

      const initialU = (rng() - 0.5) * 0.7;
      const startPos = evalArc(initialU);
      g.position.copy(startPos);
      g.userData = { id: neo.id, kind: "neo" };
      neoGroup.add(g);

      neoEntries.set(neo.id, {
        neo,
        group: g,
        rockMesh,
        beacon,
        arcLine,
        arcPts,
        evalArc,
        phase: initialU,
        speedU: 0.012 + (Math.min(30, neo.relVelocityKms || 12) / 30) * 0.016,
        spin: new THREE.Vector3(0.45 + rng() * 0.7, 0.35 + rng() * 0.8, 0.25 + rng() * 0.5),
        localPos: startPos.clone(),
        rockRadius: rockR,
      });
    });

    updateMeteorVisibility();
  }

  // === 5D. PHOTOREALISTIC ATMOSPHERIC ENTRY METEORS / FIREBALLS (EARTH NIGHT HEMISPHERE) ===
  const ENTRY_METEOR_POOL_SIZE = 8;
  const ENTRY_METEOR_SEGS = 10;
  const ENTRY_ALT_R = 8.5 * 1.022; // ~90–120 km scaled upper atmosphere shell
  const entryMeteorsGroup = new THREE.Group();
  earthGroup?.add(entryMeteorsGroup);
  const entryMeteorPool = [];
  const entryRng = createRng(33199);

  for (let i = 0; i < ENTRY_METEOR_POOL_SIZE; i += 1) {
    const posArr = new Float32Array((ENTRY_METEOR_SEGS + 1) * 3);
    const colArr = new Float32Array((ENTRY_METEOR_SEGS + 1) * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colArr, 3));
    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.visible = false;
    line.frustumCulled = false;
    entryMeteorsGroup.add(line);
    entryMeteorPool.push({
      line,
      posArr,
      colArr,
      active: false,
      age: 0,
      duration: 0.65,
      startDir: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      arcAngle: 0.22,
      cyanMix: 0.5,
    });
  }

  let nextEntrySpawnIn = 0.8;
  const tmpSunDir = new THREE.Vector3();
  const tmpPtDir = new THREE.Vector3();
  const tmpPerp = new THREE.Vector3();

  function spawnAtmosphericMeteor(earthScenePos) {
    const slot = entryMeteorPool.find((m) => !m.active);
    if (!slot) return;

    // Direction from Earth toward Sun (origin 0,0,0)
    tmpSunDir.set(-earthScenePos[0], -earthScenePos[1], -earthScenePos[2]).normalize();

    // Sample a random unit direction strictly on Earth's dark night hemisphere (dot < -0.2)
    let tries = 0;
    do {
      const z = entryRng() * 2 - 1;
      const phi = entryRng() * Math.PI * 2;
      const rxy = Math.sqrt(Math.max(0, 1 - z * z));
      tmpPtDir.set(rxy * Math.cos(phi), z, rxy * Math.sin(phi));
      tries += 1;
    } while (tmpPtDir.dot(tmpSunDir) > -0.22 && tries < 16);

    if (tmpPtDir.dot(tmpSunDir) > -0.15) {
      tmpPtDir.copy(tmpSunDir).multiplyScalar(-1);
    }

    // Grazing tangent vector along the upper atmosphere shell
    const refAxis = Math.abs(tmpPtDir.y) > 0.85 ? tmpPerp.set(1, 0, 0) : tmpPerp.set(0, 1, 0);
    slot.tangent.crossVectors(tmpPtDir, refAxis).normalize();
    slot.tangent.applyAxisAngle(tmpPtDir, entryRng() * Math.PI * 2);

    slot.startDir.copy(tmpPtDir);
    slot.arcAngle = 0.14 + entryRng() * 0.18; // subtle realistic grazing streak
    slot.duration = 0.42 + entryRng() * 0.46; // 0.42s – 0.88s burnout
    slot.age = 0;
    slot.cyanMix = entryRng(); // blend between crisp cyan-white and warm gold-white ionized plasma
    slot.active = true;
    slot.line.visible = true;
  }

  function updateAtmosphericMeteors(dtSec, earthScenePos, camToEarth) {
    if (!earthScenePos || camToEarth > 110) {
      entryMeteorsGroup.visible = false;
      return;
    }
    entryMeteorsGroup.visible = true;

    nextEntrySpawnIn -= dtSec;
    if (nextEntrySpawnIn <= 0) {
      spawnAtmosphericMeteor(earthScenePos);
      // Understated cadence: slightly livelier when METEORS filter is active
      nextEntrySpawnIn =
        earthSatFilterCategory === "meteors"
          ? 0.45 + entryRng() * 0.75
          : 0.95 + entryRng() * 1.65;
    }

    for (let i = 0; i < entryMeteorPool.length; i += 1) {
      const m = entryMeteorPool[i];
      if (!m.active) continue;

      m.age += dtSec;
      const t = m.age / m.duration;
      if (t >= 1) {
        m.active = false;
        m.line.visible = false;
        continue;
      }

      // Smooth flare-in and clean atmospheric ablation burnout
      const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI);
      const headAng = t * m.arcAngle;
      const tailLen = m.arcAngle * (0.28 + 0.22 * (1 - t));

      for (let s = 0; s <= ENTRY_METEOR_SEGS; s += 1) {
        const frac = s / ENTRY_METEOR_SEGS; // 0 = white-hot leading head, 1 = fading plasma wake
        const ang = Math.max(0, headAng - frac * tailLen);
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const rShell = ENTRY_ALT_R + (1 - frac) * 0.015;
        m.posArr[s * 3] = (m.startDir.x * ca + m.tangent.x * sa) * rShell;
        m.posArr[s * 3 + 1] = (m.startDir.y * ca + m.tangent.y * sa) * rShell;
        m.posArr[s * 3 + 2] = (m.startDir.z * ca + m.tangent.z * sa) * rShell;

        // Razor-thin white-hot pinpoint head -> faint cyan-gold ionized plasma wake -> transparent
        const fade = Math.pow(1 - frac, 2.2) * envelope;
        const headHot = Math.pow(1 - frac, 6.0);
        const wakeR = THREE.MathUtils.lerp(0.62, 0.98, m.cyanMix);
        const wakeG = THREE.MathUtils.lerp(0.88, 0.78, m.cyanMix);
        const wakeB = THREE.MathUtils.lerp(1.0, 0.42, m.cyanMix);

        m.colArr[s * 3] = THREE.MathUtils.lerp(wakeR, 1.0, headHot) * fade;
        m.colArr[s * 3 + 1] = THREE.MathUtils.lerp(wakeG, 0.99, headHot) * fade;
        m.colArr[s * 3 + 2] = THREE.MathUtils.lerp(wakeB, 0.96, headHot) * fade;
      }

      m.line.geometry.attributes.position.needsUpdate = true;
      m.line.geometry.attributes.color.needsUpdate = true;
    }
  }

  function updateMeteorVisibility() {
    const meteorsAllowed = layerVisibility.meteors;
    const meteorsMode = earthSatFilterCategory === "meteors";
    const allMode =
      earthSatFilterCategory === "all" ||
      earthSatFilterCategory === "planets" ||
      earthSatFilterCategory === "dwarf";

    meteorStreamsGroup.visible = meteorsAllowed;
    neoGroup.visible = meteorsAllowed;
    if (!meteorsAllowed) {
      entryMeteorsGroup.visible = false;
    }

    for (const entry of meteorStreamEntries.values()) {
      const isFocused =
        entry.shower.id === selectedId || entry.shower.id === currentFocusId;
      const show = meteorsAllowed && (meteorsMode || allMode || isFocused);
      entry.group.visible = show;
      if (show) {
        const highlight = isFocused || meteorsMode || entry.isHighlighted;
        entry.material.uniforms.uOpacity.value = isFocused
          ? 0.85
          : meteorsMode
            ? entry.isHighlighted
              ? 0.72
              : 0.45
            : entry.isHighlighted
              ? 0.56
              : 0.16;
        entry.guideLine.visible = layerVisibility.orbits;
        entry.guideLine.material.opacity = isFocused
          ? 0.58
          : meteorsMode
            ? entry.isHighlighted
              ? 0.34
              : 0.2
            : entry.isHighlighted
              ? 0.22
              : 0.06;
        entry.nodeSprite.material.opacity = isFocused
          ? 0.95
          : highlight
            ? 0.62
            : 0.25;
      }
    }

    for (const entry of neoEntries.values()) {
      const isFocused =
        entry.neo.id === selectedId || entry.neo.id === currentFocusId;
      const show = meteorsAllowed && (meteorsMode || allMode || isFocused);
      entry.group.visible = show;
      entry.arcLine.visible = show && layerVisibility.orbits && (meteorsMode || isFocused);
      entry.arcLine.material.opacity = isFocused ? 0.62 : 0.24;
    }

    for (const c of comets) {
      const isFocused = c.id === selectedId || c.id === currentFocusId;
      c.group.visible = meteorsAllowed && (meteorsMode || allMode || isFocused);
    }
  }

  // === 5E. CRISP 3D FLOATING NAME TAG LABELS (TOGGLED BY `Labels` ON MAIN DOCK) ===
  const labelsGroup = new THREE.Group();
  scene.add(labelsGroup);
  const labelEntries = [];

  function createNameTagSprite(text, colorHex = "#e2e8f0") {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 56;
    const ctx = canvas.getContext("2d");
    ctx.font = '600 22px "Inter", "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(2, 6, 18, 0.95)";
    ctx.shadowBlur = 7;
    ctx.fillStyle = colorHex;
    ctx.fillText(text.toUpperCase(), 128, 28);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 10;
    return { sprite, tex, mat };
  }

  for (const body of CELESTIAL_BODIES) {
    const isMajor = body.category === "star" || (body.category === "planet" && !body.isDwarf);
    const isDwarf = Boolean(body.isDwarf);
    const color =
      body.category === "star"
        ? "#fde68a"
        : isDwarf
          ? "#ddd6fe"
          : body.category === "moons"
            ? "#cbd5e1"
            : "#f1f5f9";
    const tag = createNameTagSprite(body.name, color);
    labelsGroup.add(tag.sprite);
    labelEntries.push({
      id: body.id,
      kind: isMajor ? "major" : isDwarf ? "dwarf" : "moon",
      yOffset: body.sceneRadius * 1.38 + 0.55,
      ...tag,
    });
  }

  const LABEL_CRAFT_IDS = [
    { id: "iss", name: "ISS", color: "#7dd3fc" },
    { id: "tiangong", name: "Tiangong", color: "#7dd3fc" },
    { id: "hubble", name: "Hubble", color: "#fde047" },
    { id: "jwst", name: "JWST", color: "#fde047" },
    { id: "voyager-1", name: "Voyager 1", color: "#e2e8f0" },
    { id: "voyager-2", name: "Voyager 2", color: "#cbd5e1" },
    { id: "juno", name: "Juno", color: "#7dd3fc" },
    { id: "parker-solar-probe", name: "Parker", color: "#fdba74" },
  ];
  for (const lc of LABEL_CRAFT_IDS) {
    const tag = createNameTagSprite(lc.name, lc.color);
    labelsGroup.add(tag.sprite);
    labelEntries.push({
      id: lc.id,
      kind: "craft",
      yOffset: 0.9,
      ...tag,
    });
  }

  for (const c of ACTIVE_COMETS) {
    const tag = createNameTagSprite(c.name.split(" (")[0], "#bae6fd");
    labelsGroup.add(tag.sprite);
    labelEntries.push({
      id: c.id,
      kind: "comet",
      yOffset: 2.2,
      ...tag,
    });
  }

  // === 5F. DIRECTED CINEMATIC MISSION TRAJECTORY REPLAY STATE & SPOTLIGHT ISOLATION ===
  let activeReplay = null;
  let lastReplayEmitMs = 0;
  const replayGroup = new THREE.Group();
  replayGroup.visible = false;
  scene.add(replayGroup);

  function clearReplayVisuals() {
    while (replayGroup.children.length > 0) {
      const child = replayGroup.children[0];
      replayGroup.remove(child);
      child.traverse?.((node) => {
        if (node.geometry && typeof node.geometry.dispose === "function") {
          node.geometry.dispose();
        }
        const mats = Array.isArray(node.material)
          ? node.material
          : node.material
            ? [node.material]
            : [];
        for (const m of mats) {
          if (m && typeof m.dispose === "function") m.dispose();
        }
      });
    }
    replayGroup.visible = false;
  }

  function emitReplayTelemetry(force = false) {
    if (!activeReplay || !onReplayUpdate) return;
    const now = performance.now();
    if (!force && now - lastReplayEmitMs < 50) return;
    lastReplayEmitMs = now;
    const st = activeReplay.lastEval || activeReplay.plan.evaluateAt(activeReplay.progress);
    onReplayUpdate({
      active: true,
      id: activeReplay.plan.id,
      name: activeReplay.plan.name,
      agency: activeReplay.plan.agency,
      progress: activeReplay.progress,
      paused: activeReplay.paused,
      playbackSpeed: activeReplay.speed,
      stageNum: st.stage.stageNum,
      totalStages: st.totalStages,
      stageTitle: st.stage.title,
      dateLabel: st.dateLabel,
      soiBodyId: st.soiBodyId,
      gravityBody: st.gravityBody,
      gravityPhase: st.gravityPhase,
      rKm: st.rKm,
      velocityKms: st.velocityKms,
      helioVelocityKms: st.helioVelocityKms,
      timeScaleSecPerSec: st.timeScaleSecPerSec * activeReplay.speed,
      baseTimeScaleSecPerSec: st.timeScaleSecPerSec,
      targetDistKm: st.targetDistKm,
      targetName: st.targetName,
      isEarthLaunch: activeReplay.plan.isEarthLaunch,
    });
  }

  function stopMissionReplay({ parkAtTarget = false } = {}) {
    if (!activeReplay) return;
    const finishedId = activeReplay.plan.id;
    activeReplay = null;
    clearReplayVisuals();
    applyAllLayerVisibility();
    onReplayUpdate?.({ active: false });
    if (parkAtTarget && finishedId) {
      selectObjectById(finishedId);
      flyTo(finishedId);
    }
  }

  function startMissionReplay(targetObj) {
    if (!targetObj?.id) return;
    // Cancel any active transit and snap pending date glide so trajectory aligns cleanly
    flight = null;
    if (simJdTarget !== null) {
      simJD = simJdTarget;
      simJdTarget = null;
      simulationDate = julianDateToDate(simJD);
      updateSolarSystemPositionsInPlace(bodyPositions, simJD, elapsedSec);
      for (const body of CELESTIAL_BODIES) {
        const g = bodyGroups.get(body.id);
        const p = bodyPositions.get(body.id);
        if (g && p) g.position.set(p.scene[0], p.scene[1], p.scene[2]);
      }
    }

    // Refresh probe position map before building curve so endpoint matches exact live position
    const mDef = MISSION_BY_ID.get(targetObj.id);
    if (mDef) {
      const mp = computeMissionPosition(mDef, bodyPositions, elapsedSec);
      if (mp) {
        probePositions.set(mDef.id, mp);
        const mesh = probeMeshes.get(mDef.id);
        if (mesh) mesh.position.set(mp.scene[0], mp.scene[1], mp.scene[2]);
      }
    }

    const info = getTargetWorldInfo(targetObj.id);
    if (!info?.worldPos) return;

    const plan = buildMissionReplayPlan(targetObj, bodyPositions, info.worldPos);
    if (!plan) return;

    clearReplayVisuals();

    // 1. Subtle preview trajectory guide (full spline)
    const previewGeo = new THREE.BufferGeometry().setFromPoints(plan.sampledPoints);
    const previewMat = new THREE.LineBasicMaterial({
      color: plan.trailColor,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    });
    const previewLine = new THREE.Line(previewGeo, previewMat);
    replayGroup.add(previewLine);

    // 2. Bright glowing progressive trajectory core + additive aura
    const trailGeo = new THREE.BufferGeometry().setFromPoints(plan.sampledPoints);
    trailGeo.setDrawRange(0, 2);
    const trailCoreMat = new THREE.LineBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const trailCoreLine = new THREE.Line(trailGeo, trailCoreMat);
    trailCoreLine.renderOrder = 6;
    replayGroup.add(trailCoreLine);

    const trailGlowGeo = new THREE.BufferGeometry().setFromPoints(plan.sampledPoints);
    trailGlowGeo.setDrawRange(0, 2);
    const trailGlowMat = new THREE.LineBasicMaterial({
      color: plan.trailColor,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const trailGlowLine = new THREE.Line(trailGlowGeo, trailGlowMat);
    trailGlowLine.renderOrder = 5;
    replayGroup.add(trailGlowLine);

    // 3. Subtle glowing waypoint beacons at launch, gravity assists, and destination
    for (let i = 0; i < plan.waypoints.length; i += 1) {
      const wp = plan.waypoints[i];
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: beaconTex,
          color: wp.color,
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        })
      );
      sp.position.copy(wp.pos);
      const sc = plan.isEarthLaunch ? 1.8 : 7.5;
      sp.scale.set(sc, sc, 1);
      replayGroup.add(sp);
    }

    // 4. Active 3D replay spacecraft proxy + bright thruster plume flare
    const craftProxy = new THREE.Group();
    const craftModel = createHeroSpacecraftModel(targetObj.id);
    craftModel.scale.setScalar(plan.isEarthLaunch ? 0.28 : 0.6);
    craftProxy.add(craftModel);

    const headGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: beaconTex,
        color: plan.trailColor,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      })
    );
    headGlow.scale.set(plan.isEarthLaunch ? 1.5 : 5.2, plan.isEarthLaunch ? 1.5 : 5.2, 1);
    craftProxy.add(headGlow);
    replayGroup.add(craftProxy);

    replayGroup.visible = true;

    const initEval = plan.evaluateAt(0);
    craftProxy.position.copy(initEval.position);
    controls.target.copy(initEval.position);
    const initDist = initEval.camDistance * 1.15;
    camera.position.set(
      initEval.position.x + Math.sin(0.45) * Math.cos(initEval.camPitch) * initDist,
      initEval.position.y + Math.sin(initEval.camPitch) * initDist,
      initEval.position.z + Math.cos(0.45) * Math.cos(initEval.camPitch) * initDist
    );
    controls.update();

    activeReplay = {
      plan,
      progress: 0,
      paused: false,
      speed: 1,
      userAdjustedCamera: false,
      choreoYaw: 0.45,
      choreoPitch: initEval.camPitch,
      choreoDist: initDist,
      prevCraftPos: initEval.position.clone(),
      trailGeo,
      trailGlowGeo,
      craftProxy,
      headGlow,
      lastEval: initEval,
    };

    applyAllLayerVisibility();
    emitReplayTelemetry(true);
  }

  function setReplayPaused(paused) {
    if (!activeReplay) return;
    activeReplay.paused = Boolean(paused);
    emitReplayTelemetry(true);
  }

  function setReplaySpeed(mult) {
    if (!activeReplay) return;
    activeReplay.speed = Math.max(0.25, Math.min(4, Number(mult) || 1));
    emitReplayTelemetry(true);
  }

  function seekMissionReplay(u) {
    if (!activeReplay) return;
    activeReplay.progress = THREE.MathUtils.clamp(u, 0, 0.999);
    activeReplay.lastEval = activeReplay.plan.evaluateAt(activeReplay.progress);
    emitReplayTelemetry(true);
  }

  function restartMissionReplay() {
    if (!activeReplay) return;
    activeReplay.progress = 0;
    activeReplay.paused = false;
    activeReplay.userAdjustedCamera = false;
    activeReplay.lastEval = activeReplay.plan.evaluateAt(0);
    emitReplayTelemetry(true);
  }

  function snapToLiveNow() {
    if (activeReplay) {
      stopMissionReplay({ parkAtTarget: false });
    }
    isLiveClock = true;
    orbitPlaying = true;
    timeScaleDaysPerSec = LIVE_DAYS_PER_SEC;
    simJdTarget = null;
    simJD = getLiveJD();
    simulationDate = julianDateToDate(simJD);
    updateSolarSystemPositionsInPlace(bodyPositions, simJD, elapsedSec);
    for (let i = 0; i < CELESTIAL_BODIES.length; i += 1) {
      const body = CELESTIAL_BODIES[i];
      const g = bodyGroups.get(body.id);
      const p = bodyPositions.get(body.id);
      if (g && p) g.position.set(p.scene[0], p.scene[1], p.scene[2]);
    }
    if (earthSatellites.length > 0) {
      propagateEarthSatellitesInPlace(earthSatellites, simulationDate, 8.5);
      syncEarthSatLod(elapsedSec, true);
    }
    applyAllLayerVisibility();
    if (selectedId && orbitRingEnabled) {
      showOrbitRingForId(selectedId);
    }
  }

  function setSimulationDate(dateOrNull) {
    if (!dateOrNull) {
      snapToLiveNow();
      return;
    }
    if (activeReplay) {
      stopMissionReplay({ parkAtTarget: false });
    }
    isLiveClock = false;
    orbitPlaying = false;
    simJdTarget = dateToJulianDate(dateOrNull);
    simulationDate = new Date(dateOrNull.getTime());
    applyAllLayerVisibility();
    if (selectedId && orbitRingEnabled) {
      showOrbitRingForId(selectedId);
    }
  }

  function setTimeScaleMode(daysPerSec, { live = false } = {}) {
    if (live) {
      snapToLiveNow();
      return;
    }
    isLiveClock = false;
    simJdTarget = null;
    timeScaleDaysPerSec = Math.max(LIVE_DAYS_PER_SEC, Number(daysPerSec) || 15);
    orbitPlaying = true;
  }

  function setOrbitPlaying(playing) {
    const next = Boolean(playing);
    if (!next) {
      isLiveClock = false;
      orbitPlaying = false;
      return;
    }
    simJdTarget = null;
    orbitPlaying = true;
    if (!isLiveClock && timeScaleDaysPerSec <= LIVE_DAYS_PER_SEC * 1.1) {
      timeScaleDaysPerSec = 15;
    }
  }

  function getSimState() {
    return {
      simJD,
      date: julianDateToDate(simJD),
      isLive: isLiveClock,
      orbitPlaying,
      timeScaleDaysPerSec,
    };
  }

  function applyAllLayerVisibility() {
    const inReplay = Boolean(activeReplay);
    const spotlight = activeReplay?.plan?.spotlightBodyIds || null;

    planetOrbitGroup.visible = inReplay ? !activeReplay.plan.isEarthLaunch : layerVisibility.orbits;
    for (let i = 0; i < moonOrbitLines.length; i += 1) {
      moonOrbitLines[i].visible = !inReplay && layerVisibility.orbits;
    }
    orbitRingEnabled = layerVisibility.orbits;
    if (!inReplay && orbitRingEnabled && selectedId) {
      if (!selectedOrbitLine) showOrbitRingForId(selectedId);
      if (selectedOrbitLine) selectedOrbitLine.visible = true;
    } else if (selectedOrbitLine) {
      selectedOrbitLine.visible = false;
    }

    asteroidBeltsGroup.visible = !inReplay && layerVisibility.belts;
    solarHabitableZoneRing.visible = !inReplay && Boolean(layerVisibility.habitableZone);
    labelsGroup.visible = !inReplay && layerVisibility.labels;

    syncEarthSatLod(elapsedSec, true);
    if (inReplay) {
      meteorStreamsGroup.visible = false;
      neoGroup.visible = false;
      entryMeteorsGroup.visible = false;
      for (const c of comets) c.group.visible = false;
    } else {
      updateMeteorVisibility();
    }

    for (const mission of ACTIVE_MISSIONS) {
      const mesh = probeMeshes.get(mission.id);
      if (mesh) {
        const launched = isSpacecraftLaunchedAt(mission, simulationDate);
        mesh.visible =
          !inReplay &&
          launched &&
          layerVisibility.satellites &&
          (mission.id === currentFocusId ||
            mission.id === selectedId ||
            isCategoryVisible(mission.category, earthSatFilterCategory));
      }
    }
    for (const body of CELESTIAL_BODIES) {
      if (body.category !== "moons") continue;
      const g = bodyGroups.get(body.id);
      if (g) {
        g.visible = inReplay
          ? Boolean(spotlight?.has(body.id))
          : body.id === currentFocusId ||
            body.id === selectedId ||
            isCategoryVisible("moons", earthSatFilterCategory);
      }
    }
  }

  function setLayerVisibility(nextLayers) {
    if (!nextLayers) return;
    Object.assign(layerVisibility, nextLayers);
    applyAllLayerVisibility();
  }

  function setCategoryFilter(filterId) {
    earthSatFilterCategory = filterId || "all";
    applyAllLayerVisibility();
  }

  // === 6. DYNAMIC SELECTED-OBJECT 3D ORBITAL PATH + SUBTLE DISTANT BORDER/SHADOW HALO ===
  let selectedOrbitLine = null;
  let selectedId = null;
  let hoveredId = null;
  let orbitRingEnabled = true;

  // Ultra-thin hairline border + soft feathered shadow aura shown ONLY while an object is selected from afar;
  // fades completely to 0 when flying to the object or orbiting close to it.
  const selectionBorderTex = (() => {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const cx = size * 0.5;
    const cy = size * 0.5;
    const r = size * 0.36;

    // Soft outer ambient glow / shadow feather around the hairline rim
    const glow = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, r * 1.32);
    glow.addColorStop(0.0, "rgba(0, 0, 0, 0)");
    glow.addColorStop(0.42, "rgba(2, 6, 18, 0.42)");
    glow.addColorStop(0.55, "rgba(125, 211, 252, 0.24)");
    glow.addColorStop(0.76, "rgba(56, 189, 248, 0.08)");
    glow.addColorStop(1.0, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);

    // Delicate 1px-equivalent crisp pale border with soft drop-shadow
    ctx.save();
    ctx.shadowColor = "rgba(56, 189, 248, 0.45)";
    ctx.shadowBlur = 10;
    ctx.strokeStyle = "rgba(224, 242, 254, 0.72)";
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();

  const selectionShadowMat = new THREE.SpriteMaterial({
    map: selectionBorderTex,
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
  });
  const selectionShadowHalo = new THREE.Sprite(selectionShadowMat);
  selectionShadowHalo.visible = false;
  scene.add(selectionShadowHalo);

  function clearSelectedOrbitRing() {
    if (selectedOrbitLine) {
      selectedOrbitLine.parent?.remove(selectedOrbitLine);
      selectedOrbitLine.geometry.dispose();
      selectedOrbitLine.material.dispose();
      selectedOrbitLine = null;
    }
  }

  function showOrbitRingForId(targetId) {
    clearSelectedOrbitRing();
    if (!targetId) return;

    const sat = earthSatellites.find((s) => s.id === targetId);
    if (sat && earthGroup) {
      const pts = [];
      const now = Date.now();
      const approxPeriodMin =
        sat.group === "geo"
          ? 1436
          : sat.group === "gps-ops"
            ? 718
            : Math.max(88, Math.round(90 + (sat.altitudeKm || 420) * 0.04));
      const steps = 96;

      if (sat.satrec) {
        for (let i = 0; i <= steps; i += 1) {
          const dt = new Date(now + (i / steps) * approxPeriodMin * 60000);
          const pv = propagate(sat.satrec, dt);
          if (pv && pv.position && typeof pv.position !== "boolean") {
            const rKm = Math.hypot(pv.position.x, pv.position.y, pv.position.z);
            if (rKm > EARTH_RADIUS_KM * 0.85) {
              const sceneR = earthAltitudeKmToSceneRadius(rKm - EARTH_RADIUS_KM, 8.5);
              const sc = sceneR / rKm;
              pts.push(
                new THREE.Vector3(
                  pv.position.x * sc,
                  pv.position.z * sc,
                  -pv.position.y * sc
                )
              );
            }
          }
        }
      } else if (sat.synthetic) {
        const syn = sat.synthetic;
        const sceneR = earthAltitudeKmToSceneRadius(syn.altKm, 8.5);
        for (let i = 0; i <= steps; i += 1) {
          const a = (i / steps) * Math.PI * 2;
          const ox = Math.cos(a) * sceneR;
          const oz = -Math.sin(a) * sceneR;
          const y1 = -oz * Math.sin(syn.incRad);
          const z1 = oz * Math.cos(syn.incRad);
          pts.push(
            new THREE.Vector3(
              ox * Math.cos(syn.raanRad) + z1 * Math.sin(syn.raanRad),
              y1,
              -ox * Math.sin(syn.raanRad) + z1 * Math.cos(syn.raanRad)
            )
          );
        }
      }

      if (pts.length >= 4) {
        selectedOrbitLine = buildOrbitLine(
          pts,
          sat.category === "debris" ? "#fb7185" : "#38bdf8",
          0.65
        );
        earthGroup.add(selectedOrbitLine);
      }
      return;
    }

    const mission = MISSION_BY_ID.get(targetId);
    if (mission) {
      const parentGroup = bodyGroups.get(mission.parentId);
      const pts = [];
      if (mission.lagrange) {
        for (let i = 0; i <= 72; i += 1) {
          const p = computeMissionPosition(
            mission,
            bodyPositions,
            (i / 72) * (mission.periodSec || 70)
          );
          if (p) pts.push(new THREE.Vector3(p.scene[0], p.scene[1], p.scene[2]));
        }
        if (pts.length >= 4) {
          selectedOrbitLine = buildOrbitLine(pts, mission.color || "#38bdf8", 0.65);
          scene.add(selectedOrbitLine);
        }
      } else if (typeof mission.heliocentricAu === "number") {
        const r = auToSceneRadius(mission.heliocentricAu);
        for (let i = 0; i <= 128; i += 1) {
          const a = (i / 128) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(a) * r, 0, -Math.sin(a) * r));
        }
        selectedOrbitLine = buildOrbitLine(pts, mission.color || "#7dd3fc", 0.35);
        scene.add(selectedOrbitLine);
      } else if (parentGroup) {
        const a = mission.orbitRadius || 6;
        const e = mission.eccentricity || 0;
        const b = a * Math.sqrt(Math.max(0.2, 1 - e * e));
        const inc = (mission.inclinationDeg || 0) * DEG2RAD;
        const raan = (mission.raanDeg || 0) * DEG2RAD;
        for (let i = 0; i <= 96; i += 1) {
          const ang = (i / 96) * Math.PI * 2;
          const ox = Math.cos(ang) * a - a * e * 0.7;
          const oz = -Math.sin(ang) * b;
          const y1 = -oz * Math.sin(inc);
          const z1 = oz * Math.cos(inc);
          pts.push(
            new THREE.Vector3(
              ox * Math.cos(raan) + z1 * Math.sin(raan),
              y1,
              -ox * Math.sin(raan) + z1 * Math.cos(raan)
            )
          );
        }
        selectedOrbitLine = buildOrbitLine(pts, mission.color || "#38bdf8", 0.65);
        parentGroup.add(selectedOrbitLine);
      }
      return;
    }

    const body = BODY_BY_ID.get(targetId);
    if (body && body.category === "planet" && body.orbitAu > 0) {
      const el = SOLAR_SYSTEM_ELEMENTS[body.id];
      if (el) {
        const sampled = sampleKeplerOrbitCurve(el, auToSceneRadius, 180);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(sampled.positions, 3));
        const mat = new THREE.LineBasicMaterial({
          color: "#38bdf8",
          transparent: true,
          opacity: 0.52,
          depthWrite: false,
        });
        selectedOrbitLine = new THREE.Line(geo, mat);
        scene.add(selectedOrbitLine);
      }
      return;
    }
    if (body && body.category === "moons" && body.parentId) {
      const parentGroup = bodyGroups.get(body.parentId);
      if (parentGroup) {
        const r = body.localOrbitSceneRadius;
        const pts = [];
        for (let i = 0; i <= 96; i += 1) {
          const a = (i / 96) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(a) * r, 0, -Math.sin(a) * r));
        }
        selectedOrbitLine = buildOrbitLine(pts, "#38bdf8", 0.6);
        parentGroup.add(selectedOrbitLine);
      }
      return;
    }

    const neoEntry = neoEntries.get(targetId);
    if (neoEntry && earthGroup) {
      selectedOrbitLine = buildOrbitLine(
        neoEntry.arcPts,
        neoEntry.neo.isPha ? "#fb923c" : "#fde047",
        0.78
      );
      earthGroup.add(selectedOrbitLine);
      return;
    }

    const streamEntry = meteorStreamEntries.get(targetId);
    if (streamEntry) {
      selectedOrbitLine = buildOrbitLine(
        streamEntry.curvePts,
        streamEntry.shower.color || "#fde68a",
        0.75
      );
      scene.add(selectedOrbitLine);
      return;
    }

    const cometObj = cometById.get(targetId);
    if (cometObj) {
      const a = cometObj.semiMajorScene;
      const b = a * Math.sqrt(1 - cometObj.eccentricity * cometObj.eccentricity);
      const pts = [];
      for (let i = 0; i <= 128; i += 1) {
        const ang = (i / 128) * Math.PI * 2;
        const ox = Math.cos(ang) * a - a * cometObj.eccentricity * 0.72;
        const oz = -Math.sin(ang) * b;
        const y1 = -oz * Math.sin(cometObj.incRad);
        const z1 = oz * Math.cos(cometObj.incRad);
        pts.push(
          new THREE.Vector3(
            ox * Math.cos(cometObj.raanRad) + z1 * Math.sin(cometObj.raanRad),
            y1,
            -ox * Math.sin(cometObj.raanRad) + z1 * Math.cos(cometObj.raanRad)
          )
        );
      }
      selectedOrbitLine = buildOrbitLine(pts, "#7dd3fc", 0.6);
      scene.add(selectedOrbitLine);
    }
  }

  // === 7. RESTRAINED STAR-STREAK VELOCITY TRAILS DURING TRANSIT ===
  const STREAK_COUNT = 180;
  const streakPositions = new Float32Array(STREAK_COUNT * 2 * 3);
  const streakBaseOffsets = [];
  {
    const rng = createRng(44119);
    for (let i = 0; i < STREAK_COUNT; i += 1) {
      const ang = rng() * Math.PI * 2;
      const rad = 1.6 + rng() * 16;
      const z = -4 - rng() * 55;
      streakBaseOffsets.push({
        x: Math.cos(ang) * rad,
        y: Math.sin(ang) * rad,
        z,
        speed: 0.7 + rng() * 0.8,
      });
    }
  }
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute(
    "position",
    new THREE.BufferAttribute(streakPositions, 3)
  );
  const streakMat = new THREE.LineBasicMaterial({
    color: "#dbeafe",
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const streakLines = new THREE.LineSegments(streakGeo, streakMat);
  streakLines.frustumCulled = false;
  camera.add(streakLines);

  // Subtle short-range local fill lights attached to camera strictly for close-up metallic spacecraft
  // (intensity smoothly eases to 0 on planets/moons so planetary night sides stay pitch-black!)
  const craftFillLight = new THREE.PointLight("#e8f2ff", 0, 14, 1.8);
  craftFillLight.position.set(1.6, 1.4, 1.0);
  camera.add(craftFillLight);

  const craftWarmRimLight = new THREE.PointLight("#ffebd2", 0, 12, 1.8);
  craftWarmRimLight.position.set(-1.5, -0.4, 0.8);
  camera.add(craftWarmRimLight);

  scene.add(camera);

  // === 8. TARGET WORLD POSITION & CLOSE-UP FRAMING RESOLVER ===
  const tmpTargetVec = new THREE.Vector3();

  function getTargetWorldInfo(id) {
    const body = BODY_BY_ID.get(id);
    if (body) {
      const bp = bodyPositions.get(id);
      const pos = bp ? new THREE.Vector3(...bp.scene) : new THREE.Vector3();
      const viewDist =
        id === "sun"
          ? body.sceneRadius * 4.2
          : id === "saturn"
            ? body.sceneRadius * 4.6
            : id === "earth"
              ? body.sceneRadius * 3.6
              : id === "moon"
                ? body.sceneRadius * 4.2
                : body.sceneRadius * 3.6;
      return {
        id: body.id,
        name: body.name,
        parentId: body.parentId || body.id,
        hostBodyId: body.id,
        worldPos: pos,
        au: bp?.au || [0, 0, 0],
        viewDistance: viewDist,
        minDistance: body.sceneRadius * 1.4,
        maxDistance: GLOBAL_MAX_DISTANCE,
      };
    }

    const mission = MISSION_BY_ID.get(id);
    if (mission) {
      const mp = probePositions.get(id);
      const pos = mp ? new THREE.Vector3(...mp.scene) : new THREE.Vector3();
      // Park camera right beside the gleaming 3D PBR spacecraft (JWST, Voyager, Juno, Parker, LRO, etc.)
      const closeDist =
        id === "jwst" || id === "juno" || id === "voyager-1" || id === "voyager-2"
          ? 2.2
          : 1.75;
      return {
        id: mission.id,
        name: mission.name,
        parentId: mission.parentId,
        hostBodyId: mission.parentId,
        worldPos: pos,
        au: mp?.au || [0, 0, 0],
        viewDistance: closeDist,
        minDistance: 0.75,
        maxDistance: GLOBAL_MAX_DISTANCE,
      };
    }

    const sat = earthSatellites.find((s) => s.id === id);
    if (sat) {
      const ep = bodyPositions.get("earth");
      const ex = ep?.scene[0] || 0;
      const ey = ep?.scene[1] || 0;
      const ez = ep?.scene[2] || 0;
      const pos = new THREE.Vector3(
        ex + sat.localScene[0],
        ey + sat.localScene[1],
        ez + sat.localScene[2]
      );
      // Park camera right beside 3D Hubble / ISS / Tiangong above Earth's curved blue horizon!
      const closeDist =
        sat.id === "iss"
          ? 1.65
          : sat.id === "hubble" || sat.id === "tiangong"
            ? 1.35
            : 1.5;
      return {
        id: sat.id,
        name: sat.name,
        parentId: "earth",
        hostBodyId: "earth",
        worldPos: pos,
        au: ep?.au || [1, 0, 0],
        viewDistance: closeDist,
        minDistance: 0.55,
        maxDistance: GLOBAL_MAX_DISTANCE,
      };
    }

    const neoEntry = neoEntries.get(id);
    if (neoEntry) {
      const ep = bodyPositions.get("earth");
      const ex = ep?.scene[0] || 0;
      const ey = ep?.scene[1] || 0;
      const ez = ep?.scene[2] || 0;
      const pos = new THREE.Vector3(
        ex + neoEntry.localPos.x,
        ey + neoEntry.localPos.y,
        ez + neoEntry.localPos.z
      );
      return {
        id: neoEntry.neo.id,
        name: neoEntry.neo.name,
        parentId: "earth",
        hostBodyId: "earth",
        worldPos: pos,
        au: ep?.au || [1, 0, 0],
        viewDistance: Math.max(2.6, neoEntry.rockRadius * 4.8),
        minDistance: Math.max(1.0, neoEntry.rockRadius * 2.0),
        maxDistance: GLOBAL_MAX_DISTANCE,
      };
    }

    const streamEntry = meteorStreamEntries.get(id);
    if (streamEntry) {
      const node = streamEntry.nodePos.clone();
      const lonRad = streamEntry.shower.eclipticLonDeg * DEG2RAD;
      return {
        id: streamEntry.shower.id,
        name: streamEntry.shower.name,
        parentId: "earth",
        hostBodyId: "earth",
        worldPos: node,
        au: [Math.cos(lonRad), 0, -Math.sin(lonRad)],
        viewDistance: 210,
        minDistance: 35,
        maxDistance: GLOBAL_MAX_DISTANCE,
      };
    }

    const cometObj = cometById.get(id);
    if (cometObj) {
      const pos = cometObj.group.position.clone();
      const cfg = COMET_BY_ID.get(id);
      const phys = cfg
        ? computeCometPhysicalStateAtDate(cfg, simulationDate)
        : { au: [2, 0, 0] };
      return {
        id: cometObj.id,
        name: cfg?.name || cometObj.id,
        parentId: "sun",
        hostBodyId: "sun",
        worldPos: pos,
        au: phys.au,
        viewDistance: 16,
        minDistance: 2.2,
        maxDistance: GLOBAL_MAX_DISTANCE,
      };
    }

    return null;
  }

  function getLiveTelemetry(id) {
    if (!id) return null;
    const ep = bodyPositions.get("earth");
    const eAu = ep?.au || [1, 0, 0];

    const body = BODY_BY_ID.get(id);
    if (body) {
      const bp = bodyPositions.get(id);
      const bAu = bp?.au || [0, 0, 0];
      const distSunAu = id === "sun" ? 0 : Math.hypot(bAu[0], bAu[1], bAu[2]);
      const distEarthAu =
        id === "earth"
          ? 0
          : Math.hypot(bAu[0] - eAu[0], bAu[1] - eAu[1], bAu[2] - eAu[2]);
      // Real instantaneous GeoMoon distance for Moon (~356,500–406,700 km perigee/apogee) & exact AU*km for all bodies
      const distEarthKm = distEarthAu * AU_KM;
      const vKms =
        Number.isFinite(bp?.velocityKms) && bp.velocityKms > 0
          ? Number(bp.velocityKms.toFixed(2))
          : body.orbitalVelocityKms || 0;
      return {
        distEarthKm,
        distEarthAu: distEarthKm / AU_KM,
        distEarthLd: distEarthKm / LD_KM,
        distSunAu,
        distSunKm: distSunAu * AU_KM,
        distSunMkm: (distSunAu * AU_KM) / 1e6,
        altitudeKm: body.localOrbitKm || null,
        velocityKms: vKms,
        velocityKmh: Math.round(vKms * 3600),
        isLive: isLiveClock,
      };
    }

    const sat = earthSatellites.find((s) => s.id === id);
    if (sat) {
      const altKm = sat.altitudeKm || 420;
      const sunDistAu = Math.hypot(eAu[0], eAu[1], eAu[2]) || 1.0;
      return {
        distEarthKm: altKm + EARTH_RADIUS_KM,
        distEarthAu: (altKm + EARTH_RADIUS_KM) / AU_KM,
        distEarthLd: (altKm + EARTH_RADIUS_KM) / LD_KM,
        distSunAu: sunDistAu,
        distSunKm: sunDistAu * AU_KM,
        altitudeKm: altKm,
        velocityKms: sat.orbitalVelocityKms || 7.66,
      };
    }

    const mission = MISSION_BY_ID.get(id);
    if (mission) {
      const mp = probePositions.get(id);
      const mAu = mp?.au || eAu;
      const distSunAu = Math.hypot(mAu[0], mAu[1], mAu[2]);
      const distEarthKm =
        mission.lagrange
          ? 1500000
          : Math.hypot(mAu[0] - eAu[0], mAu[1] - eAu[1], mAu[2] - eAu[2]) * AU_KM;
      return {
        distEarthKm,
        distEarthAu: distEarthKm / AU_KM,
        distEarthLd: distEarthKm / LD_KM,
        distSunAu,
        distSunKm: distSunAu * AU_KM,
        altitudeKm:
          typeof mission.heliocentricAu === "number" ? null : mission.altitudeKm || null,
        velocityKms: mission.orbitalVelocityKms || 0,
      };
    }

    const neoEntry = neoEntries.get(id);
    if (neoEntry) {
      const sunDistAu = Math.hypot(eAu[0], eAu[1], eAu[2]) || 1.0;
      const km = neoEntry.neo.missDistKm || 1500000;
      return {
        distEarthKm: km,
        distEarthAu: km / AU_KM,
        distEarthLd: km / LD_KM,
        distSunAu: sunDistAu,
        distSunKm: sunDistAu * AU_KM,
        altitudeKm: Math.max(0, km - EARTH_RADIUS_KM),
        velocityKms: neoEntry.neo.relVelocityKms || 12.0,
      };
    }

    const stream = METEOR_SHOWER_BY_ID.get(id);
    if (stream) {
      const info = getTargetWorldInfo(id);
      const sAu = info?.au || [1, 0, 0];
      const distEarthKm =
        Math.hypot(sAu[0] - eAu[0], sAu[1] - eAu[1], sAu[2] - eAu[2]) * AU_KM;
      return {
        distEarthKm,
        distEarthAu: distEarthKm / AU_KM,
        distEarthLd: distEarthKm / LD_KM,
        distSunAu: 1.0,
        distSunKm: AU_KM,
        altitudeKm: 100,
        velocityKms: stream.entrySpeedKms,
      };
    }

    const cometObj = cometById.get(id);
    if (cometObj) {
      const cfg = COMET_BY_ID.get(id);
      const phys = cfg
        ? computeCometPhysicalStateAtDate(cfg, simulationDate)
        : { distSunAu: 2.0, au: [2, 0, 0], velocityKms: cometObj.orbitalVelocityKms || 35 };
      const cAu = phys.au;
      const distSunAu = phys.distSunAu;
      const distEarthKm =
        Math.hypot(cAu[0] - eAu[0], cAu[1] - eAu[1], cAu[2] - eAu[2]) * AU_KM;
      return {
        distEarthKm,
        distEarthAu: distEarthKm / AU_KM,
        distEarthLd: distEarthKm / LD_KM,
        distSunAu,
        distSunKm: distSunAu * AU_KM,
        distSunMkm: (distSunAu * AU_KM) / 1e6,
        altitudeKm: null,
        velocityKms: phys.velocityKms,
        velocityKmh: Math.round((phys.velocityKms || 0) * 3600),
        isLive: isLiveClock,
      };
    }

    return null;
  }

  function computePhysicalDistanceKm(fromInfo, toInfo) {
    if (!fromInfo || !toInfo || fromInfo.id === toInfo.id) return 0;
    if (
      (fromInfo.id === "moon" && toInfo.hostBodyId === "earth") ||
      (fromInfo.hostBodyId === "earth" && toInfo.id === "moon")
    ) {
      return 384400;
    }
    if (fromInfo.hostBodyId === "earth" && toInfo.hostBodyId === "earth") {
      return Math.max(420, Math.round(fromInfo.worldPos.distanceTo(toInfo.worldPos) * 1250));
    }
    if (fromInfo.hostBodyId === toInfo.hostBodyId) {
      return Math.max(120, Math.round(fromInfo.worldPos.distanceTo(toInfo.worldPos) * 1800));
    }
    const dx = toInfo.au[0] - fromInfo.au[0];
    const dy = toInfo.au[1] - fromInfo.au[1];
    const dz = toInfo.au[2] - fromInfo.au[2];
    return Math.max(50000, Math.hypot(dx, dy, dz) * AU_KM);
  }

  // === 9. NATIVE ORBITCONTROLS (ZOOM-TO-CURSOR, SCREEN-SPACE PANNING) + DELTA-ONLY TRACKING ===
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.enableRotate = true;
  controls.enableZoom = true;
  controls.enablePan = true;
  controls.screenSpacePanning = true;
  if ("zoomToCursor" in controls) {
    controls.zoomToCursor = true;
  }
  controls.minDistance = 0.65;
  controls.maxDistance = GLOBAL_MAX_DISTANCE;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 1.05;
  controls.panSpeed = 0.95;

  // Boot cleanly into an elevated 3/4 Solar System overview (target strictly user-owned immediately after boot)
  controls.target.set(0, 0, 0);
  camera.position.set(
    Math.sin(0.62) * Math.cos(0.56) * 1480,
    Math.sin(0.56) * 1480,
    Math.cos(0.62) * Math.cos(0.56) * 1480
  );
  controls.update();

  let currentFocusId = "sun";
  let trackedId = null;
  let throttleMultiplier = 1.0;
  let isTrackingPaused = false;
  let isUserInteracting = false;
  let hasPrevTrackedPos = false;
  const prevTrackedPos = new THREE.Vector3();
  const tmpDeltaVec = new THREE.Vector3();
  const tmpCamOffset = new THREE.Vector3();
  const tmpDestTarget = new THREE.Vector3();
  const tmpEndOffset = new THREE.Vector3();
  const tmpEndCamPos = new THREE.Vector3();

  // Subtle idle pointer parallax (yields immediately with zero snapping on user interaction)
  const pointerNorm = { x: 0, y: 0 };
  const swayApplied = new THREE.Vector3();
  const tmpSwayTarget = new THREE.Vector3();
  const tmpRightAxis = new THREE.Vector3();
  const tmpUpAxis = new THREE.Vector3();

  let flight = null;
  let lastHudEmitMs = 0;

  const handleControlsStart = () => {
    isUserInteracting = true;
    if (activeReplay) {
      activeReplay.userAdjustedCamera = true;
    }
    if (flight) {
      const destName = flight.destName;
      flight = null;
      onFlightUpdate?.({
        inFlight: false,
        originName: "",
        destName,
        destId: currentFocusId,
        speedKms: 0,
        remainingKm: 0,
        etaSec: 0,
        progress: 1,
      });
    }
  };
  const handleControlsEnd = () => {
    isUserInteracting = false;
  };
  controls.addEventListener("start", handleControlsStart);
  controls.addEventListener("end", handleControlsEnd);

  function flyTo(targetId) {
    if (activeReplay) {
      stopMissionReplay({ parkAtTarget: false });
    }
    const destInfo = getTargetWorldInfo(targetId);
    if (!destInfo) return;

    const originInfo = getTargetWorldInfo(currentFocusId) || destInfo;
    const totalKm = computePhysicalDistanceKm(originInfo, destInfo);

    const startCamPos = camera.position.clone();
    const startLookAt = controls.target.clone();

    // Position arrival camera on the sunlit 3/4 side of spacecraft & close-up targets
    const curOff = camera.position.clone().sub(controls.target);
    let arriveYaw = Number.isFinite(Math.atan2(curOff.x, curOff.z))
      ? Math.atan2(curOff.x, curOff.z)
      : 0.62;
    let arrivePitch = 0.24;
    const isSpacecraftTarget =
      !BODY_BY_ID.has(destInfo.id) && !METEOR_SHOWER_BY_ID.has(destInfo.id);
    if (isSpacecraftTarget) {
      const toSun = destInfo.worldPos.clone().multiplyScalar(-1);
      if (toSun.lengthSq() > 0.001) {
        toSun.normalize();
        arriveYaw = Math.atan2(toSun.x, toSun.z) + 0.54;
        arrivePitch = 0.24;
      }
    } else if (destInfo.id !== "sun") {
      const toSun = destInfo.worldPos.clone().multiplyScalar(-1);
      if (toSun.lengthSq() > 0.001) {
        toSun.normalize();
        arriveYaw = Math.atan2(toSun.x, toSun.z) + 0.72;
        arrivePitch = 0.22;
      }
    }

    const arriveDist = destInfo.viewDistance;
    // Slight right-shift offset so arrived body sits cleanly beside the right-hand info drawer
    const targetRightShift = destInfo.id === "sun" ? 0 : Math.min(arriveDist * 0.085, 18);
    const directVec = destInfo.worldPos.clone().sub(startCamPos);
    const sceneDist = directVec.length();
    const midPoint = startCamPos.clone().lerp(destInfo.worldPos, 0.45);
    midPoint.y += Math.min(220, Math.max(6, sceneDist * 0.16));

    const baseDurationSec =
      sceneDist < 22
        ? 1.8
        : sceneDist < 120
          ? 3.2
          : Math.min(5.6, 3.8 + Math.log10(sceneDist) * 0.6);

    flight = {
      originId: originInfo.id,
      originName: originInfo.name,
      destId: destInfo.id,
      destName: destInfo.name,
      destHostBodyId: destInfo.hostBodyId,
      startCamPos,
      midPoint,
      startLookAt,
      arriveYaw,
      arrivePitch,
      arriveDist,
      targetRightShift,
      totalKm,
      baseDurationSec,
      progress: 0,
    };

    trackedId = destInfo.id === "sun" ? null : destInfo.id;
    hasPrevTrackedPos = false;
    isTrackingPaused = false;
    onFlightUpdate?.({
      inFlight: true,
      originName: flight.originName,
      destName: flight.destName,
      destId: flight.destId,
      speedKms: 0,
      remainingKm: totalKm,
      etaSec: baseDurationSec / throttleMultiplier,
      progress: 0,
    });
  }

  function setThrottle(mult) {
    throttleMultiplier = Math.max(0.5, Math.min(8, Number(mult) || 1));
  }

  function setTrackingPaused(paused) {
    isTrackingPaused = Boolean(paused);
    if (!isTrackingPaused && trackedId) {
      const info = getTargetWorldInfo(trackedId);
      if (info) {
        prevTrackedPos.copy(info.worldPos);
        hasPrevTrackedPos = true;
      }
    } else if (isTrackingPaused) {
      hasPrevTrackedPos = false;
    }
  }

  function selectObjectById(id) {
    selectedId = id || null;
    if (orbitRingEnabled) {
      showOrbitRingForId(selectedId);
    } else {
      clearSelectedOrbitRing();
    }
    updateMeteorVisibility();
  }

  function setOrbitRingVisible(visible) {
    orbitRingEnabled = Boolean(visible);
    if (orbitRingEnabled && selectedId) {
      showOrbitRingForId(selectedId);
    } else {
      clearSelectedOrbitRing();
    }
  }

  // === 10. POINTER INTERACTION (DRAG ORBIT, ZOOM, HOVER PICK, CLICK INSPECT) ===
  const domEl = renderer.domElement;
  let isDragging = false;
  let downX = 0;
  let downY = 0;
  let lastX = 0;
  let lastY = 0;
  let totalMove = 0;
  let lastHoverCheck = 0;

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const projVec = new THREE.Vector3();

  function pickAtClient(clientX, clientY) {
    const rect = domEl.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;

    let bestId = null;
    let bestScore = Infinity;

    const testPoint = (id, worldVec, priority, maxRadius = 20) => {
      projVec.copy(worldVec).project(camera);
      if (projVec.z < -1 || projVec.z > 1) return;
      const sx = (projVec.x * 0.5 + 0.5) * rect.width;
      const sy = (-projVec.y * 0.5 + 0.5) * rect.height;
      const d = Math.hypot(px - sx, py - sy);
      if (d <= maxRadius) {
        const score = d - priority * 3.0;
        if (score < bestScore) {
          bestScore = score;
          bestId = id;
        }
      }
    };

    // 1. Active probes & deep-space missions
    for (const mission of ACTIVE_MISSIONS) {
      const mesh = probeMeshes.get(mission.id);
      if (!mesh || !mesh.visible) continue;
      testPoint(mission.id, mesh.position, 3.2, 20);
    }

    // 2. Active solar-system comets
    for (const c of comets) {
      if (!c.group.visible) continue;
      testPoint(c.id, c.group.position, 2.8, 22);
    }

    // 3. Earth satellites, stations, debris & Live Near-Earth Asteroids (NEOs)
    const earthPos = bodyPositions.get("earth");
    if (earthPos) {
      const earthVec = tmpTargetVec.set(
        earthPos.scene[0],
        earthPos.scene[1],
        earthPos.scene[2]
      );
      const camEarthDist = camera.position.distanceTo(earthVec);

      if (camEarthDist < 195 && earthSatellites.length > 0) {
        const satWorld = new THREE.Vector3();
        for (let i = 0; i < earthSatellites.length; i += 1) {
          const s = earthSatellites[i];
          if (!isCategoryVisible(s.category, earthSatFilterCategory)) continue;
          satWorld.set(
            earthPos.scene[0] + s.localScene[0],
            earthPos.scene[1] + s.localScene[1],
            earthPos.scene[2] + s.localScene[2]
          );
          const prio =
            EARTH_HERO_IDS.has(s.id)
              ? 3.9
              : s.category === "stations"
                ? 3.3
                : s.category === "debris"
                  ? 1.4
                  : 1.7;
          testPoint(s.id, satWorld, prio, 20);
        }
      }

      if (camEarthDist < 260 && neoEntries.size > 0) {
        const neoWorld = new THREE.Vector3();
        for (const entry of neoEntries.values()) {
          if (!entry.group.visible) continue;
          neoWorld.set(
            earthPos.scene[0] + entry.localPos.x,
            earthPos.scene[1] + entry.localPos.y,
            earthPos.scene[2] + entry.localPos.z
          );
          testPoint(entry.neo.id, neoWorld, 3.0, 22);
        }
      }
    }

    if (bestId) return bestId;

    // 4. Direct 3D mesh raycast across Sun, planets, dwarf planets, moons, NEOs & comet hit-spheres
    pointerNdc.x = (px / rect.width) * 2 - 1;
    pointerNdc.y = -(py / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);

    const pickMeshes = Array.from(bodyMeshes.values());
    for (const entry of neoEntries.values()) {
      if (entry.group.visible) pickMeshes.push(entry.rockMesh);
    }
    for (const c of comets) {
      if (c.group.visible && c.hitSphere) pickMeshes.push(c.hitSphere);
    }
    const hits = raycaster.intersectObjects(pickMeshes, false);
    if (hits.length > 0) {
      return hits[0].object.userData?.objectId || hits[0].object.userData?.id || null;
    }

    // 5. Generous screen-space fallback for small moons, dwarf planets & distant bodies
    for (const body of CELESTIAL_BODIES) {
      const g = bodyGroups.get(body.id);
      if (!g || !g.visible) continue;
      testPoint(body.id, g.position, 2.2, 22);
    }
    if (bestId) return bestId;

    // 6. Clickable Meteoroid Streams (intersection node + orbital sample points)
    for (const entry of meteorStreamEntries.values()) {
      if (!entry.group.visible) continue;
      const prio = entry.isHighlighted ? 2.1 : 1.4;
      testPoint(entry.shower.id, entry.nodePos, prio + 0.5, 22);
      if (earthSatFilterCategory === "meteors" || entry.isHighlighted || entry.shower.id === selectedId) {
        for (let k = 0; k < entry.pickPts.length; k += 1) {
          testPoint(entry.shower.id, entry.pickPts[k], prio, 15);
        }
      }
    }

    return bestId;
  }

  const handlePointerDown = (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    isDragging = true;
    downX = e.clientX;
    downY = e.clientY;
    lastX = e.clientX;
    lastY = e.clientY;
    totalMove = 0;
    domEl.style.cursor = "grabbing";
  };

  const handlePointerMove = (e) => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    pointerNorm.x = (e.clientX / w - 0.5) * 2;
    pointerNorm.y = (e.clientY / h - 0.5) * 2;

    if (isDragging) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      totalMove += Math.hypot(dx, dy);
      return;
    }

    const now = performance.now();
    if (now - lastHoverCheck < 75) return;
    lastHoverCheck = now;

    const hitId = pickAtClient(e.clientX, e.clientY);
    if (hitId !== hoveredId) {
      hoveredId = hitId;
      domEl.style.cursor = hitId ? "pointer" : "grab";
      onHoverChange?.(hitId);
    }
  };

  const handlePointerUp = (e) => {
    if (!isDragging) return;
    isDragging = false;
    domEl.style.cursor = hoveredId ? "pointer" : "grab";

    if (totalMove < 5 && Math.hypot(e.clientX - downX, e.clientY - downY) < 5) {
      const hitId = pickAtClient(e.clientX, e.clientY);
      if (hitId) {
        selectObjectById(hitId);
        trackedId = hitId === "sun" ? null : hitId;
        hasPrevTrackedPos = false;
        onSelectObject?.(hitId);
      } else {
        onEmptyClick?.();
      }
    }
  };

  // Double-clicking any planet, moon, comet, NEO, or spacecraft flies smoothly straight to it
  const handleDoubleClick = (e) => {
    const hitId = pickAtClient(e.clientX, e.clientY);
    if (hitId) {
      selectObjectById(hitId);
      onSelectObject?.(hitId);
      flyTo(hitId);
    }
  };

  let continuousZoomDir = 0; // -1 = zoom in, +1 = zoom out, 0 = idle

  function getActiveZoomLimits() {
    const focusInfo = getTargetWorldInfo(currentFocusId);
    return {
      minD: Math.max(0.55, focusInfo?.minDistance || 0.55),
      maxD: GLOBAL_MAX_DISTANCE,
    };
  }

  function applyZoomFactor(factor) {
    if (activeReplay) {
      activeReplay.userAdjustedCamera = true;
    }
    if (flight) {
      flight = null;
      onFlightUpdate?.({
        inFlight: false,
        originName: "",
        destName: getTargetWorldInfo(currentFocusId)?.name || "",
        destId: currentFocusId,
        speedKms: 0,
        remainingKm: 0,
        etaSec: 0,
        progress: 1,
      });
    }
    tmpCamOffset.copy(camera.position).sub(controls.target);
    const curDist = tmpCamOffset.length();
    if (!Number.isFinite(curDist) || curDist < 1e-4) return;
    const { minD, maxD } = getActiveZoomLimits();
    const nextDist = Math.max(minD, Math.min(maxD, curDist * factor));
    tmpCamOffset.multiplyScalar(nextDist / curDist);
    camera.position.copy(controls.target).add(tmpCamOffset);
    controls.update();
  }

  function setContinuousZoom(dir) {
    continuousZoomDir = dir > 0 ? 1 : dir < 0 ? -1 : 0;
    if (continuousZoomDir !== 0 && flight) {
      flight = null;
      onFlightUpdate?.({
        inFlight: false,
        originName: "",
        destName: getTargetWorldInfo(currentFocusId)?.name || "",
        destId: currentFocusId,
        speedKms: 0,
        remainingKm: 0,
        etaSec: 0,
        progress: 1,
      });
    }
  }

  const handleResize = () => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const pr = Math.min(window.devicePixelRatio || 1, 1.25);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h);
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
    bloomPass.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
  };

  const handleVisibilityChange = () => {
    if (!document.hidden && isLiveClock) {
      simJD = getLiveJD();
      simulationDate = julianDateToDate(simJD);
    }
  };

  domEl.style.cursor = "grab";
  domEl.addEventListener("pointerdown", handlePointerDown);
  window.addEventListener("pointermove", handlePointerMove);
  window.addEventListener("pointerup", handlePointerUp);
  window.addEventListener("pointercancel", handlePointerUp);
  domEl.addEventListener("dblclick", handleDoubleClick);
  window.addEventListener("resize", handleResize);
  document.addEventListener("visibilitychange", handleVisibilityChange);

  // === 11. MAIN 60FPS ANIMATION LOOP ===
  let rafId = null;
  let lastFrameMs = performance.now();
  let lastSatPropMs = 0;
  let elapsedSec = 0;
  const zeroSunVec = new THREE.Vector3(0, 0, 0);
  // Pre-allocated scratch vectors (zero per-frame GC allocations inside loop)
  const tmpCometPos = new THREE.Vector3();
  const tmpCometNext = new THREE.Vector3();
  const tmpAntiSun = new THREE.Vector3();
  const tmpVel = new THREE.Vector3();
  const tmpDustDir = new THREE.Vector3();
  const evalCometPos = (cObj, angleRad, outVec) => {
    const a = cObj.semiMajorScene;
    const b = a * Math.sqrt(1 - cObj.eccentricity * cObj.eccentricity);
    const ox = Math.cos(angleRad) * a - a * cObj.eccentricity * 0.72;
    const oz = -Math.sin(angleRad) * b;
    const y1 = -oz * Math.sin(cObj.incRad);
    const z1 = oz * Math.cos(cObj.incRad);
    const wx = ox * Math.cos(cObj.raanRad) + z1 * Math.sin(cObj.raanRad);
    const wz = -ox * Math.sin(cObj.raanRad) + z1 * Math.cos(cObj.raanRad);
    outVec.set(wx, y1, wz);
  };

  const loop = (nowMs) => {
    if (document.hidden) {
      lastFrameMs = nowMs;
      rafId = window.requestAnimationFrame(loop);
      return;
    }
    const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) * 0.001));
    lastFrameMs = nowMs;
    elapsedSec += dtSec;

    // 1. Animate Boiling Sun photosphere shader, zodiacal gas & shared organic mist Heliosphere
    if (sunShaderMat) {
      sunShaderMat.uniforms.uTime.value = elapsedSec;
    }
    zodiacalGasVeil.material.uniforms.uTime.value = elapsedSec;
    heliosphereEnvelope.update(dtSec, elapsedSec, camera.position.length());

    // 2. Advance planetary clock (exact getLiveJD() in 1x LIVE mode -> zero drift; smooth time-lapse otherwise!)
    if (!activeReplay) {
      if (isLiveClock && orbitPlaying) {
        simJD = getLiveJD();
      } else if (simJdTarget !== null) {
        const diffJd = simJdTarget - simJD;
        if (Math.abs(diffJd) < 0.05) {
          simJD = simJdTarget;
          simJdTarget = null;
        } else {
          simJD += diffJd * Math.min(1, dtSec * 6.5);
        }
      } else if (orbitPlaying) {
        simJD += timeScaleDaysPerSec * dtSec;
      }
      simulationDate = julianDateToDate(simJD);
      updateSolarSystemPositionsInPlace(
        bodyPositions,
        simJD,
        isLiveClock ? 0 : elapsedSec
      );

      for (let i = 0; i < CELESTIAL_BODIES.length; i += 1) {
        const body = CELESTIAL_BODIES[i];
        const g = bodyGroups.get(body.id);
        const p = bodyPositions.get(body.id);
        if (g && p) g.position.set(p.scene[0], p.scene[1], p.scene[2]);
      }
    }

    // Sync Saturn / Uranus ring planetary shadow uniforms
    for (const rt of ringUniformTargets) {
      const p = bodyPositions.get(rt.bodyId);
      if (p) rt.material.uniforms.uPlanetPos.value.set(p.scene[0], p.scene[1], p.scene[2]);
    }

    // 3. Axial rotation: true 1x sidereal rotation in LIVE mode (Earth = 23h 56m 4s), smooth capped spin in time-lapse
    if (orbitPlaying && !activeReplay) {
      if (isLiveClock) {
        for (const body of CELESTIAL_BODIES) {
          const m = bodyMeshes.get(body.id);
          if (!m) continue;
          const el = SOLAR_SYSTEM_ELEMENTS[body.id];
          if (el?.siderealPeriodSec) {
            m.rotation.y += (TWO_PI / el.siderealPeriodSec) * dtSec;
          } else if (body.id === "sun") {
            m.rotation.y += (TWO_PI / (25.38 * 86400)) * dtSec;
          }
        }
        if (earthCloudsMesh) {
          earthCloudsMesh.rotation.y += (TWO_PI / 84500) * dtSec;
        }
      } else {
        const speedLog = Math.log10(1 + Math.max(1, timeScaleDaysPerSec * 86400));
        const spinScale = Math.min(2.4, 0.35 + speedLog * 0.32);
        for (const body of CELESTIAL_BODIES) {
          const m = bodyMeshes.get(body.id);
          if (m && body.rotationSpeed) {
            m.rotation.y += body.rotationSpeed * spinScale * dtSec;
          }
        }
        if (earthCloudsMesh) {
          earthCloudsMesh.rotation.y += 0.082 * spinScale * dtSec;
        }
      }
    }
    mainBeltMesh.rotation.y += 0.0018 * dtSec;
    mainBeltDustPoints.rotation.y += 0.0012 * dtSec;
    kuiperBeltMesh.rotation.y += 0.0004 * dtSec;
    kuiperBeltParticles.rotation.y += 0.0003 * dtSec;

    // Scale photographic solar starburst smoothly with distance from the Sun
    if (sunStarburstSprite) {
      const camSunDist = camera.position.length();
      const flareScale = THREE.MathUtils.clamp(240 + camSunDist * 0.24, 240, 620);
      sunStarburstSprite.scale.set(flareScale, flareScale, 1);
    }

    // 4. Update volumetric active comets (reusing hoisted scratch vectors — zero GC)
    for (const c of comets) {
      const cfg = COMET_BY_ID.get(c.id);
      const driftRad = isLiveClock ? (elapsedSec / c.periodSec) * 0.25 : 0;
      const ang = cfg
        ? computeCometTrueAnomalyAtDate(cfg, simulationDate, driftRad)
        : c.phase0 + (elapsedSec / c.periodSec) * Math.PI * 2;
      evalCometPos(c, ang, tmpCometPos);
      evalCometPos(c, ang + 0.004, tmpCometNext);
      c.group.position.copy(tmpCometPos);

      tmpAntiSun.copy(tmpCometPos).normalize();
      tmpVel.copy(tmpCometNext).sub(tmpCometPos).normalize();
      // Ion tail: strictly anti-sunward
      if (c.ionTailGroup) {
        c.ionTailGroup.lookAt(
          tmpCometPos.x + tmpAntiSun.x * 10,
          tmpCometPos.y + tmpAntiSun.y * 10,
          tmpCometPos.z + tmpAntiSun.z * 10
        );
      }
      // Dust tail: swept ~14 deg toward reverse orbital velocity (-V)
      if (c.dustTailGroup) {
        tmpDustDir
          .copy(tmpAntiSun)
          .multiplyScalar(0.95)
          .addScaledVector(tmpVel, -0.26)
          .normalize();
        c.dustTailGroup.lookAt(
          tmpCometPos.x + tmpDustDir.x * 10,
          tmpCometPos.y + tmpDustDir.y * 10,
          tmpCometPos.z + tmpDustDir.z * 10
        );
      }

      if (c.nucleus) {
        c.nucleus.rotation.x += 0.24 * dtSec;
        c.nucleus.rotation.y += 0.36 * dtSec;
      }
      if (c.tailMaterials) {
        for (let tIdx = 0; tIdx < c.tailMaterials.length; tIdx += 1) {
          c.tailMaterials[tIdx].uniforms.uTime.value = elapsedSec;
        }
      }
    }

    // 4B. Animate GPU-driven annual meteoroid streams (zero CPU vertex loops)
    for (const entry of meteorStreamEntries.values()) {
      if (entry.group.visible) {
        entry.material.uniforms.uTime.value = elapsedSec;
      }
    }

    // 4C. Update tumbling 3D Near-Earth Asteroids & Earth night-side atmospheric entry meteors
    const earthPosNow = bodyPositions.get("earth");
    const camToEarthNow = earthPosNow
      ? Math.hypot(
          camera.position.x - earthPosNow.scene[0],
          camera.position.y - earthPosNow.scene[1],
          camera.position.z - earthPosNow.scene[2]
        )
      : 999;

    if (neoEntries.size > 0 && earthPosNow) {
      for (const entry of neoEntries.values()) {
        if (!entry.group.visible) continue;
        entry.phase += entry.speedU * dtSec;
        if (entry.phase > 1.0) entry.phase = -1.0;
        const p = entry.evalArc(entry.phase);
        entry.localPos.copy(p);
        entry.group.position.copy(p);
        entry.rockMesh.rotation.x += entry.spin.x * dtSec;
        entry.rockMesh.rotation.y += entry.spin.y * dtSec;
        entry.rockMesh.rotation.z += entry.spin.z * dtSec;

        const worldDist = camera.position.distanceTo(
          tmpTargetVec.set(
            earthPosNow.scene[0] + p.x,
            earthPosNow.scene[1] + p.y,
            earthPosNow.scene[2] + p.z
          )
        );
        entry.beacon.material.opacity = THREE.MathUtils.clamp((worldDist - 3.2) / 9.0, 0, 0.78);
        const bSc = THREE.MathUtils.clamp(worldDist * 0.04, 0.55, 2.6);
        entry.beacon.scale.set(bSc, bSc, 1);
      }
    }

    if (layerVisibility.meteors) {
      updateAtmosphericMeteors(dtSec, earthPosNow?.scene, camToEarthNow);
    } else {
      entryMeteorsGroup.visible = false;
    }

    // 5. Update active 2026 PBR probes & smart beacon LOD
    for (const mission of ACTIVE_MISSIONS) {
      const mp = computeMissionPosition(mission, bodyPositions, elapsedSec);
      if (mp) {
        probePositions.set(mission.id, mp);
        const mesh = probeMeshes.get(mission.id);
        if (mesh) {
          mesh.position.set(mp.scene[0], mp.scene[1], mp.scene[2]);
          if (mission.id === "parker-solar-probe") {
            // Parker's white carbon heat shield (+Z) ALWAYS faces straight at the Sun!
            mesh.lookAt(zeroSunVec);
          } else if (mission.id === "jwst") {
            // Angle JWST so both the 5-layer Kapton sunshield and 18-segment gold mirror catch crisp sunlit reflections
            mesh.lookAt(zeroSunVec);
            mesh.rotateX(-0.22);
            mesh.rotateY(0.32);
          } else {
            mesh.rotation.y += 0.25 * dtSec;
          }

          const beacon = probeBeaconSprites.get(mission.id);
          if (beacon) {
            const dist = camera.position.distanceTo(mesh.position);
            // Fade beacon smoothly as camera approaches so bare PBR spacecraft stands razor-sharp
            beacon.material.opacity = THREE.MathUtils.clamp((dist - 3.5) / 8.0, 0, 0.85);
            const bScale = THREE.MathUtils.clamp(dist * 0.045, 0.4, 2.2);
            beacon.scale.set(bScale, bScale, 1);
          }
        }
      }
    }

    // 6. Propagate Earth satellites & debris via satellite.js every 250ms + update 3-tier LOD
    if (earthSatellites.length > 0) {
      if (nowMs - lastSatPropMs > 250) {
        lastSatPropMs = nowMs;
        propagateEarthSatellitesInPlace(earthSatellites, new Date(), 8.5);
        syncEarthSatLod(elapsedSec, true);
      } else {
        // Keep hero models & tumbling debris silky smooth at 60fps between SGP4 ticks
        syncEarthSatLod(elapsedSec, false);
      }
    }

    // 7. Directed Mission Replay OR Camera Flight Transit OR Free Orbital Tracking
    let streakStrength = 0;

    if (activeReplay) {
      if (!activeReplay.paused) {
        activeReplay.progress = Math.min(
          1,
          activeReplay.progress + (dtSec * activeReplay.speed) / activeReplay.plan.durationSec
        );
      }

      const st = activeReplay.plan.evaluateAt(activeReplay.progress);
      activeReplay.lastEval = st;

      // Advance glowing progressive trajectory trail locked exactly to Keplerian s(t_phys)
      const totalPts = activeReplay.plan.sampledPoints.length;
      const drawCount = Math.max(
        2,
        Math.min(
          totalPts,
          st.trailDrawCount ?? Math.floor(activeReplay.progress * totalPts) + 1
        )
      );
      activeReplay.trailGeo.setDrawRange(0, drawCount);
      activeReplay.trailGlowGeo.setDrawRange(0, drawCount);

      // Position & orient spacecraft along velocity tangent, scaling cleanly for visibility
      activeReplay.craftProxy.position.copy(st.position);
      activeReplay.craftProxy.lookAt(
        st.position.x + st.tangent.x * 10,
        st.position.y + st.tangent.y * 10,
        st.position.z + st.tangent.z * 10
      );
      const camDistProxy = camera.position.distanceTo(st.position);
      const proxyScale = activeReplay.plan.isEarthLaunch
        ? THREE.MathUtils.clamp(camDistProxy * 0.045, 0.7, 2.2)
        : THREE.MathUtils.clamp(camDistProxy * 0.025, 1.0, 6.5);
      activeReplay.craftProxy.scale.setScalar(proxyScale);
      const glowPulse = 1 + Math.sin(elapsedSec * 7.0) * 0.14;
      const gBase = activeReplay.plan.isEarthLaunch ? 1.45 : 3.8;
      activeReplay.headGlow.scale.set(gBase * glowPulse, gBase * glowPulse, 1);

      // Remove previous frame's subtle idle sway before computing camera logic
      if (swayApplied.lengthSq() > 1e-12) {
        camera.position.sub(swayApplied);
        swayApplied.set(0, 0, 0);
      }

      // Smooth choreography when untouched; pure delta-only tracking once user pans/zooms/orbits!
      if (activeReplay.userAdjustedCamera) {
        tmpDeltaVec.copy(st.position).sub(activeReplay.prevCraftPos);
        if (tmpDeltaVec.lengthSq() > 1e-10) {
          camera.position.add(tmpDeltaVec);
          controls.target.add(tmpDeltaVec);
        }
        if (continuousZoomDir !== 0) {
          tmpCamOffset.copy(camera.position).sub(controls.target);
          const curD = Math.max(0.1, tmpCamOffset.length());
          const nextD = Math.max(
            controls.minDistance,
            Math.min(GLOBAL_MAX_DISTANCE, curD * Math.exp(continuousZoomDir * dtSec * 1.55))
          );
          tmpCamOffset.multiplyScalar(nextD / curD);
          camera.position.copy(controls.target).add(tmpCamOffset);
        }
        controls.update();
      } else {
        const choreoLerp = Math.min(1, dtSec * 2.4);
        activeReplay.choreoDist += (st.camDistance - activeReplay.choreoDist) * choreoLerp;
        activeReplay.choreoPitch += (st.camPitch - activeReplay.choreoPitch) * choreoLerp;
        activeReplay.choreoYaw += 0.055 * dtSec;
        controls.target.lerp(st.position, Math.min(1, dtSec * 6.0));
        const ox = Math.sin(activeReplay.choreoYaw) * Math.cos(activeReplay.choreoPitch) * activeReplay.choreoDist;
        const oy = Math.sin(activeReplay.choreoPitch) * activeReplay.choreoDist;
        const oz = Math.cos(activeReplay.choreoYaw) * Math.cos(activeReplay.choreoPitch) * activeReplay.choreoDist;
        camera.position.set(controls.target.x + ox, controls.target.y + oy, controls.target.z + oz);
        camera.lookAt(controls.target);
      }
      activeReplay.prevCraftPos.copy(st.position);

      emitReplayTelemetry(false);

      if (activeReplay.progress >= 1 && !activeReplay.paused) {
        stopMissionReplay({ parkAtTarget: true });
      }
    } else if (flight) {
      if (swayApplied.lengthSq() > 1e-12) {
        camera.position.sub(swayApplied);
        swayApplied.set(0, 0, 0);
      }

      const duration = Math.max(0.75, flight.baseDurationSec / throttleMultiplier);
      flight.progress = Math.min(1, flight.progress + dtSec / duration);

      const u = flight.progress;
      const ease = u * u * u * (u * (u * 6 - 15) + 10);
      const velBell = 30 * u * u * (1 - u) * (1 - u);
      const instantSpeedKms = (flight.totalKm / duration) * velBell;
      const remainingKm = flight.totalKm * (1 - ease);
      const etaSec = Math.max(0, (1 - u) * duration);

      const destInfo = getTargetWorldInfo(flight.destId);
      const destCenter = destInfo ? destInfo.worldPos : flight.startLookAt;
      const shiftAmt = flight.targetRightShift || 0;
      const shiftX = Math.cos(flight.arriveYaw) * shiftAmt;
      const shiftZ = -Math.sin(flight.arriveYaw) * shiftAmt;
      tmpDestTarget.set(destCenter.x + shiftX, destCenter.y, destCenter.z + shiftZ);

      tmpEndOffset.set(
        Math.sin(flight.arriveYaw) * Math.cos(flight.arrivePitch) * flight.arriveDist,
        Math.sin(flight.arrivePitch) * flight.arriveDist,
        Math.cos(flight.arriveYaw) * Math.cos(flight.arrivePitch) * flight.arriveDist
      );
      tmpEndCamPos.copy(tmpDestTarget).add(tmpEndOffset);

      const inv = 1 - ease;
      camera.position.set(
        inv * inv * flight.startCamPos.x +
          2 * inv * ease * flight.midPoint.x +
          ease * ease * tmpEndCamPos.x,
        inv * inv * flight.startCamPos.y +
          2 * inv * ease * flight.midPoint.y +
          ease * ease * tmpEndCamPos.y,
        inv * inv * flight.startCamPos.z +
          2 * inv * ease * flight.midPoint.z +
          ease * ease * tmpEndCamPos.z
      );

      controls.target.lerpVectors(flight.startLookAt, tmpDestTarget, Math.min(1, ease * 1.12));
      camera.lookAt(controls.target);

      streakStrength = Math.min(1, velBell / 1.45);
      const streakLen = 0.8 + streakStrength * 9.5;
      const streakAdv = dtSec * (28 + streakStrength * 95);
      for (let i = 0; i < STREAK_COUNT; i += 1) {
        const st = streakBaseOffsets[i];
        st.z += streakAdv * st.speed;
        if (st.z > -1.2) st.z = -56;
        const idx = i * 6;
        streakPositions[idx] = st.x;
        streakPositions[idx + 1] = st.y;
        streakPositions[idx + 2] = st.z;
        streakPositions[idx + 3] = st.x;
        streakPositions[idx + 4] = st.y;
        streakPositions[idx + 5] = st.z - streakLen * st.speed;
      }
      streakGeo.attributes.position.needsUpdate = true;

      if (nowMs - lastHudEmitMs > 65 || flight.progress >= 1) {
        lastHudEmitMs = nowMs;
        onFlightUpdate?.({
          inFlight: flight.progress < 1,
          originName: flight.originName,
          destName: flight.destName,
          destId: flight.destId,
          speedKms: flight.progress >= 1 ? 0 : instantSpeedKms,
          remainingKm: flight.progress >= 1 ? 0 : remainingKm,
          etaSec,
          progress: flight.progress,
        });
      }

      if (flight.progress >= 1) {
        currentFocusId = flight.destId;
        trackedId = flight.destId === "sun" ? null : flight.destId;
        if (destInfo && trackedId) {
          prevTrackedPos.copy(destInfo.worldPos);
          hasPrevTrackedPos = true;
        } else {
          hasPrevTrackedPos = false;
        }
        const arrivedHost = flight.destHostBodyId;
        const arrivedId = flight.destId;
        flight = null;
        controls.update();
        onArrival?.(arrivedId, arrivedHost);
      }
    } else {
      // Undo previous frame's idle perspective sway cleanly before OrbitControls & delta tracking
      if (swayApplied.lengthSq() > 1e-12) {
        camera.position.sub(swayApplied);
      }

      // Pure delta-only tracking when Track is ON: moves camera & target strictly by moving body displacement
      // without ever overwriting controls.target or snapping back to the Sun!
      if (!isTrackingPaused && trackedId) {
        const trackInfo = getTargetWorldInfo(trackedId);
        if (trackInfo) {
          if (hasPrevTrackedPos) {
            tmpDeltaVec.copy(trackInfo.worldPos).sub(prevTrackedPos);
            if (tmpDeltaVec.lengthSq() > 1e-10) {
              camera.position.add(tmpDeltaVec);
              controls.target.add(tmpDeltaVec);
            }
          }
          prevTrackedPos.copy(trackInfo.worldPos);
          hasPrevTrackedPos = true;
        }
      }

      // Smooth press-and-hold zoom (+ / - dock buttons) along camera-to-target vector
      if (continuousZoomDir !== 0) {
        tmpCamOffset.copy(camera.position).sub(controls.target);
        const curD = tmpCamOffset.length();
        if (Number.isFinite(curD) && curD > 1e-4) {
          const { minD, maxD } = getActiveZoomLimits();
          const nextD = Math.max(
            minD,
            Math.min(maxD, curD * Math.exp(continuousZoomDir * dtSec * 1.55))
          );
          tmpCamOffset.multiplyScalar(nextD / curD);
          camera.position.copy(controls.target).add(tmpCamOffset);
        }
      }

      // Dynamic distance-scaled zoomSpeed & panSpeed (fine control close to spacecraft/planets, brisk past Neptune)
      const camTargetDist = Math.max(0.2, camera.position.distanceTo(controls.target));
      const logScale = THREE.MathUtils.clamp((Math.log10(camTargetDist) - 0.5) / 3.4, 0, 1);
      controls.zoomSpeed = THREE.MathUtils.lerp(0.68, 1.65, logScale);
      controls.panSpeed = THREE.MathUtils.lerp(0.68, 1.38, logScale);
      controls.minDistance = 0.55;

      controls.update();

      // Subtle idle pointer perspective sway (immediately yields to 0 with zero snapping when interacting)
      if (!isUserInteracting && !isDragging && continuousZoomDir === 0 && camTargetDist > 8) {
        const swayAmp = Math.min(camTargetDist * 0.012, 22);
        tmpRightAxis.setFromMatrixColumn(camera.matrixWorld, 0);
        tmpUpAxis.setFromMatrixColumn(camera.matrixWorld, 1);
        tmpSwayTarget
          .copy(tmpRightAxis)
          .multiplyScalar(pointerNorm.x * swayAmp)
          .addScaledVector(tmpUpAxis, -pointerNorm.y * swayAmp * 0.65);
        swayApplied.lerp(tmpSwayTarget, Math.min(1, dtSec * 2.5));
      } else {
        swayApplied.lerp(zeroSunVec, Math.min(1, dtSec * 9.0));
      }
      if (swayApplied.lengthSq() > 1e-10) {
        camera.position.add(swayApplied);
        camera.lookAt(controls.target);
      }
    }

    streakMat.opacity = streakStrength * 0.4;

    // 8. Sync GPU trailing depth-cue uniform `uPlanetNu` (zero geometry rebuilds, exact inclined ellipse alignment!)
    const activeCamDist = camera.position.distanceTo(controls.target);
    const orbitOpacity = THREE.MathUtils.clamp((activeCamDist - 12) / 95, 0.14, 0.36);
    const spotlightBodies = activeReplay?.plan?.spotlightBodyIds || null;
    for (let i = 0; i < planetOrbitLines.length; i += 1) {
      const line = planetOrbitLines[i];
      const bp = bodyPositions.get(line.userData.bodyId);
      if (bp && line.material.uniforms?.uPlanetNu) {
        line.material.uniforms.uPlanetNu.value = bp.nu || 0;
      }
      if (line.material.uniforms?.uOpacity) {
        line.material.uniforms.uOpacity.value = spotlightBodies
          ? spotlightBodies.has(line.userData.bodyId)
            ? 0.45
            : 0.04
          : orbitOpacity;
      }
    }

    // 9. Keep astrophotography backdrop centered on camera so stars & Milky Way never clip
    backdropGroup.position.copy(camera.position);

    // 10. Subtle distant selection border + soft shadow halo (fades cleanly to 0 when flying to or orbiting the object;
    // never drawn around comets so comas stay 100% pure soft radial glow!)
    const flyingToSelected = Boolean(flight && selectedId && flight.destId === selectedId);
    const sInfo =
      selectedId && !COMET_BY_ID.has(selectedId) ? getTargetWorldInfo(selectedId) : null;
    let targetHaloOpacity = 0;
    if (sInfo && !flyingToSelected && currentFocusId !== selectedId) {
      const camDist = camera.position.distanceTo(sInfo.worldPos);
      const fadeThreshold = Math.max(sInfo.viewDistance * 1.35, 3.2);
      if (camDist > fadeThreshold) {
        selectionShadowHalo.position.copy(sInfo.worldPos);
        const bodyMeta = BODY_BY_ID.get(selectedId);
        const minScale = bodyMeta ? bodyMeta.sceneRadius * 2.75 : 0.9;
        const haloScale = Math.max(minScale, camDist * 0.068);
        selectionShadowHalo.scale.set(haloScale, haloScale, 1);
        targetHaloOpacity = THREE.MathUtils.clamp(
          (camDist - fadeThreshold) / Math.max(2.0, fadeThreshold * 0.6),
          0,
          0.9
        );
      }
    }
    selectionShadowMat.opacity +=
      (targetHaloOpacity - selectionShadowMat.opacity) * Math.min(1, dtSec * 8.5);
    selectionShadowHalo.visible = selectionShadowMat.opacity > 0.015;

    // 10B. Update crisp floating 3D name tags when Labels toggle is ON
    if (layerVisibility.labels) {
      for (let i = 0; i < labelEntries.length; i += 1) {
        const le = labelEntries[i];
        if (le.kind === "comet" && !layerVisibility.meteors) {
          le.sprite.visible = false;
          continue;
        }
        if (le.kind === "craft" && !layerVisibility.satellites) {
          le.sprite.visible = false;
          continue;
        }
        const info = getTargetWorldInfo(le.id);
        if (!info) {
          le.sprite.visible = false;
          continue;
        }
        const camDist = camera.position.distanceTo(info.worldPos);
        const maxDist =
          le.kind === "major"
            ? 8500
            : le.kind === "dwarf"
              ? 3600
              : le.kind === "comet"
                ? 1400
                : le.kind === "moon"
                  ? 260
                  : 120;
        const minDist = le.kind === "craft" ? 1.8 : 4.0;
        const showLabel = camDist < maxDist && (camDist > minDist || le.id === selectedId);
        le.sprite.visible = showLabel;
        if (showLabel) {
          le.sprite.position.set(
            info.worldPos.x,
            info.worldPos.y + le.yOffset,
            info.worldPos.z
          );
          const sc = THREE.MathUtils.clamp(camDist * 0.042, 1.1, 145);
          le.sprite.scale.set(sc * 4.2, sc * 0.92, 1);
          const fade = THREE.MathUtils.clamp(1 - (camDist / maxDist) * 0.65, 0.28, 0.88);
          le.mat.opacity = fade;
        }
      }
    }

    // 11. Smoothly apply subtle local metallic fill light strictly when orbiting close to a spacecraft
    // (0.0 on planets, moons, Sun, and comets so planetary crescent night sides stay untouched!)
    const isCloseCraft =
      !flight &&
      !BODY_BY_ID.has(currentFocusId) &&
      !METEOR_SHOWER_BY_ID.has(currentFocusId) &&
      !COMET_BY_ID.has(currentFocusId) &&
      activeCamDist < 8.5;
    const targetFill = isCloseCraft ? 2.1 : 0.0;
    const targetRim = isCloseCraft ? 1.15 : 0.0;
    const fillLerp = Math.min(1, dtSec * 6.0);
    craftFillLight.intensity += (targetFill - craftFillLight.intensity) * fillLerp;
    craftWarmRimLight.intensity += (targetRim - craftWarmRimLight.intensity) * fillLerp;

    composer.render();
    rafId = window.requestAnimationFrame(loop);
  };

  rafId = window.requestAnimationFrame(loop);

  function zoomToOverview() {
    if (activeReplay) stopMissionReplay({ parkAtTarget: false });
    currentFocusId = "sun";
    trackedId = null;
    hasPrevTrackedPos = false;
    isTrackingPaused = false;
    const startCamPos = camera.position.clone();
    const startLookAt = controls.target.clone();
    const midPoint = startCamPos.clone().lerp(new THREE.Vector3(0, 0, 0), 0.45);
    midPoint.y += 180;
    flight = {
      originId: currentFocusId,
      originName: "Solar System",
      destId: "sun",
      destName: "Solar System",
      destHostBodyId: "sun",
      startCamPos,
      midPoint,
      startLookAt,
      arriveYaw: 0.62,
      arrivePitch: 0.56,
      arriveDist: 1480,
      targetRightShift: 55,
      totalKm: 0,
      baseDurationSec: 1.1,
      progress: 0,
    };
    onFlightUpdate?.({
      inFlight: false,
      originName: "Solar System",
      destName: "Solar System",
      destId: "sun",
      speedKms: 0,
      remainingKm: 0,
      etaSec: 0,
      progress: 1,
    });
  }

  return {
    flyTo,
    zoomToOverview,
    zoomByFactor: applyZoomFactor,
    setContinuousZoom,
    setThrottle,
    setTrackingPaused,
    setCategoryFilter,
    setLayerVisibility,
    setEarthSatellites,
    setNearEarthAsteroids,
    selectObjectById,
    setOrbitRingVisible,
    snapToLiveNow,
    setSimulationDate,
    setTimeScaleMode,
    setOrbitPlaying,
    getSimState,
    startMissionReplay,
    setReplayPaused,
    setReplaySpeed,
    seekMissionReplay,
    restartMissionReplay,
    stopMissionReplay,
    getLiveTelemetry,
    getFocusId: () => currentFocusId,
    dispose() {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      clearReplayVisuals();
      controls.removeEventListener("start", handleControlsStart);
      controls.removeEventListener("end", handleControlsEnd);
      controls.dispose();
      domEl.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      domEl.removeEventListener("dblclick", handleDoubleClick);
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      clearSelectedOrbitRing();
      kuiperBeltParticles.geometry.dispose();
      kuiperBeltParticles.material.dispose();
      oortCloudParticles.geometry.dispose();
      oortCloudParticles.material.dispose();
      zodiacalGasVeil.group.traverse((n) => {
        if (n.geometry) n.geometry.dispose();
      });
      zodiacalGasVeil.material.dispose();
      heliosphereEnvelope.dispose();
      selectionBorderTex.dispose();
      selectionShadowMat.dispose();
      for (let i = 0; i < labelEntries.length; i += 1) {
        labelEntries[i].tex.dispose();
        labelEntries[i].mat.dispose();
      }
      disposeEarthCloudMeshes();
      clearNeoMeshes();
      // Full GPU scene cleanup + forceContextLoss so Solar System never leaks WebGL contexts into CesiumJS
      const disposedTex = new Set();
      scene.traverse((node) => {
        if (node.geometry && typeof node.geometry.dispose === "function") {
          node.geometry.dispose();
        }
        const mats = Array.isArray(node.material)
          ? node.material
          : node.material
            ? [node.material]
            : [];
        for (const mat of mats) {
          for (const key of [
            "map",
            "bumpMap",
            "normalMap",
            "roughnessMap",
            "metalnessMap",
            "emissiveMap",
            "alphaMap",
          ]) {
            const t = mat[key];
            if (t && !disposedTex.has(t) && typeof t.dispose === "function") {
              disposedTex.add(t);
              t.dispose();
            }
          }
          if (mat.uniforms) {
            for (const u of Object.values(mat.uniforms)) {
              const v = u?.value;
              if (v?.isTexture && !disposedTex.has(v)) {
                disposedTex.add(v);
                v.dispose();
              }
            }
          }
          if (typeof mat.dispose === "function") mat.dispose();
        }
      });
      envRt.dispose();
      bloomPass.dispose();
      composer.renderTarget1?.dispose();
      composer.renderTarget2?.dispose();
      composer.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    },
  };
}
