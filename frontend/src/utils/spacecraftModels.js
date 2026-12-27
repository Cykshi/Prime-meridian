import * as THREE from "three";

// === SHARED PROCEDURAL PBR TEXTURES & MATERIALS FOR REALISTIC SPACECRAFT ===

function createCrinkledFoilBumpTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, 256, 256);

  let seed = 41927;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Sharp angular crinkled Kapton/MLI foil facets
  for (let i = 0; i < 240; i += 1) {
    const x = rand() * 256;
    const y = rand() * 256;
    const s = 6 + rand() * 22;
    const v = Math.floor(40 + rand() * 195);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * s * 2, y + (rand() - 0.5) * s * 2);
    ctx.lineTo(x + (rand() - 0.5) * s * 2, y + (rand() - 0.5) * s * 2);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createSolarArrayTexture(copperTint = false) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  // Deep sapphire photovoltaic cells OR warm copper-gold ISS arrays
  ctx.fillStyle = copperTint ? "#5c3318" : "#0b1d45";
  ctx.fillRect(0, 0, 256, 256);

  const cols = 8;
  const rows = 16;
  const cw = 256 / cols;
  const ch = 256 / rows;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const shade = (r + c) % 2 === 0 ? 1 : 0.88;
      ctx.fillStyle = copperTint
        ? `rgba(${Math.round(168 * shade)}, ${Math.round(98 * shade)}, ${Math.round(44 * shade)}, 0.92)`
        : `rgba(${Math.round(22 * shade)}, ${Math.round(52 * shade)}, ${Math.round(126 * shade)}, 0.94)`;
      ctx.fillRect(c * cw + 1.5, r * ch + 1.2, cw - 3, ch - 2.4);
    }
  }

  // Crisp metallic gold/silver busbar grid lines
  ctx.strokeStyle = copperTint ? "#f6c978" : "#d8b464";
  ctx.lineWidth = 1.2;
  for (let c = 0; c <= cols; c += 1) {
    ctx.beginPath();
    ctx.moveTo(c * cw, 0);
    ctx.lineTo(c * cw, 256);
    ctx.stroke();
  }
  ctx.strokeStyle = copperTint ? "rgba(255,220,160,0.55)" : "rgba(180,210,255,0.42)";
  ctx.lineWidth = 0.8;
  for (let r = 0; r <= rows; r += 1) {
    ctx.beginPath();
    ctx.moveTo(0, r * ch);
    ctx.lineTo(256, r * ch);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

let sharedMats = null;

function getSharedMaterials() {
  if (sharedMats) return sharedMats;

  const foilBump = createCrinkledFoilBumpTexture();
  const blueSolarTex = createSolarArrayTexture(false);
  const copperSolarTex = createSolarArrayTexture(true);

  sharedMats = {
    goldFoil: new THREE.MeshStandardMaterial({
      color: "#e6b44c",
      metalness: 0.92,
      roughness: 0.28,
      bumpMap: foilBump,
      bumpScale: 0.035,
      envMapIntensity: 1.5,
    }),
    jwstGoldMirror: new THREE.MeshStandardMaterial({
      color: "#ffd15c",
      metalness: 0.96,
      roughness: 0.14,
      emissive: new THREE.Color("#664400"),
      emissiveIntensity: 0.22,
      envMapIntensity: 2.0,
    }),
    silverHull: new THREE.MeshStandardMaterial({
      color: "#d4dce6",
      metalness: 0.86,
      roughness: 0.24,
      bumpMap: foilBump,
      bumpScale: 0.008,
      envMapIntensity: 1.35,
    }),
    darkMetal: new THREE.MeshStandardMaterial({
      color: "#333c4a",
      metalness: 0.78,
      roughness: 0.42,
      envMapIntensity: 1.0,
    }),
    blackOptics: new THREE.MeshStandardMaterial({
      color: "#090c12",
      metalness: 0.3,
      roughness: 0.85,
    }),
    whiteThermal: new THREE.MeshStandardMaterial({
      color: "#edf2f7",
      metalness: 0.14,
      roughness: 0.55,
      envMapIntensity: 0.8,
    }),
    heatShieldCarbon: new THREE.MeshStandardMaterial({
      color: "#f4f6f8",
      metalness: 0.08,
      roughness: 0.65,
    }),
    sunshieldKapton: new THREE.MeshStandardMaterial({
      color: "#e2ccd8",
      metalness: 0.82,
      roughness: 0.26,
      side: THREE.DoubleSide,
      envMapIntensity: 1.4,
    }),
    blueSolar: new THREE.MeshStandardMaterial({
      map: blueSolarTex,
      metalness: 0.55,
      roughness: 0.22,
      envMapIntensity: 1.4,
    }),
    copperSolar: new THREE.MeshStandardMaterial({
      map: copperSolarTex,
      metalness: 0.62,
      roughness: 0.26,
      envMapIntensity: 1.45,
    }),
    navBeacon: new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.4, 2.0, 2.5),
      toneMapped: false,
    }),
  };

  return sharedMats;
}

