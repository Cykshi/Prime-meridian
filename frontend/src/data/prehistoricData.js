import { getFossilSitesForPeriod } from "./fossilSitesCatalog";
import { EARLY_SPECIES_BY_PERIOD } from "./speciesCatalogEarly";
import { LATE_SPECIES_BY_PERIOD } from "./speciesCatalogLate";
import { SPECIES_IMAGE_MAP } from "./speciesImageMap";

export const TIMELINE_MAX_MYA = 1000;
export const DEFAULT_PREHISTORIC_HEIGHT = 26000000;

export const GEOLOGICAL_PERIODS = [
  {
    id: "tonian",
    label: "Tonian",
    startMya: 1000,
    endMya: 720,
    color: "#d9a441",
    defaultStopId: "750ma",
    visualProfile: {
      brightness: 0.94,
      contrast: 1.12,
      saturation: 1.05,
      hueShift: -0.04,
      cloudAlpha: 0.25,
      iceMode: "none",
    },
    life: {
      oceans:
        "Dominated by microbial mats, cyanobacteria (building layered mounds called stromatolites), and early eukaryotic algae (including early red and green algae). Single-celled organisms were also diversifying, though large multicellular animals had not yet appeared.",
      land: "Completely barren of complex life; only microscopic bacteria, cyanobacteria, and possibly thin biofilms on damp rock existed.",
      milestone:
        "Diversification of eukaryotic cells and the early rise of multicellular algae.",
      extinction: null,
    },
  },
  {
    id: "cryogenian",
    label: "Cryogenian",
    startMya: 720,
    endMya: 635,
    color: "#d9b44f",
    defaultStopId: "660ma",
    visualProfile: {
      brightness: 1.08,
      contrast: 1.05,
      saturation: 0.85,
      hueShift: 0,
      cloudAlpha: 0.08,
      iceMode: "snowball",
    },
    life: {
      oceans:
        "Severe 'Snowball Earth' glaciations squeezed marine life into harsh refugia—hydrothermal vents, sub-ice brines, volcanic meltwater pockets, and possible narrow strips of open equatorial slush. Microscopic life (bacteria, archaea, single-celled eukaryotes, and possibly early sponges) persisted.",
      land: "Effectively lifeless under thick ice sheets.",
      milestone:
        "Survival through extreme global glaciations, which likely helped drive evolutionary pressures toward multicellularity once the planet thawed.",
      extinction: null,
    },
  },
  {
    id: "ediacaran",
    label: "Ediacaran",
    startMya: 635,
    endMya: 541,
    color: "#dfca61",
    defaultStopId: "580ma",
    visualProfile: {
      brightness: 0.96,
      contrast: 1.1,
      saturation: 1.1,
      hueShift: 0,
      cloudAlpha: 0.34,
      iceMode: "polar-south-light",
    },
    life: {
      oceans:
        "Rising oxygen triggered the Ediacaran Biota—Earth’s first large, macroscopic, multicellular organisms. Creatures like Dickinsonia, Charnia, and Kimberella lived on tranquil seafloors covered in thick microbial mats. Most were soft-bodied, flat, quilted, or frond-shaped, with no hard shells, teeth, or active predators.",
      land: "Still barren rock, with possible microbial crusts in damp areas.",
      milestone:
        "First visible multicellular life and the earliest animal burrows, signaling the beginning of complex ecosystems.",
      extinction: null,
    },
  },
  {
    id: "cambrian",
    label: "Cambrian",
    startMya: 541,
    endMya: 485,
    color: "#7a9c5a",
    defaultStopId: "540ma",
    visualProfile: {
      brightness: 0.98,
      contrast: 1.12,
      saturation: 1.18,
      hueShift: 0,
      cloudAlpha: 0.36,
      iceMode: "none",
    },
    life: {
      oceans:
        "The Cambrian Explosion—nearly all major modern animal body plans appeared in a geologically rapid burst. Reefs were built by sponge-like archaeocyathids. The seafloor teemed with trilobites, brachiopods, mollusks, worms, and early chordates (Pikaia). Apex predators emerged for the first time, led by Anomalocaris.",
      land: "Still barren of plants and animals.",
      milestone:
        "Evolution of hard shells, exoskeletons, eyes, jaws/grasping appendages, and the predator-prey arms race.",
      extinction: null,
    },
  },
  {
    id: "ordovician",
    label: "Ordovician",
    shortLabel: "O",
    startMya: 485,
    endMya: 444,
    color: "#008a60",
    defaultStopId: "470ma",
    visualProfile: {
      brightness: 0.96,
      contrast: 1.12,
      saturation: 1.14,
      hueShift: 0,
      cloudAlpha: 0.32,
      iceMode: "polar-south-heavy",
    },
    life: {
      oceans:
        "Huge explosion in marine biodiversity (the Great Ordovician Biodiversification Event). Seas were crowded with straight-shelled nautiloids (like Cameroceras), sea lilies (crinoids), graptolites, corals, trilobites, and early jawless armored fish.",
      land: "Very first terrestrial pioneers—tiny, non-vascular plants resembling mosses and liverworts began hugging damp coastal mudflats and riverbanks.",
      milestone: null,
      extinction:
        "Ended with the Late Ordovician mass extinction, triggered by sudden southern glaciation and dropping sea levels, wiping out ~85% of marine species.",
    },
  },
  {
    id: "silurian",
    label: "Silurian",
    shortLabel: "S",
    startMya: 444,
    endMya: 419,
    color: "#9cc89e",
    defaultStopId: "430ma",
    visualProfile: {
      brightness: 0.97,
      contrast: 1.1,
      saturation: 1.12,
      hueShift: 0,
      cloudAlpha: 0.3,
      iceMode: "none",
    },
    life: {
      oceans:
        "Recovery brought towering coral reefs, jawed fish (including early sharks and spiny acanthodians), and giant sea scorpions (eurypterids) patrolling shallow coastal waters.",
      land: "Vascular plants (like Cooksonia) evolved stiff stems and water-transport tissues, spreading along riverbanks and marshes. The first land animals—small arthropods like millipedes, centipedes, and early scorpions—moved ashore to feed on decaying plant matter and each other.",
      milestone:
        "First vascular land plants, first jawed fish, and the earliest permanent terrestrial ecosystems.",
      extinction: null,
    },
  },
  {
    id: "devonian",
    label: "Devonian",
    startMya: 419,
    endMya: 359,
    color: "#b07b2e",
    defaultStopId: "380ma",
    visualProfile: {
      brightness: 0.95,
      contrast: 1.12,
      saturation: 1.22,
      hueShift: 0,
      cloudAlpha: 0.34,
      iceMode: "none",
    },
    life: {
      oceans:
        "Known as the 'Age of Fishes.' Massive armored fish like Dunkleosteus dominated as apex predators alongside early bony fish (ray-finned and lobe-finned), sharks, and ammonites.",
      land: "Plants evolved deep roots, bark, and seeds, creating Earth's first global forests (featuring early trees like Archaeopteris). Following the plants and insects ashore, lobe-finned fish evolved limbs and lungs, becoming the first tetrapods (early amphibians) like Tiktaalik and Ichthyostega.",
      milestone: null,
      extinction:
        "The Late Devonian saw a series of severe extinction pulses (likely linked to global cooling and ocean anoxia), hitting coral reefs and armored fish especially hard.",
    },
  },
  {
    id: "carboniferous",
    label: "Carboniferous",
    shortLabel: "C",
    startMya: 359,
    endMya: 299,
    color: "#5c9487",
    defaultStopId: "310ma",
    visualProfile: {
      brightness: 0.96,
      contrast: 1.14,
      saturation: 1.24,
      hueShift: 0,
      cloudAlpha: 0.38,
      iceMode: "polar-south-heavy",
    },
    life: {
      oceans:
        "Rich in sharks, ray-finned fish, crinoids, brachiopods, and bryozoans.",
      land: "Steamy, towering equatorial coal swamps filled with giant clubmosses (Lepidodendron), horsetails, and tree ferns—the remains of which formed much of today's coal deposits. With atmospheric oxygen peaking around 25–35%, arthropods reached massive sizes: hawk-sized dragonflies (Meganeura) and 2-meter-long millipedes (Arthropleura). Amphibians thrived, and amniotes (the first true reptiles) evolved eggs with shells that freed them from having to lay eggs in water.",
      milestone:
        "First global rainforests, giant insects, and the amniotic egg.",
      extinction: null,
    },
  },
  {
    id: "permian",
    label: "Permian",
    startMya: 299,
    endMya: 252,
    color: "#d64527",
    defaultStopId: "252ma",
    visualProfile: {
      brightness: 0.98,
      contrast: 1.12,
      saturation: 1.12,
      hueShift: -0.02,
      cloudAlpha: 0.22,
      iceMode: "none",
    },
    life: {
      oceans:
        "Dominated by bony fish, sharks, ammonoids, rugose corals, and trilobites (in their final chapter).",
      land: "As Pangaea dried out, amphibians retreated to wet pockets while reptiles and synapsids (mammal ancestors) took over. Sail-backed predators like Dimetrodon, large plant-eating Edaphosaurus, and later dog-sized to bear-sized therapsids (gorgonopsids, dicynodonts) ruled the deserts and plains. Conifers, cycads, and ginkgoes replaced swamp ferns.",
      milestone: null,
      extinction:
        "Ended with the Permian–Triassic extinction ('The Great Dying'), triggered by massive volcanic eruptions in Siberia. It wiped out roughly 90–96% of marine species and ~70% of terrestrial vertebrate species, ending trilobites forever.",
    },
  },
  {
    id: "triassic",
    label: "Triassic",
    startMya: 252,
    endMya: 201,
    color: "#7c348c",
    defaultStopId: "220ma",
    visualProfile: {
      brightness: 0.99,
      contrast: 1.12,
      saturation: 1.1,
      hueShift: -0.03,
      cloudAlpha: 0.2,
      iceMode: "none",
    },
    life: {
      oceans:
        "Repopulated by new marine reptiles—dolphin-like ichthyosaurs, early plesiosaurs, and abundant ammonites. Modern-style scleractinian corals built new reefs.",
      land: "Life slowly recovered in a hot, arid Pangaea. Archosaurs rose to dominance, splitting into crocodile-line predators, flying pterosaurs (the first vertebrates to achieve powered flight), and the first dinosaurs (small, agile hunters and plant-eaters like Coelophysis and Plateosaurus). In the shadows, the earliest tiny, nocturnal true mammals evolved from cynodonts.",
      milestone: null,
      extinction:
        "Ended with the Triassic–Jurassic extinction (linked to volcanic rifting of Pangaea), which cleared out many large non-dinosaur competitors and left dinosaurs as the undisputed rulers of land.",
    },
  },
  {
    id: "jurassic",
    label: "Jurassic",
    startMya: 201,
    endMya: 145,
    color: "#2d9cb8",
    defaultStopId: "150ma",
    visualProfile: {
      brightness: 0.96,
      contrast: 1.1,
      saturation: 1.2,
      hueShift: 0,
      cloudAlpha: 0.35,
      iceMode: "none",
    },
    life: {
      oceans:
        "Crowded with giant marine reptiles (Liopleurodon, ichthyosaurs, long-necked plesiosaurs), dense schools of bony fish, and coiled ammonites.",
      land: "Lush conifer, fern, and cycad forests supported the golden age of giant dinosaurs—colossal long-necked sauropods (Brachiosaurus, Diplodocus), armored Stegosaurus, and apex predators like Allosaurus. Pterosaurs patrolled the skies, and small feathered dinosaurs gave rise to the first birds (Archaeopteryx). Mammals remained small, mostly mouse- to badger-sized.",
      milestone: "Peak sauropod gigantism and the evolution of birds.",
      extinction: null,
    },
  },
  {
    id: "cretaceous",
    label: "Cretaceous",
    startMya: 145,
    endMya: 66,
    color: "#6cb347",
    defaultStopId: "100ma",
    visualProfile: {
      brightness: 0.98,
      contrast: 1.12,
      saturation: 1.25,
      hueShift: 0,
      cloudAlpha: 0.4,
      iceMode: "none",
    },
    life: {
      oceans:
        "Warm inland seas teemed with massive mosasaurs (apex marine lizards), giant sea turtles (Archelon), plesiosaurs, modern sharks, and huge plankton blooms (which formed massive chalk deposits).",
      land: "The first flowering plants (angiosperms) appeared and transformed ecosystems, co-evolving with pollinating insects like bees and butterflies. Iconic dinosaurs reached peak diversity: Tyrannosaurus rex, Triceratops, Velociraptor, duck-billed hadrosaurs, and giant titanosaurs. Giant pterosaurs (Quetzalcoatlus) soared overhead, while modern bird groups and early placental/marsupial mammals diversified underfoot.",
      milestone: null,
      extinction:
        "Ended 66 million years ago with the Chicxulub asteroid impact, triggering global darkness, cooling, and acid rain—wiping out all non-avian dinosaurs, pterosaurs, mosasaurs, plesiosaurs, and ammonites.",
    },
  },
  {
    id: "paleogene",
    label: "Paleogene",
    shortLabel: "Pg",
    startMya: 66,
    endMya: 23,
    color: "#e38c42",
    defaultStopId: "66ma",
    visualProfile: {
      brightness: 0.97,
      contrast: 1.1,
      saturation: 1.14,
      hueShift: 0,
      cloudAlpha: 0.32,
      iceMode: "polar-south-heavy",
    },
    life: {
      oceans:
        "Whales evolved from four-legged land mammals into ocean-going giants (Basilosaurus), joined by modern bony fish, early seals, and huge sharks.",
      land: "With dinosaurs gone, mammals radiated rapidly to fill empty niches—evolving early horses, bats, primates, elephants, rodents, and large predators (like creodonts and early cats/dogs). Early on, giant flightless 'terror birds' competed with mammals in some regions. As Earth cooled after the warm Eocene, vast forests gave way to the first open grasslands.",
      milestone:
        "Rapid mammal diversification, earliest whales and primates, and the rise of grasslands.",
      extinction: null,
    },
  },
  {
    id: "neogene",
    label: "Neogene & Today",
    shortLabel: "N",
    startMya: 23,
    endMya: 0,
    color: "#e6dc2a",
    defaultStopId: "20ma",
    visualProfile: {
      brightness: 0.98,
      contrast: 1.08,
      saturation: 1.1,
      hueShift: 0,
      cloudAlpha: 0.3,
      iceMode: "polar-both",
    },
    life: {
      oceans:
        "Modern marine ecosystems took shape—giant Megalodon sharks prowled the seas alongside baleen whales, dolphins, kelp forests, and modern coral reefs.",
      land: "Vast savannas and steppes supported modern-looking mammal herds—early elephants (mammoths/mastodons), giraffes, horses, rhinos, antelope, and big cats (including saber-toothed cats). In Africa, apes diversified and the earliest hominins (Ardipithecus, Australopithecus) evolved upright walking, using simple stone tools by the end of the period.",
      milestone:
        "Expansion of modern savannas and the emergence of our earliest upright-walking human ancestors.",
      extinction: null,
    },
  },
];

