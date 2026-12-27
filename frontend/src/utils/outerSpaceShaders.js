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
  grad.addColorStop(0.2, "rgba(255, 255, 255, 0.92)");
  grad.addColorStop(0.48, "rgba(220, 236, 255, 0.35)");
  grad.addColorStop(0.8, "rgba(180, 210, 255, 0.06)");
  grad.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Smooth Gaussian radial glow sprite texture (zero circular rim artifact).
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
      const edge = Math.pow(1 - r, 2.2);
      const alpha = Math.exp(-5.0 * r2) * edge;
      const core = Math.exp(-14.0 * r2);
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

/**
 * Convert effective stellar blackbody temperature (K) to realistic photometric RGB colors.
 */
export function blackbodyKelvinToColors(kelvin = 5778) {
  if (kelvin >= 18000) {
    return { core: [0.95, 0.98, 1.0], limb: [0.46, 0.72, 1.0], halo: [0.55, 0.8, 1.0] };
  }
  if (kelvin >= 11000) {
    return { core: [0.96, 0.98, 1.0], limb: [0.56, 0.78, 1.0], halo: [0.62, 0.83, 1.0] };
  }
  if (kelvin >= 8500) {
    return { core: [1.0, 1.0, 1.0], limb: [0.76, 0.88, 1.0], halo: [0.78, 0.9, 1.0] };
  }
  if (kelvin >= 5400) {
    return { core: [1.0, 0.99, 0.92], limb: [1.0, 0.68, 0.28], halo: [1.0, 0.82, 0.48] };
  }
  if (kelvin >= 4400) {
    return { core: [1.0, 0.92, 0.78], limb: [0.96, 0.46, 0.16], halo: [1.0, 0.65, 0.34] };
  }
  if (kelvin >= 3300) {
    return { core: [1.0, 0.82, 0.6], limb: [0.85, 0.24, 0.08], halo: [0.96, 0.4, 0.18] };
  }
  // Ultra-cool M-dwarf (TRAPPIST-1, Proxima)
  return { core: [1.0, 0.72, 0.5], limb: [0.72, 0.14, 0.06], halo: [0.9, 0.26, 0.14] };
}

/**
 * 1. GLSL SPECTRAL PHOTOSPHERE SHADER (Blackbody Color + Animated Granulation + Limb Darkening)
 */
