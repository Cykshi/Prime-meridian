import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Cloud,
  Compass,
  Crosshair,
  Gauge,
  Globe2,
  Leaf,
  Minus,
  Navigation,
  Network,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Tag,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  OUTER_CATEGORY_FILTERS,
  OUTER_OBJECT_BY_ID,
  OUTER_QUICK_JUMP_IDS,
  OUTER_SPACE_OBJECTS,
  formatCosmicSpeed,
  formatEarthTimePerLocalHour,
  formatLightYears,
  formatSchwarzschildRatio,
} from "../features/outerSpace/outerSpaceCatalog";
import {
  loadNasaExoplanetCatalog,
  searchOuterCatalog,
} from "../features/outerSpace/nasaExoplanetCatalog";
import {
  OUTER_SPACE_ENGINE_REV,
  createOuterSpaceEngine,
} from "../features/outerSpace/outerSpaceSceneEngine";
import { createSpaceAudioEngine } from "../features/space/spaceAudioEngine";
import OuterSpaceInspector from "../components/space/OuterSpaceInspector";
import {
  COSMIC_EPOCH_PRESETS,
  MAX_COSMIC_DELTA_YEARS,
  computeCosmicState,
  deltaYearsToSlider,
  formatCosmicEpoch,
  sliderToDeltaYears,
} from "../utils/cosmologyPhysics";

const GLASS_SURFACE = {
  background: "rgba(5, 8, 17, 0.88)",
  backdropFilter: "blur(10px) saturate(125%)",
  WebkitBackdropFilter: "blur(10px) saturate(125%)",
  border: "1px solid rgba(255, 255, 255, 0.12)",
  boxShadow:
    "inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 14px 44px rgba(0, 0, 0, 0.72)",
};

const DOCK_SURFACE = {
  background: "rgba(5, 8, 17, 0.88)",
  backdropFilter: "blur(10px) saturate(125%)",
  WebkitBackdropFilter: "blur(10px) saturate(125%)",
  border: "1px solid rgba(255, 255, 255, 0.12)",
  boxShadow:
    "inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 14px 44px rgba(0, 0, 0, 0.72)",
};

const ACTIVE_PILL = {
  background: "rgba(56, 189, 248, 0.14)",
  borderColor: "rgba(56, 189, 248, 0.38)",
  boxShadow: "inset 0 0 12px rgba(56, 189, 248, 0.08)",
};

const ACTIVE_HZ_PILL = {
  background: "rgba(16, 185, 129, 0.16)",
  borderColor: "rgba(52, 211, 153, 0.45)",
  boxShadow: "inset 0 0 12px rgba(16, 185, 129, 0.12)",
};

const ACTIVE_COSMO_PILL = {
  background: "rgba(139, 92, 246, 0.18)",
  borderColor: "rgba(167, 139, 250, 0.45)",
  boxShadow: "inset 0 0 12px rgba(139, 92, 246, 0.12)",
};

const SEARCH_DROPDOWN_SURFACE = {
  background: "rgba(8, 12, 22, 0.94)",
  backdropFilter: "blur(10px) saturate(125%)",
  WebkitBackdropFilter: "blur(10px) saturate(125%)",
  border: "1px solid rgba(255, 255, 255, 0.12)",
  boxShadow: "0 24px 56px rgba(0, 0, 0, 0.72)",
};

const SPEED_OPTIONS = [
  { id: "1x", label: "1x", mult: 1 },
  { id: "2x", label: "2x", mult: 2 },
  { id: "4x", label: "4x", mult: 4 },
];

const LAYER_TOGGLES = [
  { id: "stars", label: "Stars", Icon: Star },
  { id: "labels", label: "Labels", Icon: Tag },
  { id: "habitableZone", label: "Green Belt", Icon: Leaf, isHz: true },
  { id: "nebulae", label: "Nebulae", Icon: Cloud },
  { id: "cosmicWeb", label: "Cosmic Web", Icon: Network },
];

const QUICK_JUMP_LABELS = {
  "milky-way": "MILKY WAY",
  "sagittarius-a": "SAGITTARIUS A*",
  "trappist-1": "TRAPPIST-1",
  "proxima-centauri": "PROXIMA",
  "pillars-of-creation": "PILLARS",
  "orion-nebula": "ORION",
  andromeda: "ANDROMEDA",
  "m87-star": "M87*",
  "ton-618": "TON 618",
};

const PAGE_SIZE = 60;

function getDotColor(obj) {
  if (obj?.inHabitableZone || obj?.hasHabitableZonePlanet) return "bg-emerald-400";
  switch (obj?.category) {
    case "stars":
      return "bg-sky-200";
    case "exoplanets":
      return "bg-cyan-300";
    case "nebulae":
      return "bg-pink-300";
    case "black-holes":
      return "bg-amber-300";
    case "galaxies":
      return "bg-violet-300";
    default:
      return "bg-slate-200";
  }
}

function formatEta(sec) {
  if (!Number.isFinite(sec) || sec <= 0.05) return "ARRIVED";
  if (sec < 10) return `${sec.toFixed(1)}s`;
  return `${Math.ceil(sec)}s`;
}

function OuterSpacePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const deepLinkAppliedRef = useRef("");
  const mountRef = useRef(null);
  const engineRef = useRef(null);
  const searchBoxRef = useRef(null);
  const panelRef = useRef(null);
  const zoomHoldTimerRef = useRef(null);
  const zoomHeldRef = useRef(false);
  const nasaCatalogRef = useRef(null);
  const audioRef = useRef(null);

  const [nasaCatalog, setNasaCatalog] = useState(null);
  const [bhTelemetry, setBhTelemetry] = useState(null);
  const [isMuted, setIsMuted] = useState(true);
  const [panelViewMode, setPanelViewMode] = useState("global"); // 'global' master list | 'sector'
  const [sectorId, setSectorId] = useState("milky-way");
  const [parkedTargetId, setParkedTargetId] = useState("milky-way");
  const [selectedId, setSelectedId] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);

  const [flightState, setFlightState] = useState({
    inFlight: false,
    originName: "Milky Way",
    destName: "Milky Way",
    destId: "milky-way",
    speedLyPerSec: 0,
    remainingLy: 0,
    etaSec: 0,
    progress: 1,
  });
  const [speedId, setSpeedId] = useState("1x");
  const [isPaused, setIsPaused] = useState(false);

  // LCDM Cosmic Expansion & Galactic Kinematics epoch state
  const [cosmicDeltaYears, setCosmicDeltaYears] = useState(0);
  const [cosmicPlaying, setCosmicPlaying] = useState(false);
  const [epochPanelOpen, setEpochPanelOpen] = useState(
    () => typeof window !== "undefined" && window.innerWidth >= 1024
  );
  const cosmicState = useMemo(
    () => computeCosmicState(cosmicDeltaYears),
    [cosmicDeltaYears]
  );
  const cosmicSliderVal = useMemo(
    () => deltaYearsToSlider(cosmicDeltaYears),
    [cosmicDeltaYears]
  );

  const [layers, setLayers] = useState({
    stars: true,
    labels: false,
    habitableZone: true,
    nebulae: true,
    cosmicWeb: true,
  });

  const [globalQuery, setGlobalQuery] = useState("");
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [panelFilterQuery, setPanelFilterQuery] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  // Unified O(1) lookup helpers spanning flagship objects + all 4,877 NASA stars & 6,488 exoplanets
  const getObjectById = useCallback(
    (id) => {
      if (!id) return null;
      return nasaCatalog?.itemById?.get(id) || OUTER_OBJECT_BY_ID.get(id) || null;
    },
    [nasaCatalog]
  );

  const getChildrenForId = useCallback(
    (id) => {
      if (!id) return [];
      if (nasaCatalog?.childrenByParentId) {
        return nasaCatalog.childrenByParentId.get(id) || [];
      }
      return OUTER_SPACE_OBJECTS.filter((item) => item.parentId === id);
    },
    [nasaCatalog]
  );

  // Async load full NASA Exoplanet Archive JSON (~4,877 star systems, ~6,488 exoplanets)
  useEffect(() => {
    let active = true;
    loadNasaExoplanetCatalog()
      .then((catalog) => {
        if (!active) return;
        nasaCatalogRef.current = catalog;
        setNasaCatalog(catalog);
        engineRef.current?.setNasaCatalog(catalog);
      })
      .catch((err) => {
        console.warn("NASA Exoplanet Archive failed to load; using flagship catalog:", err);
      });
    return () => {
      active = false;
    };
  }, []);

  // Initialize procedural Web Audio engine (muted by default; zero AudioContext until user unmutes)
  useEffect(() => {
    const audio = createSpaceAudioEngine();
    audioRef.current = audio;
    return () => {
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  // Mount 60fps Three.js Outer Space Engine
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const engine = createOuterSpaceEngine(container, {
      onFlightUpdate: (status) => setFlightState(status),
      onSelectObject: (id) => {
        setSelectedId(id);
        const kids =
          nasaCatalogRef.current?.childrenByParentId?.get(id) ||
          OUTER_SPACE_OBJECTS.filter((item) => item.parentId === id);
        if (kids.length > 0) {
          setSectorId(id);
          setPanelViewMode("sector");
        }
        setPanelCollapsed(false);
      },
      onEmptyClick: () => setPanelCollapsed(true),
      onHoverChange: (id) => setHoveredId(id),
      onBlackHoleTelemetry: (data) => {
        setBhTelemetry(data.active ? data : null);
        audioRef.current?.setBlackHoleProximity(data.active ? data.proximity : 0);
      },
      onArrival: (arrivedId) => {
        setParkedTargetId(arrivedId);
        const kids =
          nasaCatalogRef.current?.childrenByParentId?.get(arrivedId) ||
          OUTER_SPACE_OBJECTS.filter((item) => item.parentId === arrivedId);
        if (kids.length > 0) {
          setSectorId(arrivedId);
        }
      },
    });

    engineRef.current = engine;
    engine.setLayerVisibility(layers);
    if (nasaCatalogRef.current) {
      engine.setNasaCatalog(nasaCatalogRef.current);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Remount cleanly on HMR edits to outerSpaceSceneEngine.js
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [OUTER_SPACE_ENGINE_REV]);

  useEffect(() => {
    engineRef.current?.setLayerVisibility(layers);
  }, [layers]);

  useEffect(() => {
    engineRef.current?.selectObjectById(selectedId);
  }, [selectedId]);

  // Sync projected cosmic epoch to Three.js Outer Space engine
  useEffect(() => {
    engineRef.current?.setCosmicDeltaYears(cosmicDeltaYears);
  }, [cosmicDeltaYears]);

  // Smooth logarithmic cosmic expansion time-lapse (0 yr -> +10 Gyr) with clean unmount cancellation
  useEffect(() => {
    if (!cosmicPlaying) return undefined;
    let rafId = null;
    let lastMs = performance.now();
    let sliderPos = deltaYearsToSlider(cosmicDeltaYears);
    if (sliderPos >= 0.999) {
      sliderPos = 0;
    }

    const tick = (nowMs) => {
      if (document.hidden) {
        lastMs = nowMs;
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) * 0.001));
      lastMs = nowMs;
      // Smooth full sweep from Present -> +10 Gyr in ~24 seconds along log slider
      sliderPos = Math.min(1, sliderPos + dt / 24);
      const nextYears =
        sliderPos >= 1 ? MAX_COSMIC_DELTA_YEARS : sliderToDeltaYears(sliderPos);
      setCosmicDeltaYears(nextYears);
      if (sliderPos >= 1) {
        setCosmicPlaying(false);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cosmicPlaying]);

  // Close top search dropdown on outside click or Escape
  useEffect(() => {
    if (!globalSearchOpen) return undefined;
    const onDown = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setGlobalSearchOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setGlobalSearchOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [globalSearchOpen]);

  const handleFlyTo = useCallback(
    (targetId, { openInspector = true } = {}) => {
      if (!targetId) return;
      engineRef.current?.flyTo(targetId);
      const kids = getChildrenForId(targetId);
      if (kids.length > 0) {
        setSectorId(targetId);
        setPanelViewMode("sector");
        setCategoryFilter("all");
        setPanelFilterQuery("");
        setVisibleLimit(PAGE_SIZE);
      } else {
        const parent = getObjectById(targetId)?.parentId;
        if (parent) {
          setSectorId(parent);
          setPanelViewMode("sector");
          setVisibleLimit(PAGE_SIZE);
        }
      }
      setSelectedId(openInspector ? targetId : null);
      setPanelCollapsed(false);
      setGlobalSearchOpen(false);
      setGlobalQuery("");
      setIsPaused(false);
    },
    [getChildrenForId, getObjectById]
  );

  const handleInspectOnly = useCallback(
    (targetId) => {
      if (!targetId) return;
      if (getChildrenForId(targetId).length > 0) {
        setSectorId(targetId);
        setPanelViewMode("sector");
        setCategoryFilter("all");
        setVisibleLimit(PAGE_SIZE);
      }
      setSelectedId(targetId);
      setPanelCollapsed(false);
    },
    [getChildrenForId]
  );

  const handleDrillSector = useCallback((id) => {
    setSectorId(id);
    setPanelViewMode("sector");
    setSelectedId(null);
    setCategoryFilter("all");
    setPanelFilterQuery("");
    setVisibleLimit(PAGE_SIZE);
    setPanelCollapsed(false);
  }, []);

  const handleViewSystem = useCallback(
    (targetOrHostId) => {
      if (!targetOrHostId) return;
      const meta = getObjectById(targetOrHostId);
      const hostId = meta?.kind === "exoplanet" ? meta.parentId : targetOrHostId;
      if (!hostId) return;

      engineRef.current?.viewStarSystem(hostId);
      setSectorId(hostId);
      setPanelViewMode("sector");
      setSelectedId(null); // Switch right-side panel directly to the star system's Sector list!
      setCategoryFilter("all");
      setPanelFilterQuery("");
      setVisibleLimit(PAGE_SIZE);
      setPanelCollapsed(false);
      setGlobalSearchOpen(false);
      setGlobalQuery("");
      setIsPaused(false);
    },
    [getObjectById]
  );

  const handleOpenSolarSystem = useCallback(() => {
    navigate("/space");
  }, [navigate]);

  // Deep-link handler for URL query params from Overview's "Built on Real Physics" cards:
  //   /space/outer-space?focus=sagittarius-a | /space/outer-space?focus=trappist-1&viewSystem=true&greenBelt=true
  useEffect(() => {
    const queryKey = searchParams.toString();
    if (!queryKey || deepLinkAppliedRef.current === queryKey) return undefined;

    const focusParam = (searchParams.get("focus") || "").trim().toLowerCase();
    const wantViewSystem = searchParams.get("viewSystem") === "true";
    const wantGreenBelt = searchParams.get("greenBelt") === "true";

    if (!focusParam && !wantViewSystem && !wantGreenBelt) return undefined;

    const timer = window.setTimeout(() => {
      if (!engineRef.current) return;
      deepLinkAppliedRef.current = queryKey;

      if (wantGreenBelt) {
        setLayers((prev) => ({ ...prev, habitableZone: true }));
      }

      if (focusParam) {
        const directObj =
          getObjectById(focusParam) ||
          OUTER_SPACE_OBJECTS.find(
            (o) =>
              o.id.toLowerCase() === focusParam ||
              o.name.toLowerCase().includes(focusParam)
          );
        const resolvedId = directObj?.id || focusParam;
        if (wantViewSystem) {
          handleViewSystem(resolvedId);
        } else {
          handleFlyTo(resolvedId, { openInspector: true });
        }
      }

      setSearchParams({}, { replace: true });
    }, 240);

    return () => window.clearTimeout(timer);
  }, [searchParams, setSearchParams, getObjectById, handleFlyTo, handleViewSystem]);

  const handleReturnToOuterSpace = useCallback(() => {
    engineRef.current?.exitStarSystem();
    setParkedTargetId("milky-way");
    setPanelViewMode("global");
    setSelectedId(null);
    setCategoryFilter("all");
    setPanelFilterQuery("");
    setVisibleLimit(PAGE_SIZE);
  }, []);

  const handleBackNavigation = useCallback(() => {
    const cur = getObjectById(sectorId);
    if (cur?.kind === "star" || !cur?.parentId || cur.parentId === "milky-way") {
      // Leaving a star system restores macro Outer Space view & master catalog cleanly
      handleReturnToOuterSpace();
      return;
    }
    if (getObjectById(cur.parentId)) {
      setSectorId(cur.parentId);
      setPanelViewMode("sector");
      setSelectedId(null);
      setCategoryFilter("all");
      setPanelFilterQuery("");
      setVisibleLimit(PAGE_SIZE);
    } else {
      handleReturnToOuterSpace();
    }
  }, [getObjectById, handleReturnToOuterSpace, sectorId]);

  const handleZoomOverview = useCallback(() => {
    engineRef.current?.zoomToOverview();
    setParkedTargetId("milky-way");
    setPanelViewMode("global");
    setSelectedId(null);
    setVisibleLimit(PAGE_SIZE);
    setIsPaused(false);
  }, []);

  const handleSpeedChange = useCallback((opt) => {
    setSpeedId(opt.id);
    engineRef.current?.setThrottle(opt.mult);
  }, []);

  const handleToggleLayer = useCallback((id) => {
    setLayers((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const handleToggleTrack = useCallback(() => {
    setIsPaused((prev) => {
      const nextPaused = !prev;
      engineRef.current?.setTrackingPaused(nextPaused);
      return nextPaused;
    });
  }, []);

  const handleToggleSound = useCallback(() => {
    setIsMuted((prev) => {
      const nextMuted = !prev;
      audioRef.current?.setMuted(nextMuted);
      return nextMuted;
    });
  }, []);

  // Click + press-and-hold zoom controls & keyboard +/- shortcuts
  const stopContinuousZoom = useCallback(() => {
    if (zoomHoldTimerRef.current) {
      window.clearTimeout(zoomHoldTimerRef.current);
      zoomHoldTimerRef.current = null;
    }
    engineRef.current?.setContinuousZoom(0);
  }, []);

  const startZoomPress = useCallback(
    (dir) => {
      stopContinuousZoom();
      zoomHeldRef.current = false;
      zoomHoldTimerRef.current = window.setTimeout(() => {
        zoomHeldRef.current = true;
        engineRef.current?.setContinuousZoom(dir);
      }, 150);
    },
    [stopContinuousZoom]
  );

  const endZoomPress = useCallback(
    (dir) => {
      const wasHeld = zoomHeldRef.current;
      stopContinuousZoom();
      if (!wasHeld) {
        engineRef.current?.zoomByFactor(dir < 0 ? 0.65 : 1.55);
      }
      zoomHeldRef.current = false;
    },
    [stopContinuousZoom]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.target?.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        engineRef.current?.zoomByFactor(0.75);
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        engineRef.current?.zoomByFactor(1.35);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("blur", stopContinuousZoom);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("blur", stopContinuousZoom);
      stopContinuousZoom();
    };
  }, [stopContinuousZoom]);

  // Instant ranked universal search across ALL ~11,365+ galaxies, black holes, nebulae, NASA stars & exoplanets (capped to 30)
  const globalSearchMatches = useMemo(() => {
    const q = globalQuery.trim();
    if (!q) return [];
    if (nasaCatalog?.searchIndex) {
      return searchOuterCatalog(nasaCatalog.searchIndex, q, 30);
    }
    const lower = q.toLowerCase();
    return OUTER_SPACE_OBJECTS.filter((o) =>
      `${o.name} ${o.designation} ${o.type}`.toLowerCase().includes(lower)
    ).slice(0, 30);
  }, [globalQuery, nasaCatalog]);

  // Scoped base list ('global' all ~11,365+ objects vs 'sector' host star + children for star systems)
  const scopedBaseObjects = useMemo(() => {
    if (panelViewMode === "global") {
      return nasaCatalog ? nasaCatalog.allItems : OUTER_SPACE_OBJECTS;
    }
    const kids = getChildrenForId(sectorId);
    const host = getObjectById(sectorId);
    if (host && host.kind === "star") {
      return [host, ...kids];
    }
    return kids;
  }, [getChildrenForId, getObjectById, nasaCatalog, panelViewMode, sectorId]);

  const categoryCounts = useMemo(() => {
    const map = {
      all: scopedBaseObjects.length,
      "multi-planet": 0,
      "habitable-zone": 0,
      stars: 0,
      exoplanets: 0,
      nebulae: 0,
      "black-holes": 0,
      galaxies: 0,
    };
    for (let i = 0; i < scopedBaseObjects.length; i += 1) {
      const o = scopedBaseObjects[i];
      if (map[o.category] !== undefined) map[o.category] += 1;
      if ((o.planetCount || 0) >= 2) map["multi-planet"] += 1;
      if (o.inHabitableZone || o.hasHabitableZonePlanet) map["habitable-zone"] += 1;
    }
    return map;
  }, [scopedBaseObjects]);

  const displayedObjects = useMemo(() => {
    const q = panelFilterQuery.trim().toLowerCase();
    const filtered = [];
    for (let i = 0; i < scopedBaseObjects.length; i += 1) {
      const obj = scopedBaseObjects[i];
      if (categoryFilter === "multi-planet") {
        if ((obj.planetCount || 0) < 2) continue;
      } else if (categoryFilter === "habitable-zone") {
        if (!obj.inHabitableZone && !obj.hasHabitableZonePlanet) continue;
      } else if (categoryFilter !== "all" && obj.category !== categoryFilter) {
        continue;
      }

      if (q) {
        const hay = `${obj.name} ${obj.type || ""} ${obj.hostSystem || ""} ${obj.discoveryFacility || ""}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      filtered.push(obj);
    }

    // Hero & landmark systems first, then sorted cleanly by distance or planet count
    const catOrder = {
      galaxies: 0,
      "black-holes": 1,
      nebulae: 2,
      stars: 3,
      exoplanets: 4,
    };
    const inStarSector =
      panelViewMode === "sector" && getObjectById(sectorId)?.kind === "star";

    filtered.sort((a, b) => {
      // Inside an individual star system's Sector list: host star first, then planets ordered innermost -> outermost
      if (inStarSector) {
        if (a.id === sectorId) return -1;
        if (b.id === sectorId) return 1;
        return (a.orbitRadius || a.semiMajorAxisAu || 9999) - (b.orbitRadius || b.semiMajorAxisAu || 9999);
      }
      const aHero = a.isDynamicNasa ? 1 : 0;
      const bHero = b.isDynamicNasa ? 1 : 0;
      if (aHero !== bHero) return aHero - bHero;
      if (categoryFilter === "multi-planet") {
        return (b.planetCount || 0) - (a.planetCount || 0);
      }
      if (aHero === 0) {
        return (catOrder[a.category] ?? 9) - (catOrder[b.category] ?? 9);
      }
      return (a.distanceLy || 999999) - (b.distanceLy || 999999);
    });
    return filtered;
  }, [scopedBaseObjects, categoryFilter, panelFilterQuery, panelViewMode, sectorId, getObjectById]);

  const paginatedObjects = useMemo(
    () => displayedObjects.slice(0, visibleLimit),
    [displayedObjects, visibleLimit]
  );

  const selectedObj = getObjectById(selectedId);
  const selectedChildren = useMemo(
    () => (selectedObj ? getChildrenForId(selectedObj.id) : []),
    [getChildrenForId, selectedObj]
  );
  const selectedParent = selectedObj?.parentId
    ? getObjectById(selectedObj.parentId)
    : null;

  const hoveredObj = getObjectById(hoveredId);
  const sectorObj = getObjectById(sectorId);
  const sectorParent =
    sectorObj?.parentId && sectorObj.parentId !== "milky-way"
      ? getObjectById(sectorObj.parentId)
      : null;
  const backLabel = sectorParent ? sectorParent.name : "Outer Space";

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#000000] text-white select-none">
      {/* 60fps Three.js Outer Space Deep-Universe Canvas */}
      <div
        ref={mountRef}
        aria-label="3D Outer Space Deep Universe Explorer"
        className="pointer-events-auto h-full w-full touch-none"
      />

      {/* Subtle Hover Tooltip */}
      {hoveredObj && !flightState.inFlight && (
        <div
          style={GLASS_SURFACE}
          className={`pointer-events-none fixed left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full px-3 py-1 text-xs ${
            bhTelemetry?.active ? "bottom-[7.5rem]" : "bottom-24"
          }`}
        >
          <span className={`h-2 w-2 rounded-full ${getDotColor(hoveredObj)}`} />
          <span className="font-semibold text-white">{hoveredObj.name}</span>
          <span className="font-mono text-[10.5px] text-slate-400">
            {hoveredObj.distanceLabel}
          </span>
          {(hoveredObj.inHabitableZone || hoveredObj.hasHabitableZonePlanet) && (
            <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-emerald-300">
              HZ
            </span>
          )}
        </div>
      )}

      {/* Top-Left Universal Search Bar (z-60) + Quick-Jump Bar */}
      <div className="pointer-events-none fixed top-4 right-4 left-16 z-40 flex flex-col items-start gap-2 md:right-auto md:w-[calc(100vw-440px)] md:max-w-[calc(100vw-420px)]">
        <div ref={searchBoxRef} className="pointer-events-auto relative z-50 w-full max-w-md">
          <div
            style={GLASS_SURFACE}
            className="flex items-center gap-2 rounded-2xl px-3.5 py-2 transition focus-within:border-sky-400/45"
          >
            <Search size={14} className="shrink-0 text-slate-400" />
            <input
              type="text"
              value={globalQuery}
              onFocus={() => {
                if (globalQuery.trim().length > 0) setGlobalSearchOpen(true);
              }}
              onChange={(e) => {
                setGlobalQuery(e.target.value);
                setGlobalSearchOpen(e.target.value.trim().length > 0);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && globalSearchMatches.length > 0) {
                  e.preventDefault();
                  handleFlyTo(globalSearchMatches[0].id, { openInspector: true });
                }
              }}
              placeholder={
                nasaCatalog
                  ? `Search ${nasaCatalog.meta.planetCount.toLocaleString()} exoplanets, ${nasaCatalog.meta.systemCount.toLocaleString()} stars, Kepler, TOI, M87*...`
                  : "Search Sagittarius A*, TRAPPIST-1, Kepler-90, TOI-700, M87*..."
              }
              aria-label="Search Outer Space and NASA Exoplanet Archive"
              className="min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-slate-400 focus:outline-none"
            />
            {globalQuery && (
              <button
                type="button"
                onClick={() => {
                  setGlobalQuery("");
                  setGlobalSearchOpen(false);
                }}
                aria-label="Clear search"
                className="rounded-lg p-0.5 text-slate-400 hover:text-white"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {globalSearchOpen && (
            <div
              style={SEARCH_DROPDOWN_SURFACE}
              className="sidebar-scroll absolute top-[calc(100%+8px)] right-0 left-0 z-[60] max-h-72 overflow-y-auto rounded-2xl p-1.5 shadow-2xl"
            >
              {globalSearchMatches.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-slate-400">
                  No deep-space objects match &ldquo;{globalQuery}&rdquo;.
                </p>
              ) : (
                <div className="space-y-0.5">
                  {globalSearchMatches.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleFlyTo(item.id, { openInspector: true })}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/[0.08]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${getDotColor(item)}`}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-xs font-semibold text-white">
                              {item.name}
                            </p>
                            {(item.inHabitableZone || item.hasHabitableZonePlanet) && (
                              <span className="shrink-0 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.2 font-mono text-[8.5px] font-semibold text-emerald-200">
                                HZ
                              </span>
                            )}
                          </div>
                          <p className="truncate text-[10px] text-slate-400">
                            {item.type} · {item.distanceLabel}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-sky-100 uppercase">
                        FLY TO
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Single-Row Quick Jump Strip (hidden while search dropdown is open) */}
        <div
          className={`relative z-20 flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto py-0.5 transition-opacity duration-150 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
            globalSearchOpen
              ? "pointer-events-none opacity-0"
              : "pointer-events-auto opacity-100"
          }`}
        >
          {OUTER_QUICK_JUMP_IDS.map((id) => {
            const isActive = flightState.inFlight
              ? flightState.destId === id
              : parkedTargetId === id || selectedId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleFlyTo(id, { openInspector: true })}
                style={isActive ? ACTIVE_PILL : GLASS_SURFACE}
                className={`shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[10px] font-medium tracking-wider uppercase transition-colors ${
                  isActive
                    ? "text-sky-100"
                    : "text-slate-200 hover:bg-white/10 hover:text-white"
                }`}
              >
                {QUICK_JUMP_LABELS[id]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Gravitational Time Dilation Mini Pill (Centered above dock when orbiting a Black Hole) */}
      {!flightState.inFlight && bhTelemetry?.active && (
        <div className="pointer-events-none fixed inset-x-4 bottom-[84px] z-30 flex justify-center">
          <div
            style={DOCK_SURFACE}
            className="pointer-events-auto flex items-center gap-2.5 rounded-full border-amber-400/25 px-3.5 py-1.5 text-[11px]"
          >
            <Clock size={12} className="shrink-0 text-amber-300" />
            <span className="hidden font-mono text-[10px] font-semibold tracking-wider text-amber-200/90 uppercase sm:inline">
              {bhTelemetry.name}
            </span>
            <span className="hidden h-3 w-px bg-white/15 sm:inline-block" />
            <span className="font-mono font-semibold tabular-nums text-white">
              1 hr here ={" "}
              <span className="text-amber-300">
                {formatEarthTimePerLocalHour(bhTelemetry.dilationFactor)}
              </span>{" "}
              on Earth
            </span>
            <span className="h-3 w-px bg-white/15" />
            <span className="font-mono text-[10.5px] tabular-nums text-slate-300">
              r = {formatSchwarzschildRatio(bhTelemetry.rOverRs)} r_s
            </span>
            <span className="hidden h-3 w-px bg-white/15 md:inline-block" />
            <span className="hidden font-mono text-[10.5px] tabular-nums text-amber-200 md:inline">
              {bhTelemetry.escapeVelPctC.toFixed(1)}% c
            </span>
          </div>
        </div>
      )}

      {/* Floating Live Cosmic Transit Pill (Shown directly above bottom dock ONLY during flight) */}
      {flightState.inFlight && (
        <div className="pointer-events-none fixed inset-x-4 bottom-[84px] z-30 flex justify-center">
          <div
            style={DOCK_SURFACE}
            className="pointer-events-auto relative flex items-center gap-3 overflow-hidden rounded-full px-4 py-1.5 text-xs"
          >
            <div className="pointer-events-none absolute top-0 right-0 left-0 h-[2px] bg-white/5">
              <div
                className="h-full bg-sky-400 transition-[width] duration-75"
                style={{ width: `${Math.round(flightState.progress * 100)}%` }}
              />
            </div>
            <Navigation size={12} className="shrink-0 animate-pulse text-sky-300" />
            <span className="font-semibold tracking-wide text-white uppercase">
              {flightState.originName} → {flightState.destName}
            </span>
            <span className="h-3.5 w-px bg-white/15" />
            <span className="inline-flex items-center gap-1 font-mono font-bold tabular-nums text-sky-200">
              <Gauge size={11} className="text-sky-300" />
              {formatCosmicSpeed(flightState.speedLyPerSec)}
            </span>
            <span className="hidden font-mono tabular-nums text-slate-300 sm:inline">
              {formatLightYears(flightState.remainingLy)}
            </span>
            <span className="font-mono font-semibold tabular-nums text-emerald-300">
              ETA {formatEta(flightState.etaSec)}
            </span>
          </div>
        </div>
      )}

      {/* Compact Obsidian Glass Cosmic Epoch & Expansion Panel (Bottom-Left, zero HUD collision) */}
      {epochPanelOpen && (
        <div className="pointer-events-none fixed bottom-[76px] left-4 z-20 w-[21.5rem] max-w-[calc(100vw-2rem)]">
          <section
            style={GLASS_SURFACE}
            aria-label="Cosmic Epoch and LCDM Expansion Controls"
            className="pointer-events-auto rounded-2xl p-3.5 text-white"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Clock size={13} className="shrink-0 text-violet-300" />
                <h2 className="truncate font-mono text-[10.5px] font-semibold tracking-wider text-slate-100 uppercase">
                  Cosmic Epoch
                </h2>
                <span className="truncate rounded-full border border-violet-400/35 bg-violet-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-violet-200">
                  {formatCosmicEpoch(cosmicDeltaYears)}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCosmicPlaying((p) => !p)}
                  aria-label={cosmicPlaying ? "Pause cosmic time-lapse" : "Play cosmic time-lapse"}
                  title={cosmicPlaying ? "Pause cosmic time-lapse" : "Play future projection (0 -> +10 Gyr)"}
                  style={cosmicPlaying ? ACTIVE_COSMO_PILL : undefined}
                  className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
                    cosmicPlaying
                      ? "text-violet-200"
                      : "border-white/10 bg-white/[0.05] text-slate-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {cosmicPlaying ? <Pause size={11} /> : <Play size={11} />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCosmicPlaying(false);
                    setCosmicDeltaYears(0);
                  }}
                  aria-label="Reset epoch to Present"
                  title="Reset to Present (0 yr)"
                  className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <RotateCcw size={11} />
                </button>
                <button
                  type="button"
                  onClick={() => setEpochPanelOpen(false)}
                  aria-label="Collapse Cosmic Epoch panel"
                  title="Collapse panel"
                  className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <ChevronDown size={12} />
                </button>
              </div>
            </div>

            {/* Quick-Jump Epoch Presets */}
            <div className="mb-2.5 grid grid-cols-3 gap-1">
              {COSMIC_EPOCH_PRESETS.map((preset) => {
                const isSelected =
                  preset.deltaYears === 0
                    ? cosmicDeltaYears === 0
                    : Math.abs(cosmicDeltaYears - preset.deltaYears) /
                        preset.deltaYears <
                      0.015;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setCosmicPlaying(false);
                      setCosmicDeltaYears(preset.deltaYears);
                    }}
                    style={isSelected ? ACTIVE_COSMO_PILL : undefined}
                    className={`cursor-pointer rounded-lg border px-1.5 py-1 font-mono text-[9.5px] font-semibold tracking-wide transition-colors ${
                      isSelected
                        ? "text-violet-100"
                        : "border-white/[0.08] bg-white/[0.03] text-slate-300 hover:bg-white/[0.08] hover:text-white"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Smooth Logarithmic Future Scrubber */}
            <div className="mb-2.5 flex items-center gap-2">
              <span className="font-mono text-[9px] text-slate-400">0</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.001}
                value={cosmicSliderVal}
                aria-label="Cosmic future projection time scrubber"
                onChange={(e) => {
                  setCosmicPlaying(false);
                  setCosmicDeltaYears(sliderToDeltaYears(parseFloat(e.target.value)));
                }}
                className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-violet-400"
              />
              <span className="font-mono text-[9px] text-slate-400">+10 Gyr</span>
            </div>

            {/* Live Planck-2018 LCDM + Local Group Telemetry Grid */}
            <div className="mb-2 grid grid-cols-2 gap-1.5">
              <div className="rounded-xl border border-white/[0.07] bg-black/35 px-2.5 py-1.5">
                <p className="font-mono text-[8.5px] tracking-wider text-slate-400 uppercase">
                  Scale Factor a(t)
                </p>
                <p className="font-mono text-xs font-semibold tabular-nums text-white">
                  {cosmicState.scaleFactor.toFixed(
                    cosmicState.scaleFactor < 1.01 ? 6 : 3
                  )}
                  ×{" "}
                  <span className="text-[10px] font-normal text-violet-300">
                    +{cosmicState.expansionPercent.toFixed(
                      cosmicState.expansionPercent < 1 ? 3 : 1
                    )}
                    %
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-black/35 px-2.5 py-1.5">
                <p className="font-mono text-[8.5px] tracking-wider text-slate-400 uppercase">
                  Hubble H(t)
                </p>
                <p className="font-mono text-xs font-semibold tabular-nums text-sky-200">
                  {cosmicState.hubbleParameter.toFixed(2)}{" "}
                  <span className="text-[9.5px] font-normal text-slate-400">
                    km/s/Mpc
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-black/35 px-2.5 py-1.5">
                <p className="font-mono text-[8.5px] tracking-wider text-slate-400 uppercase">
                  CMB Temp
                </p>
                <p className="font-mono text-xs font-semibold tabular-nums text-amber-200">
                  {cosmicState.cmbTempK.toFixed(4)}{" "}
                  <span className="text-[9.5px] font-normal text-slate-400">K</span>
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.07] bg-black/35 px-2.5 py-1.5">
                <p className="font-mono text-[8.5px] tracking-wider text-slate-400 uppercase">
                  M31 Distance
                </p>
                <p className="truncate font-mono text-xs font-semibold tabular-nums text-emerald-200">
                  {cosmicState.m31IsMerged
                    ? "Milkomeda"
                    : `${cosmicState.m31DistanceMly.toFixed(
                        cosmicState.m31DistanceMly > 2.5 ? 4 : 2
                      )} Mly`}
                </p>
              </div>
            </div>

            {/* Physical Binding Distinction Note Badge */}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1 text-[9.5px] text-slate-300">
              <span className="truncate">
                Local Group bound by gravity · Deep field expanding via ΛCDM
              </span>
            </div>
          </section>
        </div>
      )}

      {/* Unified Bottom HUD Dock: Layer Toggles (incl. Green Belt) + Camera/Zoom/Speed/Epoch Controls */}
      <div className="pointer-events-none fixed inset-x-4 bottom-4 z-20 flex justify-center">
        <div
          style={DOCK_SURFACE}
          className="pointer-events-auto flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-2xl px-2.5 py-1.5 2xl:gap-1.5 2xl:px-3 2xl:py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div className="flex shrink-0 items-center gap-1">
            {LAYER_TOGGLES.map(({ id, label, Icon, isHz }) => {
              const active = layers[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleToggleLayer(id)}
                  aria-pressed={active}
                  style={active ? (isHz ? ACTIVE_HZ_PILL : ACTIVE_PILL) : undefined}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border px-2 py-1.5 font-mono text-[9.5px] font-semibold tracking-wider transition-colors 2xl:gap-1.5 2xl:px-2.5 2xl:text-[10px] ${
                    active
                      ? isHz
                        ? "text-emerald-100"
                        : "text-sky-100"
                      : "border-white/[0.08] bg-white/[0.03] text-slate-400 hover:bg-white/[0.08] hover:text-white"
                  }`}
                >
                  <Icon
                    size={12}
                    className={
                      active
                        ? isHz
                          ? "text-emerald-300"
                          : "text-sky-300"
                        : "text-slate-400"
                    }
                  />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="mx-1 h-6 w-px shrink-0 bg-white/10" />

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleTrack}
              aria-pressed={!isPaused}
              style={!isPaused ? ACTIVE_PILL : undefined}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono text-[10px] font-semibold tracking-wider transition-colors ${
                !isPaused
                  ? "text-sky-100"
                  : "border-white/[0.08] bg-white/[0.03] text-slate-400 hover:bg-white/[0.08] hover:text-white"
              }`}
            >
              <Crosshair size={12} className={!isPaused ? "text-sky-300" : "text-slate-400"} />
              <span>Track</span>
            </button>

            <button
              type="button"
              onClick={handleZoomOverview}
              title="Zoom out to Local Universe & Cosmic Web overview"
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-1.5 font-mono text-[10px] font-semibold tracking-wider text-slate-200 transition-colors hover:border-sky-400/35 hover:bg-sky-500/15 hover:text-sky-100"
            >
              <Globe2 size={12} className="text-sky-300" />
              <span>Overview</span>
            </button>

            <div className="flex shrink-0 items-center gap-0.5 rounded-xl border border-white/[0.08] bg-black/35 p-0.5">
              <button
                type="button"
                onPointerDown={() => startZoomPress(1)}
                onPointerUp={() => endZoomPress(1)}
                onPointerLeave={stopContinuousZoom}
                onPointerCancel={stopContinuousZoom}
                aria-label="Zoom out"
                title="Zoom Out (−) · Hold for continuous zoom"
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <Minus size={12} />
              </button>
              <button
                type="button"
                onPointerDown={() => startZoomPress(-1)}
                onPointerUp={() => endZoomPress(-1)}
                onPointerLeave={stopContinuousZoom}
                onPointerCancel={stopContinuousZoom}
                aria-label="Zoom in"
                title="Zoom In (+) · Hold for continuous zoom"
                className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <Plus size={12} />
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-0.5 rounded-xl border border-white/[0.08] bg-black/35 p-0.5">
              {SPEED_OPTIONS.map((opt) => {
                const active = speedId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSpeedChange(opt)}
                    style={active ? ACTIVE_PILL : undefined}
                    className={`cursor-pointer rounded-lg border px-2 py-1 font-mono text-[9.5px] font-semibold tracking-wider transition-colors ${
                      active
                        ? "text-sky-100"
                        : "border-transparent text-slate-400 hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setEpochPanelOpen((v) => !v)}
              aria-pressed={epochPanelOpen}
              title="Toggle Cosmic Epoch & LCDM Expansion projection controls"
              style={epochPanelOpen || cosmicDeltaYears > 0 ? ACTIVE_COSMO_PILL : undefined}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono text-[10px] font-semibold tracking-wider transition-colors ${
                epochPanelOpen || cosmicDeltaYears > 0
                  ? "text-violet-100"
                  : "border-white/[0.08] bg-white/[0.03] text-slate-400 hover:bg-white/[0.08] hover:text-white"
              }`}
            >
              <Clock
                size={12}
                className={
                  epochPanelOpen || cosmicDeltaYears > 0
                    ? "text-violet-300"
                    : "text-slate-400"
                }
              />
              <span>
                {cosmicDeltaYears > 0 ? formatCosmicEpoch(cosmicDeltaYears) : "Epoch"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={!isMuted}
              aria-label={isMuted ? "Enable space ambient sound" : "Mute space ambient sound"}
              title={isMuted ? "Enable NASA-style deep-space ambient audio" : "Mute ambient audio"}
              style={!isMuted ? ACTIVE_PILL : undefined}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono text-[10px] font-semibold tracking-wider transition-colors ${
                !isMuted
                  ? "text-sky-100"
                  : "border-white/[0.08] bg-white/[0.03] text-slate-400 hover:bg-white/[0.08] hover:text-white"
              }`}
            >
              {isMuted ? (
                <VolumeX size={12} className="text-slate-400" />
              ) : (
                <Volume2 size={12} className="text-sky-300" />
              )}
              <span>Sound</span>
            </button>
          </div>
        </div>
      </div>

      {/* Right-Side Collapsible Dark Frosted-Glass Panel: Object Inspector OR Master/Sector List */}
      {panelCollapsed ? (
        <div className="pointer-events-none fixed top-4 right-4 z-20 flex justify-end">
          <button
            type="button"
            onClick={() => setPanelCollapsed(false)}
            style={GLASS_SURFACE}
            aria-expanded="false"
            aria-label="Expand Outer Space panel"
            className="pointer-events-auto group flex cursor-pointer items-center gap-2.5 rounded-full px-3.5 py-2 text-left text-white transition-colors hover:bg-white/10"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full border border-sky-400/30 bg-sky-500/15 text-sky-300">
              <Sparkles size={13} />
            </span>
            <span className="text-xs font-semibold tracking-wide">
              {selectedObj
                ? selectedObj.name
                : panelViewMode === "global"
                  ? "Outer Space"
                  : `${sectorObj?.name || "Milky Way"} Sector`}
            </span>
            <span className="rounded-full border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-200">
              {displayedObjects.length.toLocaleString()}
            </span>
            <ChevronDown
              size={14}
              className="text-slate-300 transition-transform group-hover:translate-y-0.5"
            />
          </button>
        </div>
      ) : (
        <div
          ref={panelRef}
          className="pointer-events-none fixed top-4 right-4 z-20 flex h-[calc(100vh-140px)] max-h-[calc(100vh-140px)] w-[22rem] max-w-[calc(100vw-2rem)] flex-col"
        >
          {selectedObj ? (
            <OuterSpaceInspector
              obj={selectedObj}
              backLabel={
                panelViewMode === "sector"
                  ? sectorObj?.name || "Outer Space"
                  : "Outer Space"
              }
              childObjects={selectedChildren}
              parentObject={selectedParent}
              bhTelemetry={bhTelemetry}
              isInOrbit={!flightState.inFlight && parkedTargetId === selectedObj.id}
              onFlyTo={(id) => handleFlyTo(id, { openInspector: true })}
              onViewSystem={handleViewSystem}
              onOpenSolarSystem={handleOpenSolarSystem}
              onJumpChildOrParent={(id) => handleFlyTo(id, { openInspector: true })}
              onClose={() => setSelectedId(null)}
              onCollapse={() => setPanelCollapsed(true)}
            />
          ) : (
            <aside
              style={GLASS_SURFACE}
              className="pointer-events-auto flex min-h-0 flex-1 flex-col rounded-2xl p-4"
            >
              <div className="flex min-h-0 flex-1 flex-col">
                {panelViewMode === "sector" && (
                  <div className="mb-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleBackNavigation}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[10.5px] font-semibold text-sky-100 transition-all duration-150 ease-out hover:border-sky-400/65 hover:bg-sky-500/20 hover:text-white hover:shadow-[0_0_12px_rgba(56,189,248,0.28)] active:scale-[0.97]"
                    >
                      <ArrowLeft size={11} />
                      <span>{backLabel}</span>
                    </button>

                    <nav
                      aria-label="Outer Space breadcrumb"
                      className="flex min-w-0 items-center gap-0.5 truncate text-[10px] text-slate-400"
                    >
                      <button
                        type="button"
                        onClick={handleReturnToOuterSpace}
                        className="shrink-0 cursor-pointer transition-colors hover:text-white"
                      >
                        Outer Space
                      </button>
                      {sectorParent && (
                        <>
                          <ChevronRight size={10} className="shrink-0 text-slate-500" />
                          <button
                            type="button"
                            onClick={() => handleDrillSector(sectorParent.id)}
                            className="shrink-0 cursor-pointer transition-colors hover:text-white"
                          >
                            {sectorParent.name}
                          </button>
                        </>
                      )}
                      <ChevronRight size={10} className="shrink-0 text-slate-500" />
                      <span className="truncate font-medium text-slate-200">
                        {sectorObj?.name}
                      </span>
                    </nav>
                  </div>
                )}

                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-500/15 text-sky-300">
                      <Sparkles size={15} />
                    </div>
                    <div className="min-w-0">
                      <h1 className="truncate text-sm font-bold text-white">
                        {panelViewMode === "global"
                          ? "Outer Space"
                          : `${sectorObj?.name || "Milky Way"} Sector`}
                      </h1>
                      <p className="truncate text-[11px] text-slate-400">
                        {panelViewMode === "global"
                          ? nasaCatalog
                            ? `${nasaCatalog.meta.planetCount.toLocaleString()} NASA exoplanets · ${nasaCatalog.meta.systemCount.toLocaleString()} star systems`
                            : "Loading NASA Exoplanet Archive..."
                          : sectorObj?.kind === "star"
                            ? `Host star & ${getChildrenForId(sectorId).length} confirmed ${getChildrenForId(sectorId).length === 1 ? "exoplanet" : "exoplanets"}`
                            : `Systems & objects inside ${sectorObj?.name}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <span className="rounded-full border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-sky-200">
                      {displayedObjects.length.toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPanelCollapsed(true)}
                      aria-label="Minimize Outer Space panel"
                      title="Minimize panel"
                      className="cursor-pointer rounded-xl border border-white/10 bg-white/[0.05] p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <ChevronUp size={13} />
                    </button>
                  </div>
                </div>

                {/* Filter Input */}
                <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-2.5 py-1.5 focus-within:border-sky-400/45">
                  <Search size={12} className="shrink-0 text-slate-400" />
                  <input
                    type="text"
                    value={panelFilterQuery}
                    onChange={(e) => {
                      setPanelFilterQuery(e.target.value);
                      setVisibleLimit(PAGE_SIZE);
                    }}
                    placeholder={
                      panelViewMode === "global"
                        ? "Filter NASA exoplanets, stars, galaxies..."
                        : `Filter ${sectorObj?.name} objects...`
                    }
                    className="min-w-0 flex-1 bg-transparent text-[11px] text-white placeholder:text-slate-400 focus:outline-none"
                  />
                  {panelFilterQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setPanelFilterQuery("");
                        setVisibleLimit(PAGE_SIZE);
                      }}
                      aria-label="Clear filter"
                      className="text-slate-400 hover:text-white"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {/* Single-Row Scrollable Category Pills (incl. MULTI-PLANET & HABITABLE ZONE) */}
                <div className="mb-3 flex flex-nowrap items-center gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {OUTER_CATEGORY_FILTERS.map((cat) => {
                    const active = categoryFilter === cat.id;
                    const count = categoryCounts[cat.id] ?? 0;
                    const dimmed = count === 0 && !active;
                    const isHz = cat.id === "habitable-zone";
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setCategoryFilter(cat.id);
                          setVisibleLimit(PAGE_SIZE);
                        }}
                        style={
                          active
                            ? isHz
                              ? ACTIVE_HZ_PILL
                              : ACTIVE_PILL
                            : undefined
                        }
                        className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider transition-colors ${
                          active
                            ? isHz
                              ? "text-emerald-100"
                              : "text-sky-100"
                            : dimmed
                              ? "border-white/[0.06] bg-white/[0.02] text-slate-500 opacity-45 hover:opacity-80"
                              : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08] hover:text-white"
                        }`}
                      >
                        <span>{cat.label}</span>
                        <span
                          className={
                            active
                              ? isHz
                                ? "text-emerald-300"
                                : "text-sky-300"
                              : "text-slate-500"
                          }
                        >
                          {count.toLocaleString()}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Paginated Catalog List (Zero React lag even across 11,300+ items!) */}
                <div className="sidebar-scroll flex-1 space-y-1.5 overflow-y-auto pr-0.5">
                  {displayedObjects.length === 0 ? (
                    <div className="flex flex-col items-center justify-center px-3 py-8 text-center">
                      <Sparkles size={18} className="mb-2 text-slate-500" />
                      <p className="text-xs text-slate-300">
                        No matching objects in this view.
                      </p>
                      {panelViewMode === "sector" && (
                        <button
                          type="button"
                          onClick={handleReturnToOuterSpace}
                          className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20"
                        >
                          <ArrowLeft size={12} />
                          <span>Back to Outer Space</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      {paginatedObjects.map((obj) => {
                        const childrenCount = getChildrenForId(obj.id).length;
                        return (
                          <div
                            key={obj.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2 transition-colors hover:border-white/15 hover:bg-white/[0.06]"
                          >
                            <div className="flex min-w-0 flex-1 items-start gap-2.5">
                              <span
                                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${getDotColor(obj)}`}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleInspectOnly(obj.id)}
                                    className="min-w-0 cursor-pointer truncate text-left text-xs font-semibold text-white transition-colors hover:text-sky-200"
                                  >
                                    {obj.name}
                                  </button>
                                  {(obj.inHabitableZone || obj.hasHabitableZonePlanet) && (
                                    <span className="shrink-0 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.2 font-mono text-[8px] font-semibold text-emerald-200">
                                      HZ
                                    </span>
                                  )}
                                  {childrenCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => handleDrillSector(obj.id)}
                                      className="shrink-0 cursor-pointer rounded-full border border-white/20 bg-white/[0.07] px-1.5 py-0.2 font-mono text-[8.5px] font-medium text-white/85 hover:border-sky-400/50 hover:bg-sky-500/20"
                                    >
                                      {childrenCount}
                                    </button>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleInspectOnly(obj.id)}
                                  className="block w-full cursor-pointer truncate text-left text-[10px] text-slate-400"
                                >
                                  {obj.type} · {obj.distanceLabel}
                                </button>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleFlyTo(obj.id, { openInspector: true })
                              }
                              className="shrink-0 cursor-pointer rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1 font-mono text-[9px] font-semibold tracking-wider text-sky-200 transition-all duration-150 ease-out hover:scale-[1.04] hover:border-sky-400/70 hover:bg-sky-500/25 hover:text-white hover:shadow-[0_0_12px_rgba(56,189,248,0.35)] active:scale-[0.97]"
                            >
                              FLY
                            </button>
                          </div>
                        );
                      })}

                      {displayedObjects.length > visibleLimit && (
                        <button
                          type="button"
                          onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
                          className="mt-1 flex w-full cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] py-2 font-mono text-[10px] font-semibold tracking-wider text-sky-200 transition-colors hover:border-sky-400/45 hover:bg-sky-500/15 hover:text-white"
                        >
                          LOAD {Math.min(PAGE_SIZE, displayedObjects.length - visibleLimit)} MORE (
                          {(displayedObjects.length - visibleLimit).toLocaleString()} REMAINING)
                        </button>
                      )}
                    </>
                  )}
                </div>

                <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.07] pt-2 text-[10px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Sparkles size={11} className="text-sky-300" />
                    NASA Exoplanet Archive
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Compass size={11} />
                    Click Any Star
                  </span>
                </div>
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}

export default OuterSpacePage;