export function getPeriodForMya(mya) {
  const clamped = Math.max(0, Math.min(TIMELINE_MAX_MYA, mya));
  return (
    GEOLOGICAL_PERIODS.find((p) => clamped <= p.startMya && clamped >= p.endMya) ||
    GEOLOGICAL_PERIODS[GEOLOGICAL_PERIODS.length - 1]
  );
}

export const TIMELINE_TICKS = [
  { mya: 1000, label: "1 billion" },
  { mya: 540, label: "540" },
  { mya: 250, label: "250" },
  { mya: 66, label: "66" },
  { mya: 0, label: "Today" },
];

export const PALEOMAP_KEYFRAMES = [
  { mya: 750, mapUrl: "/paleomaps/750ma.jpg" },
  { mya: 690, mapUrl: "/paleomaps/690ma.jpg" },
  { mya: 600, mapUrl: "/paleomaps/600ma.jpg" },
  { mya: 540, mapUrl: "/paleomaps/540ma.jpg" },
  { mya: 500, mapUrl: "/paleomaps/500ma.jpg" },
  { mya: 470, mapUrl: "/paleomaps/470ma.jpg" },
  { mya: 450, mapUrl: "/paleomaps/450ma.jpg" },
  { mya: 430, mapUrl: "/paleomaps/430ma.jpg" },
  { mya: 400, mapUrl: "/paleomaps/400ma.jpg" },
  { mya: 370, mapUrl: "/paleomaps/370ma.jpg" },
  { mya: 340, mapUrl: "/paleomaps/340ma.jpg" },
  { mya: 300, mapUrl: "/paleomaps/300ma.jpg" },
  { mya: 280, mapUrl: "/paleomaps/280ma.jpg" },
  { mya: 260, mapUrl: "/paleomaps/260ma.jpg" },
  { mya: 240, mapUrl: "/paleomaps/240ma.jpg" },
  { mya: 220, mapUrl: "/paleomaps/220ma.jpg" },
  { mya: 200, mapUrl: "/paleomaps/200ma.jpg" },
  { mya: 170, mapUrl: "/paleomaps/170ma.jpg" },
  { mya: 150, mapUrl: "/paleomaps/150ma.jpg" },
  { mya: 120, mapUrl: "/paleomaps/120ma.jpg" },
  { mya: 105, mapUrl: "/paleomaps/105ma.jpg" },
  { mya: 90, mapUrl: "/paleomaps/90ma.jpg" },
  { mya: 65, mapUrl: "/paleomaps/65ma.jpg" },
  { mya: 50, mapUrl: "/paleomaps/50ma.jpg" },
  { mya: 35, mapUrl: "/paleomaps/35ma.jpg" },
  { mya: 20, mapUrl: "/paleomaps/20ma.jpg" },
  { mya: 0, mapUrl: "/paleomaps/0ma.jpg" },
];

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function getSnowballIceAlpha(mya) {
  // Cryogenian Snowball Earth (720–635 Ma): smooth freeze-in, peak ~0.82 at 660 Ma, melt by 635 Ma
  if (mya >= 725 || mya <= 635) return 0;
  if (mya > 710) {
    return 0.8 * smoothstep(725, 710, mya);
  }
  if (mya < 648) {
    return 0.8 * smoothstep(635, 648, mya);
  }
  const distFromPeak = Math.abs(mya - 660);
  const peakBoost = 0.04 * Math.max(0, 1 - distFromPeak / 22);
  return 0.8 + peakBoost;
}

