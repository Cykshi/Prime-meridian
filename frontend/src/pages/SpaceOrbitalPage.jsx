import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleDot,
  Compass,
  Crosshair,
  Flame,
  Gauge,
  Globe2,
  Leaf,
  Minus,
  Navigation,
  Orbit,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Satellite,
  Search,
  Sparkles,
  Tag,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  ACTIVE_COMETS,
  ACTIVE_MISSIONS,
  BODY_BY_ID,
  CATEGORY_FILTERS,
  CELESTIAL_BODIES,
  EPHEMERIS_PRESETS,
  METEOR_SHOWERS,
  QUICK_JUMP_IDS,
  fetchEarthOrbitalCatalog,
  fetchNearEarthAsteroids,
  formatDistanceKm,
  formatEtaSec,
  formatTravelSpeed,
  getMeteorShowerActivity,
  isSpacecraftLaunchedAt,
} from "../features/space/spaceCatalog";
import {
  formatRadialDistance,
  formatReplayTargetDist,
  formatTimeScale,
} from "../physics/missionTrajectoryEngine";
import {
  SPACE_SCENE_ENGINE_REV,
  createSpaceSceneEngine,
} from "../features/space/spaceSceneEngine";
import { createSpaceAudioEngine } from "../features/space/spaceAudioEngine";
import SpaceObjectInspector from "../components/space/SpaceObjectInspector";
import OverviewBackPill from "../components/space/OverviewBackPill";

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

const LAYER_TOGGLES = [
  { id: "orbits", label: "Orbits", Icon: Orbit },
  { id: "habitableZone", label: "Green Belt", Icon: Leaf, isHz: true },
  { id: "labels", label: "Labels", Icon: Tag },
  { id: "satellites", label: "Satellites", Icon: Satellite },
  { id: "debris", label: "Debris", Icon: AlertTriangle },
  { id: "meteors", label: "Meteors", Icon: Flame },
  { id: "belts", label: "Belts", Icon: CircleDot },
];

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

const ACTIVE_AMBER_PILL = {
  background: "rgba(245, 158, 11, 0.16)",
  borderColor: "rgba(251, 191, 36, 0.45)",
  boxShadow: "inset 0 0 12px rgba(245, 158, 11, 0.12)",
};

