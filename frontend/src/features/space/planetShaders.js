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
 * Local verified NASA / JPL / USGS / Solar System Scope equirectangular texture paths.
 */
export const SPACE_TEXTURE_URLS = {
  sun: "/textures/space/sun.jpg",
  mercury: "/textures/space/mercury.jpg",
  venus: "/textures/space/venus.jpg",
  earth_day: "/textures/space/earth_day.jpg",
  earth_night: "/textures/space/earth_night.jpg",
  earth_clouds: "/textures/space/earth_clouds.jpg",
  moon: "/textures/space/moon.jpg",
  mars: "/textures/space/mars.jpg",
  phobos: "/textures/space/phobos.jpg",
  deimos: "/textures/space/deimos.jpg",
  jupiter: "/textures/space/jupiter.jpg",
  io: "/textures/space/io.jpg",
  europa: "/textures/space/europa.jpg",
  ganymede: "/textures/space/ganymede.jpg",
  callisto: "/textures/space/callisto.jpg",
  saturn: "/textures/space/saturn.jpg",
  saturn_ring: "/textures/space/saturn_ring.png",
  titan: "/textures/space/titan.jpg",
  enceladus: "/textures/space/enceladus.jpg",
  mimas: "/textures/space/mimas.jpg",
  rhea: "/textures/space/rhea.jpg",
  iapetus: "/textures/space/iapetus.jpg",
  uranus: "/textures/space/uranus.jpg",
  neptune: "/textures/space/neptune.jpg",
  triton: "/textures/space/triton.jpg",
  ceres: "/textures/space/ceres.jpg",
  pluto: "/textures/space/pluto.jpg",
  charon: "/textures/space/charon.jpg",
  haumea: "/textures/space/haumea.jpg",
  makemake: "/textures/space/makemake.jpg",
  eris: "/textures/space/eris.jpg",
  milky_way: "/textures/space/milky_way.jpg",
};

/**
 * 1. REAL PHOTOGRAPHIC BOILING SUN PHOTOSPHERE GLSL SHADER
 * Slowly scrolls and blends two offset samples of real sun.jpg granulation/sunspots
 * with physical solar limb darkening (#fffbe6 incandescent core -> #ff6b1a fiery limb)
 * and HDR radiance (> 1.15) so ONLY the Sun triggers selective UnrealBloomPass.
 */