export function createSpectralStarObject(obj) {
  const group = new THREE.Group();
  const palette = blackbodyKelvinToColors(obj.starTempK || 5778);
  const isSupergiant = obj.sceneRadius >= 10;

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color(...palette.core) },
      uLimbColor: { value: new THREE.Color(...palette.limb) },
      uGranuleScale: { value: isSupergiant ? 3.2 : 7.8 },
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
      uniform vec3 uCoreColor;
      uniform vec3 uLimbColor;
      uniform float uGranuleScale;
      varying vec3 vNormalDir;
      varying vec3 vViewDir;
      varying vec3 vObjPos;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.07 + vec3(0.13, -0.17, 0.21);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        float ndotv = clamp(dot(normalize(vNormalDir), normalize(vViewDir)), 0.0, 1.0);
        vec3 q = vObjPos * uGranuleScale;
        float n1 = fbm(q + vec3(uTime * 0.08, -uTime * 0.05, uTime * 0.06));
        float n2 = fbm(q * 1.9 - vec3(uTime * 0.06, uTime * 0.09, -uTime * 0.04));
        float gran = smoothstep(0.22, 0.85, n1 * 0.65 + n2 * 0.35);

        // Physical limb darkening + hot granulation cells (HDR > 1.15 triggers crisp UnrealBloom only on incandescent star cores)
        float limb = pow(ndotv, 0.55);
        vec3 col = mix(uLimbColor, uCoreColor, clamp(limb * 0.78 + gran * 0.34, 0.0, 1.0));
        float hdrBoost = mix(0.75, 1.48, limb) * (0.85 + gran * 0.32);
        gl_FragColor = vec4(col * hdrBoost, 1.0);
      }
    `,
    toneMapped: false,
  });

  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(obj.sceneRadius, 48, 36),
    mat
  );
  sphere.userData = { id: obj.id, objectId: obj.id, kind: "star" };
  group.add(sphere);

  // Soft radial corona glow (zero hard ring)
  const corona = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createSoftGlowTexture(palette.core, palette.halo),
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  const coronaScale = obj.sceneRadius * 5.2;
  corona.scale.set(coronaScale, coronaScale, 1);
  group.add(corona);

  // Generous invisible raycast hit-sphere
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
 * 2. GLSL GRAVITATIONAL-LENSING BLACK HOLE ACCRETION DISK SHADER
 * Pitch-black event horizon shadow + razor-thin bright photon ring + swirling Doppler-beamed
 * white-gold-to-amber plasma disk optically warped over and under the shadow (photorealistic EHT/GR look).
 */
export function createBlackHoleObject(obj) {
  const group = new THREE.Group();
  const rShadow = obj.sceneRadius;
  const billboardSize = rShadow * (obj.diskScale || 4.0) * 2.6;

  // Custom camera-facing ray-warped gravitational lensing billboard plane
  // (renders pitch-black shadow + razor-thin photon ring + over/under lensed halo + equatorial Doppler-beamed disk)
  const lensingMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTint: { value: new THREE.Color(obj.color || "#fbbf24") },
      uSpinSign: { value: obj.id === "m87-star" ? -1.0 : 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uTint;
      uniform float uSpinSign;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.08;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        // Normalized coords in [-1, 1]; tilt slightly (-11 deg) for authentic astronomical framing
        vec2 uv = (vUv - 0.5) * 2.0;
        float ca = cos(0.18);
        float sa = sin(0.18);
        vec2 p = vec2(uv.x * ca - uv.y * sa, uv.x * sa + uv.y * ca);

        float r = length(p);
        if (r > 1.0) discard;

        float rHorizon = 0.21;
        float rPhoton = 0.228;

        // 1. Equatorial swirling accretion disk (foreshortened ellipse passing in front of shadow)
        vec2 diskP = vec2(p.x, p.y * 4.2);
        float dr = length(diskP);
        float dAng = atan(diskP.y, diskP.x);
        float spiral = fbm(vec2(dr * 9.5 - uTime * 0.32, dAng * 2.5 + uSpinSign * uTime * 0.85 + dr * 7.5));
        float streaks = 0.55 + 0.45 * sin(dr * 36.0 - uTime * 1.4 + spiral * 5.2);

        float diskInner = smoothstep(rHorizon * 1.02, rHorizon * 1.38, dr);
        float diskOuter = smoothstep(0.96, 0.34, dr);
        float diskMask = diskInner * diskOuter * smoothstep(0.28, 0.0, abs(p.y) / max(0.25, 1.0 - abs(p.x) * 0.45));

        // Relativistic Doppler beaming: approaching side (-x) blazes hotter white-gold; receding (+x) cools to deep amber
        float doppler = clamp(0.72 - p.x * uSpinSign * 0.68, 0.32, 1.48);

        // 2. Gravitationally lensed upper & lower Einstein arcs (light from the back of the disk bent OVER and UNDER the shadow!)
        float warpR = length(vec2(p.x * 0.96, p.y * 1.04));
        float warpBand = exp(-pow((warpR - 0.295) / 0.095, 2.0)) * smoothstep(0.02, 0.16, abs(p.y));
        float warpAng = atan(p.y, p.x);
        float warpTurb = fbm(vec2(warpR * 12.0, warpAng * 3.0 - uSpinSign * uTime * 0.7));
        float lensedHalo = warpBand * (0.58 + 0.52 * warpTurb) * doppler * 0.95;

        // 3. Razor-thin incandescent photon ring hugging the event horizon shadow
        float photonRing = exp(-pow((r - rPhoton) / 0.011, 2.0)) * (0.85 + 0.35 * doppler);

        // 4. Pitch-black circular event horizon shadow (occludes back-side light, while front equatorial strip crosses cleanly in front!)
        float frontStrip = smoothstep(0.04, -0.02, p.y) * diskMask * smoothstep(0.22, 0.0, abs(p.y + 0.015));
        float shadowOcclude = smoothstep(rHorizon - 0.012, rHorizon + 0.014, r);

        // Physical thermal blackbody plasma color ramp (deep ember -> golden orange -> incandescent white-gold)
        float heat = clamp((diskMask * streaks * doppler) * 1.15 + lensedHalo * 0.78 + photonRing * 1.35, 0.0, 2.2);
        vec3 deepAmber = vec3(0.68, 0.22, 0.04);
        vec3 warmGold = mix(vec3(0.98, 0.64, 0.22), uTint, 0.35);
        vec3 hotWhite = vec3(1.0, 0.97, 0.88);

        vec3 plasmaCol = mix(deepAmber, warmGold, smoothstep(0.1, 0.68, heat));
        plasmaCol = mix(plasmaCol, hotWhite, smoothstep(0.68, 1.45, heat));

        // Combine front disk + lensed halo + photon ring, masked cleanly by black horizon shadow
        float bgEnergy = (lensedHalo + photonRing * 1.45 + diskMask * streaks * doppler * 0.65) * shadowOcclude;
        float fgEnergy = frontStrip * streaks * doppler * 1.18;
        float totalEnergy = bgEnergy + fgEnergy;

        // Soft outer radial alpha edge so zero billboard edge ever shows
        float outerEdge = smoothstep(1.0, 0.78, r);
        float horizonSolid = 1.0 - shadowOcclude;
        float alpha = clamp(max(horizonSolid * 0.98, totalEnergy * 1.15) * outerEdge, 0.0, 1.0);
        vec3 finalRgb = plasmaCol * totalEnergy * (1.0 - horizonSolid * (1.0 - clamp(fgEnergy * 1.4, 0.0, 1.0)));

        gl_FragColor = vec4(finalRgb, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });

  const lensingQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(billboardSize, billboardSize),
    lensingMat
  );
  lensingQuad.userData = { id: obj.id, objectId: obj.id, kind: "black-hole" };
  group.add(lensingQuad);

  // Faint relativistic bipolar jet for M87* and TON 618 (soft Gaussian particle stream, zero cone edges!)
  let jetMat = null;
  if (obj.hasJet) {
    const jetLen = obj.jetLength || 200;
    const count = 260;
    const rng = createRng(obj.id.length * 9137);
    const dummy = new Float32Array(count * 3);
    const phases = new Float32Array(count);
    const sides = new Float32Array(count);
    const spreads = new Float32Array(count * 2);
    for (let i = 0; i < count; i += 1) {
      phases[i] = i / count;
      sides[i] = i % 2 === 0 ? 1 : -1;
      const rad = Math.pow(rng(), 0.75);
      const ang = rng() * Math.PI * 2;
      spreads[i * 2] = Math.cos(ang) * rad;
      spreads[i * 2 + 1] = Math.sin(ang) * rad;
    }
    const jGeo = new THREE.BufferGeometry();
    jGeo.setAttribute("position", new THREE.BufferAttribute(dummy, 3));
    jGeo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    jGeo.setAttribute("aSide", new THREE.BufferAttribute(sides, 1));
    jGeo.setAttribute("aSpread", new THREE.BufferAttribute(spreads, 2));
    jGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), jetLen * 1.2);

    jetMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uLength: { value: jetLen },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uLength;
        attribute float aPhase;
        attribute float aSide;
        attribute vec2 aSpread;
        varying float vFade;
        void main() {
          float t = fract(aPhase + uTime * 0.12);
          float y = aSide * (8.0 + t * uLength);
          float w = mix(0.8, 5.2, pow(t, 0.9));
          vec3 pos = vec3(aSpread.x * w, y, aSpread.y * w);
          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          vFade = smoothstep(0.0, 0.08, t) * pow(1.0 - t, 1.9);
          gl_PointSize = clamp(mix(5.0, 18.0, t) * (200.0 / max(20.0, -mv.z)), 2.0, 26.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying float vFade;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d2 = dot(uv, uv);
          if (d2 > 0.25) discard;
          float a = exp(-12.0 * d2) * vFade * 0.32;
          gl_FragColor = vec4(vec3(0.68, 0.86, 1.0) * 1.35, a);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const jetPts = new THREE.Points(jGeo, jetMat);
    jetPts.rotation.z = -0.18;
    jetPts.frustumCulled = false;
    group.add(jetPts);
  }

  // Companion blue supergiant HDE 226868 next to Cygnus X-1
  if (obj.hasCompanionStream) {
    const companion = new THREE.Mesh(
      new THREE.SphereGeometry(4.2, 32, 24),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.76, 0.9, 1.15), toneMapped: false })
    );
    companion.position.set(24, 3, -6);
    group.add(companion);
    const compHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createSoftGlowTexture([0.95, 0.98, 1.0], [0.48, 0.76, 1.0]),
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    compHalo.position.copy(companion.position);
    compHalo.scale.set(20, 20, 1);
    group.add(compHalo);
  }

  // Generous invisible raycast hit-sphere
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
    lensingQuad,
    hitSphere,
    materials: jetMat ? [lensingMat, jetMat] : [lensingMat],
  };
}

/**
 * 3. SPINNING CRAB PULSAR (Incandescent Neutron Star + Twin Synchrotron Lighthouse Beams)
 */
export function createPulsarObject(obj) {
  const group = new THREE.Group();

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(obj.sceneRadius, 32, 24),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.4, 1.65, 2.0),
      toneMapped: false,
    })
  );
  core.userData = { id: obj.id, objectId: obj.id, kind: "pulsar" };
  group.add(core);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createSoftGlowTexture([1.0, 1.0, 1.0], [0.45, 0.82, 1.0]),
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    })
  );
  glow.scale.set(12, 12, 1);
  group.add(glow);

  // Twin soft synchrotron beams tilted 32 deg from spin axis
  const beamPivot = new THREE.Group();
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      void main() {
        float along = vUv.y;
        float across = abs(vUv.x - 0.5) * 2.0;
        float coreBeam = exp(-across * across * 9.0);
        float fadeOut = smoothstep(0.0, 0.08, along) * pow(1.0 - along, 1.85);
        float a = coreBeam * fadeOut * 0.52;
        gl_FragColor = vec4(vec3(0.65, 0.9, 1.0) * 1.45, a);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });

  const makeBeamStrip = (sign) => {
    const g = new THREE.Group();
    const planeGeo = new THREE.PlaneGeometry(4.2, 34);
    planeGeo.translate(0, 17, 0);
    const p1 = new THREE.Mesh(planeGeo, beamMat);
    const p2 = new THREE.Mesh(planeGeo, beamMat);
    p2.rotation.y = Math.PI * 0.5;
    g.add(p1, p2);
    if (sign < 0) g.rotation.z = Math.PI;
    return g;
  };

  const beamTilt = new THREE.Group();
  beamTilt.rotation.z = 0.52;
  beamTilt.add(makeBeamStrip(1), makeBeamStrip(-1));
  beamPivot.add(beamTilt);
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

  return { group, beamPivot, hitSphere };
}

/**
 * 4. VOLUMETRIC MULTI-PLANE NEBULA (Real JWST/Hubble Image + Soft Feathered Radial Alpha Mask + Embedded 3D Newborn Stars)
 * Guaranteed ZERO hard rectangular borders from any angle.
 */
export function createNebulaObject(obj, texture, circularStarTex) {
  const group = new THREE.Group();
  const baseSize = obj.sceneRadius * 2.15;

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uOpacity: { value: 0.72 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying vec2 vUv;

      void main() {
        vec2 c = vUv - 0.5;
        float d = length(c) * 2.0;
        if (d >= 1.0) discard;

        vec3 tex = texture2D(uMap, vUv).rgb;
        // Soft circular + organic edge falloff guarantees ZERO rectangular photo borders
        float radialMask = pow(smoothstep(1.0, 0.24, d), 1.85);
        float lum = max(tex.r, max(tex.g, tex.b));
        float darkCut = smoothstep(0.04, 0.22, lum);
        float alpha = radialMask * darkCut * uOpacity;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(tex * 0.94, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // 3 gently tilted, depth-offset volumetric layers for genuine 3D parallax when orbiting around the nebula
  const layerConfigs = [
    { scale: 1.0, rot: [0.0, 0.0, 0.0], offset: [0, 0, 0] },
    { scale: 0.92, rot: [0.22, 0.58, 0.14], offset: [0, 0, 3.2] },
    { scale: 0.86, rot: [-0.26, -0.62, -0.18], offset: [0, 0, -3.2] },
  ];

  for (const cfg of layerConfigs) {
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(baseSize * cfg.scale, baseSize * cfg.scale),
      mat
    );
    plane.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
    plane.position.set(cfg.offset[0], cfg.offset[1], cfg.offset[2]);
    group.add(plane);
  }

  // Embedded glowing newborn 3D star cluster inside the dust clouds (circular pinpoint sprites)
  const rng = createRng(obj.id.length * 7331 + 19);
  const starCount = 120;
  const positions = new Float32Array(starCount * 3);
  const colors = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i += 1) {
    const r = Math.pow(rng(), 0.7) * obj.sceneRadius * 0.78;
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    positions[i * 3] = r * Math.sin(ph) * Math.cos(th);
    positions[i * 3 + 1] = r * Math.cos(ph);
    positions[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    const blueHot = rng() > 0.35;
    colors[i * 3] = blueHot ? 0.82 : 1.0;
    colors[i * 3 + 1] = blueHot ? 0.92 : 0.88;
    colors[i * 3 + 2] = blueHot ? 1.0 : 0.74;
  }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  sGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const sPts = new THREE.Points(
    sGeo,
    new THREE.PointsMaterial({
      map: circularStarTex,
      size: 3.4,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  group.add(sPts);

  const hitSphere = new THREE.Mesh(
    new THREE.SphereGeometry(obj.sceneRadius * 0.85, 16, 12),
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
 * 5. INTERACTIVE 3D VOLUMETRIC BARRED SPIRAL MILKY WAY (44,000 CIRCULAR PINPOINT STARS + WARM CORE + DUST LANES)
 */
export function createMilkyWayGalaxyObject(circularStarTex) {
  const group = new THREE.Group();
  const rng = createRng(20261227);
  const starCount = 44000;
  const positions = new Float32Array(starCount * 3);
  const colors = new Float32Array(starCount * 3);

  const arms = 4;
  const maxR = 700;

  for (let i = 0; i < starCount; i += 1) {
    const isBulge = i < 7500;
    let x;
    let y;
    let z;
    let rNorm;

    if (isBulge) {
      // Warm central barred galactic bulge
      const rad = Math.pow(rng(), 1.9) * 145;
      const ang = rng() * Math.PI * 2;
      const barStretch = 1.55;
      x = Math.cos(ang) * rad * barStretch;
      z = Math.sin(ang) * rad * 0.72;
      y = (rng() + rng() - 1) * 34 * (1 - rad / 180);
      rNorm = rad / maxR;
    } else {
      const armIdx = i % arms;
      const dist = 65 + Math.pow(rng(), 0.78) * (maxR - 65);
      rNorm = dist / maxR;
      const armAngle = (armIdx / arms) * Math.PI * 2;
      const twist = Math.log(dist / 45) * 2.45;
      // Tighter spiral arm density + subtle scattered disk stars
      const scatter = (rng() + rng() - 1) * (0.28 + rNorm * 0.38);
      const theta = armAngle + twist + scatter;
      x = Math.cos(theta) * dist;
      z = Math.sin(theta) * dist;
      const thick = (1 - rNorm * 0.55) * 22;
      y = (rng() + rng() - 1) * thick;
    }

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    // Photometric galactic color ramp: warm amber-gold core -> pale ice-white & OB-blue spiral arms
    const dustMod = 0.65 + 0.35 * Math.sin(rNorm * 18.0 + rng() * 2.0);
    if (isBulge || rNorm < 0.24) {
      const w = 0.72 + rng() * 0.28;
      colors[i * 3] = 1.0 * w * dustMod;
      colors[i * 3 + 1] = 0.84 * w * dustMod;
      colors[i * 3 + 2] = 0.58 * w * dustMod;
    } else {
      const isYoungBlue = rng() > 0.42;
      const lum = (0.42 + Math.pow(rng(), 1.6) * 0.58) * dustMod;
      colors[i * 3] = (isYoungBlue ? 0.74 : 0.98) * lum;
      colors[i * 3 + 1] = (isYoungBlue ? 0.86 : 0.9) * lum;
      colors[i * 3 + 2] = (isYoungBlue ? 1.0 : 0.78) * lum;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    map: circularStarTex,
    size: 2.8,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.74,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const stars = new THREE.Points(geo, mat);
  group.add(stars);

  // Soft warm amber galactic bulge haze
  const coreHaze = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createSoftGlowTexture([1.0, 0.9, 0.68], [0.85, 0.54, 0.22]),
      blending: THREE.AdditiveBlending,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    })
  );
  coreHaze.scale.set(320, 180, 1);
  group.add(coreHaze);

  return { group, stars };
}

/**
 * 6. REAL ASTROPHOTOGRAPHY DISTANT GALAXY (Feathered Elliptical Shader + 3D Halo Stars, Zero Hard Box Edges)
 */
export function createGalaxyPlaneObject(obj, texture, circularStarTex) {
  const group = new THREE.Group();
  const span = obj.sceneRadius * 2.15;

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec2 vUv;
      void main() {
        vec2 c = (vUv - 0.5) * 2.0;
        float d = length(c);
        if (d >= 1.0) discard;
        vec3 tex = texture2D(uMap, vUv).rgb;
        float lum = max(tex.r, max(tex.g, tex.b));
        float edge = pow(smoothstep(1.0, 0.26, d), 1.9);
        float alpha = edge * smoothstep(0.03, 0.2, lum) * 0.92;
        if (alpha < 0.005) discard;
        gl_FragColor = vec4(tex, alpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const disk = new THREE.Mesh(new THREE.PlaneGeometry(span, span), mat);
  const tilt = obj.tiltRad || [0.3, 0.2, 0];
  disk.rotation.set(tilt[0], tilt[1], tilt[2]);
  group.add(disk);

  // Subtle 3D volumetric star halo so orbiting around the galaxy has rich parallax depth
  const rng = createRng(obj.id.length * 4219);
  const hCount = 450;
  const pos = new Float32Array(hCount * 3);
  const col = new Float32Array(hCount * 3);
  for (let i = 0; i < hCount; i += 1) {
    const r = Math.pow(rng(), 0.9) * obj.sceneRadius * 0.85;
    const a = rng() * Math.PI * 2;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = (rng() + rng() - 1) * obj.sceneRadius * 0.16;
    pos[i * 3 + 2] = Math.sin(a) * r;
    const w = 0.55 + rng() * 0.45;
    col[i * 3] = 0.96 * w;
    col[i * 3 + 1] = 0.92 * w;
    col[i * 3 + 2] = 0.82 * w;
  }
  const hGeo = new THREE.BufferGeometry();
  hGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  hGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const haloPts = new THREE.Points(
    hGeo,
    new THREE.PointsMaterial({
      map: circularStarTex,
      size: 2.2,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  haloPts.rotation.set(tilt[0], tilt[1], tilt[2]);
  group.add(haloPts);

  const hitSphere = new THREE.Mesh(
    new THREE.SphereGeometry(obj.sceneRadius * 0.65, 16, 12),
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    })
  );
  hitSphere.userData = { id: obj.id, objectId: obj.id, kind: "galaxy" };
  group.add(hitSphere);

  return { group, hitSphere };
}

/**
 * 7. REALISTIC PROCEDURAL EXOPLANET (Terrain / Ocean / Cobalt Hot Jupiter + Fresnel Atmosphere Rim)
 */
export function createExoplanetObject(obj) {
  const group = new THREE.Group();
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  const rng = createRng(obj.id.length * 8821 + (obj.orbitPhase || 1) * 100);
  const style = obj.planetStyle || "terrestrial-warm";

  if (style === "cobalt-hot-jupiter") {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, "#122b6e");
    grad.addColorStop(0.25, "#1d4ed8");
    grad.addColorStop(0.5, "#2563eb");
    grad.addColorStop(0.75, "#1e40af");
    grad.addColorStop(1.0, "#0f1e52");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 42; i += 1) {
      const y = rng() * 256;
      const h = 4 + rng() * 14;
      ctx.fillStyle =
        rng() > 0.45
          ? `rgba(147, 197, 253, ${0.08 + rng() * 0.16})`
          : `rgba(15, 23, 62, ${0.12 + rng() * 0.18})`;
      ctx.fillRect(0, y, 512, h);
    }
  } else {
    const palettes = {
      "volcanic-rock": ["#2e1c18", "#573225", "#8a4229", "#d97706"],
      "arid-ochre": ["#4c382a", "#856244", "#b58b63", "#d4b494"],
      "temperate-dusk": ["#243b4a", "#4a6c7a", "#7e6854", "#c2d6e0"],
      "ocean-world": ["#0d2e54", "#154c79", "#3c6e57", "#d8e9f0"],
      "ice-ocean": ["#1d3f5e", "#4b7f9c", "#9ec5d8", "#e5f1f7"],
      "frozen-ice": ["#5c6978", "#8e9eb0", "#c2cfd9", "#eef4f8"],
      "terrestrial-warm": ["#3d2a22", "#6e4332", "#9e6248", "#c9967a"],
    };
    const pal = palettes[style] || palettes["terrestrial-warm"];
    ctx.fillStyle = pal[0];
    ctx.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 160; i += 1) {
      const x = rng() * 512;
      const y = rng() * 256;
      const rx = 14 + rng() * 68;
      const ry = 8 + rng() * 36;
      ctx.fillStyle = pal[1 + Math.floor(rng() * (pal.length - 1))];
      ctx.globalAlpha = 0.22 + rng() * 0.26;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  const mapTex = new THREE.CanvasTexture(canvas);
  mapTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.wrapS = THREE.RepeatWrapping;

  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(obj.sceneRadius, 40, 32),
    new THREE.MeshStandardMaterial({
      map: mapTex,
      bumpMap: style === "cobalt-hot-jupiter" ? undefined : mapTex,
      bumpScale: style === "cobalt-hot-jupiter" ? 0 : 0.08,
      roughness: style === "cobalt-hot-jupiter" ? 0.78 : 0.92,
      metalness: 0.0,
      envMapIntensity: 0.06,
    })
  );
  sphere.userData = { id: obj.id, objectId: obj.id, kind: "exoplanet" };
  group.add(sphere);

  // Subtle Rayleigh/haze Fresnel rim glow
  const rimCol =
    style === "cobalt-hot-jupiter"
      ? [0.28, 0.56, 1.0]
      : style === "ocean-world" || style === "ice-ocean"
        ? [0.42, 0.78, 1.0]
        : [0.92, 0.58, 0.42];
  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(obj.sceneRadius * 1.05, 36, 28),
    new THREE.ShaderMaterial({
      uniforms: { uCol: { value: new THREE.Color(...rimCol) } },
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
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          float rim = pow(1.0 - clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0), 3.2);
          gl_FragColor = vec4(uCol, rim * 0.58);
        }
      `,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    })
  );
  group.add(atmo);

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

  return { group, mesh: sphere, hitSphere };
}

