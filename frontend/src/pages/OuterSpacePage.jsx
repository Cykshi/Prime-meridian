import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleDot,
  Cloud,
  Compass,
  Crosshair,
  Gauge,
  Globe2,
  Minus,
  Navigation,
  Network,
  Orbit,
  Plus,
  Search,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import {
  OUTER_CATEGORY_FILTERS,
  OUTER_OBJECT_BY_ID,
  OUTER_QUICK_JUMP_IDS,
  OUTER_SPACE_OBJECTS,
  formatCosmicSpeed,
  formatLightYears,
} from "../utils/outerSpaceCatalog";
import {
  OUTER_SPACE_ENGINE_REV,
  createOuterSpaceEngine,
} from "../utils/outerSpaceSceneEngine";
import OuterSpaceInspector from "../components/OuterSpaceInspector";

const GLASS_SURFACE = {
  background: "rgba(8, 12, 22, 0.56)",
  backdropFilter: "blur(22px) saturate(140%)",
  WebkitBackdropFilter: "blur(22px) saturate(140%)",
  border: "1px solid rgba(255, 255, 255, 0.09)",
  boxShadow: "0 16px 40px rgba(0, 0, 0, 0.45)",
};

const DOCK_SURFACE = {
  background: "rgba(8, 12, 22, 0.62)",
  backdropFilter: "blur(22px) saturate(140%)",
  WebkitBackdropFilter: "blur(22px) saturate(140%)",
  border: "1px solid rgba(255, 255, 255, 0.1)",
  boxShadow: "0 18px 46px rgba(0, 0, 0, 0.52)",
};

const ACTIVE_PILL = {
  background: "rgba(56, 189, 248, 0.14)",
  borderColor: "rgba(56, 189, 248, 0.38)",
  boxShadow: "inset 0 0 12px rgba(56, 189, 248, 0.08)",
};

