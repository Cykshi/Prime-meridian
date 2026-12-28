import { propagate, twoline2satrec } from "satellite.js";
import { API_BASE_URL } from "../../services/apiClient.js";
import {
  AU_KM,
  C_KMS as LIGHT_SPEED_KMS,
  EARTH_RADIUS_KM,
  LD_KM,
  MOON_RADIUS_KM,
  MU_KM3_S2,
  solveKeplerEquation,
  visVivaElliptical,
} from "../../physics/physicsConstants.js";
import {
  HALLEY_COMET_ELEMENTS,
  J2000_JD,
  SOLAR_SYSTEM_ELEMENTS,
  dateToJulianDate,
  evalKeplerOrbitInto,
  getLiveJD,
  wrap2Pi,
} from "../../utils/keplerOrbit.js";

export { AU_KM, LD_KM, LIGHT_SPEED_KMS, EARTH_RADIUS_KM, MOON_RADIUS_KM };

const DEG2RAD = Math.PI / 180;
const API_BASE = API_BASE_URL;

const EARTH_CATALOG_STORAGE_KEY = "pm_celestrak_earth_gp_v1";
const EARTH_CATALOG_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const NEO_CAD_STORAGE_KEY = "pm_jpl_cad_neo_v1";
const NEO_CAD_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const JPL_CAD_URL =
  "https://ssd-api.jpl.nasa.gov/cad.api?date-min=now&date-max=%2B60&dist-max=0.05&sort=dist&diameter=true&fullname=true&limit=25";

/**
 * Compressed heliocentric visual radius mapping (AU -> Three.js scene units).
 * Keeps inner rocky planets roomy enough for local moons/satellites while keeping
 * Jupiter, Saturn, Uranus, Neptune, Pluto & Voyager reachable and findable.
 */
export function auToSceneRadius(au) {
  if (au <= 0.001) return 0;
  return 115 + Math.pow(au, 0.56) * 280;
}

export const EPHEMERIS_PRESETS = [
  {
    id: "apollo-11",
    label: "Apollo 11",
    dateLabel: "Jul 20, 1969",
    iso: "1969-07-20T20:17:00Z",
    focusId: "moon",
  },
  {
    id: "voyager-2-neptune",
    label: "Voyager 2 at Neptune",
    dateLabel: "Aug 25, 1989",
    iso: "1989-08-25T03:56:00Z",
    focusId: "neptune",
  },
  {
    id: "mangalyaan-mars",
    label: "Mangalyaan at Mars",
    dateLabel: "Sep 24, 2014",
    iso: "2014-09-24T02:00:00Z",
    focusId: "mars",
  },
  {
    id: "jwst-launch",
    label: "JWST Launch",
    dateLabel: "Dec 25, 2021",
    iso: "2021-12-25T12:20:00Z",
    focusId: "earth",
  },
  {
    id: "halley-2061",
    label: "Halley's Comet Perihelion",
    dateLabel: "Jul 28, 2061",
    iso: "2061-07-28T00:00:00Z",
    focusId: "comet-1p-halley",
  },
];

export const QUICK_JUMP_IDS = [
  "moon",
  "earth",
  "iss",
  "hubble",
  "sun",
  "mars",
  "jupiter",
  "saturn",
  "jwst",
  "voyager-1",
];

export const CATEGORY_FILTERS = [
  { id: "all", label: "ALL" },
  { id: "planets", label: "PLANETS" },
  { id: "dwarf", label: "DWARF" },
  { id: "moons", label: "MOONS" },
  { id: "stations", label: "STATIONS" },
  { id: "satellites", label: "SATELLITES" },
  { id: "probes", label: "PROBES" },
  { id: "debris", label: "DEBRIS" },
  { id: "meteors", label: "METEORS" },
];