function createParabolicDish(radius, depth, mat) {
  const pts = [];
  for (let i = 0; i <= 10; i += 1) {
    const t = i / 10;
    pts.push(new THREE.Vector2(t * radius, t * t * depth));
  }
  const geo = new THREE.LatheGeometry(pts, 24);
  const dish = new THREE.Mesh(geo, mat);
  return dish;
}

// === 1. HUBBLE SPACE TELESCOPE (HST) ===
function buildHubbleModel(M) {
  const root = new THREE.Group();

  // Main silver cylindrical optical telescope assembly (OTA)
  const forwardTube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 1.35, 24),
    M.silverHull
  );
  forwardTube.rotation.z = Math.PI / 2;
  forwardTube.position.x = 0.22;
  root.add(forwardTube);

  // Wider aft equipment bay / instrument shroud
  const aftShroud = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.35, 0.72, 24),
    M.silverHull
  );
  aftShroud.rotation.z = Math.PI / 2;
  aftShroud.position.x = -0.68;
  root.add(aftShroud);

  // Gold foil thermal bands around aft bulkhead
  const goldCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.368, 0.368, 0.14, 24),
    M.goldFoil
  );
  goldCollar.rotation.z = Math.PI / 2;
  goldCollar.position.x = -0.4;
  root.add(goldCollar);

  // Dark optical aperture interior
  const baffle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.06, 20),
    M.blackOptics
  );
  baffle.rotation.z = Math.PI / 2;
  baffle.position.x = 0.89;
  root.add(baffle);

  // Iconic angled hinged aperture door at front (+X)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(0.89, 0.26, 0);
  const door = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.035, 24),
    M.silverHull
  );
  door.position.set(0.22, 0.16, 0);
  door.rotation.z = -0.65;
  doorPivot.add(door);
  root.add(doorPivot);

  // Twin dark-blue rectangular photovoltaic solar wings with gold grid cells
  const wingGeo = new THREE.BoxGeometry(0.46, 0.018, 1.28);
  const strutGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.45, 8);
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(strutGeo, M.darkMetal);
    strut.rotation.x = Math.PI / 2;
    strut.position.set(-0.08, 0, side * 0.46);
    root.add(strut);

    const wing = new THREE.Mesh(wingGeo, M.blueSolar);
    wing.position.set(-0.08, 0, side * 1.18);
    wing.rotation.x = side * 0.12;
    root.add(wing);
  }

  // Twin high-gain dish antennas on upper & lower booms
  const boomGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.62, 8);
  for (const side of [-1, 1]) {
    const boom = new THREE.Mesh(boomGeo, M.silverHull);
    boom.position.set(0.05, side * 0.56, 0);
    root.add(boom);

    const dish = createParabolicDish(0.14, 0.045, M.whiteThermal);
    dish.position.set(0.05, side * 0.88, 0);
    dish.rotation.x = side > 0 ? 0.35 : Math.PI - 0.35;
    root.add(dish);
  }

  return root;
}

// === 2. INTERNATIONAL SPACE STATION (ISS) ===
function buildIssModel(M) {
  const root = new THREE.Group();

  // Long central integrated truss backbone (Z axis)
  const truss = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.14, 3.15),
    M.darkMetal
  );
  root.add(truss);

  // 8 large copper-gold solar array wings (4 paired port/starboard)
  const wingGeo = new THREE.BoxGeometry(1.12, 0.016, 0.27);
  const zOffsets = [-1.32, -0.96, 0.96, 1.32];
  for (const zOff of zOffsets) {
    for (const xSide of [-1, 1]) {
      const wing = new THREE.Mesh(wingGeo, M.copperSolar);
      wing.position.set(xSide * 0.66, 0, zOff);
      wing.rotation.x = 0.25;
      root.add(wing);
    }
  }

  // Clustered central cylindrical pressurized modules (Destiny, Harmony, Zvezda, Zarya)
  const mainAxis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 1.48, 16),
    M.silverHull
  );
  mainAxis.rotation.z = Math.PI / 2;
  root.add(mainAxis);

  // Cross-mounted lab modules (Columbus & Kibo)
  const labs = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.86, 16),
    M.whiteThermal
  );
  labs.rotation.x = Math.PI / 2;
  labs.position.set(0.28, -0.05, 0);
  root.add(labs);

  // Subtle white thermal radiator panels along inner truss
  const radGeo = new THREE.BoxGeometry(0.55, 0.014, 0.16);
  for (const zSide of [-0.46, 0.46]) {
    const rad = new THREE.Mesh(radGeo, M.whiteThermal);
    rad.position.set(-0.32, 0.08, zSide);
    rad.rotation.y = 0.15;
    root.add(rad);
  }

  // Russian segment small solar panels
  const smallWingGeo = new THREE.BoxGeometry(0.14, 0.012, 0.64);
  const rusWings = new THREE.Mesh(smallWingGeo, M.blueSolar);
  rusWings.position.set(-0.56, 0, 0);
  root.add(rusWings);

  return root;
}