export function getVisualProfileForMya(mya) {
  const clamped = Math.max(0, Math.min(TIMELINE_MAX_MYA, mya));

  let idx = GEOLOGICAL_PERIODS.findIndex(
    (p) => clamped <= p.startMya && clamped >= p.endMya
  );
  if (idx === -1) idx = GEOLOGICAL_PERIODS.length - 1;

  const current = GEOLOGICAL_PERIODS[idx];
  const base = current.visualProfile;
  let { brightness, contrast, saturation, hueShift, cloudAlpha } = base;

  // Smoothly interpolate color grading & cloud density across period boundaries (~6 Ma window)
  const BLEND_WINDOW = 6;
  if (idx > 0 && current.startMya - clamped < BLEND_WINDOW) {
    const older = GEOLOGICAL_PERIODS[idx - 1].visualProfile;
    const t = smoothstep(
      current.startMya,
      current.startMya - BLEND_WINDOW,
      clamped
    );
    brightness = lerp((older.brightness + base.brightness) / 2, base.brightness, t);
    contrast = lerp((older.contrast + base.contrast) / 2, base.contrast, t);
    saturation = lerp((older.saturation + base.saturation) / 2, base.saturation, t);
    hueShift = lerp((older.hueShift + base.hueShift) / 2, base.hueShift, t);
    cloudAlpha = lerp((older.cloudAlpha + base.cloudAlpha) / 2, base.cloudAlpha, t);
  } else if (
    idx < GEOLOGICAL_PERIODS.length - 1 &&
    clamped - current.endMya < BLEND_WINDOW
  ) {
    const newer = GEOLOGICAL_PERIODS[idx + 1].visualProfile;
    const t = smoothstep(
      current.endMya,
      current.endMya + BLEND_WINDOW,
      clamped
    );
    brightness = lerp((newer.brightness + base.brightness) / 2, base.brightness, t);
    contrast = lerp((newer.contrast + base.contrast) / 2, base.contrast, t);
    saturation = lerp((newer.saturation + base.saturation) / 2, base.saturation, t);
    hueShift = lerp((newer.hueShift + base.hueShift) / 2, base.hueShift, t);
    cloudAlpha = lerp((newer.cloudAlpha + base.cloudAlpha) / 2, base.cloudAlpha, t);
  }

  // Fade cloud veil smoothly to 0 as we reveal sharp live Esri imagery near Present Day
  if (clamped < 20) {
    cloudAlpha *= smoothstep(0, 20, clamped);
  }

  // Ice intensities across geological time
  const snowballAlpha = getSnowballIceAlpha(clamped);

  let southPolarAlpha = 0;
  // Ediacaran light southern glaciation (635–541 Ma)
  if (clamped < 635 && clamped > 541) {
    const edgeIn = smoothstep(635, 620, clamped);
    const edgeOut = smoothstep(541, 558, clamped);
    southPolarAlpha = Math.max(southPolarAlpha, 0.42 * edgeIn * edgeOut);
  }
  // Late Ordovician glaciation (ramps on 462–444 Ma)
  if (clamped <= 464 && clamped >= 440) {
    const edgeIn = smoothstep(464, 454, clamped);
    const edgeOut = smoothstep(440, 446, clamped);
    southPolarAlpha = Math.max(southPolarAlpha, 0.78 * edgeIn * edgeOut);
  }
  // Carboniferous Gondwana ice sheet (359–299 Ma)
  if (clamped <= 362 && clamped >= 295) {
    const edgeIn = smoothstep(362, 348, clamped);
    const edgeOut = smoothstep(295, 308, clamped);
    southPolarAlpha = Math.max(southPolarAlpha, 0.82 * edgeIn * edgeOut);
  }
  // Antarctic glaciation onset (~34 Ma in Paleogene through Neogene, fading into Esri at 0 Ma)
  if (clamped <= 38 && clamped > 0.1) {
    const onset = smoothstep(38, 30, clamped);
    const modernFade = clamped < 20 ? smoothstep(0, 20, clamped) : 1;
    southPolarAlpha = Math.max(southPolarAlpha, 0.8 * onset * modernFade);
  }

  let northPolarAlpha = 0;
  // Late Neogene Arctic/Greenland ice (ramps on ~16 Ma through Quaternary, fading into Esri at 0 Ma)
  if (clamped <= 18 && clamped > 0.1) {
    const onset = smoothstep(18, 10, clamped);
    const modernFade = clamped < 20 ? smoothstep(0, 20, clamped) : 1;
    northPolarAlpha = 0.72 * onset * modernFade;
  }

  return {
    brightness,
    contrast,
    saturation,
    hueShift,
    cloudAlpha,
    iceMode: base.iceMode,
    snowballAlpha,
    southPolarAlpha,
    northPolarAlpha,
  };
}

export function getBracketingKeyframes(mya) {
  const clamped = Math.max(0, Math.min(TIMELINE_MAX_MYA, mya));
  const visualProfile = getVisualProfileForMya(clamped);

  // Closer to Present Day (0 Ma) than 20 Ma: snap cleanly to live sharp Esri World Imagery
  if (clamped < 10) {
    return {
      baseUrl: null,
      nextUrl: null,
      blend: 0,
      baseAlpha: 0,
      iceAlpha: 0,
      visualProfile,
      revealEsri: true,
    };
  }

  // Snap to the single nearest local paleomap keyframe (no dual-layer ghosting)
  const ancientFrames = PALEOMAP_KEYFRAMES.slice(0, -1); // 750 Ma .. 20 Ma
  let nearest = ancientFrames[0];
  let bestDiff = Math.abs(nearest.mya - clamped);

  for (let i = 1; i < ancientFrames.length; i += 1) {
    const diff = Math.abs(ancientFrames[i].mya - clamped);
    if (diff < bestDiff) {
      bestDiff = diff;
      nearest = ancientFrames[i];
    }
  }

  return {
    baseUrl: nearest.mapUrl,
    nextUrl: null,
    blend: 0,
    baseAlpha: 1,
    iceAlpha: visualProfile.snowballAlpha,
    visualProfile,
    revealEsri: false,
  };
}

const EPOCH_RANGES = [
  { start: 1000, end: 720, period: "Tonian", epoch: "Tonian Period" },
  { start: 720, end: 635, period: "Cryogenian", epoch: "Cryogenian Period" },
  { start: 635, end: 541, period: "Ediacaran", epoch: "Ediacaran Period" },
  { start: 541, end: 509, period: "Cambrian", epoch: "Early Cambrian" },
  { start: 509, end: 497, period: "Cambrian", epoch: "Middle Cambrian" },
  { start: 497, end: 485, period: "Cambrian", epoch: "Late Cambrian" },
  { start: 485, end: 470, period: "Ordovician", epoch: "Early Ordovician" },
  { start: 470, end: 458, period: "Ordovician", epoch: "Middle Ordovician" },
  { start: 458, end: 444, period: "Ordovician", epoch: "Late Ordovician" },
  { start: 444, end: 433, period: "Silurian", epoch: "Early Silurian" },
  { start: 433, end: 427, period: "Silurian", epoch: "Mid-Silurian" },
  { start: 427, end: 419, period: "Silurian", epoch: "Late Silurian" },
  { start: 419, end: 393, period: "Devonian", epoch: "Early Devonian" },
  { start: 393, end: 383, period: "Devonian", epoch: "Middle Devonian" },
  { start: 383, end: 359, period: "Devonian", epoch: "Late Devonian" },
  { start: 359, end: 323, period: "Carboniferous", epoch: "Early Carboniferous" },
  { start: 323, end: 299, period: "Carboniferous", epoch: "Late Carboniferous" },
  { start: 299, end: 273, period: "Permian", epoch: "Early Permian" },
  { start: 273, end: 260, period: "Permian", epoch: "Middle Permian" },
  { start: 260, end: 252, period: "Permian", epoch: "Late Permian" },
  { start: 252, end: 247, period: "Triassic", epoch: "Early Triassic" },
  { start: 247, end: 237, period: "Triassic", epoch: "Middle Triassic" },
  { start: 237, end: 201, period: "Triassic", epoch: "Late Triassic" },
  { start: 201, end: 174, period: "Jurassic", epoch: "Early Jurassic" },
  { start: 174, end: 163, period: "Jurassic", epoch: "Middle Jurassic" },
  { start: 163, end: 145, period: "Jurassic", epoch: "Late Jurassic" },
  { start: 145, end: 100.5, period: "Cretaceous", epoch: "Early Cretaceous" },
  { start: 100.5, end: 66, period: "Cretaceous", epoch: "Late Cretaceous" },
  { start: 66, end: 56, period: "Paleogene", epoch: "Paleocene" },
  { start: 56, end: 33.9, period: "Paleogene", epoch: "Eocene" },
  { start: 33.9, end: 23, period: "Paleogene", epoch: "Oligocene" },
  { start: 23, end: 5.3, period: "Neogene", epoch: "Miocene" },
  { start: 5.3, end: 2.6, period: "Neogene", epoch: "Pliocene" },
  { start: 2.6, end: 0.012, period: "Neogene", epoch: "Pleistocene" },
  { start: 0.012, end: 0, period: "Neogene", epoch: "Holocene" },
];