export const CELESTIAL_BODIES = [
  {
    id: "sun",
    name: "Sun",
    category: "star",
    type: "G2V Main-Sequence Star",
    parentId: null,
    astroBody: null,
    radiusKm: 696340,
    sceneRadius: 42,
    orbitAu: 0,
    orbitalVelocityKms: 0,
    axialTiltDeg: 7.25,
    rotationSpeed: 0.015,
    color: "#ffcf70",
    agency: "Solar System Barycenter",
    description: "G-type star containing 99.86% of the Solar System's mass.",
  },
  {
    id: "mercury",
    name: "Mercury",
    category: "planet",
    type: "Terrestrial Planet",
    parentId: "sun",
    astroBody: "Mercury",
    radiusKm: 2439.7,
    sceneRadius: 4.0,
    orbitAu: 0.387,
    orbitalVelocityKms: 47.36,
    axialTiltDeg: 0.03,
    rotationSpeed: 0.012,
    color: "#a8a29e",
    agency: "Inner Solar System",
    description: "Smallest and innermost rocky world, heavily cratered and airless.",
  },
  {
    id: "venus",
    name: "Venus",
    category: "planet",
    type: "Terrestrial Planet",
    parentId: "sun",
    astroBody: "Venus",
    radiusKm: 6051.8,
    sceneRadius: 6.8,
    orbitAu: 0.723,
    orbitalVelocityKms: 35.02,
    axialTiltDeg: 177.36,
    rotationSpeed: -0.008,
    color: "#e6c78c",
    agency: "Inner Solar System",
    description: "Super-rotating sulfuric acid clouds over a runaway greenhouse surface.",
  },
  {
    id: "earth",
    name: "Earth",
    category: "planet",
    type: "Terrestrial Planet",
    parentId: "sun",
    astroBody: "Earth",
    radiusKm: EARTH_RADIUS_KM,
    sceneRadius: 8.5,
    orbitAu: 1.0,
    orbitalVelocityKms: 29.78,
    axialTiltDeg: 23.44,
    rotationSpeed: 0.065,
    color: "#5ea8ff",
    agency: "Home World · 1.00 AU",
    description: "Ocean world with active plate tectonics, magnetosphere, and dense orbital infrastructure.",
  },
  {
    id: "moon",
    name: "Moon",
    category: "moons",
    type: "Natural Satellite",
    parentId: "earth",
    astroBody: null,
    radiusKm: MOON_RADIUS_KM,
    sceneRadius: 3.0,
    localOrbitSceneRadius: 72, // Keeps clear of Earth's GEO belt (~30 scene units)
    localOrbitKm: 384400,
    orbitalVelocityKms: 1.02,
    axialTiltDeg: 6.68,
    rotationSpeed: 0.01,
    color: "#cbd5e1",
    agency: "Earth–Moon System",
    description: "Earth's tidally locked natural satellite and gateway for deep-space exploration.",
  },
  {
    id: "mars",
    name: "Mars",
    category: "planet",
    type: "Terrestrial Planet",
    parentId: "sun",
    astroBody: "Mars",
    radiusKm: 3389.5,
    sceneRadius: 5.8,
    orbitAu: 1.524,
    orbitalVelocityKms: 24.07,
    axialTiltDeg: 25.19,
    rotationSpeed: 0.062,
    color: "#d97348",
    agency: "Inner Solar System",
    description: "Iron-oxide desert world home to Olympus Mons, Valles Marineris, and six active orbiters.",
  },
  {
    id: "phobos",
    name: "Phobos",
    category: "moons",
    type: "Martian Moon",
    parentId: "mars",
    radiusKm: 11.27,
    sceneRadius: 0.7,
    localOrbitSceneRadius: 11.5,
    localOrbitKm: 9376,
    periodHours: 7.66,
    inclinationDeg: 1.09,
    phase0: 0.7,
    orbitalVelocityKms: 2.14,
    color: "#b09c8a",
    agency: "Mars System",
    description: "Innermost Martian moon orbiting below Mars-synchronous altitude.",
  },
  {
    id: "deimos",
    name: "Deimos",
    category: "moons",
    type: "Martian Moon",
    parentId: "mars",
    radiusKm: 6.2,
    sceneRadius: 0.5,
    localOrbitSceneRadius: 17.5,
    localOrbitKm: 23463,
    periodHours: 30.31,
    inclinationDeg: 0.93,
    phase0: 3.6,
    orbitalVelocityKms: 1.35,
    color: "#a89888",
    agency: "Mars System",
    description: "Small, smooth outer moon of Mars in a nearly circular equatorial orbit.",
  },
  {
    id: "jupiter",
    name: "Jupiter",
    category: "planet",
    type: "Gas Giant",
    parentId: "sun",
    astroBody: "Jupiter",
    radiusKm: 69911,
    sceneRadius: 18.5,
    orbitAu: 5.204,
    orbitalVelocityKms: 13.07,
    axialTiltDeg: 3.13,
    rotationSpeed: 0.14,
    color: "#dfb88f",
    agency: "Outer Solar System",
    description: "Largest planet in the Solar System with banded ammonia clouds and a vast magnetosphere.",
  },
  {
    id: "io",
    name: "Io",
    category: "moons",
    type: "Galilean Moon",
    parentId: "jupiter",
    radiusKm: 1821.6,
    sceneRadius: 1.45,
    localOrbitSceneRadius: 29,
    localOrbitKm: 421700,
    periodHours: 42.46,
    inclinationDeg: 0.05,
    phase0: 0.4,
    orbitalVelocityKms: 17.33,
    color: "#e8d26f",
    agency: "Jovian System",
    description: "Most volcanically active body in the Solar System, heated by Jovian tidal flexing.",
  },
  {
    id: "europa",
    name: "Europa",
    category: "moons",
    type: "Galilean Moon",
    parentId: "jupiter",
    radiusKm: 1560.8,
    sceneRadius: 1.3,
    localOrbitSceneRadius: 37,
    localOrbitKm: 670900,
    periodHours: 85.23,
    inclinationDeg: 0.47,
    phase0: 2.1,
    orbitalVelocityKms: 13.74,
    color: "#d9e3ec",
    agency: "Jovian System",
    description: "Cracked water-ice crust concealing a global subsurface saltwater ocean.",
  },
  {
    id: "ganymede",
    name: "Ganymede",
    category: "moons",
    type: "Galilean Moon",
    parentId: "jupiter",
    radiusKm: 2634.1,
    sceneRadius: 1.85,
    localOrbitSceneRadius: 47,
    localOrbitKm: 1070400,
    periodHours: 171.71,
    inclinationDeg: 0.2,
    phase0: 4.3,
    orbitalVelocityKms: 10.88,
    color: "#b7ad9f",
    agency: "Jovian System",
    description: "Largest moon in the Solar System and the only moon with an intrinsic magnetosphere.",
  },
  {
    id: "callisto",
    name: "Callisto",
    category: "moons",
    type: "Galilean Moon",
    parentId: "jupiter",
    radiusKm: 2410.3,
    sceneRadius: 1.7,
    localOrbitSceneRadius: 59,
    localOrbitKm: 1882700,
    periodHours: 400.54,
    inclinationDeg: 0.19,
    phase0: 5.4,
    orbitalVelocityKms: 8.2,
    color: "#8f857b",
    agency: "Jovian System",
    description: "Ancient, heavily cratered icy world outside Jupiter's fiercest radiation belts.",
  },
  {
    id: "saturn",
    name: "Saturn",
    category: "planet",
    type: "Ringed Gas Giant",
    parentId: "sun",
    astroBody: "Saturn",
    radiusKm: 58232,
    sceneRadius: 15.8,
    hasRings: true,
    ringInner: 19.5,
    ringOuter: 37.0,
    orbitAu: 9.582,
    orbitalVelocityKms: 9.68,
    axialTiltDeg: 26.73,
    rotationSpeed: 0.125,
    color: "#ead8a9",
    agency: "Outer Solar System",
    description: "Ringed gas giant encircled by vast translucent water-ice rings and 140+ moons.",
  },
  {
    id: "titan",
    name: "Titan",
    category: "moons",
    type: "Saturnian Moon",
    parentId: "saturn",
    radiusKm: 2574.7,
    sceneRadius: 1.95,
    localOrbitSceneRadius: 56,
    localOrbitKm: 1221870,
    periodHours: 382.68,
    inclinationDeg: 0.35,
    phase0: 1.35,
    orbitalVelocityKms: 5.57,
    color: "#dca760",
    agency: "Saturnian System",
    description: "Saturn's largest moon, wrapped in a thick golden nitrogen-methane haze.",
  },
  {
    id: "mimas",
    name: "Mimas",
    category: "moons",
    type: "Saturnian Moon",
    parentId: "saturn",
    radiusKm: 198.2,
    sceneRadius: 0.8,
    localOrbitSceneRadius: 41.5,
    localOrbitKm: 185539,
    periodHours: 22.6,
    inclinationDeg: 1.57,
    phase0: 0.5,
    orbitalVelocityKms: 14.28,
    color: "#c8cdd4",
    agency: "Saturnian System",
    description: "Heavily cratered icy moon dominated by the giant 130 km Herschel Crater.",
  },
  {
    id: "enceladus",
    name: "Enceladus",
    category: "moons",
    type: "Saturnian Moon",
    parentId: "saturn",
    radiusKm: 252.1,
    sceneRadius: 1.05,
    localOrbitSceneRadius: 45.5,
    localOrbitKm: 237948,
    periodHours: 32.88,
    inclinationDeg: 0.02,
    phase0: 2.6,
    orbitalVelocityKms: 12.63,
    color: "#edf4fb",
    agency: "Saturnian System",
    description: "Bright snow-white ocean moon venting icy water plumes from its south polar tiger stripes.",
  },
  {
    id: "rhea",
    name: "Rhea",
    category: "moons",
    type: "Saturnian Moon",
    parentId: "saturn",
    radiusKm: 763.8,
    sceneRadius: 1.3,
    localOrbitSceneRadius: 50.5,
    localOrbitKm: 527108,
    periodHours: 108.43,
    inclinationDeg: 0.34,
    phase0: 4.1,
    orbitalVelocityKms: 8.48,
    color: "#d4d8de",
    agency: "Saturnian System",
    description: "Saturn's second-largest moon, marked by bright wispy ice fractures.",
  },
  {
    id: "iapetus",
    name: "Iapetus",
    category: "moons",
    type: "Saturnian Moon",
    parentId: "saturn",
    radiusKm: 734.5,
    sceneRadius: 1.28,
    localOrbitSceneRadius: 68,
    localOrbitKm: 3560820,
    periodHours: 1903.7,
    inclinationDeg: 15.47,
    phase0: 5.2,
    orbitalVelocityKms: 3.26,
    color: "#b4aaa0",
    agency: "Saturnian System",
    description: "Two-toned walnut-shaped moon with a stark dark leading hemisphere and equatorial ridge.",
  },
  {
    id: "uranus",
    name: "Uranus",
    category: "planet",
    type: "Ice Giant",
    parentId: "sun",
    astroBody: "Uranus",
    radiusKm: 25362,
    sceneRadius: 11.0,
    hasRings: true,
    ringInner: 14.5,
    ringOuter: 18.8,
    orbitAu: 19.201,
    orbitalVelocityKms: 6.8,
    axialTiltDeg: 97.77,
    rotationSpeed: -0.09,
    color: "#99dce6",
    agency: "Outer Solar System",
    description: "Sideways-rotating methane ice giant with faint dark rings.",
  },
  {
    id: "neptune",
    name: "Neptune",
    category: "planet",
    type: "Ice Giant",
    parentId: "sun",
    astroBody: "Neptune",
    radiusKm: 24622,
    sceneRadius: 10.6,
    orbitAu: 30.047,
    orbitalVelocityKms: 5.43,
    axialTiltDeg: 28.32,
    rotationSpeed: 0.095,
    color: "#4a78e6",
    agency: "Outer Solar System",
    description: "Farthest major planet, whipped by supersonic methane winds.",
  },
  {
    id: "triton",
    name: "Triton",
    category: "moons",
    type: "Neptunian Moon",
    parentId: "neptune",
    radiusKm: 1353.4,
    sceneRadius: 1.65,
    localOrbitSceneRadius: 26,
    localOrbitKm: 354759,
    periodHours: -141.05,
    inclinationDeg: 156.8,
    phase0: 1.7,
    orbitalVelocityKms: 4.39,
    color: "#dfd5ce",
    agency: "Neptunian System",
    description: "Captured Kuiper Belt world orbiting Neptune backwards with active nitrogen geysers.",
  },
  {
    id: "ceres",
    name: "Ceres",
    category: "planet",
    isDwarf: true,
    type: "Main-Belt Dwarf Planet",
    parentId: "sun",
    astroBody: null,
    radiusKm: 469.7,
    sceneRadius: 2.6,
    orbitAu: 2.768,
    helioLon0Deg: 164,
    helioIncDeg: 10.59,
    orbitalPeriodDays: 1681.6,
    orbitalVelocityKms: 17.9,
    axialTiltDeg: 4.0,
    rotationSpeed: 0.11,
    color: "#9a958e",
    agency: "Main Asteroid Belt",
    description: "Largest body in the Main Asteroid Belt with bright salt deposits in Occator Crater.",
  },
  {
    id: "pluto",
    name: "Pluto",
    category: "planet",
    isDwarf: true,
    type: "Kuiper Belt Dwarf Planet",
    parentId: "sun",
    astroBody: "Pluto",
    radiusKm: 1188.3,
    sceneRadius: 3.4,
    orbitAu: 39.48,
    orbitalVelocityKms: 4.67,
    axialTiltDeg: 122.53,
    rotationSpeed: -0.02,
    color: "#cfc2b4",
    agency: "Kuiper Belt",
    description: "Icy dwarf planet featuring the bright nitrogen glacier basin Sputnik Planitia.",
  },
  {
    id: "charon",
    name: "Charon",
    category: "moons",
    type: "Plutonian Binary Moon",
    parentId: "pluto",
    radiusKm: 606.0,
    sceneRadius: 1.75,
    localOrbitSceneRadius: 11.5,
    localOrbitKm: 19591,
    periodHours: 153.29,
    inclinationDeg: 0.08,
    phase0: 2.2,
    orbitalVelocityKms: 0.21,
    color: "#b4aba4",
    agency: "Pluto–Charon System",
    description: "Pluto's massive tidally locked companion with the dark reddish Mordor Macula polar cap.",
  },
  {
    id: "styx",
    name: "Styx",
    category: "moons",
    type: "Plutonian Inner Moon",
    parentId: "pluto",
    radiusKm: 5.5,
    sceneRadius: 0.36,
    irregular: true,
    fallbackTexture: "mimas",
    localOrbitSceneRadius: 16.5,
    localOrbitKm: 42656,
    periodHours: 483.88,
    inclinationDeg: 0.81,
    phase0: 0.9,
    orbitalVelocityKms: 0.15,
    color: "#d1d5db",
    agency: "Pluto System",
    description: "Smallest known moon of Pluto, a bright icy body tumbling chaotically between Charon and Nix.",
  },
  {
    id: "nix",
    name: "Nix",
    category: "moons",
    type: "Plutonian Moon",
    parentId: "pluto",
    radiusKm: 19.0,
    sceneRadius: 0.48,
    irregular: true,
    fallbackTexture: "rhea",
    localOrbitSceneRadius: 20.5,
    localOrbitKm: 48694,
    periodHours: 596.49,
    inclinationDeg: 0.13,
    phase0: 3.7,
    orbitalVelocityKms: 0.14,
    color: "#e2e8f0",
    agency: "Pluto System",
    description: "Jellybean-shaped water-ice moon of Pluto sporting a distinct reddish impact crater mapped by New Horizons.",
  },
  {
    id: "kerberos",
    name: "Kerberos",
    category: "moons",
    type: "Plutonian Moon",
    parentId: "pluto",
    radiusKm: 6.0,
    sceneRadius: 0.38,
    irregular: true,
    fallbackTexture: "charon",
    localOrbitSceneRadius: 24.5,
    localOrbitKm: 57783,
    periodHours: 772.01,
    inclinationDeg: 0.39,
    phase0: 5.1,
    orbitalVelocityKms: 0.13,
    color: "#cbd5e1",
    agency: "Pluto System",
    description: "Double-lobed icy moon of Pluto likely formed by the gentle merger of two smaller icy bodies.",
  },
  {
    id: "hydra",
    name: "Hydra",
    category: "moons",
    type: "Plutonian Outer Moon",
    parentId: "pluto",
    radiusKm: 20.5,
    sceneRadius: 0.52,
    irregular: true,
    fallbackTexture: "enceladus",
    localOrbitSceneRadius: 29.0,
    localOrbitKm: 64738,
    periodHours: 916.9,
    inclinationDeg: 0.24,
    phase0: 1.5,
    orbitalVelocityKms: 0.12,
    color: "#f1f5f9",
    agency: "Pluto System",
    description: "Pluto's outermost known moon, spinning rapidly every 10 hours with a highly reflective water-ice surface.",
  },
  {
    id: "haumea",
    name: "Haumea",
    category: "planet",
    isDwarf: true,
    type: "Kuiper Belt Dwarf Planet",
    parentId: "sun",
    astroBody: null,
    radiusKm: 780,
    sceneRadius: 2.5,
    orbitAu: 43.13,
    helioLon0Deg: 212,
    helioIncDeg: 28.2,
    orbitalPeriodDays: 103774,
    orbitalVelocityKms: 4.53,
    axialTiltDeg: 126,
    rotationSpeed: 0.22,
    color: "#dce3ea",
    agency: "Kuiper Belt",
    description: "Rapidly spinning elongated icy dwarf planet beyond Neptune with a faint ring.",
  },
  {
    id: "namaka",
    name: "Namaka",
    category: "moons",
    type: "Haumean Inner Moon",
    parentId: "haumea",
    radiusKm: 85,
    sceneRadius: 0.45,
    irregular: true,
    fallbackTexture: "rhea",
    localOrbitSceneRadius: 9.5,
    localOrbitKm: 25657,
    periodHours: 438.67,
    inclinationDeg: 13.0,
    phase0: 1.2,
    orbitalVelocityKms: 0.1,
    color: "#dbeafe",
    agency: "Haumea System",
    description: "Smaller inner icy moon of Haumea orbiting in an eccentric, inclined path perturbed by Hiʻiaka.",
  },
  {
    id: "hiiaka",
    name: "Hiʻiaka",
    category: "moons",
    type: "Haumean Outer Moon",
    parentId: "haumea",
    radiusKm: 155,
    sceneRadius: 0.65,
    fallbackTexture: "enceladus",
    localOrbitSceneRadius: 15.5,
    localOrbitKm: 49880,
    periodHours: 1178.9,
    inclinationDeg: 1.0,
    phase0: 4.1,
    orbitalVelocityKms: 0.07,
    color: "#e2e8f0",
    agency: "Haumea System",
    description: "Larger outer moon of Haumea covered in pure crystalline water ice blasted off during an ancient giant impact.",
  },
  {
    id: "makemake",
    name: "Makemake",
    category: "planet",
    isDwarf: true,
    type: "Kuiper Belt Dwarf Planet",
    parentId: "sun",
    astroBody: null,
    radiusKm: 715,
    sceneRadius: 2.4,
    orbitAu: 45.79,
    helioLon0Deg: 189,
    helioIncDeg: 29.0,
    orbitalPeriodDays: 111845,
    orbitalVelocityKms: 4.42,
    axialTiltDeg: 29,
    rotationSpeed: 0.05,
    color: "#c99f86",
    agency: "Kuiper Belt",
    description: "Reddish methane-ice covered classical Kuiper Belt dwarf planet.",
  },
  {
    id: "mk2",
    name: "MK 2",
    fullName: "S/2015 (136472) 1 (MK 2)",
    category: "moons",
    type: "Makemakean Moon",
    parentId: "makemake",
    radiusKm: 88,
    sceneRadius: 0.48,
    irregular: true,
    fallbackTexture: "phobos",
    localOrbitSceneRadius: 10.5,
    localOrbitKm: 21000,
    periodHours: 297.6,
    inclinationDeg: 0.5,
    phase0: 2.6,
    orbitalVelocityKms: 0.12,
    color: "#78716c",
    agency: "Makemake System",
    description: "Charcoal-dark moon discovered by Hubble orbiting Makemake every 12.4 days.",
  },
  {
    id: "eris",
    name: "Eris",
    category: "planet",
    isDwarf: true,
    type: "Scattered-Disc Dwarf Planet",
    parentId: "sun",
    astroBody: null,
    radiusKm: 1163,
    sceneRadius: 3.1,
    orbitAu: 67.78,
    helioLon0Deg: 24,
    helioIncDeg: 44.0,
    orbitalPeriodDays: 204199,
    orbitalVelocityKms: 3.43,
    axialTiltDeg: 78,
    rotationSpeed: 0.04,
    color: "#e2e7ee",
    agency: "Scattered Disc",
    description: "Most massive known dwarf planet in the outer Solar System, coated in reflective methane frost.",
  },
  {
    id: "dysnomia",
    name: "Dysnomia",
    category: "moons",
    type: "Eridian Moon",
    parentId: "eris",
    radiusKm: 350,
    sceneRadius: 0.92,
    fallbackTexture: "charon",
    localOrbitSceneRadius: 13.5,
    localOrbitKm: 37273,
    periodHours: 378.96,
    inclinationDeg: 0.2,
    phase0: 3.3,
    orbitalVelocityKms: 0.17,
    color: "#9ca3af",
    agency: "Eris–Dysnomia System",
    description: "Dark icy moon of Eris — the second-largest known moon of any dwarf planet after Charon.",
  },
];

export const BODY_BY_ID = new Map(CELESTIAL_BODIES.map((b) => [b.id, b]));

/**
 * Active 2026 Planetary Orbiters, Lagrange Observatories, and Deep-Space Probes.
 * Orbits are parameterized cleanly around their parent body (or heliocentric coordinates).
 */
