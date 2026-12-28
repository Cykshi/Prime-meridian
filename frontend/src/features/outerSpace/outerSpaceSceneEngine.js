import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import {
  OUTER_SPACE_OBJECTS,
  OUTER_SPACE_TEXTURE_URLS,
} from "./outerSpaceCatalog.js";
import { computeSchwarzschildDilation } from "../../physics/physicsConstants.js";
import {
  ALL_TRACKED_GALAXY_IDS,
  EXTERNAL_GALAXY_IDS,
  LOCAL_GROUP_BARYCENTER_SCENE,
  computeCosmicState,
  evalGalaxySceneInto,
  getGalaxyStateAtEpoch,
  sampleGalaxyPathScene,
} from "../../utils/cosmologyPhysics.js";
import {
  J2000_JD,
  computeExoSystemDaysPerSec,
  evalKeplerOrbitInto,
  sampleKeplerOrbitCurve,
} from "../../utils/keplerOrbit.js";
import {
  createBlackHoleObject,
  createCircularStarPointTexture,
  createCosmicWebObject,
  createExoplanetObject,
  createHabitableZoneRing,
  createNasaHostStarfieldPoints,
  createOuterSpaceBackdrop,
  createPulsarObject,
  createSoftGlowTexture,
  createSpectralStarObject,
  createVolumetricGalaxyObject,
  createVolumetricNebulaObject,
  createVolumetricPuffTexture,
} from "./outerSpaceShaders.js";
import { createSolMiniSystem } from "./solMiniSystem.js";

export const OUTER_SPACE_ENGINE_REV = Date.now();

const GLOBAL_MAX_DISTANCE = 42000;

