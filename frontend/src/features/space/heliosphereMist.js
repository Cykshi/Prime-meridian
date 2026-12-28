import * as THREE from "three";

const TWO_PI = Math.PI * 2;

function createRng(seedInit) {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Procedural 128x128 feathered interstellar cloud-wisp sprite (zero hard circular rim,
 * zero square border artifacts — alpha reaches 0 well inside the quad edge).
 */
export function createInterstellarWispTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(size, size);
  const half = size * 0.5;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x + 0.5 - half) / half;
      const dy = (y + 0.5 - half) / half;
      const r2 = dx * dx + dy * dy;
      const r = Math.sqrt(r2);
      const idx = (y * size + x) * 4;
      if (r >= 0.96) {
        img.data[idx + 3] = 0;
        continue;
      }
      const p1 =
        0.5 +
        0.5 *
          Math.sin(dx * 3.7 + dy * 2.3 + 0.6) *
          Math.cos(dy * 4.1 - dx * 1.9);
      const p2 =
        0.5 +
        0.5 *
          Math.sin(dx * 6.9 - dy * 5.4 + 1.8) *
          Math.cos(dx * 5.2 + dy * 6.3);
      const patch = 0.52 + 0.34 * p1 + 0.14 * p2;
      const radial =
        Math.exp(-4.8 * r2) * Math.pow(Math.max(0, 1 - r / 0.96), 2.35);
      const a = Math.max(0, Math.min(1, radial * patch));

      img.data[idx] = 255;
      img.data[idx + 1] = 255;
      img.data[idx + 2] = 255;
      img.data[idx + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Gently noise-deformed asymmetric heliopause cavity geometry:
 * compressed subtly on upwind bow (+X), stretched organically into a diffuse trailing flank (-X).
 */
function createAsymmetricMistShellGeo(baseRadius, seedOffset = 0) {
  const geo = new THREE.IcosahedronGeometry(baseRadius, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const len = Math.max(1e-5, Math.hypot(vx, vy, vz));
    const nx = vx / len;
    const ny = vy / len;
    const nz = vz / len;

    const tailFactor =
      nx < 0 ? 1.0 + Math.pow(-nx, 1.35) * 0.28 : 1.0 - nx * 0.06;
    const undul =
      1.0 +
      0.065 *
        Math.sin(nx * 3.1 + nz * 2.6 + seedOffset) *
        Math.cos(ny * 2.9 - seedOffset * 0.7) +
      0.04 * Math.cos(nz * 4.4 - nx * 2.2 + seedOffset * 1.3);

    const sx = tailFactor * undul;
    const sy = 0.88 * undul;
    const sz = (0.98 + (nx < 0 ? -nx * 0.08 : 0)) * undul;
    pos.setXYZ(i, vx * sx, vy * sy, vz * sz);
  }
  geo.computeVertexNormals();
  return geo;
}

const MIST_VOLUME_VERT = `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vObjPos;
  void main() {
    vObjPos = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const MIST_VOLUME_FRAG = `
  uniform float uTime;
  uniform float uBaseOpacity;
  uniform float uOpacityGain;
  uniform float uNoiseScale;
  uniform float uSeed;
  uniform vec3 uOuterColor;
  uniform vec3 uMidColor;
  uniform vec3 uInnerColor;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vObjPos;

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

  float fbm3Mist(vec3 p) {
    float v = 0.52 * noise3(p);
    p = p * 2.07 + vec3(1.7, -2.3, 1.1);
    v += 0.30 * noise3(p);
    p = p * 2.09 + vec3(-1.9, 1.4, -2.1);
    v += 0.18 * noise3(p);
    return v;
  }

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewDir);
    float ndotv = max(dot(N, V), 0.0);

    // Opposite of Fresnel: smoothly fades to 0.0 before the silhouette edge (ZERO circular bubble outline!)
    float edgeFade = pow(ndotv, 1.85);
    // Inner hollow-out so Sun, rocky planets & Green Belt remain crisp
    float centerHollow = 1.0 - 0.58 * smoothstep(0.68, 0.99, ndotv);

    vec3 p = vObjPos * uNoiseScale + vec3(uTime * 0.014, -uTime * 0.009, uTime * 0.011) + vec3(uSeed);
    vec3 warp = vec3(
      noise3(p * 0.85 + vec3(3.1, 1.7, 0.0)) - 0.5,
      noise3(p * 0.85 + vec3(0.0, 4.2, 2.5)) - 0.5,
      noise3(p * 0.85 + vec3(2.4, 0.0, 5.1)) - 0.5
    );
    float mist = fbm3Mist(p + warp * 1.15);
    float wisps = smoothstep(0.24, 0.82, mist);

    vec3 dir = normalize(vObjPos + vec3(1e-5));
    float bowBias = mix(0.66, 1.18, smoothstep(-0.85, 0.85, dir.x));

    vec3 col = mix(uOuterColor, uMidColor, smoothstep(0.28, 0.68, mist));
    col = mix(col, uInnerColor, smoothstep(0.68, 0.92, mist) * 0.45);

    float alpha = edgeFade * centerHollow * wisps * bowBias * uBaseOpacity * uOpacityGain;
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.14));
  }