export const ACTIVE_MISSIONS = [
  // === MOON ORBITERS (7) ===
  {
    id: "lro",
    name: "LRO",
    fullName: "Lunar Reconnaissance Orbiter",
    category: "probes",
    type: "Lunar Polar Orbiter",
    parentId: "moon",
    agency: "NASA",
    noradId: "35315",
    altitudeKm: 50,
    orbitalVelocityKms: 1.65,
    orbitRadius: 4.15,
    inclinationDeg: 89.5,
    raanDeg: 18,
    periodSec: 46,
    phase0: 0.4,
    color: "#7dd3fc",
    description: "High-resolution lunar mapping orbiter continuously imaging the Moon since 2009.",
  },
  {
    id: "chandrayaan-2",
    name: "Chandrayaan-2 Orbiter",
    fullName: "Chandrayaan-2 Lunar Orbiter",
    category: "probes",
    type: "Lunar Polar Orbiter",
    parentId: "moon",
    agency: "ISRO",
    noradId: "44441",
    altitudeKm: 100,
    orbitalVelocityKms: 1.63,
    orbitRadius: 4.55,
    inclinationDeg: 89.8,
    raanDeg: 72,
    periodSec: 52,
    phase0: 1.85,
    color: "#fbbf24",
    description: "ISRO polar orbiter mapping lunar south-pole water ice and surface mineralogy.",
  },
  {
    id: "danuri",
    name: "Danuri (KPLO)",
    fullName: "Korea Pathfinder Lunar Orbiter",
    category: "probes",
    type: "Lunar Polar Orbiter",
    parentId: "moon",
    agency: "KARI / NASA",
    noradId: "53365",
    altitudeKm: 100,
    orbitalVelocityKms: 1.63,
    orbitRadius: 4.85,
    inclinationDeg: 90.0,
    raanDeg: 132,
    periodSec: 56,
    phase0: 3.1,
    color: "#38bdf8",
    description: "South Korea's first lunar orbiter carrying ShadowCam to image permanently shadowed craters.",
  },
  {
    id: "capstone",
    name: "CAPSTONE",
    fullName: "Cislunar Autonomous Positioning System",
    category: "probes",
    type: "NRHO Lunar Pathfinder",
    parentId: "moon",
    agency: "NASA / Advanced Space",
    noradId: "52945",
    altitudeKm: 3400,
    orbitalVelocityKms: 1.12,
    orbitRadius: 7.4,
    eccentricity: 0.48,
    inclinationDeg: 84,
    raanDeg: 210,
    periodSec: 88,
    phase0: 0.9,
    color: "#a78bfa",
    description: "Testing the Near-Rectilinear Halo Orbit planned for NASA's Lunar Gateway.",
  },
  {
    id: "queqiao-2",
    name: "Queqiao-2",
    fullName: "Queqiao-2 Lunar Relay Satellite",
    category: "probes",
    type: "Elliptical Frozen Relay Orbit",
    parentId: "moon",
    agency: "CNSA",
    noradId: "59298",
    altitudeKm: 8600,
    orbitalVelocityKms: 0.95,
    orbitRadius: 8.6,
    eccentricity: 0.55,
    inclinationDeg: 54.8,
    raanDeg: 285,
    periodSec: 96,
    phase0: 4.5,
    color: "#fb7185",
    description: "Communications relay linking lunar far-side and south-pole missions with Earth.",
  },
  {
    id: "tiandu-1",
    name: "Tiandu-1",
    fullName: "Tiandu-1 Lunar Comms/Nav Testbed",
    category: "probes",
    type: "Lunar Comms & Nav Orbiter",
    parentId: "moon",
    agency: "CNSA / DSEL",
    noradId: "59299",
    altitudeKm: 2200,
    orbitalVelocityKms: 1.24,
    orbitRadius: 6.1,
    eccentricity: 0.35,
    inclinationDeg: 62,
    raanDeg: 255,
    periodSec: 74,
    phase0: 2.3,
    color: "#f472b6",
    description: "Formation-flying pathfinder testing lunar navigation and laser ranging.",
  },
  {
    id: "tiandu-2",
    name: "Tiandu-2",
    fullName: "Tiandu-2 Lunar Comms/Nav Testbed",
    category: "probes",
    type: "Lunar Comms & Nav Orbiter",
    parentId: "moon",
    agency: "CNSA / DSEL",
    noradId: "59300",
    altitudeKm: 2200,
    orbitalVelocityKms: 1.24,
    orbitRadius: 6.1,
    eccentricity: 0.35,
    inclinationDeg: 62,
    raanDeg: 255,
    periodSec: 74,
    phase0: 2.75,
    color: "#f9a8d4",
    description: "Companion lunar relay testbed paired with Tiandu-1 in high lunar orbit.",
  },

  // === SUN & LAGRANGE POINTS (6) ===
  {
    id: "parker-solar-probe",
    name: "Parker Solar Probe",
    fullName: "NASA Parker Solar Probe",
    category: "probes",
    type: "Heliocentric Solar Corona Probe",
    parentId: "sun",
    agency: "NASA / JHUAPL",
    noradId: "43592",
    altitudeKm: 6160000,
    orbitalVelocityKms: 192.0,
    orbitRadius: 72,
    eccentricity: 0.58,
    inclinationDeg: 3.4,
    raanDeg: 40,
    periodSec: 110,
    phase0: 1.1,
    color: "#fb923c",
    description: "Fastest human-made spacecraft, diving directly through the Sun's outer corona.",
  },
  {
    id: "solar-orbiter",
    name: "Solar Orbiter",
    fullName: "ESA / NASA Solar Orbiter",
    category: "probes",
    type: "Inclined Heliophysics Orbiter",
    parentId: "sun",
    agency: "ESA / NASA",
    noradId: "45167",
    altitudeKm: 42000000,
    orbitalVelocityKms: 54.0,
    orbitRadius: 155,
    eccentricity: 0.38,
    inclinationDeg: 18.0,
    raanDeg: 195,
    periodSec: 180,
    phase0: 4.1,
    color: "#facc15",
    description: "Climbing above the ecliptic plane to capture the first close-up views of the solar poles.",
  },
  {
    id: "jwst",
    name: "JWST",
    fullName: "James Webb Space Telescope",
    category: "probes",
    type: "Sun–Earth L2 Halo Observatory",
    parentId: "earth",
    lagrange: "L2",
    agency: "NASA / ESA / CSA",
    noradId: "50463",
    altitudeKm: 1500000,
    orbitalVelocityKms: 30.1,
    orbitRadius: 102,
    haloRadius: 4.5,
    periodSec: 70,
    phase0: 0.6,
    color: "#fde047",
    description: "6.5-meter infrared space telescope orbiting the Sun–Earth L2 point 1.5M km away.",
  },
  {
    id: "euclid",
    name: "Euclid",
    fullName: "ESA Euclid Dark-Universe Telescope",
    category: "probes",
    type: "Sun–Earth L2 Cosmology Observatory",
    parentId: "earth",
    lagrange: "L2",
    agency: "ESA",
    noradId: "57219",
    altitudeKm: 1500000,
    orbitalVelocityKms: 30.1,
    orbitRadius: 102,
    haloRadius: 6.2,
    periodSec: 84,
    phase0: 3.4,
    color: "#38bdf8",
    description: "Mapping billions of galaxies across 10 billion years of cosmic history from L2.",
  },
  {
    id: "soho",
    name: "SOHO",
    fullName: "Solar & Heliospheric Observatory",
    category: "probes",
    type: "Sun–Earth L1 Solar Observatory",
    parentId: "earth",
    lagrange: "L1",
    agency: "ESA / NASA",
    noradId: "23726",
    altitudeKm: 1500000,
    orbitalVelocityKms: 29.5,
    orbitRadius: 92,
    haloRadius: 4.0,
    periodSec: 64,
    phase0: 1.5,
    color: "#fbbf24",
    description: "Continuous solar coronagraph and space-weather sentinel stationed at Sun–Earth L1.",
  },
  {
    id: "dscovr",
    name: "DSCOVR",
    fullName: "Deep Space Climate Observatory",
    category: "probes",
    type: "Sun–Earth L1 Space Weather Monitor",
    parentId: "earth",
    lagrange: "L1",
    agency: "NOAA / NASA",
    noradId: "40390",
    altitudeKm: 1500000,
    orbitalVelocityKms: 29.5,
    orbitRadius: 92,
    haloRadius: 5.5,
    periodSec: 76,
    phase0: 4.7,
    color: "#34d399",
    description: "Real-time solar wind warning satellite and full-disc sunlit Earth imager at L1.",
  },
  {
    id: "swfo-l1",
    name: "SWFO-L1",
    fullName: "NOAA Space Weather Follow On – L1",
    category: "probes",
    type: "Sun–Earth L1 Operational Coronagraph",
    parentId: "earth",
    lagrange: "L1",
    agency: "NOAA / NASA",
    noradId: "65620",
    altitudeKm: 1500000,
    orbitalVelocityKms: 29.5,
    orbitRadius: 92,
    haloRadius: 6.8,
    periodSec: 82,
    phase0: 2.9,
    color: "#fb923c",
    description: "Next-generation operational solar wind and coronal mass ejection sentinel at Sun–Earth L1.",
  },
  {
    id: "proba-3",
    name: "Proba-3",
    fullName: "ESA Proba-3 Precision Formation Coronagraph",
    category: "probes",
    type: "Twin-Craft Solar Eclipse Observatory",
    parentId: "earth",
    solarSector: true,
    agency: "ESA",
    noradId: "62266",
    altitudeKm: 60530,
    orbitalVelocityKms: 2.9,
    orbitRadius: 34.5,
    eccentricity: 0.62,
    inclinationDeg: 59.0,
    raanDeg: 118,
    periodSec: 82,
    phase0: 0.8,
    color: "#fde047",
    description: "Precision millimeter-accuracy twin spacecraft creating artificial solar eclipses in high Earth orbit.",
  },

  // === MERCURY (1) ===
  {
    id: "bepicolombo",
    name: "BepiColombo",
    fullName: "ESA / JAXA BepiColombo",
    category: "probes",
    type: "Mercury Polar Orbiter",
    parentId: "mercury",
    agency: "ESA / JAXA",
    noradId: "43653",
    altitudeKm: 480,
    orbitalVelocityKms: 2.95,
    orbitRadius: 6.4,
    eccentricity: 0.25,
    inclinationDeg: 88,
    raanDeg: 35,
    periodSec: 54,
    phase0: 0.8,
    color: "#67e8f9",
    description: "Dual-orbiter mission (MPO & Mio) studying Mercury's iron core and magnetosphere.",
  },

  // === MARS ORBITERS (6) ===
  {
    id: "mro",
    name: "Mars Reconnaissance Orbiter",
    fullName: "NASA MRO",
    category: "probes",
    type: "Mars Low Polar Orbiter",
    parentId: "mars",
    agency: "NASA",
    noradId: "28768",
    altitudeKm: 280,
    orbitalVelocityKms: 3.42,
    orbitRadius: 7.4,
    inclinationDeg: 92.6,
    raanDeg: 15,
    periodSec: 44,
    phase0: 0.3,
    color: "#7dd3fc",
    description: "HiRISE imaging orbiter and primary high-bandwidth relay for Martian rovers.",
  },
  {
    id: "mars-express",
    name: "Mars Express",
    fullName: "ESA Mars Express",
    category: "probes",
    type: "Elliptical Mars Orbiter",
    parentId: "mars",
    agency: "ESA",
    noradId: "27816",
    altitudeKm: 4200,
    orbitalVelocityKms: 2.35,
    orbitRadius: 9.8,
    eccentricity: 0.45,
    inclinationDeg: 86.3,
    raanDeg: 78,
    periodSec: 68,
    phase0: 1.9,
    color: "#93c5fd",
    description: "European Mars orbiter mapping subsurface radar ice deposits since 2003.",
  },
  {
    id: "maven",
    name: "MAVEN",
    fullName: "Mars Atmosphere & Volatile Evolution",
    category: "probes",
    type: "Elliptical Upper-Atmosphere Orbiter",
    parentId: "mars",
    agency: "NASA",
    noradId: "39378",
    altitudeKm: 2400,
    orbitalVelocityKms: 2.75,
    orbitRadius: 8.8,
    eccentricity: 0.38,
    inclinationDeg: 75.0,
    raanDeg: 145,
    periodSec: 58,
    phase0: 3.1,
    color: "#c084fc",
    description: "Measuring solar wind stripping of Mars's ancient atmosphere.",
  },
  {
    id: "tgo",
    name: "Trace Gas Orbiter",
    fullName: "ExoMars Trace Gas Orbiter (TGO)",
    category: "probes",
    type: "Circular Mars Science Orbiter",
    parentId: "mars",
    agency: "ESA",
    noradId: "41382",
    altitudeKm: 400,
    orbitalVelocityKms: 3.36,
    orbitRadius: 7.9,
    inclinationDeg: 74.0,
    raanDeg: 215,
    periodSec: 48,
    phase0: 4.5,
    color: "#34d399",
    description: "Inventorying Martian atmospheric trace gases and subsurface hydrogen.",
  },
  {
    id: "tianwen-1",
    name: "Tianwen-1",
    fullName: "CNSA Tianwen-1 Mars Orbiter",
    category: "probes",
    type: "Mars Polar Science Orbiter",
    parentId: "mars",
    agency: "CNSA",
    noradId: "45935",
    altitudeKm: 5200,
    orbitalVelocityKms: 2.15,
    orbitRadius: 10.6,
    eccentricity: 0.5,
    inclinationDeg: 86.9,
    raanDeg: 280,
    periodSec: 74,
    phase0: 5.5,
    color: "#fb7185",
    description: "China's first Mars orbiter conducting global radar and high-res topography.",
  },
  {
    id: "hope",
    name: "Hope (EMM)",
    fullName: "Emirates Mars Mission",
    category: "probes",
    type: "High Equatorial Weather Orbiter",
    parentId: "mars",
    agency: "UAESA / MBRSC",
    noradId: "45918",
    altitudeKm: 31500,
    orbitalVelocityKms: 1.48,
    orbitRadius: 14.5,
    eccentricity: 0.28,
    inclinationDeg: 25.0,
    raanDeg: 325,
    periodSec: 94,
    phase0: 2.4,
    color: "#fbbf24",
    description: "First global Martian weather satellite capturing full-planet diurnal cycles.",
  },
  {
    id: "mangalyaan",
    name: "Mangalyaan (MOM)",
    fullName: "ISRO Mars Orbiter Mission (Mangalyaan)",
    category: "probes",
    type: "Historic Mars Elliptical Orbiter",
    parentId: "mars",
    agency: "ISRO",
    noradId: "39370",
    launchDateIso: "2013-11-05",
    altitudeKm: 4200,
    orbitalVelocityKms: 2.25,
    orbitRadius: 12.2,
    eccentricity: 0.56,
    inclinationDeg: 150.0,
    raanDeg: 248,
    periodSec: 78,
    phase0: 0.95,
    color: "#fb923c",
    description:
      "India's landmark first interplanetary mission, reaching Mars on its maiden attempt via six Earth orbit-raising slingshots.",
  },
  {
    id: "escapade",
    name: "ESCAPADE",
    fullName: "NASA ESCAPADE (Blue & Gold Twin Orbiters)",
    category: "probes",
    type: "Twin Mars Magnetosphere Orbiters",
    parentId: "mars",
    agency: "NASA / UC Berkeley / Rocket Lab",
    noradId: "66012",
    altitudeKm: 3400,
    orbitalVelocityKms: 2.58,
    orbitRadius: 11.4,
    eccentricity: 0.42,
    inclinationDeg: 65.0,
    raanDeg: 182,
    periodSec: 66,
    phase0: 4.9,
    color: "#60a5fa",
    description: "Twin smallsats capturing real-time stereo measurements of solar wind interaction with Mars's magnetosphere.",
  },

  // === CERES (1 HISTORIC ORBITER) ===
  {
    id: "dawn-ceres",
    name: "Dawn (Historic)",
    fullName: "NASA Dawn Ceres Orbiter (Retired 2018)",
    category: "probes",
    type: "Historic Ion-Propulsion Ceres Orbiter",
    parentId: "ceres",
    agency: "NASA / JPL",
    noradId: "32056",
    altitudeKm: 35,
    orbitalVelocityKms: 0.34,
    orbitRadius: 4.4,
    eccentricity: 0.42,
    inclinationDeg: 89.0,
    raanDeg: 55,
    periodSec: 52,
    phase0: 1.4,
    color: "#94a3b8",
    description: "First spacecraft to orbit two extraterrestrial bodies (Vesta & Ceres); remains in a silent permanent quarantine orbit around Ceres.",
  },

  // === JUPITER & EN ROUTE (3) ===
  {
    id: "juno",
    name: "Juno",
    fullName: "NASA Juno Jupiter Orbiter",
    category: "probes",
    type: "Jovian Polar Orbiter",
    parentId: "jupiter",
    agency: "NASA / JPL",
    noradId: "37773",
    altitudeKm: 4200,
    orbitalVelocityKms: 48.5,
    orbitRadius: 27,
    eccentricity: 0.62,
    inclinationDeg: 89.8,
    raanDeg: 40,
    periodSec: 86,
    phase0: 0.9,
    color: "#38bdf8",
    description: "Polar-orbiting probe peering beneath Jupiter's clouds and flying past Io & Europa.",
  },
  {
    id: "europa-clipper",
    name: "Europa Clipper",
    fullName: "NASA Europa Clipper (En Route)",
    category: "probes",
    type: "Interplanetary Cruise → Jupiter",
    parentId: "sun",
    heliocentricAu: 2.35,
    helioLonDeg: 38,
    helioLatDeg: 2.1,
    agency: "NASA / JPL",
    altitudeKm: 351500000,
    orbitalVelocityKms: 21.8,
    color: "#67e8f9",
    description: "En route to Jupiter to perform ~50 close flybys of ocean moon Europa.",
  },
  {
    id: "juice",
    name: "JUICE",
    fullName: "ESA Jupiter Icy Moons Explorer",
    category: "probes",
    type: "Interplanetary Cruise → Jupiter",
    parentId: "sun",
    heliocentricAu: 1.85,
    helioLonDeg: 145,
    helioLatDeg: -1.8,
    agency: "ESA",
    altitudeKm: 276700000,
    orbitalVelocityKms: 25.4,
    color: "#93c5fd",
    description: "Gravity-assist cruise toward Jupiter's icy moons Ganymede, Callisto, and Europa.",
  },

  // === ASTEROIDS & OUTER SOLAR SYSTEM (8) ===
  {
    id: "hera",
    name: "Hera",
    fullName: "ESA Hera (Didymos–Dimorphos)",
    category: "probes",
    type: "Binary Asteroid Explorer",
    parentId: "sun",
    heliocentricAu: 1.62,
    helioLonDeg: 215,
    helioLatDeg: 3.4,
    agency: "ESA",
    altitudeKm: 242300000,
    orbitalVelocityKms: 23.1,
    color: "#a78bfa",
    description: "Inspecting the DART kinetic impact crater on asteroid Dimorphos.",
  },
  {
    id: "psyche",
    name: "Psyche",
    fullName: "NASA Psyche Metal-Asteroid Mission",
    category: "probes",
    type: "Main Belt Electric-Propulsion Probe",
    parentId: "sun",
    heliocentricAu: 2.72,
    helioLonDeg: 302,
    helioLatDeg: 3.1,
    agency: "NASA / JPL",
    altitudeKm: 406900000,
    orbitalVelocityKms: 17.9,
    color: "#fbbf24",
    description: "Cruising toward metal-rich asteroid 16 Psyche in the outer Main Belt.",
  },
  {
    id: "lucy",
    name: "Lucy",
    fullName: "NASA Lucy Trojan Asteroid Mission",
    category: "probes",
    type: "Jupiter Trojan Tour Probe",
    parentId: "sun",
    heliocentricAu: 4.18,
    helioLonDeg: 82,
    helioLatDeg: 5.5,
    agency: "NASA / SwRI",
    altitudeKm: 625300000,
    orbitalVelocityKms: 14.6,
    color: "#f472b6",
    description: "First mission visiting Jupiter's L4 and L5 Trojan asteroid swarms.",
  },
  {
    id: "osiris-apex",
    name: "OSIRIS-APEX",
    fullName: "NASA OSIRIS-APEX (→ Apophis)",
    category: "probes",
    type: "Near-Earth Asteroid Rendezvous",
    parentId: "sun",
    heliocentricAu: 1.12,
    helioLonDeg: 332,
    helioLatDeg: 1.9,
    agency: "NASA / UArizona",
    altitudeKm: 167500000,
    orbitalVelocityKms: 28.4,
    color: "#34d399",
    description: "Extended Bennu spacecraft heading to study asteroid Apophis during its 2029 flyby.",
  },
  {
    id: "tianwen-2",
    name: "Tianwen-2",
    fullName: "CNSA Tianwen-2 (Kamoʻoalewa)",
    category: "probes",
    type: "Quasi-Satellite Sample Return",
    parentId: "sun",
    heliocentricAu: 1.06,
    helioLonDeg: 112,
    helioLatDeg: 4.2,
    agency: "CNSA",
    altitudeKm: 158500000,
    orbitalVelocityKms: 29.1,
    color: "#fb7185",
    description: "Sample-return probe targeting Earth's quasi-satellite asteroid Kamoʻoalewa.",
  },
  {
    id: "new-horizons",
    name: "New Horizons",
    fullName: "NASA New Horizons (Kuiper Belt)",
    category: "probes",
    type: "Kuiper Belt Explorer",
    parentId: "sun",
    heliocentricAu: 64.5,
    helioLonDeg: 295,
    helioLatDeg: 2.3,
    agency: "NASA / JHUAPL",
    altitudeKm: 9649000000,
    orbitalVelocityKms: 13.7,
    color: "#67e8f9",
    description: "Pluto & Arrokoth flyby spacecraft charting the distant Kuiper Belt.",
  },
  {
    id: "voyager-1",
    name: "Voyager 1",
    fullName: "NASA Voyager 1 (Interstellar)",
    category: "probes",
    type: "Interstellar Space Probe",
    parentId: "sun",
    heliocentricAu: 168.5,
    helioLonDeg: 256,
    helioLatDeg: 34.9,
    agency: "NASA / JPL",
    altitudeKm: 25207000000,
    orbitalVelocityKms: 16.99,
    color: "#f8fafc",
    description: "Farthest human-made object from Earth, cruising through interstellar space since 2012.",
  },
  {
    id: "voyager-2",
    name: "Voyager 2",
    fullName: "NASA Voyager 2 (Interstellar)",
    category: "probes",
    type: "Interstellar Space Probe",
    parentId: "sun",
    heliocentricAu: 141.0,
    helioLonDeg: 291,
    helioLatDeg: -38.5,
    agency: "NASA / JPL",
    altitudeKm: 21093000000,
    orbitalVelocityKms: 15.37,
    color: "#cbd5e1",
    description: "Only spacecraft to visit all four giant planets, now measuring the interstellar medium.",
  },
];