export function getEpochInfoForMya(mya) {
  const clamped = Math.max(0, Math.min(TIMELINE_MAX_MYA, mya));
  for (const r of EPOCH_RANGES) {
    if (clamped <= r.start && clamped >= r.end) {
      return { period: r.period, epoch: r.epoch };
    }
  }
  return { period: "Neogene", epoch: "Holocene" };
}

export function getDefaultViewForMya(mya) {
  if (mya >= 540) return { lat: -15, lng: 10 };   // Southern Gondwana / Rodinia
  if (mya >= 360) return { lat: -18, lng: -15 };  // Euramerica & Gondwana
  if (mya >= 200) return { lat: 8, lng: 15 };     // Pangaea supercontinent
  if (mya >= 120) return { lat: 18, lng: -10 };   // Laurasia & rifting Atlantic
  if (mya >= 55) return { lat: 16, lng: -20 };    // Cretaceous continents & Interior Seaway
  return { lat: 20, lng: 15 };                    // Cenozoic & Modern continents
}

const PALEOMAP = {
  "750ma": "/paleomaps/750ma.jpg",
  "690ma": "/paleomaps/690ma.jpg",
  "600ma": "/paleomaps/600ma.jpg",
  "540ma": "/paleomaps/540ma.jpg",
  "470ma": "/paleomaps/470ma.jpg",
  "430ma": "/paleomaps/430ma.jpg",
  "370ma": "/paleomaps/370ma.jpg",
  "300ma": "/paleomaps/300ma.jpg",
  "260ma": "/paleomaps/260ma.jpg",
  "240ma": "/paleomaps/240ma.jpg",
  "220ma": "/paleomaps/220ma.jpg",
  "150ma": "/paleomaps/150ma.jpg",
  "105ma": "/paleomaps/105ma.jpg",
  "65ma": "/paleomaps/65ma.jpg",
  "20ma": "/paleomaps/20ma.jpg",
};

