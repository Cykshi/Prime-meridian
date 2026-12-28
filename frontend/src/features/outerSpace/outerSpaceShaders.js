import * as THREE from "three";

const DEG2RAD = Math.PI / 180;

function createRng(seedInit) {
  let s = seedInit >>> 0;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Shared GLSL Physical Planck Blackbody Kelvin -> Linear RGB function.
 * Solar white-point calibrated so:
 *  - 2,500-3,100 K (TRAPPIST-1 / Proxima) -> dim deep crimson-amber
 *  - 3,600 K (Betelgeuse) -> deep warm amber-orange
 *  - 5,778 K (Sun) -> true optical neutral white (NOT cartoon yellow)
 *  - 9,600 K (Vega) -> crisp white with faint blue edge
 *  - 12,100 K+ (Rigel / Sirius A / B) -> crisp blue-white
 */
const PLANCK_BLACKBODY_GLSL = `
  vec3 blackbodyLinearRGB(float kelvin) {
    float K = clamp(kelvin, 1000.0, 40000.0);
    // White-balance shifted slightly to solar D58 so 5778 K renders true optical white
    float t = K * 0.0114;
    float r, g, b;
    if (t <= 66.0) {
      r = 1.0;
      g = clamp(0.390081578769 * log(max(1.0, t)) - 0.631841443788, 0.0, 1.0);
    } else {
      r = clamp(1.29293618606 * pow(t - 60.0, -0.1332047592), 0.0, 1.0);
      g = clamp(1.12989086090 * pow(t - 60.0, -0.0755148492), 0.0, 1.0);
    }
    if (t >= 66.0) {
      b = 1.0;
    } else if (t <= 19.0) {
      b = 0.0;
    } else {
      b = clamp(0.543206789110 * log(max(1.0, t - 10.0)) - 1.19625408914, 0.0, 1.0);
    }
    vec3 srgb = clamp(vec3(r, g, b), 0.0, 1.0);
    return pow(srgb, vec3(2.2));
  }
`;

/**
 * Shared JS Physical Planck Blackbody Kelvin -> Linear RGB [r, g, b]
 * Mirrors PLANCK_BLACKBODY_GLSL identically for host star lights, halos, and Pop I/II galaxy stars.
 */
export function blackbodyKelvinToLinearRGB(kelvin = 5778) {
  const K = Math.max(1000, Math.min(40000, kelvin));
  const t = K * 0.0114;
  let r;
  let g;
  let b;
  if (t <= 66.0) {
    r = 1.0;
    g = Math.max(0, Math.min(1, 0.390081578769 * Math.log(Math.max(1, t)) - 0.631841443788));
  } else {
    r = Math.max(0, Math.min(1, 1.29293618606 * Math.pow(t - 60.0, -0.1332047592)));
    g = Math.max(0, Math.min(1, 1.1298908609 * Math.pow(t - 60.0, -0.0755148492)));
  }
  if (t >= 66.0) {
    b = 1.0;
  } else if (t <= 19.0) {
    b = 0.0;
  } else {
    b = Math.max(0, Math.min(1, 0.54320678911 * Math.log(Math.max(1, t - 10.0)) - 1.19625408914));
  }
  return [Math.pow(r, 2.2), Math.pow(g, 2.2), Math.pow(b, 2.2)];
}

export function blackbodyKelvinToSRGB(kelvin = 5778) {
  const lin = blackbodyKelvinToLinearRGB(kelvin);
  return [
    Math.pow(lin[0], 1 / 2.2),
    Math.pow(lin[1], 1 / 2.2),
    Math.pow(lin[2], 1 / 2.2),
  ];
}

/**
 * Crisp optical circular pinpoint star texture (ZERO square WebGL pixels).
 */
export function createCircularStarPointTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const cx = size * 0.5;
  const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  grad.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
  grad.addColorStop(0.18, "rgba(255, 255, 255, 0.92)");
  grad.addColorStop(0.46, "rgba(224, 236, 255, 0.3)");
  grad.addColorStop(0.78, "rgba(180, 210, 255, 0.05)");
  grad.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Organic soft wispy cloud puff texture for 3D volumetric nebulae & 3D interstellar dark dust lanes.
 */
export function createVolumetricPuffTexture() {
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
      if (r >= 1.0) {
        img.data[idx + 3] = 0;
        continue;
      }
      const wisp =
        0.84 +
        0.16 * Math.sin(dx * 4.2 + dy * 3.1) * Math.cos(dy * 5.0 - dx * 2.4);
      const alpha = Math.exp(-3.8 * r2) * Math.pow(1.0 - r, 2.0) * wisp;
      img.data[idx] = 255;
      img.data[idx + 1] = 255;
      img.data[idx + 2] = 255;
      img.data[idx + 3] = Math.min(255, Math.round(alpha * 255));
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Smooth Gaussian optical PSF scattering halo texture (zero circular rim artifact).
 */
export function createSoftGlowTexture(rgbInner, rgbOuter) {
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
      if (r >= 1) {
        img.data[idx + 3] = 0;
        continue;
      }
      const edge = Math.pow(1 - r, 2.4);
      const alpha = Math.exp(-5.6 * r2) * edge;
      const core = Math.exp(-16.0 * r2);
      img.data[idx] = Math.round((rgbOuter[0] + (rgbInner[0] - rgbOuter[0]) * core) * 255);
      img.data[idx + 1] = Math.round((rgbOuter[1] + (rgbInner[1] - rgbOuter[1]) * core) * 255);
      img.data[idx + 2] = Math.round((rgbOuter[2] + (rgbInner[2] - rgbOuter[2]) * core) * 255);
      img.data[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Shared 3D Value Noise & FBM GLSL helper for photospheres, black hole plasma, and exoplanets
const NOISE_3D_GLSL = `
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
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise3(p);
      p = p * 2.05 + vec3(0.17, -0.23, 0.31);
      a *= 0.5;
    }
    return v;
  }

  float fbm3Fast(vec3 p) {
    float v = 0.52 * noise3(p);
    p = p * 2.08 + vec3(0.17, -0.23, 0.31);
    v += 0.30 * noise3(p);
    p = p * 2.08 + vec3(-0.21, 0.19, -0.17);
    v += 0.18 * noise3(p);
    return v;
  }

  float ridgedFbm3(vec3 p) {
    float v = 0.0;
    float a = 0.52;
    for (int i = 0; i < 4; i++) {
      float n = 1.0 - abs(noise3(p) * 2.0 - 1.0);
      v += a * n * n;
      p = p * 2.12 + vec3(-0.19, 0.27, -0.11);
      a *= 0.48;
    }
    return v;
  }
`;

/**
 * 1. INCANDESCENT SPACE-TELESCOPE STELLAR PHOTOSPHERE SHADER
 * - High dynamic range across the disc: dark intergranular lanes & sunspots (0.28-0.6) vs blazing HDR granule crests (1.8-2.45)
 *   so ACES Filmic preserves unmistakable boiling plasma texture while still triggering rich UnrealBloomPass glare!
 * - Strong Eddington limb darkening pow(mu, 0.65) shifting the outer edge toward warm golden-amber (or deep blue for hot stars)
 * - Dual-layer corona: blazing 3D Fresnel chromosphere + large soft additive corona glow sprite (scale = starRadius * 4.5+)
 */
export function createSpectralStarObject(obj) {
  const group = new THREE.Group();
  const tempK = obj.starTempK || 5778;
  const lumSolar = Math.max(0.0004, obj.luminositySolar || 1.0);
  const logLum = Math.log10(lumSolar);

  const isRedSupergiant = tempK < 4000 && obj.sceneRadius >= 10;
  const isRedDwarf = tempK < 4000 && obj.sceneRadius < 10;
  const isWhiteDwarf = tempK >= 20000;

  const granuleScale = isRedSupergiant ? 2.6 : isRedDwarf ? 5.6 : isWhiteDwarf ? 11.5 : 7.8;
  const granContrast = isRedSupergiant ? 0.62 : isRedDwarf ? 0.52 : isWhiteDwarf ? 0.24 : 0.54;
  const spotAmt = isWhiteDwarf ? 0.08 : isRedSupergiant ? 0.65 : isRedDwarf ? 0.52 : 0.48;
  const boilSpeed = isRedSupergiant ? 0.055 : 0.08;
  // True HDR core emission (1.80 - 2.45 at bright upwelling crests)
  const coreHdr = Math.max(1.8, Math.min(2.45, 2.05 + logLum * 0.08));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTempK: { value: tempK },
      uGranuleScale: { value: granuleScale },
      uGranContrast: { value: granContrast },
      uSpotAmt: { value: spotAmt },
      uBoilSpeed: { value: boilSpeed },
      uCoreHdr: { value: coreHdr },
    },
    vertexShader: `
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      varying vec3 vObjPos;
      void main() {
        vObjPos = normalize(position);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalDir = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uTempK;
      uniform float uGranuleScale;
      uniform float uGranContrast;
      uniform float uSpotAmt;
      uniform float uBoilSpeed;
      uniform float uCoreHdr;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      varying vec3 vObjPos;

      ${PLANCK_BLACKBODY_GLSL}
      ${NOISE_3D_GLSL}

      void main() {
        // Strict clamp prevents any ANGLE/D3D11 pow(0.0, ...) NaN at center or limb
        float mu = clamp(dot(normalize(vNormalDir), normalize(vViewDir)), 0.001, 0.999);
        float invMu = max(0.001, 1.0 - mu);

        // Multi-octave 3D boiling convective granulation + sharp cellular plasma ridges
        vec3 q = vObjPos * uGranuleScale;
        vec3 flowA = vec3(uTime * uBoilSpeed, -uTime * uBoilSpeed * 0.65, uTime * uBoilSpeed * 0.5);
        vec3 flowB = vec3(-uTime * uBoilSpeed * 0.55, uTime * uBoilSpeed * 0.72, -uTime * uBoilSpeed * 0.45);
        float superGran = fbm3(q * 0.72 + flowA);
        float cellRidges = ridgedFbm3(q * 1.95 + flowB);
        float fineCells = noise3(q * 4.8 - flowA * 1.3);

        // High-contrast convective network: dark cool intergranular lanes vs hot blazing upwelling centers
        float rawCell = superGran * 0.42 + cellRidges * 0.40 + fineCells * 0.18;
        float gran = smoothstep(0.24, 0.82, rawCell) * 2.0 - 1.0; // [-1, +1]

        // Distinct magnetic sunspot groups (dark umbrae + penumbrae) along active solar latitudes
        float latBelt = 1.0 - smoothstep(0.12, 0.68, abs(vObjPos.y));
        float spotNoise = fbm3(vObjPos * (uGranuleScale * 0.48) + vec3(4.1, -2.3, uTime * 0.01));
        float penumbra = smoothstep(0.62, 0.74, spotNoise) * latBelt * uSpotAmt;
        float umbra = smoothstep(0.71, 0.80, spotNoise) * latBelt * uSpotAmt;
        float faculae = smoothstep(0.55, 0.64, spotNoise) * (1.0 - smoothstep(0.64, 0.73, spotNoise)) * latBelt * uSpotAmt;

        // Strong physical Eddington limb darkening: pow(mu, 0.65) -> unmistakable 3D spherical depth!
        float limbCurve = pow(mu, 0.65);
        float limbDarkening = mix(0.18, 1.0, limbCurve);

        // Shift limb & cooler convective lanes strongly toward warm golden-amber on Sol/G/K/M stars
        float tempShift = mix(0.50, 1.02, limbCurve) * (1.0 + gran * uGranContrast * 0.52 + faculae * 0.24 - penumbra * 0.34 - umbra * 0.30);
        float localTemp = clamp(uTempK * tempShift, 1500.0, 38000.0);
        vec3 baseCol = blackbodyLinearRGB(localTemp);

        // Keep dark lanes/sunspots well below 1.0 (ACES preserves crisp detail!) while bright granule peaks hit 1.8-2.45 HDR!
        float plasmaLum = clamp(0.74 + gran * uGranContrast * 0.92 + faculae * 0.48 - penumbra * 0.36 - umbra * 0.42, 0.14, 1.48);
        vec3 finalCol = baseCol * limbDarkening * plasmaLum * uCoreHdr;

        // Warm fiery chromospheric limb rim hugging the outer sphere horizon
        vec3 limbRimCol = blackbodyLinearRGB(max(1900.0, uTempK * 0.52));
        finalCol += limbRimCol * pow(invMu, 3.0) * 0.62;

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
    toneMapped: true,
  });

  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(obj.sceneRadius, 56, 40),
    mat
  );
  sphere.userData = { id: obj.id, objectId: obj.id, kind: "star" };
  group.add(sphere);

  // Layer A: Blazing 3D volumetric Fresnel inner-corona shell hugging the limb
  const coronaLin = blackbodyKelvinToLinearRGB(Math.max(2200, tempK * 0.80));
  const innerCoronaShell = new THREE.Mesh(
    new THREE.SphereGeometry(obj.sceneRadius * 1.18, 40, 30),
    new THREE.ShaderMaterial({
      uniforms: {
        uCol: { value: new THREE.Color(coronaLin[0], coronaLin[1], coronaLin[2]) },
        uIntensity: { value: Math.max(0.68, Math.min(1.15, 0.90 + logLum * 0.04)) },
      },
      vertexShader: `
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uCol;
        uniform float uIntensity;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          float absNV = abs(dot(normalize(vN), normalize(vV)));
          float rim = pow(clamp(absNV / 0.54, 0.0, 1.0), 2.1);
          gl_FragColor = vec4(uCol * 1.65, rim * uIntensity * 0.68);
        }
      `,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: true,
    })
  );
  group.add(innerCoronaShell);

  // Layer B: Large, soft additive corona glow sprites (starRadius * 4.5 inner glare + wide atmospheric halo)
  const srgb = blackbodyKelvinToSRGB(tempK);
  const warmEdgeSrgb = blackbodyKelvinToSRGB(Math.max(2200, tempK * 0.72));
  const haloInner = [
    Math.min(1, srgb[0] * 1.08),
    Math.min(1, srgb[1] * 1.08),
    Math.min(1, srgb[2] * 1.08),
  ];

  const innerCoronaSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createSoftGlowTexture(haloInner, warmEdgeSrgb),
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: Math.max(0.62, Math.min(0.92, 0.78 + logLum * 0.04)),
      depthWrite: false,
      toneMapped: false,
    })
  );
  const innerCoronaScale = obj.sceneRadius * 4.5;
  innerCoronaSprite.scale.set(innerCoronaScale, innerCoronaScale, 1);
  group.add(innerCoronaSprite);

  const outerCoronaSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createSoftGlowTexture(srgb, warmEdgeSrgb),
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: Math.max(0.32, Math.min(0.58, 0.42 + logLum * 0.035)),
      depthWrite: false,
      toneMapped: false,
    })
  );
  const outerCoronaScale = obj.sceneRadius * Math.max(6.2, Math.min(8.4, 6.8 + logLum * 0.35));
  outerCoronaSprite.scale.set(outerCoronaScale, outerCoronaScale, 1);
  group.add(outerCoronaSprite);

  const hitSphere = new THREE.Mesh(
    new THREE.SphereGeometry(Math.max(obj.sceneRadius * 1.65, 5.5), 16, 12),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    })
  );
  hitSphere.userData = { id: obj.id, objectId: obj.id, kind: "star" };
  group.add(hitSphere);

  return { group, mesh: sphere, hitSphere, material: mat };
}

/**
 * 2. HIGH-TENSION RELATIVISTIC BLACK HOLE RAYMARCHER (GARGANTUA + EINSTEIN LENSING)
 * - Logarithmic inward-spiraling advection (two-phase seamless crossfade, zero loop pop)
 * - Ferocious inner Keplerian shear omega(r) = uSpinSpeed / r^1.85 + stretched plunge tendrils inside ISCO -> r_s
 * - Real background spacetime lensing: escaped bent rays (dir_bent) sample Milky Way + procedural stars -> curved Einstein arcs!
 * - Analytic segment closest-approach r_min + screen-space anti-aliased dual-exponential photon ring (zero 1px jagging!)
 * - High-tension asymmetric relativistic Doppler beaming pow(g, 3.5): blinding ivory-white approaching side vs dim burnt-amber receding side
 */
const RELATIVISTIC_BH_VERT = `
  varying vec3 vLocalNormPos;
  void main() {
    vLocalNormPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RELATIVISTIC_BH_FRAG = `
  uniform float uTime;
  uniform vec3 uCamLocal;
  uniform float uIscoRatio;
  uniform float uPeakTempK;
  uniform float uSpinSign;
  uniform float uSpinSpeed;
  uniform float uInfallSpeed;
  uniform sampler2D uSkyMap;
  uniform mat3 uBhToWorld;
  varying vec3 vLocalNormPos;

  ${PLANCK_BLACKBODY_GLSL}
  ${NOISE_3D_GLSL}

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  vec3 hash33(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yxx) * p.zyx);
  }

  // Sample crisp procedural 3D star cells + real Milky Way equirectangular skybox along deflected world ray dir_bent
  vec3 sampleLensedBackground(vec3 localBentDir) {
    vec3 wDir = normalize(uBhToWorld * localBentDir);

    // 1. Sample real Milky Way equirectangular skybox (matching backdrop rotation)
    float u = atan(wDir.z, wDir.x) / 6.2831853 + 0.5;
    float v = asin(clamp(wDir.y, -1.0, 1.0)) / 3.14159265 + 0.5;
    vec3 skyTex = texture2D(uSkyMap, vec2(u, v)).rgb * vec3(0.28, 0.33, 0.42);

    // 2. Crisp two-scale procedural starfield on unit sphere -> stretches naturally into curved Einstein arcs!
    vec3 stars = vec3(0.0);
    // Layer A: brighter landmark stars
    {
      vec3 g = wDir * 52.0;
      vec3 id = floor(g);
      vec3 f = fract(g) - 0.5;
      vec3 rnd = hash33(id);
      if (rnd.x > 0.72) {
        vec3 offset = (rnd - 0.5) * 0.62;
        float d = length(f - offset);
        float core = exp(-d * d * 110.0) * smoothstep(0.32, 0.0, d);
        vec3 sCol = blackbodyLinearRGB(3800.0 + rnd.y * 12000.0);
        stars += sCol * core * (0.65 + rnd.z * 1.15);
      }
    }
    // Layer B: dense fine background stars
    {
      vec3 g = wDir * 118.0;
      vec3 id = floor(g);
      vec3 f = fract(g) - 0.5;
      vec3 rnd = hash33(id + 17.3);
      if (rnd.x > 0.64) {
        vec3 offset = (rnd - 0.5) * 0.64;
        float d = length(f - offset);
        float core = exp(-d * d * 135.0) * smoothstep(0.28, 0.0, d);
        vec3 sCol = blackbodyLinearRGB(4200.0 + rnd.y * 10500.0);
        stars += sCol * core * (0.35 + rnd.z * 0.68);
      }
    }

    return skyTex + stars;
  }

  // Evaluate one phase of logarithmic inward-spiraling turbulent plasma (domain-warped FBM along spiral flow)
  float evalSpiralPhase(float sr, float theta, float phase, float omega, float rIsco, float isPlunge) {
    // Increasing rAdv over time advects bright plasma knots strictly INWARD toward the event horizon!
    float rAdv = sr + phase * uInfallSpeed * (isPlunge > 0.5 ? 1.55 : 1.0);
    float logR = log(max(0.08, rAdv));

    // Logarithmic spiral coupling: k * log(r) - omega(r) * t -> knots spiral inward instead of closed Saturn rings!
    float kSpiral = mix(4.2, 8.8, isPlunge);
    float thetaSpiral = theta + uSpinSign * (kSpiral * logR - uTime * omega);

    // Seamless circle coordinates + logarithmic radial depth (zero seam at +-PI!)
    vec2 sCircle = vec2(cos(thetaSpiral), sin(thetaSpiral));
    vec3 baseCoord = vec3(sCircle * (1.35 + rAdv * 2.2), logR * 5.8 + phase * 0.4);

    // Turbulent azimuthal domain warp: lightweight 1-octave flow shear (3.5x faster than 5-octave FBM warp)
    vec3 warp = vec3(
      noise3(baseCoord * 1.15 + vec3(2.1, 7.4, uTime * 0.08)) - 0.5,
      noise3(baseCoord * 1.15 + vec3(6.3, 1.8, -uTime * 0.07)) - 0.5,
      0.0
    );

    // Layer 1: Stretched silky spiral filaments (high radial frequency, sheared azimuthally)
    float fSilky = fbm3Fast(vec3(sCircle * 1.2 + warp.xy * 0.55, logR * 12.5 + warp.x * 1.8));
    // Layer 2: Billowing torn plasma knots spiraling inward
    float fKnots = fbm3Fast(baseCoord * 1.85 + warp * 1.45);

    // Break up any uniform rings: combine turbulent spiral knots with taut sheared filaments
    float streaks = smoothstep(0.18, 0.86, fSilky * 0.58 + fKnots * 0.42);
    float fineTear = 0.52 + 0.48 * noise3(vec3(sCircle * 3.8 + warp.xy * 1.2, logR * 22.0));
    float val = streaks * fineTear;

    // Inside ISCO plunge zone: sharpen into taut, stretched wispy tendrils getting ripped into the horizon
    if (isPlunge > 0.5) {
      val = pow(smoothstep(0.26, 0.88, val), 1.65);
    }
    return val;
  }

  // Evaluate relativistic inward-spiraling accretion disk + ISCO plunge zone strictly on equatorial crossing
  void sampleEquatorialDisk(
    vec3 hitPos,
    vec3 rayDir,
    int crossingIdx,
    float rS,
    float rIsco,
    float rOuter,
    out vec3 emitCol,
    out float opticalAlpha
  ) {
    emitCol = vec3(0.0);
    opticalAlpha = 0.0;
    float sr = length(hitPos.xz);
    if (sr <= rS * 1.04 || sr >= rOuter) return;

    float outerFade = smoothstep(rOuter, rOuter * 0.62, sr);
    if (outerFade <= 0.001) return;

    // Plunge zone (r_s < r < r_isco) vs main Novikov-Thorne accretion disk (r >= r_isco)
    float inMainDisk = smoothstep(rIsco * 0.92, rIsco * 1.12, sr);
    float inPlunge = (1.0 - inMainDisk) * smoothstep(rS * 1.05, rS * 1.32, sr);

    // Steep inner Keplerian angular velocity: outer drifts majestically, inner whips ferociously!
    float omega = uSpinSpeed / pow(max(0.145, sr), 1.85);
    float theta = atan(hitPos.z, hitPos.x);

    // Two-phase staggered inward radial advection (seamless continuous suction with zero pop!)
    float cycle = 7.5;
    float p0 = fract(uTime / cycle);
    float p1 = fract(uTime / cycle + 0.5);
    float w0 = 1.0 - abs(2.0 * p0 - 1.0);
    float w1 = 1.0 - w0;

    float isPlungeFlag = inMainDisk < 0.35 ? 1.0 : 0.0;
    float f0 = evalSpiralPhase(sr, theta, p0, omega, rIsco, isPlungeFlag);
    float plasma = f0;
    if (crossingIdx < 2) {
      float f1 = evalSpiralPhase(sr, theta, p1, omega, rIsco, isPlungeFlag);
      plasma = f0 * w0 + f1 * w1;
    }

    // Novikov-Thorne radial energy profile for main disk
    float x = clamp(rIsco / max(sr, rIsco * 1.001), 0.0, 0.999);
    float ntNorm = clamp((pow(x, 0.75) * pow(max(0.0, 1.0 - sqrt(x)), 0.25)) / 0.488, 0.0, 1.0);
    float radialProfile = mix(0.24, 1.0, ntNorm) * outerFade;

    // Relativistic gravitational redshift + high-tension Doppler beaming (pow(g, 3.5))
    float beta = clamp(sqrt(rS / max(0.022, 2.0 * (sr - rS))), 0.0, 0.74);
    float gamma = inversesqrt(max(0.08, 1.0 - beta * beta));
    vec3 tangentDir = normalize(vec3(-hitPos.z, 0.0, hitPos.x)) * uSpinSign;
    // Inside plunge zone, add an inward radial plunge velocity component straight into the horizon!
    vec3 radialInDir = -normalize(vec3(hitPos.x, 0.0, hitPos.z));
    vec3 velDir = normalize(mix(tangentDir, normalize(tangentDir * 0.72 + radialInDir * 0.68), inPlunge));
    vec3 betaVec = velDir * beta;

    float gravRedshift = sqrt(max(0.015, 1.0 - rS / max(sr, rS * 1.015)));
    float g = gravRedshift / max(0.18, gamma * (1.0 - dot(betaVec, -rayDir)));

    // High-tension asymmetric Doppler beaming: pow(g, 3.5)!
    float beaming = clamp(pow(g, 3.5), 0.14, 4.8);

    // Luminous ivory-champagne approaching side -> moody dim burnt-amber receding side & redshifted plunge
    vec3 colRecedeAmber  = vec3(0.32, 0.11, 0.035);
    vec3 colWarmBronze   = vec3(0.58, 0.28, 0.11);
    vec3 colChampagne    = vec3(1.00, 0.78, 0.52);
    vec3 colBlindingCore = vec3(1.00, 0.97, 0.91);

    float heat = clamp((0.35 + 0.75 * plasma) * (0.45 + 0.65 * ntNorm) * pow(g, 1.45), 0.0, 2.4);
    vec3 diskCol = mix(colRecedeAmber, colWarmBronze, smoothstep(0.05, 0.34, heat));
    diskCol = mix(diskCol, colChampagne, smoothstep(0.34, 0.85, heat));
    diskCol = mix(diskCol, colBlindingCore, smoothstep(0.85, 1.55, heat));

    // Subtle astrophysical blackbody tint per black hole
    vec3 physTint = mix(vec3(1.0), blackbodyLinearRGB(clamp(uPeakTempK * 0.82, 4500.0, 16000.0)), 0.16);
    diskCol *= physTint;

    // Combine main disk density + stretched redshifting plunge tendrils inside ISCO
    float mainDensity = inMainDisk * outerFade * (0.18 + 0.82 * plasma);
    float plungeDensity = inPlunge * plasma * gravRedshift * 0.52;
    float density = mainDensity + plungeDensity;

    // Plunge tendrils redshift deeply toward dark burnt-amber as they cross r_s!
    vec3 plungeCol = mix(colRecedeAmber * 0.65, colWarmBronze, gravRedshift);
    vec3 finalCol = mix(plungeCol, diskCol, smoothstep(0.0, 0.65, inMainDisk));

    float normR = clamp((sr - rIsco) / max(0.01, rOuter - rIsco), 0.0, 1.0);
    float intensity = density * radialProfile * beaming * (crossingIdx == 0 ? 1.15 : 1.02);
    emitCol = finalCol * intensity * 1.42;
    opticalAlpha = clamp(density * mix(0.88, 0.42, normR), 0.0, 0.95);
  }

  void main() {
    vec3 ro = uCamLocal;
    vec3 rd0 = normalize(vLocalNormPos - ro);
    vec3 rd = rd0;

    // Analytic intersection with unit bounding sphere (works seamlessly outside and inside!)
    float b = dot(ro, rd);
    float c = dot(ro, ro) - 1.0;
    float disc = b * b - c;
    if (disc < 0.0) discard;

    float sqrtDisc = sqrt(disc);
    float tStart = max(0.0, -b - sqrtDisc);
    float tEnd = -b + sqrtDisc;
    if (tEnd <= 0.0) discard;

    // Subtle per-pixel ray-start hash dithering -> zero concentric step banding
    float dither = (hash21(gl_FragCoord.xy) - 0.5) * 0.012;
    vec3 pos = ro + rd * max(0.0, tStart + dither);

    // Physical normalized scale inside unit bounding sphere:
    // rS = 0.115 -> rPhoton = 1.5*rS = 0.1725 -> plunge zone -> rIsco ~= 2.15*rS -> rOuter = 0.86
    float rS = 0.115;
    float rPhoton = 1.5 * rS;
    float rIsco = max(2.12, uIscoRatio) * rS;
    float rOuter = 0.86;

    vec3 accumCol = vec3(0.0);
    float transmittance = 1.0;
    float captured = 0.0;
    float minR = 10.0;
    vec3 minPos = pos;
    float prevY = pos.y;
    int crossings = 0;

    // 72 adaptive RK2-midpoint Schwarzschild null geodesic steps (exact plane-crossing interpolation preserves silky detail at ~2x FPS)
    for (int i = 0; i < 72; i++) {
      float r2 = dot(pos, pos);
      float r = sqrt(r2);

      // Captured inside event horizon -> pure pitch-black void (opaque alpha = 1.0)
      if (r <= rS * 1.015) {
        captured = 1.0;
        break;
      }

      // Escaped bounding volume
      if (r > 1.04 && dot(pos, rd) > 0.0 && i > 2) {
        break;
      }

      // Exact Schwarzschild null geodesic deflection: accel = -1.5 * rS * |h|^2 * pos / r^5
      vec3 h = cross(pos, rd);
      float h2 = dot(h, h);
      vec3 accel = (-1.5 * rS * h2 / max(1e-5, r2 * r2 * r)) * pos;

      float distH = max(0.012, r - rS);
      float stepSize = clamp(min(distH * 0.25, 0.028 + abs(pos.y) * 0.30), 0.011, 0.068);

      vec3 rdHalf = normalize(rd + accel * (stepSize * 0.5));
      vec3 nextPos = pos + rdHalf * stepSize;
      rd = normalize(rd + accel * stepSize);

      // Analytic closest-approach distance along curved segment -> ZERO discrete step stair-stepping in photon ring!
      vec3 seg = nextPos - pos;
      float segLen2 = max(1e-7, dot(seg, seg));
      float tClosest = clamp(-dot(pos, seg) / segLen2, 0.0, 1.0);
      vec3 closestPt = pos + seg * tClosest;
      float segMinR = length(closestPt);
      if (segMinR < minR) {
        minR = segMinR;
        minPos = closestPt;
      }

      // Exact equatorial plane-crossing interpolation (front disk, top lensed arch, bottom lensed arch)
      if (prevY * nextPos.y <= 0.0 && crossings < 4) {
        float denom = abs(prevY - nextPos.y);
        float tCross = denom > 1e-6 ? clamp(abs(prevY) / denom, 0.0, 1.0) : 0.5;
        vec3 hitPos = mix(pos, nextPos, tCross);

        vec3 dCol;
        float dAlpha;
        sampleEquatorialDisk(hitPos, rdHalf, crossings, rS, rIsco, rOuter, dCol, dAlpha);
        if (dAlpha > 0.001) {
          float orderAtten = crossings == 0 ? 1.0 : (crossings == 1 ? 0.94 : 0.62);
          accumCol += dCol * orderAtten * transmittance;
          transmittance *= (1.0 - dAlpha * orderAtten);
          crossings += 1;
          if (transmittance < 0.02) break;
        }
      }

      prevY = nextPos.y;
      pos = nextPos;
    }

    // === 1. SMOOTH, ANTI-ALIASED DUAL-EXPONENTIAL PHOTON RING (ZERO JAGGED 1PX ALIASING!) ===
    float fwMinR = fwidth(minR);
    if (captured < 0.5) {
      float distPh = abs(minR - rPhoton);
      // Screen-space derivative guard keeps core silky-smooth at every zoom level!
      float wCore = max(0.018 * rS, fwMinR * 0.95);
      float wGlow = max(0.070 * rS, fwMinR * 1.85);
      float coreRing = exp(-distPh / wCore);
      float innerGlow = exp(-distPh / wGlow);

      // Dynamically intensify photon ring on the approaching Doppler-beamed side
      vec3 ringTangent = normalize(vec3(-minPos.z, 0.0, minPos.x) + vec3(1e-5, 0.0, 0.0)) * uSpinSign;
      float dopplerRing = clamp(1.0 + dot(ringTangent, -rd0) * 0.58, 0.52, 1.72);
      float eqBoost = 1.0 + 0.35 * exp(-pow((minPos.y / max(0.01, minR)) * 3.0, 2.0));

      vec3 colWhiteCore = vec3(1.0, 0.988, 0.96);
      vec3 colGoldHalo  = vec3(1.0, 0.78, 0.44);
      vec3 ringTotal = (colWhiteCore * coreRing * 1.65 + colGoldHalo * innerGlow * 0.58) * dopplerRing * eqBoost;
      accumCol += ringTotal * max(0.28, transmittance);
    }

    // === 2. REAL BACKGROUND SPACETIME LENSING (EINSTEIN RING & WARPED STARS ALONG dir_bent) ===
    float lensAlpha = 0.0;
    if (captured < 0.5 && transmittance > 0.01) {
      float bendAngle = acos(clamp(dot(rd0, rd), -1.0, 1.0));
      // Smoothly activate lensed spacetime inside gravitational deflection zone, fading to 0.0 at sphere rim
      float lensMask = smoothstep(0.018, 0.18, bendAngle) * smoothstep(0.95, 0.62, minR);
      if (lensMask > 0.005) {
        vec3 lensedBg = sampleLensedBackground(rd);
        // Subtle Einstein-ring magnification brightening right outside the shadow
        float einsteinBoost = 1.0 + 0.45 * exp(-abs(minR - rPhoton * 1.18) / (0.14 * rS));
        accumCol += lensedBg * einsteinBoost * transmittance * lensMask;
        lensAlpha = lensMask;
      }
    }

    // Captured rays ALWAYS return opaque alpha = 1.0 so ZERO stars bleed through the black horizon!
    float diskAlpha = clamp(1.0 - transmittance, 0.0, 1.0);
    float ringAlpha = captured < 0.5 ? clamp(length(accumCol) * 0.8, 0.0, 1.0) : 1.0;
    float finalAlpha = captured > 0.5 ? 1.0 : max(max(diskAlpha, ringAlpha), lensAlpha);

    if (finalAlpha < 0.004) discard;
    gl_FragColor = vec4(accumCol, finalAlpha);
  }
`;

function createRelativisticJetPoints(jetLen, seedInit, colorRgb = [0.68, 0.86, 1.0]) {
  const count = 300;
  const rng = createRng(seedInit);
  const dummy = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const sides = new Float32Array(count);
  const spreads = new Float32Array(count * 2);
  for (let i = 0; i < count; i += 1) {
    phases[i] = i / count;
    sides[i] = i % 2 === 0 ? 1 : -1;
    const ang = rng() * Math.PI * 2;
    const rad = Math.pow(rng(), 0.75);
    spreads[i * 2] = Math.cos(ang) * rad;
    spreads[i * 2 + 1] = Math.sin(ang) * rad;
  }
  const jGeo = new THREE.BufferGeometry();
  jGeo.setAttribute("position", new THREE.BufferAttribute(dummy, 3));
  jGeo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  jGeo.setAttribute("aSide", new THREE.BufferAttribute(sides, 1));
  jGeo.setAttribute("aSpread", new THREE.BufferAttribute(spreads, 2));

  const jetMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uLen: { value: jetLen },
      uCol: { value: new THREE.Color(...colorRgb) },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uLen;
      attribute float aPhase;
      attribute float aSide;
      attribute vec2 aSpread;
      varying float vFade;
      void main() {
        float t = fract(aPhase + uTime * 0.2);
        float y = aSide * (3.0 + t * uLen);
        float w = mix(0.45, uLen * 0.036, pow(t, 1.15));
        vec3 pos = vec3(aSpread.x * w, y, aSpread.y * w);
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        vFade = smoothstep(0.0, 0.08, t) * pow(1.0 - t, 1.9);
        gl_PointSize = clamp(mix(4.0, 15.0, t) * (190.0 / max(20.0, -mv.z)), 1.8, 22.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uCol;
      varying float vFade;
      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float d2 = dot(uv, uv);
        if (d2 > 0.25) discard;
        float a = exp(-12.5 * d2) * vFade * 0.26;
        gl_FragColor = vec4(uCol * 1.35, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: true,
  });

  const pts = new THREE.Points(jGeo, jetMat);
  pts.frustumCulled = false;
  return { points: pts, material: jetMat };
}

export function createBlackHoleObject(obj, skyMapTex = null) {
  const group = new THREE.Group();
  // obj.sceneRadius is the apparent shadow radius b_crit = 2.598 * rS_world!
  // With rS_norm = 0.115 inside unit sphere, b_crit_norm = 0.299 -> boundRadius = sceneRadius / 0.299
  const rShadow = obj.sceneRadius;
  const boundRadius = rShadow / 0.299;
  const rSWorld = 0.115 * boundRadius;

  const bhPivot = new THREE.Group();
  // Subtle natural astronomical tilt; camera FLY TO frames at grazing 10 deg elevation
  bhPivot.rotation.set(0.04, 0, -0.1);
  bhPivot.updateMatrix();
  const bhToWorld = new THREE.Matrix3().setFromMatrix4(bhPivot.matrix);

  const raymarchMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCamLocal: { value: new THREE.Vector3(0, 0.25, 1.45) },
      uIscoRatio: { value: obj.iscoRatio || 2.12 },
      uPeakTempK: { value: obj.peakTempK || 9200 },
      uSpinSign: { value: obj.id === "m87-star" ? -1.0 : 1.0 },
      uSpinSpeed: { value: 0.024 },
      uInfallSpeed: { value: 0.34 },
      uSkyMap: { value: skyMapTex },
      uBhToWorld: { value: bhToWorld },
    },
    vertexShader: RELATIVISTIC_BH_VERT,
    fragmentShader: RELATIVISTIC_BH_FRAG,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    toneMapped: true,
  });

  // 1. Solid pitch-black inner occluder sphere (0.96 * rS_world, depthWrite: true, depthTest: true, renderOrder: 20)
  const innerOccluder = new THREE.Mesh(
    new THREE.SphereGeometry(rSWorld * 0.96, 36, 28),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      depthWrite: true,
      depthTest: true,
    })
  );
  innerOccluder.renderOrder = 20;
  bhPivot.add(innerOccluder);

  // 2. Raymarched gravitational-lensing bounding sphere (renders after transparent rings & inner occluder)
  const boundSphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.0, 64, 48),
    raymarchMat
  );
  boundSphere.scale.setScalar(boundRadius);
  boundSphere.renderOrder = 22;
  boundSphere.frustumCulled = false;
  boundSphere.userData = { id: obj.id, objectId: obj.id, kind: "black-hole" };
  bhPivot.add(boundSphere);

  const materials = [raymarchMat];

  // Faint synchrotron relativistic polar jets on M87* and TON 618
  if (obj.hasJet) {
    const jet = createRelativisticJetPoints(
      obj.jetLength || 220,
      obj.id.length * 9137,
      [0.64, 0.82, 1.0]
    );
    bhPivot.add(jet.points);
    materials.push(jet.material);
  }

  group.add(bhPivot);

  // Blue supergiant companion HDE 226868 next to Cygnus X-1 (O9.7Iab ~31,000 K Planck color)
  if (obj.hasCompanionStream) {
    const compPos = new THREE.Vector3(boundRadius * 1.48, 3.5, -7);
    const compLin = blackbodyKelvinToLinearRGB(31000);
    const compSrgb = blackbodyKelvinToSRGB(31000);
    const companion = new THREE.Mesh(
      new THREE.SphereGeometry(4.8, 32, 24),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(compLin[0] * 1.35, compLin[1] * 1.35, compLin[2] * 1.35),
      })
    );
    companion.position.copy(compPos);
    group.add(companion);

    const compHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createSoftGlowTexture([0.96, 0.98, 1.0], compSrgb),
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      })
    );
    compHalo.position.copy(compPos);
    compHalo.scale.set(22, 22, 1);
    group.add(compHalo);
  }

  const hitSphere = new THREE.Mesh(
    new THREE.SphereGeometry(rShadow * 2.2, 16, 12),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    })
  );
  hitSphere.userData = { id: obj.id, objectId: obj.id, kind: "black-hole" };
  group.add(hitSphere);

  return {
    group,
    bhPivot,
    boundSphere,
    boundRadius,
    raymarchMat,
    hitSphere,
    materials,
  };
}