export const MISSION_BY_ID = new Map(ACTIVE_MISSIONS.map((m) => [m.id, m]));

export const SPACECRAFT_LAUNCH_ISO = {
  // Earth stations & observatories
  iss: "1998-11-20",
  tiangong: "2021-04-29",
  hubble: "1990-04-24",
  // Lunar orbiters
  lro: "2009-06-18",
  "chandrayaan-2": "2019-07-22",
  danuri: "2022-08-04",
  capstone: "2022-06-28",
  "queqiao-2": "2024-03-20",
  "tiandu-1": "2024-03-20",
  "tiandu-2": "2024-03-20",
  // Solar & Lagrange
  "parker-solar-probe": "2018-08-12",
  "solar-orbiter": "2020-02-10",
  jwst: "2021-12-25",
  euclid: "2023-07-01",
  soho: "1995-12-02",
  dscovr: "2015-02-11",
  "swfo-l1": "2025-09-24",
  "proba-3": "2024-12-05",
  // Mercury
  bepicolombo: "2018-10-20",
  // Mars
  "mars-express": "2003-06-02",
  mro: "2005-08-12",
  mangalyaan: "2013-11-05",
  maven: "2013-11-18",
  tgo: "2016-03-14",
  hope: "2020-07-19",
  "tianwen-1": "2020-07-23",
  escapade: "2025-11-13",
  // Ceres & Jupiter
  "dawn-ceres": "2007-09-27",
  juno: "2011-08-05",
  "europa-clipper": "2024-10-14",
  juice: "2023-04-14",
  // Asteroids & Outer Solar System
  hera: "2024-10-07",
  psyche: "2023-10-13",
  lucy: "2021-10-16",
  "osiris-apex": "2016-09-08",
  "tianwen-2": "2025-05-28",
  "new-horizons": "2006-01-19",
  "voyager-1": "1977-09-05",
  "voyager-2": "1977-08-20",
};

const GROUP_FALLBACK_LAUNCH_YEAR = {
  starlink: 2019,
  "gps-ops": 1990,
  weather: 1995,
  geo: 1985,
  stations: 1998,
  science: 1990,
  visual: 1998,
  "cosmos-1408-debris": 2021,
  "fengyun-1c-debris": 2007,
  "cosmos-2251-debris": 2009,
  "iridium-33-debris": 2009,
};

const launchMsCache = new Map();

export function getSpacecraftLaunchDateMs(objOrId) {
  if (!objOrId) return -Infinity;
  const id = typeof objOrId === "string" ? objOrId : objOrId.id;
  if (id && launchMsCache.has(id)) return launchMsCache.get(id);

  let ms = null;
  if (id && SPACECRAFT_LAUNCH_ISO[id]) {
    ms = Date.parse(`${SPACECRAFT_LAUNCH_ISO[id]}T00:00:00Z`);
  } else if (typeof objOrId === "object") {
    if (objOrId.launchDateIso) {
      ms = Date.parse(`${objOrId.launchDateIso}T00:00:00Z`);
    } else {
      const sat = objOrId.rawSat || objOrId;
      const intldesg = sat?.satrec?.intldesg;
      if (typeof intldesg === "string" && intldesg.length >= 2) {
        const yy = Number.parseInt(intldesg.slice(0, 2), 10);
        if (Number.isFinite(yy)) {
          const year = yy >= 57 ? 1900 + yy : 2000 + yy;
          ms = Date.UTC(year, 0, 1);
        }
      }
      if (ms === null && sat?.group && GROUP_FALLBACK_LAUNCH_YEAR[sat.group]) {
        ms = Date.UTC(GROUP_FALLBACK_LAUNCH_YEAR[sat.group], 0, 1);
      }
    }
  }

  const resolved = Number.isFinite(ms) ? ms : Date.UTC(1990, 0, 1);
  if (id) launchMsCache.set(id, resolved);
  return resolved;
}

