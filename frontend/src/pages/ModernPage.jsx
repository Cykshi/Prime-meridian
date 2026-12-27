import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Anchor,
  Cable,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Globe2,
  Landmark,
  LayoutGrid,
  MoonStar,
  Pause,
  Plane,
  Play,
  X,
} from "lucide-react";
import GlobeCanvas from "../features/globe/GlobeCanvas";
import {
  DEFAULT_MODERN_HEIGHT,
  MODERN_ERAS,
  MODERN_JUMP_STOPS,
  MODERN_MAX_YEAR,
  MODERN_MIN_YEAR,
  MODERN_RULER_TICKS,
  MODERN_TURNING_POINTS,
  formatModernYear,
  getActiveTimelapseTicker,
  getModernEraForYear,
  modernPercentToYear,
  modernYearToPercent,
} from "../data/modern/modernTimeline";
import {
  MODERN_CIVILIZATIONS,
  getActiveModernCivilizationsForYear,
} from "../data/modern/modernCivilizations";
import { getModernBorderSnapshotForYear } from "../data/modern/modernGeoJsonBorders";
import { getActiveModernRoutesForYear } from "../data/modern/modernRoutes";
import {
  MODERN_EVENTS,
  getActiveModernEventsForYear,
} from "../data/modern/modernEvents";

const DOC_FONT = {
  fontFamily: '"Orbitron", system-ui, -apple-system, sans-serif',
};

const DOC_GLOW = {
  textShadow:
    "0 0 18px rgba(186, 230, 253, 0.52), 0 0 4px rgba(248, 250, 252, 0.8)",
};

const DOC_SUB_GLOW = {
  textShadow:
    "0 0 10px rgba(186, 230, 253, 0.3), 0 1px 3px rgba(0, 0, 0, 0.92)",
};

function HairlineBrackets({ size = "w-3 h-3" }) {
  return (
    <>
      <span
        className={`pointer-events-none absolute -top-1 -left-1 ${size} border-t border-l border-sky-100/80`}
      />
      <span
        className={`pointer-events-none absolute -top-1 -right-1 ${size} border-t border-r border-sky-100/80`}
      />
      <span
        className={`pointer-events-none absolute -bottom-1 -left-1 ${size} border-b border-l border-sky-100/80`}
      />
      <span
        className={`pointer-events-none absolute -bottom-1 -right-1 ${size} border-b border-r border-sky-100/80`}
      />
    </>
  );
}