/**
 * 3. SPINNING CRAB PULSAR (Incandescent Neutron Star + 3D Particle Synchrotron Lighthouse Beams)
 */
export function createPulsarObject(obj) {
  const group = new THREE.Group();
  const coreLin = blackbodyKelvinToLinearRGB(35000);
  const coreSrgb = blackbodyKelvinToSRGB(35000);

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(obj.sceneRadius, 32, 24),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(coreLin[0] * 1.75, coreLin[1] * 1.75, coreLin[2] * 1.75),
    })
  );
  core.userData = { id: obj.id, objectId: obj.id, kind: "pulsar" };
  group.add(core);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createSoftGlowTexture([1.0, 1.0, 1.0], coreSrgb),
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  glow.scale.set(11, 11, 1);
  group.add(glow);

  const beamPivot = new THREE.Group();
  const beamJet = createRelativisticJetPoints(36, 7054, [0.65, 0.86, 1.0]);
  beamJet.points.rotation.z = 0.54;
  beamPivot.add(beamJet.points);
  group.add(beamPivot);

  const hitSphere = new THREE.Mesh(
    new THREE.SphereGeometry(6.5, 16, 12),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    })
  );
  hitSphere.userData = { id: obj.id, objectId: obj.id, kind: "pulsar" };
  group.add(hitSphere);

  return { group, beamPivot, beamMaterial: beamJet.material, hitSphere };
}

