import * as THREE from "three";
import {
  computeKopparapuHabitableZone,
  solveKeplerEquation,
} from "../../physics/physicsConstants.js";
import {
  createHabitableZoneRing,
  createSoftGlowTexture,
} from "./outerSpaceShaders.js";
import { createInterstellarHeliosphereMist } from "../space/heliosphereMist.js";

const DEG2RAD = Math.PI / 180;
const TWO_PI = Math.PI * 2;

function createRng(seedInit) {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Unified monotonic compressed radial mapping for the Sol mini-orrery inside Outer Space.
 * Smooth power + log curve so inner rocky worlds, Kopparapu Green Belt, Main Asteroid Belt,
 * outer giants, tilted comets, Kuiper Belt, and 120 AU Heliosphere all read cleanly in one frame
 * with zero clipping and zero kinks.
 *
 * Strictly visual mapping: all HUD/inspector readouts use real physical AU / days / km/s.
 */
export function mapSolAU(rAU) {
  const safeR = Math.max(0.01, Number.isFinite(rAU) ? rAU : 0.01);
  return 3.2 + 10.6 * Math.pow(safeR, 0.36) + 9.4 * Math.log1p(safeR * 0.72);
}

/**
 * Evaluate a true 3D Keplerian orbital point in real AU, then project its radial distance
 * smoothly through mapSolAU(rAU) while preserving exact 3D inclination and node orientation.
 * Guaranteed NaN-free even for high-eccentricity comets (e up to 0.967).
 */
export function evalCompressedKeplerPoint(el, eccentricAnomaly, outVec) {
  const a = Math.max(0.05, el.a);
  const e = Math.max(0, Math.min(0.99, el.e || 0));
  const cosE = Math.cos(eccentricAnomaly);
  const sinE = Math.sin(eccentricAnomaly);
  const sqrtOneMinusE2 = Math.sqrt(Math.max(1e-6, 1 - e * e));

  // Perifocal coordinates in real AU
  const xPeri = a * (cosE - e);
  const yPeri = a * sqrtOneMinusE2 * sinE;

  const inc = (el.incDeg || 0) * DEG2RAD;
  const omega = (el.argPeriDeg || 0) * DEG2RAD;
  const raan = (el.raanDeg || 0) * DEG2RAD;

  const cosO = Math.cos(raan);
  const sinO = Math.sin(raan);
  const cosW = Math.cos(omega);
  const sinW = Math.sin(omega);
  const cosI = Math.cos(inc);
  const sinI = Math.sin(inc);

  // Heliocentric ecliptic coordinates (AU): X-Z ecliptic plane, +Y ecliptic north
  const xAu =
    (cosO * cosW - sinO * sinW * cosI) * xPeri +
    (-cosO * sinW - sinO * cosW * cosI) * yPeri;
  const zEclAu =
    (sinO * cosW + cosO * sinW * cosI) * xPeri +
    (-sinO * sinW + cosO * cosW * cosI) * yPeri;
  const yAu = sinW * sinI * xPeri + cosW * sinI * yPeri;

  const rAu = Math.hypot(xAu, yAu, zEclAu);
  if (!Number.isFinite(rAu) || rAu < 1e-6) {
    outVec.set(mapSolAU(a * (1 - e)), 0, 0);
    return outVec;
  }

  const mappedR = mapSolAU(rAu);
  const scale = mappedR / rAu;
  outVec.set(xAu * scale, yAu * scale, -zEclAu * scale);
  return outVec;
}

// NASA J2000 physical orbital elements for all 8 planets
export const SOL_MINI_PLANETS = Object.freeze([
  {
    id: "sol-mercury",
    name: "Mercury",
    a: 0.3871,
    e: 0.2056,
    incDeg: 7.0,
    raanDeg: 48.3,
    argPeriDeg: 29.1,
    periodDays: 87.969,
    phase0: 0.65,
    radius: 0.44,
    color: "#bfb7ae",
    haloColor: "#d6cfc7",
  },
  {
    id: "sol-venus",
    name: "Venus",
    a: 0.7233,
    e: 0.0068,
    incDeg: 3.39,
    raanDeg: 76.7,
    argPeriDeg: 54.9,
    periodDays: 224.701,
    phase0: 2.35,
    radius: 0.58,
    color: "#e6cfa3",
    haloColor: "#f3e2be",
  },
  {
    id: "sol-earth",
    name: "Earth",
    a: 1.0,
    e: 0.0167,
    incDeg: 0.0,
    raanDeg: 0.0,
    argPeriDeg: 102.9,
    periodDays: 365.256,
    phase0: 4.15,
    radius: 0.64,
    color: "#5fa8f5",
    haloColor: "#93c5fd",
  },
  {
    id: "sol-mars",
    name: "Mars",
    a: 1.5237,
    e: 0.0934,
    incDeg: 1.85,
    raanDeg: 49.6,
    argPeriDeg: 286.5,
    periodDays: 686.98,
    phase0: 5.55,
    radius: 0.52,
    color: "#d67a56",
    haloColor: "#eda182",
  },
  {
    id: "sol-jupiter",
    name: "Jupiter",
    a: 5.2034,
    e: 0.0484,
    incDeg: 1.31,
    raanDeg: 100.5,
    argPeriDeg: 273.9,
    periodDays: 4332.59,
    phase0: 1.18,
    radius: 1.38,
    color: "#d8b48a",
    haloColor: "#ead2b3",
  },
  {
    id: "sol-saturn",
    name: "Saturn",
    a: 9.5371,
    e: 0.0542,
    incDeg: 2.49,
    raanDeg: 113.7,
    argPeriDeg: 339.4,
    periodDays: 10759.22,
    phase0: 3.65,
    radius: 1.18,
    color: "#e4cf9b",
    haloColor: "#f2e4bd",
    hasRings: true,
    obliquityDeg: 26.73,
  },
  {
    id: "sol-uranus",
    name: "Uranus",
    a: 19.1913,
    e: 0.0472,
    incDeg: 0.77,
    raanDeg: 74.0,
    argPeriDeg: 96.5,
    periodDays: 30685.4,
    phase0: 0.25,
    radius: 0.88,
    color: "#8ed4e5",
    haloColor: "#bae6fd",
  },
  {
    id: "sol-neptune",
    name: "Neptune",
    a: 30.069,
    e: 0.0086,
    incDeg: 1.77,
    raanDeg: 131.8,
    argPeriDeg: 273.2,
    periodDays: 60189.0,
    phase0: 4.82,
    radius: 0.86,
    color: "#5780e6",
    haloColor: "#93b4fb",
  },
]);

// Real inclined Solar System minor bodies & comets (amber/gold & ice-blue/cyan elliptical traces)
export const SOL_MINI_MINOR_BODIES = Object.freeze([
  {
    id: "sol-encke",
    name: "2P/Encke",
    a: 2.215,
    e: 0.8483,
    incDeg: 11.78,
    raanDeg: 334.6,
    argPeriDeg: 186.5,
    periodDays: 1204.2,
    phase0: 1.4,
    color: "#d99b52",
    orbitOpacity: 0.34,
  },
  {
    id: "sol-67p",
    name: "67P/C–G",
    a: 3.463,
    e: 0.641,
    incDeg: 7.04,
    raanDeg: 50.1,
    argPeriDeg: 12.8,
    periodDays: 2352.0,
    phase0: 3.9,
    color: "#67c4e8",
    orbitOpacity: 0.34,
  },
  {
    id: "sol-ceres",
    name: "Ceres",
    a: 2.768,
    e: 0.0758,
    incDeg: 10.59,
    raanDeg: 80.3,
    argPeriDeg: 73.6,
    periodDays: 1681.6,
    phase0: 2.2,
    color: "#c8a66b",
    orbitOpacity: 0.28,
  },
  {
    id: "sol-pluto",
    name: "Pluto",
    a: 39.482,
    e: 0.2488,
    incDeg: 17.16,
    raanDeg: 110.3,
    argPeriDeg: 113.8,
    periodDays: 90560.0,
    phase0: 5.1,
    color: "#7db4dc",
    orbitOpacity: 0.36,
  },
  {
    id: "sol-halley",
    name: "1P/Halley",
    a: 17.834,
    e: 0.9671,
    incDeg: 162.26,
    raanDeg: 58.4,
    argPeriDeg: 111.3,
    periodDays: 27510.0,
    phase0: 2.85,
    color: "#80d0e6",
    orbitOpacity: 0.3,
  },
]);

function buildCompressedOrbitLoop(el, colorHex, opacity, segments = 160) {
  const pts = [];
  const tmp = new THREE.Vector3();
  for (let i = 0; i < segments; i += 1) {
    const E = (i / segments) * TWO_PI;
    evalCompressedKeplerPoint(el, E, tmp);
    pts.push(tmp.clone());
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  return new THREE.LineLoop(geo, mat);
}

function createSaturnRingTexture() {
  const w = 256;
  const h = 8;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.0, "rgba(180, 160, 128, 0.0)");
  grad.addColorStop(0.14, "rgba(196, 174, 136, 0.32)"); // C ring
  grad.addColorStop(0.28, "rgba(232, 212, 170, 0.82)"); // B ring
  grad.addColorStop(0.56, "rgba(222, 200, 158, 0.78)");
  grad.addColorStop(0.62, "rgba(40, 35, 28, 0.08)"); // Cassini Division
  grad.addColorStop(0.69, "rgba(210, 190, 154, 0.62)"); // A ring
  grad.addColorStop(0.88, "rgba(194, 176, 144, 0.34)");
  grad.addColorStop(1.0, "rgba(180, 160, 128, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCompactLabelSprite(text, colorHex = "#cbd5e1", isZone = false) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 48;
  const ctx = canvas.getContext("2d");
  ctx.font = isZone
    ? '600 15px "Inter", "Segoe UI", system-ui, sans-serif'
    : '600 17px "Inter", "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(2, 6, 18, 0.95)";
  ctx.shadowBlur = 6;
  ctx.fillStyle = colorHex;
  ctx.fillText(String(text || "").toUpperCase(), 128, 24);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity: isZone ? 0.62 : 0.82,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.renderOrder = 32;
  return { sprite, tex, mat };
}

function createRestrainedSolMesh() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;
      void main() {
        vPos = normalize(position);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vPos;
      varying vec3 vViewDir;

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

      void main() {
        vec3 p = vPos * 6.5 + vec3(uTime * 0.06, -uTime * 0.04, uTime * 0.05);
        float gran = 0.55 * noise3(p) + 0.30 * noise3(p * 2.15) + 0.15 * noise3(p * 4.4);
        float mu = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        float limb = pow(mu, 0.58);

        vec3 coreCol = vec3(1.0, 0.94, 0.80);
        vec3 limbCol = vec3(0.95, 0.56, 0.18);
        vec3 col = mix(limbCol, coreCol, limb) * (0.84 + 0.36 * gran);
        // Restrained HDR (~1.26 at core) so inner planets & Green Belt remain razor-sharp
        gl_FragColor = vec4(col * (0.78 + 0.50 * limb), 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(2.6, 32, 24), mat);
  return { mesh, mat };
}

/**
 * Build the complete 6-layer Sol mini Solar System orrery designed to live permanently
 * on the live Milky Way `solar-system` anchor node with smooth distance-aware LOD.
 */
export function createSolMiniSystem(circularStarTex, { scale = 0.28 } = {}) {
  const root = new THREE.Group();
  root.scale.setScalar(scale);
  root.visible = true;

  const ownedTextures = [];
  const ownedGeos = [];
  const ownedMats = [];

  // === LAYER 1: CENTRAL SUN (SOL) + COMPACT RESTRAINED CORONA + LOCAL LIGHT ===
  const sol = createRestrainedSolMesh();
  sol.mesh.renderOrder = 6;
  root.add(sol.mesh);
  ownedGeos.push(sol.mesh.geometry);
  ownedMats.push(sol.mat);

  const coronaTex = createSoftGlowTexture([1.0, 0.95, 0.84], [0.98, 0.68, 0.28]);
  ownedTextures.push(coronaTex);
  const coronaMat = new THREE.SpriteMaterial({
    map: coronaTex,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    toneMapped: false,
  });
  ownedMats.push(coronaMat);
  const coronaSprite = new THREE.Sprite(coronaMat);
  coronaSprite.scale.set(11.0, 11.0, 1);
  coronaSprite.renderOrder = 7;
  root.add(coronaSprite);

  // Local point light illuminates planets & Main Asteroid Belt pebbles cleanly (scoped to the orrery)
  const solLight = new THREE.PointLight("#fff7e6", 3.4, 140 * scale, 0.65);
  root.add(solLight);

  // === LAYER 4: GREEN BELT (KOPPARAPU HABITABLE ZONE FOR SOL 1.0 L_sun, 5778 K) ===
  const hz = computeKopparapuHabitableZone(1.0, 5778);
  const greenBeltGroup = createHabitableZoneRing(
    mapSolAU(hz.optInnerAu),
    mapSolAU(hz.consInnerAu),
    mapSolAU(hz.consOuterAu),
    mapSolAU(hz.optOuterAu)
  );
  greenBeltGroup.renderOrder = 8;
  root.add(greenBeltGroup);

  // === LAYER 2: ALL 8 PLANETS + CRISP SILVER-GREY HAIRLINE ORBITS ===
  const planetGeo = new THREE.SphereGeometry(1, 20, 14);
  ownedGeos.push(planetGeo);

  const saturnRingTex = createSaturnRingTexture();
  ownedTextures.push(saturnRingTex);

  const planetEntries = [];
  const planetOrbitMats = [];
  const planetHaloMats = [];
  const labelEntries = [];
  const labelsGroup = new THREE.Group();
  labelsGroup.visible = false;
  root.add(labelsGroup);

  for (const p of SOL_MINI_PLANETS) {
    const orbitLoop = buildCompressedOrbitLoop(p, "#94a3b8", 0.26, 160);
    orbitLoop.renderOrder = 8;
    planetOrbitMats.push(orbitLoop.material);
    root.add(orbitLoop);

    const holder = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: p.color,
      roughness: 0.72,
      metalness: 0.04,
      emissive: new THREE.Color(p.color),
      emissiveIntensity: 0.28,
    });
    ownedMats.push(mat);
    const mesh = new THREE.Mesh(planetGeo, mat);
    mesh.scale.setScalar(p.radius);
    mesh.renderOrder = 7;
    holder.add(mesh);

    // Understated pinpoint halo so small inner planets stay effortlessly legible from overview distance
    const haloMat = new THREE.SpriteMaterial({
      map: circularStarTex,
      color: p.haloColor,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    ownedMats.push(haloMat);
    planetHaloMats.push(haloMat);
    const halo = new THREE.Sprite(haloMat);
    halo.scale.setScalar(p.radius * 3.5);
    halo.renderOrder = 9;
    holder.add(halo);

    // Saturn translucent ring plane tilted at ~26.73 deg obliquity
    if (p.hasRings) {
      const ringGeo = new THREE.RingGeometry(p.radius * 1.38, p.radius * 2.55, 64);
      const posAttr = ringGeo.attributes.position;
      const uvAttr = ringGeo.attributes.uv;
      const rIn = p.radius * 1.38;
      const rOut = p.radius * 2.55;
      for (let k = 0; k < posAttr.count; k += 1) {
        const vx = posAttr.getX(k);
        const vy = posAttr.getY(k);
        const dist = Math.hypot(vx, vy);
        const u = (dist - rIn) / Math.max(1e-5, rOut - rIn);
        uvAttr.setXY(k, u, 0.5);
      }
      ownedGeos.push(ringGeo);

      const ringMat = new THREE.MeshBasicMaterial({
        map: saturnRingTex,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      ownedMats.push(ringMat);
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI * 0.5 - (p.obliquityDeg || 26.73) * DEG2RAD;
      ringMesh.rotation.z = 0.25;
      ringMesh.renderOrder = 9;
      holder.add(ringMesh);
    }

    root.add(holder);

    // Compressed angular rate so inner worlds glide smoothly while outer giants visibly drift
    const periodYears = p.periodDays / 365.256;
    const angularSpeed = TWO_PI / (13.0 * Math.pow(Math.max(0.2, periodYears), 0.44));

    const label = createCompactLabelSprite(p.name, "#e2e8f0", false);
    labelsGroup.add(label.sprite);
    ownedTextures.push(label.tex);
    ownedMats.push(label.mat);

    const entry = {
      el: p,
      holder,
      angularSpeed,
      meanAnomaly: p.phase0,
      label,
      yOffset: p.radius + 2.4,
    };
    evalCompressedKeplerPoint(p, solveKeplerEquation(p.phase0, p.e), holder.position);
    planetEntries.push(entry);
    labelEntries.push({
      sprite: label.sprite,
      mat: label.mat,
      baseOpacity: 0.82,
      getPos: () => holder.position,
      yOffset: entry.yOffset,
      scaleFactor: 0.032 / scale,
    });
  }

  // === LAYER 3: REAL INCLINED MINOR-BODY / COMET ELLIPSES (AMBER & ICE-BLUE) ===
  const minorEntries = [];
  const minorOrbitItems = [];
  const minorDotGeo = new THREE.SphereGeometry(0.28, 10, 8);
  ownedGeos.push(minorDotGeo);

  for (const mb of SOL_MINI_MINOR_BODIES) {
    const orbitLoop = buildCompressedOrbitLoop(mb, mb.color, mb.orbitOpacity, 180);
    orbitLoop.renderOrder = 9;
    minorOrbitItems.push({ mat: orbitLoop.material, baseOpacity: mb.orbitOpacity });
    root.add(orbitLoop);

    const dotMat = new THREE.MeshBasicMaterial({ color: mb.color });
    ownedMats.push(dotMat);
    const dotMesh = new THREE.Mesh(minorDotGeo, dotMat);
    dotMesh.renderOrder = 9;

    const glowMat = new THREE.SpriteMaterial({
      map: circularStarTex,
      color: mb.color,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    ownedMats.push(glowMat);
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(1.9, 1.9, 1);
    glow.renderOrder = 10;
    dotMesh.add(glow);

    root.add(dotMesh);

    const periodYears = mb.periodDays / 365.256;
    const angularSpeed = TWO_PI / (15.0 * Math.pow(Math.max(0.5, periodYears), 0.42));
    const E0 = solveKeplerEquation(mb.phase0, mb.e);
    evalCompressedKeplerPoint(mb, E0, dotMesh.position);

    minorEntries.push({
      el: mb,
      mesh: dotMesh,
      glowMat,
      angularSpeed,
      meanAnomaly: mb.phase0,
    });
  }

  // === LAYER 5A: MAIN ASTEROID BELT (~2.1 - 3.3 AU BETWEEN MARS & JUPITER) ===
  const mainBeltGroup = new THREE.Group();
  root.add(mainBeltGroup);

  const beltRng = createRng(41107);
  // Irregular rocky pebble geometry for InstancedMesh
  const pebbleGeo = new THREE.IcosahedronGeometry(0.18, 0);
  const pPos = pebbleGeo.attributes.position;
  for (let i = 0; i < pPos.count; i += 1) {
    const k = 0.72 + beltRng() * 0.56;
    pPos.setXYZ(i, pPos.getX(i) * k, pPos.getY(i) * k * 0.82, pPos.getZ(i) * k);
  }
  pebbleGeo.computeVertexNormals();
  ownedGeos.push(pebbleGeo);

  const pebbleMat = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 0.92,
    metalness: 0.04,
    emissive: "#2c2620",
    emissiveIntensity: 0.35,
  });
  ownedMats.push(pebbleMat);

  const PEBBLE_COUNT = 460;
  const pebbleInst = new THREE.InstancedMesh(pebbleGeo, pebbleMat, PEBBLE_COUNT);
  const dummy = new THREE.Object3D();
  const silicatePalette = [
    new THREE.Color("#8b8072"),
    new THREE.Color("#a89a88"),
    new THREE.Color("#686058"),
  ];
  for (let i = 0; i < PEBBLE_COUNT; i += 1) {
    const au = 2.12 + (beltRng() + beltRng()) * 0.59; // Gaussian-like peak around ~2.7 AU
    const r = mapSolAU(au);
    const ang = beltRng() * TWO_PI;
    const y = (beltRng() + beltRng() - 1) * 1.65;
    dummy.position.set(Math.cos(ang) * r, y, -Math.sin(ang) * r);
    dummy.rotation.set(beltRng() * TWO_PI, beltRng() * TWO_PI, beltRng() * TWO_PI);
    const sc = 0.55 + beltRng() * 1.15;
    dummy.scale.set(sc, sc * (0.7 + beltRng() * 0.5), sc * (0.75 + beltRng() * 0.5));
    dummy.updateMatrix();
    pebbleInst.setMatrixAt(i, dummy.matrix);
    pebbleInst.setColorAt(i, silicatePalette[i % silicatePalette.length]);
  }
  pebbleInst.instanceMatrix.needsUpdate = true;
  if (pebbleInst.instanceColor) pebbleInst.instanceColor.needsUpdate = true;
  mainBeltGroup.add(pebbleInst);

  // Fine-grained silicate dust layer reinforcing dense rocky band readability
  const MB_DUST_COUNT = 1800;
  const mbPos = new Float32Array(MB_DUST_COUNT * 3);
  const mbCol = new Float32Array(MB_DUST_COUNT * 3);
  for (let i = 0; i < MB_DUST_COUNT; i += 1) {
    const au = 2.08 + (beltRng() * 0.5 + beltRng() * 0.5) * 1.24;
    const r = mapSolAU(au);
    const ang = beltRng() * TWO_PI;
    const y = (beltRng() + beltRng() - 1) * 1.5;
    mbPos[i * 3] = Math.cos(ang) * r;
    mbPos[i * 3 + 1] = y;
    mbPos[i * 3 + 2] = -Math.sin(ang) * r;
    const c = silicatePalette[Math.floor(beltRng() * silicatePalette.length)];
    const lum = 0.65 + beltRng() * 0.45;
    mbCol[i * 3] = c.r * lum;
    mbCol[i * 3 + 1] = c.g * lum;
    mbCol[i * 3 + 2] = c.b * lum;
  }
  const mbDustGeo = new THREE.BufferGeometry();
  mbDustGeo.setAttribute("position", new THREE.BufferAttribute(mbPos, 3));
  mbDustGeo.setAttribute("color", new THREE.BufferAttribute(mbCol, 3));
  ownedGeos.push(mbDustGeo);

  const mbDustMat = new THREE.PointsMaterial({
    map: circularStarTex,
    size: 2.3,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  ownedMats.push(mbDustMat);
  mainBeltGroup.add(new THREE.Points(mbDustGeo, mbDustMat));

  // === LAYER 5B: KUIPER BELT (~30.5 - 50 AU, SPARSE COOL-GREY / ICY PARTICLES) ===
  const kuiperGroup = new THREE.Group();
  root.add(kuiperGroup);

  const kbRng = createRng(88241);
  const KB_COUNT = 1200;
  const kbPos = new Float32Array(KB_COUNT * 3);
  const kbCol = new Float32Array(KB_COUNT * 3);
  const kbCool1 = new THREE.Color("#94a3b8");
  const kbCool2 = new THREE.Color("#cbd5e1");
  const tmpKbCol = new THREE.Color();
  for (let i = 0; i < KB_COUNT; i += 1) {
    const au = 30.8 + Math.pow(kbRng(), 0.92) * 19.6;
    const r = mapSolAU(au);
    const ang = kbRng() * TWO_PI;
    // Noticeably sparser & wider with realistic classical/scattered inclination scatter
    const y = (kbRng() + kbRng() - 1) * 6.8;
    kbPos[i * 3] = Math.cos(ang) * r;
    kbPos[i * 3 + 1] = y;
    kbPos[i * 3 + 2] = -Math.sin(ang) * r;
    tmpKbCol.copy(kbCool1).lerp(kbCool2, kbRng());
    const lum = 0.55 + kbRng() * 0.45;
    kbCol[i * 3] = tmpKbCol.r * lum;
    kbCol[i * 3 + 1] = tmpKbCol.g * lum;
    kbCol[i * 3 + 2] = tmpKbCol.b * lum;
  }
  const kbGeo = new THREE.BufferGeometry();
  kbGeo.setAttribute("position", new THREE.BufferAttribute(kbPos, 3));
  kbGeo.setAttribute("color", new THREE.BufferAttribute(kbCol, 3));
  ownedGeos.push(kbGeo);

  const kbMat = new THREE.PointsMaterial({
    map: circularStarTex,
    size: 2.1,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.44,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  ownedMats.push(kbMat);
  kuiperGroup.add(new THREE.Points(kbGeo, kbMat));

  // === LAYER 6: SHARED ORGANIC MIST-LIKE INTERSTELLAR HELIOSPHERE CLOUD (ZERO CIRCULAR RIM) ===
  const R_HELIO = mapSolAU(120.0); // ~104.6 unscaled (~29.3 scene units at scale 0.28)
  const helioMist = createInterstellarHeliosphereMist({
    radius: R_HELIO,
    worldScale: scale,
    puffCount: 170,
    nearFadeStart: 10.0,
    nearFadeEnd: 38.0,
    maxPuffPx: 145.0,
    baseRenderOrder: 10,
    seed: 73915,
  });
  root.add(helioMist.group);

  // === SUBTLE ZONE LABELS (ASTEROID BELT, KUIPER BELT, HELIOSPHERE) ===
  const zoneSpecs = [
    { text: "Asteroid Belt", pos: new THREE.Vector3(0, 2.2, mapSolAU(2.72)), color: "#c4b6a3" },
    { text: "Kuiper Belt", pos: new THREE.Vector3(-mapSolAU(40.5) * 0.72, 3.8, mapSolAU(40.5) * 0.68), color: "#a5b8cc" },
    { text: "Heliosphere · 120 AU", pos: new THREE.Vector3(-R_HELIO * 0.78, 6.5, -R_HELIO * 0.62), color: "#93c5fd" },
  ];
  for (const zs of zoneSpecs) {
    const lbl = createCompactLabelSprite(zs.text, zs.color, true);
    lbl.sprite.position.copy(zs.pos);
    labelsGroup.add(lbl.sprite);
    ownedTextures.push(lbl.tex);
    ownedMats.push(lbl.mat);
    labelEntries.push({
      sprite: lbl.sprite,
      mat: lbl.mat,
      baseOpacity: 0.62,
      getPos: () => zs.pos,
      yOffset: 0,
      scaleFactor: 0.036 / scale,
    });
  }

  const tmpAnchorWorld = new THREE.Vector3();
  const tmpLabelWorld = new THREE.Vector3();
  let userLabelsEnabled = false;

  return {
    group: root,
    outerRadius: R_HELIO * 1.12 * scale, // Real scene-space Heliosphere radius (~32.8 units)
    setVisible(visible) {
      root.visible = Boolean(visible);
    },
    setGreenBeltVisible(visible) {
      greenBeltGroup.visible = Boolean(visible);
    },
    setLabelsVisible(visible) {
      userLabelsEnabled = Boolean(visible);
      if (!userLabelsEnabled) labelsGroup.visible = false;
    },
    update(dtSec, elapsedSec, throttleMultiplier, camera) {
      if (!root.visible) return;

      sol.mat.uniforms.uTime.value = elapsedSec;
      const speedMult = Math.max(0.25, Math.min(8, Number(throttleMultiplier) || 1));

      // Compute camera distance to live galactic anchor for smooth Milky Way <-> Close-Up LOD
      let camDist = 120;
      if (camera) {
        root.getWorldPosition(tmpAnchorWorld);
        camDist = camera.position.distanceTo(tmpAnchorWorld);
      }
      // closeBlend: 1.0 when zoomed in (<= 85), 0.0 in wide Milky Way view (>= 340)
      const closeBlend = THREE.MathUtils.clamp(1 - (camDist - 85) / 255, 0, 1);
      const farBlend = 1 - closeBlend;

      // Update planets & orbits smoothly (when super far away > 2200, skip fine minor-body updates to save CPU)
      if (camDist < 2400) {
        for (let i = 0; i < planetEntries.length; i += 1) {
          const pe = planetEntries[i];
          pe.meanAnomaly = (pe.meanAnomaly + pe.angularSpeed * speedMult * dtSec) % TWO_PI;
          const E = solveKeplerEquation(pe.meanAnomaly, pe.el.e);
          evalCompressedKeplerPoint(pe.el, E, pe.holder.position);
        }

        for (let i = 0; i < minorEntries.length; i += 1) {
          const me = minorEntries[i];
          me.meanAnomaly = (me.meanAnomaly + me.angularSpeed * speedMult * dtSec) % TWO_PI;
          const E = solveKeplerEquation(me.meanAnomaly, me.el.e);
          evalCompressedKeplerPoint(me.el, E, me.mesh.position);
          me.glowMat.opacity = 0.25 + 0.5 * closeBlend;
        }
      }

      // Gentle orbital rotation of Main Asteroid Belt, Kuiper Belt & ultra-slow mist drift
      mainBeltGroup.rotation.y += 0.028 * speedMult * dtSec;
      kuiperGroup.rotation.y += 0.006 * speedMult * dtSec;

      // Distance-aware LOD: airy organic mist from Milky Way view -> crisp clear inner detail up close
      const orbitOp = 0.25 + 0.14 * farBlend;
      for (let i = 0; i < planetOrbitMats.length; i += 1) {
        planetOrbitMats[i].opacity = orbitOp;
      }
      const haloOp = 0.28 + 0.32 * closeBlend;
      for (let i = 0; i < planetHaloMats.length; i += 1) {
        planetHaloMats[i].opacity = haloOp;
      }
      for (let i = 0; i < minorOrbitItems.length; i += 1) {
        minorOrbitItems[i].mat.opacity =
          minorOrbitItems[i].baseOpacity * (0.28 + 0.72 * closeBlend);
      }
      mbDustMat.opacity = 0.58 + 0.16 * farBlend;
      kbMat.opacity = 0.18 + 0.32 * closeBlend;

      helioMist.update(dtSec, elapsedSec, 0.85 + 0.35 * farBlend, 0.82 + 0.38 * farBlend);
      coronaMat.opacity = 0.30 + 0.14 * farBlend;

      // Show compact inner planet & zone labels ONLY when Labels toggle is ON and zoomed close (< 210)
      const labelFade = userLabelsEnabled
        ? THREE.MathUtils.clamp(1 - (camDist - 125) / 85, 0, 1)
        : 0;
      labelsGroup.visible = labelFade > 0.02;
      if (labelsGroup.visible && camera) {
        for (let i = 0; i < labelEntries.length; i += 1) {
          const le = labelEntries[i];
          const localP = le.getPos();
          le.sprite.position.set(localP.x, localP.y + le.yOffset, localP.z);
          tmpLabelWorld
            .copy(le.sprite.position)
            .multiplyScalar(scale)
            .add(tmpAnchorWorld);
          const lblDist = camera.position.distanceTo(tmpLabelWorld);
          const sc = THREE.MathUtils.clamp(lblDist * le.scaleFactor, 4.2, 36);
          le.sprite.scale.set(sc * 4.2, sc * 0.78, 1);
          le.mat.opacity = le.baseOpacity * labelFade;
        }
      }
    },
    dispose() {
      helioMist.dispose();
      root.traverse((node) => {
        if (node.geometry && typeof node.geometry.dispose === "function") {
          node.geometry.dispose();
        }
        const mats = Array.isArray(node.material)
          ? node.material
          : node.material
            ? [node.material]
            : [];
        for (const m of mats) {
          if (typeof m.dispose === "function") m.dispose();
        }
      });
      for (const t of ownedTextures) t.dispose();
      for (const g of ownedGeos) g.dispose();
      for (const m of ownedMats) m.dispose();
    },
  };
}