export function isSpacecraftLaunchedAt(objOrId, date) {
  if (!date) return true;
  if (typeof objOrId === "object" && objOrId) {
    const cat = objOrId.category;
    if (cat === "star" || cat === "planet" || cat === "moons" || cat === "meteors") {
      return true;
    }
  }
  const launchMs = getSpacecraftLaunchDateMs(objOrId);
  return date.getTime() >= launchMs;
}

const _keplerScratch = {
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

/**
 * Zero-allocation in-place Keplerian position updater for all Solar System planets,
 * dwarf planets, and moons at any Julian Date `simJD`.
 * Uses the exact same `SOLAR_SYSTEM_ELEMENTS` + `evalKeplerOrbitInto` engine as Outer Space.
 */
export function updateSolarSystemPositionsInPlace(positions, simJD, visualTimeSec = 0) {
  let sunEntry = positions.get("sun");
  if (!sunEntry) {
    sunEntry = { scene: [0, 0, 0], au: [0, 0, 0], distAu: 0, nu: 0, velocityKms: 0 };
    positions.set("sun", sunEntry);
  }
  sunEntry.scene[0] = 0;
  sunEntry.scene[1] = 0;
  sunEntry.scene[2] = 0;

  // 1. All 8 major planets + 5 dwarf planets via exact Kepler's 2nd & 3rd Law + Vis-Viva
  for (let i = 0; i < CELESTIAL_BODIES.length; i += 1) {
    const body = CELESTIAL_BODIES[i];
    if (body.category !== "planet") continue;
    const el = SOLAR_SYSTEM_ELEMENTS[body.id];
    if (!el) continue;

    evalKeplerOrbitInto(el, simJD, auToSceneRadius, _keplerScratch);

    let entry = positions.get(body.id);
    if (!entry) {
      entry = { scene: [0, 0, 0], au: [0, 0, 0], distAu: 0, nu: 0, velocityKms: 0 };
      positions.set(body.id, entry);
    }
    entry.scene[0] = _keplerScratch.sx;
    entry.scene[1] = _keplerScratch.sy;
    entry.scene[2] = _keplerScratch.sz;
    entry.au[0] = _keplerScratch.xAu;
    entry.au[1] = _keplerScratch.yAu;
    entry.au[2] = _keplerScratch.zAu;
    entry.distAu = _keplerScratch.rAU;
    entry.nu = _keplerScratch.nu;
    entry.velocityKms = _keplerScratch.velocityKms;
  }

  // 2. Moon around Earth (sidereal period 27.321661 d, inclination 5.145 deg, prograde CCW from +Y)
  const earthPos = positions.get("earth");
  const moonBody = BODY_BY_ID.get("moon");
  if (earthPos && moonBody) {
    const moonLon = wrap2Pi(
      3.81 + ((simJD - J2000_JD) / 27.321661) * Math.PI * 2
    );
    const moonInc = 5.145 * DEG2RAD;
    const moonSceneR = moonBody.localOrbitSceneRadius;
    const lx = Math.cos(moonLon) * moonSceneR;
    const lz = -Math.sin(moonLon) * moonSceneR;
    const ly = Math.sin(moonLon) * Math.sin(moonInc) * moonSceneR;
    const moonAuDist = 384400 / AU_KM;

    let mEntry = positions.get("moon");
    if (!mEntry) {
      mEntry = { scene: [0, 0, 0], au: [0, 0, 0], distAu: 0, nu: 0, velocityKms: 1.022 };
      positions.set("moon", mEntry);
    }
    mEntry.scene[0] = earthPos.scene[0] + lx;
    mEntry.scene[1] = earthPos.scene[1] + ly;
    mEntry.scene[2] = earthPos.scene[2] + lz;
    mEntry.au[0] = earthPos.au[0] + Math.cos(moonLon) * moonAuDist;
    mEntry.au[1] = earthPos.au[1] + Math.sin(moonLon) * Math.sin(moonInc) * moonAuDist;
    mEntry.au[2] = earthPos.au[2] - Math.sin(moonLon) * moonAuDist;
    mEntry.distAu = earthPos.distAu;
    mEntry.nu = moonLon;
    mEntry.velocityKms = 1.022;
  }

  // 3. Moons around Mars, Jupiter, Saturn, Neptune, Pluto, Haumea, Makemake & Eris
  // Smooth continuous prograde (or retrograde for Triton) motion capped to avoid high-speed strobing
  const daysSinceJ2000 = simJD - J2000_JD;
  for (let i = 0; i < CELESTIAL_BODIES.length; i += 1) {
    const body = CELESTIAL_BODIES[i];
    if (body.category !== "moons" || body.id === "moon") continue;
    const parent = positions.get(body.parentId);
    if (!parent) continue;

    const periodHours = body.periodHours || 48;
    const dirSign = periodHours < 0 ? -1 : 1;
    const absPeriodDays = Math.abs(periodHours) / 24;
    // Cap very short moon orbital rates visually so Galilean/Martian moons glide readably instead of strobing
    const visualAngle =
      absPeriodDays < 4.5 && visualTimeSec > 0
        ? (body.phase0 || 0) +
          dirSign * (visualTimeSec / Math.max(4.5, absPeriodDays * 4.2)) * Math.PI * 2
        : (body.phase0 || 0) + (daysSinceJ2000 / (periodHours / 24)) * Math.PI * 2;

    const angle = wrap2Pi(visualAngle);
    const inc = (body.inclinationDeg || 0) * DEG2RAD;
    const r = body.localOrbitSceneRadius;
    const lx = Math.cos(angle) * r;
    const lz = -Math.sin(angle) * r;
    const ly = Math.sin(angle) * Math.sin(inc) * r;
    const auOffset = (body.localOrbitKm || 500000) / AU_KM;

    let entry = positions.get(body.id);
    if (!entry) {
      entry = {
        scene: [0, 0, 0],
        au: [0, 0, 0],
        distAu: 0,
        nu: 0,
        velocityKms: body.orbitalVelocityKms || 0,
      };
      positions.set(body.id, entry);
    }
    entry.scene[0] = parent.scene[0] + lx;
    entry.scene[1] = parent.scene[1] + ly;
    entry.scene[2] = parent.scene[2] + lz;
    entry.au[0] = parent.au[0] + Math.cos(angle) * auOffset;
    entry.au[1] = parent.au[1] + Math.sin(angle) * Math.sin(inc) * auOffset;
    entry.au[2] = parent.au[2] - Math.sin(angle) * auOffset;
    entry.distAu = parent.distAu;
    entry.nu = angle;
    entry.velocityKms = body.orbitalVelocityKms || 0;
  }

  return positions;
}

/**
 * Compute heliocentric & local moon positions for all bodies at a Date (or Julian Date).
 */
export function computeSolarSystemPositions(dateOrJd = null) {
  const simJD =
    typeof dateOrJd === "number"
      ? dateOrJd
      : dateOrJd instanceof Date
        ? dateToJulianDate(dateOrJd)
        : getLiveJD();
  return updateSolarSystemPositionsInPlace(new Map(), simJD, 0);
}

/**
 * Compute live 3D scene position & AU vector for any active mission / probe.
 */
export function computeMissionPosition(mission, bodyPositions, elapsedSec) {
  const parent = bodyPositions.get(mission.parentId);
  if (!parent) return null;

  // Lagrange points L1 / L2 aligned strictly along the Sun–Earth axis
  if (mission.lagrange === "L1" || mission.lagrange === "L2") {
    const eScene = parent.scene;
    const eLen = Math.hypot(eScene[0], eScene[1], eScene[2]) || 1;
    const rx = eScene[0] / eLen;
    const ry = eScene[1] / eLen;
    const rz = eScene[2] / eLen;
    const sign = mission.lagrange === "L2" ? 1 : -1;
    const offsetScene = mission.orbitRadius || 96;
    const angle =
      (mission.phase0 || 0) + (elapsedSec / (mission.periodSec || 70)) * Math.PI * 2;
    const hr = mission.haloRadius || 4.5;
    // Perpendicular tangent basis around Sun-Earth vector for halo Lissajous orbit
    const tx = -rz;
    const tz = rx;
    const tLen = Math.hypot(tx, tz) || 1;
    const ux = tx / tLen;
    const uz = tz / tLen;

    const sx = eScene[0] + rx * sign * offsetScene + ux * Math.cos(angle) * hr;
    const sy = eScene[1] + ry * sign * offsetScene + Math.sin(angle) * hr * 0.8;
    const sz = eScene[2] + rz * sign * offsetScene + uz * Math.cos(angle) * hr;

    const lAu = 1500000 / AU_KM;
    return {
      scene: [sx, sy, sz],
      au: [
        parent.au[0] + rx * sign * lAu,
        parent.au[1] + ry * sign * lAu,
        parent.au[2] + rz * sign * lAu,
      ],
    };
  }

  // Heliocentric cruise / outer Solar System probes
  if (typeof mission.heliocentricAu === "number") {
    const lon = (mission.helioLonDeg || 0) * DEG2RAD + elapsedSec * 0.00015;
    const lat = (mission.helioLatDeg || 0) * DEG2RAD;
    const sceneR = auToSceneRadius(mission.heliocentricAu);
    const cosLat = Math.cos(lat);
    const dx = cosLat * Math.cos(lon);
    const dy = Math.sin(lat);
    const dz = -cosLat * Math.sin(lon);
    return {
      scene: [dx * sceneR, dy * sceneR * 0.55, dz * sceneR],
      au: [
        dx * mission.heliocentricAu,
        dy * mission.heliocentricAu,
        dz * mission.heliocentricAu,
      ],
    };
  }

  // Local planetary / lunar / solar Keplerian orbiter
  const a = mission.orbitRadius || 6;
  const e = mission.eccentricity || 0;
  const b = a * Math.sqrt(Math.max(0.2, 1 - e * e));
  const angle =
    (mission.phase0 || 0) + (elapsedSec / (mission.periodSec || 60)) * Math.PI * 2;
  const ox = Math.cos(angle) * a - a * e * 0.7;
  const oz = -Math.sin(angle) * b;

  const inc = (mission.inclinationDeg || 0) * DEG2RAD;
  const raan = (mission.raanDeg || 0) * DEG2RAD;

  // Rotate orbital plane by inclination around X, then RAAN around Y
  const y1 = -oz * Math.sin(inc);
  const z1 = oz * Math.cos(inc);
  const x2 = ox * Math.cos(raan) + z1 * Math.sin(raan);
  const z2 = -ox * Math.sin(raan) + z1 * Math.cos(raan);

  const auDist = ((mission.altitudeKm || 500) + 1800) / AU_KM;
  return {
    scene: [parent.scene[0] + x2, parent.scene[1] + y1, parent.scene[2] + z2],
    au: [
      parent.au[0] + (x2 / a) * auDist,
      parent.au[1] + (y1 / a) * auDist,
      parent.au[2] + (z2 / a) * auDist,
    ],
  };
}

// === EARTH ORBITAL SATELLITE & DEBRIS CATALOG (LIVE CELESTRAK GP + GRACEFUL FALLBACK) ===

const FALLBACK_KEY_TLES = [
  {
    catnr: "25544",
    id: "iss",
    name: "ISS (ZARYA)",
    group: "stations",
    category: "stations",
    agency: "NASA / Roscosmos / ESA / JAXA / CSA",
    line1: "1 25544U 98067A   26360.66968306  .00005637  00000+0  10664-3 0  9991",
    line2: "2 25544  51.6322  67.3895 0006565 170.3643 189.7473 15.50007816601598",
  },
  {
    catnr: "48274",
    id: "tiangong",
    name: "CSS (TIANGONG)",
    group: "stations",
    category: "stations",
    agency: "CNSA",
    line1: "1 48274U 21035A   26360.88300727  .00007913  00000+0  10106-3 0  9998",
    line2: "2 48274  41.4680 230.9529 0005742 144.7984 215.3234 15.59469632323261",
  },
  {
    catnr: "20580",
    id: "hubble",
    name: "HST (HUBBLE)",
    group: "science",
    category: "satellites",
    agency: "NASA / ESA",
    line1: "1 20580U 90037B   26360.86803429  .00002980  00000+0  84499-4 0  9997",
    line2: "2 20580  28.4712 201.7019 0002337 121.7083 238.3742 15.32696015818147",
  },
];

function buildFallbackEarthCatalog() {
  const out = [...FALLBACK_KEY_TLES];
  let seed = 82461;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Realistic synthetic Keplerian fallback shells used ONLY if backend/CelesTrak is unreachable
  const shells = [
    { prefix: "STARLINK-", count: 240, category: "satellites", group: "starlink", agency: "SpaceX Starlink", altMin: 530, altMax: 575, inc: 53.2 },
    { prefix: "GPS BIII-", count: 30, category: "satellites", group: "gps-ops", agency: "US Space Force (GPS)", altMin: 20150, altMax: 20250, inc: 55.0 },
    { prefix: "NOAA-", count: 22, category: "satellites", group: "weather", agency: "NOAA / EUMETSAT", altMin: 810, altMax: 870, inc: 98.7 },
    { prefix: "INTELSAT-", count: 44, category: "satellites", group: "geo", agency: "GEO Belt Operators", altMin: 35760, altMax: 35810, inc: 0.8 },
    { prefix: "COSMOS 1408 DEB ", count: 45, category: "debris", group: "cosmos-1408-debris", agency: "Cosmos-1408 ASAT Debris", altMin: 450, altMax: 640, inc: 82.6 },
    { prefix: "FENGYUN 1C DEB ", count: 45, category: "debris", group: "fengyun-1c-debris", agency: "Fengyun-1C Debris", altMin: 740, altMax: 960, inc: 98.9 },
    { prefix: "COSMOS 2251 DEB ", count: 40, category: "debris", group: "cosmos-2251-debris", agency: "Cosmos-2251 Debris", altMin: 720, altMax: 880, inc: 74.0 },
    { prefix: "IRIDIUM 33 DEB ", count: 40, category: "debris", group: "iridium-33-debris", agency: "Iridium-33 Debris", altMin: 740, altMax: 840, inc: 86.4 },
  ];

  let fakeCat = 70000;
  for (const sh of shells) {
    for (let i = 0; i < sh.count; i += 1) {
      fakeCat += 1;
      const altKm = sh.altMin + rand() * (sh.altMax - sh.altMin);
      const rKm = EARTH_RADIUS_KM + altKm;
      const velKms = Math.sqrt(398600.4418 / rKm);
      const periodMin = (2 * Math.PI * rKm) / (velKms * 60);
      out.push({
        catnr: String(fakeCat),
        id: `earth-sat-${fakeCat}`,
        name: `${sh.prefix}${i + 1}`,
        group: sh.group,
        category: sh.category,
        agency: sh.agency,
        synthetic: {
          altKm,
          incRad: (sh.inc + (rand() - 0.5) * 4) * DEG2RAD,
          raanRad: rand() * Math.PI * 2,
          phase0: rand() * Math.PI * 2,
          meanMotionRadPerSec: (Math.PI * 2) / (periodMin * 60),
          velKms,
        },
      });
    }
  }
  return out;
}

function normalizeEarthSatelliteId(raw) {
  if (raw.catnr === "25544") return "iss";
  if (raw.catnr === "48274") return "tiangong";
  if (raw.catnr === "20580") return "hubble";
  return raw.id || `sat-${raw.catnr}`;
}

function classifyEarthSatType(raw) {
  if (raw.catnr === "25544") return "Crewed Space Station · LEO";
  if (raw.catnr === "48274") return "Chinese Space Station · LEO";
  if (raw.catnr === "20580") return "Space Telescope · LEO";
  if (raw.category === "stations") return "Orbital Station / Module";
  if (raw.category === "debris") return "Tracked Orbital Debris";
  if (raw.group === "gps-ops") return "Navigation Satellite · MEO";
  if (raw.group === "geo") return "Geostationary Satellite · GEO";
  if (raw.group === "weather") return "Meteorological Satellite";
  if (raw.group === "starlink") return "Broadband Constellation · LEO";
  return "Earth Observation / Science Satellite";
}

function compileEarthCatalogObjects(rawObjects) {
  const compiled = [];
  const seen = new Set();

  for (const raw of rawObjects) {
    if (!raw?.catnr) continue;
    const id = normalizeEarthSatelliteId(raw);
    if (seen.has(id)) continue;
    seen.add(id);

    let satrec = null;
    if (raw.line1 && raw.line2) {
      try {
        const rec = twoline2satrec(raw.line1, raw.line2);
        if (rec && !rec.error) satrec = rec;
      } catch {
        satrec = null;
      }
    }

    if (!satrec && !raw.synthetic) continue;

    compiled.push({
      id,
      catnr: String(raw.catnr),
      name:
        raw.catnr === "25544"
          ? "ISS (ZARYA)"
          : raw.catnr === "48274"
            ? "CSS (TIANGONG)"
            : raw.catnr === "20580"
              ? "Hubble Space Telescope (HST)"
              : raw.name,
      fullName:
        raw.catnr === "25544"
          ? "International Space Station (ISS)"
          : raw.catnr === "48274"
            ? "Tiangong Space Station (CSS)"
            : raw.catnr === "20580"
              ? "Hubble Space Telescope (HST)"
              : raw.name,
      group: raw.group || "satellites",
      category: raw.category || "satellites",
      type: classifyEarthSatType(raw),
      agency: raw.agency || "CelesTrak GP",
      parentId: "earth",
      satrec,
      synthetic: raw.synthetic || null,
      altitudeKm: raw.synthetic ? Math.round(raw.synthetic.altKm) : 420,
      orbitalVelocityKms: raw.synthetic
        ? Number(raw.synthetic.velKms.toFixed(2))
        : 7.66,
      eciKm: [0, 0, 0],
      localScene: [0, 0, 0],
    });
  }

  return compiled;
}

let memoryEarthCatalog = null;
let memoryEarthCatalogAt = 0;

/**
 * Fetch and cache (2 hours in memory + localStorage) live CelesTrak GP Earth satellites & debris.
 * Gracefully falls back to built-in TLE + orbital shell catalog if backend/CelesTrak is offline.
 */
export async function fetchEarthOrbitalCatalog() {
  const now = Date.now();
  if (memoryEarthCatalog && now - memoryEarthCatalogAt < EARTH_CATALOG_TTL_MS) {
    return memoryEarthCatalog;
  }

  // 1. Check 2-hour localStorage cache
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const saved = window.localStorage.getItem(EARTH_CATALOG_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          parsed?.fetchedAt &&
          now - parsed.fetchedAt < EARTH_CATALOG_TTL_MS &&
          Array.isArray(parsed.objects) &&
          parsed.objects.length > 0
        ) {
          const compiled = compileEarthCatalogObjects(parsed.objects);
          memoryEarthCatalog = {
            source: parsed.source || "CelesTrak GP (Cached)",
            count: compiled.length,
            objects: compiled,
          };
          memoryEarthCatalogAt = now;
          return memoryEarthCatalog;
        }
      }
    }
  } catch {
    // Ignore storage read errors in restricted browsers
  }

  // 2. Fetch live 2-hour-cached CelesTrak GP bundle via Prime Meridian backend proxy
  try {
    const res = await fetch(`${API_BASE}/space/earth-catalog`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.objects) && data.objects.length > 0) {
        const compiled = compileEarthCatalogObjects(data.objects);
        if (compiled.length > 0) {
          try {
            if (typeof window !== "undefined" && window.localStorage) {
              window.localStorage.setItem(
                EARTH_CATALOG_STORAGE_KEY,
                JSON.stringify({
                  fetchedAt: now,
                  source: data.source || "CelesTrak GP TLE",
                  objects: data.objects,
                })
              );
            }
          } catch {
            // Ignore quota errors
          }
          memoryEarthCatalog = {
            source: data.source || "CelesTrak GP TLE",
            count: compiled.length,
            objects: compiled,
          };
          memoryEarthCatalogAt = now;
          return memoryEarthCatalog;
        }
      }
    }
  } catch {
    // Fall back cleanly if offline/rate-limited
  }

  const fallback = compileEarthCatalogObjects(buildFallbackEarthCatalog());
  memoryEarthCatalog = {
    source: "Built-in Orbital Fallback",
    count: fallback.length,
    objects: fallback,
  };
  memoryEarthCatalogAt = now;
  return memoryEarthCatalog;
}