/**
 * Custom GLSL soft-circular 3D star cloud & volumetric dust point builders (ZERO 2D planes!)
 */
function createStarCloudPoints(positions, colors, sizes, circularStarTex, opacity = 0.86) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: circularStarTex },
      uOpacity: { value: opacity },
      uTint: { value: new THREE.Color(1, 1, 1) },
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      varying vec3 vColor;
      void main() {
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * (340.0 / max(40.0, -mv.z)), 1.0, 7.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uOpacity;
      uniform vec3 uTint;
      varying vec3 vColor;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        if (t.a < 0.01) discard;
        gl_FragColor = vec4(vColor * uTint * t.rgb, t.a * uOpacity);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  return new THREE.Points(geo, mat);
}

function createVolumetricCloudPoints(
  positions,
  colors,
  sizes,
  alphas,
  puffTex,
  blending = THREE.NormalBlending,
  maxPx = 84.0
) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aAlpha", new THREE.BufferAttribute(alphas, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: puffTex },
      uMaxPx: { value: maxPx },
      uTint: { value: new THREE.Color(1, 1, 1) },
      uOpacity: { value: 1.0 },
    },
    vertexShader: `
      uniform float uMaxPx;
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aAlpha;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = aColor;
        vAlpha = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * (420.0 / max(22.0, -mv.z)), 2.5, uMaxPx);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uTint;
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        float a = t.a * vAlpha * uOpacity;
        if (a < 0.008) discard;
        gl_FragColor = vec4(vColor * uTint, a);
      }
    `,
    transparent: true,
    blending,
    depthWrite: false,
  });

  return new THREE.Points(geo, mat);
}