export function createPhotographicSunMaterial(sunTexture) {
  sunTexture.wrapS = THREE.RepeatWrapping;
  sunTexture.wrapT = THREE.RepeatWrapping;
  sunTexture.colorSpace = THREE.SRGBColorSpace;

  return new THREE.ShaderMaterial({
    uniforms: {
      uSunMap: { value: sunTexture },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uSunMap;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      void main() {
        // Dual counter-drifting samples of real solar photosphere texture for organic churning granulation
        vec2 uvA = vec2(vUv.x + uTime * 0.0045, vUv.y + sin(uTime * 0.12 + vUv.x * 6.2831) * 0.003);
        vec2 uvB = vec2(vUv.x - uTime * 0.0028 + 0.37, vUv.y * 1.04 + cos(uTime * 0.09 + vUv.y * 6.2831) * 0.003);
        vec3 texA = texture2D(uSunMap, uvA).rgb;
        vec3 texB = texture2D(uSunMap, uvB).rgb;
        vec3 rawPhoto = mix(texA, texB, 0.38);

        // Guard against unloaded black texture frame & clamp all pow() bases strictly > 0.0 to prevent ANGLE/D3D11 NaN black core!
        float texSignal = dot(rawPhoto, vec3(0.3333));
        vec3 fallbackPhoto = vec3(0.95, 0.78, 0.42);
        vec3 photo = mix(fallbackPhoto, max(rawPhoto, vec3(0.18, 0.09, 0.03)), smoothstep(0.01, 0.08, texSignal));

        float lum = clamp(dot(photo, vec3(0.299, 0.587, 0.114)), 0.001, 1.0);
        float mu = clamp(dot(normalize(vWorldNormal), normalize(vViewDir)), 0.001, 0.999);
        float invMu = max(0.001, 1.0 - mu);

        // Physical Eddington limb darkening: blinding incandescent #fffce8 white-gold core -> fiery #ff7b24 limb
        vec3 coreWhite = vec3(1.0, 0.988, 0.915);
        vec3 limbOrange = vec3(1.0, 0.48, 0.14);
        vec3 tint = mix(limbOrange, coreWhite, pow(mu, 0.52));

        float eddington = 1.0 - 0.56 * invMu;
        vec3 col = photo * tint * (1.18 + 0.72 * pow(lum, 1.25)) * eddington;

        // Smooth incandescent white-gold center boost + subtle chromospheric edge glow (zero NaN at mu=1!)
        float centerHot = pow(mu, 1.65) * (0.45 + 0.55 * smoothstep(0.22, 0.85, lum));
        float chromRim = pow(invMu, 3.0);
        col += coreWhite * centerHot * 0.68 + limbOrange * chromRim * 0.42;

        // Final finite clamp so bloom & ACES tone mapping stay silky incandescent white-gold
        col = clamp(col, vec3(0.08, 0.03, 0.01), vec3(3.2, 2.8, 2.2));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    toneMapped: false,
  });
}

export function createGlowSpriteTexture(
  innerColor,
  midColor,
  outerColor = "rgba(255, 165, 68, 0)"
) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 128);
  g.addColorStop(0.0, innerColor);
  g.addColorStop(0.22, midColor);
  g.addColorStop(0.55, "rgba(255, 168, 72, 0.12)");
  g.addColorStop(1.0, outerColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft circular radial-gradient pinpoint star texture (zero square WebGL pixels).
 */
export function createCircularStarTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const half = size * 0.5;
  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0.0, "rgba(255, 255, 255, 1.0)");
  g.addColorStop(0.22, "rgba(255, 255, 255, 0.86)");
  g.addColorStop(0.5, "rgba(255, 255, 255, 0.22)");
  g.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft radial solar corona halo with delicate plasma streamers + subtle photographic starburst spikes.
 */
export function createSolarCoronaTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const c = size * 0.5;

  // Smooth exponential plasma corona falloff (zero harsh circular edge!)
  const halo = ctx.createRadialGradient(c, c, 8, c, c, c);
  halo.addColorStop(0.0, "rgba(255, 252, 238, 0.96)");
  halo.addColorStop(0.16, "rgba(255, 224, 152, 0.62)");
  halo.addColorStop(0.36, "rgba(255, 168, 72, 0.22)");
  halo.addColorStop(0.62, "rgba(232, 118, 38, 0.06)");
  halo.addColorStop(0.84, "rgba(180, 76, 20, 0.015)");
  halo.addColorStop(1.0, "rgba(140, 50, 12, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // Subtle plasma corona streamers + restrained photographic diffraction spikes
  const rays = [
    { angle: 0.0, len: 0.95, w: 2.0, a: 0.45 },
    { angle: Math.PI * 0.5, len: 0.86, w: 1.8, a: 0.38 },
    { angle: Math.PI * 0.25, len: 0.54, w: 1.3, a: 0.22 },
    { angle: Math.PI * 0.75, len: 0.54, w: 1.3, a: 0.22 },
    { angle: 0.32, len: 0.68, w: 12.0, a: 0.07 },
    { angle: 2.18, len: 0.62, w: 14.0, a: 0.06 },
    { angle: 3.75, len: 0.65, w: 11.0, a: 0.06 },
  ];

  ctx.save();
  ctx.translate(c, c);
  for (const r of rays) {
    ctx.save();
    ctx.rotate(r.angle);
    const halfLen = c * r.len;
    const rg = ctx.createLinearGradient(-halfLen, 0, halfLen, 0);
    rg.addColorStop(0.0, "rgba(255, 198, 120, 0)");
    rg.addColorStop(0.34, `rgba(255, 228, 172, ${r.a * 0.38})`);
    rg.addColorStop(0.5, `rgba(255, 250, 232, ${r.a})`);
    rg.addColorStop(0.66, `rgba(255, 228, 172, ${r.a * 0.38})`);
    rg.addColorStop(1.0, "rgba(255, 198, 120, 0)");
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(-halfLen, 0);
    ctx.quadraticCurveTo(0, -r.w, halfLen, 0);
    ctx.quadraticCurveTo(0, r.w, -halfLen, 0);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSolarProminences(sunRadius) {
  const group = new THREE.Group();
  const rng = createRng(66109);
  const loopMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.45, 0.52, 0.14),
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

  for (let i = 0; i < 6; i += 1) {
    const arcRadius = sunRadius * (0.12 + rng() * 0.15);
    const tubeGeo = new THREE.TorusGeometry(
      arcRadius,
      sunRadius * 0.01,
      8,
      28,
      Math.PI
    );
    const mesh = new THREE.Mesh(tubeGeo, loopMat);
    const theta = rng() * Math.PI * 2;
    const phi = (rng() - 0.5) * 1.1;
    const nx = Math.cos(phi) * Math.cos(theta);
    const ny = Math.sin(phi);
    const nz = Math.cos(phi) * Math.sin(theta);
    mesh.position.set(
      nx * (sunRadius * 0.96),
      ny * (sunRadius * 0.96),
      nz * (sunRadius * 0.96)
    );
    mesh.lookAt(nx * sunRadius * 2, ny * sunRadius * 2, nz * sunRadius * 2);
    mesh.rotateX(Math.PI * 0.5);
    mesh.rotateZ(rng() * Math.PI);
    group.add(mesh);
  }
  return group;
}

/**
 * 2. REAL PHOTOGRAPHIC EARTH SURFACE SHADER
 * Blends real earth_day.jpg (with ocean specular glint) and earth_night.jpg city lights
 * cleanly across the sharp day/night terminator, plus a thin Rayleigh-blue horizon rim.
 */
export function createEarthSurfaceMaterial(dayMap, nightMap) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uDayMap: { value: dayMap },
      uNightMap: { value: nightMap },
      uSunPos: { value: new THREE.Vector3(0, 0, 0) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uDayMap;
      uniform sampler2D uNightMap;
      uniform vec3 uSunPos;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 dayCol = texture2D(uDayMap, vUv).rgb;
        vec3 nightLights = texture2D(uNightMap, vUv).rgb;

        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uSunPos - vWorldPos);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndotl = dot(N, L);

        // Crisp NASA-grade day/night terminator
        float dayBlend = smoothstep(-0.1, 0.16, ndotl);
        float diffuse = max(ndotl, 0.0);

        // Subtle solar specular reflection strictly on ocean surfaces (where blue exceeds red/green)
        float oceanMask = smoothstep(0.03, 0.18, dayCol.b - max(dayCol.r, dayCol.g));
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 48.0) * oceanMask * 0.34 * dayBlend;

        vec3 sunlit = dayCol * (0.035 + 1.02 * diffuse) + vec3(0.95, 0.97, 1.0) * spec;

        // Delicate warm twilight refraction band along terminator
        float twilight = exp(-pow((ndotl + 0.01) / 0.08, 2.0));
        vec3 twilightTint = vec3(0.42, 0.2, 0.08) * twilight * 0.22;

        // Shadowed hemisphere: deep dark earthshine + real golden city-lights map (kept <= 1.0 so no bloom bleed)
        vec3 darkSide = dayCol * 0.02 + nightLights * (1.0 - dayBlend) * 0.95;

        vec3 finalCol = mix(darkSide, sunlit, dayBlend) + twilightTint;

        // Subtle surface-level Rayleigh blue scatter on sunlit limb
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
        finalCol += vec3(0.24, 0.56, 0.95) * fresnel * (0.08 + 0.42 * dayBlend);

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}