/**
 * Map real Earth-centered altitude (km) cleanly into local Earth Three.js scene radius:
 * Earth sceneRadius = 8.5 -> LEO (~420 km) sits at ~9.9, MEO GPS (~20,200 km) at ~19.5, GEO (~35,786 km) at ~28.5
 * (well inside Moon's 72-unit local orbit!).
 */
export function earthAltitudeKmToSceneRadius(altKm, earthSceneRadius = 8.5) {
  const clamped = Math.max(160, altKm);
  // Smooth compressed radial lift so LEO, MEO, and GEO shells are visually distinct & clear of Earth surface
  return earthSceneRadius + 0.95 + Math.pow(clamped / 400, 0.54) * 1.65;
}

/**
 * Propagate live ECI positions for all Earth satellites & debris into `sat.localScene`
 * in-place with zero per-frame object allocations.
 */
export function propagateEarthSatellitesInPlace(objects, date, earthSceneRadius = 8.5) {
  const nowSec = date.getTime() * 0.001;

  for (let i = 0; i < objects.length; i += 1) {
    const sat = objects[i];

    if (sat.satrec) {
      const pv = propagate(sat.satrec, date);
      if (pv && pv.position && typeof pv.position !== "boolean") {
        const px = pv.position.x;
        const py = pv.position.y;
        const pz = pv.position.z;
        const rKm = Math.hypot(px, py, pz);
        if (Number.isFinite(rKm) && rKm > EARTH_RADIUS_KM * 0.85) {
          const altKm = Math.max(150, rKm - EARTH_RADIUS_KM);
          const sceneR = earthAltitudeKmToSceneRadius(altKm, earthSceneRadius);
          const scale = sceneR / rKm;
          // ECI (x, y, z-north) -> Three.js Y-up (x, z, -y)
          sat.localScene[0] = px * scale;
          sat.localScene[1] = pz * scale;
          sat.localScene[2] = -py * scale;
          sat.altitudeKm = Math.round(altKm);
          if (pv.velocity && typeof pv.velocity !== "boolean") {
            sat.orbitalVelocityKms = Number(
              Math.hypot(pv.velocity.x, pv.velocity.y, pv.velocity.z).toFixed(2)
            );
          }
          continue;
        }
      }
    }

    if (sat.synthetic) {
      const syn = sat.synthetic;
      const angle = syn.phase0 + nowSec * syn.meanMotionRadPerSec;
      const sceneR = earthAltitudeKmToSceneRadius(syn.altKm, earthSceneRadius);
      const ox = Math.cos(angle) * sceneR;
      const oz = -Math.sin(angle) * sceneR;
      const y1 = -oz * Math.sin(syn.incRad);
      const z1 = oz * Math.cos(syn.incRad);
      sat.localScene[0] = ox * Math.cos(syn.raanRad) + z1 * Math.sin(syn.raanRad);
      sat.localScene[1] = y1;
      sat.localScene[2] = -ox * Math.sin(syn.raanRad) + z1 * Math.cos(syn.raanRad);
    }
  }
}

// === LIVE TRAVELLING SPEED & DISTANCE TELEMETRY FORMATTERS ===

export function formatTravelSpeed(speedKms) {
  if (!Number.isFinite(speedKms) || speedKms < 0.05) return "0 km/s";
  const auPerSec = speedKms / AU_KM;
  if (auPerSec >= 0.5) {
    return `${auPerSec.toFixed(2)} AU/s`;
  }
  const cMult = speedKms / LIGHT_SPEED_KMS;
  if (cMult >= 0.15) {
    return `${cMult.toFixed(2)} × c`;
  }
  if (speedKms >= 1000) {
    return `${Math.round(speedKms).toLocaleString()} km/s`;
  }
  return `${speedKms.toFixed(1)} km/s`;
}

export function formatDistanceKm(km) {
  if (!Number.isFinite(km) || km <= 0) return "0 km";
  const au = km / AU_KM;
  if (au >= 0.08) {
    return `${au.toFixed(2)} AU`;
  }
  if (km >= 1000000) {
    return `${(km / 1000000).toFixed(2)}M km`;
  }
  return `${Math.round(km).toLocaleString()} km`;
}

export function formatEtaSec(sec) {
  if (!Number.isFinite(sec) || sec <= 0.05) return "ARRIVED";
  if (sec < 10) return `${sec.toFixed(1)}s`;
  return `${Math.ceil(sec)}s`;
}

// === ACTIVE SOLAR SYSTEM COMETS (CLICKABLE, SEARCHABLE & INSPECTABLE) ===

export const ACTIVE_COMETS = [
  {
    id: "comet-1p-halley",
    name: "1P/Halley",
    fullName: "Comet 1P/Halley (Halley's Comet)",
    designation: "1P/HALLEY · PERIODIC COMET",
    category: "meteors",
    subKind: "comet",
    type: "Halley-Type Retrograde Periodic Comet",
    parentId: "sun",
    agency: "Outer Solar System · Kuiper/Scattered",
    semiMajorAu: 2.35,
    eccentricity: 0.56,
    realSemiMajorAu: HALLEY_COMET_ELEMENTS.aAU,
    realEccentricity: HALLEY_COMET_ELEMENTS.e,
    inclinationDeg: 18.0,
    raanDeg: 58.4,
    phase0: 0.65,
    periodSec: 250,
    perihelionDateIso: "2061-07-28T00:00:00Z",
    orbitalPeriodYears: HALLEY_COMET_ELEMENTS.periodDays / 365.256363,
    orbitalVelocityKms: 41.8,
    color: "#7dd3fc",
    description:
      "Most famous short-period comet in history, returning to the inner Solar System every ~75 years and shedding the Eta Aquariid & Orionid meteoroid streams.",
  },
  {
    id: "comet-67p",
    name: "67P/Churyumov–Gerasimenko",
    fullName: "Comet 67P/Churyumov–Gerasimenko",
    designation: "67P/C–G · JUPITER-FAMILY COMET",
    category: "meteors",
    subKind: "comet",
    type: "Jupiter-Family Short-Period Comet",
    parentId: "sun",
    agency: "ESA Rosetta / Philae Target",
    semiMajorAu: 1.85,
    eccentricity: 0.48,
    realSemiMajorAu: 3.463,
    realEccentricity: 0.641,
    inclinationDeg: 7.04,
    raanDeg: 50.1,
    phase0: 3.1,
    periodSec: 205,
    perihelionDateIso: "2021-11-02T00:00:00Z",
    orbitalPeriodYears: 6.44,
    orbitalVelocityKms: 33.4,
    color: "#bae6fd",
    description:
      "Bilobed dark icy comet orbited for two years by ESA's Rosetta spacecraft and touched down on by the Philae lander in 2014.",
  },
  {
    id: "comet-c2023-a3",
    name: "C/2023 A3 (Tsuchinshan–ATLAS)",
    fullName: "Comet C/2023 A3 (Tsuchinshan–ATLAS)",
    designation: "C/2023 A3 · OORT CLOUD COMET",
    category: "meteors",
    subKind: "comet",
    type: "Long-Period Oort Cloud Comet",
    parentId: "sun",
    agency: "Oort Cloud Visitor",
    semiMajorAu: 1.55,
    eccentricity: 0.52,
    realSemiMajorAu: 20.0,
    realEccentricity: 0.9805,
    inclinationDeg: 24.5,
    raanDeg: 215.0,
    phase0: 4.9,
    periodSec: 225,
    perihelionDateIso: "2024-09-27T00:00:00Z",
    orbitalPeriodYears: 140.0,
    orbitalVelocityKms: 46.2,
    color: "#f5e6cc",
    description:
      "Naked-eye great comet of 2024 from the distant Oort Cloud, celebrated for its sweeping dusty fan tail and sharp anti-tail.",
  },
];