// Helper: Inverse CDF for Hernquist 3D bulge/spheroid density rho(r) ~ 1 / (r * (r + a)^3)
function sampleHernquistRadius(rng, scaleA, rMax) {
  const uMax = Math.pow(rMax / (rMax + scaleA), 2);
  const u = rng() * uMax;
  const su = Math.sqrt(Math.max(1e-6, u));
  return (scaleA * su) / Math.max(1e-4, 1 - su);
}

// Helper: Inverse CDF for vertical sech^2(z / z0) disk thickness
function sampleSech2Height(rng, z0) {
  const u = Math.max(0.015, Math.min(0.985, rng()));
  return z0 * Math.atanh(2 * u - 1);
}

/**
 * 4. PHYSICS-CALCULATED 3D VOLUMETRIC GALAXIES (ZERO 2D PLANES, ZERO CARTOON COLORS)
 * - Hernquist/Sersic 3D Bulge with Population II stars (3,800 K - 5,200 K Planck cream-gold)
 * - Exponential radial disk exp(-r / R_d) + vertical sech^2(z / z_0) + logarithmic spiral density waves
 * - Population I disk stars (7,500 K - 20,000 K Planck white / pale sapphire-white) + sparse muted H-alpha (656.3 nm)
 * - 3D dark charcoal/umber dust extinction lanes lining the inner concave edge of spiral arms
 * - Clean exclusion cavity (r < 69) carved around Sagittarius A* in Milky Way -> ZERO star bleed-through!
 */
export function createVolumetricGalaxyObject(obj, circularStarTex, puffTex) {
  const group = new THREE.Group();
  const R = obj.sceneRadius;
  const rng = createRng(obj.id.length * 31337 + Math.round(R * 17));
  let jetMat = null;

  // Real muted H-alpha (656.3 nm) dusty rose-crimson (NEVER neon pink!)
  const H_ALPHA_KNOT = [0.68, 0.25, 0.28];

  if (obj.id === "sombrero-galaxy") {
    // === SOMBRERO GALAXY (M104): 3D Oblate Hernquist Spheroid Bulge + 3D Equatorial Dark Dust Ring ===
    const bulgeCount = 12000;
    const diskRimCount = 2200;
    const totalStars = bulgeCount + diskRimCount;
    const sPos = new Float32Array(totalStars * 3);
    const sCol = new Float32Array(totalStars * 3);
    const sSize = new Float32Array(totalStars);

    for (let i = 0; i < bulgeCount; i += 1) {
      const rad = sampleHernquistRadius(rng, R * 0.24, R * 0.96);
      const th = rng() * Math.PI * 2;
      const u = rng() * 2 - 1;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      sPos[i * 3] = rad * s * Math.cos(th);
      sPos[i * 3 + 1] = rad * u * 0.50; // oblate spheroidal bulge/halo
      sPos[i * 3 + 2] = rad * s * Math.sin(th);

      // Population II K/G stars (3,900 K - 5,300 K) via Planck blackbody
      const starK = 3900 + rng() * 1400 + Math.max(0, 1 - rad / (R * 0.45)) * 700;
      const rgb = blackbodyKelvinToSRGB(starK);
      const coreBoost = 0.48 + Math.max(0, 1 - rad / (R * 0.55)) * 0.55;
      const lum = (0.28 + Math.pow(rng(), 1.6) * 0.65) * coreBoost;
      sCol[i * 3] = rgb[0] * lum;
      sCol[i * 3 + 1] = rgb[1] * lum;
      sCol[i * 3 + 2] = rgb[2] * lum;
      sSize[i] = 1.4 + Math.pow(rng(), 2.2) * 2.8 + (1 - rad / R) * 1.1;
    }

    // Thin outer disk rim (Population I stars) framing the dust ring
    for (let k = 0; k < diskRimCount; k += 1) {
      const i = bulgeCount + k;
      const rad = R * (0.72 + rng() * 0.30);
      const th = rng() * Math.PI * 2;
      sPos[i * 3] = Math.cos(th) * rad;
      sPos[i * 3 + 1] = sampleSech2Height(rng, R * 0.015);
      sPos[i * 3 + 2] = Math.sin(th) * rad;
      const rgb = blackbodyKelvinToSRGB(7800 + rng() * 7000);
      const lum = 0.36 + rng() * 0.48;
      sCol[i * 3] = rgb[0] * lum;
      sCol[i * 3 + 1] = rgb[1] * lum;
      sCol[i * 3 + 2] = rgb[2] * lum;
      sSize[i] = 1.4 + rng() * 2.0;
    }

    group.add(createStarCloudPoints(sPos, sCol, sSize, circularStarTex, 0.78));

    // Dense 3D equatorial dark dust ring (NormalBlending charcoal/umber extinction, low overdraw)
    const dustCount = 1800;
    const dPos = new Float32Array(dustCount * 3);
    const dCol = new Float32Array(dustCount * 3);
    const dSize = new Float32Array(dustCount);
    const dAlpha = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i += 1) {
      const rad = R * (0.62 + Math.pow(rng(), 0.75) * 0.36);
      const th = rng() * Math.PI * 2;
      dPos[i * 3] = Math.cos(th) * rad;
      dPos[i * 3 + 1] = sampleSech2Height(rng, R * 0.016);
      dPos[i * 3 + 2] = Math.sin(th) * rad;
      const shade = 0.03 + rng() * 0.05;
      dCol[i * 3] = shade * 1.25;
      dCol[i * 3 + 1] = shade * 0.88;
      dCol[i * 3 + 2] = shade * 0.65;
      dSize[i] = R * (0.044 + rng() * 0.05);
      dAlpha[i] = 0.48 + rng() * 0.32;
    }
    const dustPts = createVolumetricCloudPoints(
      dPos,
      dCol,
      dSize,
      dAlpha,
      puffTex,
      THREE.NormalBlending,
      54.0
    );
    dustPts.renderOrder = 2;
    group.add(dustPts);

    const coreSrgb = blackbodyKelvinToSRGB(4900);
    const coreGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createSoftGlowTexture([1.0, 0.96, 0.89], coreSrgb),
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      })
    );
    coreGlow.scale.set(R * 0.92, R * 0.54, 1);
    group.add(coreGlow);
  } else if (obj.id === "centaurus-a") {
    // === CENTAURUS A (NGC 5128): 3D Hernquist Elliptical Halo + Warped 3D Equatorial Dark Dust Band + Dual Jets ===
    const starCount = 13000;
    const sPos = new Float32Array(starCount * 3);
    const sCol = new Float32Array(starCount * 3);
    const sSize = new Float32Array(starCount);

    for (let i = 0; i < starCount; i += 1) {
      const rad = sampleHernquistRadius(rng, R * 0.28, R * 1.02);
      const th = rng() * Math.PI * 2;
      const u = rng() * 2 - 1;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      sPos[i * 3] = rad * s * Math.cos(th) * 1.06;
      sPos[i * 3 + 1] = rad * u * 0.86;
      sPos[i * 3 + 2] = rad * s * Math.sin(th) * 0.95;

      const rgb = blackbodyKelvinToSRGB(4100 + rng() * 1400);
      const coreBoost = 0.45 + Math.max(0, 1 - rad / (R * 0.65)) * 0.55;
      const lum = (0.28 + Math.pow(rng(), 1.6) * 0.62) * coreBoost;
      sCol[i * 3] = rgb[0] * lum;
      sCol[i * 3 + 1] = rgb[1] * lum;
      sCol[i * 3 + 2] = rgb[2] * lum;
      sSize[i] = 1.4 + rng() * 2.5 + (1 - rad / R) * 1.0;
    }
    group.add(createStarCloudPoints(sPos, sCol, sSize, circularStarTex, 0.76));

    // S-warped 3D interstellar dust lane bisecting the elliptical galaxy
    const dustCount = 1600;
    const dPos = new Float32Array(dustCount * 3);
    const dCol = new Float32Array(dustCount * 3);
    const dSize = new Float32Array(dustCount);
    const dAlpha = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i += 1) {
      const rad = Math.pow(rng(), 0.7) * R * 0.94;
      const th = rng() * Math.PI * 2;
      const x = Math.cos(th) * rad;
      const z = Math.sin(th) * rad;
      const warpY =
        Math.sin((x / R) * 2.3) * R * 0.13 + sampleSech2Height(rng, R * 0.032);
      dPos[i * 3] = x;
      dPos[i * 3 + 1] = warpY;
      dPos[i * 3 + 2] = z;
      const shade = 0.03 + rng() * 0.045;
      dCol[i * 3] = shade * 1.25;
      dCol[i * 3 + 1] = shade * 0.82;
      dCol[i * 3 + 2] = shade * 0.6;
      dSize[i] = R * (0.058 + rng() * 0.068);
      dAlpha[i] = 0.52 + rng() * 0.34;
    }
    const dustPts = createVolumetricCloudPoints(
      dPos,
      dCol,
      dSize,
      dAlpha,
      puffTex,
      THREE.NormalBlending,
      62.0
    );
    dustPts.renderOrder = 2;
    group.add(dustPts);

    const jet = createRelativisticJetPoints(R * 1.42, 5128, [0.70, 0.82, 0.98]);
    jetMat = jet.material;
    group.add(jet.points);

    const coreSrgb = blackbodyKelvinToSRGB(4700);
    const coreGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createSoftGlowTexture([1.0, 0.95, 0.86], coreSrgb),
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
      })
    );
    coreGlow.scale.set(R * 0.85, R * 0.75, 1);
    group.add(coreGlow);
  } else if (obj.id === "whirlpool-galaxy") {
    // === WHIRLPOOL GALAXY (M51): Grand-Design 2-Arm Logarithmic Spiral + NGC 5195 + 3D Tidal Bridge ===
    const mainCount = 14000;
    const compCount = 2600;
    const bridgeCount = 1200;
    const totalStars = mainCount + compCount + bridgeCount;
    const sPos = new Float32Array(totalStars * 3);
    const sCol = new Float32Array(totalStars * 3);
    const sSize = new Float32Array(totalStars);

    const compCenter = new THREE.Vector3(R * 1.04, R * 0.09, -R * 0.24);
    const Rd = R * 0.34;

    for (let i = 0; i < mainCount; i += 1) {
      const isBulge = i < mainCount * 0.24;
      let x;
      let y;
      let z;
      let rgb;
      let lum;

      if (isBulge) {
        const rad = sampleHernquistRadius(rng, R * 0.11, R * 0.36);
        const th = rng() * Math.PI * 2;
        const u = rng() * 2 - 1;
        const s = Math.sqrt(Math.max(0, 1 - u * u));
        x = rad * s * Math.cos(th);
        y = rad * u * 0.42;
        z = rad * s * Math.sin(th);
        rgb = blackbodyKelvinToSRGB(4000 + rng() * 1200);
        lum = 0.44 + rng() * 0.48;
      } else {
        // Exponential radial disk exp(-r / Rd) + logarithmic spiral r = a * exp(b * theta)
        const rad = Math.min(R * 0.98, -Rd * Math.log(1 - rng() * 0.94));
        const arm = i % 2;
        const thetaArm = (Math.log(Math.max(0.08, rad / (R * 0.08))) / 0.34) + arm * Math.PI;
        const scatter = (rng() + rng() - 1) * (0.24 + (rad / R) * 0.28);
        const ang = thetaArm + scatter;
        x = Math.cos(ang) * rad;
        z = Math.sin(ang) * rad;
        y = sampleSech2Height(rng, R * (0.018 + (1 - rad / R) * 0.014));

        const isHAlpha = rng() < 0.075 && Math.abs(scatter) < 0.14;
        if (isHAlpha) {
          rgb = H_ALPHA_KNOT;
          lum = 0.56 + rng() * 0.36;
        } else {
          const tempK = 7500 + Math.pow(rng(), 1.5) * 12000;
          rgb = blackbodyKelvinToSRGB(tempK);
          lum = 0.36 + rng() * 0.54;
        }
      }

      sPos[i * 3] = x;
      sPos[i * 3 + 1] = y;
      sPos[i * 3 + 2] = z;
      sCol[i * 3] = rgb[0] * lum;
      sCol[i * 3 + 1] = rgb[1] * lum;
      sCol[i * 3 + 2] = rgb[2] * lum;
      sSize[i] = isBulge ? 1.6 + rng() * 2.4 : 1.3 + Math.pow(rng(), 2.0) * 2.5;
    }

    // Companion galaxy NGC 5195 (older Pop II dwarf lenticular)
    for (let k = 0; k < compCount; k += 1) {
      const i = mainCount + k;
      const rad = sampleHernquistRadius(rng, R * 0.09, R * 0.34);
      const th = rng() * Math.PI * 2;
      const u = rng() * 2 - 1;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      sPos[i * 3] = compCenter.x + rad * s * Math.cos(th);
      sPos[i * 3 + 1] = compCenter.y + rad * u * 0.56;
      sPos[i * 3 + 2] = compCenter.z + rad * s * Math.sin(th);
      const rgb = blackbodyKelvinToSRGB(4100 + rng() * 1200);
      const lum = 0.38 + rng() * 0.52;
      sCol[i * 3] = rgb[0] * lum;
      sCol[i * 3 + 1] = rgb[1] * lum;
      sCol[i * 3 + 2] = rgb[2] * lum;
      sSize[i] = 1.4 + rng() * 2.3;
    }

    // 3D curved tidal bridge connecting outer spiral arm to NGC 5195
    for (let k = 0; k < bridgeCount; k += 1) {
      const i = mainCount + compCount + k;
      const t = rng();
      const bx = THREE.MathUtils.lerp(R * 0.56, compCenter.x, t);
      const by =
        THREE.MathUtils.lerp(0, compCenter.y, t) +
        Math.sin(t * Math.PI) * R * 0.065 +
        sampleSech2Height(rng, R * 0.02);
      const bz =
        THREE.MathUtils.lerp(R * 0.36, compCenter.z, t) -
        Math.sin(t * Math.PI) * R * 0.22 +
        (rng() - 0.5) * R * 0.08;
      sPos[i * 3] = bx;
      sPos[i * 3 + 1] = by;
      sPos[i * 3 + 2] = bz;
      const rgb = blackbodyKelvinToSRGB(6800 + rng() * 6500);
      const lum = 0.32 + rng() * 0.44;
      sCol[i * 3] = rgb[0] * lum;
      sCol[i * 3 + 1] = rgb[1] * lum;
      sCol[i * 3 + 2] = rgb[2] * lum;
      sSize[i] = 1.3 + rng() * 1.9;
    }

    group.add(createStarCloudPoints(sPos, sCol, sSize, circularStarTex, 0.8));

    // Inner concave edge 3D dark spiral dust lanes
    const dustCount = 1200;
    const dPos = new Float32Array(dustCount * 3);
    const dCol = new Float32Array(dustCount * 3);
    const dSize = new Float32Array(dustCount);
    const dAlpha = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i += 1) {
      const arm = i % 2;
      const rad = R * (0.14 + Math.pow(rng(), 0.82) * 0.78);
      // Offset onto the inner concave shock edge of the spiral density wave
      const thetaDust = (Math.log(Math.max(0.08, rad / (R * 0.08))) / 0.34) + arm * Math.PI - 0.16;
      const ang = thetaDust + (rng() - 0.5) * 0.12;
      dPos[i * 3] = Math.cos(ang) * rad;
      dPos[i * 3 + 1] = sampleSech2Height(rng, R * 0.014);
      dPos[i * 3 + 2] = Math.sin(ang) * rad;
      const shade = 0.035 + rng() * 0.04;
      dCol[i * 3] = shade * 1.2;
      dCol[i * 3 + 1] = shade * 0.85;
      dCol[i * 3 + 2] = shade * 0.65;
      dSize[i] = R * (0.042 + rng() * 0.045);
      dAlpha[i] = 0.42 + rng() * 0.28;
    }
    const dustPts = createVolumetricCloudPoints(
      dPos,
      dCol,
      dSize,
      dAlpha,
      puffTex,
      THREE.NormalBlending,
      46.0
    );
    dustPts.renderOrder = 2;
    group.add(dustPts);

    const coreSrgb = blackbodyKelvinToSRGB(4800);
    const mainCore = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createSoftGlowTexture([1.0, 0.96, 0.88], coreSrgb),
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    mainCore.scale.set(R * 0.42, R * 0.42, 1);
    group.add(mainCore);

    const compCore = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createSoftGlowTexture([1.0, 0.94, 0.84], coreSrgb),
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    compCore.position.copy(compCenter);
    compCore.scale.set(R * 0.26, R * 0.26, 1);
    group.add(compCore);
  } else {
    // === MILKY WAY, ANDROMEDA M31, TRIANGULUM M33, LMC & SMC (proportional star/puff budgets -> low GPU overdraw) ===
    const isMilkyWay = obj.id === "milky-way";
    const isLmc = obj.id === "lmc";
    const isSmc = obj.id === "smc";
    const isM33 = obj.id === "triangulum";
    const starCount = isMilkyWay
      ? 26000
      : isSmc
        ? 4200
        : isLmc
          ? 6500
          : isM33
            ? 9500
            : 18000;
    const armCount = isMilkyWay ? 4 : 2;
    const pitchB = isMilkyWay ? 0.28 : 0.22;
    const Rd = R * 0.34;
    // CRITICAL: Clean exclusion cavity around Sagittarius A* (r < 11.5 * 6.0 = 69.0) so ZERO stars bleed in front of BH!
    const coreExclusionR = isMilkyWay ? 11.5 * 6.0 : 0.0;

    const sPos = new Float32Array(starCount * 3);
    const sCol = new Float32Array(starCount * 3);
    const sSize = new Float32Array(starCount);

    let written = 0;
    for (let i = 0; i < starCount; i += 1) {
      const roll = rng();
      let x;
      let y;
      let z;
      let rgb;
      let lum;
      let sz;

      if (roll < 0.26) {
        // 3D Hernquist Bulge / Galactic Bar (Population II 3,800 K - 5,200 K cream-gold)
        const rad = sampleHernquistRadius(rng, R * 0.14, R * 0.42);
        const th = rng() * Math.PI * 2;
        const u = rng() * 2 - 1;
        const s = Math.sqrt(Math.max(0, 1 - u * u));
        x = rad * s * Math.cos(th) * (isMilkyWay ? 1.48 : 1.15);
        y = rad * u * (isMilkyWay ? 0.32 : 0.38);
        z = rad * s * Math.sin(th) * (isMilkyWay ? 0.72 : 0.94);

        const starK = 3850 + rng() * 1350;
        rgb = blackbodyKelvinToSRGB(starK);
        lum = 0.34 + Math.pow(rng(), 1.5) * 0.56;
        sz = 1.4 + rng() * 2.3;
      } else {
        // Exponential radial disk + vertical sech^2 + logarithmic spiral density wave
        const rad = Math.min(R * 1.0, Math.max(coreExclusionR * 1.02, -Rd * Math.log(1 - rng() * 0.95)));
        const armIdx = i % armCount;
        const baseTheta = (Math.log(Math.max(0.06, rad / (R * 0.07))) / pitchB) + (armIdx / armCount) * Math.PI * 2;
        const armSpread = (rng() + rng() - 1) * (0.28 + (rad / R) * 0.34);
        const ang = baseTheta + armSpread;
        x = Math.cos(ang) * rad;
        z = Math.sin(ang) * rad;
        y = sampleSech2Height(rng, R * (0.017 + (1 - rad / R) * 0.022));

        const isHAlpha = rng() < 0.045 && Math.abs(armSpread) < 0.14;
        if (isHAlpha) {
          rgb = H_ALPHA_KNOT;
          lum = 0.48 + rng() * 0.34;
          sz = 1.7 + rng() * 2.2;
        } else {
          // Population I young disk stars (7,500 K - 19,000 K) + interarm older stars (4,800 K - 6,500 K)
          const onArm = Math.abs(armSpread) < 0.22;
          const starK = onArm
            ? 7500 + Math.pow(rng(), 1.7) * 12000
            : 4600 + rng() * 2200;
          rgb = blackbodyKelvinToSRGB(starK);
          lum = (onArm ? 0.34 : 0.22) + Math.pow(rng(), 1.7) * 0.56;
          sz = 1.2 + Math.pow(rng(), 2.2) * 2.5;
        }
      }

      // Enforce clean spherical exclusion cavity around Sagittarius A*!
      if (coreExclusionR > 0 && x * x + y * y + z * z < coreExclusionR * coreExclusionR) {
        const pushR = coreExclusionR * (1.05 + rng() * 0.35);
        const curR = Math.hypot(x, y, z) || 1;
        x = (x / curR) * pushR;
        y = (y / curR) * pushR * 0.38;
        z = (z / curR) * pushR;
      }

      sPos[written * 3] = x;
      sPos[written * 3 + 1] = y;
      sPos[written * 3 + 2] = z;
      sCol[written * 3] = rgb[0] * lum;
      sCol[written * 3 + 1] = rgb[1] * lum;
      sCol[written * 3 + 2] = rgb[2] * lum;
      sSize[written] = sz;
      written += 1;
    }

    group.add(createStarCloudPoints(sPos, sCol, sSize, circularStarTex, isMilkyWay ? 0.68 : 0.8));

    // True 3D dark interstellar dust lanes strictly lining the INNER concave edge of spiral arms
    const dustCount = isMilkyWay
      ? 1500
      : isSmc
        ? 420
        : isLmc
          ? 650
          : isM33
            ? 800
            : 1500;
    const dPos = new Float32Array(dustCount * 3);
    const dCol = new Float32Array(dustCount * 3);
    const dSize = new Float32Array(dustCount);
    const dAlpha = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i += 1) {
      const armIdx = i % armCount;
      const minDustR = Math.max(R * 0.14, coreExclusionR * 1.15);
      const rad = minDustR + Math.pow(rng(), 0.82) * (R * 0.88 - minDustR);
      const thetaDust =
        (Math.log(Math.max(0.06, rad / (R * 0.07))) / pitchB) +
        (armIdx / armCount) * Math.PI * 2 -
        0.15; // inner concave edge of density wave!
      const ang = thetaDust + (rng() - 0.5) * 0.13;
      dPos[i * 3] = Math.cos(ang) * rad;
      dPos[i * 3 + 1] = sampleSech2Height(rng, R * 0.013);
      dPos[i * 3 + 2] = Math.sin(ang) * rad;
      const shade = 0.03 + rng() * 0.04;
      dCol[i * 3] = shade * 1.25;
      dCol[i * 3 + 1] = shade * 0.84;
      dCol[i * 3 + 2] = shade * 0.62;
      dSize[i] = R * (0.036 + rng() * 0.042);
      dAlpha[i] = isMilkyWay ? 0.28 + rng() * 0.24 : 0.42 + rng() * 0.28;
    }
    const dustPts = createVolumetricCloudPoints(
      dPos,
      dCol,
      dSize,
      dAlpha,
      puffTex,
      THREE.NormalBlending,
      54.0
    );
    dustPts.renderOrder = 2;
    group.add(dustPts);

    // Andromeda gets a warm Pop II bulge glow; Milky Way skips center sprite so Sagittarius A* is 100% unobstructed!
    if (!isMilkyWay) {
      const coreSrgb = blackbodyKelvinToSRGB(4800);
      const coreGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: createSoftGlowTexture([1.0, 0.96, 0.88], coreSrgb),
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.44,
          depthWrite: false,
        })
      );
      coreGlow.scale.set(R * 0.54, R * 0.34, 1);
      group.add(coreGlow);
    }
  }

  if (obj.tiltRad) {
    group.rotation.set(obj.tiltRad[0], obj.tiltRad[1], obj.tiltRad[2]);
  }

  let hitSphere = null;
  if (obj.id !== "milky-way") {
    hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(R * 0.9, 16, 12),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      })
    );
    hitSphere.userData = { id: obj.id, objectId: obj.id, kind: "galaxy" };
    group.add(hitSphere);
  }

  return { group, hitSphere, jetMaterial: jetMat };
}