const SEARCH_DROPDOWN_SURFACE = {
  background: "rgba(8, 12, 22, 0.92)",
  backdropFilter: "blur(24px) saturate(150%)",
  WebkitBackdropFilter: "blur(24px) saturate(150%)",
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
  { id: "nebulae", label: "Nebulae", Icon: Cloud },
  { id: "blackHoles", label: "Black Holes", Icon: CircleDot },
  { id: "galaxies", label: "Galaxies", Icon: Orbit },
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

function getDotColor(category) {
  switch (category) {
    case "stars":
      return "bg-sky-200";
    case "exoplanets":
      return "bg-emerald-300";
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
  const mountRef = useRef(null);
  const engineRef = useRef(null);
  const searchBoxRef = useRef(null);
  const panelRef = useRef(null);
  const zoomHoldTimerRef = useRef(null);
  const zoomHeldRef = useRef(false);

  const [panelViewMode, setPanelViewMode] = useState("global"); // 'global' Outer Space master list | 'sector'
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

  const [layers, setLayers] = useState({
    stars: true,
    nebulae: true,
    blackHoles: true,
    galaxies: true,
    cosmicWeb: true,
  });

  const [globalQuery, setGlobalQuery] = useState("");
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [panelFilterQuery, setPanelFilterQuery] = useState("");

  // Precompute child counts for drillable systems/sectors (Milky Way, TRAPPIST-1, Proxima, Sirius, etc.)
  const childCountById = useMemo(() => {
    const map = new Map();
    for (const item of OUTER_SPACE_OBJECTS) {
      if (item.parentId) {
        map.set(item.parentId, (map.get(item.parentId) || 0) + 1);
      }
    }
    return map;
  }, []);

  // Mount 60fps Three.js Outer Space Engine
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const engine = createOuterSpaceEngine(container, {
      onFlightUpdate: (status) => setFlightState(status),
      onSelectObject: (id) => {
        setSelectedId(id);
        if ((childCountById.get(id) || 0) > 0) {
          setSectorId(id);
          setPanelViewMode("sector");
        }
        setPanelCollapsed(false);
      },
      onEmptyClick: () => setPanelCollapsed(true),
      onHoverChange: (id) => setHoveredId(id),
      onArrival: (arrivedId) => {
        setParkedTargetId(arrivedId);
        if ((childCountById.get(arrivedId) || 0) > 0) {
          setSectorId(arrivedId);
        }
      },
    });

    engineRef.current = engine;
    engine.setLayerVisibility(layers);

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
      const hasChildren = (childCountById.get(targetId) || 0) > 0;
      if (hasChildren) {
        setSectorId(targetId);
        setPanelViewMode("sector");
        setCategoryFilter("all");
        setPanelFilterQuery("");
      } else {
        const parent = OUTER_OBJECT_BY_ID.get(targetId)?.parentId;
        if (parent) {
          setSectorId(parent);
          setPanelViewMode("sector");
        }
      }
      setSelectedId(openInspector ? targetId : null);
      setPanelCollapsed(false);
      setGlobalSearchOpen(false);
      setGlobalQuery("");
      setIsPaused(false);
    },
    [childCountById]
  );

  const handleInspectOnly = useCallback(
    (targetId) => {
      if (!targetId) return;
      if ((childCountById.get(targetId) || 0) > 0) {
        setSectorId(targetId);
        setPanelViewMode("sector");
        setCategoryFilter("all");
      }
      setSelectedId(targetId);
      setPanelCollapsed(false);
    },
    [childCountById]
  );

  const handleDrillSector = useCallback((id) => {
    setSectorId(id);
    setPanelViewMode("sector");
    setSelectedId(null);
    setCategoryFilter("all");
    setPanelFilterQuery("");
    setPanelCollapsed(false);
  }, []);

  const handleBackNavigation = useCallback(() => {
    const cur = OUTER_OBJECT_BY_ID.get(sectorId);
    if (cur?.parentId && OUTER_OBJECT_BY_ID.has(cur.parentId)) {
      setSectorId(cur.parentId);
      setPanelViewMode("sector");
    } else {
      setPanelViewMode("global");
    }
    setSelectedId(null);
    setCategoryFilter("all");
    setPanelFilterQuery("");
  }, [sectorId]);

  const handleZoomOverview = useCallback(() => {
    engineRef.current?.zoomToOverview();
    setParkedTargetId("milky-way");
    setPanelViewMode("global");
    setSelectedId(null);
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

  // Strict ranked search: 0 exact -> 1 starts-with -> 2 word-boundary -> 3 substring -> 4 metadata
  const globalSearchMatches = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return [];
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const wordRe = new RegExp(`\\b${escaped}`, "i");
    const scored = [];

    for (const obj of OUTER_SPACE_OBJECTS) {
      const nameL = obj.name.toLowerCase();
      const desL = (obj.designation || "").toLowerCase();
      let tier = 99;
      if (nameL === q || desL === q) tier = 0;
      else if (nameL.startsWith(q)) tier = 1;
      else if (wordRe.test(nameL) || wordRe.test(desL)) tier = 2;
      else if (nameL.includes(q) || desL.includes(q)) tier = 3;
      else if (
        `${obj.type} ${obj.constellation} ${obj.hostSystem} ${obj.category}`
          .toLowerCase()
          .includes(q)
      ) {
        tier = 4;
      }
      if (tier < 99) {
        scored.push({ obj, tier, len: nameL.length });
      }
    }
    scored.sort(
      (a, b) => a.tier - b.tier || a.len - b.len || a.obj.name.localeCompare(b.obj.name)
    );
    return scored.slice(0, 12).map((s) => s.obj);
  }, [globalQuery]);

  // Scoped base list ('global' all objects vs 'sector' children of sectorId)
  const scopedBaseObjects = useMemo(() => {
    if (panelViewMode === "global") return OUTER_SPACE_OBJECTS;
    return OUTER_SPACE_OBJECTS.filter((item) => item.parentId === sectorId);
  }, [panelViewMode, sectorId]);

  const categoryCounts = useMemo(() => {
    const map = {};
    for (const cat of OUTER_CATEGORY_FILTERS) {
      map[cat.id] =
        cat.id === "all"
          ? scopedBaseObjects.length
          : scopedBaseObjects.filter((o) => o.category === cat.id).length;
    }
    return map;
  }, [scopedBaseObjects]);

  const displayedObjects = useMemo(() => {
    const q = panelFilterQuery.trim().toLowerCase();
    const list = scopedBaseObjects.filter((obj) => {
      if (categoryFilter !== "all" && obj.category !== categoryFilter) return false;
      if (!q) return true;
      return `${obj.name} ${obj.designation} ${obj.type} ${obj.constellation} ${obj.hostSystem}`
        .toLowerCase()
        .includes(q);
    });
    const order = {
      galaxies: 0,
      "black-holes": 1,
      nebulae: 2,
      stars: 3,
      exoplanets: 4,
    };
    list.sort((a, b) => (order[a.category] ?? 9) - (order[b.category] ?? 9));
    return list;
  }, [scopedBaseObjects, categoryFilter, panelFilterQuery]);

  const selectedObj = selectedId ? OUTER_OBJECT_BY_ID.get(selectedId) || null : null;
  const hoveredObj = hoveredId ? OUTER_OBJECT_BY_ID.get(hoveredId) || null : null;
  const sectorObj = OUTER_OBJECT_BY_ID.get(sectorId) || null;
  const sectorParent =
    sectorObj?.parentId ? OUTER_OBJECT_BY_ID.get(sectorObj.parentId) || null : null;
  const backLabel = sectorParent ? sectorParent.name : "Outer Space";

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#020308] text-white select-none">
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
          className="pointer-events-none fixed bottom-24 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full px-3 py-1 text-xs"
        >
          <span className={`h-2 w-2 rounded-full ${getDotColor(hoveredObj.category)}`} />
          <span className="font-semibold text-white">{hoveredObj.name}</span>
          <span className="font-mono text-[10.5px] text-slate-400">
            {hoveredObj.distanceLabel}
          </span>
        </div>
      )}

      {/* Top-Left Universal Search Bar (z-60) + Quick-Jump Bar */}
      <div className="pointer-events-none fixed top-4 right-4 left-16 z-40 flex flex-col items-start gap-2 md:right-[24rem]">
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
              placeholder="Search Sagittarius A*, TRAPPIST-1, Pillars, Andromeda, M87*..."
              aria-label="Search Outer Space deep-universe catalog"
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
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/[0.08]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${getDotColor(item.category)}`}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-white">
                            {item.name}
                          </p>
                          <p className="truncate text-[10px] text-slate-400">
                            {item.type} · {item.distanceLabel}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-lg border border-white/25 bg-white/10 px-2 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-white uppercase">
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
      </div>

      {/* Floating Live Cosmic Transit Pill (Shown directly above bottom dock ONLY during flight) */}
      {flightState.inFlight && (
        <div className="pointer-events-none fixed inset-x-4 bottom-[4.75rem] z-30 flex justify-center">
          <div
            style={DOCK_SURFACE}
            className="pointer-events-auto relative flex items-center gap-3 overflow-hidden rounded-full px-4 py-1.5 text-xs"
          >
            <div className="pointer-events-none absolute top-0 right-0 left-0 h-[2px] bg-white/5">
              <div
                className="h-full bg-white transition-[width] duration-75"
                style={{ width: `${Math.round(flightState.progress * 100)}%` }}
              />
            </div>
            <Navigation size={12} className="shrink-0 animate-pulse text-white" />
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

      {/* Unified Bottom HUD Dock: Layer Toggles + Camera/Zoom/Speed Controls */}
      <div className="pointer-events-none fixed inset-x-4 bottom-4 z-20 flex justify-center">
        <div
          style={DOCK_SURFACE}
          className="pointer-events-auto flex max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto rounded-2xl px-3 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {/* Scene Layer Toggles: Stars, Nebulae, Black Holes, Galaxies, Cosmic Web */}
          <div className="flex shrink-0 items-center gap-1">
            {LAYER_TOGGLES.map(({ id, label, Icon }) => {
              const active = layers[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleToggleLayer(id)}
                  aria-pressed={active}
                  style={active ? ACTIVE_PILL : undefined}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono text-[10px] font-semibold tracking-wider transition-colors ${
                    active
                      ? "text-sky-100"
                      : "border-white/[0.08] bg-white/[0.03] text-slate-400 hover:bg-white/[0.08] hover:text-white"
                  }`}
                >
                  <Icon size={12} className={active ? "text-sky-300" : "text-slate-400"} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <div className="mx-1 h-6 w-px shrink-0 bg-white/10" />

          {/* Camera & Flight Controls: Track, Overview, −/+ Zoom, 1x/2x/4x Speed */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleTrack}
              aria-pressed={!isPaused}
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
              title="Zoom out to Local Universe & Cosmic Web overview"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.04] px-2.5 py-1.5 font-mono text-[10px] font-semibold tracking-wider text-slate-200 transition-colors hover:border-sky-400/35 hover:bg-sky-500/15 hover:text-sky-100"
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
                className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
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
                className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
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
                    className={`rounded-lg border px-2 py-1 font-mono text-[9.5px] font-semibold tracking-wider transition-colors ${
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
          </div>
        </div>
      </div>

      {/* Right-Side Collapsible Panel: Frameless White Inspector OR Master/Sector List */}
      {panelCollapsed ? (
        <div className="pointer-events-none fixed top-4 right-4 z-20 flex justify-end">
          <button
            type="button"
            onClick={() => setPanelCollapsed(false)}
            style={GLASS_SURFACE}
            aria-expanded="false"
            aria-label="Expand Outer Space panel"
            className="pointer-events-auto group flex items-center gap-2.5 rounded-full px-3.5 py-2 text-left text-white transition-colors hover:bg-white/10"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full border border-white/25 bg-white/10 text-white">
              <Sparkles size={13} />
            </span>
            <span className="text-xs font-semibold tracking-wide">
              {selectedObj
                ? selectedObj.name
                : panelViewMode === "global"
                  ? "Outer Space"
                  : `${sectorObj?.name || "Milky Way"} Sector`}
            </span>
            <span className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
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
          className="pointer-events-none fixed top-4 right-4 bottom-24 z-20 flex w-[22rem] max-w-[calc(100vw-2rem)] flex-col"
        >
          {selectedObj ? (
            <OuterSpaceInspector
              obj={selectedObj}
              backLabel={
                panelViewMode === "sector"
                  ? sectorObj?.name || "Outer Space"
                  : "Outer Space"
              }
              isInOrbit={!flightState.inFlight && parkedTargetId === selectedObj.id}
              onFlyTo={(id) => handleFlyTo(id, { openInspector: true })}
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
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[10.5px] font-semibold text-white transition-colors hover:border-white/45 hover:bg-white/15"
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
                        onClick={() => {
                          setPanelViewMode("global");
                          setCategoryFilter("all");
                          setPanelFilterQuery("");
                        }}
                        className="shrink-0 transition-colors hover:text-white"
                      >
                        Outer Space
                      </button>
                      {sectorParent && (
                        <>
                          <ChevronRight size={10} className="shrink-0 text-slate-500" />
                          <button
                            type="button"
                            onClick={() => handleDrillSector(sectorParent.id)}
                            className="shrink-0 transition-colors hover:text-white"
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
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/[0.08] text-white">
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
                          ? `${OUTER_SPACE_OBJECTS.length} stars, exoplanets, nebulae, BHs & galaxies`
                          : `Systems & objects inside ${sectorObj?.name}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <span className="rounded-full border border-white/20 bg-white/10 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-white">
                      {displayedObjects.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPanelCollapsed(true)}
                      aria-label="Minimize Outer Space panel"
                      title="Minimize panel"
                      className="rounded-xl border border-white/10 bg-white/[0.05] p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <ChevronUp size={13} />
                    </button>
                  </div>
                </div>

                {/* Filter Input */}
                <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-2.5 py-1.5 focus-within:border-white/40">
                  <Search size={12} className="shrink-0 text-slate-400" />
                  <input
                    type="text"
                    value={panelFilterQuery}
                    onChange={(e) => setPanelFilterQuery(e.target.value)}
                    placeholder={
                      panelViewMode === "global"
                        ? "Filter deep-space catalog..."
                        : `Filter ${sectorObj?.name} objects...`
                    }
                    className="min-w-0 flex-1 bg-transparent text-[11px] text-white placeholder:text-slate-400 focus:outline-none"
                  />
                  {panelFilterQuery && (
                    <button
                      type="button"
                      onClick={() => setPanelFilterQuery("")}
                      aria-label="Clear filter"
                      className="text-slate-400 hover:text-white"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {/* Single-Row Scrollable Category Pills */}
                <div className="mb-3 flex flex-nowrap items-center gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {OUTER_CATEGORY_FILTERS.map((cat) => {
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
                        <span className={active ? "text-sky-300" : "text-slate-500"}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Scrollable Catalog List */}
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
                          onClick={() => {
                            setPanelViewMode("global");
                            setCategoryFilter("all");
                            setPanelFilterQuery("");
                          }}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20"
                        >
                          <ArrowLeft size={12} />
                          <span>Back to Outer Space</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    displayedObjects.map((obj) => {
                      const childrenCount = childCountById.get(obj.id) || 0;
                      return (
                        <div
                          key={obj.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2 transition-colors hover:border-white/15 hover:bg-white/[0.06]"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-2.5">
                            <span
                              className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${getDotColor(obj.category)}`}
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
                                {childrenCount > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => handleDrillSector(obj.id)}
                                    className="shrink-0 rounded-full border border-white/20 bg-white/[0.07] px-1.5 py-0.2 font-mono text-[8.5px] font-medium text-white/85 hover:border-white/50 hover:bg-white/15"
                                  >
                                    {childrenCount} inside
                                  </button>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleInspectOnly(obj.id)}
                                className="block w-full truncate text-left text-[10px] text-slate-400"
                              >
                                {obj.type} · {obj.distanceLabel}
                              </button>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleFlyTo(obj.id, { openInspector: childrenCount === 0 })
                            }
                            className="shrink-0 rounded-lg border border-white/15 bg-white/[0.06] px-2 py-1 font-mono text-[9px] font-semibold tracking-wider text-white transition-colors hover:border-white/50 hover:bg-white hover:text-[#070b14]"
                          >
                            FLY
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="mt-2.5 flex items-center justify-between border-t border-white/[0.07] pt-2 text-[10px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Sparkles size={11} className="text-white/75" />
                    JWST · Hubble · EHT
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

export default OuterSpacePage;