export const PREHISTORIC_STOPS = [
  {
    id: "750ma",
    mya: 750,
    ageLabel: "750 Ma",
    headline: "750 million years ago",
    period: "Tonian",
    epoch: "Tonian Period",
    milestone: "Rodinia supercontinent",
    shortNote: "Barren supercontinent begins breaking apart",
    summary:
      "The ancient supercontinent Rodinia straddles the equator beneath a barren landscape. Life exists strictly in the oceans as microbial mats and early eukaryotic algae.",
    avgTempC: 18,
    oxygenPct: 2,
    color: "#d9a441",
    mapUrl: PALEOMAP["750ma"],
    fossilSites: [
      {
        id: "750-chuar",
        name: "Chuar Group (Grand Canyon)",
        dinosaurs: "Vase-shaped microfossils (early testate amoebae)",
        description:
          "Shallow marine shales preserving some of the earliest complex eukaryotic microfossils on Earth.",
        lat: 10.0,
        lng: -58.0,
      },
      {
        id: "750-vindhyan",
        name: "Vindhyan Supergroup (India)",
        dinosaurs: "Stromatolites & multicellular algae",
        description:
          "Epicontinental seas across ancient India preserving vast cyanobacterial stromatolite reefs.",
        lat: -18.0,
        lng: 42.0,
      },
    ],
  },
  {
    id: "660ma",
    mya: 660,
    ageLabel: "660 Ma",
    headline: "660 million years ago",
    period: "Cryogenian",
    epoch: "Cryogenian Period",
    milestone: "Snowball Earth",
    shortNote: "Global glaciation encases oceans in ice",
    summary:
      "Runaway ice-albedo cooling plunges Earth into the Sturtian–Marinoan Snowball Earth glaciations, locking oceans beneath kilometer-thick ice until volcanic CO₂ thaws the planet.",
    avgTempC: -35,
    oxygenPct: 4,
    color: "#d9b44f",
    mapUrl: PALEOMAP["690ma"],
    fossilSites: [
      {
        id: "660-flinders",
        name: "Flinders Ranges (South Australia)",
        dinosaurs: "Elatina glacial diamictites & cap carbonates",
        description:
          "Equatorial glacial dropstones proving sea-level ice reached the tropics during Snowball Earth.",
        lat: 12.0,
        lng: 76.0,
      },
      {
        id: "660-otavi",
        name: "Otavi Group (Namibia)",
        dinosaurs: "Cryogenian glacial tills & post-glacial carbonates",
        description:
          "Classic geological record of abrupt greenhouse warming immediately following Snowball Earth meltback.",
        lat: -22.0,
        lng: -12.0,
      },
    ],
  },
  {
    id: "580ma",
    mya: 580,
    ageLabel: "580 Ma",
    headline: "580 million years ago",
    period: "Ediacaran",
    epoch: "Ediacaran Period",
    milestone: "First complex animals",
    shortNote: "Soft-bodied frond-like marine life emerges",
    summary:
      "Rising ocean oxygen after Snowball Earth sparks the Ediacaran Biota—Earth's first macroscopic, soft-bodied animals grazing tranquil seafloors without shells or predators.",
    avgTempC: 17,
    oxygenPct: 10,
    color: "#dfca61",
    mapUrl: PALEOMAP["600ma"],
    fossilSites: [
      {
        id: "580-mistaken",
        name: "Mistaken Point (Newfoundland)",
        dinosaurs: "Charnia, Fractofusus (rangeomorph fronds)",
        description:
          "Deep-sea volcanic ash beds preserving the oldest known large multicellular animal communities.",
        lat: -42.0,
        lng: -18.0,
      },
      {
        id: "580-ediacara",
        name: "Ediacara Hills (Australia)",
        dinosaurs: "Dickinsonia, Spriggina, Kimberella",
        description:
          "Shallow sandy seafloors capturing iconic quilted bilaterian and enigmatic soft-bodied fossils.",
        lat: -18.0,
        lng: 82.0,
      },
    ],
  },
  {
    id: "540ma",
    mya: 540,
    ageLabel: "540 Ma",
    headline: "540 million years ago",
    period: "Cambrian",
    epoch: "Early Cambrian",
    milestone: "First shells & Cambrian explosion",
    shortNote: "Rapid evolution of eyes, shells & animal phyla",
    summary:
      "The Cambrian Explosion rapidly gives rise to mineralized shells, compound eyes, active predators, and nearly all modern animal body plans across warm shallow seas.",
    avgTempC: 21,
    oxygenPct: 14,
    color: "#7a9c5a",
    mapUrl: PALEOMAP["540ma"],
    fossilSites: [
      {
        id: "540-burgess",
        name: "Burgess Shale (Canada)",
        dinosaurs: "Anomalocaris, Hallucigenia, Pikaia",
        description:
          "Extraordinary soft-tissue marine Lagerstätte preserving early arthropods and the early chordate Pikaia.",
        lat: 6.0,
        lng: -98.0,
      },
      {
        id: "540-chengjiang",
        name: "Chengjiang Biota (China)",
        dinosaurs: "Myllokunmingia (earliest fish), Naraoia",
        description:
          "Early Cambrian mudstones preserving the oldest known jawless vertebrates and diverse trilobites.",
        lat: 14.0,
        lng: 78.0,
      },
    ],
  },
  {
    id: "470ma",
    mya: 470,
    ageLabel: "470 Ma",
    headline: "470 million years ago",
    period: "Ordovician",
    epoch: "Middle Ordovician",
    milestone: "First vertebrates & coral reefs",
    shortNote: "Great Ordovician Biodiversification Event",
    summary:
      "Marine biodiversity triples in warm epicontinental seas as armored jawless fish, giant nautiloid cephalopods, bryozoans, and tabulate coral reefs flourish.",
    avgTempC: 20,
    oxygenPct: 15,
    color: "#008a60",
    mapUrl: PALEOMAP["470ma"],
    fossilSites: [
      {
        id: "470-fezouata",
        name: "Fezouata Biota (Morocco)",
        dinosaurs: "Aegirocassis, giant radiodonts, early horseshoe crabs",
        description:
          "High-latitude Gondwanan marine shales bridging Cambrian body plans with modern Paleozoic ecosystems.",
        lat: -64.0,
        lng: -12.0,
      },
      {
        id: "470-soom",
        name: "Soom Shale (South Africa)",
        dinosaurs: "Promissum (giant conodont), orthocone nautiloids",
        description:
          "Cold-water Gondwanan deposits recording early vertebrate teeth and marine life near the South Pole.",
        lat: -72.0,
        lng: 18.0,
      },
    ],
  },
  {
    id: "430ma",
    mya: 430,
    ageLabel: "430 Ma",
    headline: "430 million years ago",
    period: "Silurian",
    epoch: "Mid-Silurian",
    milestone: "First land plants",
    shortNote: "Vascular plants & arthropods colonize shorelines",
    summary:
      "Warm seas rebound after the Ordovician ice age as jawed fish appear in coral reefs and the earliest vascular plants like Cooksonia green damp riverbanks.",
    avgTempC: 19,
    oxygenPct: 16,
    color: "#9cc89e",
    mapUrl: PALEOMAP["430ma"],
    fossilSites: [
      {
        id: "430-ludlow",
        name: "Welsh Borderland (UK)",
        dinosaurs: "Cooksonia (earliest vascular land plant)",
        description:
          "Coastal delta deposits preserving the first upright spore-bearing land plants and early millipedes.",
        lat: -18.0,
        lng: -16.0,
      },
      {
        id: "430-gotland",
        name: "Gotland Reefs (Sweden)",
        dinosaurs: "Eurypterids (sea scorpions), tabulate corals",
        description:
          "Tropical Baltican carbonate reefs teeming with trilobites, brachiopods, and armored jawless fish.",
        lat: -12.0,
        lng: 4.0,
      },
    ],
  },
  {
    id: "380ma",
    mya: 380,
    ageLabel: "380 Ma",
    headline: "380 million years ago",
    period: "Devonian",
    epoch: "Late Devonian",
    milestone: "First forests & land animals",
    shortNote: "Age of Fishes; tetrapods step onto land",
    summary:
      "Tall Archaeopteris forests build Earth's first deep soils while armored Dunkleosteus rules the seas and lobe-finned fish like Tiktaalik evolve limbs to step ashore.",
    avgTempC: 20,
    oxygenPct: 18,
    color: "#b07b2e",
    mapUrl: PALEOMAP["370ma"],
    fossilSites: [
      {
        id: "380-ellesmere",
        name: "Ellesmere Island (Nunavut)",
        dinosaurs: "Tiktaalik roseae (fish-tetrapod transition)",
        description:
          "Equatorial Devonian river deltas preserving the iconic flat-headed, wrist-bearing fishapod Tiktaalik.",
        lat: 8.0,
        lng: -54.0,
      },
      {
        id: "380-gilboa",
        name: "Gilboa Fossil Forest (New York)",
        dinosaurs: "Eospermatopteris & Archaeopteris trees",
        description:
          "Earth's oldest preserved forest ecosystem with rooted tree stumps and early terrestrial arachnids.",
        lat: -16.0,
        lng: -32.0,
      },
      {
        id: "380-gogo",
        name: "Gogo Formation (Western Australia)",
        dinosaurs: "Materpiscis, Dunkleosteus-era placoderms",
        description:
          "Tropical Devonian barrier reef preserving 3D-mineralized armored fish and the earliest live birth.",
        lat: -22.0,
        lng: 96.0,
      },
    ],
  },
  {
    id: "310ma",
    mya: 310,
    ageLabel: "310 Ma",
    headline: "310 million years ago",
    period: "Carboniferous",
    epoch: "Late Carboniferous",
    milestone: "First reptiles & coal swamps",
    shortNote: "35% oxygen fuels giant insects & vast rainforests",
    summary:
      "Towering equatorial coal-swamp forests pump atmospheric oxygen to ~35%, powering eagle-sized Meganeura dragonflies while amniote eggs let the first reptiles leave water.",
    avgTempC: 16,
    oxygenPct: 33,
    color: "#5c9487",
    mapUrl: PALEOMAP["300ma"],
    fossilSites: [
      {
        id: "310-joggins",
        name: "Joggins Fossil Cliffs (Nova Scotia)",
        dinosaurs: "Hylonomus (earliest undisputed reptile)",
        description:
          "Hollow lycopod tree stumps trapping early reptiles and giant Arthropleura millipede trackways.",
        lat: -4.0,
        lng: -24.0,
      },
      {
        id: "310-mazon",
        name: "Mazon Creek (Illinois)",
        dinosaurs: "Tullimonstrum, early insects, fern fronds",
        description:
          "Ironstone concretions capturing extraordinary soft-bodied coal-swamp flora and delta fauna.",
        lat: -8.0,
        lng: -42.0,
      },
    ],
  },
  {
    id: "252ma",
    mya: 252,
    ageLabel: "252 Ma",
    headline: "252 million years ago",
    period: "Permian",
    epoch: "End Permian",
    milestone: "The Great Dying",
    shortNote: "Siberian Traps trigger Earth's largest extinction",
    summary:
      "Vast Siberian Traps flood basalts unleash extreme greenhouse warming and ocean anoxia, wiping out ~90% of marine species and ~70% of land vertebrates to end the Paleozoic.",
    avgTempC: 28,
    oxygenPct: 14,
    color: "#d64527",
    mapUrl: PALEOMAP["260ma"],
    fossilSites: [
      {
        id: "252-siberian",
        name: "Siberian Traps (Russia)",
        dinosaurs: "End-Permian Flood Basalt Province",
        description:
          "Millions of cubic kilometers of lava erupting through coal basins, driving catastrophic global warming.",
        lat: 62.0,
        lng: 78.0,
      },
      {
        id: "252-karoo",
        name: "Karoo Basin (South Africa)",
        dinosaurs: "Gorgonopsids, Lystrosaurus (disaster survivor)",
        description:
          "Continuous terrestrial strata recording the sudden collapse of Permian synapsids and Lystrosaurus boom.",
        lat: -54.0,
        lng: 14.0,
      },
    ],
  },
  {
    id: "240ma",
    mya: 240,
    ageLabel: "240 Ma",
    headline: "240 million years ago",
    period: "Triassic",
    epoch: "Middle Triassic",
    milestone: "Pangea supercontinent",
    shortNote: "All continents united; early archosaurs radiate",
    summary:
      "Nearly all of Earth's landmass is fused into the supercontinent Pangea, surrounded by the vast Panthalassa Ocean as early archosaurs recover after the Permian extinction.",
    avgTempC: 22,
    oxygenPct: 15,
    color: "#7c348c",
    mapUrl: PALEOMAP["240ma"],
    fossilSites: [
      {
        id: "240-manda",
        name: "Manda Beds (Tanzania)",
        dinosaurs: "Nyasasaurus, Asilisaurus",
        description:
          "Southern Pangean rift-valley beds preserving the closest known dinosauriform relatives.",
        lat: -44.0,
        lng: 24.0,
      },
      {
        id: "240-chaneres",
        name: "Chañares Formation (Argentina)",
        dinosaurs: "Lagosuchus, Marasuchus",
        description:
          "Volcanic floodplain deposits capturing small bipedal dinosauromorphs just prior to true dinosaurs.",
        lat: -45.0,
        lng: -46.0,
      },
    ],
  },
  {
    id: "220ma",
    mya: 220,
    ageLabel: "220 Ma",
    headline: "220 million years ago",
    period: "Triassic",
    epoch: "Late Triassic",
    milestone: "First dinosaurs",
    shortNote: "Early theropods & prosauropods appear",
    summary:
      "True dinosaurs emerge across Pangea's arid interiors and monsoonal floodplains alongside early crocodilians, pterosaurs, and the first small mammals.",
    avgTempC: 21,
    oxygenPct: 16,
    color: "#7c348c",
    mapUrl: PALEOMAP["220ma"],
    fossilSites: [
      {
        id: "220-ischigualasto",
        name: "Ischigualasto Formation",
        dinosaurs: "Herrerasaurus, Eoraptor, Panphagia",
        description:
          "Northwestern Argentina beds preserving the earliest diverse dinosaur assemblage on southwestern Pangea.",
        lat: -42.5,
        lng: -48.0,
      },
      {
        id: "220-ghost-ranch",
        name: "Ghost Ranch (Chinle)",
        dinosaurs: "Coelophysis, Placerias, Postosuchus",
        description:
          "Equatorial western Pangean bonebed preserving hundreds of articulated Coelophysis skeletons.",
        lat: 12.0,
        lng: -32.0,
      },
      {
        id: "220-maleri",
        name: "Maleri Formation (India)",
        dinosaurs: "Alwalkeria, Jaklapallisaurus",
        description:
          "Pranhita-Godavari rift valley deposits preserving early Indian dinosaurs alongside phytosaurs.",
        lat: -38.0,
        lng: 56.0,
      },
    ],
  },
  {
    id: "150ma",
    mya: 150,
    ageLabel: "150 Ma",
    headline: "150 million years ago",
    period: "Jurassic",
    epoch: "Late Jurassic",
    milestone: "First birds",
    shortNote: "Archaeopteryx & peak giant sauropods",
    summary:
      "Pangea rifts into Laurasia and Gondwana as the young Atlantic opens. Lush conifer-fern floodplains support towering sauropods and the earliest feathered birds.",
    avgTempC: 19,
    oxygenPct: 24,
    color: "#2d9cb8",
    mapUrl: PALEOMAP["150ma"],
    fossilSites: [
      {
        id: "150-morrison",
        name: "Morrison Formation",
        dinosaurs: "Allosaurus, Stegosaurus, Diplodocus, Brachiosaurus",
        description:
          "Expansive western Laurasian floodplains famous for giant sauropods and apex Jurassic theropods.",
        lat: 33.0,
        lng: -68.0,
      },
      {
        id: "150-solnhofen",
        name: "Solnhofen Lagoon",
        dinosaurs: "Archaeopteryx, Compsognathus",
        description:
          "Tropical European island lagoons preserving exquisitely detailed feathered fossils of Archaeopteryx.",
        lat: 34.0,
        lng: 16.0,
      },
      {
        id: "150-tendaguru",
        name: "Tendaguru Formation",
        dinosaurs: "Giraffatitan, Kentrosaurus",
        description:
          "Eastern Gondwanan coastal flats yielding towering brachiosaurids closely tied to North American fauna.",
        lat: -28.0,
        lng: 32.0,
      },
    ],
  },
  {
    id: "100ma",
    mya: 100,
    ageLabel: "100 Ma",
    headline: "100 million years ago",
    period: "Cretaceous",
    epoch: "Mid-Cretaceous",
    milestone: "First flowers",
    shortNote: "Angiosperms spread; peak sea levels",
    summary:
      "Flowering plants transform terrestrial ecosystems while extreme greenhouse warmth drives sea levels +170 m higher, flooding North America's Western Interior Seaway.",
    avgTempC: 25,
    oxygenPct: 26,
    color: "#6cb347",
    mapUrl: PALEOMAP["105ma"],
    fossilSites: [
      {
        id: "100-kem-kem",
        name: "Kem Kem Beds (Morocco)",
        dinosaurs: "Spinosaurus, Carcharodontosaurus",
        description:
          "Vast North African mangrove delta teeming with semi-aquatic Spinosaurus and giant predatory theropods.",
        lat: 16.0,
        lng: -4.0,
      },
      {
        id: "100-neuquen",
        name: "Neuquén Basin (Patagonia)",
        dinosaurs: "Argentinosaurus, Giganotosaurus",
        description:
          "South American river valleys home to the largest terrestrial animals in Earth's history.",
        lat: -42.0,
        lng: -62.0,
      },
    ],
  },
  {
    id: "66ma",
    mya: 66,
    ageLabel: "66 Ma",
    headline: "66 million years ago",
    period: "Cretaceous",
    epoch: "End Cretaceous",
    milestone: "Dinosaur extinction",
    shortNote: "Chicxulub asteroid ends the Mesozoic Era",
    summary:
      "Dinosaurs reach peak diversity on separating continents—ending abruptly when the 10-km Chicxulub asteroid strikes Yucatán, triggering the K-Pg mass extinction.",
    avgTempC: 23,
    oxygenPct: 26,
    color: "#6cb347",
    mapUrl: PALEOMAP["65ma"],
    fossilSites: [
      {
        id: "66-chicxulub",
        name: "Chicxulub Impact Site",
        dinosaurs: "K-Pg Boundary Asteroid Impact",
        description:
          "10-km asteroid impact crater on the Yucatán carbonate platform that triggered global impact winter.",
        lat: 21.4,
        lng: -89.5,
      },
      {
        id: "66-hell-creek",
        name: "Hell Creek Formation",
        dinosaurs: "Tyrannosaurus rex, Triceratops, Ankylosaurus",
        description:
          "Subtropical coastal plains preserving the final non-avian dinosaur ecosystems right up to the K-Pg layer.",
        lat: 48.0,
        lng: -98.0,
      },
      {
        id: "66-lameta",
        name: "Lameta Formation (India)",
        dinosaurs: "Rajasaurus, Isisaurus",
        description:
          "Island-continent India drifting north just as the massive Deccan Traps flood basalts begin erupting.",
        lat: -18.0,
        lng: 64.0,
      },
    ],
  },
  {
    id: "20ma",
    mya: 20,
    ageLabel: "20 Ma",
    headline: "20 million years ago",
    period: "Neogene",
    epoch: "Early Miocene",
    milestone: "First apes & early Miocene",
    shortNote: "Himalayas rise; grasslands & apes expand",
    summary:
      "India's collision uplifts the Himalayas and intensifies Asian monsoons as grasslands spread across cooling continents and early apes diversify across Africa and Eurasia.",
    avgTempC: 17,
    oxygenPct: 21,
    color: "#e6dc2a",
    mapUrl: PALEOMAP["20ma"],
    fossilSites: [
      {
        id: "20-rusinga",
        name: "Rusinga Island (Kenya)",
        dinosaurs: "Proconsul (early ape), Deinotherium",
        description:
          "East African Miocene forest deposits preserving Proconsul, a foundational early hominoid primate.",
        lat: -0.4,
        lng: 34.2,
      },
      {
        id: "20-siwaliks",
        name: "Siwalik Foreland (India/Pakistan)",
        dinosaurs: "Sivapithecus, ancestral elephants",
        description:
          "Sediments shed from the rapidly rising Himalayas recording South Asia's Miocene monsoon shift.",
        lat: 31.5,
        lng: 75.5,
      },
    ],
  },
  {
    id: "0ma",
    mya: 0,
    ageLabel: "Today",
    headline: "Present Day",
    period: "Neogene",
    epoch: "Holocene",
    milestone: "Modern Earth",
    shortNote: "Today's continents, ice caps & civilization",
    summary:
      "Present-day Earth with polar ice caps, modern continental coastlines, and active plate tectonics—observed live from orbit by NASA and ISRO satellites.",
    avgTempC: 15,
    oxygenPct: 21,
    color: "#e6dc2a",
    mapUrl: null,
    fossilSites: [
      {
        id: "0-olduvai",
        name: "Olduvai Gorge (Tanzania)",
        dinosaurs: "Homo habilis, Paranthropus boisei",
        description:
          "Cradle of humankind in the East African Rift preserving nearly two million years of human evolution.",
        lat: -2.99,
        lng: 35.35,
      },
      {
        id: "0-deccan",
        name: "Deccan Traps (India)",
        dinosaurs: "K-Pg Volcanic Province",
        description:
          "One of the largest volcanic provinces on Earth, erupted 66 million years ago across west-central India.",
        lat: 19.5,
        lng: 75.5,
      },
    ],
  },
];