/**
 * 5. PHYSICS-CALCULATED 3D VOLUMETRIC NEBULAE (ZERO FLAT PLANES, ZERO NEON, PHYSICALLY STATIC)
 * Natural atomic emission line palette:
 *  - H-alpha (656 nm): deep muted crimson [0.60, 0.19, 0.21]
 *  - O-III (500.7 nm): subtle dusty cyan-teal [0.22, 0.54, 0.58]
 *  - S-II (672 nm): deep warm rust [0.64, 0.33, 0.17]
 *  - Blue dust-reflection haze around O/B stars: [0.36, 0.52, 0.76]
 *  - Dark silhouette molecular dust columns (NormalBlending)
 */
export function createVolumetricNebulaObject(obj, circularStarTex, puffTex) {
  const group = new THREE.Group();
  const R = obj.sceneRadius;
  const rng = createRng(obj.id.length * 4999 + Math.round(R * 31));

  const COL_HALPHA = [0.60, 0.19, 0.21];
  const COL_OIII = [0.22, 0.54, 0.58];
  const COL_SII = [0.64, 0.33, 0.17];
  const COL_REFLECT = [0.36, 0.52, 0.76];

  const darkPos = [];
  const darkCol = [];
  const darkSize = [];
  const darkAlpha = [];

  const glowPos = [];
  const glowCol = [];
  const glowSize = [];
  const glowAlpha = [];

  const pushDark = (x, y, z, rgb, sz, al) => {
    darkPos.push(x, y, z);
    darkCol.push(rgb[0], rgb[1], rgb[2]);
    darkSize.push(sz);
    darkAlpha.push(al);
  };
  const pushGlow = (x, y, z, rgb, sz, al) => {
    glowPos.push(x, y, z);
    glowCol.push(rgb[0], rgb[1], rgb[2]);
    glowSize.push(sz);
    glowAlpha.push(al);
  };

  if (obj.id === "pillars-of-creation") {
    // 3 towering 3D sculptural molecular dust columns + warm S-II / dusty O-III photoevaporation rims
    const pillars = [
      { bx: -R * 0.42, bz: R * 0.12, tx: -R * 0.16, tz: -R * 0.08, h: R * 1.42, rad: R * 0.18, puffs: 420 },
      { bx: R * 0.02, bz: -R * 0.16, tx: R * 0.18, tz: R * 0.04, h: R * 1.08, rad: R * 0.15, puffs: 330 },
      { bx: R * 0.40, bz: R * 0.18, tx: R * 0.52, tz: R * 0.02, h: R * 0.76, rad: R * 0.13, puffs: 250 },
    ];

    for (const p of pillars) {
      for (let i = 0; i < p.puffs; i += 1) {
        const t = rng();
        const cx = THREE.MathUtils.lerp(p.bx, p.tx, t) + Math.sin(t * 5.2) * p.rad * 0.24;
        const cy = -R * 0.62 + t * p.h;
        const cz = THREE.MathUtils.lerp(p.bz, p.tz, t) + Math.cos(t * 4.4) * p.rad * 0.24;
        const taper = 1.15 - t * 0.45 + Math.sin(t * 10.0) * 0.11;
        const pr = p.rad * taper * Math.pow(rng(), 0.55);
        const ang = rng() * Math.PI * 2;
        const x = cx + Math.cos(ang) * pr;
        const y = cy + (rng() - 0.5) * p.rad * 0.4;
        const z = cz + Math.sin(ang) * pr;

        const isTipRim = t > 0.78 || pr > p.rad * taper * 0.74;
        if (!isTipRim) {
          const s = 0.045 + rng() * 0.045;
          pushDark(x, y, z, [s * 1.3, s * 0.75, s * 0.5], R * (0.14 + rng() * 0.12), 0.56 + rng() * 0.28);
        } else {
          const rim = rng() < 0.65 ? COL_SII : COL_HALPHA;
          pushGlow(x, y, z, rim, R * (0.14 + rng() * 0.12), 0.14 + rng() * 0.13);
        }
      }
    }

    // Subtle dusty O-III & reflection ionization background cavity behind columns
    for (let i = 0; i < 420; i += 1) {
      const rad = Math.pow(rng(), 0.7) * R * 1.18;
      const th = rng() * Math.PI * 2;
      const ph = Math.acos(2 * rng() - 1);
      const x = rad * Math.sin(ph) * Math.cos(th);
      const y = rad * Math.cos(ph) * 0.92;
      const z = rad * Math.sin(ph) * Math.sin(th);
      const col = rng() < 0.58 ? COL_OIII : COL_REFLECT;
      pushGlow(x, y, z, col, R * (0.28 + rng() * 0.24), 0.055 + rng() * 0.055);
    }
  } else if (obj.id === "helix-nebula") {
    // 3D hollow double-shell planetary nebula: inner O-III cyan-teal cavity -> outer H-alpha / S-II crimson-rust ring
    const shellCount = 1350;
    for (let i = 0; i < shellCount; i += 1) {
      const u = rng() * Math.PI * 2;
      const v = (rng() - 0.5) * Math.PI * 0.82;
      const majorR = R * (0.56 + (rng() - 0.5) * 0.16);
      const tubeR = R * (0.21 + rng() * 0.14);
      const rRing = majorR + Math.cos(v) * tubeR;
      const x = Math.cos(u) * rRing;
      const y = Math.sin(v) * tubeR * 1.12;
      const z = Math.sin(u) * rRing;

      const radialFrac = Math.min(1, Math.hypot(x, z) / (R * 0.88));
      const col =
        radialFrac < 0.52
          ? COL_OIII
          : radialFrac < 0.76
            ? [
                COL_OIII[0] * 0.35 + COL_SII[0] * 0.65,
                COL_OIII[1] * 0.35 + COL_SII[1] * 0.65,
                COL_OIII[2] * 0.35 + COL_SII[2] * 0.65,
              ]
            : COL_HALPHA;
      pushGlow(x, y, z, col, R * (0.17 + rng() * 0.14), 0.095 + rng() * 0.095);
    }

    // Incandescent 120,000 K central white dwarf (Planck blue-white)
    const wdLin = blackbodyKelvinToLinearRGB(38000);
    const wdSrgb = blackbodyKelvinToSRGB(38000);
    const wd = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 20, 16),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(wdLin[0] * 1.65, wdLin[1] * 1.65, wdLin[2] * 1.65),
      })
    );
    group.add(wd);
    const wdGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createSoftGlowTexture([1.0, 1.0, 1.0], wdSrgb),
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      })
    );
    wdGlow.scale.set(9.5, 9.5, 1);
    group.add(wdGlow);
  } else if (obj.id === "crab-nebula") {
    // 3D expanding filamentary supernova remnant cage (S-II rust + H-alpha crimson + O-III filaments + inner synchrotron blue)
    const strandCount = 34;
    for (let s = 0; s < strandCount; s += 1) {
      const th0 = rng() * Math.PI * 2;
      const ph0 = Math.acos(2 * rng() - 1);
      const dTh = (rng() - 0.5) * 1.35;
      const dPh = (rng() - 0.5) * 1.15;
      const isOiii = s % 3 === 0;
      const col = isOiii ? COL_OIII : s % 2 === 0 ? COL_HALPHA : COL_SII;
      for (let k = 0; k < 28; k += 1) {
        const t = k / 27;
        const th = th0 + dTh * t + Math.sin(t * 6.0 + s) * 0.14;
        const ph = Math.max(0.12, Math.min(Math.PI - 0.12, ph0 + dPh * t));
        const rad = R * (0.48 + 0.36 * Math.sin(t * Math.PI * 0.85) + (rng() - 0.5) * 0.08);
        const x = rad * Math.sin(ph) * Math.cos(th) * 1.24;
        const y = rad * Math.cos(ph) * 0.88;
        const z = rad * Math.sin(ph) * Math.sin(th) * 0.96;
        pushGlow(x, y, z, col, R * (0.11 + rng() * 0.09), 0.11 + rng() * 0.11);
      }
    }
    // Inner blue-white synchrotron mist energized by Crab Pulsar
    for (let i = 0; i < 360; i += 1) {
      const rad = Math.pow(rng(), 0.72) * R * 0.66;
      const th = rng() * Math.PI * 2;
      const ph = Math.acos(2 * rng() - 1);
      pushGlow(
        rad * Math.sin(ph) * Math.cos(th) * 1.18,
        rad * Math.cos(ph) * 0.84,
        rad * Math.sin(ph) * Math.sin(th),
        COL_REFLECT,
        R * (0.22 + rng() * 0.16),
        0.07 + rng() * 0.06
      );
    }
  } else {
    // === ORION NEBULA (M42) & CARINA NEBULA (Cosmic Cliffs): 3D Sculpted Ionized Cavity + Dark Dust Cliffs ===
    const isCarina = obj.id === "carina-nebula";
    const cloudCount = 1350;
    for (let i = 0; i < cloudCount; i += 1) {
      const lobe = i % 5;
      const lobeAng = (lobe / 5) * Math.PI * 2 + 0.4;
      const lcx = Math.cos(lobeAng) * R * 0.34;
      const lcy = (lobe % 2 === 0 ? 1 : -1) * R * 0.22;
      const lcz = Math.sin(lobeAng) * R * 0.34;

      const rad = Math.pow(rng(), 0.75) * R * 0.76;
      const th = rng() * Math.PI * 2;
      const ph = Math.acos(2 * rng() - 1);
      const x = lcx + rad * Math.sin(ph) * Math.cos(th);
      const y = lcy + rad * Math.cos(ph) * 0.78;
      const z = lcz + rad * Math.sin(ph) * Math.sin(th);

      if (rng() < 0.24) {
        const s = 0.04 + rng() * 0.04;
        pushDark(x, y - R * 0.14, z, [s * 1.3, s * 0.75, s * 0.55], R * (0.18 + rng() * 0.16), 0.48 + rng() * 0.28);
      } else {
        const roll = rng();
        const col = isCarina
          ? roll < 0.42
            ? COL_SII
            : roll < 0.72
              ? COL_HALPHA
              : COL_OIII
          : roll < 0.46
            ? COL_HALPHA
            : roll < 0.74
              ? COL_REFLECT
              : COL_OIII;
        pushGlow(x, y, z, col, R * (0.20 + rng() * 0.18), 0.08 + rng() * 0.085);
      }
    }
  }

  if (darkPos.length > 0) {
    const darkCloud = createVolumetricCloudPoints(
      new Float32Array(darkPos),
      new Float32Array(darkCol),
      new Float32Array(darkSize),
      new Float32Array(darkAlpha),
      puffTex,
      THREE.NormalBlending,
      80.0
    );
    darkCloud.renderOrder = 2;
    group.add(darkCloud);
  }

  if (glowPos.length > 0) {
    const glowCloud = createVolumetricCloudPoints(
      new Float32Array(glowPos),
      new Float32Array(glowCol),
      new Float32Array(glowSize),
      new Float32Array(glowAlpha),
      puffTex,
      THREE.AdditiveBlending,
      86.0
    );
    glowCloud.renderOrder = 3;
    group.add(glowCloud);
  }

  // Embedded 3D newborn O/B cluster stars inside the nebula (Planck blackbody colored!)
  const starCount = 150;
  const sPos = new Float32Array(starCount * 3);
  const sCol = new Float32Array(starCount * 3);
  const sSize = new Float32Array(starCount);
  for (let i = 0; i < starCount; i += 1) {
    const r = Math.pow(rng(), 0.75) * R * 0.88;
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    sPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    sPos[i * 3 + 1] = r * Math.cos(ph) * 0.85;
    sPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    const starK = rng() < 0.72 ? 10500 + rng() * 14000 : 4800 + rng() * 2600;
    const rgb = blackbodyKelvinToSRGB(starK);
    const lum = 0.45 + rng() * 0.55;
    sCol[i * 3] = rgb[0] * lum;
    sCol[i * 3 + 1] = rgb[1] * lum;
    sCol[i * 3 + 2] = rgb[2] * lum;
    sSize[i] = 1.6 + Math.pow(rng(), 1.8) * 2.8;
  }
  group.add(createStarCloudPoints(sPos, sCol, sSize, circularStarTex, 0.92));

  const hitSphere = new THREE.Mesh(
    new THREE.SphereGeometry(R * 0.96, 16, 12),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    })
  );
  hitSphere.userData = { id: obj.id, objectId: obj.id, kind: "nebula" };
  group.add(hitSphere);

  return { group, hitSphere };
}