// === 3. TIANGONG SPACE STATION (CSS) ===
function buildTiangongModel(M) {
  const root = new THREE.Group();

  // Tianhe core module
  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, 1.35, 18),
    M.whiteThermal
  );
  core.rotation.z = Math.PI / 2;
  root.add(core);

  // Docking hub sphere
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), M.silverHull);
  hub.position.x = 0.42;
  root.add(hub);

  // Wentian & Mengtian lab modules forming iconic T-shape
  const labs = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 1.42, 18),
    M.whiteThermal
  );
  labs.rotation.x = Math.PI / 2;
  labs.position.x = 0.42;
  root.add(labs);

  // Twin wide flexible solar wings at ends of Wentian & Mengtian
  const wingGeo = new THREE.BoxGeometry(0.95, 0.014, 0.34);
  for (const zSide of [-0.88, 0.88]) {
    for (const xSide of [-1, 1]) {
      const wing = new THREE.Mesh(wingGeo, M.blueSolar);
      wing.position.set(0.42 + xSide * 0.56, 0, zSide);
      root.add(wing);
    }
  }

  return root;
}

// === 4. JAMES WEBB SPACE TELESCOPE (JWST) ===
function buildJwstModel(M) {
  const root = new THREE.Group();

  // 5-layer diamond/kite-shaped silver-rose Kapton sunshield
  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(0, 1.55);
  shieldShape.lineTo(0.88, 0.15);
  shieldShape.lineTo(0, -1.22);
  shieldShape.lineTo(-0.88, 0.15);
  shieldShape.closePath();

  const shieldGeo = new THREE.ShapeGeometry(shieldShape);
  for (let layer = 0; layer < 5; layer += 1) {
    const scale = 1.0 - layer * 0.032;
    const mesh = new THREE.Mesh(shieldGeo, M.sunshieldKapton);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.set(scale, scale, 1);
    mesh.position.y = -0.18 - layer * 0.038;
    root.add(mesh);
  }

  // Iconic 18-segment hexagonal gold-coated beryllium primary mirror (2-ring honeycomb)
  const mirrorGroup = new THREE.Group();
  mirrorGroup.position.set(0, 0.48, -0.08);
  const hexR = 0.135;
  const hexGeo = new THREE.CylinderGeometry(hexR, hexR, 0.032, 6);
  hexGeo.rotateX(Math.PI / 2);

  // Axial hex coordinates for rings 1 & 2 (skipping center 0,0 = 18 exact segments!)
  const dx = hexR * 1.82;
  const dy = hexR * 1.58;
  for (let q = -2; q <= 2; q += 1) {
    for (let r = -2; r <= 2; r += 1) {
      const s = -q - r;
      const dist = Math.max(Math.abs(q), Math.abs(r), Math.abs(s));
      if (dist === 0 || dist > 2) continue;
      const hx = dx * (q + r * 0.5);
      const hy = dy * r;
      const seg = new THREE.Mesh(hexGeo, M.jwstGoldMirror);
      seg.position.set(hx, hy, 0);
      mirrorGroup.add(seg);
    }
  }

  // Dark optical backing + central instrument baffle cone
  const backplate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.56, 0.04, 6),
    M.blackOptics
  );
  backplate.rotation.x = Math.PI / 2;
  backplate.position.z = -0.04;
  mirrorGroup.add(backplate);

  const centralBaffle = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.24, 12),
    M.blackOptics
  );
  centralBaffle.rotation.x = Math.PI / 2;
  centralBaffle.position.z = 0.12;
  mirrorGroup.add(centralBaffle);

  // Tripod secondary mirror support booms + secondary mirror
  const secPos = new THREE.Vector3(0, 0, 0.82);
  const anchors = [
    new THREE.Vector3(0, 0.54, 0.02),
    new THREE.Vector3(-0.46, -0.36, 0.02),
    new THREE.Vector3(0.46, -0.36, 0.02),
  ];
  for (const a of anchors) {
    const dir = secPos.clone().sub(a);
    const strut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, dir.length(), 6),
      M.darkMetal
    );
    strut.position.copy(a).add(secPos).multiplyScalar(0.5);
    strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mirrorGroup.add(strut);
  }
  const secMirror = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 0.03, 16),
    M.jwstGoldMirror
  );
  secMirror.rotation.x = Math.PI / 2;
  secMirror.position.copy(secPos);
  mirrorGroup.add(secMirror);

  root.add(mirrorGroup);

  // Underside spacecraft bus
  const bus = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.42), M.goldFoil);
  bus.position.set(0, -0.45, -0.1);
  root.add(bus);

  return root;
}