/**
 * Independent Earth Cloud Sphere Shader using real earth_clouds.jpg
 * (extracts crisp alpha from luminance so black gaps reveal ocean & continents cleanly!).
 */
export function createEarthCloudsMaterial(cloudMap) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCloudMap: { value: cloudMap },
      uSunPos: { value: new THREE.Vector3(0, 0, 0) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uCloudMap;
      uniform vec3 uSunPos;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 c = texture2D(uCloudMap, vUv).rgb;
        float cloudDensity = smoothstep(0.08, 0.85, max(c.r, max(c.g, c.b)));
        if (cloudDensity < 0.01) discard;

        vec3 N = normalize(vWorldNormal);
        vec3 L = normalize(uSunPos - vWorldPos);
        float ndotl = dot(N, L);
        float lit = smoothstep(-0.12, 0.24, ndotl);
        float twilight = exp(-pow((ndotl + 0.01) / 0.09, 2.0));
        vec3 col = mix(vec3(0.03, 0.05, 0.1), vec3(0.96, 0.98, 1.0), lit) + vec3(0.85, 0.42, 0.18) * twilight * 0.2;
        gl_FragColor = vec4(col, cloudDensity * (0.12 + 0.78 * lit));
      }
    `,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * Reusable Fresnel Atmospheric Rim Shell (Earth Rayleigh blue, Titan/Venus golden-amber, Mars faint rust-amber).
 * Radiance kept cleanly below Bloom threshold (1.15) so atmospheres glow crisply without blown-out smudging.
 */
export function createAtmosphericRimMaterial(colorRgb, intensity = 0.72, power = 3.4) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunPos: { value: new THREE.Vector3(0, 0, 0) },
      uColor: { value: new THREE.Vector3(colorRgb[0], colorRgb[1], colorRgb[2]) },
      uIntensity: { value: intensity },
      uPower: { value: power },
    },
    vertexShader: `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunPos;
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uPower;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunPos - vWorldPos);
        float rim = pow(clamp(0.68 - dot(N, V), 0.0, 1.0), uPower);
        float sunSide = smoothstep(-0.28, 0.35, dot(N, L));
        float alpha = rim * (0.06 + 0.94 * sunSide) * uIntensity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
}

/**
 * 3. REAL PHOTOGRAPHIC SATURN RING (saturn_ring.png) & DELICATE URANUS ICE RING
 * Includes analytic planetary shadow casting across the rings.
 */