/**
 * 6. NASA / JPL-CALTECH ACCURATE, HOST-STAR-LIT MULTI-LAYER EXOPLANETS
 * - Layer 1: High-detail 3D seamless GLSL planetary surface with analytic heightfield micro-normals,
 *   ocean specular glints vs matte rock roughness, ice tectonic ridges, and supersonic banded vortices
 *   (with 30 deg eastward-shifted thermal hotspot on HD 189733b!).
 * - Layer 2: Separate softly drifting 3D cloud shell on cloudy worlds.
 * - Layer 3: Physically lit Rayleigh/Mie Fresnel atmosphere limb gated strictly to the sunlit crescent.
 * - Lit strictly by real host star direction (uStarWorldPos) and host star Planck blackbody spectrum (uStarColor)!
 */
const EXOPLANET_PRESETS = {
  "proxima-b": {
    typeId: 0, // Tidally locked rocky highlands + dark terminator seas
    seed: 11.4,
    oceanCol: [0.06, 0.09, 0.13],
    landLow: [0.34, 0.19, 0.13],
    landHigh: [0.56, 0.34, 0.22],
    iceCol: [0.76, 0.72, 0.68],
    seaLevel: 0.45,
    iceLat: 0.76,
    bumpStrength: 2.6,
    hasClouds: true,
    cloudDensity: 0.36,
    cloudCol: [0.92, 0.84, 0.78],
    atmoCol: [0.82, 0.48, 0.28],
    atmoStrength: 0.52,
  },
  "volcanic-rock": {
    typeId: 1, // TRAPPIST-1b: scorched dark basalt & cratered iron-grey crust with subtle warm rift glow
    seed: 23.7,
    oceanCol: [0.09, 0.08, 0.08],
    landLow: [0.16, 0.14, 0.14],
    landHigh: [0.34, 0.29, 0.26],
    iceCol: [0.46, 0.38, 0.33],
    seaLevel: 0.0,
    iceLat: 1.5,
    bumpStrength: 3.4,
    hasClouds: false,
    cloudDensity: 0.0,
    cloudCol: [0.8, 0.7, 0.6],
    atmoCol: [0.68, 0.36, 0.18],
    atmoStrength: 0.18,
  },
  "arid-ochre": {
    typeId: 2, // TRAPPIST-1c: dusty slate-ochre weathered crust + thin hazy veil
    seed: 31.2,
    oceanCol: [0.22, 0.18, 0.15],
    landLow: [0.36, 0.30, 0.24],
    landHigh: [0.58, 0.48, 0.37],
    iceCol: [0.70, 0.64, 0.56],
    seaLevel: 0.0,
    iceLat: 1.5,
    bumpStrength: 2.9,
    hasClouds: false,
    cloudDensity: 0.0,
    cloudCol: [0.85, 0.78, 0.70],
    atmoCol: [0.78, 0.58, 0.40],
    atmoStrength: 0.34,
  },
  "temperate-dusk": {
    typeId: 0, // TRAPPIST-1d: dusty-rust continents + muted dark-slate seas + high wisps
    seed: 44.8,
    oceanCol: [0.07, 0.11, 0.16],
    landLow: [0.42, 0.27, 0.19],
    landHigh: [0.62, 0.43, 0.30],
    iceCol: [0.80, 0.78, 0.76],
    seaLevel: 0.48,
    iceLat: 0.78,
    bumpStrength: 2.4,
    hasClouds: true,
    cloudDensity: 0.34,
    cloudCol: [0.92, 0.88, 0.84],
    atmoCol: [0.64, 0.72, 0.84],
    atmoStrength: 0.46,
  },
  "ocean-world": {
    typeId: 0, // TRAPPIST-1e: NASA/JPL Earth-like HZ world - deep navy-slate seas, ochre-slate continents, crisp clouds, pale-blue Rayleigh rim
    seed: 57.1,
    oceanCol: [0.04, 0.10, 0.20],
    landLow: [0.28, 0.27, 0.22],
    landHigh: [0.52, 0.43, 0.34],
    iceCol: [0.86, 0.89, 0.92],
    seaLevel: 0.53,
    iceLat: 0.72,
    bumpStrength: 2.2,
    hasClouds: true,
    cloudDensity: 0.52,
    cloudCol: [0.96, 0.97, 0.99],
    atmoCol: [0.46, 0.74, 0.98],
    atmoStrength: 0.64,
  },
  "trappist-1f": {
    typeId: 3, // TRAPPIST-1f: dark oceans transitioning into expansive fractured polar/nightside water-ice sheets
    seed: 68.5,
    oceanCol: [0.04, 0.09, 0.17],
    landLow: [0.26, 0.30, 0.34],
    landHigh: [0.76, 0.82, 0.88],
    iceCol: [0.84, 0.89, 0.94],
    seaLevel: 0.56,
    iceLat: 0.44,
    bumpStrength: 2.5,
    hasClouds: true,
    cloudDensity: 0.46,
    cloudCol: [0.94, 0.96, 0.99],
    atmoCol: [0.54, 0.78, 0.96],
    atmoStrength: 0.56,
  },
  "trappist-1g": {
    typeId: 3, // TRAPPIST-1g: largest TRAPPIST world - cool teal-slate seas & broad icy shelves + soft clouds
    seed: 79.3,
    oceanCol: [0.06, 0.13, 0.20],
    landLow: [0.34, 0.40, 0.45],
    landHigh: [0.78, 0.84, 0.90],
    iceCol: [0.86, 0.91, 0.95],
    seaLevel: 0.52,
    iceLat: 0.38,
    bumpStrength: 2.4,
    hasClouds: true,
    cloudDensity: 0.54,
    cloudCol: [0.94, 0.96, 0.98],
    atmoCol: [0.56, 0.78, 0.94],
    atmoStrength: 0.58,
  },
  "frozen-ice": {
    typeId: 4, // TRAPPIST-1h: pale grey-white fractured snowball water-ice crust with crisp tectonic ridges
    seed: 91.6,
    oceanCol: [0.46, 0.52, 0.58],
    landLow: [0.64, 0.69, 0.74],
    landHigh: [0.84, 0.88, 0.92],
    iceCol: [0.90, 0.93, 0.96],
    seaLevel: 0.0,
    iceLat: 0.0,
    bumpStrength: 3.3,
    hasClouds: false,
    cloudDensity: 0.0,
    cloudCol: [0.9, 0.92, 0.95],
    atmoCol: [0.68, 0.80, 0.92],
    atmoStrength: 0.24,
  },
  "kepler-186f": {
    typeId: 0, // NASA Ames/JPL: rusty-ochre continents, dark slate oceans, frosty polar caps, red-dwarf light
    seed: 108.4,
    oceanCol: [0.05, 0.09, 0.16],
    landLow: [0.40, 0.21, 0.14],
    landHigh: [0.60, 0.36, 0.23],
    iceCol: [0.84, 0.85, 0.87],
    seaLevel: 0.50,
    iceLat: 0.64,
    bumpStrength: 2.5,
    hasClouds: true,
    cloudDensity: 0.40,
    cloudCol: [0.94, 0.90, 0.86],
    atmoCol: [0.66, 0.76, 0.88],
    atmoStrength: 0.52,
  },
  "cobalt-hot-jupiter": {
    typeId: 5, // Official NASA/ESA Hubble HD 189733b: deep cobalt/azure banded Hot Jupiter + 30 deg eastward thermal hotspot
    seed: 137.9,
    oceanCol: [0.04, 0.14, 0.42],
    landLow: [0.09, 0.28, 0.68],
    landHigh: [0.28, 0.52, 0.86],
    iceCol: [0.58, 0.76, 0.96],
    seaLevel: 0.0,
    iceLat: 1.5,
    bumpStrength: 0.0,
    hasClouds: false,
    cloudDensity: 0.0,
    cloudCol: [0.6, 0.8, 1.0],
    atmoCol: [0.22, 0.52, 1.0],
    atmoStrength: 0.86,
  },
  "hot-jupiter-amber": {
    typeId: 5, // Scorching silicate/alkali cloud Hot Jupiter (warm bronze/amber bands + dayside thermal glow)
    seed: 151.3,
    oceanCol: [0.18, 0.09, 0.05],
    landLow: [0.46, 0.25, 0.14],
    landHigh: [0.72, 0.48, 0.28],
    iceCol: [0.84, 0.68, 0.52],
    seaLevel: 0.0,
    iceLat: 1.5,
    bumpStrength: 0.0,
    hasClouds: false,
    cloudDensity: 0.0,
    cloudCol: [0.9, 0.75, 0.6],
    atmoCol: [0.86, 0.52, 0.26],
    atmoStrength: 0.74,
  },
  "gas-giant": {
    typeId: 5, // Temperate / Cold Jupiter-Saturn banded ammonia-cloud Gas Giant
    seed: 164.7,
    oceanCol: [0.28, 0.20, 0.14],
    landLow: [0.58, 0.45, 0.33],
    landHigh: [0.78, 0.68, 0.54],
    iceCol: [0.66, 0.62, 0.56],
    seaLevel: 0.0,
    iceLat: 1.5,
    bumpStrength: 0.0,
    hasClouds: false,
    cloudDensity: 0.0,
    cloudCol: [0.88, 0.82, 0.72],
    atmoCol: [0.76, 0.68, 0.54],
    atmoStrength: 0.48,
    hasRings: true,
  },
  "ice-giant": {
    typeId: 5, // Neptune/Uranus methane-haze banded Ice Giant
    seed: 179.4,
    oceanCol: [0.08, 0.22, 0.38],
    landLow: [0.18, 0.42, 0.58],
    landHigh: [0.44, 0.68, 0.78],
    iceCol: [0.72, 0.86, 0.92],
    seaLevel: 0.0,
    iceLat: 1.5,
    bumpStrength: 0.0,
    hasClouds: false,
    cloudDensity: 0.0,
    cloudCol: [0.78, 0.9, 0.96],
    atmoCol: [0.36, 0.72, 0.92],
    atmoStrength: 0.62,
  },
  "sub-neptune": {
    typeId: 5, // H2/He-rich Mini-Neptune / Hycean hazy world
    seed: 193.8,
    oceanCol: [0.12, 0.20, 0.30],
    landLow: [0.28, 0.40, 0.52],
    landHigh: [0.56, 0.64, 0.72],
    iceCol: [0.76, 0.82, 0.88],
    seaLevel: 0.0,
    iceLat: 1.5,
    bumpStrength: 0.0,
    hasClouds: false,
    cloudDensity: 0.0,
    cloudCol: [0.82, 0.88, 0.94],
    atmoCol: [0.48, 0.70, 0.88],
    atmoStrength: 0.58,
  },
};