export const COMET_BY_ID = new Map(ACTIVE_COMETS.map((c) => [c.id, c]));

/**
 * Solve Kepler's equation (M = E - e*sin(E)) via 3rd-order Halley's method for a comet
 * at a given ephemeris Date, returning its true anomaly angle in radians (0 = perihelion).
 */
export function computeCometTrueAnomalyAtDate(cometCfg, date, driftRad = 0) {
  const periMs = Date.parse(cometCfg.perihelionDateIso || "2061-07-28T00:00:00Z");
  const periodMs = (cometCfg.orbitalPeriodYears || 75.32) * 365.25 * 86400000;
  const e = Math.min(0.99, cometCfg.eccentricity || 0.5);
  const M = ((date.getTime() - periMs) / periodMs) * Math.PI * 2 + driftRad;
  const E = solveKeplerEquation(M, e);
  const cosE = Math.cos(E);
  const sinE = Math.sin(E);
  return Math.atan2(Math.sqrt(Math.max(0, 1 - e * e)) * sinE, cosE - e);
}

/**
 * Compute TRUE physical heliocentric distance (AU), 3D AU vector, and exact Vis-Viva speed (km/s)
 * for any comet at a given Date using its real orbital elements (zero scene-unit contamination!).
 */
export function computeCometPhysicalStateAtDate(cometCfg, date) {
  if (cometCfg?.id === "comet-1p-halley") {
    const jd = date instanceof Date ? dateToJulianDate(date) : getLiveJD();
    const out = {};
    evalKeplerOrbitInto(HALLEY_COMET_ELEMENTS, jd, (r) => r, out);
    return {
      distSunAu: out.rAU,
      au: [out.xAu, out.yAu, out.zAu],
      velocityKms: Number(out.velocityKms.toFixed(2)),
    };
  }
  const periMs = Date.parse(cometCfg.perihelionDateIso || "2061-07-28T00:00:00Z");
  const periodMs = (cometCfg.orbitalPeriodYears || 75.32) * 365.25 * 86400000;
  const aAu = cometCfg.realSemiMajorAu || cometCfg.semiMajorAu || 2.0;
  const e = Math.min(0.99, cometCfg.realEccentricity || cometCfg.eccentricity || 0.5);
  const M = ((date.getTime() - periMs) / periodMs) * Math.PI * 2;
  const E = solveKeplerEquation(M, e);
  const rAu = Math.max(0.05, aAu * (1 - e * Math.cos(E)));
  const nu = Math.atan2(Math.sqrt(Math.max(0, 1 - e * e)) * Math.sin(E), Math.cos(E) - e);

  const incRad = (cometCfg.inclinationDeg || 0) * DEG2RAD;
  const raanRad = (cometCfg.raanDeg || 0) * DEG2RAD;
  const ox = rAu * Math.cos(nu);
  const oz = -rAu * Math.sin(nu);
  const y1 = -oz * Math.sin(incRad);
  const z1 = oz * Math.cos(incRad);
  const wx = ox * Math.cos(raanRad) + z1 * Math.sin(raanRad);
  const wz = -ox * Math.sin(raanRad) + z1 * Math.cos(raanRad);

  const velocityKms = Number(
    visVivaElliptical(MU_KM3_S2.sun, rAu * AU_KM, aAu * AU_KM).toFixed(2)
  );
  return {
    distSunAu: rAu,
    au: [wx, y1, wz],
    velocityKms,
  };
}

// === 8 MAJOR ANNUAL METEOROID STREAMS (INTERSECTING EARTH'S 1 AU ORBIT) ===

export const METEOR_SHOWERS = [
  {
    id: "shower-quadrantids",
    name: "Quadrantids",
    fullName: "Quadrantid Meteoroid Stream (QUA)",
    designation: "IAU #010 · QUA",
    category: "meteors",
    subKind: "meteor-shower",
    type: "Annual Meteoroid Stream",
    parentId: "earth",
    parentBody: "Asteroid 2003 EH1 (extinct comet)",
    agency: "Solar System Dust Stream",
    activeRange: "Dec 28 – Jan 12",
    peakWindow: "Jan 3 – Jan 4",
    startMonth: 12,
    startDay: 28,
    endMonth: 1,
    endDay: 12,
    peakMonth: 1,
    peakDay: 3,
    zhr: "80–120 meteors/hr",
    entrySpeedKms: 41,
    orbitalVelocityKms: 41,
    radiant: "Boötes (formerly Quadrans Muralis)",
    eclipticLonDeg: 283.2,
    inclinationDeg: 71.4,
    semiMajorAu: 3.12,
    eccentricity: 0.68,
    color: "#93c5fd",
    description:
      "Intense, razor-sharp 6-hour peak stream known for bright blue-white fireballs shed by asteroid 2003 EH1.",
  },
  {
    id: "shower-lyrids",
    name: "Lyrids",
    fullName: "Lyrid Meteoroid Stream (LYR)",
    designation: "IAU #006 · LYR",
    category: "meteors",
    subKind: "meteor-shower",
    type: "Annual Meteoroid Stream",
    parentId: "earth",
    parentBody: "Comet C/1861 G1 Thatcher",
    agency: "Solar System Dust Stream",
    activeRange: "Apr 14 – Apr 30",
    peakWindow: "Apr 22 – Apr 23",
    startMonth: 4,
    startDay: 14,
    endMonth: 4,
    endDay: 30,
    peakMonth: 4,
    peakDay: 22,
    zhr: "18 meteors/hr (outbursts to 90)",
    entrySpeedKms: 49,
    orbitalVelocityKms: 49,
    radiant: "Lyra (near Vega)",
    eclipticLonDeg: 32.3,
    inclinationDeg: 79.5,
    semiMajorAu: 3.55,
    eccentricity: 0.72,
    color: "#c4b5fd",
    description:
      "One of the oldest recorded meteor showers (observed for 2,700 years), producing crisp glowing dust trains.",
  },
  {
    id: "shower-eta-aquariids",
    name: "Eta Aquariids",
    fullName: "Eta Aquariid Meteoroid Stream (ETA)",
    designation: "IAU #031 · ETA",
    category: "meteors",
    subKind: "meteor-shower",
    type: "Annual Meteoroid Stream",
    parentId: "earth",
    parentBody: "Comet 1P/Halley",
    agency: "Solar System Dust Stream",
    activeRange: "Apr 19 – May 28",
    peakWindow: "May 5 – May 6",
    startMonth: 4,
    startDay: 19,
    endMonth: 5,
    endDay: 28,
    peakMonth: 5,
    peakDay: 5,
    zhr: "50 meteors/hr",
    entrySpeedKms: 66,
    orbitalVelocityKms: 66,
    radiant: "Aquarius (near Eta Aquarii)",
    eclipticLonDeg: 45.5,
    inclinationDeg: 163.5,
    semiMajorAu: 3.75,
    eccentricity: 0.75,
    color: "#67e8f9",
    description:
      "Swift retrograde Halley's Comet debris producing long, glowing earthgrazer streaks best seen before dawn.",
  },
  {
    id: "shower-perseids",
    name: "Perseids",
    fullName: "Perseid Meteoroid Stream (PER)",
    designation: "IAU #007 · PER",
    category: "meteors",
    subKind: "meteor-shower",
    type: "Annual Meteoroid Stream",
    parentId: "earth",
    parentBody: "Comet 109P/Swift-Tuttle",
    agency: "Solar System Dust Stream",
    activeRange: "Jul 17 – Aug 24",
    peakWindow: "Aug 12 – Aug 13",
    startMonth: 7,
    startDay: 17,
    endMonth: 8,
    endDay: 24,
    peakMonth: 8,
    peakDay: 12,
    zhr: "100 meteors/hr",
    entrySpeedKms: 59,
    orbitalVelocityKms: 59,
    radiant: "Perseus",
    eclipticLonDeg: 140.0,
    inclinationDeg: 113.2,
    semiMajorAu: 3.9,
    eccentricity: 0.75,
    color: "#fde68a",
    description:
      "Northern Hemisphere's premier summer meteor shower, famous for persistent green-gold ionized fireball wakes.",
  },
  {
    id: "shower-orionids",
    name: "Orionids",
    fullName: "Orionid Meteoroid Stream (ORI)",
    designation: "IAU #008 · ORI",
    category: "meteors",
    subKind: "meteor-shower",
    type: "Annual Meteoroid Stream",
    parentId: "earth",
    parentBody: "Comet 1P/Halley",
    agency: "Solar System Dust Stream",
    activeRange: "Oct 2 – Nov 7",
    peakWindow: "Oct 21 – Oct 22",
    startMonth: 10,
    startDay: 2,
    endMonth: 11,
    endDay: 7,
    peakMonth: 10,
    peakDay: 21,
    zhr: "20 meteors/hr",
    entrySpeedKms: 66,
    orbitalVelocityKms: 66,
    radiant: "Orion (north of Betelgeuse)",
    eclipticLonDeg: 208.0,
    inclinationDeg: 164.0,
    semiMajorAu: 3.75,
    eccentricity: 0.75,
    color: "#7dd3fc",
    description:
      "Second annual crossing of Halley's Comet dust ribbon, colliding nearly head-on with Earth at 66 km/s.",
  },
  {
    id: "shower-leonids",
    name: "Leonids",
    fullName: "Leonid Meteoroid Stream (LEO)",
    designation: "IAU #013 · LEO",
    category: "meteors",
    subKind: "meteor-shower",
    type: "Annual Meteoroid Stream",
    parentId: "earth",
    parentBody: "Comet 55P/Tempel-Tuttle",
    agency: "Solar System Dust Stream",
    activeRange: "Nov 6 – Nov 30",
    peakWindow: "Nov 17 – Nov 18",
    startMonth: 11,
    startDay: 6,
    endMonth: 11,
    endDay: 30,
    peakMonth: 11,
    peakDay: 17,
    zhr: "15 meteors/hr (33-yr storms >1,000)",
    entrySpeedKms: 71,
    orbitalVelocityKms: 71,
    radiant: "Leo (the Sickle)",
    eclipticLonDeg: 235.3,
    inclinationDeg: 162.6,
    semiMajorAu: 3.7,
    eccentricity: 0.74,
    color: "#fed7aa",
    description:
      "Fastest major annual meteor stream (71 km/s), responsible for historic meteor storms every 33 years.",
  },
  {
    id: "shower-geminids",
    name: "Geminids",
    fullName: "Geminid Meteoroid Stream (GEM)",
    designation: "IAU #004 · GEM",
    category: "meteors",
    subKind: "meteor-shower",
    type: "Annual Meteoroid Stream",
    parentId: "earth",
    parentBody: "Asteroid 3200 Phaethon (rock comet)",
    agency: "Solar System Dust Stream",
    activeRange: "Dec 4 – Dec 20",
    peakWindow: "Dec 13 – Dec 14",
    startMonth: 12,
    startDay: 4,
    endMonth: 12,
    endDay: 20,
    peakMonth: 12,
    peakDay: 14,
    zhr: "120–150 meteors/hr",
    entrySpeedKms: 35,
    orbitalVelocityKms: 35,
    radiant: "Gemini (near Castor)",
    eclipticLonDeg: 262.2,
    inclinationDeg: 23.6,
    semiMajorAu: 1.27,
    eccentricity: 0.89,
    color: "#fbbf24",
    description:
      "Richest, most reliable annual shower — dense rocky meteoroids from Apollo asteroid 3200 Phaethon glow brilliant amber-gold.",
  },
  {
    id: "shower-ursids",
    name: "Ursids",
    fullName: "Ursid Meteoroid Stream (URS)",
    designation: "IAU #015 · URS",
    category: "meteors",
    subKind: "meteor-shower",
    type: "Annual Meteoroid Stream",
    parentId: "earth",
    parentBody: "Comet 8P/Tuttle",
    agency: "Solar System Dust Stream",
    activeRange: "Dec 17 – Dec 26",
    peakWindow: "Dec 22 – Dec 23",
    startMonth: 12,
    startDay: 17,
    endMonth: 12,
    endDay: 26,
    peakMonth: 12,
    peakDay: 22,
    zhr: "10 meteors/hr",
    entrySpeedKms: 33,
    orbitalVelocityKms: 33,
    radiant: "Ursa Minor (near Kochab)",
    eclipticLonDeg: 270.7,
    inclinationDeg: 53.6,
    semiMajorAu: 2.85,
    eccentricity: 0.66,
    color: "#a5f3fc",
    description:
      "Winter solstice polar stream originating from Comet 8P/Tuttle, radiating near the Little Dipper.",
  },
];