export function createPhotographicRingMesh(
  ringTex,
  innerR,
  outerR,
  planetRadius,
  isUranus = false
) {
  const geo = new THREE.RingGeometry(innerR, outerR, 144, 1);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i += 1) {
    const r = Math.hypot(pos.getX(i), pos.getY(i));
    uv.setXY(i, (r - innerR) / (outerR - innerR), 0.5);
  }

  let effectiveTex = ringTex;
  if (isUranus || !effectiveTex) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 8;
    const ctx = canvas.getContext("2d");
    for (let x = 0; x < 512; x += 1) {
      const t = x / 511;
      const a =
        t > 0.2 && t < 0.9
          ? (0.14 * Math.sin((t - 0.2) * 42) ** 2 + 0.04) * (1 - Math.abs(t - 0.55))
          : 0;
      ctx.fillStyle = `rgba(176, 224, 238, ${Math.max(0, Math.min(1, a))})`;
      ctx.fillRect(x, 0, 1, 8);
    }
    effectiveTex = new THREE.CanvasTexture(canvas);
    effectiveTex.colorSpace = THREE.SRGBColorSpace;
  }

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uRingMap: { value: effectiveTex },
      uSunPos: { value: new THREE.Vector3(0, 0, 0) },
      uPlanetPos: { value: new THREE.Vector3(0, 0, 0) },
      uPlanetRadius: { value: planetRadius },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uRingMap;
      uniform vec3 uSunPos;
      uniform vec3 uPlanetPos;
      uniform float uPlanetRadius;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vec4 tex = texture2D(uRingMap, vUv);
        if (tex.a < 0.015) discard;

        // Real analytic shadow cast by Saturn/Uranus across its own rings
        vec3 toSun = normalize(uSunPos - vWorldPos);
        vec3 rel = vWorldPos - uPlanetPos;
        float proj = dot(rel, toSun);
        float shadow = 1.0;
        if (proj < 0.0) {
          float perpDist = length(rel - toSun * proj);
          shadow = smoothstep(uPlanetRadius * 0.96, uPlanetRadius * 1.05, perpDist);
        }

        vec3 lit = tex.rgb * (0.04 + 0.92 * shadow);
        gl_FragColor = vec4(lit, tex.a * 0.92);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = Math.PI / 2;
  return { mesh, material: mat };
}

/**
 * 4. REAL PHOTOGRAPHIC MILKY WAY SKYBOX (milky_way.jpg on inverted radius-60000 sphere)
 * Paired with crisp circular-sprite optical pinpoint stars (zero square pixels anywhere).
 */