`;

/**
 * Shared 2-layer organic mist-like interstellar Heliosphere cloud used identically
 * by both the mini Solar System in Outer Space and the full /solar-system view.
 * Zero hard Fresnel circle or glass-bubble outline.
 */
export function createInterstellarHeliosphereMist({
  radius = 104.6,
  worldScale = 1.0,
  puffCount = 170,
  nearFadeStart = 10.0,
  nearFadeEnd = 38.0,
  maxPuffPx = 145.0,
  baseRenderOrder = 10,
  seed = 73915,
} = {}) {
  const group = new THREE.Group();
  const ownedGeos = [];
  const ownedMats = [];
  const ownedTextures = [];

  // Normalize FBM noise frequency cleanly to radius so mist cloud scale looks identical at R=104 and R=3750
  const invR = 104.6 / Math.max(1, radius);
  const shellConfigs = [
    {
      r: radius * 0.88,
      seed: 1.1,
      noiseScale: 0.024 * invR,
      opacity: 0.052,
      order: baseRenderOrder,
    },
    {
      r: radius * 1.02,
      seed: 4.3,
      noiseScale: 0.02 * invR,
      opacity: 0.062,
      order: baseRenderOrder + 1,
    },
    {
      r: radius * 1.17,
      seed: 8.7,
      noiseScale: 0.016 * invR,
      opacity: 0.044,
      order: baseRenderOrder + 2,
    },
  ];

  const shellMats = [];
  for (const cfg of shellConfigs) {
    const shellGeo = createAsymmetricMistShellGeo(cfg.r, cfg.seed);
    ownedGeos.push(shellGeo);

    const shellMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBaseOpacity: { value: cfg.opacity },
        uOpacityGain: { value: 1.0 },
        uNoiseScale: { value: cfg.noiseScale },
        uSeed: { value: cfg.seed },
        uOuterColor: { value: new THREE.Color("#243b5a") },
        uMidColor: { value: new THREE.Color("#4a739c") },
        uInnerColor: { value: new THREE.Color("#7ea6c9") },
      },
      vertexShader: MIST_VOLUME_VERT,
      fragmentShader: MIST_VOLUME_FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.NormalBlending,
    });
    ownedMats.push(shellMat);
    shellMats.push(shellMat);

    const shellMesh = new THREE.Mesh(shellGeo, shellMat);
    shellMesh.renderOrder = cfg.order;
    shellMesh.frustumCulled = false;
    group.add(shellMesh);
  }

  // Layer B: Feathered procedural cloud-wisp puffs scattered along the asymmetric heliosheath
  const wispTex = createInterstellarWispTexture();
  ownedTextures.push(wispTex);

  const rng = createRng(seed);
  const puffPos = new Float32Array(puffCount * 3);
  const puffCol = new Float32Array(puffCount * 3);
  const puffSize = new Float32Array(puffCount);
  const puffAlpha = new Float32Array(puffCount);
  const puffRot = new Float32Array(puffCount);

  const palOuter = [new THREE.Color("#243b5a"), new THREE.Color("#36557a")];
  const palMid = [new THREE.Color("#4a739c"), new THREE.Color("#638cb5")];
  const colInner = new THREE.Color("#7ea6c9");
  const tmpCol = new THREE.Color();

  for (let i = 0; i < puffCount; i += 1) {
    const isUpwind = i < Math.floor(puffCount * 0.56);
    const u = rng() * 2 - 1;
    const theta = isUpwind
      ? (rng() - 0.5) * Math.PI * 1.15
      : rng() * TWO_PI;
    const sinPhi = Math.sqrt(Math.max(0, 1 - u * u));
    const dx = sinPhi * Math.cos(theta);
    const dy = u;
    const dz = sinPhi * Math.sin(theta);

    const tailStretch =
      dx < 0 ? 1.0 + Math.pow(-dx, 1.3) * 0.34 : 1.0 - dx * 0.05;
    const radialShell = radius * (0.84 + rng() * 0.3) * tailStretch;

    puffPos[i * 3] = dx * radialShell;
    puffPos[i * 3 + 1] = dy * radialShell * 0.82;
    puffPos[i * 3 + 2] = dz * radialShell * (0.96 + (dx < 0 ? -dx * 0.1 : 0));

    const tCol = rng();
    if (dx > 0.25 && rng() > 0.55) {
      tmpCol.copy(palMid[1]).lerp(colInner, rng() * 0.6);
    } else if (dx > -0.15) {
      tmpCol.copy(palMid[0]).lerp(palMid[1], tCol);
    } else {
      tmpCol.copy(palOuter[0]).lerp(palOuter[1], tCol);
    }
    puffCol[i * 3] = tmpCol.r;
    puffCol[i * 3 + 1] = tmpCol.g;
    puffCol[i * 3 + 2] = tmpCol.b;

    puffSize[i] =
      radius * (dx < 0 ? 0.42 + rng() * 0.34 : 0.3 + rng() * 0.26);
    puffAlpha[i] = (dx > 0 ? 0.055 : 0.036) * (0.65 + rng() * 0.65);
    puffRot[i] = rng() * TWO_PI;
  }

  const puffGeo = new THREE.BufferGeometry();
  puffGeo.setAttribute("position", new THREE.BufferAttribute(puffPos, 3));
  puffGeo.setAttribute("aColor", new THREE.BufferAttribute(puffCol, 3));
  puffGeo.setAttribute("aSize", new THREE.BufferAttribute(puffSize, 1));
  puffGeo.setAttribute("aAlpha", new THREE.BufferAttribute(puffAlpha, 1));
  puffGeo.setAttribute("aRot", new THREE.BufferAttribute(puffRot, 1));
  ownedGeos.push(puffGeo);

  const puffMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: wispTex },
      uTime: { value: 0 },
      uOpacityGain: { value: 1.0 },
      uScale: { value: worldScale },
      uNearStart: { value: nearFadeStart },
      uNearEnd: { value: nearFadeEnd },
      uMaxPx: { value: maxPuffPx },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uScale;
      uniform float uNearStart;
      uniform float uNearEnd;
      uniform float uMaxPx;
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aAlpha;
      attribute float aRot;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vRot;
      void main() {
        vColor = aColor;
        vRot = aRot + uTime * 0.022;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float dist = max(8.0, -mv.z);
        float nearFade = smoothstep(uNearStart, uNearEnd, dist);
        vAlpha = aAlpha * nearFade;
        gl_PointSize = clamp((aSize * uScale) * (460.0 / dist), 10.0, uMaxPx);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uOpacityGain;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vRot;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float c = cos(vRot);
        float s = sin(vRot);
        vec2 rUv = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y) + 0.5;
        if (rUv.x < 0.0 || rUv.x > 1.0 || rUv.y < 0.0 || rUv.y > 1.0) discard;
        vec4 t = texture2D(uMap, rUv);
        float a = t.a * vAlpha * uOpacityGain;
        if (a < 0.002) discard;
        gl_FragColor = vec4(vColor, a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
  ownedMats.push(puffMat);

  const puffPoints = new THREE.Points(puffGeo, puffMat);
  puffPoints.renderOrder = baseRenderOrder + 1;
  puffPoints.frustumCulled = false;
  group.add(puffPoints);

  return {
    group,
    update(dtSec, elapsedSec, shellOpacityGain = 1.0, puffOpacityGain = 1.0) {
      group.rotation.y += 0.0045 * dtSec;
      for (let i = 0; i < shellMats.length; i += 1) {
        shellMats[i].uniforms.uTime.value = elapsedSec;
        shellMats[i].uniforms.uOpacityGain.value = shellOpacityGain;
      }
      puffMat.uniforms.uTime.value = elapsedSec;
      puffMat.uniforms.uOpacityGain.value = puffOpacityGain;
    },
    dispose() {
      for (const g of ownedGeos) g.dispose();
      for (const m of ownedMats) m.dispose();
      for (const t of ownedTextures) t.dispose();
    },
  };
}