export const METEOR_SHOWER_BY_ID = new Map(METEOR_SHOWERS.map((s) => [s.id, s]));

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function dayOfYear(month, day, year = 2026) {
  const daysBefore = [0, 0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const leapOffset = month > 2 && isLeapYear(year) ? 1 : 0;
  return (daysBefore[month] || 0) + day + leapOffset;
}

/**
 * Determine whether an annual meteor shower is currently active, peaking, or upcoming
 * (leap-year aware).
 */
export function getMeteorShowerActivity(shower, date = new Date()) {
  const year = date.getUTCFullYear();
  const yearDays = isLeapYear(year) ? 366 : 365;
  const doy = dayOfYear(date.getUTCMonth() + 1, date.getUTCDate(), year);
  const startDoy = dayOfYear(shower.startMonth, shower.startDay, year);
  const endDoy = dayOfYear(shower.endMonth, shower.endDay, year);
  const peakDoy = dayOfYear(shower.peakMonth, shower.peakDay, year);

  const isActive =
    startDoy <= endDoy
      ? doy >= startDoy && doy <= endDoy
      : doy >= startDoy || doy <= endDoy;

  const rawDiff = peakDoy - doy;
  const wrappedDaysToPeak = rawDiff >= 0 ? rawDiff : yearDays + rawDiff;
  const distToPeak = Math.min(Math.abs(rawDiff), yearDays - Math.abs(rawDiff));
  const isPeaking = distToPeak <= 1;

  if (isPeaking) {
    return {
      isActive: true,
      isPeaking: true,
      daysUntilPeak: 0,
      badge: "PEAKING NOW",
    };
  }
  if (isActive) {
    return {
      isActive: true,
      isPeaking: false,
      daysUntilPeak: wrappedDaysToPeak,
      badge: "ACTIVE NOW",
    };
  }
  return {
    isActive: false,
    isPeaking: false,
    daysUntilPeak: wrappedDaysToPeak,
    badge: `PEAK IN ${wrappedDaysToPeak}D`,
  };
}

/**
 * Return the ID of the currently active shower (or the next shower to peak).
 */
export function getHighlightedShowerId(date = new Date()) {
  let bestId = METEOR_SHOWERS[0].id;
  let bestDays = Infinity;
  for (const s of METEOR_SHOWERS) {
    const act = getMeteorShowerActivity(s, date);
    if (act.isPeaking) return s.id;
    if (act.isActive) return s.id;
    if (act.daysUntilPeak < bestDays) {
      bestDays = act.daysUntilPeak;
      bestId = s.id;
    }
  }
  return bestId;
}

// === LIVE NEAR-EARTH ASTEROIDS (NASA/JPL CAD API + 6-HOUR CACHE + FAMOUS NEOs) ===

export const FAMOUS_FALLBACK_NEOS = [
  {
    id: "neo-99942-apophis",
    des: "99942",
    name: "99942 Apophis",
    fullName: "99942 Apophis (2004 MN4)",
    designation: "99942 · ATEN NEO (PHA)",
    category: "meteors",
    subKind: "neo",
    type: "Potentially Hazardous Asteroid (Aten)",
    parentId: "earth",
    agency: "NASA / JPL CNEOS",
    closeApproachDate: "2029-Apr-13 21:46 UTC",
    missDistAu: 0.000254,
    missDistLd: 0.1,
    missDistKm: 38012,
    relVelocityKms: 7.42,
    orbitalVelocityKms: 30.73,
    diameterM: 340,
    absMagH: 19.7,
    isPha: true,
    isLiveCad: false,
    orbitClass: "Aten (a = 0.922 AU)",
    color: "#fb923c",
    description:
      "Famous 340 m stony asteroid that will skim closer than Earth's geostationary satellites (31,600 km surface alt) in April 2029.",
  },
  {
    id: "neo-101955-bennu",
    des: "101955",
    name: "101955 Bennu",
    fullName: "101955 Bennu (1999 RQ36)",
    designation: "101955 · APOLLO NEO (PHA)",
    category: "meteors",
    subKind: "neo",
    type: "Carbonaceous Rubble-Pile Asteroid",
    parentId: "earth",
    agency: "NASA OSIRIS-REx Target",
    closeApproachDate: "2060-Sep-23 14:10 UTC",
    missDistAu: 0.00501,
    missDistLd: 1.95,
    missDistKm: 749500,
    relVelocityKms: 6.14,
    orbitalVelocityKms: 27.7,
    diameterM: 490,
    absMagH: 20.6,
    isPha: true,
    isLiveCad: false,
    orbitClass: "Apollo (a = 1.126 AU)",
    color: "#d6d3d1",
    description:
      "Spinning-top carbonaceous rubble-pile asteroid sampled by NASA's OSIRIS-REx mission, rich in organic water-bearing clays.",
  },
  {
    id: "neo-162173-ryugu",
    des: "162173",
    name: "162173 Ryugu",
    fullName: "162173 Ryugu (1999 JU3)",
    designation: "162173 · APOLLO NEO (PHA)",
    category: "meteors",
    subKind: "neo",
    type: "C-Type Diamond-Shaped Asteroid",
    parentId: "earth",
    agency: "JAXA Hayabusa2 Target",
    closeApproachDate: "2076-Dec-05 08:20 UTC",
    missDistAu: 0.00856,
    missDistLd: 3.33,
    missDistKm: 1280500,
    relVelocityKms: 8.95,
    orbitalVelocityKms: 27.0,
    diameterM: 896,
    absMagH: 19.3,
    isPha: true,
    isLiveCad: false,
    orbitClass: "Apollo (a = 1.190 AU)",
    color: "#a8a29e",
    description:
      "Primitive C-type asteroid sampled by JAXA's Hayabusa2, preserving pristine amino acids and Solar System building blocks.",
  },
  {
    id: "neo-433-eros",
    des: "433",
    name: "433 Eros",
    fullName: "433 Eros (1898 DQ)",
    designation: "433 · AMOR NEO",
    category: "meteors",
    subKind: "neo",
    type: "S-Type Elongated Near-Earth Asteroid",
    parentId: "earth",
    agency: "NASA NEAR Shoemaker Target",
    closeApproachDate: "2056-Jan-24 19:00 UTC",
    missDistAu: 0.1498,
    missDistLd: 58.3,
    missDistKm: 22410000,
    relVelocityKms: 5.8,
    orbitalVelocityKms: 24.36,
    diameterM: 16840,
    absMagH: 10.4,
    isPha: false,
    isLiveCad: false,
    orbitClass: "Amor (a = 1.458 AU)",
    color: "#e7e5e4",
    description:
      "Second-largest near-Earth asteroid (34 × 11 × 11 km) and the first asteroid ever orbited and landed on by a spacecraft (2001).",
  },
];

function estimateDiameterMetersFromH(hVal) {
  if (!Number.isFinite(hVal)) return 65;
  // Standard NASA/CNEOS midpoint formula assuming geometric albedo p_v = 0.14
  const km = (1329 / Math.sqrt(0.14)) * Math.pow(10, -hVal / 5);
  return Math.max(4, Math.round(km * 1000));
}

function parseJplCadResponse(json) {
  if (!json || !Array.isArray(json.fields) || !Array.isArray(json.data)) {
    return [];
  }
  const idx = {};
  json.fields.forEach((f, i) => {
    idx[f] = i;
  });

  const parsed = [];
  for (let i = 0; i < json.data.length; i += 1) {
    const row = json.data[i];
    const des = String(row[idx.des] || `NEO-${i + 1}`).trim();
    const rawFull = String(row[idx.fullname] || des).trim().replace(/\s+/g, " ");
    const cleanName = rawFull.replace(/^\(|\)$/g, "");
    const distAu = Number.parseFloat(row[idx.dist]);
    const vRel = Number.parseFloat(row[idx.v_rel]);
    const absH = Number.parseFloat(row[idx.h]);
    const diamKm = Number.parseFloat(row[idx.diameter]);
    const cd = String(row[idx.cd] || "Upcoming").trim();

    if (!Number.isFinite(distAu)) continue;
    const missDistKm = Math.round(distAu * AU_KM);
    const missDistLd = Number((missDistKm / LD_KM).toFixed(2));
    const diameterM =
      Number.isFinite(diamKm) && diamKm > 0
        ? Math.round(diamKm * 1000)
        : estimateDiameterMetersFromH(absH);
    const isPha = Number.isFinite(absH) && absH <= 22.0 && distAu <= 0.05;
    const safeId = `neo-${des.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

    parsed.push({
      id: safeId,
      des,
      name: cleanName,
      fullName: rawFull,
      designation: `${des} · JPL CLOSE APPROACH`,
      category: "meteors",
      subKind: "neo",
      type: isPha
        ? "Potentially Hazardous Asteroid (NEO)"
        : "Near-Earth Asteroid (Close Approach)",
      parentId: "earth",
      agency: "NASA / JPL CNEOS",
      closeApproachDate: `${cd} UTC`,
      missDistAu: Number(distAu.toFixed(5)),
      missDistLd,
      missDistKm,
      relVelocityKms: Number.isFinite(vRel) ? Number(vRel.toFixed(2)) : 12.4,
      orbitalVelocityKms: Number.isFinite(vRel) ? Number(vRel.toFixed(2)) : 12.4,
      diameterM,
      absMagH: Number.isFinite(absH) ? Number(absH.toFixed(2)) : null,
      isPha,
      isLiveCad: true,
      orbitClass: "Near-Earth Object (CAD < 0.05 AU)",
      color: isPha ? "#fb923c" : "#fcd34d",
      description: `Live NASA/JPL tracked near-Earth asteroid passing within ${missDistLd.toFixed(1)} Lunar Distances (${missDistKm.toLocaleString()} km) at ${Number.isFinite(vRel) ? vRel.toFixed(1) : "12.4"} km/s.`,
    });
  }

  return parsed;
}

function mergeWithFamousNeos(liveList) {
  const seen = new Set(liveList.map((n) => n.des?.toLowerCase()));
  const merged = [...liveList];
  for (const famous of FAMOUS_FALLBACK_NEOS) {
    if (!seen.has(famous.des.toLowerCase())) {
      merged.push(famous);
    }
  }
  return merged;
}

let memoryNeoCatalog = null;
let memoryNeoCatalogAt = 0;

/**
 * Fetch live upcoming Earth close-approaching asteroids from NASA/JPL CAD API
 * (cached in localStorage for 6 hours, with famous NEOs Apophis/Bennu/Ryugu/Eros included & fallback).
 */
export async function fetchNearEarthAsteroids() {
  const now = Date.now();
  if (memoryNeoCatalog && now - memoryNeoCatalogAt < NEO_CAD_TTL_MS) {
    return memoryNeoCatalog;
  }

  // 1. Check 6-hour localStorage cache
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const saved = window.localStorage.getItem(NEO_CAD_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          parsed?.fetchedAt &&
          now - parsed.fetchedAt < NEO_CAD_TTL_MS &&
          Array.isArray(parsed.objects) &&
          parsed.objects.length > 0
        ) {
          memoryNeoCatalog = {
            source: parsed.source || "NASA/JPL CAD (Cached)",
            liveCount: parsed.liveCount || 0,
            objects: parsed.objects,
          };
          memoryNeoCatalogAt = now;
          return memoryNeoCatalog;
        }
      }
    }
  } catch {
    // Ignore restricted storage errors
  }

  // 2. Fetch live NASA/JPL SSD Close-Approach Data API
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const res = await fetch(JPL_CAD_URL, { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const json = await res.json();
      const liveNeos = parseJplCadResponse(json);
      if (liveNeos.length > 0) {
        const merged = mergeWithFamousNeos(liveNeos);
        try {
          if (typeof window !== "undefined" && window.localStorage) {
            window.localStorage.setItem(
              NEO_CAD_STORAGE_KEY,
              JSON.stringify({
                fetchedAt: now,
                source: "NASA/JPL CAD Live",
                liveCount: liveNeos.length,
                objects: merged,
              })
            );
          }
        } catch {
          // Ignore quota errors
        }
        memoryNeoCatalog = {
          source: "NASA/JPL CAD Live",
          liveCount: liveNeos.length,
          objects: merged,
        };
        memoryNeoCatalogAt = now;
        return memoryNeoCatalog;
      }
    }
  } catch {
    // Gracefully fall back if CORS/offline blocks JPL CAD
  }

  memoryNeoCatalog = {
    source: "JPL Reference NEOs",
    liveCount: 0,
    objects: [...FAMOUS_FALLBACK_NEOS],
  };
  memoryNeoCatalogAt = now;
  return memoryNeoCatalog;
}