export function createExoplanetObject(obj, hostStarObj = null) {
  const group = new THREE.Group();
  const preset =
    EXOPLANET_PRESETS[obj.planetStyle] || EXOPLANET_PRESETS["proxima-b"];

  // Deterministic per-planet seed offset so sibling planets in the same system look distinct!
  let idHash = 0;
  const idStr = String(obj.id || obj.name || "p");
  for (let i = 0; i < idStr.length; i += 1) {
    idHash = (idHash * 31 + idStr.charCodeAt(i)) % 997;
  }
  const uniqueSeed = preset.seed + (idHash % 97) * 0.73;

  const hostTempK = hostStarObj?.starTempK || 5778;
  // Blend slight natural human white-balance adaptation with true host Planck blackbody color
  // so red-dwarf-lit worlds look deeply warm amber-lit without crushing blue channels to zero
  const rawStarLin = blackbodyKelvinToLinearRGB(hostTempK);
  const adaptedStar = new THREE.Color(
    THREE.MathUtils.lerp(rawStarLin[0], 1.0, 0.18),
    THREE.MathUtils.lerp(rawStarLin[1], 0.96, 0.18),
    THREE.MathUtils.lerp(rawStarLin[2], 0.92, 0.18)
  );
  const hostWorldInit = hostStarObj?.scenePos
    ? new THREE.Vector3(...hostStarObj.scenePos)
    : new THREE.Vector3(0, 0, 0);

  const surfaceMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uStarWorldPos: { value: hostWorldInit.clone() },
      uStarColor: { value: adaptedStar },
      uTypeId: { value: preset.typeId },
      uSeed: { value: uniqueSeed },
      uOceanCol: { value: new THREE.Color(...preset.oceanCol) },
      uLandLow: { value: new THREE.Color(...preset.landLow) },
      uLandHigh: { value: new THREE.Color(...preset.landHigh) },
      uIceCol: { value: new THREE.Color(...preset.iceCol) },
      uSeaLevel: { value: preset.seaLevel },
      uIceLat: { value: preset.iceLat },
      uBumpStrength: { value: preset.bumpStrength },
    },
    vertexShader: `
      varying vec3 vLocalDir;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalT1;
      varying vec3 vLocalT2;
      varying vec3 vWorldT1;
      varying vec3 vWorldT2;
      void main() {
        vec3 p = normalize(position);
        vLocalDir = p;
        vec3 upRef = abs(p.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
        vec3 t1 = normalize(cross(upRef, p));
        vec3 t2 = normalize(cross(p, t1));
        vLocalT1 = t1;
        vLocalT2 = t2;
        mat3 m3 = mat3(modelMatrix);
        vWorldNormal = normalize(m3 * normal);
        vWorldT1 = normalize(m3 * t1);
        vWorldT2 = normalize(m3 * t2);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uStarWorldPos;
      uniform vec3 uStarColor;
      uniform int uTypeId;
      uniform float uSeed;
      uniform vec3 uOceanCol;
      uniform vec3 uLandLow;
      uniform vec3 uLandHigh;
      uniform vec3 uIceCol;
      uniform float uSeaLevel;
      uniform float uIceLat;
      uniform float uBumpStrength;

      varying vec3 vLocalDir;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vLocalT1;
      varying vec3 vLocalT2;
      varying vec3 vWorldT1;
      varying vec3 vWorldT2;

      ${NOISE_3D_GLSL}

      float evalHeight(vec3 p) {
        vec3 sp = p * 2.6 + vec3(uSeed, uSeed * 0.37, -uSeed * 0.61);
        if (uTypeId == 4) {
          // Fractured water-ice crust with crisp tectonic lineae ridges (TRAPPIST-1h)
          float base = fbm3(sp * 1.15);
          float cracks = ridgedFbm3(sp * 3.1);
          return base * 0.45 + cracks * 0.55;
        }
        if (uTypeId == 1 || uTypeId == 2) {
          // Cratered rocky basalt / arid highland crust (TRAPPIST-1b / 1c)
          float cont = fbm3(sp * 1.35);
          float ridge = ridgedFbm3(sp * 2.8);
          float micro = noise3(sp * 8.5);
          return cont * 0.5 + ridge * 0.38 + micro * 0.12;
        }
        // Terrestrial continents + mountain chains
        float cont = fbm3(sp * 1.12);
        float mtn = ridgedFbm3(sp * 2.65);
        return cont * 0.72 + mtn * 0.28;
      }

      void main() {
        vec3 p = normalize(vLocalDir);
        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uStarWorldPos - vWorldPos);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // === HD 189733b: Official NASA/ESA Hubble Deep Cobalt Banded Hot Jupiter ===
        if (uTypeId == 5) {
          float lat = p.y;
          float lon = atan(p.z, p.x);
          // Supersonic equatorial zonal wind jets warped by swirling turbulent eddies
          vec3 eddyP = p * 3.4 + vec3(uTime * 0.025, 0.0, -uTime * 0.018) + vec3(uSeed);
          float warp1 = fbm3(eddyP) * 2.0 - 1.0;
          float warp2 = fbm3(eddyP * 2.3 + vec3(warp1 * 1.4, warp1 * 0.6, -warp1)) * 2.0 - 1.0;

          float bandCoord = lat * 13.5 + warp1 * 1.85 + warp2 * 0.75;
          float bands = 0.5 + 0.5 * sin(bandCoord);
          float fineStreaks = 0.5 + 0.5 * sin(bandCoord * 2.8 + warp2 * 3.2);

          // Swirling oval storm vortices along mid-latitudes
          float storm = smoothstep(0.68, 0.92, fbm3(vec3(lon * 2.4 + uTime * 0.03, lat * 6.5, uSeed * 0.2)));

          vec3 col = mix(uOceanCol, uLandLow, smoothstep(0.15, 0.85, bands));
          col = mix(col, uLandHigh, fineStreaks * 0.46 + storm * 0.38);
          col = mix(col, uIceCol, smoothstep(0.62, 0.98, abs(lat)) * 0.32);

          float ndl = dot(N, L);
          float diff = smoothstep(-0.14, 0.95, ndl);

          // Real Spitzer phase-curve physics: ~30 deg eastward-shifted thermal dayside hotspot!
          float c30 = 0.8660254;
          float s30 = 0.5;
          vec3 shiftedL = normalize(vec3(L.x * c30 - L.z * s30, L.y, L.x * s30 + L.z * c30));
          float hotspot = pow(max(0.0, dot(N, shiftedL)), 3.2);
          // Subtle silicate thermal glow in warm deep amber/cobalt along super-heated dayside
          vec3 thermalGlow = vec3(0.42, 0.16, 0.06) * hotspot * (0.28 + 0.22 * (1.0 - bands));

          float fres = pow(1.0 - max(0.0, dot(N, V)), 3.4);
          vec3 rayleighRim = vec3(0.18, 0.46, 0.98) * fres * smoothstep(-0.22, 0.65, ndl) * 0.72;

          vec3 lit = col * (uStarColor * (0.025 + diff * 1.38)) + thermalGlow + rayleighRim;
          gl_FragColor = vec4(lit, 1.0);
          return;
        }

        // === ROCKY, OCEAN & ICY EXOPLANETS ===
        float h = evalHeight(p);
        float isOcean = (uSeaLevel > 0.01 && h < uSeaLevel) ? 1.0 : 0.0;

        // Analytic tangent-space micro-relief normal perturbation for crisp terrain & ice ridges across terminator
        vec3 perturbedN = N;
        if (isOcean < 0.5 && uBumpStrength > 0.01) {
          float eps = 0.012;
          vec3 lt1 = normalize(vLocalT1);
          vec3 lt2 = normalize(vLocalT2);
          float hx = evalHeight(normalize(p + lt1 * eps)) - h;
          float hy = evalHeight(normalize(p + lt2 * eps)) - h;
          vec3 wt1 = normalize(vWorldT1);
          vec3 wt2 = normalize(vWorldT2);
          perturbedN = normalize(N - (wt1 * hx + wt2 * hy) * (uBumpStrength * 11.0));
        }

        float ndl = dot(perturbedN, L);
        float macroNdl = dot(N, L);
        float diff = max(0.0, ndl) * smoothstep(-0.12, 0.18, macroNdl);

        vec3 albedo;
        float specMask = 0.0;

        if (isOcean > 0.5) {
          float depth = clamp((uSeaLevel - h) / max(0.01, uSeaLevel), 0.0, 1.0);
          albedo = mix(uOceanCol * 1.45, uOceanCol * 0.72, depth);
          specMask = 1.0;
        } else {
          float elev = clamp((h - uSeaLevel) / max(0.01, 1.0 - uSeaLevel), 0.0, 1.0);
          albedo = mix(uLandLow, uLandHigh, smoothstep(0.08, 0.85, elev));
          if (uTypeId == 4) {
            // Crisp dark tectonic lineae fissures cutting through bright water-ice crust (TRAPPIST-1h)
            float fissures = smoothstep(0.56, 0.78, ridgedFbm3(p * 6.5 + vec3(uSeed)));
            albedo = mix(albedo, uOceanCol * 0.78, fissures * 0.55);
          }
        }

        // Polar & cool-hemisphere ice sheet coverage (TRAPPIST-1e, 1f, 1g, Kepler-186f, Proxima b)
        float iceNoise = fbm3(p * 4.2 + vec3(uSeed * 0.5)) * 0.16;
        float polarMask = smoothstep(uIceLat - 0.1, uIceLat + 0.12, abs(p.y) + iceNoise);
        if (uTypeId == 3) {
          // Tidally-influenced cool nightside/limb ice sheet transition on TRAPPIST-1f & 1g
          float coldHemisphere = smoothstep(0.32, -0.35, macroNdl + iceNoise * 1.6);
          polarMask = max(polarMask, coldHemisphere * 0.88);
        }
        albedo = mix(albedo, uIceCol, polarMask);
        specMask *= (1.0 - polarMask);

        // Specular host-star glint strictly on liquid oceans (matte rock stays rough)
        vec3 H = normalize(L + V);
        float spec = specMask * pow(max(0.0, dot(N, H)), 72.0) * smoothstep(-0.02, 0.2, macroNdl) * 0.65;

        // Subtle dayside molten rift glow strictly on scorched innermost basalt world TRAPPIST-1b
        vec3 volcanicEmit = vec3(0.0);
        if (uTypeId == 1) {
          float rift = smoothstep(0.76, 0.90, ridgedFbm3(p * 7.0 + vec3(uSeed)));
          float daysideHeat = smoothstep(0.1, 0.85, macroNdl);
          volcanicEmit = vec3(0.85, 0.24, 0.04) * rift * daysideHeat * 0.42;
        }

        vec3 lit = albedo * (uStarColor * (0.018 + diff * 1.45)) + uStarColor * spec + volcanicEmit;
        gl_FragColor = vec4(lit, 1.0);
      }
    `,
    toneMapped: true,
  });

  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(obj.sceneRadius, 64, 48),
    surfaceMat
  );
  sphere.userData = { id: obj.id, objectId: obj.id, kind: "exoplanet" };
  group.add(sphere);

  const animatedMaterials = [surfaceMat];

  // Layer 2: Separate softly drifting 3D cloud deck (lit strictly by host star!)
  if (preset.hasClouds) {
    const cloudMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uStarWorldPos: { value: hostWorldInit.clone() },
        uStarColor: { value: adaptedStar },
        uCloudCol: { value: new THREE.Color(...preset.cloudCol) },
        uCloudDensity: { value: preset.cloudDensity },
        uSeed: { value: preset.seed + 19.3 },
      },
      vertexShader: `
        varying vec3 vLocalDir;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        void main() {
          vLocalDir = normalize(position);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uStarWorldPos;
        uniform vec3 uStarColor;
        uniform vec3 uCloudCol;
        uniform float uCloudDensity;
        uniform float uSeed;
        varying vec3 vLocalDir;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;

        ${NOISE_3D_GLSL}

        void main() {
          vec3 p = normalize(vLocalDir);
          // Subtle zonal shear + slow atmospheric cloud drift
          float angle = uTime * 0.018;
          float ca = cos(angle);
          float sa = sin(angle);
          vec3 rp = vec3(p.x * ca - p.z * sa, p.y, p.x * sa + p.z * ca);
          vec3 q = vec3(rp.x * 2.8, rp.y * 4.4, rp.z * 2.8) + vec3(uSeed);
          float warp = fbm3(q * 0.9) * 1.4;
          float n = fbm3(q + vec3(warp, -warp * 0.4, warp * 0.7));
          float alpha = smoothstep(1.0 - uCloudDensity * 0.92, 0.88, n) * 0.82;
          if (alpha < 0.01) discard;

          vec3 N = normalize(vWorldNormal);
          vec3 L = normalize(uStarWorldPos - vWorldPos);
          float diff = smoothstep(-0.14, 0.82, dot(N, L));
          vec3 col = uCloudCol * uStarColor * (0.015 + diff * 1.25);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      toneMapped: true,
    });

    const cloudSphere = new THREE.Mesh(
      new THREE.SphereGeometry(obj.sceneRadius * 1.015, 48, 36),
      cloudMat
    );
    group.add(cloudSphere);
    animatedMaterials.push(cloudMat);
  }

  // Layer 3: Physically lit Rayleigh / Mie Fresnel atmosphere rim (sunlit crescent only!)
  if (preset.atmoStrength > 0.05) {
    const atmoMat = new THREE.ShaderMaterial({
      uniforms: {
        uStarWorldPos: { value: hostWorldInit.clone() },
        uStarColor: { value: adaptedStar },
        uAtmoCol: { value: new THREE.Color(...preset.atmoCol) },
        uStrength: { value: preset.atmoStrength },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uStarWorldPos;
        uniform vec3 uStarColor;
        uniform vec3 uAtmoCol;
        uniform float uStrength;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        void main() {
          // BackSide atmosphere shell: behind solid planet is depth-occluded; right outside limb |dot(N,V)| ~= 0.32 -> brightest, fading to 0.0 at outer edge (|dot(N,V)| = 0)
          vec3 N = normalize(vWorldNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uStarWorldPos - vWorldPos);
          float edgeFade = clamp(abs(dot(N, V)) / 0.34, 0.0, 1.0);
          float rim = pow(edgeFade, 2.2);
          // Strictly lit on sunlit limb & twilight crescent (dark on deep night side!)
          float sunlit = smoothstep(-0.32, 0.58, dot(N, L));
          vec3 col = uAtmoCol * mix(vec3(1.0), uStarColor, 0.45);
          gl_FragColor = vec4(col, rim * sunlit * uStrength);
        }
      `,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: true,
    });
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(obj.sceneRadius * 1.055, 44, 32),
      atmoMat
    );
    group.add(atmo);
    animatedMaterials.push(atmoMat);
  }

  // Optional delicate icy/dusty ring system on cool outer Gas Giants (Saturn-like visual depth)
  if (preset.hasRings && (idHash % 3 === 0)) {
    const ringGeo = new THREE.RingGeometry(
      obj.sceneRadius * 1.35,
      obj.sceneRadius * 2.25,
      72,
      1
    );
    const ringMat = new THREE.ShaderMaterial({
      uniforms: {
        uInner: { value: obj.sceneRadius * 1.35 },
        uOuter: { value: obj.sceneRadius * 2.25 },
        uStarColor: { value: adaptedStar },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uInner;
        uniform float uOuter;
        uniform vec3 uStarColor;
        varying vec3 vPos;
        void main() {
          float r = length(vPos.xy);
          float t = clamp((r - uInner) / max(0.001, uOuter - uInner), 0.0, 1.0);
          float bands = 0.55 + 0.45 * sin(t * 42.0) * cos(t * 17.0);
          float gap = smoothstep(0.03, 0.08, abs(t - 0.56));
          float edge = smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.85, t);
          float a = edge * gap * (0.18 + 0.34 * bands);
          if (a < 0.01) discard;
          vec3 col = mix(vec3(0.55, 0.47, 0.38), vec3(0.84, 0.78, 0.68), bands) * uStarColor;
          gl_FragColor = vec4(col, a);
        }
      `,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      toneMapped: true,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI * 0.5 - 0.32;
    ringMesh.rotation.y = 0.25;
    group.add(ringMesh);
  }

  const hitSphere = new THREE.Mesh(
    new THREE.SphereGeometry(Math.max(obj.sceneRadius * 2.2, 2.0), 16, 12),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    })
  );
  hitSphere.userData = { id: obj.id, objectId: obj.id, kind: "exoplanet" };
  group.add(hitSphere);

  return { group, mesh: sphere, hitSphere, materials: animatedMaterials };
}

/**
 * 7. FAINT DISTANT COSMIC WEB / LOCAL SUPERCLUSTER FILAMENTS (Visible on wide Overview)
 */
export function createCosmicWebObject(circularStarTex) {
  const group = new THREE.Group();
  const rng = createRng(990011);

  const nodes = [];
  for (let i = 0; i < 34; i += 1) {
    const r = 3800 + rng() * 6800;
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    nodes.push(
      new THREE.Vector3(
        r * Math.sin(ph) * Math.cos(th),
        r * Math.cos(ph) * 0.65,
        r * Math.sin(ph) * Math.sin(th)
      )
    );
  }

  const strandPoints = [];
  const lineSegments = [];
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const dist = nodes[i].distanceTo(nodes[j]);
      if (dist < 4600) {
        lineSegments.push(nodes[i].x, nodes[i].y, nodes[i].z, nodes[j].x, nodes[j].y, nodes[j].z);
        const count = 26;
        for (let k = 0; k < count; k += 1) {
          const t = k / count + (rng() - 0.5) * 0.04;
          const px = THREE.MathUtils.lerp(nodes[i].x, nodes[j].x, t) + (rng() - 0.5) * 260;
          const py = THREE.MathUtils.lerp(nodes[i].y, nodes[j].y, t) + (rng() - 0.5) * 220;
          const pz = THREE.MathUtils.lerp(nodes[i].z, nodes[j].z, t) + (rng() - 0.5) * 260;
          strandPoints.push(px, py, pz);
        }
      }
    }
  }

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(lineSegments, 3));
  const lineMat = new THREE.LineBasicMaterial({
    color: "#94a3b8",
    transparent: true,
    opacity: 0.032,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  group.add(new THREE.LineSegments(lineGeo, lineMat));

  const ptGeo = new THREE.BufferGeometry();
  ptGeo.setAttribute("position", new THREE.Float32BufferAttribute(strandPoints, 3));
  const ptMat = new THREE.PointsMaterial({
    map: circularStarTex,
    color: "#cbd5e1",
    size: 2.4,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  group.add(new THREE.Points(ptGeo, ptMat));
  group.userData = { lineMat, ptMat };

  return group;
}

/**
 * 8. REAL MILKY WAY SKYBOX + 3D PARALLAX CIRCULAR FOREGROUND STARS (ZERO SQUARE PIXELS)
 */
export function createOuterSpaceBackdrop(milkyWayTex, circularStarTex) {
  const group = new THREE.Group();
  milkyWayTex.colorSpace = THREE.SRGBColorSpace;

  const skySphere = new THREE.Mesh(
    new THREE.SphereGeometry(75000, 64, 40),
    new THREE.MeshBasicMaterial({
      map: milkyWayTex,
      side: THREE.BackSide,
      depthWrite: false,
      color: new THREE.Color("#6e7c96"), // Restrained dark-sky calibration so space stays deep crisp black
    })
  );
  skySphere.rotation.set(52 * DEG2RAD, 22 * DEG2RAD, 14 * DEG2RAD);
  group.add(skySphere);

  const rng = createRng(77123);
  const count = 2000;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const r = 60000 + rng() * 8000;
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph);
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    const starK = 3800 + Math.pow(rng(), 1.8) * 14000;
    const rgb = blackbodyKelvinToSRGB(starK);
    const lum = 0.25 + Math.pow(rng(), 2.4) * 0.65;
    col[i * 3] = rgb[0] * lum;
    col[i * 3 + 1] = rgb[1] * lum;
    col[i * 3 + 2] = rgb[2] * lum;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  group.add(
    new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        map: circularStarTex,
        size: 2.4,
        sizeAttenuation: false,
        vertexColors: true,
        transparent: true,
        opacity: 0.66,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
  );

  return group;
}

/**
 * 9. PHYSICS-CALCULATED HABITABLE ZONE ("GREEN BELT") ANNULAR RING
 * Delicate, scientific emerald orbital band:
 *  - Soft peak opacity 0.13 inside conservative HZ [rInCons, rOutCons], fading smoothly to 0.0 at optimistic edges
 *  - Ultra-thin emerald hairline boundary rings (opacity 0.28) marking inner & outer optimistic boundaries
 *  - NormalBlending, depthWrite: false, depthTest: true, renderOrder: 1 -> never overwrites planets or stars
 */
export function createHabitableZoneRing(rInOpt, rInCons, rOutCons, rOutOpt) {
  const safeIn = Math.max(4.5, rInOpt);
  const safeOut = Math.max(safeIn + 2.5, rOutOpt);
  const group = new THREE.Group();

  const geo = new THREE.RingGeometry(safeIn, safeOut, 128, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uInOpt: { value: safeIn },
      uInCons: { value: Math.max(safeIn, Math.min(safeOut, rInCons)) },
      uOutCons: { value: Math.max(safeIn, Math.min(safeOut, rOutCons)) },
      uOutOpt: { value: safeOut },
    },
    vertexShader: `
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uInOpt;
      uniform float uInCons;
      uniform float uOutCons;
      uniform float uOutOpt;
      varying vec3 vLocal;
      void main() {
        float r = length(vLocal.xy);
        float span = max(0.01, uOutOpt - uInOpt);

        // Smooth fade to 0.0 at inner & outer optimistic boundaries
        float optEnvelope = smoothstep(uInOpt, uInOpt + span * 0.22, r) * smoothstep(uOutOpt, uOutOpt - span * 0.22, r);
        float consCore = smoothstep(uInCons - span * 0.10, uInCons + span * 0.10, r) * smoothstep(uOutCons + span * 0.10, uOutCons - span * 0.10, r);

        vec3 optCol = vec3(0.08, 0.48, 0.34);
        vec3 consCol = vec3(0.14, 0.68, 0.46);
        vec3 col = mix(optCol, consCol, consCore);

        // Restrained scientific translucency: 0.045 optimistic wash -> 0.14 conservative core peak
        float alpha = optEnvelope * (0.045 + consCore * 0.095);
        if (alpha < 0.003) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    side: THREE.DoubleSide,
    transparent: true,
    blending: THREE.NormalBlending,
    depthWrite: false,
    depthTest: true,
    toneMapped: true,
  });

  const bandMesh = new THREE.Mesh(geo, mat);
  bandMesh.rotation.x = -Math.PI * 0.5;
  bandMesh.renderOrder = 1;
  group.add(bandMesh);

  // Ultra-thin subtle emerald hairline rings (opacity: 0.28) marking inner & outer optimistic HZ boundaries
  const buildBoundaryHairline = (rad) => {
    const pts = [];
    for (let i = 0; i <= 128; i += 1) {
      const a = (i / 128) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * rad, 0, -Math.sin(a) * rad));
    }
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const lineMat = new THREE.LineBasicMaterial({
      color: "#34d399",
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      depthTest: true,
    });
    const line = new THREE.Line(lineGeo, lineMat);
    line.renderOrder = 1;
    return line;
  };

  group.add(buildBoundaryHairline(safeIn));
  group.add(buildBoundaryHairline(safeOut));

  return group;
}