function formatUtcTimeHms(date) {
  const d = date || new Date();
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  const ss = String(d.getUTCSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss} UTC`;
}

function formatDatePillLabel(date, isLive) {
  const d = date || new Date();
  const str = d
    .toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    })
    .toUpperCase();
  return isLive ? `LIVE · ${formatUtcTimeHms(d)}` : `${str} UTC`;
}

function toInputDateString(date) {
  const d = date || new Date();
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseUtcDateInput(isoDateStr) {
  const parts = String(isoDateStr || "").split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

const SEARCH_DROPDOWN_SURFACE = {
  background: "rgba(8, 12, 22, 0.92)",
  backdropFilter: "blur(24px) saturate(150%)",
  WebkitBackdropFilter: "blur(24px) saturate(150%)",
  border: "1px solid rgba(255, 255, 255, 0.12)",
  boxShadow: "0 24px 56px rgba(0, 0, 0, 0.72)",
};

const TIME_SCALE_OPTIONS = [
  { id: "live", label: "1×", live: true, daysPerSec: 1 / 86400, flightMult: 1, title: "True 1× real-time UTC" },
  { id: "1d", label: "1d/s", live: false, daysPerSec: 1, flightMult: 1.5, title: "Time-lapse: 1 simulated day per second" },
  { id: "15d", label: "15d/s", live: false, daysPerSec: 15, flightMult: 2.5, title: "Time-lapse: 15 simulated days per second" },
  { id: "60d", label: "60d/s", live: false, daysPerSec: 60, flightMult: 4, title: "Time-lapse: 60 simulated days per second" },
];

const QUICK_JUMP_LABELS = {
  moon: "MOON",
  earth: "EARTH",
  iss: "ISS",
  hubble: "HUBBLE",
  sun: "SUN",
  mars: "MARS",
  jupiter: "JUPITER",
  saturn: "SATURN",
  jwst: "JWST",
  "voyager-1": "VOYAGER 1",
};

function getCategoryDotColor(category, isDwarf = false) {
  if (isDwarf) return "bg-violet-300";
  switch (category) {
    case "stations":
      return "bg-sky-400";
    case "satellites":
      return "bg-indigo-300";
    case "probes":
      return "bg-amber-300";
    case "debris":
      return "bg-rose-400";
    case "moons":
      return "bg-slate-200";
    case "meteors":
      return "bg-orange-300";
    case "star":
      return "bg-amber-400";
    default:
      return "bg-sky-300";
  }
}

function matchesCategoryFilter(obj, filterId) {
  if (filterId === "all") return true;
  if (filterId === "planets") return obj.category === "planet" && !obj.isDwarf;
  if (filterId === "dwarf") return Boolean(obj.isDwarf);
  return obj.category === filterId;
}

function isOrbitingBody(obj, bodyId) {
  if (!bodyId || obj.id === bodyId) return false;
  if (bodyId === "sun") {
    return (
      obj.category === "planet" ||
      obj.parentId === "sun" ||
      Boolean(obj.lagrange) ||
      Boolean(obj.solarSector) ||
      obj.subKind === "comet" ||
      obj.subKind === "meteor-shower"
    );
  }
  return obj.parentId === bodyId;
}

function getGlobalHierarchyRank(obj) {
  if (obj.category === "star") return 0;
  if (obj.category === "planet" && !obj.isDwarf) return 1;
  if (obj.isDwarf) return 2;
  if (obj.category === "moons") return 3;
  if (obj.category === "stations" || obj.id === "hubble") return 4;
  if (obj.category === "probes") return 5;
  if (obj.category === "satellites") return 6;
  if (obj.category === "debris") return 7;
  if (obj.category === "meteors") return 8;
  return 9;
}

function formatOrbitCountBadge(count) {
  if (!count || count <= 0) return null;
  if (count >= 350) return `${Math.floor(count / 50) * 50}+ orbiting`;
  return `${count} orbiting`;
}

function getParentDisplayName(parentId) {
  if (!parentId) return "Solar System Barycenter";
  return BODY_BY_ID.get(parentId)?.name || "Sun";
}

function SpaceOrbitalPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const deepLinkAppliedRef = useRef("");
  const mountRef = useRef(null);
  const engineRef = useRef(null);
  const searchBoxRef = useRef(null);
  const panelRef = useRef(null);
  const zoomHoldTimerRef = useRef(null);
  const zoomHeldRef = useRef(false);
  const audioRef = useRef(null);
  const datePopoverRef = useRef(null);
  const dateTriggerRef = useRef(null);
  const [isMuted, setIsMuted] = useState(true);

  // Exact LIVE 1x UTC clock + Historical Ephemeris Date Scrubber
  const [isLive, setIsLive] = useState(true);
  const [simDate, setSimDate] = useState(() => new Date());
  const [dateScrubberOpen, setDateScrubberOpen] = useState(false);

  // Directed Cinematic Mission Trajectory Replay telemetry state
  const [replayState, setReplayState] = useState(null);

  // Live CelesTrak GP Earth satellites & debris
  const [earthCatalog, setEarthCatalog] = useState({
    loading: true,
    source: "Loading CelesTrak GP...",
    objects: [],
  });

  // Live NASA/JPL CAD Near-Earth Asteroids
  const [neoCatalog, setNeoCatalog] = useState({
    loading: true,
    source: "Loading NASA/JPL CAD...",
    objects: [],
  });

  // Current visited body, exact parked camera target, panel mode ('global' vs 'sector') & selected object
  const [focusBodyId, setFocusBodyId] = useState("sun");
  const [parkedTargetId, setParkedTargetId] = useState("sun");
  const [panelViewMode, setPanelViewMode] = useState("global");
  const [selectedId, setSelectedId] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);
  const [liveTelemetry, setLiveTelemetry] = useState(null);

  // Unified bottom-dock scene layer toggles (Orbits, Green Belt, Satellites, Debris, Meteors, Belts ON; Labels OFF)
  const [layers, setLayers] = useState({
    orbits: true,
    habitableZone: true,
    labels: false,
    satellites: true,
    debris: true,
    meteors: true,
    belts: true,
  });

  // Spaceship flight telemetry & controls
  const [flightState, setFlightState] = useState({
    inFlight: false,
    originName: "Solar System",
    destName: "Solar System",
    destId: "sun",
    speedKms: 0,
    remainingKm: 0,
    etaSec: 0,
    progress: 1,
  });
  const [timeScaleId, setTimeScaleId] = useState("live");
  const [orbitPlaying, setOrbitPlaying] = useState(true);
  const [isPaused, setIsPaused] = useState(false);

  // Universal top search & right-side collapsible panel controls
  const [globalQuery, setGlobalQuery] = useState("");
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [panelFilterQuery, setPanelFilterQuery] = useState("");

  // Initialize procedural Web Audio engine (muted by default; AudioContext starts only on user click)
  useEffect(() => {
    const audio = createSpaceAudioEngine();
    audioRef.current = audio;
    return () => {
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  // Load 2-hour cached CelesTrak GP Earth satellite & debris catalog + 6-hour cached NASA/JPL NEOs
  useEffect(() => {
    let active = true;
    fetchEarthOrbitalCatalog().then((res) => {
      if (!active) return;
      setEarthCatalog({
        loading: false,
        source: res.source,
        objects: res.objects,
      });
      engineRef.current?.setEarthSatellites(res.objects);
    });
    fetchNearEarthAsteroids().then((res) => {
      if (!active) return;
      setNeoCatalog({
        loading: false,
        source: res.source,
        objects: res.objects,
      });
      engineRef.current?.setNearEarthAsteroids(res.objects);
    });
    return () => {
      active = false;
    };
  }, []);

  // Build unified catalog index across all planets, moons, 2026 probes, live satellites/debris, meteor showers, NEOs & comets
  const allObjects = useMemo(() => {
    const bodyEntries = CELESTIAL_BODIES.map((b) => ({
      id: b.id,
      name: b.name,
      fullName: b.fullName || b.name,
      category: b.category,
      isDwarf: Boolean(b.isDwarf),
      type: b.type,
      parentId: b.parentId,
      orbitingBody: getParentDisplayName(b.parentId),
      altitudeLabel:
        b.orbitAu > 0
          ? `${b.orbitAu.toFixed(2)} AU from Sun`
          : b.localOrbitKm
            ? `${b.localOrbitKm.toLocaleString()} km`
            : "0 AU (Center)",
      orbitalVelocityKms: b.orbitalVelocityKms,
      agency: b.agency,
      noradId: null,
      description: b.description,
    }));

    const missionEntries = ACTIVE_MISSIONS.map((m) => ({
      id: m.id,
      name: m.name,
      fullName: m.fullName,
      category: m.category,
      type: m.type,
      parentId: m.parentId,
      lagrange: m.lagrange || null,
      solarSector: Boolean(m.solarSector),
      orbitingBody: m.lagrange
        ? `Sun–Earth ${m.lagrange}`
        : getParentDisplayName(m.parentId),
      altitudeLabel:
        typeof m.heliocentricAu === "number"
          ? `${m.heliocentricAu.toFixed(2)} AU`
          : `${m.altitudeKm.toLocaleString()} km`,
      orbitalVelocityKms: m.orbitalVelocityKms,
      agency: m.agency,
      noradId: m.noradId || null,
      description: m.description,
    }));

    const earthSatEntries = earthCatalog.objects.map((s) => ({
      id: s.id,
      name: s.name,
      fullName: s.fullName || s.name,
      category: s.category,
      group: s.group,
      type: s.type,
      parentId: "earth",
      orbitingBody: "Earth",
      altitudeLabel: `${(s.altitudeKm || 420).toLocaleString()} km`,
      orbitalVelocityKms: s.orbitalVelocityKms || 7.66,
      agency: s.agency,
      noradId: s.catnr,
      rawSat: s,
      description: `Live Earth-orbiting ${s.type.toLowerCase()} propagated via SGP4/SDP4.`,
    }));

    const showerEntries = METEOR_SHOWERS.map((s) => {
      const act = getMeteorShowerActivity(s);
      return {
        ...s,
        orbitingBody: "Earth Orbit Crossing (1.0 AU)",
        altitudeLabel: `${act.badge} · ${s.entrySpeedKms} km/s`,
        activity: act,
        noradId: null,
      };
    });

    const neoEntries = neoCatalog.objects.map((n) => ({
      ...n,
      orbitingBody: "Earth Close-Approach",
      altitudeLabel: `${n.missDistLd} LD · ${n.relVelocityKms} km/s`,
      noradId: null,
    }));

    const cometEntries = ACTIVE_COMETS.map((c) => ({
      ...c,
      orbitingBody: "Sun (Eccentric Orbit)",
      altitudeLabel: `${c.semiMajorAu.toFixed(2)} AU · ${c.orbitalVelocityKms} km/s`,
      noradId: null,
    }));

    const allCombined = [
      ...bodyEntries,
      ...missionEntries,
      ...showerEntries,
      ...neoEntries,
      ...cometEntries,
      ...earthSatEntries,
    ];
    if (isLive || !simDate) return allCombined;
    return allCombined.filter((obj) => isSpacecraftLaunchedAt(obj, simDate));
  }, [earthCatalog.objects, neoCatalog.objects, isLive, simDate]);

  const objectById = useMemo(
    () => new Map(allObjects.map((item) => [item.id, item])),
    [allObjects]
  );

  // Mount 60fps Three.js Solar System & Spaceship Flight Engine
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const engine = createSpaceSceneEngine(container, {
      onFlightUpdate: (status) => {
        setFlightState(status);
      },
      onSelectObject: (id) => {
        setSelectedId(id);
        if (BODY_BY_ID.has(id)) {
          setFocusBodyId(id);
          setPanelViewMode("sector");
        }
        setPanelCollapsed(false);
      },
      onEmptyClick: () => {
        setPanelCollapsed(true);
      },
      onHoverChange: (id) => {
        setHoveredId(id);
      },
      onReplayUpdate: (status) => {
        setReplayState(status?.active ? status : null);
      },
      onArrival: (arrivedId, hostBodyId) => {
        setParkedTargetId(arrivedId);
        const nextSector = BODY_BY_ID.has(arrivedId)
          ? arrivedId
          : hostBodyId || arrivedId;
        if (BODY_BY_ID.has(nextSector)) {
          setFocusBodyId(nextSector);
        }
      },
    });

    engineRef.current = engine;
    engine.setLayerVisibility(layers);
    if (earthCatalog.objects.length > 0) {
      engine.setEarthSatellites(earthCatalog.objects);
    }
    if (neoCatalog.objects.length > 0) {
      engine.setNearEarthAsteroids(neoCatalog.objects);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Remount cleanly if spaceSceneEngine hot-reloads during dev; earthCatalog & neoCatalog flow via setters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [SPACE_SCENE_ENGINE_REV]);

  // Sync unified HUD layer toggles, category filter, selected orbit ring, and live 4Hz inspector telemetry
  useEffect(() => {
    engineRef.current?.setLayerVisibility(layers);
  }, [layers]);

  useEffect(() => {
    engineRef.current?.setCategoryFilter(categoryFilter);
  }, [categoryFilter]);

  useEffect(() => {
    engineRef.current?.selectObjectById(selectedId);
    if (!selectedId) return undefined;
    const refresh = () => {
      const data = engineRef.current?.getLiveTelemetry(selectedId) || null;
      setLiveTelemetry({ id: selectedId, data });
    };
    const rafId = window.requestAnimationFrame(refresh);
    const timer = window.setInterval(refresh, 300);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(timer);
    };
  }, [selectedId]);

  // Close universal search dropdown on outside click or Escape
  useEffect(() => {
    if (!globalSearchOpen) return undefined;
    const handlePointer = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setGlobalSearchOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setGlobalSearchOpen(false);
    };
    document.addEventListener("pointerdown", handlePointer);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      window.removeEventListener("keydown", handleKey);
    };
  }, [globalSearchOpen]);

  // Close date scrubber popover on outside click or Escape
  useEffect(() => {
    if (!dateScrubberOpen) return undefined;
    const onDown = (e) => {
      if (
        datePopoverRef.current &&
        !datePopoverRef.current.contains(e.target) &&
        !(dateTriggerRef.current && dateTriggerRef.current.contains(e.target))
      ) {
        setDateScrubberOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setDateScrubberOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [dateScrubberOpen]);

  // Sync simulated UTC date readout at 1 Hz (or ~3 Hz during time-lapse) without causing 60fps React churn
  useEffect(() => {
    const intervalMs = isLive ? 1000 : orbitPlaying ? 350 : 1200;
    const timer = window.setInterval(() => {
      const st = engineRef.current?.getSimState?.();
      if (st?.date) {
        setSimDate(st.date);
      } else if (isLive) {
        setSimDate(new Date());
      }
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isLive, orbitPlaying]);

  const handleSnapLiveNow = useCallback(() => {
    setIsLive(true);
    setTimeScaleId("live");
    setOrbitPlaying(true);
    setSimDate(new Date());
    engineRef.current?.snapToLiveNow();
    engineRef.current?.setThrottle(1);
  }, []);

  const handleSelectEphemerisDate = useCallback(
    (nextDate, focusId = null) => {
      if (!nextDate) {
        handleSnapLiveNow();
        return;
      }
      setIsLive(false);
      setOrbitPlaying(false);
      setSimDate(nextDate);
      if (timeScaleId === "live") setTimeScaleId("15d");
      engineRef.current?.setSimulationDate(nextDate);
      if (selectedId && !isSpacecraftLaunchedAt(selectedId, nextDate)) {
        setSelectedId(null);
      }
      if (focusId) {
        engineRef.current?.flyTo(focusId);
      }
    },
    [handleSnapLiveNow, selectedId, timeScaleId]
  );

  const handleTimeScaleChange = useCallback(
    (opt) => {
      if (opt.live) {
        handleSnapLiveNow();
        return;
      }
      setIsLive(false);
      setTimeScaleId(opt.id);
      setOrbitPlaying(true);
      engineRef.current?.setTimeScaleMode(opt.daysPerSec, { live: false });
      engineRef.current?.setThrottle(opt.flightMult);
    },
    [handleSnapLiveNow]
  );

  const handleToggleOrbitPlay = useCallback(() => {
    setOrbitPlaying((prev) => {
      const next = !prev;
      if (!next) {
        setIsLive(false);
      } else if (timeScaleId === "live") {
        setIsLive(false);
        setTimeScaleId("15d");
        engineRef.current?.setTimeScaleMode(15, { live: false });
        return true;
      }
      engineRef.current?.setOrbitPlaying(next);
      return next;
    });
  }, [timeScaleId]);

  const handleStartMissionReplay = useCallback((obj) => {
    if (!obj) return;
    setDateScrubberOpen(false);
    engineRef.current?.startMissionReplay(obj);
  }, []);

  const handleToggleReplayPause = useCallback(() => {
    if (!replayState?.active) return;
    engineRef.current?.setReplayPaused(!replayState.paused);
  }, [replayState]);

  const handleReplaySpeedChange = useCallback((mult) => {
    engineRef.current?.setReplaySpeed(mult);
  }, []);

  const handleSeekReplay = useCallback((e) => {
    const val = Number(e.target.value) / 1000;
    engineRef.current?.seekMissionReplay(val);
  }, []);

  const handleRestartReplay = useCallback(() => {
    engineRef.current?.restartMissionReplay();
  }, []);

  const handleExitReplay = useCallback(() => {
    engineRef.current?.stopMissionReplay({ parkAtTarget: true });
  }, []);

  // Deep-link handler for URL query params from Overview's "Built on Real Physics" cards:
  //   /space?focus=mangalyaan&replay=true | /space?greenBelt=true | /space?ephemeris=true
  useEffect(() => {
    const queryKey = searchParams.toString();
    if (!queryKey || deepLinkAppliedRef.current === queryKey) return undefined;

    const focusParam = (searchParams.get("focus") || "").trim().toLowerCase();
    const wantReplay = searchParams.get("replay") === "true";
    const wantGreenBelt = searchParams.get("greenBelt") === "true";
    const wantEphemeris = searchParams.get("ephemeris") === "true";

    if (!focusParam && !wantReplay && !wantGreenBelt && !wantEphemeris) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      if (!engineRef.current) return;
      deepLinkAppliedRef.current = queryKey;

      if (wantGreenBelt) {
        setLayers((prev) => ({ ...prev, habitableZone: true }));
      }
      if (wantEphemeris) {
        setDateScrubberOpen(true);
      }

      if (focusParam) {
        const matched =
          objectById.get(focusParam) ||
          allObjects.find(
            (o) =>
              o.id.toLowerCase() === focusParam ||
              o.name.toLowerCase().includes(focusParam)
          );
        if (matched) {
          setSelectedId(matched.id);
          if (matched.parentId && BODY_BY_ID.has(matched.parentId)) {
            setFocusBodyId(matched.parentId);
            setPanelViewMode("sector");
          }
          setPanelCollapsed(false);
          if (wantReplay) {
            setDateScrubberOpen(false);
            engineRef.current.startMissionReplay(matched);
          } else {
            engineRef.current.flyTo(matched.id);
          }
        }
      }

      setSearchParams({}, { replace: true });
    }, 240);

    return () => window.clearTimeout(timer);
  }, [searchParams, setSearchParams, objectById, allObjects]);

  // Fly straight to any celestial body (drilling into its sector list) or spacecraft/meteor (opening its inspector)
  const handleFlyTo = useCallback((targetId, { inspect = false } = {}) => {
    if (!targetId) return;
    engineRef.current?.flyTo(targetId);
    const isBody = BODY_BY_ID.has(targetId);
    if (isBody) {
      setFocusBodyId(targetId);
      setPanelViewMode("sector");
      setCategoryFilter("all");
      setPanelFilterQuery("");
      setSelectedId(inspect ? targetId : null);
    } else {
      const parent = objectById.get(targetId)?.parentId;
      if (parent && BODY_BY_ID.has(parent)) {
        setFocusBodyId(parent);
        setPanelViewMode("sector");
      }
      setSelectedId(targetId);
    }
    setPanelCollapsed(false);
    setGlobalSearchOpen(false);
    setGlobalQuery("");
    setIsPaused(false);
  }, [objectById]);

  const handleInspectOnly = useCallback((targetId) => {
    if (!targetId) return;
    if (BODY_BY_ID.has(targetId)) {
      setFocusBodyId(targetId);
      setPanelViewMode("sector");
      setCategoryFilter("all");
      setPanelFilterQuery("");
    }
    setSelectedId(targetId);
    setPanelCollapsed(false);
  }, []);

  const handleDrillIntoSector = useCallback((bodyId) => {
    if (!bodyId || !BODY_BY_ID.has(bodyId)) return;
    setFocusBodyId(bodyId);
    setPanelViewMode("sector");
    setSelectedId(null);
    setCategoryFilter("all");
    setPanelFilterQuery("");
    setPanelCollapsed(false);
  }, []);

  const handleBackNavigation = useCallback(() => {
    const currentBody = BODY_BY_ID.get(focusBodyId);
    // Inside a moon -> step up to its parent planet/dwarf planet sector; otherwise -> Main Solar System Big List
    if (
      currentBody &&
      currentBody.category === "moons" &&
      currentBody.parentId &&
      BODY_BY_ID.has(currentBody.parentId)
    ) {
      setFocusBodyId(currentBody.parentId);
      setPanelViewMode("sector");
    } else {
      setPanelViewMode("global");
    }
    setSelectedId(null);
    setCategoryFilter("all");
    setPanelFilterQuery("");
  }, [focusBodyId]);

  const handleOpenGlobalList = useCallback(() => {
    setPanelViewMode("global");
    setSelectedId(null);
    setCategoryFilter("all");
    setPanelFilterQuery("");
  }, []);

  const handleZoomOverview = useCallback(() => {
    engineRef.current?.zoomToOverview();
    setParkedTargetId("sun");
    setPanelViewMode("global");
    setSelectedId(null);
    setIsPaused(false);
  }, []);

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

  const handleJumpToGalaxyView = useCallback(() => {
    navigate("/outer-space?focus=solar-system");
  }, [navigate]);

  const isTargetFocused =
    parkedTargetId !== "sun" ||
    Boolean(selectedId) ||
    Boolean(replayState) ||
    flightState.inFlight;

  // Keyboard shortcuts: Esc steps back to Solar System Overview; + / = zooms in, - zooms out
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.target?.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape" && !globalSearchOpen && !dateScrubberOpen && isTargetFocused) {
        e.preventDefault();
        handleZoomOverview();
      } else if (e.key === "+" || e.key === "=") {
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
  }, [stopContinuousZoom, globalSearchOpen, dateScrubberOpen, isTargetFocused, handleZoomOverview]);

  const handleToggleLayer = useCallback((layerId) => {
    setLayers((prev) => ({ ...prev, [layerId]: !prev[layerId] }));
  }, []);

  const handleToggleTrack = useCallback(() => {
    setIsPaused((prev) => {
      const nextPaused = !prev;
      engineRef.current?.setTrackingPaused(nextPaused);
      // If re-enabling track while a distant object is selected, lock onto it smoothly
      if (!nextPaused && selectedId) {
        engineRef.current?.selectObjectById(selectedId);
      }
      return nextPaused;
    });
  }, [selectedId]);

  const handleToggleSound = useCallback(() => {
    setIsMuted((prev) => {
      const nextMuted = !prev;
      audioRef.current?.setMuted(nextMuted);
      return nextMuted;
    });
  }, []);

  // Relevance-ranked global search across all planets, moons, probes, stations, satellites & debris:
  // 0: Exact name match | 1: Name starts with query | 2: Word-boundary match | 3: Substring in name | 4: Parent/agency/NORAD
  const globalSearchMatches = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return [];

    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const wordBoundaryRe = new RegExp(`\\b${escaped}`, "i");
    const heroBonus = new Set([
      "hubble",
      "iss",
      "tiangong",
      "jwst",
      "voyager-1",
      "voyager-2",
      "moon",
      "earth",
      "mars",
      "jupiter",
      "saturn",
      "sun",
      "shower-quadrantids",
      "shower-perseids",
      "shower-geminids",
      "neo-99942-apophis",
      "comet-1p-halley",
      "comet-67p",
      "comet-c2023-a3",
    ]);
    const catWeight = {
      star: 0,
      planet: 1,
      stations: 1,
      meteors: 2,
      probes: 2,
      moons: 2,
      satellites: 4,
      debris: 5,
    };

    const scored = [];
    for (let i = 0; i < allObjects.length; i += 1) {
      const obj = allObjects[i];
      const nameL = (obj.name || "").toLowerCase();
      const fullL = (obj.fullName || "").toLowerCase();

      let tier = 99;
      if (nameL === q || fullL === q) {
        tier = 0;
      } else if (nameL.startsWith(q) || fullL.startsWith(q)) {
        tier = 1;
      } else if (wordBoundaryRe.test(nameL) || wordBoundaryRe.test(fullL)) {
        tier = 2;
      } else if (nameL.includes(q) || fullL.includes(q)) {
        tier = 3;
      } else {
        const meta = `${obj.orbitingBody || ""} ${obj.noradId || ""} ${obj.agency || ""} ${obj.type || ""} ${obj.parentBody || ""} ${obj.designation || ""}`.toLowerCase();
        if (meta.includes(q)) {
          tier = 4;
        }
      }

      if (tier < 99) {
        const subRank =
          (heroBonus.has(obj.id) ? 0 : 10) + (catWeight[obj.category] ?? 4);
        scored.push({ obj, tier, subRank, len: nameL.length });
      }
    }

    scored.sort(
      (a, b) =>
        a.tier - b.tier ||
        a.subRank - b.subRank ||
        a.len - b.len ||
        a.obj.name.localeCompare(b.obj.name)
    );
    return scored.slice(0, 14).map((entry) => entry.obj);
  }, [allObjects, globalQuery]);

  // Precompute live orbiting child counts for every celestial body (Sun, planets, dwarf planets, moons)
  const orbitCountByBody = useMemo(() => {
    const counts = new Map();
    for (const body of CELESTIAL_BODIES) {
      let count = 0;
      for (let i = 0; i < allObjects.length; i += 1) {
        if (isOrbitingBody(allObjects[i], body.id)) count += 1;
      }
      counts.set(body.id, count);
    }
    return counts;
  }, [allObjects]);

  // Base unfiltered scope: either Main Big List ('global') OR everything orbiting active body ('sector')
  const scopedBaseObjects = useMemo(() => {
    if (panelViewMode === "global") return allObjects;
    return allObjects.filter((obj) => isOrbitingBody(obj, focusBodyId));
  }, [allObjects, panelViewMode, focusBodyId]);

  // Live per-category counts for the single-row filter pill bar
  const categoryCounts = useMemo(() => {
    const map = {};
    for (const cat of CATEGORY_FILTERS) {
      if (cat.id === "all") {
        map.all = scopedBaseObjects.length;
      } else if (cat.id === "meteors" && panelViewMode === "sector") {
        // When checking METEORS pill, count all meteors in scope (or globally if none local)
        const localMeteors = scopedBaseObjects.filter((o) => o.category === "meteors").length;
        map.meteors = localMeteors > 0 ? localMeteors : allObjects.filter((o) => o.category === "meteors").length;
      } else {
        let c = 0;
        for (let i = 0; i < scopedBaseObjects.length; i += 1) {
          if (matchesCategoryFilter(scopedBaseObjects[i], cat.id)) c += 1;
        }
        map[cat.id] = c;
      }
    }
    return map;
  }, [scopedBaseObjects, allObjects, panelViewMode]);

  // Visible pill set: full 9 pills in 'global' & Sun sector; streamlined pills in planetary/lunar sectors
  const visibleCategoryPills = useMemo(() => {
    if (panelViewMode === "global" || focusBodyId === "sun") {
      return CATEGORY_FILTERS;
    }
    return CATEGORY_FILTERS.filter(
      (c) => c.id !== "planets" && c.id !== "dwarf"
    );
  }, [panelViewMode, focusBodyId]);

  // Filtered & hierarchically sorted list for the active right-panel view ('global' or 'sector')
  const displayedObjects = useMemo(() => {
    const q = panelFilterQuery.trim().toLowerCase();

    // If user explicitly taps METEORS inside a sector with no local meteors, show all Solar System meteors & NEOs
    const basePool =
      categoryFilter === "meteors" &&
      panelViewMode === "sector" &&
      !scopedBaseObjects.some((o) => o.category === "meteors")
        ? allObjects.filter((o) => o.category === "meteors")
        : scopedBaseObjects;

    const list = basePool.filter((obj) => {
      if (!matchesCategoryFilter(obj, categoryFilter)) return false;
      if (!q) return true;
      return `${obj.name} ${obj.fullName || ""} ${obj.type} ${obj.orbitingBody || ""} ${obj.agency || ""} ${obj.noradId || ""} ${obj.parentBody || ""}`
        .toLowerCase()
        .includes(q);
    });

    if (categoryFilter === "meteors") {
      list.sort((a, b) => {
        const rank = (o) => {
          if (o.subKind === "meteor-shower") {
            return o.activity?.isPeaking
              ? 0
              : o.activity?.isActive
                ? 1
                : 2 + (o.activity?.daysUntilPeak || 99) / 1000;
          }
          if (o.subKind === "neo") return o.isLiveCad ? 4 : 5;
          return 6;
        };
        return rank(a) - rank(b);
      });
      return list;
    }

    if (panelViewMode === "global") {
      // Hierarchical Solar System Master Order: Sun -> Planets -> Dwarf -> Moons -> Stations -> Probes -> Satellites -> Debris -> Meteors
      list.sort((a, b) => getGlobalHierarchyRank(a) - getGlobalHierarchyRank(b));
      return list;
    }

    // Sector order: Planets/Dwarf -> Moons -> Stations -> Probes -> Meteors/NEOs -> Satellites -> Debris
    const sectorOrder = {
      planet: 0,
      moons: 1,
      stations: 2,
      probes: 3,
      meteors: 4,
      satellites: 5,
      debris: 6,
    };
    list.sort((a, b) => {
      const ra = a.isDwarf ? 0.5 : (sectorOrder[a.category] ?? 9);
      const rb = b.isDwarf ? 0.5 : (sectorOrder[b.category] ?? 9);
      return ra - rb;
    });
    return list;
  }, [allObjects, scopedBaseObjects, panelViewMode, categoryFilter, panelFilterQuery]);

  const selectedObj = selectedId ? objectById.get(selectedId) || null : null;
  const hoveredObj = hoveredId ? objectById.get(hoveredId) || null : null;
  const focusBody = BODY_BY_ID.get(focusBodyId) || null;
  const focusBodyName = focusBody?.name || "Moon";
  const focusParentBody =
    focusBody?.category === "moons" && focusBody.parentId
      ? BODY_BY_ID.get(focusBody.parentId) || null
      : null;
  const backButtonLabel = focusParentBody ? focusParentBody.name : "Solar System";

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#02040a] text-white select-none">
      {/* 60fps Three.js 3D Solar System & Orbital Canvas */}
      <div
        ref={mountRef}
        aria-label="3D Space and Orbital Solar System Simulator"
        className="pointer-events-auto h-full w-full touch-none"
      />

      {/* Subtle Hover Tooltip Pill when cursor snaps onto an object in 3D space */}
      {hoveredObj && !flightState.inFlight && (
        <div
          style={GLASS_SURFACE}
          className="pointer-events-none fixed bottom-24 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full px-3 py-1 text-xs"
        >
          <span
            className={`h-2 w-2 rounded-full ${getCategoryDotColor(hoveredObj.category)}`}
          />
          <span className="font-semibold text-white">{hoveredObj.name}</span>
          <span className="text-[11px] text-slate-400">{hoveredObj.type}</span>
        </div>
      )}

      {/* Top-Left / Center Universal Search Bar + Single-Row Quick Jump Strip */}
      <div className="pointer-events-none fixed top-4 right-4 left-16 z-40 flex flex-col items-start gap-2 md:right-auto md:w-[calc(100vw-440px)] md:max-w-[calc(100vw-420px)]">
        <div
          ref={searchBoxRef}
          className="pointer-events-auto relative z-50 w-full max-w-md"
        >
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
              placeholder="Search planet, moon, satellite, probe, meteor shower, or NEO..."
              aria-label="Search Solar System and Earth orbital catalog"
              className="min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-slate-400 focus:outline-none"
            />
            {globalQuery && (
              <button
                type="button"
                onClick={() => {
                  setGlobalQuery("");
                  setGlobalSearchOpen(false);
                }}
                aria-label="Clear global search"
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
                  No celestial bodies or spacecraft match &ldquo;{globalQuery}&rdquo;.
                </p>
              ) : (
                <div className="space-y-0.5">
                  {globalSearchMatches.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleFlyTo(item.id)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/[0.08]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${getCategoryDotColor(item.category)}`}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-white">
                            {item.name}
                          </p>
                          <p className="truncate text-[10px] text-slate-400">
                            {item.type} · {item.orbitingBody}
                            {item.noradId ? ` · NORAD ${item.noradId}` : ""}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-lg border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-sky-200 uppercase">
                        FLY TO
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Single-Row Quick Jump Bar — cleanly dimmed/hidden while search dropdown is open so zero overlap */}
        <div
          className={`relative z-20 flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto py-0.5 transition-opacity duration-150 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
            globalSearchOpen
              ? "pointer-events-none opacity-0"
              : "pointer-events-auto opacity-100"
          }`}
        >
          {QUICK_JUMP_IDS.map((id) => {
            const isActive =
              flightState.inFlight
                ? flightState.destId === id
                : focusBodyId === id || selectedId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleFlyTo(id)}
                style={isActive ? ACTIVE_PILL : GLASS_SURFACE}
                className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-[10px] font-medium tracking-wider uppercase transition-colors ${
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

        {/* Reusable Back to Overview + Galaxy View Navigation Pill (zero HUD overlap) */}
        {!globalSearchOpen && (
          <OverviewBackPill
            primaryLabel={isTargetFocused ? "Back to Overview" : null}
            onPrimary={isTargetFocused ? handleZoomOverview : null}
            secondaryLabel="Galaxy View"
            onSecondary={handleJumpToGalaxyView}
            showEscHint={isTargetFocused}
          />
        )}
      </div>

      {/* Compact Floating Transit Telemetry Pill (Shown directly above bottom dock ONLY during flight) */}
      {flightState.inFlight && !replayState?.active && !dateScrubberOpen && (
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
            <span className="inline-flex items-center gap-1 font-mono font-bold text-sky-200">
              <Gauge size={11} className="text-sky-300" />
              {formatTravelSpeed(flightState.speedKms)}
            </span>
            <span className="hidden font-mono text-slate-300 sm:inline">
              {formatDistanceKm(flightState.remainingKm)}
            </span>
            <span className="font-mono font-semibold text-emerald-300">
              ETA {formatEtaSec(flightState.etaSec)}
            </span>
          </div>
        </div>
      )}

      {/* Directed Cinematic Mission Trajectory Replay HUD (Live Vis-Viva, Laplace SOI & Decoupled Time-Scale) */}
      {replayState?.active && (
        <div className="pointer-events-none fixed inset-x-4 bottom-[84px] z-30 flex justify-center">
          <div
            style={DOCK_SURFACE}
            className="pointer-events-auto w-full max-w-3xl rounded-2xl border-amber-400/25 px-4 py-3 text-xs shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <span className="inline-flex h-2 w-2 shrink-0 animate-pulse rounded-full bg-amber-300" />
                <span className="truncate font-bold tracking-wide text-white">
                  {replayState.name}
                </span>
                <span className="hidden h-3 w-px bg-white/15 sm:inline-block" />
                <span className="truncate font-mono text-[10px] font-semibold tracking-wider text-amber-200 uppercase">
                  STAGE {replayState.stageNum}/{replayState.totalStages} · {replayState.stageTitle}
                </span>
                <span className="hidden font-mono text-[10px] text-slate-400 md:inline">
                  · {replayState.dateLabel}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {/* Decoupled Playback Speed Selector: 0.5x / 1x / 2x */}
                <div className="flex items-center gap-0.5 rounded-lg border border-white/12 bg-black/40 p-0.5">
                  {[0.5, 1, 2].map((mult) => {
                    const active = (replayState.playbackSpeed || 1) === mult;
                    return (
                      <button
                        key={mult}
                        type="button"
                        onClick={() => handleReplaySpeedChange(mult)}
                        className={`cursor-pointer rounded-md px-1.5 py-0.5 font-mono text-[9px] font-semibold transition-colors ${
                          active
                            ? "bg-sky-500/25 text-sky-100"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        {mult}×
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleToggleReplayPause}
                  aria-label={replayState.paused ? "Resume mission replay" : "Pause mission replay"}
                  title={replayState.paused ? "Resume replay" : "Pause replay"}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/12 bg-white/[0.06] px-2 py-1 font-mono text-[9.5px] font-semibold text-white transition-colors hover:border-sky-400/50 hover:bg-sky-500/20"
                >
                  {replayState.paused ? <Play size={11} /> : <Pause size={11} />}
                  <span>{replayState.paused ? "PLAY" : "PAUSE"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleRestartReplay}
                  aria-label="Restart mission replay"
                  title="Restart from launch"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-white/12 bg-white/[0.06] px-2 py-1 font-mono text-[9.5px] font-semibold text-slate-200 transition-colors hover:border-white/25 hover:bg-white/12 hover:text-white"
                >
                  <RotateCcw size={11} />
                  <span className="hidden sm:inline">RESTART</span>
                </button>
                <button
                  type="button"
                  onClick={handleExitReplay}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1 font-mono text-[9.5px] font-semibold text-rose-100 transition-colors hover:border-rose-300/70 hover:bg-rose-500/25 hover:text-white"
                >
                  <X size={11} />
                  <span>EXIT</span>
                </button>
              </div>
            </div>

            {/* Live Physics Strip: Dominant Gravity (Laplace SOI) + Radial Distance r + Vis-Viva Velocity + Time Scale */}
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-12">
              <div className="min-w-0 rounded-xl border border-amber-400/20 bg-amber-500/[0.08] px-2.5 py-1.5 sm:col-span-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[8.5px] tracking-[0.14em] text-amber-300/90 uppercase">
                    Dominant Gravity · Laplace SOI
                  </p>
                  <span className="font-mono text-[9px] font-semibold tabular-nums text-amber-100">
                    r = {formatRadialDistance(replayState.rKm, replayState.soiBodyId)}
                  </span>
                </div>
                <p className="mt-0.5 truncate font-mono text-[10.5px] font-bold text-white">
                  {replayState.gravityBody}{" "}
                  <span className="font-medium text-amber-200">
                    ({replayState.gravityPhase})
                  </span>
                </p>
              </div>

              <div className="min-w-0 rounded-xl border border-sky-400/20 bg-sky-500/[0.07] px-2.5 py-1.5 sm:col-span-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[8.5px] tracking-[0.12em] text-sky-300/90 uppercase">
                    Vis-Viva Velocity ({replayState.soiBodyId === "sun" ? "Helio" : `${replayState.gravityBody} Rel`})
                  </p>
                </div>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="font-mono text-[11.5px] font-bold tabular-nums text-white">
                    {replayState.velocityKms.toFixed(2)} km/s
                  </span>
                  {!replayState.isEarthLaunch &&
                    replayState.soiBodyId !== "sun" &&
                    Number.isFinite(replayState.helioVelocityKms) && (
                      <span className="truncate font-mono text-[9.5px] tabular-nums text-sky-200/90">
                        · Helio {replayState.helioVelocityKms.toFixed(1)} km/s
                      </span>
                    )}
                </div>
              </div>

              <div className="min-w-0 rounded-xl border border-white/[0.08] bg-black/35 px-2.5 py-1.5 sm:col-span-3">
                <div className="flex items-center justify-between gap-1">
                  <p className="font-mono text-[8.5px] tracking-wider text-slate-400 uppercase">
                    Time Scale
                  </p>
                  <span className="truncate font-mono text-[8.5px] tabular-nums text-emerald-300">
                    {formatReplayTargetDist(replayState.targetDistKm)}
                  </span>
                </div>
                <p className="mt-0.5 truncate font-mono text-[10.5px] font-bold tabular-nums text-slate-100">
                  {formatTimeScale(replayState.timeScaleSecPerSec)}
                </p>
              </div>
            </div>

            {/* Interactive Trajectory Scrubber */}
            <div className="mt-2.5 flex items-center gap-2.5">
              <span className="font-mono text-[9.5px] tabular-nums text-slate-400">
                {Math.round(replayState.progress * 100)}%
              </span>
              <input
                type="range"
                min={0}
                max={1000}
                value={Math.round(replayState.progress * 1000)}
                onChange={handleSeekReplay}
                aria-label="Mission trajectory replay progress"
                className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-amber-400"
              />
              <span className="hidden font-mono text-[9.5px] text-slate-400 sm:inline">
                {replayState.targetName}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Historical Ephemeris Date Scrubber Popover (Anchored cleanly above bottom dock) */}
      {dateScrubberOpen && !replayState?.active && (
        <div className="pointer-events-none fixed inset-x-4 bottom-[84px] z-30 flex justify-center">
          <div
            ref={datePopoverRef}
            style={SEARCH_DROPDOWN_SURFACE}
            className="pointer-events-auto w-full max-w-lg rounded-2xl p-3.5 text-xs shadow-2xl"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Calendar size={13} className="shrink-0 text-sky-300" />
                <span className="truncate font-mono text-[10px] font-semibold tracking-[0.14em] text-slate-200 uppercase">
                  Historical Ephemeris Scrubber (1950 – 2100)
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSnapLiveNow}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider uppercase transition-colors ${
                    isLive
                      ? "border-emerald-400/55 bg-emerald-500/20 text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.22)]"
                      : "border-white/15 bg-white/[0.04] text-slate-300 hover:border-emerald-400/50 hover:bg-emerald-500/15 hover:text-emerald-100"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isLive ? "animate-pulse bg-emerald-400" : "bg-slate-500"
                    }`}
                  />
                  <span>LIVE NOW</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDateScrubberOpen(false)}
                  aria-label="Close date scrubber"
                  className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X size={13} />
                </button>
              </div>
            </div>

            {/* Live Status Header Strip */}
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5">
              {isLive ? (
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-emerald-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  <span>LIVE · 1× REAL TIME</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-amber-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                  <span>
                    {orbitPlaying
                      ? `TIME-LAPSE · ${TIME_SCALE_OPTIONS.find((o) => o.id === timeScaleId)?.label || "15d/s"}`
                      : "PAUSED · CUSTOM EPOCH"}
                  </span>
                </span>
              )}
              <span className="font-mono text-[10.5px] font-semibold tabular-nums text-slate-200">
                {formatUtcTimeHms(simDate)}
              </span>
            </div>

            {/* Native Date Input (explicit UTC) + Year Slider */}
            <div className="mb-2.5 flex flex-wrap items-center gap-2.5 rounded-xl border border-white/10 bg-black/35 px-3 py-2">
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  min="1950-01-01"
                  max="2100-12-31"
                  value={toInputDateString(simDate)}
                  onChange={(e) => {
                    const parsed = parseUtcDateInput(e.target.value);
                    if (parsed) handleSelectEphemerisDate(parsed);
                  }}
                  aria-label="Select ephemeris UTC date"
                  className="cursor-pointer rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 font-mono text-[11px] font-semibold text-white focus:border-sky-400/60 focus:outline-none"
                />
                <span className="rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-300">
                  UTC
                </span>
              </div>
              <div className="flex min-w-[140px] flex-1 items-center gap-2">
                <span className="font-mono text-[9.5px] text-slate-400">1950</span>
                <input
                  type="range"
                  min={1950}
                  max={2100}
                  value={(simDate || new Date()).getUTCFullYear()}
                  onChange={(e) => {
                    const yr = Number(e.target.value);
                    const cur = simDate || new Date();
                    const next = new Date(
                      Date.UTC(yr, cur.getUTCMonth(), Math.min(28, cur.getUTCDate()), 12, 0, 0)
                    );
                    handleSelectEphemerisDate(next);
                  }}
                  aria-label="Scrub ephemeris year"
                  className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/15 accent-sky-400"
                />
                <span className="font-mono text-[9.5px] text-slate-400">2100</span>
              </div>
            </div>

            {isLive && (
              <p className="mb-2.5 text-[10.5px] leading-snug text-slate-400">
                True 1× speed — Earth travels ~29.8 km/s (~1°/day), so motion is subtle at system
                scale. Pick <strong className="font-medium text-slate-200">1d/s</strong>,{" "}
                <strong className="font-medium text-slate-200">15d/s</strong>, or{" "}
                <strong className="font-medium text-slate-200">60d/s</strong> below to animate
                orbits visibly.
              </p>
            )}

            {/* Quick Historical Preset Chips */}
            <p className="mb-1.5 font-mono text-[9px] tracking-[0.12em] text-slate-400 uppercase">
              Historical &amp; Future Ephemeris Benchmarks
            </p>
            <div className="flex flex-wrap gap-1.5">
              {EPHEMERIS_PRESETS.map((preset) => {
                const presetDate = new Date(preset.iso);
                const isSelected =
                  !isLive &&
                  simDate &&
                  toInputDateString(simDate) === toInputDateString(presetDate);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      handleSelectEphemerisDate(presetDate, preset.focusId)
                    }
                    className={`cursor-pointer rounded-xl border px-2.5 py-1.5 text-left transition-all duration-150 ${
                      isSelected
                        ? "border-amber-300/65 bg-amber-500/20 text-amber-50"
                        : "border-white/10 bg-white/[0.04] text-slate-200 hover:border-sky-400/50 hover:bg-sky-500/15 hover:text-white"
                    }`}
                  >
                    <span className="block text-[10.5px] font-semibold leading-tight">
                      {preset.label}
                    </span>
                    <span className="block font-mono text-[9px] text-slate-400">
                      {preset.dateLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Unified Main-Screen Bottom Control Dock (All Layer Toggles + Flight & Camera Controls) */}
      <div className="pointer-events-none fixed inset-x-4 bottom-4 z-20 flex justify-center">
        <div
          style={DOCK_SURFACE}
          className="pointer-events-auto flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-2xl px-2.5 py-1.5 2xl:gap-1.5 2xl:px-3 2xl:py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {/* Scene Layer Toggles: Orbits, Green Belt, Labels, Satellites, Debris, Meteors, Belts */}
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

          {/* Flight & Camera Controls: Track, Overview, Speed (CRUISE / FAST / WARP) */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleTrack}
              aria-pressed={!isPaused}
              title={
                isPaused
                  ? "Resume camera tracking lock"
                  : `Tracking ${selectedObj?.name || focusBodyName}`
              }
              style={!isPaused ? ACTIVE_PILL : undefined}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono text-[10px] font-semibold tracking-wider transition-colors ${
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
              title="Zoom out to wide Solar System overview"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-1.5 font-mono text-[10px] font-semibold tracking-wider text-slate-200 transition-colors hover:border-sky-400/35 hover:bg-sky-500/15 hover:text-sky-100"
            >
              <Globe2 size={12} className="text-sky-300" />
              <span>Overview</span>
            </button>

            {/* Zoom Out (−) & Zoom In (+) Controls — Click or Press-and-Hold */}
            <div className="flex shrink-0 items-center gap-0.5 rounded-xl border border-white/[0.08] bg-black/35 p-0.5">
              <button
                type="button"
                onPointerDown={() => startZoomPress(1)}
                onPointerUp={() => endZoomPress(1)}
                onPointerLeave={stopContinuousZoom}
                onPointerCancel={stopContinuousZoom}
                aria-label="Zoom out"
                title="Zoom Out (−) · Hold for continuous zoom"
                className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white active:bg-sky-500/20 active:text-sky-100"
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
                className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white active:bg-sky-500/20 active:text-sky-100"
              >
                <Plus size={12} />
              </button>
            </div>

            {/* Orbital Play/Pause + Time-Scale Selector: 1× LIVE / 1d/s / 15d/s / 60d/s */}
            <div className="flex shrink-0 items-center gap-0.5 rounded-xl border border-white/[0.08] bg-black/35 p-0.5">
              <button
                type="button"
                onClick={handleToggleOrbitPlay}
                aria-label={orbitPlaying ? "Pause planetary orbits" : "Play planetary orbits"}
                title={orbitPlaying ? "Pause orbital motion" : "Resume orbital motion"}
                style={orbitPlaying ? ACTIVE_PILL : undefined}
                className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
                  orbitPlaying
                    ? "text-sky-200"
                    : "border-transparent text-slate-400 hover:bg-white/10 hover:text-white"
                }`}
              >
                {orbitPlaying ? <Pause size={11} /> : <Play size={11} />}
              </button>
              {TIME_SCALE_OPTIONS.map((opt) => {
                const active = opt.live ? isLive : !isLive && timeScaleId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleTimeScaleChange(opt)}
                    title={opt.title}
                    style={
                      active
                        ? opt.live
                          ? ACTIVE_HZ_PILL
                          : ACTIVE_PILL
                        : undefined
                    }
                    className={`cursor-pointer rounded-lg border px-2 py-1 font-mono text-[9.5px] font-semibold tracking-wider transition-colors ${
                      active
                        ? opt.live
                          ? "text-emerald-100"
                          : "text-sky-100"
                        : "border-transparent text-slate-400 hover:text-white"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              ref={dateTriggerRef}
              type="button"
              onClick={() => setDateScrubberOpen((v) => !v)}
              aria-expanded={dateScrubberOpen}
              title="Open Historical Ephemeris Date Scrubber (1950–2100 UTC)"
              style={
                !isLive
                  ? ACTIVE_AMBER_PILL
                  : dateScrubberOpen
                    ? ACTIVE_PILL
                    : ACTIVE_HZ_PILL
              }
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono text-[10px] font-semibold tracking-wider tabular-nums transition-colors ${
                !isLive
                  ? "text-amber-100"
                  : "text-emerald-100"
              }`}
            >
              {isLive ? (
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              ) : (
                <Calendar size={12} className="text-amber-300" />
              )}
              <span>{formatDatePillLabel(simDate, isLive)}</span>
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

      {/* Right-Side Collapsible Rounded-Glass Panel (Objects Around Current Body OR Selected Telemetry Card) */}
      {panelCollapsed ? (
        <div className="pointer-events-none fixed top-4 right-4 z-20 flex justify-end">
          <button
            type="button"
            onClick={() => setPanelCollapsed(false)}
            style={GLASS_SURFACE}
            aria-expanded="false"
            aria-label="Expand Space & Orbital panel"
            className="pointer-events-auto group flex items-center gap-2.5 rounded-full px-3.5 py-2 text-left text-white transition-colors hover:bg-white/10"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full border border-sky-400/30 bg-sky-500/15 text-sky-300">
              <Orbit size={13} />
            </span>
            <span className="text-xs font-semibold tracking-wide">
              {selectedObj
                ? selectedObj.name
                : panelViewMode === "global"
                  ? "Solar System"
                  : `${focusBodyName} Sector`}
            </span>
            <span className="rounded-full border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-200">
              {displayedObjects.length}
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
            <SpaceObjectInspector
              obj={selectedObj}
              telemetry={
                liveTelemetry?.id === selectedObj.id ? liveTelemetry.data : null
              }
              focusBodyName={focusBodyName}
              isInOrbit={!flightState.inFlight && parkedTargetId === selectedObj.id}
              isReplaying={Boolean(replayState?.active && replayState.id === selectedObj.id)}
              onFlyTo={(id) => handleFlyTo(id, { inspect: true })}
              onReplayMission={handleStartMissionReplay}
              onSelectMoonOrParent={(id) => handleFlyTo(id, { inspect: true })}
              onNavigateRoute={(path) => navigate(path)}
              onClose={() => setSelectedId(null)}
              onCollapse={() => setPanelCollapsed(true)}
            />
          ) : (
            <aside
              style={GLASS_SURFACE}
              className="pointer-events-auto flex min-h-0 flex-1 flex-col rounded-2xl p-4"
            >
              {/* === SOLAR SYSTEM MASTER LIST ('global') OR BODY SECTOR DRILL-DOWN ('sector') === */}
              <div className="flex min-h-0 flex-1 flex-col">
                {/* Top Navigation Bar: Back Button + Breadcrumb (in sector mode) OR Overview Zoom (in global mode) */}
                {panelViewMode === "sector" && (
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleBackNavigation}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[10.5px] font-semibold text-sky-100 transition-all duration-150 ease-out hover:border-sky-400/65 hover:bg-sky-500/20 hover:text-white hover:shadow-[0_0_12px_rgba(56,189,248,0.28)] active:scale-[0.97]"
                      >
                        <ArrowLeft size={11} />
                        <span>{backButtonLabel}</span>
                      </button>

                      {/* Clickable Breadcrumb Trail */}
                      <nav
                        aria-label="Sector breadcrumb"
                        className="flex min-w-0 items-center gap-0.5 truncate text-[10px] text-slate-400"
                      >
                        <button
                          type="button"
                          onClick={handleOpenGlobalList}
                          className="shrink-0 transition-colors hover:text-sky-200"
                        >
                          Solar System
                        </button>
                        {focusParentBody && (
                          <>
                            <ChevronRight size={10} className="shrink-0 text-slate-500" />
                            <button
                              type="button"
                              onClick={() => handleDrillIntoSector(focusParentBody.id)}
                              className="shrink-0 transition-colors hover:text-sky-200"
                            >
                              {focusParentBody.name}
                            </button>
                          </>
                        )}
                        <ChevronRight size={10} className="shrink-0 text-slate-500" />
                        <span className="truncate font-medium text-slate-200">
                          {focusBodyName}
                        </span>
                      </nav>
                    </div>
                  </div>
                )}

                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-500/15 text-sky-300">
                      <Orbit size={16} />
                    </div>
                    <div className="min-w-0">
                      <h1 className="truncate text-sm font-bold text-white">
                        {panelViewMode === "global"
                          ? "Solar System"
                          : categoryFilter === "meteors" &&
                              !scopedBaseObjects.some((o) => o.category === "meteors")
                            ? "Meteors & NEOs"
                            : `${focusBodyName} Sector`}
                      </h1>
                      <p className="truncate text-[11px] text-slate-400">
                        {panelViewMode === "global"
                          ? `${allObjects.length} tracked worlds, probes, sats & NEOs`
                          : focusBodyId === "earth"
                            ? `${earthCatalog.objects.length} live SGP4 · ${neoCatalog.objects.length} NEOs`
                            : `Everything orbiting ${focusBodyName}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <span className="rounded-full border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-sky-200">
                      {displayedObjects.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPanelCollapsed(true)}
                      aria-label="Minimize Space & Orbital panel"
                      title="Minimize panel"
                      className="rounded-xl border border-white/10 bg-white/[0.05] p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <ChevronUp size={13} />
                    </button>
                  </div>
                </div>

                {/* Search / Filter Input */}
                <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-2.5 py-1.5 focus-within:border-sky-400/45">
                  <Search size={12} className="shrink-0 text-slate-400" />
                  <input
                    type="text"
                    value={panelFilterQuery}
                    onChange={(e) => setPanelFilterQuery(e.target.value)}
                    placeholder={
                      panelViewMode === "global"
                        ? "Filter entire Solar System..."
                        : `Filter ${focusBodyName} objects...`
                    }
                    aria-label={
                      panelViewMode === "global"
                        ? "Filter entire Solar System catalog"
                        : `Filter objects around ${focusBodyName}`
                    }
                    className="min-w-0 flex-1 bg-transparent text-[11px] text-white placeholder:text-slate-400 focus:outline-none"
                  />
                  {panelFilterQuery && (
                    <button
                      type="button"
                      onClick={() => setPanelFilterQuery("")}
                      aria-label="Clear list filter"
                      className="text-slate-400 hover:text-white"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {/* Single-Row Horizontally Scrollable Category Filter Pills with Live Counts */}
                <div className="mb-3 flex flex-nowrap items-center gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {visibleCategoryPills.map((cat) => {
                    const active = categoryFilter === cat.id;
                    const count = categoryCounts[cat.id] ?? 0;
                    const dimmed = count === 0 && !active;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryFilter(cat.id)}
                        style={active ? ACTIVE_PILL : undefined}
                        className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider transition-colors ${
                          active
                            ? "text-sky-100"
                            : dimmed
                              ? "border-white/[0.06] bg-white/[0.02] text-slate-500 opacity-45 hover:opacity-80"
                              : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08] hover:text-white"
                        }`}
                      >
                        <span>{cat.label}</span>
                        <span
                          className={`text-[8.5px] ${
                            active ? "text-sky-300" : "text-slate-500"
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Scrollable Object List */}
                <div className="sidebar-scroll flex-1 space-y-1.5 overflow-y-auto pr-0.5">
                  {displayedObjects.length === 0 ? (
                    <div className="flex flex-col items-center justify-center px-3 py-8 text-center">
                      <Sparkles size={18} className="mb-2 text-slate-500" />
                      <p className="text-xs font-medium text-slate-300">
                        {panelViewMode === "sector" && categoryFilter === "all" && !panelFilterQuery
                          ? `No active orbiters or moons around ${focusBodyName}`
                          : `No matching ${categoryFilter === "all" ? "" : `${categoryFilter} `}objects found.`}
                      </p>
                      {panelViewMode === "sector" && (
                        <button
                          type="button"
                          onClick={handleOpenGlobalList}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/15 px-3 py-1.5 text-[11px] font-semibold text-sky-100 transition-colors hover:bg-sky-500/25"
                        >
                          <ArrowLeft size={12} />
                          <span>Back to Solar System</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    displayedObjects.slice(0, 120).map((obj) => {
                      const childCount = BODY_BY_ID.has(obj.id)
                        ? orbitCountByBody.get(obj.id) || 0
                        : 0;
                      const orbitBadge = formatOrbitCountBadge(childCount);
                      return (
                        <div
                          key={obj.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2 transition-colors hover:border-white/15 hover:bg-white/[0.06]"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-2.5">
                            <span
                              className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${getCategoryDotColor(obj.category, obj.isDwarf)}`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleInspectOnly(obj.id)}
                                  className="min-w-0 truncate text-left text-xs font-semibold text-white transition-colors hover:text-sky-200"
                                >
                                  {obj.name}
                                </button>
                                {orbitBadge && (
                                  <button
                                    type="button"
                                    onClick={() => handleDrillIntoSector(obj.id)}
                                    title={`View ${orbitBadge} around ${obj.name}`}
                                    className="shrink-0 rounded-full border border-sky-400/25 bg-sky-500/10 px-1.5 py-0.2 font-mono text-[8.5px] font-medium text-sky-200 transition-colors hover:border-sky-300/55 hover:bg-sky-400/25"
                                  >
                                    {orbitBadge}
                                  </button>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleInspectOnly(obj.id)}
                                className="block w-full truncate text-left text-[10px] text-slate-400"
                              >
                                {panelViewMode === "global"
                                  ? `${obj.orbitingBody} · ${obj.type}`
                                  : `${obj.type} · ${obj.altitudeLabel}`}
                              </button>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleFlyTo(obj.id)}
                            title={`Fly to ${obj.name}`}
                            className="shrink-0 cursor-pointer rounded-lg border border-white/10 bg-white/[0.05] px-2.5 py-1 font-mono text-[9px] font-semibold tracking-wider text-sky-200 transition-all duration-150 ease-out hover:scale-[1.04] hover:border-sky-400/70 hover:bg-sky-500/25 hover:text-white hover:shadow-[0_0_12px_rgba(56,189,248,0.35)] active:scale-[0.97]"
                          >
                            FLY
                          </button>
                        </div>
                      );
                    })
                  )}

                  {displayedObjects.length > 120 && (
                    <p className="py-1.5 text-center text-[10px] text-slate-400">
                      Showing 120 of {displayedObjects.length} objects — use filter to narrow down.
                    </p>
                  )}
                </div>

                {/* Subtle status strip */}
                <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.07] pt-2 text-[10px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Radio size={11} className="text-emerald-400" />
                    {earthCatalog.loading ? "Syncing CelesTrak..." : "SGP4 · JPL CAD"}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Compass size={11} />
                    Click Any Object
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

export default SpaceOrbitalPage;