function ModernPage() {
  // Start at 1600 CE (Tudors, Ottomans, Mughals, Safavids, Ming China & global trade) — Play sweeps smoothly to 2026 CE
  const [selectedYear, setSelectedYear] = useState(1600);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);

  // Layer toggles (all ON by default)
  const [showAxis, setShowAxis] = useState(true);
  const [showNightLights, setShowNightLights] = useState(true);
  const [showBorders, setShowBorders] = useState(true);
  const [showShipping, setShowShipping] = useState(true);
  const [showFlights, setShowFlights] = useState(true);
  const [showCables, setShowCables] = useState(true);
  const [showLandmarks, setShowLandmarks] = useState(true);

  // Active selections
  const [selectedNationId, setSelectedNationId] = useState(null);
  const [selectedPolity, setSelectedPolity] = useState(null);
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [selectedLandmarkId, setSelectedLandmarkId] = useState(null);
  const [flyToTarget, setFlyToTarget] = useState({
    lat: 30,
    lng: 42,
    altitude: DEFAULT_MODERN_HEIGHT,
  });

  // UI overlays
  const [jumpMenuOpen, setJumpMenuOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [gallerySearch, setGallerySearch] = useState("");
  const [failedImages, setFailedImages] = useState({});
  const [isDraggingBar, setIsDraggingBar] = useState(false);

  const trackRef = useRef(null);
  const jumpMenuRef = useRef(null);

  const activeEra = useMemo(
    () => getModernEraForYear(selectedYear),
    [selectedYear]
  );

  const activeNations = useMemo(
    () => getActiveModernCivilizationsForYear(selectedYear),
    [selectedYear]
  );

  const borderSnapshot = useMemo(
    () => getModernBorderSnapshotForYear(selectedYear),
    [selectedYear]
  );

  const shippingCount = useMemo(
    () =>
      getActiveModernRoutesForYear(selectedYear, { shipping: true }).length,
    [selectedYear]
  );
  const flightsCount = useMemo(
    () => getActiveModernRoutesForYear(selectedYear, { flights: true }).length,
    [selectedYear]
  );
  const cablesCount = useMemo(
    () => getActiveModernRoutesForYear(selectedYear, { cables: true }).length,
    [selectedYear]
  );

  const activeRoutes = useMemo(
    () =>
      getActiveModernRoutesForYear(selectedYear, {
        shipping: showShipping,
        flights: showFlights,
        cables: showCables,
      }),
    [selectedYear, showShipping, showFlights, showCables]
  );

  const activeLandmarks = useMemo(
    () => getActiveModernEventsForYear(selectedYear),
    [selectedYear]
  );

  // Stabilize markers array reference so PLAY ticks never trigger unnecessary Cesium marker rebuilds
  const activeLandmarksKey = useMemo(
    () => (showLandmarks ? activeLandmarks.map((lm) => lm.id).join("|") : ""),
    [showLandmarks, activeLandmarks]
  );

  const globeMarkers = useMemo(() => {
    if (!activeLandmarksKey) return [];
    const activeIds = new Set(activeLandmarksKey.split("|"));
    return MODERN_EVENTS.filter((lm) => activeIds.has(lm.id)).map((lm) => ({
      ...lm,
      title: lm.name,
      category: `modern-${lm.kind}`,
    }));
  }, [activeLandmarksKey]);

  const activeTicker = useMemo(
    () => getActiveTimelapseTicker(selectedYear),
    [selectedYear]
  );

  const activeNationIndex = useMemo(() => {
    if (activeNations.length === 0) return -1;
    const idx = activeNations.findIndex((n) => n.id === selectedNationId);
    return idx >= 0 ? idx : 0;
  }, [activeNations, selectedNationId]);

  const activeNation =
    activeNationIndex >= 0 ? activeNations[activeNationIndex] : null;

  const activeRoute = useMemo(
    () => activeRoutes.find((r) => r.id === selectedRouteId) || null,
    [activeRoutes, selectedRouteId]
  );

  const activeLandmark = useMemo(
    () => activeLandmarks.find((l) => l.id === selectedLandmarkId) || null,
    [activeLandmarks, selectedLandmarkId]
  );

  const filteredGalleryNations = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    if (!q) return activeNations;
    return activeNations.filter(
      (n) =>
        n.name.toLowerCase().includes(q) ||
        n.subtitle.toLowerCase().includes(q) ||
        n.capital.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q)
    );
  }, [activeNations, gallerySearch]);

  // Smooth continuous 60fps timelapse playback (1500 CE -> 2026 CE) with 1x / 2x / 4x speed
  useEffect(() => {
    if (!isPlaying) return undefined;

    let rafId = null;
    let lastTime = performance.now();
    const BASE_YEARS_PER_SECOND = 10;

    const tick = (now) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      setSelectedYear((prev) => {
        const next = prev + BASE_YEARS_PER_SECOND * playbackSpeed * dt;
        if (next >= MODERN_MAX_YEAR) {
          setIsPlaying(false);
          return MODERN_MAX_YEAR;
        }
        return next;
      });

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, playbackSpeed]);

  // Close Jump-to menu on outside click or Escape
  useEffect(() => {
    if (!jumpMenuOpen) return undefined;

    const handlePointerDown = (event) => {
      if (jumpMenuRef.current && !jumpMenuRef.current.contains(event.target)) {
        setJumpMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setJumpMenuOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [jumpMenuOpen]);

  // Close full-screen MORE gallery on Escape
  useEffect(() => {
    if (!galleryOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setGalleryOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [galleryOpen]);

  const scrubFromClientX = useCallback((clientX) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSelectedYear(modernPercentToYear(pct));
  }, []);

  useEffect(() => {
    if (!isDraggingBar) return undefined;
    const handleMove = (event) => scrubFromClientX(event.clientX);
    const handleUp = () => setIsDraggingBar(false);
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [isDraggingBar, scrubFromClientX]);

  const markImageFailed = useCallback((id) => {
    setFailedImages((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }, []);

  const focusNation = useCallback((nation) => {
    if (!nation) return;
    setSelectedRouteId(null);
    setSelectedLandmarkId(null);
    setSelectedPolity(null);
    setSelectedNationId(nation.id);
    if (nation.center) {
      setFlyToTarget({
        lat: nation.center.lat,
        lng: nation.center.lng,
        altitude: 12500000,
      });
    }
  }, []);

  const handleTerritorySelect = useCallback(
    (payload) => {
      if (!payload) return;
      if (payload.nation) {
        const live = activeNations.find((n) => n.id === payload.nation.id);
        if (live) {
          focusNation(live);
          return;
        }
      }
      setSelectedRouteId(null);
      setSelectedLandmarkId(null);
      setSelectedNationId(null);
      setSelectedPolity({
        name: payload.polityName || "Sovereign State",
        subjectTo: payload.subjectTo || "",
        groupKey: `polity:${(payload.polityName || "").toLowerCase()}`,
      });
    },
    [activeNations, focusNation]
  );

  const handleRouteSelect = useCallback((route) => {
    if (!route) return;
    setSelectedLandmarkId(null);
    setSelectedPolity(null);
    setSelectedRouteId(route.id);
    if (Array.isArray(route.waypoints) && route.waypoints.length > 0) {
      const mid = route.waypoints[Math.floor(route.waypoints.length / 2)];
      setFlyToTarget({
        lat: mid[1],
        lng: mid[0],
        altitude: 14500000,
      });
    }
  }, []);

  const handleMarkerSelect = useCallback((marker) => {
    if (!marker) return;
    setSelectedRouteId(null);
    setSelectedPolity(null);
    setSelectedLandmarkId(marker.id);
    setFlyToTarget({
      lat: marker.lat,
      lng: marker.lng,
      altitude: 8500000,
    });
  }, []);

  const handlePrevNation = useCallback(() => {
    if (activeNations.length === 0) return;
    const prevIdx =
      (activeNationIndex - 1 + activeNations.length) % activeNations.length;
    focusNation(activeNations[prevIdx]);
  }, [activeNations, activeNationIndex, focusNation]);

  const handleNextNation = useCallback(() => {
    if (activeNations.length === 0) return;
    const nextIdx = (activeNationIndex + 1) % activeNations.length;
    focusNation(activeNations[nextIdx]);
  }, [activeNations, activeNationIndex, focusNation]);

  const handleMeanwhileClick = useCallback(
    (targetId) => {
      const target = activeNations.find((n) => n.id === targetId);
      if (target) {
        focusNation(target);
      }
    },
    [activeNations, focusNation]
  );

  const handlePlayToggle = useCallback(() => {
    setIsPlaying((prev) => {
      if (!prev && selectedYear >= MODERN_MAX_YEAR - 2) {
        setSelectedYear(MODERN_MIN_YEAR);
      }
      return !prev;
    });
  }, [selectedYear]);

  const handleJumpToStop = useCallback((stop) => {
    setIsPlaying(false);
    setSelectedYear(stop.year);
    setSelectedRouteId(null);
    setSelectedLandmarkId(null);
    setSelectedPolity(null);
    setJumpMenuOpen(false);
    if (stop.view) {
      setFlyToTarget({
        lat: stop.view.lat,
        lng: stop.view.lng,
        altitude: DEFAULT_MODERN_HEIGHT,
      });
    }
  }, []);

  const playheadPct = modernYearToPercent(selectedYear);
  const featuredThumbs = activeNations.slice(0, 3);
  const extraCount = Math.max(0, activeNations.length - 3);
  const topLeftOffset = "left-6";

  const activeRouteAccent =
    activeRoute?.category === "flights"
      ? "text-sky-300"
      : activeRoute?.category === "cables"
        ? "text-violet-300"
        : "text-emerald-300";

  const activeRouteLabel =
    activeRoute?.category === "flights"
      ? "FLIGHT CORRIDOR"
      : activeRoute?.category === "cables"
        ? "SUBSEA FIBER BACKBONE"
        : "MARITIME SHIPPING LANE";

  return (
    <div className="relative h-full w-full overflow-hidden bg-black text-white select-none">
      {/* 3D Orbital Modern Earth Globe */}
      <GlobeCanvas
        globeStyle="modern-orbital"
        defaultAltitude={DEFAULT_MODERN_HEIGHT}
        showPolarAxis={showAxis}
        showNightLights={showNightLights}
        isPlaying={isPlaying}
        modernBordersUrl={showBorders ? borderSnapshot.url : null}
        modernActiveNations={activeNations}
        modernAllNations={MODERN_CIVILIZATIONS}
        selectedModernNationId={
          selectedPolity ? selectedPolity.groupKey : selectedNationId
        }
        onModernTerritorySelect={handleTerritorySelect}
        modernRoutes={activeRoutes}
        selectedModernRouteId={selectedRouteId}
        onModernRouteSelect={handleRouteSelect}
        markers={globeMarkers}
        selectedMarkerId={selectedLandmarkId}
        onMarkerSelect={handleMarkerSelect}
        flyToTarget={flyToTarget}
        className="h-full w-full"
      />

      {/* Top-Right Orbital Layer Toggles */}
      <div className="pointer-events-none fixed top-4 right-5 z-30 flex flex-wrap items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={() => setShowAxis((v) => !v)}
          title="Toggle North–South Polar Axis and Equator"
          className={`pointer-events-auto flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-medium tracking-wider uppercase backdrop-blur-md transition ${
            showAxis
              ? "border-sky-300/60 bg-sky-400/20 text-sky-50 shadow-[0_0_14px_rgba(56,189,248,0.24)]"
              : "border-white/15 bg-black/50 text-slate-300/75 hover:border-white/35 hover:text-white"
          }`}
        >
          <Compass className="h-3.5 w-3.5 text-sky-300" />
          <span>Axis</span>
        </button>

        <button
          type="button"
          onClick={() => setShowNightLights((v) => !v)}
          title="Toggle NASA VIIRS Black Marble Night Lights"
          className={`pointer-events-auto flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-medium tracking-wider uppercase backdrop-blur-md transition ${
            showNightLights
              ? "border-amber-300/60 bg-amber-400/20 text-amber-50 shadow-[0_0_14px_rgba(251,191,36,0.25)]"
              : "border-white/15 bg-black/50 text-slate-300/75 hover:border-white/35 hover:text-white"
          }`}
        >
          <MoonStar className="h-3.5 w-3.5 text-amber-300" />
          <span>Night Lights</span>
        </button>

        <button
          type="button"
          onClick={() => setShowBorders((v) => !v)}
          className={`pointer-events-auto flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-medium tracking-wider uppercase backdrop-blur-md transition ${
            showBorders
              ? "border-slate-200/55 bg-white/14 text-white shadow-[0_0_14px_rgba(226,232,240,0.18)]"
              : "border-white/15 bg-black/50 text-slate-300/75 hover:border-white/35 hover:text-white"
          }`}
        >
          <Globe2 className="h-3.5 w-3.5 text-sky-200" />
          <span>Borders</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowShipping((v) => !v);
            if (showShipping && activeRoute?.category === "shipping") {
              setSelectedRouteId(null);
            }
          }}
          className={`pointer-events-auto flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-medium tracking-wider uppercase backdrop-blur-md transition ${
            showShipping
              ? "border-emerald-400/55 bg-emerald-500/20 text-emerald-50 shadow-[0_0_14px_rgba(16,185,129,0.22)]"
              : "border-white/15 bg-black/50 text-slate-300/75 hover:border-white/35 hover:text-white"
          }`}
        >
          <Anchor className="h-3.5 w-3.5 text-emerald-400" />
          <span>Shipping ({shippingCount})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowFlights((v) => !v);
            if (showFlights && activeRoute?.category === "flights") {
              setSelectedRouteId(null);
            }
          }}
          className={`pointer-events-auto flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-medium tracking-wider uppercase backdrop-blur-md transition ${
            showFlights
              ? "border-sky-400/55 bg-sky-500/20 text-sky-50 shadow-[0_0_14px_rgba(56,189,248,0.22)]"
              : "border-white/15 bg-black/50 text-slate-300/75 hover:border-white/35 hover:text-white"
          }`}
        >
          <Plane className="h-3.5 w-3.5 text-sky-400" />
          <span>Flights ({flightsCount})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowCables((v) => !v);
            if (showCables && activeRoute?.category === "cables") {
              setSelectedRouteId(null);
            }
          }}
          className={`pointer-events-auto flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-medium tracking-wider uppercase backdrop-blur-md transition ${
            showCables
              ? "border-violet-400/55 bg-violet-500/22 text-violet-50 shadow-[0_0_14px_rgba(167,139,250,0.24)]"
              : "border-white/15 bg-black/50 text-slate-300/75 hover:border-white/35 hover:text-white"
          }`}
        >
          <Cable className="h-3.5 w-3.5 text-violet-300" />
          <span>Fiber Cables ({cablesCount})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowLandmarks((v) => !v);
            if (showLandmarks) setSelectedLandmarkId(null);
          }}
          className={`pointer-events-auto flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[10px] font-medium tracking-wider uppercase backdrop-blur-md transition ${
            showLandmarks
              ? "border-cyan-300/55 bg-cyan-500/20 text-cyan-50 shadow-[0_0_14px_rgba(34,211,238,0.22)]"
              : "border-white/15 bg-black/50 text-slate-300/75 hover:border-white/35 hover:text-white"
          }`}
        >
          <Landmark className="h-3.5 w-3.5 text-cyan-300" />
          <span>Events & Landmarks ({activeLandmarks.length})</span>
        </button>
      </div>

      {/* Top-Left Featured Nation Showcase + 3 Thumbs + 4th MORE Tile */}
      {showBorders && activeNation && !galleryOpen && (
        <div
          className={`pointer-events-auto fixed top-16 ${topLeftOffset} z-20 flex w-[232px] flex-col gap-2.5 transition-all duration-300`}
        >
          <div className="flex items-center justify-between px-0.5 font-mono text-[10px] tracking-[0.2em] text-sky-100/80 uppercase">
            <span style={DOC_SUB_GLOW}>ACTIVE NATIONS</span>
            <span className="text-white/55">
              {formatModernYear(selectedYear)}
            </span>
          </div>

          {/* Hero Photo Card */}
          <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-950/75">
            <HairlineBrackets size="w-3 h-3" />
            {!failedImages[activeNation.id] && activeNation.image ? (
              <img
                src={activeNation.image}
                alt={activeNation.name}
                onError={() => markImageFailed(activeNation.id)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-slate-950/90 text-white/50">
                <Globe2 className="h-7 w-7 opacity-60" />
                <span className="font-mono text-[10px] tracking-widest uppercase">
                  {activeNation.shortLabel}
                </span>
              </div>
            )}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent px-2.5 pt-6 pb-1.5">
              <p
                className="truncate text-[11px] font-semibold tracking-wider text-white uppercase"
                style={DOC_FONT}
              >
                {activeNation.name}
              </p>
            </div>
          </div>

          {/* 3 Featured Thumbnails + 4th MORE Tile */}
          <div className="grid grid-cols-4 gap-1.5">
            {featuredThumbs.map((nation) => {
              const isCurrent = nation.id === activeNation.id;
              return (
                <button
                  key={nation.id}
                  type="button"
                  onClick={() => focusNation(nation)}
                  title={nation.name}
                  className={`group relative aspect-square overflow-hidden bg-slate-950/70 transition ${
                    isCurrent
                      ? "ring-1 ring-sky-200 shadow-[0_0_12px_rgba(125,211,252,0.45)]"
                      : "opacity-75 ring-1 ring-white/20 hover:opacity-100"
                  }`}
                >
                  {!failedImages[nation.id] && nation.image ? (
                    <img
                      src={nation.image}
                      alt={nation.name}
                      onError={() => markImageFailed(nation.id)}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-white/50">
                      <Globe2 className="h-4 w-4" />
                    </div>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setGallerySearch("");
                setGalleryOpen(true);
              }}
              className="relative flex aspect-square flex-col items-center justify-center gap-0.5 bg-black/50 text-white/90 transition hover:bg-white/10"
              title="Open full-screen nations & powers gallery"
            >
              <HairlineBrackets size="w-2 h-2" />
              <LayoutGrid className="h-3.5 w-3.5 text-sky-200" />
              <span
                className="font-mono text-[9px] font-semibold tracking-wider uppercase"
                style={DOC_SUB_GLOW}
              >
                {extraCount > 0 ? `+${extraCount}` : "ALL"}
              </span>
              <span className="font-mono text-[8px] tracking-widest text-white/60 uppercase">
                MORE
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Right-Rail Frameless Documentary Readout (safe vertical band clearing top pills & bottom Play/Jump To) */}
      {!galleryOpen &&
        (activeRoute ||
          activeLandmark ||
          selectedPolity ||
          (showBorders && activeNation)) && (
          <div className="pointer-events-none fixed top-16 right-6 bottom-48 z-20 flex w-[352px] items-center p-1.5">
            <div className="pointer-events-auto relative flex max-h-full w-full flex-col">
              <HairlineBrackets size="w-3.5 h-3.5" />
              <div className="max-h-full overflow-y-auto px-3 py-2.5 pr-3.5">
                {activeRoute ? (
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <span
                        className={`font-mono text-[10px] tracking-[0.22em] uppercase ${activeRouteAccent}`}
                      >
                        {activeRouteLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedRouteId(null)}
                        className="text-white/65 transition hover:text-white"
                        aria-label="Close route readout"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <h2
                      className="text-base font-bold tracking-[0.11em] text-white uppercase"
                      style={{ ...DOC_FONT, ...DOC_GLOW }}
                    >
                      {activeRoute.name}
                    </h2>
                    <div className="mt-3 space-y-1.5 font-mono text-[11px] leading-snug text-white/90">
                      <p style={DOC_SUB_GLOW}>
                        <span className="text-white/55">ACTIVE: </span>
                        {activeRoute.activeLabel}
                      </p>
                      <p style={DOC_SUB_GLOW}>
                        <span className="text-white/55">CORRIDOR: </span>
                        {activeRoute.endpoints}
                      </p>
                      <p style={DOC_SUB_GLOW}>
                        <span className="text-white/55">TRAFFIC / CARGO: </span>
                        {activeRoute.goods}
                      </p>
                      <p style={DOC_SUB_GLOW}>
                        <span className="text-white/55">SCALE: </span>
                        {activeRoute.metric}
                      </p>
                    </div>
                    <p
                      className="mt-3 text-xs leading-relaxed text-slate-200/90"
                      style={DOC_SUB_GLOW}
                    >
                      {activeRoute.summary}
                    </p>
                  </div>
                ) : activeLandmark ? (
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <span
                        className={`font-mono text-[10px] tracking-[0.22em] uppercase ${
                          activeLandmark.kind === "milestone"
                            ? "text-amber-300"
                            : activeLandmark.kind === "space"
                              ? "text-cyan-300"
                              : "text-sky-300"
                        }`}
                      >
                        {activeLandmark.type}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedLandmarkId(null)}
                        className="text-white/65 transition hover:text-white"
                        aria-label="Close landmark readout"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <h2
                      className="text-base font-bold tracking-[0.11em] text-white uppercase"
                      style={{ ...DOC_FONT, ...DOC_GLOW }}
                    >
                      {activeLandmark.name}
                    </h2>
                    <div className="mt-3 space-y-1.5 font-mono text-[11px] leading-snug text-white/90">
                      <p style={DOC_SUB_GLOW}>
                        <span className="text-white/55">DATE / EST: </span>
                        {activeLandmark.builtDate}
                      </p>
                      <p style={DOC_SUB_GLOW}>
                        <span className="text-white/55">LOCATION: </span>
                        {activeLandmark.location}
                      </p>
                      <p style={DOC_SUB_GLOW}>
                        <span className="text-white/55">SCALE / FACT: </span>
                        {activeLandmark.scale}
                      </p>
                    </div>
                    <p
                      className="mt-3 text-xs leading-relaxed text-slate-200/90"
                      style={DOC_SUB_GLOW}
                    >
                      {activeLandmark.significance}
                    </p>
                    {(() => {
                      const parentNation = activeNations.find(
                        (n) => n.id === activeLandmark.nationId
                      );
                      if (!parentNation) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => focusNation(parentNation)}
                          className="mt-3 border border-sky-200/40 bg-black/45 px-2.5 py-1 font-mono text-[10px] tracking-widest text-sky-100 uppercase transition hover:border-sky-200 hover:bg-sky-400/20"
                        >
                          OPEN DOSSIER · {parentNation.shortLabel}
                        </button>
                      );
                    })()}
                  </div>
                ) : selectedPolity ? (
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-mono text-[10px] tracking-[0.22em] text-sky-200/80 uppercase">
                        SOVEREIGN POLITY · {borderSnapshot.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedPolity(null)}
                        className="text-white/65 transition hover:text-white"
                        aria-label="Close polity readout"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <h2
                      className="text-base font-bold tracking-[0.11em] text-white uppercase"
                      style={{ ...DOC_FONT, ...DOC_GLOW }}
                    >
                      {selectedPolity.name}
                    </h2>
                    <div className="mt-3 space-y-1.5 font-mono text-[11px] leading-snug text-white/90">
                      <p style={DOC_SUB_GLOW}>
                        <span className="text-white/55">BORDER SNAPSHOT: </span>
                        {borderSnapshot.label}
                      </p>
                      {selectedPolity.subjectTo &&
                        selectedPolity.subjectTo !== selectedPolity.name && (
                          <p style={DOC_SUB_GLOW}>
                            <span className="text-white/55">REALM / UNION: </span>
                            {selectedPolity.subjectTo}
                          </p>
                        )}
                      <p style={DOC_SUB_GLOW}>
                        <span className="text-white/55">ERA: </span>
                        {activeEra.name.toUpperCase()} ({activeEra.rangeLabel})
                      </p>
                    </div>
                  </div>
                ) : showBorders && activeNation ? (
                  <div>
                    <div className="mb-1 flex items-center justify-between font-mono text-[10px] tracking-[0.2em] text-sky-200/75 uppercase">
                      <span style={DOC_SUB_GLOW}>{activeNation.subtitle}</span>
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{
                          backgroundColor: activeNation.color,
                          boxShadow: `0 0 10px ${activeNation.color}`,
                        }}
                      />
                    </div>

                    <h2
                      className="text-lg font-bold tracking-[0.1em] text-white uppercase"
                      style={{ ...DOC_FONT, ...DOC_GLOW }}
                    >
                      {activeNation.name}
                    </h2>

                    <div className="mt-3 space-y-1.5 font-mono text-[11px] leading-snug text-white/95">
                      <p style={DOC_SUB_GLOW}>
                        <span className="text-white/55">ACTIVE: </span>
                        {activeNation.activeLabel}
                      </p>
                      <p style={DOC_SUB_GLOW}>
                        <span className="text-white/55">CAPITAL: </span>
                        {activeNation.capital}
                      </p>
                      <p style={DOC_SUB_GLOW}>
                        <span className="text-white/55">POPULATION: </span>
                        {activeNation.population}
                      </p>
                      <p style={DOC_SUB_GLOW}>
                        <span className="text-white/55">SYSTEM: </span>
                        {activeNation.governance}
                      </p>
                      {activeNation.keyFigures && (
                        <p style={DOC_SUB_GLOW}>
                          <span className="text-white/55">KEY FIGURES: </span>
                          {activeNation.keyFigures}
                        </p>
                      )}
                      {activeNation.meanwhileIn?.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          <span className="text-white/55">MEANWHILE IN: </span>
                          {activeNation.meanwhileIn.map((peer) => {
                            const isLiveNow = activeNations.some(
                              (n) => n.id === peer.id
                            );
                            return (
                              <button
                                key={peer.id}
                                type="button"
                                disabled={!isLiveNow}
                                onClick={() => handleMeanwhileClick(peer.id)}
                                className={`border px-1.5 py-0.5 text-[10px] tracking-wider uppercase transition ${
                                  isLiveNow
                                    ? "border-sky-300/45 bg-sky-400/12 text-sky-100 hover:border-sky-200 hover:bg-sky-400/25"
                                    : "cursor-default border-white/15 text-white/40"
                                }`}
                              >
                                {peer.name}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      <p style={DOC_SUB_GLOW}>
                        <span className="text-white/55">MILESTONES: </span>
                        {activeNation.achievements}
                      </p>
                    </div>

                    <p
                      className="mt-3 text-xs leading-relaxed text-slate-200/90"
                      style={DOC_SUB_GLOW}
                    >
                      {activeNation.summary}
                    </p>

                    {/* Pager 01 / NN */}
                    <div className="mt-3.5 flex items-center justify-between border-t border-white/15 pt-2.5 font-mono text-[11px] tracking-[0.18em] text-white/80">
                      <span style={DOC_SUB_GLOW}>
                        {String(activeNationIndex + 1).padStart(2, "0")} /{" "}
                        {String(activeNations.length).padStart(2, "0")}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handlePrevNation}
                          className="flex h-6 w-6 items-center justify-center border border-white/25 bg-black/40 text-white/85 transition hover:border-white hover:bg-white/15"
                          aria-label="Previous active nation"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={handleNextNation}
                          className="flex h-6 w-6 items-center justify-center border border-white/25 bg-black/40 text-white/85 transition hover:border-white hover:bg-white/15"
                          aria-label="Next active nation"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        )}

      {/* Full-Screen 4-Column L-Bracket Nations & Powers Gallery (Exact Parity with Prehistoric & Ancient) */}
      {galleryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeEra.name} global powers and nations gallery`}
          className="fixed inset-0 z-50 flex flex-col bg-black/85 backdrop-blur-md"
        >
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-end justify-between gap-4 px-6 pt-8 pb-5">
            <div>
              <p className="font-mono text-[10px] tracking-[0.22em] text-sky-200/70 uppercase">
                MODERN EARTH · {formatModernYear(selectedYear)}
              </p>
              <h2
                className="mt-1 text-xl font-extrabold tracking-[0.14em] text-white uppercase sm:text-2xl"
                style={{ ...DOC_FONT, ...DOC_GLOW }}
              >
                {activeEra.name}
              </h2>
              <div className="mt-2 flex items-center gap-3">
                <span className="h-[1.5px] w-16 bg-sky-200/90 shadow-[0_0_8px_rgba(125,211,252,0.7)]" />
                <span className="font-mono text-[11px] tracking-[0.18em] text-sky-100/70 uppercase">
                  {String(filteredGalleryNations.length).padStart(2, "0")} /{" "}
                  {String(activeNations.length).padStart(2, "0")} NATIONS &
                  POWERS
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="search"
                value={gallerySearch}
                onChange={(e) => setGallerySearch(e.target.value)}
                placeholder="FILTER NATIONS..."
                aria-label="Filter active nations"
                className="w-48 border-b border-sky-200/35 bg-transparent px-1 py-1 font-mono text-[11px] tracking-[0.14em] text-white placeholder:text-slate-400/60 focus:border-sky-300 focus:outline-none sm:w-56"
              />
              <button
                type="button"
                onClick={() => setGalleryOpen(false)}
                className="border border-sky-200/35 bg-transparent px-3 py-1.5 font-mono text-[11px] font-semibold tracking-[0.16em] text-sky-50 uppercase transition-colors hover:border-sky-200 hover:text-white"
              >
                CLOSE [ESC]
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 pr-2 pb-10">
            <div className="mx-auto grid w-full max-w-6xl auto-rows-max grid-cols-1 gap-5 pr-2 sm:grid-cols-2 lg:grid-cols-4">
              {filteredGalleryNations.map((nation) => {
                const isCurrent = nation.id === activeNation?.id;
                return (
                  <button
                    key={nation.id}
                    type="button"
                    onClick={() => {
                      focusNation(nation);
                      setGalleryOpen(false);
                    }}
                    className="group relative flex flex-col bg-transparent p-2.5 text-left transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    {/* Crisp 1px ice-white corner L-brackets */}
                    <span
                      className={`pointer-events-none absolute top-0 left-0 h-3.5 w-3.5 border-t border-l transition-colors ${
                        isCurrent
                          ? "border-sky-200"
                          : "border-white/40 group-hover:border-sky-200"
                      }`}
                    />
                    <span
                      className={`pointer-events-none absolute top-0 right-0 h-3.5 w-3.5 border-t border-r transition-colors ${
                        isCurrent
                          ? "border-sky-200"
                          : "border-white/40 group-hover:border-sky-200"
                      }`}
                    />
                    <span
                      className={`pointer-events-none absolute bottom-0 left-0 h-3.5 w-3.5 border-b border-l transition-colors ${
                        isCurrent
                          ? "border-sky-200"
                          : "border-white/40 group-hover:border-sky-200"
                      }`}
                    />
                    <span
                      className={`pointer-events-none absolute right-0 bottom-0 h-3.5 w-3.5 border-r border-b transition-colors ${
                        isCurrent
                          ? "border-sky-200"
                          : "border-white/40 group-hover:border-sky-200"
                      }`}
                    />

                    {/* Clean 16:9 Verified Local Photo */}
                    <div className="relative aspect-video w-full overflow-hidden bg-slate-950/85">
                      {!failedImages[nation.id] && nation.image ? (
                        <img
                          src={nation.image}
                          alt={nation.name}
                          loading="lazy"
                          onError={() => markImageFailed(nation.id)}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-slate-900 to-black text-sky-200/45">
                          <Globe2 className="h-7 w-7 opacity-70" />
                          <span className="font-mono text-[9px] tracking-[0.2em] uppercase">
                            ORBITAL
                          </span>
                        </div>
                      )}
                      {isCurrent && (
                        <span
                          aria-hidden="true"
                          className="absolute top-2 right-2 h-2 w-2 rounded-full bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.95)]"
                        />
                      )}
                    </div>

                    <div className="mt-2.5 flex flex-col gap-0.5 px-0.5">
                      <h3
                        className="text-xs leading-snug font-bold tracking-[0.1em] text-white uppercase"
                        style={{ ...DOC_FONT, ...DOC_GLOW }}
                      >
                        {nation.name}
                      </h3>
                      <p className="mt-0.5 truncate font-mono text-[10px] tracking-[0.12em] text-sky-100/60 uppercase">
                        {nation.subtitle}
                      </p>
                      <p className="mt-1.5 font-mono text-[10px] tracking-[0.1em] text-slate-200/85 uppercase">
                        ACTIVE: {nation.activeLabel}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Chronometer & Aligned Era Readout + Controls (cleared cleanly above Cesium attribution) */}
      <div className="pointer-events-none fixed inset-x-4 bottom-8 z-30 flex flex-col">
        <div className="mb-3 flex items-end justify-between gap-4 px-1">
          <div className="max-w-[460px]">
            <p
              className="line-clamp-2 text-xs leading-relaxed text-slate-200/85"
              style={DOC_SUB_GLOW}
            >
              {activeEra.summary}
            </p>
            <div className="mt-1.5 flex items-baseline gap-3">
              <h1
                className="text-2xl font-bold tracking-[0.08em] text-white"
                style={{ ...DOC_FONT, ...DOC_GLOW }}
              >
                {formatModernYear(selectedYear)}
              </h1>
              <span
                className="font-mono text-[11px] tracking-[0.16em] text-sky-100/80 uppercase"
                style={DOC_SUB_GLOW}
              >
                {activeEra.name} · {activeNations.length} Featured Powers
              </span>
            </div>
          </div>

          {/* Play + Speed (1x/2x/4x) + Jump To Controls */}
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={handlePlayToggle}
              className="flex items-center gap-1.5 rounded-full border border-white/30 bg-black/55 px-3.5 py-1.5 font-mono text-[11px] tracking-widest text-white uppercase backdrop-blur-md transition hover:border-sky-200 hover:bg-white/15"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>Play</span>
                </>
              )}
            </button>

            <div
              role="group"
              aria-label="Timelapse playback speed"
              className="flex items-center overflow-hidden rounded-full border border-white/25 bg-black/55 p-0.5 font-mono text-[10px] backdrop-blur-md"
            >
              {[1, 2, 4].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setPlaybackSpeed(spd)}
                  className={`rounded-full px-2 py-1 tracking-wider transition ${
                    playbackSpeed === spd
                      ? "bg-sky-400/25 font-bold text-sky-100 shadow-[0_0_10px_rgba(56,189,248,0.3)]"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            <div ref={jumpMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setJumpMenuOpen((o) => !o)}
                className="flex items-center gap-1.5 rounded-full border border-white/30 bg-black/55 px-3.5 py-1.5 font-mono text-[11px] tracking-widest text-white uppercase backdrop-blur-md transition hover:border-sky-200 hover:bg-white/15"
              >
                <Compass className="h-3.5 w-3.5" />
                <span>Jump to...</span>
                <ChevronUp
                  className={`h-3.5 w-3.5 transition-transform ${
                    jumpMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {jumpMenuOpen && (
                <div className="absolute right-0 bottom-11 w-80 overflow-hidden rounded-xl border border-white/20 bg-slate-950/92 p-1.5 shadow-2xl backdrop-blur-xl">
                  <div className="px-2.5 py-1.5 font-mono text-[10px] tracking-[0.2em] text-sky-200/60 uppercase">
                    HISTORICAL BENCHMARKS (1500 – 2026 CE)
                  </div>
                  <div className="max-h-72 space-y-0.5 overflow-y-auto pr-2">
                    {MODERN_JUMP_STOPS.map((stop) => (
                      <button
                        key={stop.year}
                        type="button"
                        onClick={() => handleJumpToStop(stop)}
                        className="flex w-full flex-col rounded-lg px-2.5 py-2 text-left transition hover:bg-white/10"
                      >
                        <span className="font-mono text-xs font-semibold text-white">
                          {stop.label}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {stop.note}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Subtle Single-Line Live Historical Conquest / Shift Ticker During PLAY */}
        {isPlaying && activeTicker && (
          <div className="mb-1.5 flex justify-center">
            <div className="flex items-center gap-2 rounded-full border border-sky-200/25 bg-slate-950/65 px-3.5 py-1 backdrop-blur-md">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.95)]" />
              <span
                key={activeTicker.year}
                className="font-mono text-[10px] font-semibold tracking-[0.2em] text-sky-50 uppercase"
                style={DOC_SUB_GLOW}
              >
                {activeTicker.headline}
              </span>
            </div>
          </div>
        )}

        {/* Minimal Ice-Cyan Turning-Point Flares Above Track */}
        <div className="relative h-6 w-full">
          {MODERN_TURNING_POINTS.map((tp) => {
            const pct = modernYearToPercent(tp.year);
            const isNear = Math.abs(selectedYear - tp.year) <= 8;
            return (
              <button
                key={tp.id}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setSelectedYear(tp.year);
                }}
                style={{ left: `${pct}%` }}
                className="group pointer-events-auto absolute bottom-0 flex -translate-x-1/2 flex-col items-center focus:outline-none"
                title={tp.label}
              >
                <span
                  className="pointer-events-none absolute -top-7 whitespace-nowrap font-mono text-[10px] tracking-wider text-sky-100 opacity-0 transition-opacity group-hover:opacity-100"
                  style={DOC_SUB_GLOW}
                >
                  {tp.label}
                </span>
                <span
                  className={`h-2 w-2 rotate-45 border border-sky-100 transition-transform group-hover:scale-125 ${
                    isNear
                      ? "bg-sky-300 shadow-[0_0_12px_rgba(56,189,248,0.95)]"
                      : "bg-sky-400/75 shadow-[0_0_8px_rgba(56,189,248,0.55)]"
                  }`}
                />
                <span className="h-3.5 w-px bg-gradient-to-b from-sky-300/90 to-transparent" />
              </button>
            );
          })}
        </div>

        {/* Translucent Orbital-Glass Chronometer Strip */}
        <div className="pointer-events-auto relative rounded-xl border border-white/15 bg-slate-950/55 px-2 pt-2 pb-1.5 backdrop-blur-md">
          <div
            ref={trackRef}
            onPointerDown={(event) => {
              setIsPlaying(false);
              setIsDraggingBar(true);
              scrubFromClientX(event.clientX);
            }}
            className="relative flex h-8 w-full cursor-ew-resize overflow-hidden rounded-md border border-white/15"
          >
            {MODERN_ERAS.map((era) => {
              const widthPct = era.visualEndPct - era.visualStartPct;
              const isActive = era.id === activeEra.id;
              return (
                <div
                  key={era.id}
                  style={{
                    width: `${widthPct}%`,
                    backgroundColor: isActive ? era.glassActive : era.glassFill,
                    boxShadow: isActive
                      ? `inset 0 1px 0 rgba(255,255,255,0.45), 0 0 18px ${era.accent}55`
                      : "inset 0 1px 0 rgba(255,255,255,0.16)",
                  }}
                  className="relative flex items-center justify-center border-r border-white/20 px-1 transition-colors last:border-r-0"
                >
                  <span
                    className={`whitespace-nowrap font-mono text-[10px] tracking-wide uppercase ${
                      isActive
                        ? "font-bold text-white"
                        : "font-medium text-white/85"
                    }`}
                    style={DOC_SUB_GLOW}
                  >
                    {era.shortLabel}
                  </span>
                </div>
              );
            })}

            {/* Unified Glowing Ice-White Playhead */}
            <div
              style={{ left: `${playheadPct}%` }}
              className="pointer-events-none absolute inset-y-0 z-10 -translate-x-1/2"
            >
              <div className="h-full w-[2px] bg-white shadow-[0_0_12px_rgba(224,242,254,0.95),0_0_22px_rgba(56,189,248,0.8)]" />
            </div>
          </div>

          {/* Scientific Micro-Tick Ruler */}
          <div className="relative mt-1.5 h-4 w-full">
            {MODERN_RULER_TICKS.map((tick) => {
              const pct = modernYearToPercent(tick.year);
              const alignClass =
                pct <= 2
                  ? "translate-x-0"
                  : pct >= 98
                    ? "-translate-x-full"
                    : "-translate-x-1/2";
              return (
                <div
                  key={tick.year}
                  style={{ left: `${pct}%` }}
                  className={`absolute top-0 flex flex-col items-center ${alignClass}`}
                >
                  <span className="h-1 w-px bg-white/35" />
                  <span className="mt-0.5 whitespace-nowrap font-mono text-[9px] tracking-wider text-white/55">
                    {tick.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default ModernPage;