// === 5. VOYAGER 1 & 2 ===
function buildVoyagerModel(M) {
  const root = new THREE.Group();

  // Iconic 3.7m white parabolic high-gain dish
  const dish = createParabolicDish(0.66, 0.22, M.whiteThermal);
  dish.rotation.x = Math.PI / 2;
  dish.position.z = 0.12;
  root.add(dish);

  // Sub-reflector feed tripod
  const feed = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.08, 0.07, 12),
    M.silverHull
  );
  feed.rotation.x = Math.PI / 2;
  feed.position.z = 0.52;
  root.add(feed);

  // Decagonal electronics bus behind dish
  const bus = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.34, 0.22, 10),
    M.goldFoil
  );
  bus.rotation.x = Math.PI / 2;
  bus.position.z = -0.06;
  root.add(bus);

  // Long lightweight magnetometer boom (+X)
  const magBoom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 2.2, 6),
    M.darkMetal
  );
  magBoom.rotation.z = Math.PI / 2;
  magBoom.position.set(1.25, 0.05, -0.08);
  root.add(magBoom);

  // Angled RTG nuclear power boom (-X, -Y)
  const rtgBoom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.92, 10),
    M.darkMetal
  );
  rtgBoom.position.set(-0.62, -0.32, -0.12);
  rtgBoom.rotation.z = 1.05;
  root.add(rtgBoom);

  // Science scan platform boom (+Y)
  const sciBoom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.72, 6),
    M.silverHull
  );
  sciBoom.position.set(-0.18, 0.54, -0.06);
  sciBoom.rotation.z = 0.3;
  root.add(sciBoom);

  return root;
}

// === 6. JUNO (JUPITER ORBITER — 3 MASSIVE 120° RADIAL SOLAR WINGS) ===
function buildJunoModel(M) {
  const root = new THREE.Group();

  // Hexagonal gold-foil spacecraft body
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.36, 0.34, 6),
    M.goldFoil
  );
  root.add(body);

  // Top white high-gain antenna dish
  const dish = createParabolicDish(0.28, 0.09, M.whiteThermal);
  dish.position.y = 0.18;
  root.add(dish);

  // 3 massive radial solar wings arranged in a 120° pinwheel
  const wingGeo = new THREE.BoxGeometry(0.34, 0.018, 1.55);
  for (let i = 0; i < 3; i += 1) {
    const ang = (i * Math.PI * 2) / 3;
    const arm = new THREE.Group();
    arm.rotation.y = ang;
    const wing = new THREE.Mesh(wingGeo, M.blueSolar);
    wing.position.set(0, 0, 1.12);
    arm.add(wing);
    root.add(arm);
  }

  return root;
}

// === 7. PARKER SOLAR PROBE (HEXAGONAL HEAT SHIELD ORIENTED TOWARD SUN) ===
function buildParkerModel(M) {
  const root = new THREE.Group();

  // Thick white hexagonal carbon-composite Thermal Protection System (TPS) shield (+Z faces Sun!)
  const shield = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.65, 0.1, 6),
    M.heatShieldCarbon
  );
  shield.rotation.x = Math.PI / 2;
  shield.position.z = 0.42;
  root.add(shield);

  // Dark carbon underside of shield
  const shieldBack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.63, 0.63, 0.04, 6),
    M.darkMetal
  );
  shieldBack.rotation.x = Math.PI / 2;
  shieldBack.position.z = 0.35;
  root.add(shieldBack);

  // Hexagonal instrument bus tucked safely in shadow behind shield
  const bus = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.34, 0.68, 6),
    M.goldFoil
  );
  bus.rotation.x = Math.PI / 2;
  bus.position.z = -0.14;
  root.add(bus);

  // Tucked active-cooled solar wings + aft magnetometer boom
  const wingGeo = new THREE.BoxGeometry(0.45, 0.016, 0.24);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeo, M.blueSolar);
    wing.position.set(side * 0.42, 0, -0.25);
    wing.rotation.y = side * 0.45;
    root.add(wing);
  }
  const tailBoom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.016, 0.016, 0.85, 6),
    M.silverHull
  );
  tailBoom.rotation.x = Math.PI / 2;
  tailBoom.position.z = -0.88;
  root.add(tailBoom);

  return root;
}