export const ERA_SPECIMENS = {
  tonian: [
    {
      id: "stromatolite",
      name: "Stromatolites",
      habitat: "Ocean",
      sizeLabel: "0.3 – 1 m mounds",
      sizeMeters: 0.7,
      hook: "Layered microbial reefs built by oxygen-producing cyanobacteria along Rodinia's shallow sunlit coasts.",
      lat: -22,
      lng: 125,
      imageUrl: "/life/stromatolite.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "algae",
      name: "Early Eukaryotic Algae",
      habitat: "Ocean",
      sizeLabel: "1 – 5 cm filaments",
      sizeMeters: 0.05,
      hook: "Early red and green multicellular algae pioneering complex eukaryotic life in shallow Tonian seas.",
      lat: 14,
      lng: -145,
      imageUrl: "/life/algae.jpg",
      imageCredit: "Wikimedia Commons",
    },
  ],
  cryogenian: [
    {
      id: "hydrothermal_vent",
      name: "Hydrothermal Vent Microbes",
      habitat: "Ocean",
      sizeLabel: "Microscopic colonies",
      sizeMeters: 0.01,
      hook: "Volcanic deep-sea vents sheltered chemosynthetic life beneath kilometer-thick Snowball Earth ice.",
      lat: -10,
      lng: 30,
      imageUrl: "/life/hydrothermal_vent.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "sponge",
      name: "Early Demosponges",
      habitat: "Ocean",
      sizeLabel: "5 – 20 cm",
      sizeMeters: 0.15,
      hook: "Simple filter-feeding sponges—among the earliest animal lineages to endure global glaciations.",
      lat: -32,
      lng: 138,
      imageUrl: "/life/sponge.jpg",
      imageCredit: "Wikimedia Commons",
    },
  ],
  ediacaran: [
    {
      id: "dickinsonia",
      name: "Dickinsonia",
      habitat: "Ocean",
      sizeLabel: "Up to 1.4 m",
      sizeMeters: 1.4,
      hook: "Iconic quilted, rib-like oval animal that grazed on microbial mats across calm Ediacaran seafloors.",
      lat: -28,
      lng: 135,
      imageUrl: "/life/dickinsonia.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "charnia",
      name: "Charnia",
      habitat: "Ocean",
      sizeLabel: "Up to 2 m tall",
      sizeMeters: 2.0,
      hook: "Deep-water frond-like organism anchored to the seabed, absorbing nutrients directly from ocean currents.",
      lat: -45,
      lng: -30,
      imageUrl: "/life/charnia.png",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "kimberella",
      name: "Kimberella",
      habitat: "Ocean",
      sizeLabel: "Up to 15 cm",
      sizeMeters: 0.15,
      hook: "Early bilaterian mollusk-like grazer that left scratch marks scraping microbial biofilms.",
      lat: -15,
      lng: 40,
      imageUrl: "/life/kimberella.jpg",
      imageCredit: "Wikimedia Commons",
    },
  ],
  cambrian: [
    {
      id: "anomalocaris",
      name: "Anomalocaris",
      habitat: "Ocean",
      sizeLabel: "Up to 1 m",
      sizeMeters: 1.0,
      hook: "Earth's first marine apex predator, hunting with compound eyes and spiny grasping appendages.",
      lat: 5,
      lng: -115,
      imageUrl: "/life/anomalocaris.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "trilobite",
      name: "Trilobites",
      habitat: "Ocean",
      sizeLabel: "3 – 45 cm",
      sizeMeters: 0.25,
      hook: "Armored three-lobed arthropods with calcite lenses that dominated Cambrian seafloors.",
      lat: -22,
      lng: 10,
      imageUrl: "/life/trilobite.png",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "pikaia",
      name: "Pikaia",
      habitat: "Ocean",
      sizeLabel: "~4 cm",
      sizeMeters: 0.04,
      hook: "Ribbon-like early chordate possessing a primitive notochord—a distant relative of all vertebrates.",
      lat: -12,
      lng: -78,
      imageUrl: "/life/pikaia.jpg",
      imageCredit: "Wikimedia Commons",
    },
  ],
  ordovician: [
    {
      id: "cameroceras",
      name: "Cameroceras",
      habitat: "Ocean",
      sizeLabel: "Up to 6 m",
      sizeMeters: 6.0,
      hook: "Giant straight-shelled nautiloid ambush predator ruling Ordovician reefs and open shelves.",
      lat: -18,
      lng: -65,
      imageUrl: "/life/cameroceras.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "crinoid",
      name: "Sea Lilies (Crinoids)",
      habitat: "Ocean",
      sizeLabel: "0.5 – 2 m stalks",
      sizeMeters: 1.2,
      hook: "Feathery echinoderms forming dense underwater 'meadows' across flooded Ordovician continents.",
      lat: -35,
      lng: 25,
      imageUrl: "/life/crinoid.jpg",
      imageCredit: "Wikimedia Commons",
    },
  ],
  silurian: [
    {
      id: "cooksonia",
      name: "Cooksonia",
      habitat: "Land",
      sizeLabel: "3 – 7 cm tall",
      sizeMeters: 0.06,
      hook: "One of the earliest vascular land plants, anchoring along damp Silurian riverbanks and coastlines.",
      lat: -20,
      lng: -20,
      imageUrl: "/life/cooksonia.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "eurypterid",
      name: "Sea Scorpions (Eurypterids)",
      habitat: "Ocean",
      sizeLabel: "Up to 2.5 m",
      sizeMeters: 2.5,
      hook: "Armored predatory arthropods with paddle-like swimming legs patrolling shallow coastal lagoons.",
      lat: -8,
      lng: -60,
      imageUrl: "/life/eurypterid.jpg",
      imageCredit: "Wikimedia Commons",
    },
  ],
  devonian: [
    {
      id: "dunkleosteus",
      name: "Dunkleosteus",
      habitat: "Ocean",
      sizeLabel: "~4 – 6 m",
      sizeMeters: 5.0,
      hook: "Bone-plated placoderm apex predator with self-sharpening shearing jaw blades.",
      lat: -15,
      lng: -45,
      imageUrl: "/life/dunkleosteus.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "tiktaalik",
      name: "Tiktaalik",
      habitat: "Land",
      sizeLabel: "~2.7 m",
      sizeMeters: 2.7,
      hook: "Lobe-finned 'fishapod' with wrist bones and lungs bridging the leap from shallow water onto land.",
      lat: 12,
      lng: -25,
      imageUrl: "/life/tiktaalik.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "archaeopteris",
      name: "Archaeopteris",
      habitat: "Land",
      sizeLabel: "Up to 30 m tall",
      sizeMeters: 30.0,
      hook: "Deep-rooted woody trees that built Earth's first global forests and drew down atmospheric CO₂.",
      lat: -25,
      lng: 15,
      imageUrl: "/life/archaeopteris.jpg",
      imageCredit: "Wikimedia Commons",
    },
  ],
  carboniferous: [
    {
      id: "meganeura",
      name: "Meganeura",
      habitat: "Air",
      sizeLabel: "70 cm wingspan",
      sizeMeters: 0.7,
      hook: "Hawk-sized griffinfly enabled by supercharged 30%+ Carboniferous atmospheric oxygen.",
      lat: 5,
      lng: -15,
      imageUrl: "/life/meganeura.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "arthropleura",
      name: "Arthropleura",
      habitat: "Land",
      sizeLabel: "Up to 2.5 m long",
      sizeMeters: 2.5,
      hook: "Largest known land invertebrate in Earth's history—a giant millipede crawling through coal swamps.",
      lat: -4,
      lng: -32,
      imageUrl: "/life/arthropleura.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "lepidodendron",
      name: "Lepidodendron",
      habitat: "Land",
      sizeLabel: "Up to 40 m tall",
      sizeMeters: 40.0,
      hook: "Towering scale-trees of the equatorial coal rainforests whose buried trunks formed modern coal seams.",
      lat: 2,
      lng: 10,
      imageUrl: "/life/lepidodendron.jpg",
      imageCredit: "Wikimedia Commons",
    },
  ],
  permian: [
    {
      id: "dimetrodon",
      name: "Dimetrodon",
      habitat: "Land",
      sizeLabel: "~3.5 m long",
      sizeMeters: 3.5,
      hook: "Sail-backed synapsid apex predator—closer to mammals than dinosaurs—stalking early Pangaea.",
      lat: 10,
      lng: -22,
      imageUrl: "/life/dimetrodon.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "gorgonops",
      name: "Gorgonops",
      habitat: "Land",
      sizeLabel: "~2 – 3 m",
      sizeMeters: 2.5,
      hook: "Saber-toothed therapsid hunter dominating late Permian floodplains before the Great Dying.",
      lat: -42,
      lng: 22,
      imageUrl: "/life/gorgonops.png",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "lystrosaurus",
      name: "Lystrosaurus",
      habitat: "Land",
      sizeLabel: "~1 m",
      sizeMeters: 1.0,
      hook: "Hardy burrowing dicynodont herbivore that survived the Permian–Triassic extinction in massive numbers.",
      lat: -52,
      lng: 68,
      imageUrl: "/life/lystrosaurus.jpg",
      imageCredit: "Wikimedia Commons",
    },
  ],
  triassic: [
    {
      id: "coelophysis",
      name: "Coelophysis",
      habitat: "Land",
      sizeLabel: "~3 m long",
      sizeMeters: 3.0,
      hook: "Fast, hollow-boned early theropod dinosaur hunting in arid Late Triassic river valleys.",
      lat: 18,
      lng: -35,
      imageUrl: "/life/coelophysis.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "plateosaurus",
      name: "Plateosaurus",
      habitat: "Land",
      sizeLabel: "~8 m long",
      sizeMeters: 8.0,
      hook: "One of the first large plant-eating prosauropod dinosaurs roaming northern Pangaea.",
      lat: 35,
      lng: 12,
      imageUrl: "/life/plateosaurus.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "ichthyosaur",
      name: "Ichthyosaurus",
      habitat: "Ocean",
      sizeLabel: "2 – 4 m",
      sizeMeters: 3.0,
      hook: "Streamlined, dolphin-like marine reptile thriving in the warm Tethys and Panthalassic oceans.",
      lat: 12,
      lng: 55,
      imageUrl: "/life/ichthyosaur.jpg",
      imageCredit: "Wikimedia Commons",
    },
  ],
  jurassic: [
    {
      id: "brachiosaurus",
      name: "Brachiosaurus",
      habitat: "Land",
      sizeLabel: "~22 m long, 12 m tall",
      sizeMeters: 22.0,
      hook: "Colossal high-browsing sauropod towering over Jurassic conifer forests.",
      lat: 28,
      lng: -48,
      imageUrl: "/life/brachiosaurus.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "stegosaurus",
      name: "Stegosaurus",
      habitat: "Land",
      sizeLabel: "~9 m long",
      sizeMeters: 9.0,
      hook: "Plated herbivore wielding a four-spiked tail ('thagomizer') against Allosaurus.",
      lat: 34,
      lng: -62,
      imageUrl: "/life/stegosaurus.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "archaeopteryx",
      name: "Archaeopteryx",
      habitat: "Air",
      sizeLabel: "~50 cm wingspan",
      sizeMeters: 0.5,
      hook: "Feathered transitional icon linking theropod dinosaurs to the earliest flying birds.",
      lat: 32,
      lng: 15,
      imageUrl: "/life/archaeopteryx.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "allosaurus",
      name: "Allosaurus",
      habitat: "Land",
      sizeLabel: "~9.5 m long",
      sizeMeters: 9.5,
      hook: "Apex Jurassic theropod prowling western North American floodplains.",
      lat: 36,
      lng: -54,
      imageUrl: "/life/allosaurus.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "diplodocus",
      name: "Diplodocus",
      habitat: "Land",
      sizeLabel: "~26 m long",
      sizeMeters: 26.0,
      hook: "Whip-tailed giant sauropod grazing across sweeping Late Jurassic fern plains.",
      lat: 31,
      lng: -58,
      imageUrl: "/life/diplodocus.jpg",
      imageCredit: "Wikimedia Commons",
    },
  ],
  cretaceous: [
    {
      id: "tyrannosaurus",
      name: "Tyrannosaurus rex",
      habitat: "Land",
      sizeLabel: "~12.5 m long",
      sizeMeters: 12.5,
      hook: "Bone-crushing Late Cretaceous apex theropod patrolling western North America.",
      lat: 44,
      lng: -98,
      imageUrl: "/life/tyrannosaurus.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "triceratops",
      name: "Triceratops",
      habitat: "Land",
      sizeLabel: "~9 m long",
      sizeMeters: 9.0,
      hook: "Three-horned frilled ceratopsian grazing among the newly evolved flowering plants.",
      lat: 38,
      lng: -108,
      imageUrl: "/life/triceratops.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "mosasaurus",
      name: "Mosasaurus",
      habitat: "Ocean",
      sizeLabel: "Up to 15 m",
      sizeMeters: 15.0,
      hook: "Colossal apex marine lizard ruling the warm Cretaceous inland seas and Tethys Ocean.",
      lat: 35,
      lng: 14,
      imageUrl: "/life/mosasaurus.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "quetzalcoatlus",
      name: "Quetzalcoatlus",
      habitat: "Air",
      sizeLabel: "10 – 11 m wingspan",
      sizeMeters: 10.5,
      hook: "Giraffe-tall azhdarchid pterosaur—one of the largest flying animals ever to soar Earth's skies.",
      lat: 26,
      lng: -92,
      imageUrl: "/life/quetzalcoatlus.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "velociraptor",
      name: "Velociraptor",
      habitat: "Land",
      sizeLabel: "~2 m long",
      sizeMeters: 2.0,
      hook: "Feathered, sickle-clawed dromaeosaur hunting across arid Cretaceous Mongolian dunes.",
      lat: 43,
      lng: 102,
      imageUrl: "/life/velociraptor.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "spinosaurus",
      name: "Spinosaurus",
      habitat: "Land",
      sizeLabel: "~14 – 15 m long",
      sizeMeters: 14.5,
      hook: "Sail-backed, crocodile-snouted semi-aquatic giant hunting giant fish in North African rivers.",
      lat: 24,
      lng: 18,
      imageUrl: "/life/spinosaurus.jpg",
      imageCredit: "Wikimedia Commons",
    },
  ],
  paleogene: [
    {
      id: "basilosaurus",
      name: "Basilosaurus",
      habitat: "Ocean",
      sizeLabel: "15 – 18 m",
      sizeMeters: 16.5,
      hook: "Serpentine early whale marking the full return of mammals to the open oceans.",
      lat: 24,
      lng: 28,
      imageUrl: "/life/basilosaurus.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "titanoboa",
      name: "Titanoboa",
      habitat: "Land",
      sizeLabel: "~13 m long",
      sizeMeters: 13.0,
      hook: "Bus-length Paleocene boa thriving in the hot, humid rainforests of ancient Colombia.",
      lat: 6,
      lng: -72,
      imageUrl: "/life/titanoboa.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "early_horse",
      name: "Eohippus (Dawn Horse)",
      habitat: "Land",
      sizeLabel: "~30 cm tall",
      sizeMeters: 0.4,
      hook: "Fox-sized four-toed early horse browsing lush Eocene forests before grasslands spread.",
      lat: 42,
      lng: -102,
      imageUrl: "/life/early_horse.jpg",
      imageCredit: "Wikimedia Commons",
    },
  ],
  neogene: [
    {
      id: "megalodon",
      name: "Megalodon",
      habitat: "Ocean",
      sizeLabel: "15 – 18 m",
      sizeMeters: 16.5,
      hook: "Colossal apex shark prowling warm Miocene–Pliocene oceans hunting baleen whales.",
      lat: 18,
      lng: -58,
      imageUrl: "/life/megalodon.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "smilodon",
      name: "Smilodon",
      habitat: "Land",
      sizeLabel: "~2 m long",
      sizeMeters: 2.0,
      hook: "Iconic saber-toothed cat ambushing Ice Age megafauna across open Americas savannas.",
      lat: 34,
      lng: -118,
      imageUrl: "/life/smilodon.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "ardipithecus",
      name: "Ardipithecus",
      habitat: "Land",
      sizeLabel: "~1.2 m tall",
      sizeMeters: 1.2,
      hook: "Early woodland hominin combining upright walking with grasping big toes for climbing.",
      lat: 10,
      lng: 40.5,
      imageUrl: "/life/ardipithecus.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "australopithecus",
      name: "Australopithecus",
      habitat: "Land",
      sizeLabel: "1.1 – 1.4 m tall",
      sizeMeters: 1.25,
      hook: "Early upright-walking hominin navigating East Africa's expanding woodlands and savannas.",
      lat: -3,
      lng: 36,
      imageUrl: "/life/australopithecus.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "homo_habilis",
      name: "Homo habilis",
      habitat: "Land",
      sizeLabel: "~1.0 – 1.35 m tall",
      sizeMeters: 1.2,
      hook: "Early stone toolmaker ('Handy Man') crafting Oldowan flakes across East Africa.",
      lat: -2.9,
      lng: 35.3,
      imageUrl: "/life/homo_habilis.png",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "homo_erectus",
      name: "Homo erectus",
      habitat: "Land",
      sizeLabel: "~1.5 – 1.8 m tall",
      sizeMeters: 1.68,
      hook: "First hominin to master fire, craft handaxes, and disperse out of Africa across Eurasia.",
      lat: -7.4,
      lng: 110.8,
      imageUrl: "/life/homo_erectus.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "neanderthal",
      name: "Neanderthal",
      habitat: "Land",
      sizeLabel: "~1.55 – 1.7 m tall",
      sizeMeters: 1.65,
      hook: "Cold-adapted Ice Age Eurasian humans with complex tools, art, and intentional burials.",
      lat: 51.2,
      lng: 6.9,
      imageUrl: "/life/neanderthal.jpg",
      imageCredit: "Wikimedia Commons",
    },
    {
      id: "homo_sapiens",
      name: "Homo sapiens",
      habitat: "Land",
      sizeLabel: "~1.6 – 1.85 m tall",
      sizeMeters: 1.72,
      hook: "Modern humans—symbolic language, art, science, spaceflight, and global civilization.",
      lat: 31.8,
      lng: -8.8,
      imageUrl: "/life/homo_sapiens.jpg",
      imageCredit: "Wikimedia Commons",
    },
  ],
};

const FULL_SPECIES_CATALOG = {
  ...EARLY_SPECIES_BY_PERIOD,
  ...LATE_SPECIES_BY_PERIOD,
};

export function getFossilSitesForMya(mya) {
  const period = getPeriodForMya(mya);
  return getFossilSitesForPeriod(period.id);
}

export function getSpecimensForMya(mya) {
  const period = getPeriodForMya(mya);
  const list = FULL_SPECIES_CATALOG[period.id] || [];
  return list.map((spec) => ({
    ...spec,
    hook: spec.description,
    imageUrl: SPECIES_IMAGE_MAP[spec.id] || null,
    imageCredit: SPECIES_IMAGE_MAP[spec.id] ? "Wikimedia Commons" : null,
  }));
}