export function createRealMilkyWayBackdrop(milkyWayTexture, circularStarTex) {
  const group = new THREE.Group();
  milkyWayTexture.colorSpace = THREE.SRGBColorSpace;

  const skySphere = new THREE.Mesh(
    new THREE.SphereGeometry(60000, 64, 40),
    new THREE.MeshBasicMaterial({
      map: milkyWayTexture,
      side: THREE.BackSide,
      depthWrite: false,
      color: new THREE.Color("#cfd8e6"),
    })
  );
  skySphere.rotation.set(58 * DEG2RAD, 16 * DEG2RAD, 22 * DEG2RAD);
  group.add(skySphere);

  // Subtle circular pinpoint foreground star layer for crisp 3D depth parallax (zero square pixels!)
  const rng = createRng(99413);
  const starPalette = [
    [0.81, 0.89, 1.0],
    [1.0, 1.0, 1.0],
    [1.0, 0.9, 0.76],
  ];
  const count = 1400;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const u = rng();
    const v = rng();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);
    const r = 52000 + rng() * 4000;
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const c = starPalette[Math.floor(rng() * starPalette.length)];
    const lum = 0.35 + Math.pow(rng(), 2.0) * 0.65; // kept <= 1.0 so no hazy bloom smudges
    colors[i * 3] = c[0] * lum;
    colors[i * 3 + 1] = c[1] * lum;
    colors[i * 3 + 2] = c[2] * lum;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  starGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const starMat = new THREE.PointsMaterial({
    map: circularStarTex,
    size: 2.8,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  group.add(new THREE.Points(starGeo, starMat));

  return group;
}

/**
 * Irregular potato-shaped 3D mesh for Phobos & Deimos (preserving clean equirectangular UVs!).
 */
export function createPotatoMoonGeometry(radius, seedOffset = 0) {
  const geo = new THREE.SphereGeometry(radius, 36, 28);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const nx = x / radius;
    const ny = y / radius;
    const nz = z / radius;
    // Triaxial potato elongation + subtle natural asteroid crater undulations (e.g., Stickney crater)
    const bump =
      0.92 +
      0.14 * Math.sin(nx * 2.6 + seedOffset) * Math.cos(ny * 2.2 - seedOffset) +
      0.08 * Math.cos(nz * 3.8 + nx * 2.1 + seedOffset);
    pos.setXYZ(i, x * 1.24 * bump, y * 0.86 * bump, z * 0.96 * bump);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 5. DEFORMED 3D ROCKY ASTEROID GEOMETRY (FOR INSTANCED MAIN & KUIPER BELTS)
 */
export function createDeformedAsteroidGeometry() {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const h =
      0.78 +
      0.22 * Math.sin(x * 3.7 + y * 2.3) +
      0.14 * Math.cos(z * 4.5 - x * 2.9) +
      0.08 * Math.sin(y * 6.1 + z * 3.4);
    pos.setXYZ(i, x * h, y * h * 0.84, z * h * 0.92);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth Gaussian radial coma texture with guaranteed zero hard circular rim or ring artifact.
 */
function createExponentialComaTexture(innerRgb, outerRgb) {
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
      // Pure smooth Gaussian fade reaching 0 well before r=1.0 -> zero rim/ring artifact
      const edgeTaper = Math.pow(Math.max(0, 1 - r), 2.4);
      const falloff = Math.exp(-5.6 * r2) * edgeTaper;
      const coreMix = Math.exp(-14.0 * r2);
      const rr = outerRgb[0] + (innerRgb[0] - outerRgb[0]) * coreMix;
      const gg = outerRgb[1] + (innerRgb[1] - outerRgb[1]) * coreMix;
      const bb = outerRgb[2] + (innerRgb[2] - outerRgb[2]) * coreMix;
      img.data[idx] = Math.min(255, Math.round(rr * 255));
      img.data[idx + 1] = Math.min(255, Math.round(gg * 255));
      img.data[idx + 2] = Math.min(255, Math.round(bb * 255));
      img.data[idx + 3] = Math.min(255, Math.round(falloff * 255));
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const COMET_TAIL_VERT = `
  uniform float uTime;
  uniform float uTailLength;
  uniform float uCurveAmount;
  uniform float uWidthStart;
  uniform float uWidthEnd;
  uniform float uPointBaseSize;
  attribute float aSeed;
  attribute float aPhase;
  attribute float aRadial;
  attribute float aAngle;
  attribute float aSpeed;
  varying float vFade;

  void main() {
    // Stream smoothly outward from coma (t=0) to gossamer tip (t=1)
    float t = fract(aPhase + uTime * aSpeed);
    float z = t * uTailLength;

    // Gentle parabolic orbital curvature for dust tail (0 for straight ion tail)
    float curveX = -t * t * uCurveAmount;

    // Subtle organic plasma ripple along stream
    float ripple = sin(t * 9.0 - uTime * 1.4 + aSeed * 6.2831) * 0.28 * t;

    // Soft Gaussian radial cross-section that fans naturally with distance
    float spread = mix(uWidthStart, uWidthEnd, pow(t, 0.85)) * aRadial;
    float ox = cos(aAngle) * spread + curveX + ripple;
    float oy = sin(aAngle) * spread + cos(t * 6.0 + aSeed * 5.0) * 0.14 * t;

    vec3 localPos = vec3(ox, oy, z);
    vec4 mvPos = modelViewMatrix * vec4(localPos, 1.0);

    // Smooth fade-in from coma + smooth exponential feather to 0 at tip and outer flank
    float fadeIn = smoothstep(0.0, 0.08, t);
    float fadeOut = pow(max(0.0, 1.0 - t), 1.75);
    float radialSoft = exp(-1.9 * aRadial * aRadial);
    vFade = fadeIn * fadeOut * radialSoft;

    float sizeGrow = mix(0.65, 2.6, pow(t, 0.7));
    gl_PointSize = clamp(uPointBaseSize * sizeGrow * (180.0 / max(8.0, -mvPos.z)), 2.5, 44.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const COMET_TAIL_FRAG = `
  uniform vec3 uColorNear;
  uniform vec3 uColorFar;
  uniform float uOpacity;
  varying float vFade;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d2 = dot(uv, uv);
    if (d2 > 0.25) discard;
    // Soft Gaussian volumetric puff — zero hard edges or circular rim from any angle
    float edgeTaper = smoothstep(0.5, 0.08, sqrt(d2));
    float puff = exp(-11.0 * d2) * edgeTaper;
    float alpha = puff * vFade * uOpacity;
    if (alpha < 0.002) discard;
    vec3 col = mix(uColorFar, uColorNear, clamp(vFade * 1.3, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
  }
`;

function createVolumetricTailPoints({
  count,
  tailLength,
  curveAmount,
  widthStart,
  widthEnd,
  pointBaseSize,
  colorNear,
  colorFar,
  opacity,
  speedMin,
  speedMax,
  seedInit,
}) {
  const rng = createRng(seedInit);
  const dummyPos = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const phases = new Float32Array(count);
  const radials = new Float32Array(count);
  const angles = new Float32Array(count);
  const speeds = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    seeds[i] = rng();
    phases[i] = i / count + (rng() - 0.5) * 0.02;
    // Center-weighted Gaussian-like radial sample so core stream is denser and outer flanks are gossamer
    radials[i] = Math.pow(rng(), 0.72);
    angles[i] = rng() * Math.PI * 2;
    speeds[i] = speedMin + rng() * (speedMax - speedMin);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(dummyPos, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  geo.setAttribute("aRadial", new THREE.BufferAttribute(radials, 1));
  geo.setAttribute("aAngle", new THREE.BufferAttribute(angles, 1));
  geo.setAttribute("aSpeed", new THREE.BufferAttribute(speeds, 1));
  geo.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(-curveAmount * 0.35, 0, tailLength * 0.5),
    tailLength * 0.85
  );

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTailLength: { value: tailLength },
      uCurveAmount: { value: curveAmount },
      uWidthStart: { value: widthStart },
      uWidthEnd: { value: widthEnd },
      uPointBaseSize: { value: pointBaseSize },
      uColorNear: { value: new THREE.Color(colorNear) },
      uColorFar: { value: new THREE.Color(colorFar) },
      uOpacity: { value: opacity },
    },
    vertexShader: COMET_TAIL_VERT,
    fragmentShader: COMET_TAIL_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return { points: pts, material: mat };
}

/**
 * 6. PHOTOREALISTIC VOLUMETRIC COMET SYSTEM (ZERO CONE GEOMETRY)
 * Perturbed dark rocky-icy nucleus + exponential-falloff layered coma + GPU volumetric
 * particle dual tails (straight electric-blue ion tail + softly curved pale warm dust tail)
 * + generous invisible raycastable hit-sphere.
 */
export function createCometObject(
  id,
  name,
  semiMajorScene,
  eccentricity,
  incDeg,
  raanDeg,
  phase0,
  periodSec,
  seedOffset = 1
) {
  const group = new THREE.Group();

  // 1. Irregular dark rocky-icy nucleus (perturbed IcosahedronGeometry, dark charcoal with subtle icy facets)
  const nucGeo = new THREE.IcosahedronGeometry(0.52, 2);
  const posAttr = nucGeo.attributes.position;
  const colArr = new Float32Array(posAttr.count * 3);
  for (let i = 0; i < posAttr.count; i += 1) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const lobe =
      0.82 +
      0.24 * Math.sin(x * 3.8 + seedOffset) * Math.cos(y * 3.1 - seedOffset) +
      0.14 * Math.cos(z * 4.7 + x * 2.5 + seedOffset);
    posAttr.setXYZ(i, x * 1.28 * lobe, y * 0.78 * lobe, z * 0.96 * lobe);
    // Charcoal-grey carbonaceous rock with occasional faint exposed water-ice frost patches
    const frost = Math.max(0, Math.sin(x * 7.2 + y * 5.4 + seedOffset) - 0.65) * 1.1;
    colArr[i * 3] = 0.25 + frost * 0.42;
    colArr[i * 3 + 1] = 0.27 + frost * 0.48;
    colArr[i * 3 + 2] = 0.31 + frost * 0.56;
  }
  nucGeo.setAttribute("color", new THREE.BufferAttribute(colArr, 3));
  nucGeo.computeVertexNormals();

  const nucleus = new THREE.Mesh(
    nucGeo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.06,
    })
  );
  nucleus.userData = { id, objectId: id, kind: "comet" };
  group.add(nucleus);

  // 2. Layered exponential-falloff glowing coma (bright ice-white core fading smoothly to 0 alpha)
  const innerComaTex = createExponentialComaTexture([1.0, 1.0, 1.0], [0.78, 0.93, 1.0]);
  const outerComaTex = createExponentialComaTexture([0.85, 0.95, 1.0], [0.46, 0.78, 0.98]);

  const innerComa = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: innerComaTex,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    })
  );
  innerComa.scale.set(3.2, 3.2, 1);
  group.add(innerComa);

  const outerComa = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: outerComaTex,
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    })
  );
  outerComa.scale.set(9.2, 9.2, 1);
  group.add(outerComa);

  // 3. Independently oriented Ion Tail group (+Z aligned strictly anti-sunward)
  const ionTailGroup = new THREE.Group();
  const ionTail = createVolumetricTailPoints({
    count: 340,
    tailLength: 38,
    curveAmount: 0.0,
    widthStart: 0.3,
    widthEnd: 2.1,
    pointBaseSize: 10.0,
    colorNear: "#d8f3ff",
    colorFar: "#7dd3fc",
    opacity: 0.24,
    speedMin: 0.075,
    speedMax: 0.14,
    seedInit: 41000 + seedOffset * 97,
  });
  ionTailGroup.add(ionTail.points);
  group.add(ionTailGroup);

  // 4. Independently oriented Dust Tail group (+Z angled ~12-15 deg toward reverse orbital velocity + gentle curve)
  const dustTailGroup = new THREE.Group();
  const dustTail = createVolumetricTailPoints({
    count: 420,
    tailLength: 28,
    curveAmount: 5.2,
    widthStart: 0.55,
    widthEnd: 4.5,
    pointBaseSize: 13.5,
    colorNear: "#fff6e5",
    colorFar: "#f5e6cc",
    opacity: 0.19,
    speedMin: 0.032,
    speedMax: 0.068,
    seedInit: 52000 + seedOffset * 131,
  });
  dustTailGroup.add(dustTail.points);
  group.add(dustTailGroup);

  // 5. Generous invisible raycast hit-sphere around coma/nucleus (renders zero pixels, fully raycastable)
  const hitSphere = new THREE.Mesh(
    new THREE.SphereGeometry(3.4, 16, 12),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    })
  );
  hitSphere.userData = { id, objectId: id, kind: "comet" };
  group.add(hitSphere);

  group.userData = { id, objectId: id, kind: "comet" };

  return {
    id,
    name,
    group,
    nucleus,
    ionTailGroup,
    dustTailGroup,
    hitSphere,
    tailMaterials: [ionTail.material, dustTail.material],
    semiMajorScene,
    eccentricity,
    incRad: incDeg * DEG2RAD,
    raanRad: raanDeg * DEG2RAD,
    phase0,
    periodSec,
  };
}

/**
 * Lightweight PMREM space environment map for metallic spacecraft foil & gold mirror reflections.
 * Planets use envMapIntensity: 0.04 so their night sides remain pitch-black while spacecraft gleam.
 */
export function createSpaceEnvironmentMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#0b1322");

  const sunLobe = new THREE.Mesh(
    new THREE.SphereGeometry(5, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 4.0, 3.2) })
  );
  sunLobe.position.set(22, 12, 18);
  envScene.add(sunLobe);

  const earthBounce = new THREE.Mesh(
    new THREE.SphereGeometry(7, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 1.25, 1.95) })
  );
  earthBounce.position.set(-18, -12, -14);
  envScene.add(earthBounce);

  const starFillLobe = new THREE.Mesh(
    new THREE.SphereGeometry(6, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.05, 1.12, 1.35) })
  );
  starFillLobe.position.set(-12, 20, 14);
  envScene.add(starFillLobe);

  const warmSideLobe = new THREE.Mesh(
    new THREE.SphereGeometry(5, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.3, 0.85) })
  );
  warmSideLobe.position.set(16, -8, -18);
  envScene.add(warmSideLobe);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt;
}

/**
 * 10. VISIBLE OUTER KUIPER BELT (8,600+ pale icy blue-grey particles spanning past Neptune & Pluto)
 */
export function createKuiperBeltParticleField(circularPointTex, auToSceneRadiusFn) {
  const rng = createRng(91827);
  const count = 4200;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    // 78% dense classical Kuiper Belt (31-50 AU), 22% scattered disk past Pluto & Eris (50-70 AU)
    const isScattered = rng() > 0.78;
    const au = isScattered
      ? 49.0 + Math.pow(rng(), 1.35) * 22.0
      : 30.8 + Math.pow(rng(), 0.9) * 19.2;
    const r = auToSceneRadiusFn(au);
    const ang = rng() * Math.PI * 2;
    const tiltSpread = isScattered ? 195 : 88;
    const y = (rng() + rng() - 1) * tiltSpread;

    positions[i * 3] = Math.cos(ang) * r;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = -Math.sin(ang) * r;

    // Pale icy blue-grey / frosted silver-white palette
    const icy = 0.55 + rng() * 0.45;
    const tint = rng();
    colors[i * 3] = THREE.MathUtils.lerp(0.62, 0.82, tint) * icy;
    colors[i * 3 + 1] = THREE.MathUtils.lerp(0.76, 0.89, tint) * icy;
    colors[i * 3 + 2] = THREE.MathUtils.lerp(0.90, 0.98, tint) * icy;
    sizes[i] = 1.6 + Math.pow(rng(), 2.0) * 3.0;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: circularPointTex },
      uOpacity: { value: 0.48 },
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      varying vec3 vColor;
      void main() {
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * (1350.0 / max(220.0, -mv.z)), 1.35, 5.2);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying vec3 vColor;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        if (t.a < 0.015) discard;
        gl_FragColor = vec4(vColor * t.rgb, t.a * uOpacity);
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

/**
 * 11. 3D SPHERICAL OORT CLOUD SHELL (6,000 ultra-fine icy particles enveloping the entire Solar System)
 */
export function createOortCloudParticleShell(circularPointTex) {
  const rng = createRng(63419);
  const count = 2800;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    // True 3D spherical shell well outside the Kuiper Belt (4,500 -> 9,400 scene units)
    const u = rng() * 2 - 1;
    const th = rng() * Math.PI * 2;
    const s = Math.sqrt(Math.max(0, 1 - u * u));
    // Slight inner Hills-cloud concentration transitioning into outer spherical Oort shell
    const rad = 4500 + Math.pow(rng(), 0.78) * 4900;

    positions[i * 3] = rad * s * Math.cos(th);
    positions[i * 3 + 1] = rad * u * 0.94;
    positions[i * 3 + 2] = rad * s * Math.sin(th);

    const lum = 0.45 + rng() * 0.55;
    colors[i * 3] = 0.72 * lum;
    colors[i * 3 + 1] = 0.83 * lum;
    colors[i * 3 + 2] = 0.96 * lum;
    sizes[i] = 1.4 + Math.pow(rng(), 2.2) * 2.4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: circularPointTex },
      uOpacity: { value: 0.26 },
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      varying vec3 vColor;
      void main() {
        vColor = aColor;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * (3600.0 / max(600.0, -mv.z)), 1.15, 3.8);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying vec3 vColor;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        if (t.a < 0.015) discard;
        gl_FragColor = vec4(vColor * t.rgb, t.a * uOpacity);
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

/**
 * 12. TIGHT INNER ZODIACAL DUST CLOUD (Ecliptic Plane)
 * Concentrated tightly between the Sun and Mars, tapering smoothly to 0.0 just past the Asteroid Belt / Jupiter.
 * Delicate scattered warm-white sunlight (~40% lower opacity) with zero grey smoke in outer space.
 */
export function createZodiacalGasVeil() {
  const group = new THREE.Group();
  const rInner = 64.0;
  const rOuter = 940.0; // Fades strictly to 0.0 just past Main Asteroid Belt (667) & Jupiter (820)

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uInner: { value: rInner },
      uOuter: { value: rOuter },
    },
    vertexShader: `
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uInner;
      uniform float uOuter;
      varying vec3 vLocal;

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

      float fbm2(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise2(p);
          p = rot * p * 2.04 + vec2(1.9, 5.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        float r = length(vLocal.xy);
        float normR = clamp((r - uInner) / max(1.0, uOuter - uInner), 0.0, 1.0);
        if (normR <= 0.001 || normR >= 0.999) discard;

        // Brightest between Sun & Mars (normR ~ 0.06 -> 0.45), tapering smoothly to 0.0 past Asteroid Belt / Jupiter
        float innerFade = smoothstep(0.0, 0.08, normR);
        float outerFade = pow(max(0.0001, 1.0 - normR), 2.35);

        float ang = atan(vLocal.y, vLocal.x) - uTime * 0.004;
        vec2 p = vec2(cos(ang), sin(ang)) * (1.6 + normR * 3.0);
        float wisp = fbm2(p + vec2(normR * 4.4, uTime * 0.003));
        float wispyMod = 0.65 + 0.35 * smoothstep(0.24, 0.84, wisp);

        // Delicate scattered warm-white sunlight (zero grey smoke!)
        vec3 warmSunlight = vec3(1.0, 0.93, 0.80);
        vec3 outerIvory = vec3(0.88, 0.85, 0.80);
        vec3 col = mix(warmSunlight, outerIvory, smoothstep(0.15, 0.78, normR));

        // ~40% lower opacity: subtle 0.052 peak near inner ecliptic -> 0.0 past Jupiter
        float alpha = innerFade * outerFade * wispyMod * 0.052;
        if (alpha < 0.0015) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    side: THREE.DoubleSide,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: true,
  });

  const geoA = new THREE.RingGeometry(rInner, rOuter, 128, 1);
  const sheetA = new THREE.Mesh(geoA, mat);
  sheetA.rotation.x = -Math.PI * 0.5;
  sheetA.renderOrder = 1;
  group.add(sheetA);

  return { group, material: mat };
}

/**
 * 13. ULTRA-FAINT EDGE-ONLY HELIOSPHERE / HELIOPAUSE FRESNEL RIM
 * Interior stays 100% pure #000000 space; strictly renders an ultra-faint edge-only Fresnel rim
 * pow(1.0 - abs(dot(N, V)), 4.0) at ~0.08 max opacity in deep faint slate-blue when zoomed far out.
 */
export function createHeliosphereEnvelope() {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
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
      varying vec3 vLocalDir;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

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
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float absNV = abs(dot(N, V));

        // Strict edge-only Fresnel rim: interior stays 100% pure #000000 space!
        float fresnel = pow(max(0.0001, 1.0 - absNV), 4.0) * smoothstep(0.0, 0.12, absNV);
        // Only whispers into view as camera pulls out toward outer Solar System / Oort Cloud
        float zoomReveal = smoothstep(1800.0, 4200.0, length(cameraPosition));

        float wisp = 0.72 + 0.28 * noise3(vLocalDir * 4.5 + vec3(uTime * 0.005));
        vec3 deepSlateBlue = vec3(0.24, 0.42, 0.68);

        float alpha = fresnel * zoomReveal * wisp * 0.085;
        if (alpha < 0.0015) discard;
        gl_FragColor = vec4(deepSlateBlue, alpha);
      }
    `,
    side: THREE.DoubleSide,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: true,
  });

  const geo = new THREE.SphereGeometry(3750, 56, 40);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(1.04, 0.94, 1.14);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;

  return { mesh, material: mat };
}