// === 8. DETAILED PLANETARY ORBITER (LRO, MRO, CHANDRAYAAN-2, BEPICOLOMBO, ETC.) ===
function buildPlanetaryOrbiterModel(M) {
  const root = new THREE.Group();

  // Crinkled gold Kapton octagonal bus
  const bus = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.3, 0.42, 8),
    M.goldFoil
  );
  root.add(bus);

  // Parabolic white high-gain comms dish on side boom
  const dish = createParabolicDish(0.24, 0.08, M.whiteThermal);
  dish.position.set(0, 0.26, 0.14);
  dish.rotation.x = 0.7;
  root.add(dish);

  // Optical camera / laser altimeter barrel
  const cam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.07, 0.08, 0.22, 12),
    M.darkMetal
  );
  cam.position.set(0, -0.24, 0.12);
  cam.rotation.x = 0.35;
  root.add(cam);

  // Twin articulated sapphire solar wings
  const wingGeo = new THREE.BoxGeometry(0.92, 0.016, 0.32);
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeo, M.blueSolar);
    wing.position.set(side * 0.78, 0, 0);
    wing.rotation.x = 0.22;
    root.add(wing);
  }

  return root;
}

/**
 * Factory returning a recognizable, lit 3D PBR spacecraft assembly for any hero or mission ID.
 */
export function createHeroSpacecraftModel(id) {
  const M = getSharedMaterials();
  if (id === "hubble") return buildHubbleModel(M);
  if (id === "iss") return buildIssModel(M);
  if (id === "tiangong") return buildTiangongModel(M);
  if (id === "jwst") return buildJwstModel(M);
  if (id === "voyager-1" || id === "voyager-2") return buildVoyagerModel(M);
  if (id === "juno") return buildJunoModel(M);
  if (id === "parker-solar-probe") return buildParkerModel(M);
  return buildPlanetaryOrbiterModel(M);
}

/**
 * Mid-range Earth orbit instanced 3D mini-satellite silhouette geometry (bus + twin solar wings).
 * Single merged BufferGeometry so hundreds of Earth satellites render in ONE 60fps draw call!
 */
export function createMiniSatelliteGeometry() {
  const bus = new THREE.BoxGeometry(0.55, 0.42, 0.48);
  const wings = new THREE.BoxGeometry(2.6, 0.05, 0.52);

  const busPos = bus.attributes.position.array;
  const wingPos = wings.attributes.position.array;
  const busNorm = bus.attributes.normal.array;
  const wingNorm = wings.attributes.normal.array;
  const busIdx = bus.index.array;
  const wingIdx = wings.index.array;

  const mergedPos = new Float32Array(busPos.length + wingPos.length);
  mergedPos.set(busPos, 0);
  mergedPos.set(wingPos, busPos.length);

  const mergedNorm = new Float32Array(busNorm.length + wingNorm.length);
  mergedNorm.set(busNorm, 0);
  mergedNorm.set(wingNorm, busNorm.length);

  const vertexOffset = busPos.length / 3;
  const mergedIdx = new Uint16Array(busIdx.length + wingIdx.length);
  mergedIdx.set(busIdx, 0);
  for (let i = 0; i < wingIdx.length; i += 1) {
    mergedIdx[busIdx.length + i] = wingIdx[i] + vertexOffset;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(mergedPos, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(mergedNorm, 3));
  merged.setIndex(new THREE.BufferAttribute(mergedIdx, 1));
  bus.dispose();
  wings.dispose();
  return merged;
}

/**
 * Irregular faceted metallic fragment geometry for instanced tumbling space debris.
 */
export function createDebrisFragmentGeometry() {
  const geo = new THREE.TetrahedronGeometry(1, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    pos.setXYZ(
      i,
      pos.getX(i) * 1.25,
      pos.getY(i) * 0.45,
      pos.getZ(i) * 0.85
    );
  }
  geo.computeVertexNormals();
  return geo;
}