/**
 * 10. 60FPS GPU STARFIELD FOR ALL ~4,877 NASA EXOPLANET HOST STARS
 * Single THREE.Points draw call colored accurately via Planck blackbody RGB from each star's st_teff.
 */
export function createNasaHostStarfieldPoints(rawSystems, circularStarTex) {
  const count = rawSystems.length;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    const sys = rawSystems[i];
    positions[i * 3] = sys.p[0];
    positions[i * 3 + 1] = sys.p[1];
    positions[i * 3 + 2] = sys.p[2];

    const rgb = blackbodyKelvinToSRGB(sys.tk || 5500);
    const hasHz = sys.pl.some((p) => p.hz === 1);
    const isMulti = sys.pl.length >= 2;
    const lumBoost = hasHz ? 1.0 : isMulti ? 0.88 : 0.74;
    colors[i * 3] = rgb[0] * lumBoost;
    colors[i * 3 + 1] = rgb[1] * lumBoost;
    colors[i * 3 + 2] = rgb[2] * lumBoost;

    const logLum = Math.log10(Math.max(0.001, sys.sl || 1.0));
    const baseSz = 2.1 + Math.max(0, Math.min(2.6, (logLum + 2.5) * 0.45));
    sizes[i] = baseSz + (hasHz ? 1.15 : isMulti ? 0.55 : 0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: circularStarTex },
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      varying vec3 vColor;
      void main() {
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * (290.0 / max(32.0, -mv.z)), 1.6, 8.5);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec3 vColor;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        if (t.a < 0.015) discard;
        gl_FragColor = vec4(vColor * t.rgb, t.a * 0.92);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}