function createRng(seedInit) {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildKeplerHairlineOrbit(
  el,
  mapFn,
  colorHex = "#cbd5e1",
  opacity = 0.2
) {
  const sampled = sampleKeplerOrbitCurve(el, mapFn, 160);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(sampled.positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  return new THREE.Line(geo, mat);
}

function disposeObjectTree(root, protectedTextures) {
  root.traverse((node) => {
    if (node.geometry && typeof node.geometry.dispose === "function") {
      node.geometry.dispose();
    }
    const mats = Array.isArray(node.material)
      ? node.material
      : node.material
        ? [node.material]
        : [];
    for (const mat of mats) {
      if (mat.map && !protectedTextures.has(mat.map)) {
        mat.map.dispose();
      }
      if (typeof mat.dispose === "function") {
        mat.dispose();
      }
    }
  });
}

/**
 * Photorealistic 60fps Three.js Outer Space Deep-Universe Engine
 * Zero square pixels, zero floating 3D text labels, zero 3D selection circles.
 */
export function createOuterSpaceEngine(container, callbacks) {
  const {
    onFlightUpdate,
    onSelectObject,
    onEmptyClick,
    onHoverChange,
    onArrival,
    onBlackHoleTelemetry,
  } = callbacks;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#000000");

  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);
  let cachedViewW = width;
  let cachedViewH = height;
  // Generous near/far planes prevent close-up mini-system clipping AND far deep-field +10 Gyr clipping
  const camera = new THREE.PerspectiveCamera(46, width / height, 0.2, 380000);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  // Cap DPR at 1.25 for crisp visuals without 4x retina fragment fill bottlenecks
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.25);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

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
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2))),
    0.34,
    0.46,
    1.12 // Strict HDR photographic bloom: ONLY black hole photon rings, hot star cores & pulsar beams
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  // Ultra-low ambient light (0.06) so exoplanets & star systems keep deep sculptural day/night contrast
  scene.add(new THREE.AmbientLight("#64748b", 0.06));

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const texLoader = new THREE.TextureLoader();
  const loadedTextures = [];
  const loadPhotoTex = (key) => {
    const url = OUTER_SPACE_TEXTURE_URLS[key];
    const tex = texLoader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    loadedTextures.push(tex);
    return tex;
  };

  const circularStarTex = createCircularStarPointTexture();
  const puffTex = createVolumetricPuffTexture();
  loadedTextures.push(circularStarTex, puffTex);
  const protectedTextures = new Set([circularStarTex, puffTex]);

  // === 1. REAL MILKY WAY SKYBOX + CIRCULAR FOREGROUND PARALLAX STARFIELD ===
  const milkyWaySkyTex = loadPhotoTex("milky_way");
  const backdropGroup = createOuterSpaceBackdrop(
    milkyWaySkyTex,
    circularStarTex
  );
  scene.add(backdropGroup);

  // === 2. LAYER GROUPS & UNIFIED OBJECT REGISTRY ===
  const layerGroups = {
    stars: new THREE.Group(),
    nebulae: new THREE.Group(),
    blackHoles: new THREE.Group(),
    galaxies: new THREE.Group(),
    cosmicWeb: new THREE.Group(),
  };
  Object.values(layerGroups).forEach((g) => scene.add(g));

  // Distant Cosmic Web / Local Supercluster Filaments
  const cosmicWebMesh = createCosmicWebObject(circularStarTex);
  layerGroups.cosmicWeb.add(cosmicWebMesh);

  // Unified object registry: Map<id, entry>
  const objectRegistry = new Map();
  const animatedStarMaterials = [];
  const animatedExoplanetMaterials = [];
  const animatedBlackHoles = [];
  const animatedPulsars = [];
  const animatedJetMaterials = [];
  const orbitingBodies = [];
  let milkyWayGroup = null;

  // Dynamic NASA Exoplanet Archive state (4,877 host stars + isolated Solar-System-style 3D orbital mount)
  let nasaCatalog = null;
  let nasaStarfieldPoints = null;
  const userLayerPrefs = {
    stars: true,
    labels: true,
    nebulae: true,
    tracks: false,
    blackHoles: true,
    galaxies: true,
    cosmicWeb: true,
    habitableZone: true,
  };
  let activeStarSystemHostId = null; // Active host system mounted in-place inside the live Milky Way (NEVER hides the galaxy!)
  const staticStarGroups = new Map();
  const flagshipHzRingByHostId = new Map();
  const flagshipHzOuterByHostId = new Map();

  // Crisp 3D floating name-tag labels (galaxies styled with 2-line name + real distance subtitle & screen-space decluttering)
  const labelsGroup = new THREE.Group();
  labelsGroup.visible = true;
  scene.add(labelsGroup);
  const staticLabelEntries = [];
  const dynamicLabelEntries = [];

  function getLabelColorForObject(obj) {
    if (obj.id === "milky-way") return "#fef3c7";
    if (obj.id === "andromeda" || obj.id === "triangulum") return "#a7f3d0";
    if (obj.id === "lmc" || obj.id === "smc") return "#cbd5e1";
    if (obj.inHabitableZone || obj.hasHabitableZonePlanet) return "#6ee7b7";
    if (obj.category === "black-holes") return "#fde68a";
    if (obj.category === "galaxies") return "#e9d5ff";
    if (obj.category === "nebulae") return "#fbcfe8";
    if (obj.category === "exoplanets") return "#bae6fd";
    return "#f1f5f9";
  }

  function isGalaxyLandmark(obj) {
    return (
      obj.category === "galaxies" ||
      obj.id === "m87-star" ||
      obj.id === "ton-618"
    );
  }

  function createNameTagSprite(text, colorHex = "#f1f5f9", subtitle = "") {
    const hasSub = Boolean(subtitle);
    const canvas = document.createElement("canvas");
    canvas.width = hasSub ? 420 : 320;
    canvas.height = hasSub ? 82 : 56;
    const ctx = canvas.getContext("2d");
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(2, 6, 18, 0.98)";
    ctx.shadowBlur = 8;

    if (hasSub) {
      ctx.font = '700 22px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = colorHex;
      ctx.fillText(String(text || "").toUpperCase().slice(0, 28), 210, 28);
      ctx.font = '500 15px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = "rgba(203, 213, 225, 0.88)";
      ctx.fillText(String(subtitle).slice(0, 32), 210, 58);
    } else {
      ctx.font = '600 20px "Inter", "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = colorHex;
      ctx.fillText(String(text || "").toUpperCase().slice(0, 26), 160, 28);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: hasSub ? 0.92 : 0.84,
      depthTest: false,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = hasSub ? 32 : 30;
    return { sprite, tex, mat, aspect: canvas.width / canvas.height, isGalaxyTag: hasSub };
  }

  function registerLabelForObject(obj, targetList) {
    if (!obj) return;
    const galaxyMark = isGalaxyLandmark(obj);
    const subtitle = galaxyMark
      ? obj.id === "milky-way"
        ? "Home Galaxy"
        : obj.distanceLabel || ""
      : "";
    const tag = createNameTagSprite(obj.name, getLabelColorForObject(obj), subtitle);
    labelsGroup.add(tag.sprite);
    const yOffset =
      obj.id === "milky-way"
        ? 280
        : obj.id === "solar-system"
          ? solMiniSystem.outerRadius * 0.98 + 2.4
          : obj.category === "galaxies"
            ? (obj.sceneRadius || 120) * 0.68 + 26
            : obj.id === "m87-star" || obj.id === "ton-618"
              ? (obj.sceneRadius || 24) * 2.8 + 45
              : (obj.sceneRadius || 4) * 1.32 + 1.2;
    targetList.push({
      id: obj.id,
      obj,
      yOffset,
      ...tag,
    });
  }

  let mountedDynamicHostId = null;
  let dynamicSysRoot = null;
  let dynamicHostBasePos = null;
  const dynamicSystemGroup = new THREE.Group();
  layerGroups.stars.add(dynamicSystemGroup);
  // Permanently mounted 6-layer mini Solar System (attached as child of the Milky Way `solar-system` anchor node)
  const solMiniSystem = createSolMiniSystem(circularStarTex, { scale: 0.28 });
  let dynamicHzRing = null;
  let dynamicHzOuterRadius = 0;
  const dynamicEntryIds = [];
  const dynamicStarMaterials = [];
  const dynamicExoplanetMaterials = [];
  const dynamicOrbitingBodies = [];

  const TRACKED_GALAXY_SET = new Set(ALL_TRACKED_GALAXY_IDS);
  const initialPosForObj = (obj) =>
    TRACKED_GALAXY_SET.has(obj.id)
      ? getGalaxyStateAtEpoch(obj.id, 0, "merger").posScene
      : obj.scenePos;

  // First pass: construct top-level & host objects (Milky Way, galaxies, black holes, nebulae, stars)
  for (const obj of OUTER_SPACE_OBJECTS) {
    if (obj.orbitRadius) continue;
    const initPos = initialPosForObj(obj);

    if (obj.kind === "milky-way") {
      const mw = createVolumetricGalaxyObject(obj, circularStarTex, puffTex);
      mw.group.position.set(initPos[0], initPos[1], initPos[2]);
      mw.group.rotation.order = "XZY";
      mw.group.rotation.set(0.21, 0, -0.09);
      layerGroups.galaxies.add(mw.group);
      milkyWayGroup = mw.group;
      objectRegistry.set(obj.id, {
        obj,
        group: mw.group,
        hitSphere: null,
        basePos: new THREE.Vector3(...initPos),
        worldPos: new THREE.Vector3(...initPos),
        layerKey: "galaxies",
      });
    } else if (obj.kind === "galaxy" || obj.kind === "galaxy-plane") {
      const gal = createVolumetricGalaxyObject(obj, circularStarTex, puffTex);
      gal.group.position.set(initPos[0], initPos[1], initPos[2]);
      layerGroups.galaxies.add(gal.group);
      if (gal.jetMaterial) {
        animatedJetMaterials.push(gal.jetMaterial);
      }
      objectRegistry.set(obj.id, {
        obj,
        group: gal.group,
        hitSphere: gal.hitSphere,
        basePos: new THREE.Vector3(...initPos),
        worldPos: new THREE.Vector3(...initPos),
        layerKey: "galaxies",
      });
    } else if (obj.kind === "black-hole") {
      const bh = createBlackHoleObject(obj, milkyWaySkyTex);
      bh.group.position.set(initPos[0], initPos[1], initPos[2]);
      // Give M87 (Virgo giant elliptical host) & TON 618 subtle host-galaxy halos so they read unmistakably in wide Overview
      if (obj.id === "m87-star" || obj.id === "ton-618") {
        const hostHaloTex = createSoftGlowTexture(
          obj.id === "m87-star" ? [1.0, 0.92, 0.78] : [1.0, 0.96, 0.76],
          obj.id === "m87-star" ? [0.92, 0.72, 0.45] : [0.85, 0.65, 0.95]
        );
        loadedTextures.push(hostHaloTex);
        const hostHalo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: hostHaloTex,
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: obj.id === "m87-star" ? 0.52 : 0.44,
            depthWrite: false,
          })
        );
        const hScale = obj.id === "m87-star" ? 420 : 360;
        hostHalo.scale.set(hScale, hScale * 0.82, 1);
        bh.group.add(hostHalo);
      }
      layerGroups.blackHoles.add(bh.group);
      bh.group.updateMatrixWorld(true);
      bh.obj = obj;
      bh.worldPos = new THREE.Vector3(...initPos);
      animatedBlackHoles.push(bh);
      objectRegistry.set(obj.id, {
        obj,
        group: bh.group,
        hitSphere: bh.hitSphere,
        basePos: new THREE.Vector3(...initPos),
        worldPos: bh.worldPos,
        layerKey: "blackHoles",
      });
    } else if (obj.kind === "pulsar") {
      const p = createPulsarObject(obj);
      p.group.position.set(initPos[0], initPos[1], initPos[2]);
      layerGroups.blackHoles.add(p.group);
      animatedPulsars.push(p);
      objectRegistry.set(obj.id, {
        obj,
        group: p.group,
        hitSphere: p.hitSphere,
        basePos: new THREE.Vector3(...initPos),
        worldPos: new THREE.Vector3(...initPos),
        layerKey: "blackHoles",
      });
    } else if (obj.kind === "nebula") {
      const neb = createVolumetricNebulaObject(obj, circularStarTex, puffTex);
      neb.group.position.set(initPos[0], initPos[1], initPos[2]);
      layerGroups.nebulae.add(neb.group);
      objectRegistry.set(obj.id, {
        obj,
        group: neb.group,
        hitSphere: neb.hitSphere,
        basePos: new THREE.Vector3(...initPos),
        worldPos: new THREE.Vector3(...initPos),
        layerKey: "nebulae",
      });
    } else if (obj.id === "solar-system") {
      // Mount the layered mini Solar System permanently as a child of the live Milky Way `solar-system` anchor node
      // (zero oversized white billboard glare covering the orbits; strictly bound to its galactic orbit around Sgr A*)
      const solAnchorGroup = new THREE.Group();
      solAnchorGroup.position.set(initPos[0], initPos[1], initPos[2]);
      solAnchorGroup.add(solMiniSystem.group);

      const solHitSphere = new THREE.Mesh(
        new THREE.SphereGeometry(solMiniSystem.outerRadius * 0.92, 16, 12),
        new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false,
          colorWrite: false,
        })
      );
      solHitSphere.userData = { id: obj.id, objectId: obj.id, kind: "star" };
      solAnchorGroup.add(solHitSphere);

      layerGroups.stars.add(solAnchorGroup);
      staticStarGroups.set(obj.id, solAnchorGroup);
      objectRegistry.set(obj.id, {
        obj,
        group: solAnchorGroup,
        hitSphere: solHitSphere,
        basePos: new THREE.Vector3(...initPos),
        worldPos: new THREE.Vector3(...initPos),
        layerKey: "stars",
      });
    } else if (obj.kind === "star") {
      const st = createSpectralStarObject(obj);
      st.group.position.set(initPos[0], initPos[1], initPos[2]);
      // Add local PointLight for exoplanet host stars so orbiting worlds have real day/night crescent lighting!
      const hasOrbitingChildren = OUTER_SPACE_OBJECTS.some(
        (c) => c.parentId === obj.id && c.orbitRadius
      );
      if (hasOrbitingChildren) {
        const starLight = new THREE.PointLight(obj.color || "#ffffff", 2.8, 95, 1.2);
        st.group.add(starLight);
      }
      layerGroups.stars.add(st.group);
      staticStarGroups.set(obj.id, st.group);
      animatedStarMaterials.push(st.material);
      objectRegistry.set(obj.id, {
        obj,
        group: st.group,
        hitSphere: st.hitSphere,
        basePos: new THREE.Vector3(...initPos),
        worldPos: new THREE.Vector3(...initPos),
        layerKey: "stars",
      });
    }
  }

  // Real orbital periods (days) & eccentricities for flagship exoplanet systems (Kepler's 2nd & 3rd Law)
  const FLAGSHIP_EXO_PERIODS_DAYS = {
    "proxima-b": { periodDays: 11.186, e: 0.02, aAU: 0.0485 },
    "trappist-1b": { periodDays: 1.5109, e: 0.0062, aAU: 0.01154 },
    "trappist-1c": { periodDays: 2.4219, e: 0.0065, aAU: 0.0158 },
    "trappist-1d": { periodDays: 4.0492, e: 0.0084, aAU: 0.02227 },
    "trappist-1e": { periodDays: 6.101, e: 0.0051, aAU: 0.02925 },
    "trappist-1f": { periodDays: 9.2075, e: 0.0101, aAU: 0.03849 },
    "trappist-1g": { periodDays: 12.3524, e: 0.0021, aAU: 0.04683 },
    "trappist-1h": { periodDays: 18.7679, e: 0.0057, aAU: 0.06189 },
    "kepler-186f": { periodDays: 129.944, e: 0.04, aAU: 0.432 },
    "hd-189733b": { periodDays: 2.2186, e: 0.004, aAU: 0.031 },
  };
  const flagshipDaysPerSecByHost = new Map();
  {
    const byHost = new Map();
    for (const obj of OUTER_SPACE_OBJECTS) {
      if (!obj.orbitRadius || !obj.parentId) continue;
      const spec = FLAGSHIP_EXO_PERIODS_DAYS[obj.id];
      const pd = spec?.periodDays || obj.orbitPeriodSec || 40;
      if (!byHost.has(obj.parentId)) byHost.set(obj.parentId, []);
      byHost.get(obj.parentId).push({ periodDays: pd });
    }
    for (const [hid, list] of byHost.entries()) {
      flagshipDaysPerSecByHost.set(hid, computeExoSystemDaysPerSec(list));
    }
  }

  const exoKeplerScratch = {
    xAu: 0,
    yAu: 0,
    zAu: 0,
    rAU: 0,
    rScene: 0,
    sx: 0,
    sy: 0,
    sz: 0,
    nu: 0,
    E: 0,
    M: 0,
    velocityKms: 0,
  };

  // Second pass: construct orbiting exoplanets & binary companions (TRAPPIST-1b..1h, Proxima b, Kepler-186f, HD 189733b, Sirius B)
  for (const obj of OUTER_SPACE_OBJECTS) {
    if (!obj.orbitRadius || !obj.parentId) continue;
    const parentEntry = objectRegistry.get(obj.parentId);
    if (!parentEntry) continue;

    const fSpec = FLAGSHIP_EXO_PERIODS_DAYS[obj.id];
    const keplerEl = {
      aAU: fSpec?.aAU || obj.orbitRadius,
      e: fSpec?.e || 0,
      incRad: 0,
      raanRad: 0,
      argPeriRad: 0,
      M0Rad: obj.orbitPhase || 0,
      periodDays: fSpec?.periodDays || obj.orbitPeriodSec || 40,
      epochJD: J2000_JD,
    };
    const linearRatio = obj.orbitRadius / keplerEl.aAU;
    const mapFlagshipAu = (rAU) => rAU * linearRatio;

    const orbitLine = buildKeplerHairlineOrbit(keplerEl, mapFlagshipAu, "#cbd5e1", 0.22);
    parentEntry.group.add(orbitLine);

    const built =
      obj.kind === "star"
        ? createSpectralStarObject(obj)
        : createExoplanetObject(obj, parentEntry.obj);
    if (obj.kind === "star" && built.material) {
      animatedStarMaterials.push(built.material);
    }
    if (built.materials) {
      for (const m of built.materials) {
        if (m.uniforms?.uTime) animatedExoplanetMaterials.push(m);
      }
    }

    evalKeplerOrbitInto(keplerEl, J2000_JD, mapFlagshipAu, exoKeplerScratch);
    built.group.position.set(exoKeplerScratch.sx, exoKeplerScratch.sy, exoKeplerScratch.sz);
    parentEntry.group.add(built.group);

    const worldPos = new THREE.Vector3(
      parentEntry.worldPos.x + exoKeplerScratch.sx,
      parentEntry.worldPos.y + exoKeplerScratch.sy,
      parentEntry.worldPos.z + exoKeplerScratch.sz
    );
    const entry = {
      obj,
      group: built.group,
      mesh: built.mesh,
      hitSphere: built.hitSphere,
      parentPos: parentEntry.worldPos,
      worldPos,
      orbitLine,
      keplerEl,
      mapAu: mapFlagshipAu,
      daysPerSec: flagshipDaysPerSecByHost.get(obj.parentId) || 1.0,
      starPosMaterials: built.materials
        ? built.materials.filter((m) => m.uniforms?.uStarWorldPos)
        : [],
      layerKey: "stars",
    };
    objectRegistry.set(obj.id, entry);
    orbitingBodies.push(entry);
  }

  // === 2B. COSMIC EXPANSION & GALACTIC KINEMATICS PARTITIONING ===
  // Single source of truth (`getGalaxyStateAtEpoch`):
  //   - MW, LMC, SMC, M31, M33 live in the shared MW–M31 barycentric Local Group frame (NEVER scale with a(t))
  //   - External galaxies (Centaurus A, Whirlpool, Sombrero, M87, TON 618) expand strictly radially in physical units first!
  const UNBOUND_DEEP_FIELD_IDS = new Set(EXTERNAL_GALAXY_IDS);
  const galacticBoundEntries = [];
  const unboundDeepFieldEntries = [];
  const unboundTintMaterials = [];
  const milkyWayTintMaterials = [];
  const andromedaTintMaterials = [];
  const milkyWayEntry = objectRegistry.get("milky-way") || null;
  const sgrAEntry = objectRegistry.get("sagittarius-a") || null;
  const solEntry = objectRegistry.get("solar-system") || null;
  const lmcEntry = objectRegistry.get("lmc") || null;
  const smcEntry = objectRegistry.get("smc") || null;
  const andromedaEntry = objectRegistry.get("andromeda") || null;
  const triangulumEntry = objectRegistry.get("triangulum") || null;

  function collectOpacityTargets(group) {
    const targets = [];
    if (!group) return targets;
    group.traverse((node) => {
      const mat = node.material;
      if (!mat) return;
      if (mat.uniforms?.uOpacity) {
        targets.push({ type: "uniform", uniform: mat.uniforms.uOpacity, base: mat.uniforms.uOpacity.value });
      } else if (typeof mat.opacity === "number" && mat.colorWrite !== false) {
        targets.push({ type: "prop", mat, base: mat.opacity });
      }
    });
    return targets;
  }

  function applyGroupOpacity(entry, targets, opacityFactor) {
    if (!entry) return;
    const clamped = Math.max(0, Math.min(1, opacityFactor));
    entry.group.visible = clamped > 0.015;
    entry.cosmicOpacity = clamped;
    for (let i = 0; i < targets.length; i += 1) {
      const t = targets[i];
      if (t.type === "uniform") {
        t.uniform.value = t.base * clamped;
      } else {
        t.mat.opacity = t.base * clamped;
      }
    }
  }

  const lmcOpacityTargets = collectOpacityTargets(lmcEntry?.group);
  const smcOpacityTargets = collectOpacityTargets(smcEntry?.group);

  if (milkyWayGroup) {
    milkyWayGroup.traverse((node) => {
      if (node.material?.uniforms?.uTint) {
        milkyWayTintMaterials.push(node.material.uniforms.uTint.value);
      }
    });
  }
  if (andromedaEntry) {
    andromedaEntry.group.traverse((node) => {
      if (node.material?.uniforms?.uTint) {
        andromedaTintMaterials.push(node.material.uniforms.uTint.value);
      }
    });
  }

  for (const entry of objectRegistry.values()) {
    if (!entry.basePos || entry.obj.orbitRadius) continue;
    const id = entry.obj.id;
    if (
      id === "milky-way" ||
      id === "sagittarius-a" ||
      id === "andromeda" ||
      id === "triangulum" ||
      id === "lmc" ||
      id === "smc"
    ) {
      continue;
    }
    if (UNBOUND_DEEP_FIELD_IDS.has(id)) {
      unboundDeepFieldEntries.push(entry);
      entry.group.traverse((node) => {
        if (node.material?.uniforms?.uTint) {
          unboundTintMaterials.push(node.material.uniforms.uTint.value);
        }
      });
    } else {
      galacticBoundEntries.push({ entry });
    }
  }

  // Warm Pop-II spheroidal remnant bulge that crossfades in during Milkomeda coalescence (~6.4 -> 8.2 Gyr)
  const milkomedaBulgeTex = createSoftGlowTexture([1.0, 0.94, 0.80], [0.95, 0.68, 0.36]);
  loadedTextures.push(milkomedaBulgeTex);
  const milkomedaBulgeMat = new THREE.SpriteMaterial({
    map: milkomedaBulgeTex,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const milkomedaBulgeSprite = new THREE.Sprite(milkomedaBulgeMat);
  milkomedaBulgeSprite.scale.set(1120, 920, 1);
  milkomedaBulgeSprite.visible = false;
  layerGroups.galaxies.add(milkomedaBulgeSprite);

  // === COSMIC TIME MACHINE 3D PATHS (SAMPLED STRICTLY FROM `getGalaxyStateAtEpoch`) ===
  const cosmicVisualsGroup = new THREE.Group();
  cosmicVisualsGroup.visible = false;
  scene.add(cosmicVisualsGroup);

  const m31PathMat = new THREE.LineDashedMaterial({
    color: "#34d399",
    transparent: true,
    opacity: 0.44,
    dashSize: 64,
    gapSize: 36,
    depthWrite: false,
  });
  const mwPathMat = new THREE.LineBasicMaterial({
    color: "#fbbf24",
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const m33PathMat = new THREE.LineBasicMaterial({
    color: "#2dd4bf",
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const lmcPathMat = new THREE.LineBasicMaterial({
    color: "#f59e0b",
    transparent: true,
    opacity: 0.30,
    depthWrite: false,
  });
  const smcPathMat = new THREE.LineBasicMaterial({
    color: "#94a3b8",
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const externalTrailMat = new THREE.LineBasicMaterial({
    color: "#a78bfa",
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const externalAnchorMat = new THREE.SpriteMaterial({
    map: circularStarTex,
    color: "#c4b5fd",
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });

  let m31PathLine = null;
  let mwPathLine = null;
  let m33PathLine = null;
  let lmcPathLine = null;
  let smcPathLine = null;

  function buildPathLineFromSampler(galaxyId, outcome, mat, opts, dashed = false) {
    const samples = sampleGalaxyPathScene(galaxyId, outcome, opts);
    const rawPts = samples.map(
      (s) => new THREE.Vector3(s.posScene[0], s.posScene[1], s.posScene[2])
    );
    // Smooth centripetal Catmull-Rom resampling eliminates polygonal kinks while passing directly through precomputed points
    const smoothPts =
      rawPts.length >= 4
        ? new THREE.CatmullRomCurve3(rawPts, false, "centripetal").getPoints(260)
        : rawPts;
    const geo = new THREE.BufferGeometry().setFromPoints(smoothPts);
    const line = new THREE.Line(geo, mat);
    if (dashed) line.computeLineDistances();
    line.renderOrder = 6;
    return line;
  }

  function disposeLineRef(line) {
    if (!line) return;
    cosmicVisualsGroup.remove(line);
    line.geometry.dispose();
  }

  function rebuildLocalGroupPaths(outcome) {
    disposeLineRef(m31PathLine);
    disposeLineRef(mwPathLine);
    disposeLineRef(m33PathLine);
    disposeLineRef(lmcPathLine);
    disposeLineRef(smcPathLine);

    m31PathLine = buildPathLineFromSampler("andromeda", outcome, m31PathMat, { samples: 200 }, true);
    mwPathLine = buildPathLineFromSampler("milky-way", outcome, mwPathMat, { samples: 120 }, false);
    m33PathLine = buildPathLineFromSampler("triangulum", outcome, m33PathMat, { samples: 200 }, false);
    lmcPathLine = buildPathLineFromSampler(
      "lmc",
      outcome,
      lmcPathMat,
      { minYears: 0, maxYears: 2.4e9, samples: 160 },
      false
    );
    smcPathLine = buildPathLineFromSampler(
      "smc",
      outcome,
      smcPathMat,
      { minYears: 0, maxYears: 2.4e9, samples: 160 },
      false
    );

    cosmicVisualsGroup.add(m31PathLine, mwPathLine, m33PathLine, lmcPathLine, smcPathLine);
  }
  rebuildLocalGroupPaths("merger");

  // Unbound External Galaxies: tiny `Today` anchor dot + faint straight radial expansion trail (ZERO circular arcs!)
  const externalRadialTrails = [];
  for (let i = 0; i < unboundDeepFieldEntries.length; i += 1) {
    const entry = unboundDeepFieldEntries[i];
    const p0 = getGalaxyStateAtEpoch(entry.obj.id, 0, "merger").posScene;
    const anchorDot = new THREE.Sprite(externalAnchorMat);
    anchorDot.position.set(p0[0], p0[1], p0[2]);
    anchorDot.scale.set(78, 78, 1);
    anchorDot.renderOrder = 7;
    cosmicVisualsGroup.add(anchorDot);

    const trailPosArr = new Float32Array([p0[0], p0[1], p0[2], p0[0], p0[1], p0[2]]);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute("position", new THREE.BufferAttribute(trailPosArr, 3));
    const trailLine = new THREE.Line(trailGeo, externalTrailMat);
    trailLine.frustumCulled = false;
    trailLine.renderOrder = 5;
    cosmicVisualsGroup.add(trailLine);

    externalRadialTrails.push({
      id: entry.obj.id,
      entry,
      anchorDot,
      trailGeo,
      trailLine,
      trailPosArr,
    });
  }

  // Milky Way galactic pole axis matching milkyWayGroup tilt (0.21, 0, -0.09)
  const galacticSpinAxis = new THREE.Vector3(0, 1, 0)
    .applyEuler(new THREE.Euler(0.21, 0, -0.09, "XZY"))
    .normalize();
  const baseWebLineColor = new THREE.Color("#94a3b8");
  const baseWebPtColor = new THREE.Color("#cbd5e1");
  const redshiftWarmTint = new THREE.Color("#ffbfa0");
  const mergerWarmEllipticalTint = new THREE.Color("#ffe0b8");
  const tmpTintColor = new THREE.Color(1, 1, 1);
  const tmpMwTintColor = new THREE.Color(1, 1, 1);
  const mwPosSceneVec = new THREE.Vector3(0, 0, 0);
  const scratchGalState = { sx: 0, sy: 0, sz: 0, opacity: 1, mergedFraction: 0, active: true };

  let currentCosmicDeltaYears = 0;
  let currentCosmicOutcome = "merger";
  let cosmicStateCache = computeCosmicState(0, "merger");

  function setCosmicDeltaYears(deltaYears) {
    const safeVal = Number.isFinite(deltaYears) ? deltaYears : 0;
    if (safeVal !== currentCosmicDeltaYears) {
      currentCosmicDeltaYears = safeVal;
      cosmicStateCache = computeCosmicState(currentCosmicDeltaYears, currentCosmicOutcome);
    }
  }

  function setCosmicOutcome(outcome) {
    const next = outcome === "flyby" ? "flyby" : "merger";
    if (next === currentCosmicOutcome) return;
    currentCosmicOutcome = next;
    cosmicStateCache = computeCosmicState(currentCosmicDeltaYears, currentCosmicOutcome);
    rebuildLocalGroupPaths(currentCosmicOutcome);
  }

  // Register floating 3D name tags for all flagship objects (shown ONLY when `Labels` is toggled ON)
  for (const entry of objectRegistry.values()) {
    registerLabelForObject(entry.obj, staticLabelEntries);
  }

  // === 3. WARP STAR-STREAK TRAILS DURING INTERSTELLAR / INTERGALACTIC FLIGHT ===
  const STREAK_COUNT = 160;
  const streakPos = new Float32Array(STREAK_COUNT * 2 * 3);
  const streakMeta = [];
  {
    const rng = createRng(55201);
    for (let i = 0; i < STREAK_COUNT; i += 1) {
      const a = rng() * Math.PI * 2;
      const r = 1.8 + rng() * 18;
      streakMeta.push({
        x: Math.cos(a) * r,
        y: Math.sin(a) * r,
        z: -4 - rng() * 58,
        speed: 0.7 + rng() * 0.9,
      });
    }
  }
  const streakGeo = new THREE.BufferGeometry();
  streakGeo.setAttribute("position", new THREE.BufferAttribute(streakPos, 3));
  const streakMat = new THREE.LineBasicMaterial({
    color: "#e2e8f0",
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const streakLines = new THREE.LineSegments(streakGeo, streakMat);
  streakLines.frustumCulled = false;
  camera.add(streakLines);
  scene.add(camera);

  // === 3B. SUBTLE DISTANT CLICK-TO-SELECT GLOW (Mirrors Solar System: glows afar, vanishes on flight/arrival!) ===
  const selectionBorderTex = (() => {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const cx = size * 0.5;
    const cy = size * 0.5;
    const r = size * 0.36;

    const glow = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, r * 1.32);
    glow.addColorStop(0.0, "rgba(0, 0, 0, 0)");
    glow.addColorStop(0.42, "rgba(2, 6, 18, 0.42)");
    glow.addColorStop(0.55, "rgba(125, 211, 252, 0.24)");
    glow.addColorStop(0.76, "rgba(56, 189, 248, 0.08)");
    glow.addColorStop(1.0, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);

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
  selectionShadowHalo.renderOrder = 25;
  scene.add(selectionShadowHalo);

  // === 4. NATIVE ORBITCONTROLS (ZOOM-TO-CURSOR, SCREEN-SPACE PANNING) + DELTA-ONLY TRACKING ===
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
  controls.minDistance = 1.6;
  controls.maxDistance = GLOBAL_MAX_DISTANCE;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 1.05;
  controls.panSpeed = 0.95;

  // Initial Milky Way 3/4 overview (user-owned target immediately after mount)
  controls.target.set(0, 0, 0);
  camera.position.set(
    Math.sin(0.42) * Math.cos(0.56) * 1320,
    Math.sin(0.56) * 1320,
    Math.cos(0.42) * Math.cos(0.56) * 1320
  );
  controls.update();

  let currentFocusId = "milky-way";
  let trackedId = null;
  let selectedId = null;
  let hoveredId = null;
  let throttleMultiplier = 1.0;
  let isTrackingPaused = false;
  let continuousZoomDir = 0;
  let hasPrevTrackedPos = false;
  const prevTrackedPos = new THREE.Vector3(0, 0, 0);
  const tmpDeltaVec = new THREE.Vector3();
  const tmpCamOffset = new THREE.Vector3();
  const tmpDestTarget = new THREE.Vector3();
  const tmpEndOffset = new THREE.Vector3();
  const tmpEndCamPos = new THREE.Vector3();

  let flight = null;
  let lastHudEmitMs = 0;

  // Cancel any active fly-to immediately on pointer/wheel/pan input so controls NEVER fight the user
  const handleControlsStart = () => {
    if (flight) {
      const destName = flight.destName;
      flight = null;
      onFlightUpdate?.({
        inFlight: false,
        originName: "",
        destName,
        destId: currentFocusId,
        speedLyPerSec: 0,
        remainingLy: 0,
        etaSec: 0,
        progress: 1,
      });
    }
  };
  controls.addEventListener("start", handleControlsStart);
  let lastBhEmitMs = 0;
  let wasNearBlackHole = false;

  function getMinDistanceFor(id) {
    const entry = objectRegistry.get(id);
    if (!entry) return 2.0;
    const o = entry.obj;
    if (o.kind === "milky-way") return 65;
    if (o.kind === "galaxy" || o.kind === "galaxy-plane") return o.sceneRadius * 0.52;
    if (o.kind === "nebula") return o.sceneRadius * 0.48;
    if (o.kind === "black-hole") return o.sceneRadius * 2.1;
    if (o.id === "solar-system") return 7.5;
    return Math.max(1.8, o.sceneRadius * 1.5);
  }

  function computeCosmicDistanceLy(fromObj, toObj) {
    if (!fromObj || !toObj || fromObj.id === toObj.id) return 0;
    const diff = Math.abs((toObj.distanceLy || 0) - (fromObj.distanceLy || 0));
    if (diff > 0.5) return diff;
    // Same host system (e.g. TRAPPIST-1b -> TRAPPIST-1e)
    return 0.0005;
  }

  function syncSceneIsolationVisibility() {
    // NEVER hide or black out the Milky Way, sibling stars, nebulae, black holes, or deep-field galaxies on focus!
    // Every star system, exoplanet, black hole, nebula, and galaxy lives permanently inside its real surroundings.
    layerGroups.galaxies.visible = userLayerPrefs.galaxies;
    layerGroups.blackHoles.visible = userLayerPrefs.blackHoles;
    layerGroups.nebulae.visible = userLayerPrefs.nebulae;
    layerGroups.cosmicWeb.visible = userLayerPrefs.cosmicWeb;
    layerGroups.stars.visible = userLayerPrefs.stars;
    labelsGroup.visible = userLayerPrefs.labels;

    if (nasaStarfieldPoints) nasaStarfieldPoints.visible = userLayerPrefs.stars;
    solMiniSystem.setVisible(userLayerPrefs.stars);
    solMiniSystem.setGreenBeltVisible(userLayerPrefs.habitableZone);
    solMiniSystem.setLabelsVisible(userLayerPrefs.labels);

    for (const grp of staticStarGroups.values()) {
      grp.visible = true;
    }
    for (const [hid, ring] of flagshipHzRingByHostId.entries()) {
      ring.visible = userLayerPrefs.habitableZone && hid === activeStarSystemHostId;
    }
    dynamicSystemGroup.visible = userLayerPrefs.stars && mountedDynamicHostId !== null;
    if (dynamicHzRing) {
      dynamicHzRing.visible = userLayerPrefs.habitableZone && mountedDynamicHostId !== null;
    }
  }

  function clearDynamicStarSystem() {
    if (dynamicSystemGroup.children.length > 0) {
      disposeObjectTree(dynamicSystemGroup, protectedTextures);
      dynamicSystemGroup.clear();
    }
    for (const id of dynamicEntryIds) {
      objectRegistry.delete(id);
    }
    for (const le of dynamicLabelEntries) {
      labelsGroup.remove(le.sprite);
      le.tex.dispose();
      le.mat.dispose();
    }
    dynamicLabelEntries.length = 0;
    dynamicEntryIds.length = 0;
    dynamicStarMaterials.length = 0;
    dynamicExoplanetMaterials.length = 0;
    dynamicOrbitingBodies.length = 0;
    dynamicHzRing = null;
    dynamicHzOuterRadius = 0;
    dynamicSysRoot = null;
    dynamicHostBasePos = null;
    mountedDynamicHostId = null;
  }

  function mountStarSystemForHost(hostId) {
    if (!nasaCatalog || !hostId) return;
    const bundle = nasaCatalog.systemByHostId.get(hostId);
    if (!bundle) return;
    if (mountedDynamicHostId === hostId) return;

    clearDynamicStarSystem();
    mountedDynamicHostId = hostId;

    const { hostObj, rawSystem, planets, orbitMapper } = bundle;
    const hostWorldPos = new THREE.Vector3(...hostObj.scenePos);

    const sysRoot = new THREE.Group();
    sysRoot.position.copy(hostWorldPos);
    dynamicSystemGroup.add(sysRoot);
    dynamicSysRoot = sysRoot;
    dynamicHostBasePos = hostWorldPos.clone();

    const isFlagshipHost = objectRegistry.has(hostId);

    // 1. Mount dynamic Host Star photosphere (plus companion star for binary/multi-star systems)
    if (!isFlagshipHost) {
      const st = createSpectralStarObject(hostObj);
      sysRoot.add(st.group);
      dynamicStarMaterials.push(st.material);

      // Subtle binary companion star if sy_snum >= 2
      if ((hostObj.starCount || 1) >= 2) {
        const compObj = {
          id: `${hostId}-companion`,
          sceneRadius: Math.max(1.3, hostObj.sceneRadius * 0.45),
          starTempK: Math.max(2600, Math.round((hostObj.starTempK || 5200) * 0.72)),
          luminositySolar: Math.max(0.01, (hostObj.luminositySolar || 0.5) * 0.18),
        };
        const comp = createSpectralStarObject(compObj);
        comp.group.position.set(hostObj.sceneRadius * 2.15, 0.4, -hostObj.sceneRadius * 1.1);
        sysRoot.add(comp.group);
        dynamicStarMaterials.push(comp.material);
      }

      objectRegistry.set(hostId, {
        obj: hostObj,
        group: st.group,
        hitSphere: st.hitSphere,
        worldPos: hostWorldPos.clone(),
        layerKey: "stars",
      });
      dynamicEntryIds.push(hostId);
      registerLabelForObject(hostObj, dynamicLabelEntries);
    }

    // 2. Mount Physics-Calculated Kopparapu Habitable Zone ("Green Belt") Ring
    if (!isFlagshipHost && rawSystem.hz && rawSystem.hz.length === 4) {
      const hzInOpt = orbitMapper.mapAu(rawSystem.hz[0]);
      const hzInCons = orbitMapper.mapAu(rawSystem.hz[1]);
      const hzOutCons = orbitMapper.mapAu(rawSystem.hz[2]);
      const hzOutOpt = orbitMapper.mapAu(rawSystem.hz[3]);
      dynamicHzRing = createHabitableZoneRing(hzInOpt, hzInCons, hzOutCons, hzOutOpt);
      dynamicHzRing.visible = userLayerPrefs.habitableZone;
      dynamicHzOuterRadius = hzOutOpt;
      sysRoot.add(dynamicHzRing);
    }

    // 3. Mount EVERY confirmed exoplanet in this star system on exact Keplerian elliptical orbits
    const dynDaysPerSec = computeExoSystemDaysPerSec(planets);
    const hostMassSolar = Number(rawSystem?.sm) > 0 ? Number(rawSystem.sm) : 1.0;

    for (let i = 0; i < planets.length; i += 1) {
      const plObj = planets[i];
      if (objectRegistry.has(plObj.id)) continue; // Already mounted statically as a flagship planet!

      const ecc = Math.max(0, Math.min(0.95, Number(plObj.eccentricity) || 0));
      const incRad = Number.isFinite(plObj.inclinationDeg)
        ? THREE.MathUtils.clamp(((plObj.inclinationDeg - 90) * Math.PI) / 180, -0.28, 0.28)
        : 0;
      const aAU =
        Number.isFinite(plObj.semiMajorAxisAu) && plObj.semiMajorAxisAu > 0
          ? plObj.semiMajorAxisAu
          : plObj.orbitRadius;
      const keplerEl = {
        aAU,
        e: ecc,
        incRad,
        raanRad: 0,
        argPeriRad: 0,
        M0Rad: plObj.orbitPhase || 0,
        periodDays:
          Number.isFinite(plObj.orbitalPeriodDays) && plObj.orbitalPeriodDays > 0
            ? plObj.orbitalPeriodDays
            : null,
        hostMassSolar,
        epochJD: J2000_JD,
      };
      const mapPlanetAu =
        Number.isFinite(plObj.semiMajorAxisAu) && plObj.semiMajorAxisAu > 0 && orbitMapper
          ? orbitMapper.mapAu
          : (r) => r;

      const orbitColor = plObj.inHabitableZone ? "#34d399" : "#cbd5e1";
      const orbitOpacity = plObj.inHabitableZone ? 0.36 : 0.22;
      const orbitLine = buildKeplerHairlineOrbit(
        keplerEl,
        mapPlanetAu,
        orbitColor,
        orbitOpacity
      );
      sysRoot.add(orbitLine);

      const built = createExoplanetObject(plObj, hostObj);
      if (built.materials) {
        for (const m of built.materials) {
          if (m.uniforms?.uTime) dynamicExoplanetMaterials.push(m);
        }
      }

      evalKeplerOrbitInto(keplerEl, J2000_JD, mapPlanetAu, exoKeplerScratch);
      built.group.position.set(exoKeplerScratch.sx, exoKeplerScratch.sy, exoKeplerScratch.sz);
      sysRoot.add(built.group);

      const worldPos = new THREE.Vector3(
        hostWorldPos.x + exoKeplerScratch.sx,
        hostWorldPos.y + exoKeplerScratch.sy,
        hostWorldPos.z + exoKeplerScratch.sz
      );
      const entry = {
        obj: plObj,
        group: built.group,
        mesh: built.mesh,
        hitSphere: built.hitSphere,
        parentPos: hostWorldPos,
        worldPos,
        orbitLine,
        keplerEl,
        mapAu: mapPlanetAu,
        daysPerSec: dynDaysPerSec,
        starPosMaterials: built.materials
          ? built.materials.filter((m) => m.uniforms?.uStarWorldPos)
          : [],
        layerKey: "stars",
      };
      objectRegistry.set(plObj.id, entry);
      dynamicEntryIds.push(plObj.id);
      dynamicOrbitingBodies.push(entry);
      registerLabelForObject(plObj, dynamicLabelEntries);
    }
  }

  function setNasaCatalog(catalog) {
    nasaCatalog = catalog;
    if (!catalog) return;

    // 1. Mount single-draw-call GPU Points layer for all ~4,877 NASA host stars
    if (nasaStarfieldPoints) {
      layerGroups.stars.remove(nasaStarfieldPoints);
      nasaStarfieldPoints.geometry.dispose();
      nasaStarfieldPoints.material.dispose();
      nasaStarfieldPoints = null;
    }
    nasaStarfieldPoints = createNasaHostStarfieldPoints(
      catalog.rawSystems,
      circularStarTex
    );
    layerGroups.stars.add(nasaStarfieldPoints);

    // 2. Attach physics-calculated Habitable Zone ("Green Belt") rings to our flagship exoplanet systems (shown ONLY when isolated inside that system!)
    for (const r of flagshipHzRingByHostId.values()) {
      r.parent?.remove(r);
      disposeObjectTree(r, protectedTextures);
    }
    flagshipHzRingByHostId.clear();
    flagshipHzOuterByHostId.clear();

    const flagshipHostIds = ["proxima-centauri", "trappist-1", "kepler-186", "hd-189733"];
    for (const hid of flagshipHostIds) {
      const hostEntry = objectRegistry.get(hid);
      const bundle = catalog.systemByHostId.get(hid);
      if (!hostEntry || !bundle?.rawSystem?.hz) continue;

      const [hInOpt, hInCons, hOutCons, hOutOpt] = bundle.rawSystem.hz;
      let rInOpt;
      let rInCons;
      let rOutCons;
      let rOutOpt;

      if (hid === "trappist-1") {
        const mapT = (au) => 7.4 + ((au - 0.0115) / (0.0619 - 0.0115)) * (27.6 - 7.4);
        rInOpt = Math.max(6.2, mapT(hInOpt));
        rInCons = Math.max(rInOpt, mapT(hInCons));
        rOutCons = Math.max(rInCons + 1.2, mapT(hOutCons));
        rOutOpt = Math.max(rOutCons + 1.0, mapT(hOutOpt));
      } else if (hid === "proxima-centauri") {
        const scale = 11.5 / 0.0485;
        rInOpt = Math.max(6.4, hInOpt * scale);
        rInCons = hInCons * scale;
        rOutCons = hOutCons * scale;
        rOutOpt = hOutOpt * scale;
      } else if (hid === "kepler-186") {
        const scale = 14.0 / 0.432;
        rInOpt = Math.max(6.8, hInOpt * scale);
        rInCons = hInCons * scale;
        rOutCons = hOutCons * scale;
        rOutOpt = hOutOpt * scale;
      } else {
        rInOpt = 21.5;
        rInCons = 25.0;
        rOutCons = 33.5;
        rOutOpt = 39.5;
      }

      const ring = createHabitableZoneRing(rInOpt, rInCons, rOutCons, rOutOpt);
      ring.visible = false;
      hostEntry.group.add(ring);
      flagshipHzRingByHostId.set(hid, ring);
      flagshipHzOuterByHostId.set(hid, rOutOpt);
    }

    syncSceneIsolationVisibility();
  }

  function resolveEntryOrNasaMeta(id) {
    if (!id) return null;
    const reg = objectRegistry.get(id);
    if (reg) return reg;
    const item = nasaCatalog?.itemById?.get(id);
    if (!item) return null;
    const posArr =
      item.scenePos ||
      nasaCatalog.itemById.get(item.parentId)?.scenePos ||
      [265, 6, 155];
    return {
      obj: item,
      worldPos: new THREE.Vector3(posArr[0], posArr[1], posArr[2]),
      layerKey: "stars",
    };
  }

  function flyTo(targetId) {
    const targetMeta = resolveEntryOrNasaMeta(targetId)?.obj || null;
    const isStarOrPlanet =
      targetMeta &&
      (targetMeta.kind === "star" || targetMeta.kind === "exoplanet");

    // Mount any NASA star system's confirmed planets + Green Belt in-place inside the live Milky Way (NEVER hide the galaxy!)
    if (isStarOrPlanet && targetMeta.id !== "solar-system") {
      const hostToActivate =
        targetMeta.kind === "exoplanet" ? targetMeta.parentId : targetMeta.id;
      activeStarSystemHostId = hostToActivate;
      if (nasaCatalog?.systemByHostId?.has(hostToActivate)) {
        mountStarSystemForHost(hostToActivate);
      } else {
        clearDynamicStarSystem();
      }
    } else {
      activeStarSystemHostId = null;
      clearDynamicStarSystem();
    }
    syncSceneIsolationVisibility();

    const dest = objectRegistry.get(targetId);
    if (!dest) return;
    const origin = resolveEntryOrNasaMeta(currentFocusId) || dest;
    const totalLy = computeCosmicDistanceLy(origin.obj, dest.obj);

    const startCamPos = camera.position.clone();
    const startLookAt = controls.target.clone();

    // Front / sunlit 3/4 ideal framing angle
    let arriveYaw = 0.46;
    let arrivePitch = dest.obj.kind === "milky-way" ? 0.58 : 0.24;
    let arriveDist = dest.obj.viewDistance || dest.obj.sceneRadius * 4.0;
    let targetRightShift = 0;
    if (dest.obj.id === "solar-system") {
      // Elevated ~34 deg in-place overview framing the entire Heliosphere mist cleanly beside the right drawer
      arriveYaw = 0.52;
      arrivePitch = 0.59;
      arriveDist = Math.max(68, solMiniSystem.outerRadius * 2.15);
      targetRightShift = 7.2;
    } else if (dest.obj.orbitRadius && dest.parentPos) {
      // Sunlit 3/4 side facing host star!
      const toHost = dest.parentPos.clone().sub(dest.worldPos).normalize();
      arriveYaw = Math.atan2(toHost.x, toHost.z) + 0.56;
      arrivePitch = 0.22;
    } else if (dest.obj.kind === "black-hole") {
      // Grazing 10 deg elevation (8-12 deg range) at 4.8x shadow radius for iconic relativistic lensing framing
      arriveYaw = 0.24;
      arrivePitch = 0.175;
    }

    const sceneDist = dest.worldPos.distanceTo(startCamPos);
    const midPoint = startCamPos.clone().lerp(dest.worldPos, 0.45);
    midPoint.y += Math.min(340, Math.max(8, sceneDist * 0.14));

    const baseDurationSec =
      sceneDist < 30
        ? 1.6
        : sceneDist < 220
          ? 2.8
          : Math.min(5.2, 3.6 + Math.log10(sceneDist) * 0.55);

    flight = {
      originName: origin.obj.name,
      destId: dest.obj.id,
      destName: dest.obj.name,
      startCamPos,
      midPoint,
      startLookAt,
      arriveYaw,
      arrivePitch,
      arriveDist,
      targetRightShift,
      totalLy,
      baseDurationSec,
      progress: 0,
    };
    trackedId = dest.obj.id;
    hasPrevTrackedPos = false;
    isTrackingPaused = false;

    onFlightUpdate?.({
      inFlight: true,
      originName: flight.originName,
      destName: flight.destName,
      destId: flight.destId,
      speedLyPerSec: 0,
      remainingLy: totalLy,
      etaSec: baseDurationSec / throttleMultiplier,
      progress: 0,
    });
  }

  function computeSystemOverviewDistance(hostId) {
    if (hostId === "solar-system") {
      return Math.max(68, solMiniSystem.outerRadius * 2.15);
    }
    const hostEntry = objectRegistry.get(hostId);
    const hostRadius = hostEntry?.obj?.sceneRadius || 4.0;
    let maxExtent = hostRadius * 4.2;

    // Include outermost planet apastron orbit
    for (const entry of objectRegistry.values()) {
      if (entry.obj.parentId === hostId && entry.obj.orbitRadius) {
        const ecc = Math.max(0, Math.min(0.62, Number(entry.ecc || entry.obj.eccentricity) || 0));
        const apastron = entry.obj.orbitRadius * (1 + ecc);
        if (apastron > maxExtent) maxExtent = apastron;
      }
    }

    // Include outer Habitable Zone (Green Belt) boundary so the full emerald ring stays in frame
    const hzOuter =
      flagshipHzOuterByHostId.get(hostId) ||
      (mountedDynamicHostId === hostId ? dynamicHzOuterRadius : 0);
    if (hzOuter > maxExtent) maxExtent = hzOuter;

    return Math.max(hostRadius * 7.5, maxExtent * 2.55);
  }

  function viewStarSystem(targetOrHostId) {
    const meta = resolveEntryOrNasaMeta(targetOrHostId)?.obj || null;
    if (!meta) return;
    const hostId = meta.kind === "exoplanet" ? meta.parentId : meta.id;
    if (!hostId) return;

    // For Solar System, stay embedded inside the live Milky Way galaxy instead of detaching/isolating
    if (hostId === "solar-system") {
      flyTo("solar-system");
      return;
    }

    const alreadyInSystem = activeStarSystemHostId === hostId;
    activeStarSystemHostId = hostId;
    if (nasaCatalog?.systemByHostId?.has(hostId)) {
      mountStarSystemForHost(hostId);
    } else {
      clearDynamicStarSystem();
    }
    syncSceneIsolationVisibility();

    const dest = objectRegistry.get(hostId);
    if (!dest) return;
    const origin = resolveEntryOrNasaMeta(currentFocusId) || dest;
    const totalLy = alreadyInSystem ? 0 : computeCosmicDistanceLy(origin.obj, dest.obj);

    const startCamPos = camera.position.clone();
    const startLookAt = controls.target.clone();

    // Angled ~32 deg system overview framing outermost planet orbit + full Green Belt cleanly
    const curOff = camera.position.clone().sub(controls.target);
    const curYaw = Math.atan2(curOff.x, curOff.z);
    const arriveYaw = alreadyInSystem ? curYaw + 0.14 : 0.46;
    const arrivePitch = 0.56; // ~32 deg elevation (within 28-35 deg sweet spot)
    const arriveDist = computeSystemOverviewDistance(hostId);

    const sceneDist = dest.worldPos.distanceTo(startCamPos);
    const midPoint = startCamPos.clone().lerp(dest.worldPos, 0.45);
    midPoint.y += alreadyInSystem
      ? Math.max(4, arriveDist * 0.12)
      : Math.min(320, Math.max(8, sceneDist * 0.14));

    const baseDurationSec = alreadyInSystem
      ? 1.4
      : sceneDist < 30
        ? 1.8
        : sceneDist < 220
          ? 2.8
          : Math.min(5.0, 3.6 + Math.log10(sceneDist) * 0.5);

    flight = {
      originName: origin.obj.name,
      destId: dest.obj.id,
      destName: `${dest.obj.name} System`,
      startCamPos,
      midPoint,
      startLookAt,
      arriveYaw,
      arrivePitch,
      arriveDist,
      targetRightShift: 0,
      totalLy,
      baseDurationSec,
      progress: 0,
    };
    trackedId = dest.obj.id;
    hasPrevTrackedPos = false;
    isTrackingPaused = false;

    onFlightUpdate?.({
      inFlight: true,
      originName: flight.originName,
      destName: flight.destName,
      destId: dest.obj.id,
      speedLyPerSec: 0,
      remainingLy: totalLy,
      etaSec: baseDurationSec / throttleMultiplier,
      progress: 0,
    });
  }

  function flyToLocalGroupOverview() {
    activeStarSystemHostId = null;
    clearDynamicStarSystem();
    syncSceneIsolationVisibility();
    currentFocusId = "milky-way";
    trackedId = null;
    hasPrevTrackedPos = false;

    const startCamPos = camera.position.clone();
    const startLookAt = controls.target.clone();
    // Curated Local Group & Extragalactic vantage centered on the stationary MW–M31 barycenter
    const barycenter = new THREE.Vector3(
      LOCAL_GROUP_BARYCENTER_SCENE[0] * 0.65,
      LOCAL_GROUP_BARYCENTER_SCENE[1] * 0.65,
      LOCAL_GROUP_BARYCENTER_SCENE[2] * 0.65
    );
    const midPoint = startCamPos.clone().lerp(barycenter, 0.45);
    midPoint.y += 320;

    flight = {
      originName: "Outer Space",
      destId: "milky-way",
      destName: "Local Group Overview",
      customDestCenter: barycenter,
      startCamPos,
      midPoint,
      startLookAt,
      arriveYaw: 0.56,
      arrivePitch: 0.48,
      arriveDist: 5350,
      targetRightShift: 150,
      totalLy: 0,
      baseDurationSec: 1.05,
      progress: 0,
    };
    onFlightUpdate?.({
      inFlight: false,
      originName: "",
      destName: "Local Group Overview",
      destId: "milky-way",
      speedLyPerSec: 0,
      remainingLy: 0,
      etaSec: 0,
      progress: 1,
    });
  }

  function exitStarSystem() {
    zoomToOverview("milky-way");
  }

  function zoomToOverview(mode = "auto") {
    const wasExtragalactic =
      mode === "local-group" ||
      (mode === "auto" &&
        (UNBOUND_DEEP_FIELD_IDS.has(currentFocusId) || currentFocusId === "andromeda"));

    activeStarSystemHostId = null;
    clearDynamicStarSystem();
    syncSceneIsolationVisibility();
    currentFocusId = "milky-way";
    trackedId = null;
    hasPrevTrackedPos = false;

    const startCamPos = camera.position.clone();
    const startLookAt = controls.target.clone();
    const midPoint = startCamPos.clone().lerp(mwPosSceneVec, 0.45);
    const arriveDist = wasExtragalactic ? 5200 : 1320;
    midPoint.y += wasExtragalactic ? 300 : 130;

    flight = {
      originName: "Outer Space",
      destId: "milky-way",
      destName: wasExtragalactic ? "Local Group Overview" : "Milky Way Overview",
      startCamPos,
      midPoint,
      startLookAt,
      arriveYaw: wasExtragalactic ? 0.48 : 0.42,
      arrivePitch: wasExtragalactic ? 0.52 : 0.56,
      arriveDist,
      targetRightShift: wasExtragalactic ? 110 : 55,
      totalLy: 0,
      baseDurationSec: 1.05,
      progress: 0,
    };
    onFlightUpdate?.({
      inFlight: false,
      originName: "",
      destName: wasExtragalactic ? "Local Group" : "Milky Way",
      destId: "milky-way",
      speedLyPerSec: 0,
      remainingLy: 0,
      etaSec: 0,
      progress: 1,
    });
  }

  function applyZoomFactor(factor) {
    if (flight) {
      flight = null;
      onFlightUpdate?.({
        inFlight: false,
        originName: "",
        destName: resolveEntryOrNasaMeta(currentFocusId)?.obj?.name || "",
        destId: currentFocusId,
        speedLyPerSec: 0,
        remainingLy: 0,
        etaSec: 0,
        progress: 1,
      });
    }
    tmpCamOffset.copy(camera.position).sub(controls.target);
    const curDist = Math.max(0.1, tmpCamOffset.length());
    const minD = Math.min(controls.minDistance, getMinDistanceFor(currentFocusId));
    const nextDist = Math.max(minD, Math.min(GLOBAL_MAX_DISTANCE, curDist * factor));
    tmpCamOffset.multiplyScalar(nextDist / curDist);
    camera.position.copy(controls.target).add(tmpCamOffset);
    controls.update();
  }

  function setContinuousZoom(dir) {
    continuousZoomDir = dir > 0 ? 1 : dir < 0 ? -1 : 0;
    if (continuousZoomDir !== 0 && flight) {
      flight = null;
    }
  }

  function setLayerVisibility(next) {
    if (!next) return;
    if (typeof next.stars === "boolean") userLayerPrefs.stars = next.stars;
    if (typeof next.labels === "boolean") userLayerPrefs.labels = next.labels;
    if (typeof next.tracks === "boolean") userLayerPrefs.tracks = next.tracks;
    if (typeof next.blackHoles === "boolean") userLayerPrefs.blackHoles = next.blackHoles;
    if (typeof next.galaxies === "boolean") userLayerPrefs.galaxies = next.galaxies;
    if (typeof next.cosmicWeb === "boolean") userLayerPrefs.cosmicWeb = next.cosmicWeb;
    if (typeof next.habitableZone === "boolean") {
      userLayerPrefs.habitableZone = next.habitableZone;
    }
    syncSceneIsolationVisibility();
  }

  // === 5. POINTER INTERACTION (DRAG ORBIT, PROPORTIONAL WHEEL ZOOM, CLICK-ANYTHING PICK) ===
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

    // 1. Generous screen-space priority pick for small/distant stars, exoplanets, pulsars & black holes
    let bestId = null;
    let bestScore = Infinity;

    for (const entry of objectRegistry.values()) {
      if (entry.obj.kind === "milky-way") continue;
      if (!layerGroups[entry.layerKey]?.visible || entry.group?.visible === false) continue;
      projVec.copy(entry.worldPos).project(camera);
      if (projVec.z < -1 || projVec.z > 1) continue;
      const sx = (projVec.x * 0.5 + 0.5) * rect.width;
      const sy = (-projVec.y * 0.5 + 0.5) * rect.height;
      const d = Math.hypot(px - sx, py - sy);
      const hitRad = entry.obj.kind === "exoplanet" ? 20 : 24;
      if (d <= hitRad) {
        const prio =
          entry.obj.kind === "exoplanet"
            ? 3.2
            : entry.obj.kind === "black-hole" || entry.obj.kind === "pulsar"
              ? 2.8
              : 2.0;
        const score = d - prio * 3.0;
        if (score < bestScore) {
          bestScore = score;
          bestId = entry.obj.id;
        }
      }
    }
    if (bestId) return bestId;

    // 2. Direct 3D raycast against invisible generous hit-spheres
    pointerNdc.x = (px / rect.width) * 2 - 1;
    pointerNdc.y = -(py / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);

    const pickMeshes = [];
    for (const entry of objectRegistry.values()) {
      if (!entry.hitSphere) continue;
      if (!layerGroups[entry.layerKey]?.visible || entry.group?.visible === false) continue;
      pickMeshes.push(entry.hitSphere);
    }
    const hits = raycaster.intersectObjects(pickMeshes, false);
    if (hits.length > 0) {
      return hits[0].object.userData?.objectId || null;
    }

    // 3. Ultra-fast screen-space pick across all ~4,877 NASA exoplanet host stars
    if (layerGroups.stars.visible && nasaCatalog?.rawSystems?.length) {
      let bestNasaId = null;
      let bestDist = 14;
      const systems = nasaCatalog.rawSystems;
      const starMatrix = nasaStarfieldPoints ? nasaStarfieldPoints.matrixWorld : null;
      for (let i = 0; i < systems.length; i += 1) {
        const sys = systems[i];
        projVec.set(sys.p[0], sys.p[1], sys.p[2]);
        if (starMatrix) projVec.applyMatrix4(starMatrix);
        projVec.project(camera);
        if (projVec.z < -1 || projVec.z > 1) continue;
        const sx = (projVec.x * 0.5 + 0.5) * rect.width;
        const sy = (-projVec.y * 0.5 + 0.5) * rect.height;
        const d = Math.hypot(px - sx, py - sy);
        if (d < bestDist) {
          bestDist = d;
          bestNasaId = sys.id;
        }
      }
      if (bestNasaId) return bestNasaId;
    }

    return null;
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
        selectedId = hitId;
        trackedId = hitId;
        hasPrevTrackedPos = false;
        onSelectObject?.(hitId);
      } else {
        onEmptyClick?.();
      }
    }
  };

  // Double-clicking any 3D object flies controls.target smoothly to that object's live position & scale
  const handleDoubleClick = (e) => {
    const hitId = pickAtClient(e.clientX, e.clientY);
    if (hitId) {
      selectedId = hitId;
      onSelectObject?.(hitId);
      flyTo(hitId);
    }
  };

  const handleResize = () => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    cachedViewW = w;
    cachedViewH = h;
    const pr = Math.min(window.devicePixelRatio || 1, 1.25);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h);
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
    bloomPass.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
  };

  domEl.style.cursor = "grab";
  domEl.addEventListener("pointerdown", handlePointerDown);
  window.addEventListener("pointermove", handlePointerMove);
  window.addEventListener("pointerup", handlePointerUp);
  window.addEventListener("pointercancel", handlePointerUp);
  domEl.addEventListener("dblclick", handleDoubleClick);
  window.addEventListener("resize", handleResize);

  // === 6. MAIN 60FPS ANIMATION LOOP ===
  let rafId = null;
  let lastFrameMs = performance.now();
  let lastLabelDeclutterMs = 0;
  let elapsedSec = 0;
  let exoElapsedSec = 0;
  const tmpCamLocal = new THREE.Vector3();
  // Reusable zero-allocation label decluttering scratch arrays
  const labelCandidates = [];
  const placedLabelBoxes = [];
  const visibleLabelSnapshots = [];

  const loop = (nowMs) => {
    if (document.hidden) {
      lastFrameMs = nowMs;
      rafId = window.requestAnimationFrame(loop);
      return;
    }
    const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) * 0.001));
    lastFrameMs = nowMs;
    elapsedSec += dtSec;

    // 0. Pure state-function LCDM Cosmic Expansion & Self-Consistent Milky Way / M31 Kinematics
    const scaleFactor = cosmicStateCache.scaleFactor;
    // Gentle real-time living drift ONLY at Today (0 yr); past 3.5 Gyr softly damp visual disk cue
    const liveIdleDriftRad =
      currentCosmicDeltaYears === 0 ? elapsedSec * 0.0018 : 0;
    const solAngleRad = cosmicStateCache.solAngleRad + liveIdleDriftRad;
    const patternAngleRad = cosmicStateCache.patternAngleRad + liveIdleDriftRad;
    const mergerSoftFrac = THREE.MathUtils.clamp(
      (cosmicStateCache.deltaGyr - 3.5) / 4.0,
      0,
      1
    );

    // 1. Animate spectral stellar photospheres & subtle exoplanet cloud / jet drift
    for (let i = 0; i < animatedStarMaterials.length; i += 1) {
      animatedStarMaterials[i].uniforms.uTime.value = elapsedSec;
    }
    for (let i = 0; i < dynamicStarMaterials.length; i += 1) {
      dynamicStarMaterials[i].uniforms.uTime.value = elapsedSec;
    }
    for (let i = 0; i < animatedExoplanetMaterials.length; i += 1) {
      animatedExoplanetMaterials[i].uniforms.uTime.value = elapsedSec;
    }
    for (let i = 0; i < dynamicExoplanetMaterials.length; i += 1) {
      dynamicExoplanetMaterials[i].uniforms.uTime.value = elapsedSec;
    }

    // 2. Animate pulsar beams & Centaurus A relativistic radio jets
    for (let i = 0; i < animatedPulsars.length; i += 1) {
      const p = animatedPulsars[i];
      p.beamPivot.rotation.y += dtSec * 14.0;
      if (p.beamMaterial) p.beamMaterial.uniforms.uTime.value = elapsedSec;
    }
    for (let i = 0; i < animatedJetMaterials.length; i += 1) {
      animatedJetMaterials[i].uniforms.uTime.value = elapsedSec;
    }

    // 3. Zero-allocation O(1) precomputed 3D positions for MW–M31 barycentric Local Group + radial Hubble external galaxies
    const mergerBlend = cosmicStateCache.m31MergerBlend || 0;
    evalGalaxySceneInto(
      "milky-way",
      currentCosmicDeltaYears,
      currentCosmicOutcome,
      scratchGalState
    );
    mwPosSceneVec.set(scratchGalState.sx, scratchGalState.sy, scratchGalState.sz);

    if (milkyWayGroup) {
      milkyWayGroup.position.copy(mwPosSceneVec);
      if (milkyWayEntry) milkyWayEntry.worldPos.copy(mwPosSceneVec);
      milkyWayGroup.rotation.y = patternAngleRad;
      milkyWayGroup.scale.set(
        1.0 + 0.14 * mergerBlend,
        1.0 + 1.85 * mergerBlend,
        1.0 + 0.14 * mergerBlend
      );
      tmpMwTintColor
        .setRGB(1, 1, 1)
        .lerp(mergerWarmEllipticalTint, Math.max(mergerSoftFrac * 0.3, mergerBlend * 0.65));
      for (let i = 0; i < milkyWayTintMaterials.length; i += 1) {
        milkyWayTintMaterials[i].copy(tmpMwTintColor);
      }
    }
    if (sgrAEntry) {
      sgrAEntry.worldPos.copy(mwPosSceneVec);
      sgrAEntry.group.position.copy(mwPosSceneVec);
    }

    // Bound Milky Way stars & embedded mini Solar System ride strictly with MW (a = 1, NEVER stretched!)
    for (let i = 0; i < galacticBoundEntries.length; i += 1) {
      const { entry } = galacticBoundEntries[i];
      entry.worldPos
        .copy(entry.basePos)
        .applyAxisAngle(galacticSpinAxis, solAngleRad)
        .add(mwPosSceneVec);
      entry.group.position.copy(entry.worldPos);
    }
    if (nasaStarfieldPoints) {
      nasaStarfieldPoints.position.copy(mwPosSceneVec);
      nasaStarfieldPoints.setRotationFromAxisAngle(galacticSpinAxis, solAngleRad);
    }
    if (dynamicSysRoot && dynamicHostBasePos) {
      dynamicSysRoot.position
        .copy(dynamicHostBasePos)
        .applyAxisAngle(galacticSpinAxis, solAngleRad)
        .add(mwPosSceneVec);
      if (mountedDynamicHostId) {
        const hostReg = objectRegistry.get(mountedDynamicHostId);
        if (hostReg) hostReg.worldPos.copy(dynamicSysRoot.position);
      }
    }

    // LMC & SMC: near-polar decaying binary orbit attached to moving MW center -> fade smoothly into MW halo ~2.0-2.5 Gyr
    if (lmcEntry) {
      evalGalaxySceneInto(
        "lmc",
        currentCosmicDeltaYears,
        currentCosmicOutcome,
        scratchGalState
      );
      lmcEntry.worldPos.set(scratchGalState.sx, scratchGalState.sy, scratchGalState.sz);
      lmcEntry.group.position.copy(lmcEntry.worldPos);
      applyGroupOpacity(lmcEntry, lmcOpacityTargets, scratchGalState.opacity);
    }
    if (smcEntry) {
      evalGalaxySceneInto(
        "smc",
        currentCosmicDeltaYears,
        currentCosmicOutcome,
        scratchGalState
      );
      smcEntry.worldPos.set(scratchGalState.sx, scratchGalState.sy, scratchGalState.sz);
      smcEntry.group.position.copy(smcEntry.worldPos);
      applyGroupOpacity(smcEntry, smcOpacityTargets, scratchGalState.opacity);
    }

    // Andromeda (M31): O(1) precomputed barycentric Merger or Fly-by trajectory
    if (andromedaEntry) {
      evalGalaxySceneInto(
        "andromeda",
        currentCosmicDeltaYears,
        currentCosmicOutcome,
        scratchGalState
      );
      andromedaEntry.worldPos.set(scratchGalState.sx, scratchGalState.sy, scratchGalState.sz);
      andromedaEntry.group.position.copy(andromedaEntry.worldPos);
      andromedaEntry.group.scale.set(
        1.0 + 0.18 * mergerBlend,
        1.0 + 2.1 * mergerBlend,
        1.0 + 0.18 * mergerBlend
      );
      for (let i = 0; i < andromedaTintMaterials.length; i += 1) {
        andromedaTintMaterials[i]
          .setRGB(1, 1, 1)
          .lerp(mergerWarmEllipticalTint, mergerBlend * 0.72);
      }
      if (andromedaEntry.obj.tiltRad) {
        andromedaEntry.group.rotation.y =
          andromedaEntry.obj.tiltRad[1] + patternAngleRad * 0.55;
      }

      milkomedaBulgeSprite.visible = mergerBlend > 0.04;
      if (milkomedaBulgeSprite.visible) {
        milkomedaBulgeSprite.position
          .copy(mwPosSceneVec)
          .lerp(andromedaEntry.worldPos, 0.5);
        milkomedaBulgeMat.opacity = mergerBlend * 0.54;
        const bScale = 900 + mergerBlend * 380;
        milkomedaBulgeSprite.scale.set(bScale, bScale * 0.82, 1);
      }
    }

    // Triangulum (M33): bound companion orbiting the moving M31 center in both Merger & Fly-by modes
    if (triangulumEntry) {
      evalGalaxySceneInto(
        "triangulum",
        currentCosmicDeltaYears,
        currentCosmicOutcome,
        scratchGalState
      );
      triangulumEntry.worldPos.set(scratchGalState.sx, scratchGalState.sy, scratchGalState.sz);
      triangulumEntry.group.position.copy(triangulumEntry.worldPos);
    }

    // Unbound External Galaxies (Centaurus A, Whirlpool, Sombrero, M87, TON 618):
    // strictly radial Hubble flow in physical units FIRST -> monotonic log compression + faint straight radial trail!
    const redshiftFrac = THREE.MathUtils.clamp((scaleFactor - 1.0) / 1.15, 0, 0.72);
    tmpTintColor
      .setRGB(1, 1, 1)
      .lerp(redshiftWarmTint, redshiftFrac * 0.55)
      .multiplyScalar(1 - redshiftFrac * 0.16);

    for (let i = 0; i < externalRadialTrails.length; i += 1) {
      const item = externalRadialTrails[i];
      evalGalaxySceneInto(
        item.id,
        currentCosmicDeltaYears,
        currentCosmicOutcome,
        scratchGalState
      );
      item.entry.worldPos.set(scratchGalState.sx, scratchGalState.sy, scratchGalState.sz);
      item.entry.group.position.copy(item.entry.worldPos);

      item.trailPosArr[3] = scratchGalState.sx;
      item.trailPosArr[4] = scratchGalState.sy;
      item.trailPosArr[5] = scratchGalState.sz;
      item.trailGeo.attributes.position.needsUpdate = true;
      item.trailLine.visible = currentCosmicDeltaYears > 1e6;
    }
    for (let i = 0; i < unboundTintMaterials.length; i += 1) {
      unboundTintMaterials[i].copy(tmpTintColor);
    }

    // Hide galaxy trajectories whenever `Tracks` is OFF or zoomed deep inside SOLAR SYSTEM / a single star!
    const camOriginDist = camera.position.distanceTo(mwPosSceneVec);
    const solCamDist = solEntry ? camera.position.distanceTo(solEntry.worldPos) : Infinity;
    const isTightInsideStarOrSol =
      activeStarSystemHostId !== null || solCamDist < 240 || camOriginDist < 720;
    const showCosmicTracks = Boolean(userLayerPrefs.tracks) && !isTightInsideStarOrSol;
    cosmicVisualsGroup.visible = showCosmicTracks;

    cosmicWebMesh.scale.setScalar(scaleFactor);
    if (cosmicWebMesh.userData?.lineMat) {
      cosmicWebMesh.userData.lineMat.color
        .copy(baseWebLineColor)
        .lerp(redshiftWarmTint, redshiftFrac * 0.45);
      cosmicWebMesh.userData.lineMat.opacity = 0.025;
    }
    if (cosmicWebMesh.userData?.ptMat) {
      cosmicWebMesh.userData.ptMat.color
        .copy(baseWebPtColor)
        .lerp(redshiftWarmTint, redshiftFrac * 0.5);
      cosmicWebMesh.userData.ptMat.opacity = showCosmicTracks ? 0.30 : 0.22;
    }

    // 4. Independent Keplerian planetary clock for exoplanets (completely decoupled from Cosmic Time Machine!)
    exoElapsedSec += dtSec * throttleMultiplier;
    for (let i = 0; i < orbitingBodies.length; i += 1) {
      const entry = orbitingBodies[i];
      const o = entry.obj;
      const simJD = J2000_JD + exoElapsedSec * entry.daysPerSec;
      evalKeplerOrbitInto(entry.keplerEl, simJD, entry.mapAu, exoKeplerScratch);
      entry.group.position.set(exoKeplerScratch.sx, exoKeplerScratch.sy, exoKeplerScratch.sz);
      entry.worldPos.set(
        entry.parentPos.x + exoKeplerScratch.sx,
        entry.parentPos.y + exoKeplerScratch.sy,
        entry.parentPos.z + exoKeplerScratch.sz
      );
      for (let m = 0; m < entry.starPosMaterials.length; m += 1) {
        entry.starPosMaterials[m].uniforms.uStarWorldPos.value.copy(entry.parentPos);
      }
      if (entry.mesh && o.kind === "exoplanet") {
        if (o.id === "kepler-186f") {
          entry.mesh.rotation.y += dtSec * 0.045;
        } else {
          entry.mesh.rotation.y = exoKeplerScratch.nu + Math.PI;
        }
      }
    }

    for (let i = 0; i < dynamicOrbitingBodies.length; i += 1) {
      const entry = dynamicOrbitingBodies[i];
      const o = entry.obj;
      const simJD = J2000_JD + exoElapsedSec * entry.daysPerSec;
      evalKeplerOrbitInto(entry.keplerEl, simJD, entry.mapAu, exoKeplerScratch);
      entry.group.position.set(exoKeplerScratch.sx, exoKeplerScratch.sy, exoKeplerScratch.sz);
      entry.worldPos.set(
        entry.parentPos.x + exoKeplerScratch.sx,
        entry.parentPos.y + exoKeplerScratch.sy,
        entry.parentPos.z + exoKeplerScratch.sz
      );
      for (let m = 0; m < entry.starPosMaterials.length; m += 1) {
        entry.starPosMaterials[m].uniforms.uStarWorldPos.value.copy(entry.parentPos);
      }
      if (entry.mesh) {
        if ((o.orbitalPeriodDays || 40) < 25) {
          entry.mesh.rotation.y = exoKeplerScratch.nu + Math.PI; // Tidally locked close-in world
        } else {
          entry.mesh.rotation.y += dtSec * 0.06;
        }
      }
    }

    // 6. Camera flight OR user-owned OrbitControls + pure delta-only tracking
    let streakStrength = 0;

    if (flight) {
      const duration = Math.max(0.65, flight.baseDurationSec / throttleMultiplier);
      flight.progress = Math.min(1, flight.progress + dtSec / duration);
      const u = flight.progress;
      const ease = u * u * u * (u * (u * 6 - 15) + 10);
      const velBell = 30 * u * u * (1 - u) * (1 - u);
      const speedLyPerSec = (flight.totalLy / duration) * velBell;
      const remainingLy = flight.totalLy * (1 - ease);
      const etaSec = Math.max(0, (1 - u) * duration);

      const destEntry = objectRegistry.get(flight.destId);
      const destCenter =
        flight.customDestCenter || (destEntry ? destEntry.worldPos : flight.startLookAt);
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
      const streakLen = 0.8 + streakStrength * 10.5;
      const streakAdv = dtSec * (30 + streakStrength * 100);
      for (let i = 0; i < STREAK_COUNT; i += 1) {
        const st = streakMeta[i];
        st.z += streakAdv * st.speed;
        if (st.z > -1.2) st.z = -58;
        const idx = i * 6;
        streakPos[idx] = st.x;
        streakPos[idx + 1] = st.y;
        streakPos[idx + 2] = st.z;
        streakPos[idx + 3] = st.x;
        streakPos[idx + 4] = st.y;
        streakPos[idx + 5] = st.z - streakLen * st.speed;
      }
      streakGeo.attributes.position.needsUpdate = true;

      if (nowMs - lastHudEmitMs > 65 || flight.progress >= 1) {
        lastHudEmitMs = nowMs;
        onFlightUpdate?.({
          inFlight: flight.progress < 1,
          originName: flight.originName,
          destName: flight.destName,
          destId: flight.destId,
          speedLyPerSec: flight.progress >= 1 ? 0 : speedLyPerSec,
          remainingLy: flight.progress >= 1 ? 0 : remainingLy,
          etaSec,
          progress: flight.progress,
        });
      }

      if (flight.progress >= 1) {
        currentFocusId = flight.destId;
        trackedId = flight.destId === "milky-way" ? null : flight.destId;
        if (destEntry && trackedId) {
          prevTrackedPos.copy(destEntry.worldPos);
          hasPrevTrackedPos = true;
        } else {
          hasPrevTrackedPos = false;
        }
        const arrivedId = flight.destId;
        flight = null;
        controls.update();
        onArrival?.(arrivedId);
      }
    } else {
      // Pure delta-only tracking when Track is ON: moves camera & target strictly by anchor displacement
      // so user panning and zoom-to-cursor offsets are NEVER overwritten or snapped back!
      if (!isTrackingPaused && trackedId) {
        const trackedEntry = objectRegistry.get(trackedId);
        if (trackedEntry) {
          if (hasPrevTrackedPos) {
            tmpDeltaVec.copy(trackedEntry.worldPos).sub(prevTrackedPos);
            if (tmpDeltaVec.lengthSq() > 1e-10) {
              camera.position.add(tmpDeltaVec);
              controls.target.add(tmpDeltaVec);
            }
          }
          prevTrackedPos.copy(trackedEntry.worldPos);
          hasPrevTrackedPos = true;
        }
      }

      // Smooth press-and-hold zoom (+ / - dock buttons) along camera-to-target vector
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

      // Dynamic distance-scaled zoomSpeed & panSpeed: fine control inside mini Solar System/nebulae, brisk at galactic scale
      const camTargetDist = camera.position.distanceTo(controls.target);
      const logScale = THREE.MathUtils.clamp((Math.log10(Math.max(2, camTargetDist)) - 1.0) / 3.0, 0, 1);
      controls.zoomSpeed = THREE.MathUtils.lerp(0.68, 1.65, logScale);
      controls.panSpeed = THREE.MathUtils.lerp(0.70, 1.38, logScale);
      controls.minDistance = activeStarSystemHostId !== null ? 1.5 : 1.8;

      controls.update();
    }

    // Update permanently mounted 6-layer Sol mini Solar System orrery (distance-aware LOD + 1x/2x/4x speed sync)
    if (solMiniSystem.group.visible) {
      solMiniSystem.update(dtSec, elapsedSec, throttleMultiplier, camera);
    }

    streakMat.opacity = streakStrength * 0.42;
    backdropGroup.position.copy(camera.position);

    // Update 3D raymarched black hole shaders AFTER final camera position is computed (zero 1-frame lag!)
    let nearestBh = null;
    let nearestBhNormDist = Infinity;
    for (let i = 0; i < animatedBlackHoles.length; i += 1) {
      const bh = animatedBlackHoles[i];
      for (let m = 0; m < bh.materials.length; m += 1) {
        bh.materials[m].uniforms.uTime.value = elapsedSec;
      }
      tmpCamLocal.copy(camera.position);
      bh.boundSphere.worldToLocal(tmpCamLocal);
      bh.raymarchMat.uniforms.uCamLocal.value.copy(tmpCamLocal);

      if (layerGroups.blackHoles.visible && bh.worldPos) {
        const d = camera.position.distanceTo(bh.worldPos);
        const normD = d / Math.max(1, bh.obj.sceneRadius);
        if (normD < nearestBhNormDist) {
          nearestBhNormDist = normD;
          nearestBh = { bh, camDist: d };
        }
      }
    }

    // Throttled (~12fps) real-time Schwarzschild Gravitational Time Dilation & audio proximity telemetry
    if (onBlackHoleTelemetry && nowMs - lastBhEmitMs > 80) {
      lastBhEmitMs = nowMs;
      const focusIsBh =
        objectRegistry.get(currentFocusId)?.obj?.kind === "black-hole" ||
        objectRegistry.get(selectedId)?.obj?.kind === "black-hole";
      const activeBh =
        nearestBh && (nearestBhNormDist < 18 || focusIsBh) ? nearestBh : null;

      if (activeBh) {
        const bhObj = activeBh.bh.obj;
        const minCamDist = bhObj.sceneRadius * 2.1;
        const normZoom = Math.max(
          0,
          (activeBh.camDist - minCamDist) / (bhObj.sceneRadius * 1.4)
        );
        // Smoothly maps min zoom safely above the event horizon (r/r_s >= 1.0001)
        // through photon sphere (1.5 r_s) and ISCO (3.0 r_s) out to far orbit (>15 r_s)
        const rawROverRs = 1.0001 + Math.pow(normZoom, 3.0) * 1.85;
        const gr = computeSchwarzschildDilation(rawROverRs);
        const proximity = THREE.MathUtils.clamp(
          1 - (activeBh.camDist - minCamDist) / (bhObj.sceneRadius * 14),
          0,
          1
        );

        wasNearBlackHole = true;
        onBlackHoleTelemetry({
          active: true,
          id: bhObj.id,
          name: bhObj.name,
          rOverRs: gr.rOverRs,
          dilationFactor: gr.stationaryFactor,
          circularDilationFactor: gr.circularFactor,
          insidePhotonSphere: gr.insidePhotonSphere,
          insideIsco: gr.insideIsco,
          escapeVelPctC: gr.escapeVelPctC,
          proximity,
        });
      } else if (wasNearBlackHole) {
        wasNearBlackHole = false;
        onBlackHoleTelemetry({
          active: false,
          id: null,
          name: "",
          rOverRs: 999,
          dilationFactor: 1,
          escapeVelPctC: 0,
          proximity: 0,
        });
      }
    }

    // Subtle click-to-select glow from afar -> fades completely to 0 when flying to or orbiting the object!
    let targetHaloOpacity = 0;
    const flyingToSelected = Boolean(
      flight && selectedId && flight.destId === selectedId
    );
    const parkedAtSelected = Boolean(
      !flight && selectedId && currentFocusId === selectedId
    );
    const selEntry =
      selectedId && selectedId !== "milky-way"
        ? resolveEntryOrNasaMeta(selectedId)
        : null;

    if (
      selEntry &&
      !flyingToSelected &&
      !parkedAtSelected &&
      layerGroups[selEntry.layerKey]?.visible
    ) {
      const camDist = camera.position.distanceTo(selEntry.worldPos);
      const viewRef =
        selEntry.obj.viewDistance || selEntry.obj.sceneRadius * 4.0;
      const fadeThreshold = Math.max(viewRef * 1.25, 12);
      if (camDist > fadeThreshold) {
        selectionShadowHalo.position.copy(selEntry.worldPos);
        const minScale = Math.max(selEntry.obj.sceneRadius * 2.55, 6);
        const haloScale = Math.max(minScale, camDist * 0.068);
        selectionShadowHalo.scale.set(haloScale, haloScale, 1);
        targetHaloOpacity = THREE.MathUtils.clamp(
          (camDist - fadeThreshold) / Math.max(8, fadeThreshold * 0.45),
          0,
          0.88
        );
      }
    }
    selectionShadowMat.opacity +=
      (targetHaloOpacity - selectionShadowMat.opacity) *
      Math.min(1, dtSec * 8.5);
    selectionShadowHalo.visible = selectionShadowMat.opacity > 0.015;

    // Update floating 3D name tags ONLY when `Labels` toggle is ON.
    // Throttle screen-space overlap decluttering to ~10 Hz (zero per-frame layout reads / zero heap churn!)
    if (userLayerPrefs.labels) {
      if (nowMs - lastLabelDeclutterMs >= 100 || visibleLabelSnapshots.length === 0) {
        lastLabelDeclutterMs = nowMs;
        const viewW = cachedViewW;
        const viewH = cachedViewH;
        const isExtragalacticView = camOriginDist > 1750;
        labelCandidates.length = 0;

        const collectLabels = (list) => {
          for (let i = 0; i < list.length; i += 1) {
            const le = list[i];
            const entry = objectRegistry.get(le.id);
            if (
              !entry ||
              !layerGroups[entry.layerKey]?.visible ||
              entry.group.visible === false ||
              (typeof entry.cosmicOpacity === "number" && entry.cosmicOpacity < 0.08)
            ) {
              le.sprite.visible = false;
              continue;
            }
            if (entry.obj.kind === "exoplanet" && entry.obj.parentId !== activeStarSystemHostId) {
              le.sprite.visible = false;
              continue;
            }

            const galaxyTag = isGalaxyLandmark(entry.obj);
            if (!galaxyTag && isExtragalacticView && entry.obj.id !== "solar-system") {
              le.sprite.visible = false;
              continue;
            }

            const camDist = camera.position.distanceTo(entry.worldPos);
            const maxDist = galaxyTag
              ? 28000
              : entry.obj.category === "black-holes"
                ? 14000
                : entry.obj.category === "nebulae"
                  ? 4200
                  : entry.obj.kind === "exoplanet"
                    ? 240
                    : 2400;
            const isTightHost =
              entry.obj.id === "solar-system" || entry.obj.id === activeStarSystemHostId;
            const minShowDist =
              entry.obj.id === "milky-way"
                ? 950
                : isTightHost
                  ? entry.obj.id === "solar-system"
                    ? 125
                    : 48
                  : (entry.obj.sceneRadius || 1) * 1.1;

            if (camDist >= maxDist || camDist <= minShowDist) {
              le.sprite.visible = false;
              continue;
            }

            projVec.set(
              entry.worldPos.x,
              entry.worldPos.y + le.yOffset,
              entry.worldPos.z
            ).project(camera);
            if (projVec.z < -1 || projVec.z > 1) {
              le.sprite.visible = false;
              continue;
            }
            const sx = (projVec.x * 0.5 + 0.5) * viewW;
            const sy = (-projVec.y * 0.5 + 0.5) * viewH;

            let priority = 10;
            if (entry.obj.id === "milky-way" || entry.obj.id === "andromeda" || entry.obj.id === "m87-star") {
              priority = 100;
            } else if (entry.obj.id === "centaurus-a" || entry.obj.id === "triangulum" || entry.obj.id === "whirlpool-galaxy" || entry.obj.id === "sombrero-galaxy" || entry.obj.id === "ton-618") {
              priority = 90;
            } else if (entry.obj.id === "lmc" || entry.obj.id === "smc") {
              priority = isExtragalacticView ? 82 : 68;
            } else if (entry.obj.id === "solar-system" || entry.obj.id === "sagittarius-a") {
              priority = isExtragalacticView ? 55 : 95;
            } else if (entry.obj.kind === "exoplanet") {
              priority = 88;
            } else if (entry.obj.category === "nebulae") {
              priority = 60;
            }

            labelCandidates.push({
              le,
              entry,
              maxDist,
              minShowDist,
              isTightHost,
              galaxyTag,
              sx,
              sy,
              priority,
            });
          }
        };

        collectLabels(staticLabelEntries);
        collectLabels(dynamicLabelEntries);
        labelCandidates.sort((a, b) => b.priority - a.priority);

        placedLabelBoxes.length = 0;
        visibleLabelSnapshots.length = 0;
        for (let i = 0; i < labelCandidates.length; i += 1) {
          const c = labelCandidates[i];
          const boxW = c.galaxyTag ? 132 : 92;
          const boxH = c.galaxyTag ? 34 : 22;
          let collides = false;
          for (let j = 0; j < placedLabelBoxes.length; j += 1) {
            const b = placedLabelBoxes[j];
            if (
              Math.abs(c.sx - b.x) < (boxW + b.w) * 0.5 &&
              Math.abs(c.sy - b.y) < (boxH + b.h) * 0.5
            ) {
              collides = true;
              break;
            }
          }
          if (collides) {
            c.le.sprite.visible = false;
            continue;
          }
          placedLabelBoxes.push({ x: c.sx, y: c.sy, w: boxW, h: boxH });
          c.le.sprite.visible = true;
          visibleLabelSnapshots.push(c);
        }
      }

      // Smooth 60fps position + scale update ONLY for visible labels (zero allocations)
      for (let i = 0; i < visibleLabelSnapshots.length; i += 1) {
        const c = visibleLabelSnapshots[i];
        if (!c.entry.group.visible) {
          c.le.sprite.visible = false;
          continue;
        }
        c.le.sprite.position.set(
          c.entry.worldPos.x,
          c.entry.worldPos.y + c.le.yOffset,
          c.entry.worldPos.z
        );
        const camDist = camera.position.distanceTo(c.entry.worldPos);
        const sc = THREE.MathUtils.clamp(camDist * (c.galaxyTag ? 0.044 : 0.036), 1.0, 220);
        const aspect = c.le.aspect || 5.7;
        const hScale = c.galaxyTag ? sc * 1.15 : sc * 0.84;
        c.le.sprite.scale.set(hScale * aspect, hScale, 1);

        const baseOp = THREE.MathUtils.clamp(
          1 - (camDist / c.maxDist) * 0.45,
          0.42,
          c.galaxyTag ? 0.94 : 0.86
        );
        const nearFade = c.isTightHost
          ? THREE.MathUtils.clamp((camDist - c.minShowDist) / 70, 0, 1)
          : 1;
        c.le.mat.opacity = baseOp * nearFade;
      }
    }

    composer.render();
    rafId = window.requestAnimationFrame(loop);
  };

  rafId = window.requestAnimationFrame(loop);

  return {
    flyTo,
    viewStarSystem,
    exitStarSystem,
    zoomToOverview,
    flyToLocalGroupOverview,
    zoomByFactor: applyZoomFactor,
    setContinuousZoom,
    setNasaCatalog,
    setThrottle: (m) => {
      throttleMultiplier = Math.max(0.5, Math.min(8, Number(m) || 1));
    },
    setTrackingPaused: (paused) => {
      isTrackingPaused = Boolean(paused);
      if (!isTrackingPaused && trackedId) {
        const te = objectRegistry.get(trackedId);
        if (te) {
          prevTrackedPos.copy(te.worldPos);
          hasPrevTrackedPos = true;
        }
      } else if (isTrackingPaused) {
        hasPrevTrackedPos = false;
      }
    },
    setCosmicDeltaYears,
    setCosmicOutcome,
    setLayerVisibility,
    selectObjectById: (id) => {
      selectedId = id || null;
    },
    getSelectedId: () => selectedId,
    dispose() {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      clearDynamicStarSystem();
      solMiniSystem.dispose();
      if (nasaStarfieldPoints) {
        nasaStarfieldPoints.geometry.dispose();
        nasaStarfieldPoints.material.dispose();
      }
      for (const r of flagshipHzRingByHostId.values()) {
        disposeObjectTree(r, protectedTextures);
      }
      for (const le of staticLabelEntries) {
        le.tex.dispose();
        le.mat.dispose();
      }
      controls.removeEventListener("start", handleControlsStart);
      controls.dispose();
      domEl.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      domEl.removeEventListener("dblclick", handleDoubleClick);
      window.removeEventListener("resize", handleResize);
      for (const tex of loadedTextures) {
        tex.dispose();
      }
      selectionBorderTex.dispose();
      selectionShadowMat.dispose();
      // Full GPU scene cleanup + forceContextLoss so Outer Space never leaks WebGL contexts into CesiumJS
      const disposedTex = new Set(loadedTextures);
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
          if (mat.map && !disposedTex.has(mat.map) && typeof mat.map.dispose === "function") {
            disposedTex.add(mat.map);
            mat.map.dispose();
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