/**
 * 8. FAINT DISTANT COSMIC WEB / LOCAL SUPERCLUSTER FILAMENTS (Visible on wide Overview)
 */
export function createCosmicWebObject(circularStarTex) {
  const group = new THREE.Group();
  const rng = createRng(990011);

  // Create 34 supercluster node anchors at radius 3800 - 11000 and connect neighbors with gossamer filament strands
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
        // Scatter faint supercluster galaxies along each filament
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
  const lines = new THREE.LineSegments(
    lineGeo,
    new THREE.LineBasicMaterial({
      color: "#94a3b8",
      transparent: true,
      opacity: 0.075,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  group.add(lines);

  const ptGeo = new THREE.BufferGeometry();
  ptGeo.setAttribute("position", new THREE.Float32BufferAttribute(strandPoints, 3));
  const pts = new THREE.Points(
    ptGeo,
    new THREE.PointsMaterial({
      map: circularStarTex,
      color: "#cbd5e1",
      size: 2.6,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  group.add(pts);

  return group;
}

/**
 * 9. REAL MILKY WAY SKYBOX + 3D PARALLAX CIRCULAR FOREGROUND STARS (ZERO SQUARE PIXELS)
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
      color: new THREE.Color("#9aa9c4"),
    })
  );
  skySphere.rotation.set(52 * DEG2RAD, 22 * DEG2RAD, 14 * DEG2RAD);
  group.add(skySphere);

  // Subtle circular pinpoint foreground parallax starfield (zero square pixels)
  const rng = createRng(77123);
  const count = 2200;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const palette = [
    [0.82, 0.9, 1.0],
    [1.0, 1.0, 1.0],
    [1.0, 0.9, 0.75],
  ];
  for (let i = 0; i < count; i += 1) {
    const r = 60000 + rng() * 8000;
    const th = rng() * Math.PI * 2;
    const ph = Math.acos(2 * rng() - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph);
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    const c = palette[Math.floor(rng() * palette.length)];
    const lum = 0.3 + Math.pow(rng(), 2.2) * 0.65;
    col[i * 3] = c[0] * lum;
    col[i * 3 + 1] = c[1] * lum;
    col[i * 3 + 2] = c[2] * lum;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  group.add(
    new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        map: circularStarTex,
        size: 2.6,
        sizeAttenuation: false,
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
  );

  return group;
}
