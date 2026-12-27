import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import {
  OUTER_OBJECT_BY_ID,
  OUTER_SPACE_OBJECTS,
  OUTER_SPACE_TEXTURE_URLS,
} from "./outerSpaceCatalog.js";
import {
  createBlackHoleObject,
  createCircularStarPointTexture,
  createCosmicWebObject,
  createExoplanetObject,
  createGalaxyPlaneObject,
  createMilkyWayGalaxyObject,
  createNebulaObject,
  createOuterSpaceBackdrop,
  createPulsarObject,
  createSpectralStarObject,
} from "./outerSpaceShaders.js";

export const OUTER_SPACE_ENGINE_REV = Date.now();

const GLOBAL_MAX_DISTANCE = 32000;

function createRng(seedInit) {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildHairlineOrbit(radius, colorHex = "#cbd5e1", opacity = 0.2) {
  const pts = [];
  for (let i = 0; i <= 112; i += 1) {
    const a = (i / 112) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, -Math.sin(a) * radius));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  return new THREE.Line(geo, mat);
}

/**
 * Photorealistic 60fps Three.js Outer Space Deep-Universe Engine
 * Zero square pixels, zero floating 3D text labels, zero 3D selection circles.
 */
export function createOuterSpaceEngine(container, callbacks) {
  const { onFlightUpdate, onSelectObject, onEmptyClick, onHoverChange, onArrival } =
    callbacks;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#020308");

  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);
  const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 220000);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    0.45,
    0.55,
    1.15 // Only incandescent star cores, photon rings, and pulsar jets glow
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  // Soft ambient light so shadowed sides of exoplanets remain dramatic without disappearing completely
  scene.add(new THREE.AmbientLight("#64748b", 0.16));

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
  loadedTextures.push(circularStarTex);

  // === 1. REAL MILKY WAY SKYBOX + CIRCULAR FOREGROUND PARALLAX STARFIELD ===
  const backdropGroup = createOuterSpaceBackdrop(
    loadPhotoTex("milky_way"),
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
  const animatedBlackHoles = [];
  const animatedPulsars = [];
  const orbitingBodies = [];
  let milkyWayStars = null;

  // First pass: construct top-level & host objects (Milky Way, galaxies, black holes, nebulae, stars)
  for (const obj of OUTER_SPACE_OBJECTS) {
    if (obj.orbitRadius) continue;

    if (obj.kind === "milky-way") {
      const mw = createMilkyWayGalaxyObject(circularStarTex);
      mw.group.position.set(obj.scenePos[0], obj.scenePos[1], obj.scenePos[2]);
      mw.group.rotation.set(0.21, 0, -0.09);
      layerGroups.galaxies.add(mw.group);
      milkyWayStars = mw.stars;
      objectRegistry.set(obj.id, {
        obj,
        group: mw.group,
        hitSphere: null,
        worldPos: new THREE.Vector3(...obj.scenePos),
        layerKey: "galaxies",
      });
    } else if (obj.kind === "galaxy-plane") {
      const gTex = loadPhotoTex(obj.textureKey);
      const gal = createGalaxyPlaneObject(obj, gTex, circularStarTex);
      gal.group.position.set(obj.scenePos[0], obj.scenePos[1], obj.scenePos[2]);
      layerGroups.galaxies.add(gal.group);
      objectRegistry.set(obj.id, {
        obj,
        group: gal.group,
        hitSphere: gal.hitSphere,
        worldPos: new THREE.Vector3(...obj.scenePos),
        layerKey: "galaxies",
      });
    } else if (obj.kind === "black-hole") {
      const bh = createBlackHoleObject(obj);
      bh.group.position.set(obj.scenePos[0], obj.scenePos[1], obj.scenePos[2]);
      layerGroups.blackHoles.add(bh.group);
      animatedBlackHoles.push(bh);
      objectRegistry.set(obj.id, {
        obj,
        group: bh.group,
        hitSphere: bh.hitSphere,
        worldPos: new THREE.Vector3(...obj.scenePos),
        layerKey: "blackHoles",
      });
    } else if (obj.kind === "pulsar") {
      const p = createPulsarObject(obj);
      p.group.position.set(obj.scenePos[0], obj.scenePos[1], obj.scenePos[2]);
      layerGroups.blackHoles.add(p.group);
      animatedPulsars.push(p);
      objectRegistry.set(obj.id, {
        obj,
        group: p.group,
        hitSphere: p.hitSphere,
        worldPos: new THREE.Vector3(...obj.scenePos),
        layerKey: "blackHoles",
      });
    } else if (obj.kind === "nebula") {
      const nTex = loadPhotoTex(obj.textureKey);
      const neb = createNebulaObject(obj, nTex, circularStarTex);
      neb.group.position.set(obj.scenePos[0], obj.scenePos[1], obj.scenePos[2]);
      layerGroups.nebulae.add(neb.group);
      objectRegistry.set(obj.id, {
        obj,
        group: neb.group,
        hitSphere: neb.hitSphere,
        worldPos: new THREE.Vector3(...obj.scenePos),
        layerKey: "nebulae",
      });
    } else if (obj.kind === "star") {
      const st = createSpectralStarObject(obj);
      st.group.position.set(obj.scenePos[0], obj.scenePos[1], obj.scenePos[2]);
      // Add local PointLight for exoplanet host stars so orbiting worlds have real day/night crescent lighting!
      const hasOrbitingChildren = OUTER_SPACE_OBJECTS.some(
        (c) => c.parentId === obj.id && c.orbitRadius
      );
      if (hasOrbitingChildren) {
        const starLight = new THREE.PointLight(obj.color || "#ffffff", 2.8, 95, 1.2);
        st.group.add(starLight);
      }
      layerGroups.stars.add(st.group);
      animatedStarMaterials.push(st.material);
      objectRegistry.set(obj.id, {
        obj,
        group: st.group,
        hitSphere: st.hitSphere,
        worldPos: new THREE.Vector3(...obj.scenePos),
        layerKey: "stars",
      });
    }
  }

  // Second pass: construct orbiting exoplanets & binary companions (TRAPPIST-1b..1h, Proxima b, Kepler-186f, HD 189733b, Sirius B)
  for (const obj of OUTER_SPACE_OBJECTS) {
    if (!obj.orbitRadius || !obj.parentId) continue;
    const parentEntry = objectRegistry.get(obj.parentId);
    if (!parentEntry) continue;

    // Clean hairline orbit around host star
    const orbitLine = buildHairlineOrbit(obj.orbitRadius, "#cbd5e1", 0.22);
    parentEntry.group.add(orbitLine);

    const built =
      obj.kind === "star"
        ? createSpectralStarObject(obj)
        : createExoplanetObject(obj);
    if (obj.kind === "star" && built.material) {
      animatedStarMaterials.push(built.material);
    }

    const r = obj.orbitRadius;
    const ang = obj.orbitPhase || 0;
    const lx = Math.cos(ang) * r;
    const lz = -Math.sin(ang) * r;
    built.group.position.set(lx, 0, lz);
    parentEntry.group.add(built.group);

    const worldPos = new THREE.Vector3(
      parentEntry.worldPos.x + lx,
      parentEntry.worldPos.y,
      parentEntry.worldPos.z + lz
    );
    const entry = {
      obj,
      group: built.group,
      mesh: built.mesh,
      hitSphere: built.hitSphere,
      parentPos: parentEntry.worldPos,
      worldPos,
      orbitLine,
      layerKey: "stars",
    };
    objectRegistry.set(obj.id, entry);
    orbitingBodies.push(entry);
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

  // === 4. CAMERA, FLIGHT & PROPORTIONAL ZOOM CONTROLLER ===
  let currentFocusId = "milky-way";
  let selectedId = null;
  let hoveredId = null;
  let throttleMultiplier = 1.0;
  let isTrackingPaused = false;
  let continuousZoomDir = 0;
  let lastTrackedFocusId = "milky-way";
  const prevFocusWorldPos = new THREE.Vector3(0, 0, 0);

  const orbitState = {
    yaw: 0.42,
    pitch: 0.56,
    distance: 1320,
    targetYaw: 0.42,
    targetPitch: 0.56,
    targetDistance: 1320,
  };
  const lookAtPoint = new THREE.Vector3(0, 0, 0);
  let flight = null;
  let lastHudEmitMs = 0;

  function getMinDistanceFor(id) {
    const entry = objectRegistry.get(id);
    if (!entry) return 2.0;
    const o = entry.obj;
    if (o.kind === "milky-way") return 65;
    if (o.kind === "galaxy-plane") return o.sceneRadius * 0.65;
    if (o.kind === "nebula") return o.sceneRadius * 0.55;
    if (o.kind === "black-hole") return o.sceneRadius * 1.9;
    return Math.max(1.8, o.sceneRadius * 1.5);
  }

  function computeCosmicDistanceLy(fromObj, toObj) {
    if (!fromObj || !toObj || fromObj.id === toObj.id) return 0;
    const diff = Math.abs((toObj.distanceLy || 0) - (fromObj.distanceLy || 0));
    if (diff > 0.5) return diff;
    // Same host system (e.g. TRAPPIST-1b -> TRAPPIST-1e)
    return 0.0005;
  }

  function flyTo(targetId) {
    const dest = objectRegistry.get(targetId);
    if (!dest) return;
    const origin = objectRegistry.get(currentFocusId) || dest;
    const totalLy = computeCosmicDistanceLy(origin.obj, dest.obj);

    const startCamPos = camera.position.clone();
    const startLookAt = lookAtPoint.clone();

    // Front / sunlit 3/4 ideal framing angle
    let arriveYaw = 0.46;
    let arrivePitch = dest.obj.kind === "milky-way" ? 0.58 : 0.24;
    if (dest.obj.orbitRadius && dest.parentPos) {
      // Sunlit 3/4 side facing host star!
      const toHost = dest.parentPos.clone().sub(dest.worldPos).normalize();
      arriveYaw = Math.atan2(toHost.x, toHost.z) + 0.56;
      arrivePitch = 0.22;
    } else if (dest.obj.kind === "black-hole") {
      arriveYaw = 0.28;
      arrivePitch = 0.16;
    }

    const arriveDist = dest.obj.viewDistance || dest.obj.sceneRadius * 4.0;
    const sceneDist = dest.worldPos.distanceTo(startCamPos);
    const midPoint = startCamPos.clone().lerp(dest.worldPos, 0.45);
    midPoint.y += Math.min(340, Math.max(8, sceneDist * 0.14));

    const baseDurationSec =
      sceneDist < 30
        ? 2.0
        : sceneDist < 220
          ? 3.4
          : Math.min(6.2, 4.2 + Math.log10(sceneDist) * 0.6);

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
      totalLy,
      baseDurationSec,
      progress: 0,
    };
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

  function zoomToOverview() {
    flight = null;
    currentFocusId = "milky-way";
    orbitState.targetYaw = 0.48;
    orbitState.targetPitch = 0.52;
    orbitState.targetDistance = 4200;
    isTrackingPaused = false;
    onFlightUpdate?.({
      inFlight: false,
      originName: "",
      destName: "Local Universe",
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
        destName: OUTER_OBJECT_BY_ID.get(currentFocusId)?.name || "",
        destId: currentFocusId,
        speedLyPerSec: 0,
        remainingLy: 0,
        etaSec: 0,
        progress: 1,
      });
    }
    const minD = getMinDistanceFor(currentFocusId);
    orbitState.targetDistance = Math.max(
      minD,
      Math.min(GLOBAL_MAX_DISTANCE, orbitState.targetDistance * factor)
    );
  }

  function setContinuousZoom(dir) {
    continuousZoomDir = dir > 0 ? 1 : dir < 0 ? -1 : 0;
    if (continuousZoomDir !== 0 && flight) {
      flight = null;
    }
  }

  function setLayerVisibility(next) {
    if (!next) return;
    if (typeof next.stars === "boolean") layerGroups.stars.visible = next.stars;
    if (typeof next.nebulae === "boolean") layerGroups.nebulae.visible = next.nebulae;
    if (typeof next.blackHoles === "boolean")
      layerGroups.blackHoles.visible = next.blackHoles;
    if (typeof next.galaxies === "boolean") layerGroups.galaxies.visible = next.galaxies;
    if (typeof next.cosmicWeb === "boolean")
      layerGroups.cosmicWeb.visible = next.cosmicWeb;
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
      if (!layerGroups[entry.layerKey]?.visible) continue;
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
      if (!layerGroups[entry.layerKey]?.visible) continue;
      pickMeshes.push(entry.hitSphere);
    }
    const hits = raycaster.intersectObjects(pickMeshes, false);
    if (hits.length > 0) {
      return hits[0].object.userData?.objectId || null;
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
    domEl.setPointerCapture?.(e.pointerId);
    domEl.style.cursor = "grabbing";
  };

  const handlePointerMove = (e) => {
    if (isDragging) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      totalMove += Math.hypot(dx, dy);

      if (!flight) {
        orbitState.targetYaw -= dx * 0.0055;
        orbitState.targetPitch = Math.max(
          -1.42,
          Math.min(1.42, orbitState.targetPitch + dy * 0.0055)
        );
      }
      return;
    }

    const now = performance.now();
    if (now - lastHoverCheck < 60) return;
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
        onSelectObject?.(hitId);
      } else {
        onEmptyClick?.();
      }
    }
  };

  const handleWheel = (e) => {
    e.preventDefault();
    const normDelta =
      e.deltaMode === 1
        ? e.deltaY * 28
        : e.deltaMode === 2
          ? e.deltaY * 420
          : e.deltaY;
    const step = THREE.MathUtils.clamp(Math.abs(normDelta) * 0.0022, 0.05, 0.32);
    applyZoomFactor(Math.exp(Math.sign(normDelta) * step * 1.25));
  };

  const handleResize = () => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloomPass.resolution.set(w, h);
  };

  domEl.style.cursor = "grab";
  domEl.addEventListener("pointerdown", handlePointerDown);
  window.addEventListener("pointermove", handlePointerMove);
  window.addEventListener("pointerup", handlePointerUp);
  window.addEventListener("pointercancel", handlePointerUp);
  domEl.addEventListener("wheel", handleWheel, { passive: false });
  window.addEventListener("resize", handleResize);

  // === 6. MAIN 60FPS ANIMATION LOOP ===
  let rafId = null;
  let lastFrameMs = performance.now();
  let elapsedSec = 0;

  const loop = (nowMs) => {
    const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) * 0.001));
    lastFrameMs = nowMs;
    elapsedSec += dtSec;

    // 1. Animate spectral stellar photospheres
    for (let i = 0; i < animatedStarMaterials.length; i += 1) {
      animatedStarMaterials[i].uniforms.uTime.value = elapsedSec;
    }

    // 2. Animate gravitational-lensing black hole accretion disks & orient lensing billboards toward camera
    for (let i = 0; i < animatedBlackHoles.length; i += 1) {
      const bh = animatedBlackHoles[i];
      for (let m = 0; m < bh.materials.length; m += 1) {
        bh.materials[m].uniforms.uTime.value = elapsedSec;
      }
      bh.lensingQuad.quaternion.copy(camera.quaternion);
    }

    // 3. Rapidly spin Crab Pulsar synchrotron lighthouse beams
    for (let i = 0; i < animatedPulsars.length; i += 1) {
      animatedPulsars[i].beamPivot.rotation.y += dtSec * 14.0;
    }

    // 4. Slow stately rotation of Milky Way spiral starfield
    if (milkyWayStars) {
      milkyWayStars.rotation.y += dtSec * 0.004;
    }

    // 5. Update orbiting exoplanets & Sirius B binary
    for (let i = 0; i < orbitingBodies.length; i += 1) {
      const entry = orbitingBodies[i];
      const o = entry.obj;
      const ang = (o.orbitPhase || 0) + (elapsedSec / (o.orbitPeriodSec || 40)) * Math.PI * 2;
      const lx = Math.cos(ang) * o.orbitRadius;
      const lz = -Math.sin(ang) * o.orbitRadius;
      entry.group.position.set(lx, 0, lz);
      entry.worldPos.set(
        entry.parentPos.x + lx,
        entry.parentPos.y,
        entry.parentPos.z + lz
      );
      if (entry.mesh) {
        entry.mesh.rotation.y += dtSec * 0.16;
      }
    }

    // 6. Camera flight OR delta-tracked orbital control
    let streakStrength = 0;

    if (flight) {
      const duration = Math.max(0.7, flight.baseDurationSec / throttleMultiplier);
      flight.progress = Math.min(1, flight.progress + dtSec / duration);
      const u = flight.progress;
      const ease = u * u * u * (u * (u * 6 - 15) + 10);
      const velBell = 30 * u * u * (1 - u) * (1 - u);
      const speedLyPerSec = (flight.totalLy / duration) * velBell;
      const remainingLy = flight.totalLy * (1 - ease);
      const etaSec = Math.max(0, (1 - u) * duration);

      const destEntry = objectRegistry.get(flight.destId);
      const destCenter = destEntry ? destEntry.worldPos : flight.startLookAt;
      const endOffset = new THREE.Vector3(
        Math.sin(flight.arriveYaw) * Math.cos(flight.arrivePitch) * flight.arriveDist,
        Math.sin(flight.arrivePitch) * flight.arriveDist,
        Math.cos(flight.arriveYaw) * Math.cos(flight.arrivePitch) * flight.arriveDist
      );
      const endCamPos = destCenter.clone().add(endOffset);

      const inv = 1 - ease;
      camera.position.set(
        inv * inv * flight.startCamPos.x +
          2 * inv * ease * flight.midPoint.x +
          ease * ease * endCamPos.x,
        inv * inv * flight.startCamPos.y +
          2 * inv * ease * flight.midPoint.y +
          ease * ease * endCamPos.y,
        inv * inv * flight.startCamPos.z +
          2 * inv * ease * flight.midPoint.z +
          ease * ease * endCamPos.z
      );

      lookAtPoint.lerpVectors(flight.startLookAt, destCenter, Math.min(1, ease * 1.15));
      camera.lookAt(lookAtPoint);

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
        lastTrackedFocusId = flight.destId;
        if (destEntry) prevFocusWorldPos.copy(destEntry.worldPos);
        orbitState.yaw = flight.arriveYaw;
        orbitState.targetYaw = flight.arriveYaw;
        orbitState.pitch = flight.arrivePitch;
        orbitState.targetPitch = flight.arrivePitch;
        orbitState.distance = flight.arriveDist;
        orbitState.targetDistance = flight.arriveDist;
        const arrivedId = flight.destId;
        flight = null;
        onArrival?.(arrivedId);
      }
    } else {
      if (continuousZoomDir !== 0) {
        const minD = getMinDistanceFor(currentFocusId);
        orbitState.targetDistance = Math.max(
          minD,
          Math.min(
            GLOBAL_MAX_DISTANCE,
            orbitState.targetDistance * Math.exp(continuousZoomDir * dtSec * 1.55)
          )
        );
      }

      if (!isDragging && !isTrackingPaused) {
        orbitState.targetYaw += 0.028 * dtSec;
      }

      const damp = Math.min(1, dtSec * 8.5);
      orbitState.yaw += (orbitState.targetYaw - orbitState.yaw) * damp;
      orbitState.pitch += (orbitState.targetPitch - orbitState.pitch) * damp;
      orbitState.distance += (orbitState.targetDistance - orbitState.distance) * damp;

      const focusEntry = objectRegistry.get(currentFocusId);
      if (focusEntry) {
        if (lastTrackedFocusId === currentFocusId) {
          lookAtPoint.x += focusEntry.worldPos.x - prevFocusWorldPos.x;
          lookAtPoint.y += focusEntry.worldPos.y - prevFocusWorldPos.y;
          lookAtPoint.z += focusEntry.worldPos.z - prevFocusWorldPos.z;
          lookAtPoint.lerp(focusEntry.worldPos, Math.min(1, dtSec * 8));
        } else {
          lastTrackedFocusId = currentFocusId;
          lookAtPoint.lerp(focusEntry.worldPos, Math.min(1, dtSec * 10));
        }
        prevFocusWorldPos.copy(focusEntry.worldPos);
      }

      const ox = Math.sin(orbitState.yaw) * Math.cos(orbitState.pitch) * orbitState.distance;
      const oy = Math.sin(orbitState.pitch) * orbitState.distance;
      const oz = Math.cos(orbitState.yaw) * Math.cos(orbitState.pitch) * orbitState.distance;
      camera.position.set(lookAtPoint.x + ox, lookAtPoint.y + oy, lookAtPoint.z + oz);
      camera.lookAt(lookAtPoint);
    }

    streakMat.opacity = streakStrength * 0.42;
    backdropGroup.position.copy(camera.position);

    composer.render();
    rafId = window.requestAnimationFrame(loop);
  };

  rafId = window.requestAnimationFrame(loop);

  return {
    flyTo,
    zoomToOverview,
    zoomByFactor: applyZoomFactor,
    setContinuousZoom,
    setThrottle: (m) => {
      throttleMultiplier = Math.max(0.5, Math.min(8, Number(m) || 1));
    },
    setTrackingPaused: (paused) => {
      isTrackingPaused = Boolean(paused);
    },
    setLayerVisibility,
    selectObjectById: (id) => {
      selectedId = id || null;
    },
    getSelectedId: () => selectedId,
    dispose() {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      domEl.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      domEl.removeEventListener("wheel", handleWheel);
      window.removeEventListener("resize", handleResize);
      for (const tex of loadedTextures) {
        tex.dispose();
      }
      composer.dispose();
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    },
  };
}
