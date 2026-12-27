import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Flame,
  Landmark,
  LayoutGrid,
  Pause,
  Play,
  Route,
  Sparkles,
  X,
} from "lucide-react";
import GlobeCanvas from "../features/globe/GlobeCanvas";
import {
  ANCIENT_ERAS,
  ANCIENT_JUMP_STOPS,
  ANCIENT_MAX_YEAR,
  ANCIENT_MIN_YEAR,
  ANCIENT_RULER_TICKS,
  ANCIENT_TURNING_POINTS,
  DEFAULT_ANCIENT_HEIGHT,
  formatAncientYear,
  getAncientEraForYear,
  percentToYear,
  yearToPercent,
} from "../data/ancient/ancientTimeline";
import {
  ANCIENT_CIVILIZATIONS,
  getActiveCivilizationsForYear,
} from "../data/ancient/ancientCivilizations";
import { getBorderSnapshotForYear } from "../data/ancient/ancientGeoJsonBorders";
import { getActiveTradeRoutesForYear } from "../data/ancient/ancientTradeRoutes";
import {
  getActiveCitiesForYear,
  getActiveMonumentsForYear,
} from "../data/ancient/ancientCities";
import { getActiveEventsForYear } from "../data/ancient/ancientEvents";

const DOC_FONT = {
  fontFamily: '"Orbitron", system-ui, -apple-system, sans-serif',
};

const DOC_GLOW = {
  textShadow:
    "0 0 18px rgba(232, 214, 179, 0.48), 0 0 4px rgba(255, 248, 232, 0.78)",
};

const DOC_SUB_GLOW = {
  textShadow: "0 0 10px rgba(232, 214, 179, 0.3), 0 1px 3px rgba(0, 0, 0, 0.92)",
};

function HairlineBrackets({ size = "w-3 h-3" }) {
  return (
    <>
      <span
        className={`pointer-events-none absolute -top-1 -left-1 ${size} border-t border-l border-[#e8d6b3]/85`}
      />
      <span
        className={`pointer-events-none absolute -top-1 -right-1 ${size} border-t border-r border-[#e8d6b3]/85`}
      />
      <span
        className={`pointer-events-none absolute -bottom-1 -left-1 ${size} border-b border-l border-[#e8d6b3]/85`}
      />
      <span
        className={`pointer-events-none absolute -bottom-1 -right-1 ${size} border-b border-r border-[#e8d6b3]/85`}
      />
    </>
  );
}

function AncientPage() {
  // Start at 2500 BCE (Early Bronze Age: Egypt, Indus Valley, Sumer & Minoan Crete simultaneously)
  const [selectedYear, setSelectedYear] = useState(-2500);
  const [isPlaying, setIsPlaying] = useState(false);

  // Layer toggles
  const [showAxis, setShowAxis] = useState(false);
  const [showCivilizations, setShowCivilizations] = useState(true);
  const [showTradeRoutes, setShowTradeRoutes] = useState(true);
  const [showCities, setShowCities] = useState(true);
  const [showEvents, setShowEvents] = useState(true);

  // Active selections
  const [selectedCivId, setSelectedCivId] = useState(null);
  const [selectedPolity, setSelectedPolity] = useState(null);
  const [matchedBorderCivIds, setMatchedBorderCivIds] = useState(() => new Set());
  const [selectedTradeRouteId, setSelectedTradeRouteId] = useState(null);
  const [selectedCityId, setSelectedCityId] = useState(null);
  const [selectedMonumentId, setSelectedMonumentId] = useState(null);
  const [selectedEventId, setSelectedEventId] = useState(null);
  const [flyToTarget, setFlyToTarget] = useState({
    lat: 27,
    lng: 52,
    altitude: DEFAULT_ANCIENT_HEIGHT,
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
    () => getAncientEraForYear(selectedYear),
    [selectedYear]
  );

  const activeCivs = useMemo(
    () => getActiveCivilizationsForYear(selectedYear),
    [selectedYear]
  );

  const borderSnapshot = useMemo(
    () => getBorderSnapshotForYear(selectedYear),
    [selectedYear]
  );

  const activeTradeRoutes = useMemo(
    () => getActiveTradeRoutesForYear(selectedYear),
    [selectedYear]
  );

  const activeCities = useMemo(
    () => getActiveCitiesForYear(selectedYear),
    [selectedYear]
  );

  const activeMonuments = useMemo(
    () => getActiveMonumentsForYear(selectedYear),
    [selectedYear]
  );

  const activeEvents = useMemo(
    () => getActiveEventsForYear(selectedYear),
    [selectedYear]
  );

  // Resolve current featured civilization cleanly within activeCivs
  const activeCivIndex = useMemo(() => {
    if (activeCivs.length === 0) return -1;
    const idx = activeCivs.findIndex((c) => c.id === selectedCivId);
    return idx >= 0 ? idx : 0;
  }, [activeCivs, selectedCivId]);

  const activeCiv =
    activeCivIndex >= 0 ? activeCivs[activeCivIndex] : null;

  const activeTradeRoute = useMemo(
    () =>
      activeTradeRoutes.find((r) => r.id === selectedTradeRouteId) || null,
    [activeTradeRoutes, selectedTradeRouteId]
  );

  const activeCity = useMemo(
    () => activeCities.find((c) => c.id === selectedCityId) || null,
    [activeCities, selectedCityId]
  );

  const activeMonument = useMemo(
    () => activeMonuments.find((m) => m.id === selectedMonumentId) || null,
    [activeMonuments, selectedMonumentId]
  );

  const activeEvent = useMemo(
    () => activeEvents.find((e) => e.id === selectedEventId) || null,
    [activeEvents, selectedEventId]
  );

  // Filtered list for the full-screen MORE gallery
  const filteredGalleryCivs = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    if (!q) return activeCivs;
    return activeCivs.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q) ||
        c.capital.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q)
    );
  }, [activeCivs, gallerySearch]);

  // Combined globe markers: Cities & Wonders + Wars & Calamities + subtle heartland points for civilizations without a snapshot polygon
  const globeMarkers = useMemo(() => {
    const list = [];
    if (showCivilizations) {
      for (const civ of activeCivs) {
        if (matchedBorderCivIds.has(civ.id) || !civ.center) continue;
        list.push({
          id: `heartland-${civ.id}`,
          civId: civ.id,
          civ,
          title: civ.name,
          lat: civ.center.lat,
          lng: civ.center.lng,
          color: civ.color,
          category: "ancient-heartland",
        });
      }
    }
    if (showCities) {
      for (const city of activeCities) {
        list.push({
          ...city,
          title: city.name,
          category: "ancient-city",
        });
      }
      for (const monument of activeMonuments) {
        list.push({
          ...monument,
          title: monument.name,
          category: "ancient-monument",
        });
      }
    }
    if (showEvents) {
      for (const evt of activeEvents) {
        list.push({
          ...evt,
          category: evt.kind === "war" ? "ancient-war" : "ancient-calamity",
        });
      }
    }
    return list;
  }, [
    showCivilizations,
    activeCivs,
    matchedBorderCivIds,
    showCities,
    activeCities,
    activeMonuments,
    showEvents,
    activeEvents,
  ]);

  // Smooth timeline playback (4000 BCE -> 500 CE)
  useEffect(() => {
    if (!isPlaying) return undefined;

    let rafId = null;
    let lastTime = performance.now();
    const YEARS_PER_SECOND = 115;

    const tick = (now) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      setSelectedYear((prev) => {
        const next = prev + YEARS_PER_SECOND * dt;
        if (next >= ANCIENT_MAX_YEAR) {
          setIsPlaying(false);
          return ANCIENT_MAX_YEAR;
        }
        return next;
      });

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying]);

  // Close Jump-to menu on outside click or Escape
  useEffect(() => {
    if (!jumpMenuOpen) return undefined;

    const handlePointerDown = (event) => {
      if (
        jumpMenuRef.current &&
        !jumpMenuRef.current.contains(event.target)
      ) {
        setJumpMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setJumpMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [jumpMenuOpen]);

  // Close full-screen gallery on Escape
  useEffect(() => {
    if (!galleryOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setGalleryOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [galleryOpen]);

  const scrubFromClientX = useCallback((clientX) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    const nextYear = percentToYear(pct);
    setSelectedYear(nextYear);
  }, []);

  useEffect(() => {
    if (!isDraggingBar) return undefined;

    const handlePointerMove = (event) => {
      scrubFromClientX(event.clientX);
    };
    const handlePointerUp = () => {
      setIsDraggingBar(false);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [isDraggingBar, scrubFromClientX]);

  const focusCivilization = useCallback((civ) => {
    if (!civ) return;
    setSelectedCivId(civ.id);
    setSelectedPolity(null);
    setSelectedTradeRouteId(null);
    setSelectedCityId(null);
    setSelectedMonumentId(null);
    setSelectedEventId(null);
    setShowCivilizations(true);
    if (civ.center) {
      setFlyToTarget({
        lat: civ.center.lat,
        lng: civ.center.lng,
        altitude: 9500000,
      });
    }
  }, []);

  const handlePrevCiv = useCallback(() => {
    if (activeCivs.length === 0) return;
    const prevIdx =
      (activeCivIndex - 1 + activeCivs.length) % activeCivs.length;
    focusCivilization(activeCivs[prevIdx]);
  }, [activeCivs, activeCivIndex, focusCivilization]);

  const handleNextCiv = useCallback(() => {
    if (activeCivs.length === 0) return;
    const nextIdx = (activeCivIndex + 1) % activeCivs.length;
    focusCivilization(activeCivs[nextIdx]);
  }, [activeCivs, activeCivIndex, focusCivilization]);

  const handleTradePartnerClick = useCallback(
    (partnerId) => {
      const match = activeCivs.find((c) => c.id === partnerId);
      if (match) {
        focusCivilization(match);
      }
    },
    [activeCivs, focusCivilization]
  );

  const handleTerritorySelect = useCallback(
    (payload) => {
      if (!payload) return;
      if (payload.civ) {
        focusCivilization(payload.civ);
        return;
      }
      if (payload.polityName) {
        setSelectedPolity({
          name: payload.polityName,
          subjectTo: payload.subjectTo || null,
          color: payload.baseHex || "#94a3b8",
        });
        setSelectedTradeRouteId(null);
        setSelectedCityId(null);
        setSelectedMonumentId(null);
        setSelectedEventId(null);
      }
    },
    [focusCivilization]
  );

  const handleTradeRouteSelect = useCallback((route) => {
    if (!route) return;
    setSelectedTradeRouteId(route.id);
    setSelectedPolity(null);
    setSelectedCityId(null);
    setSelectedMonumentId(null);
    setSelectedEventId(null);
    const mid = route.waypoints[Math.floor(route.waypoints.length / 2)];
    if (mid) {
      setFlyToTarget({ lat: mid[1], lng: mid[0], altitude: 10500000 });
    }
  }, []);

  const handleMarkerSelect = useCallback(
    (marker) => {
      if (!marker) return;
      setSelectedTradeRouteId(null);
      setSelectedPolity(null);
      if (marker.category === "ancient-heartland" && marker.civ) {
        focusCivilization(marker.civ);
        return;
      }
      if (marker.category === "ancient-monument") {
        setSelectedMonumentId(marker.id);
        setSelectedCityId(null);
        setSelectedEventId(null);
        setFlyToTarget({ lat: marker.lat, lng: marker.lng, altitude: 6200000 });
        return;
      }
      if (marker.category === "ancient-city") {
        setSelectedCityId(marker.id);
        setSelectedMonumentId(null);
        setSelectedEventId(null);
        setFlyToTarget({ lat: marker.lat, lng: marker.lng, altitude: 6800000 });
        return;
      }
      if (
        marker.category === "ancient-war" ||
        marker.category === "ancient-calamity"
      ) {
        setSelectedEventId(marker.id);
        setSelectedCityId(null);
        setSelectedMonumentId(null);
        setFlyToTarget({ lat: marker.lat, lng: marker.lng, altitude: 8200000 });
      }
    },
    [focusCivilization]
  );

  const handleJumpToStop = useCallback((stop) => {
    setIsPlaying(false);
    setSelectedYear(stop.year);
    setSelectedPolity(null);
    setSelectedTradeRouteId(null);
    setSelectedCityId(null);
    setSelectedMonumentId(null);
    setSelectedEventId(null);
    setJumpMenuOpen(false);
    if (stop.view) {
      setFlyToTarget({
        lat: stop.view.lat,
        lng: stop.view.lng,
        altitude: DEFAULT_ANCIENT_HEIGHT,
      });
    }
  }, []);

  const handlePlayToggle = useCallback(() => {
    setIsPlaying((prev) => {
      if (!prev && selectedYear >= ANCIENT_MAX_YEAR - 10) {
        setSelectedYear(ANCIENT_MIN_YEAR);
      }
      return !prev;
    });
  }, [selectedYear]);

  const markImageFailed = useCallback((id) => {
    setFailedImages((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }, []);

  const playheadPct = yearToPercent(selectedYear);
  const featuredThumbs = activeCivs.slice(0, 3);
  const extraCount = Math.max(0, activeCivs.length - 3);
  const topLeftOffset = "left-6";

  return (
    <div className="relative h-full w-full overflow-hidden bg-black text-slate-100 select-none">
      {/* Full-Bleed Cesium 3D Globe (Modern Esri dimmed for glowing organic GeoJSON borders) */}
      <GlobeCanvas
        globeStyle="ancient-satellite"
        defaultAltitude={DEFAULT_ANCIENT_HEIGHT}
        showPolarAxis={showAxis}
        isPlaying={isPlaying}
        ancientBordersUrl={showCivilizations ? borderSnapshot.url : null}
        ancientActiveCivs={activeCivs}
        ancientAllCivs={ANCIENT_CIVILIZATIONS}
        selectedTerritoryId={selectedPolity ? null : selectedCivId}
        onTerritorySelect={handleTerritorySelect}
        onBordersMatchedIds={setMatchedBorderCivIds}
        ancientTradeRoutes={showTradeRoutes ? activeTradeRoutes : null}
        selectedTradeRouteId={selectedTradeRouteId}
        onTradeRouteSelect={handleTradeRouteSelect}
        markers={globeMarkers}
        selectedMarkerId={
          selectedMonumentId ||
          selectedCityId ||
          selectedEventId ||
          (selectedCivId ? `heartland-${selectedCivId}` : null)
        }
        onMarkerSelect={handleMarkerSelect}
        flyToTarget={flyToTarget}
        className="h-full w-full"
      />

      {/* Top-Right Layer Toggles (Antique Parchment-Gold & Obsidian HUD) */}
      <div className="pointer-events-none fixed top-4 right-5 z-30 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => setShowAxis((prev) => !prev)}
          title="Toggle North–South Polar Axis and Equator"
          className={`pointer-events-auto flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium tracking-wider uppercase backdrop-blur-md transition ${
            showAxis
              ? "border-[#e8d6b3]/55 bg-[#c9a96e]/20 text-[#f5ebd4] shadow-[0_0_14px_rgba(201,169,110,0.2)]"
              : "border-[#e8d6b3]/15 bg-black/50 text-[#e8d6b3]/60 hover:border-[#e8d6b3]/35 hover:text-[#f5ebd4]"
          }`}
        >
          <Compass className="h-3.5 w-3.5 text-[#d8b36a]" />
          <span>Axis</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowCivilizations((v) => !v);
            if (showCivilizations) {
              setSelectedTradeRouteId(null);
            }
          }}
          className={`pointer-events-auto flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium tracking-wider uppercase backdrop-blur-md transition ${
            showCivilizations
              ? "border-[#e8d6b3]/55 bg-[#e8d6b3]/14 text-[#fbf5e6] shadow-[0_0_14px_rgba(232,214,179,0.18)]"
              : "border-[#e8d6b3]/15 bg-black/50 text-[#e8d6b3]/60 hover:border-[#e8d6b3]/35 hover:text-[#f5ebd4]"
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 text-[#e6c88a]" />
          <span>Civilizations ({activeCivs.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowTradeRoutes((v) => !v);
            if (showTradeRoutes) setSelectedTradeRouteId(null);
          }}
          className={`pointer-events-auto flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium tracking-wider uppercase backdrop-blur-md transition ${
            showTradeRoutes
              ? "border-[#d8b36a]/55 bg-[#c9a96e]/18 text-[#f7e8c4] shadow-[0_0_14px_rgba(216,179,106,0.2)]"
              : "border-[#e8d6b3]/15 bg-black/50 text-[#e8d6b3]/60 hover:border-[#e8d6b3]/35 hover:text-[#f5ebd4]"
          }`}
        >
          <Route className="h-3.5 w-3.5 text-[#d8b36a]" />
          <span>Trade Routes ({activeTradeRoutes.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowCities((v) => !v);
            if (showCities) {
              setSelectedCityId(null);
              setSelectedMonumentId(null);
            }
          }}
          className={`pointer-events-auto flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium tracking-wider uppercase backdrop-blur-md transition ${
            showCities
              ? "border-[#8faea8]/55 bg-[#5e8271]/22 text-[#e6f0ec] shadow-[0_0_14px_rgba(143,174,168,0.18)]"
              : "border-[#e8d6b3]/15 bg-black/50 text-[#e8d6b3]/60 hover:border-[#e8d6b3]/35 hover:text-[#f5ebd4]"
          }`}
        >
          <Landmark className="h-3.5 w-3.5 text-[#e6c88a]" />
          <span>
            Cities & Wonders ({activeCities.length + activeMonuments.length})
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowEvents((v) => !v);
            if (showEvents) setSelectedEventId(null);
          }}
          className={`pointer-events-auto flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium tracking-wider uppercase backdrop-blur-md transition ${
            showEvents
              ? "border-[#a63a3a]/65 bg-[#8c3232]/25 text-[#f2d6d2] shadow-[0_0_14px_rgba(166,58,58,0.22)]"
              : "border-[#e8d6b3]/15 bg-black/50 text-[#e8d6b3]/60 hover:border-[#e8d6b3]/35 hover:text-[#f5ebd4]"
          }`}
        >
          <Flame className="h-3.5 w-3.5 text-[#d1786a]" />
          <span>Wars & Calamities ({activeEvents.length})</span>
        </button>
      </div>

      {/* Top-Left Simultaneous "Active Now" Civilization Visual Showcase */}
      {showCivilizations && activeCiv && !galleryOpen && (
        <div
          className={`pointer-events-auto fixed top-16 ${topLeftOffset} z-20 flex w-[232px] flex-col gap-2.5 transition-all duration-300`}
        >
          <div className="flex items-center justify-between px-0.5 font-mono text-[10px] tracking-[0.2em] text-white/75 uppercase">
            <span style={DOC_SUB_GLOW}>ACTIVE NOW</span>
            <span className="text-white/55">
              {formatAncientYear(selectedYear)}
            </span>
          </div>

          {/* Hero Monument/Artifact Frame */}
          <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-950/70">
            <HairlineBrackets size="w-3 h-3" />
            {!failedImages[activeCiv.id] && activeCiv.image ? (
              <img
                src={activeCiv.image}
                alt={activeCiv.name}
                onError={() => markImageFailed(activeCiv.id)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-slate-950/90 text-white/50">
                <Landmark className="h-7 w-7 opacity-60" />
                <span className="font-mono text-[10px] tracking-widest uppercase">
                  {activeCiv.name}
                </span>
              </div>
            )}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent px-2.5 pt-6 pb-1.5">
              <p
                className="truncate text-[11px] font-semibold tracking-wider text-white uppercase"
                style={DOC_FONT}
              >
                {activeCiv.name}
              </p>
            </div>
          </div>

          {/* 3 Featured Civilization Thumbnails + 4th MORE Tile */}
          <div className="grid grid-cols-4 gap-1.5">
            {featuredThumbs.map((civ) => {
              const isCurrent = civ.id === activeCiv.id;
              return (
                <button
                  key={civ.id}
                  type="button"
                  onClick={() => focusCivilization(civ)}
                  title={civ.name}
                  className={`group relative aspect-square overflow-hidden bg-slate-950/70 transition ${
                    isCurrent
                      ? "ring-1 ring-white shadow-[0_0_12px_rgba(255,255,255,0.45)]"
                      : "opacity-75 hover:opacity-100 ring-1 ring-white/20"
                  }`}
                >
                  {!failedImages[civ.id] && civ.image ? (
                    <img
                      src={civ.image}
                      alt={civ.name}
                      onError={() => markImageFailed(civ.id)}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-white/50">
                      <Landmark className="h-4 w-4" />
                    </div>
                  )}
                </button>
              );
            })}

            {/* 4th MORE Tile */}
            <button
              type="button"
              onClick={() => {
                setGallerySearch("");
                setGalleryOpen(true);
              }}
              className="relative flex aspect-square flex-col items-center justify-center gap-0.5 bg-black/50 text-white/90 transition hover:bg-white/10"
              title="View all active civilizations"
            >
              <HairlineBrackets size="w-2 h-2" />
              <LayoutGrid className="h-3.5 w-3.5 text-white/85" />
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

      {/* Right Side — Frameless Glowing Ice-White Documentary Readout (safe band above Play / Jump To & below top-right pills) */}
      {!galleryOpen &&
        (activeTradeRoute ||
          activeMonument ||
          activeCity ||
          activeEvent ||
          selectedPolity ||
          (showCivilizations && activeCiv)) && (
          <div className="pointer-events-none fixed top-16 right-6 bottom-48 z-20 flex w-[352px] items-center p-1.5">
            <div className="pointer-events-auto relative flex max-h-full w-full flex-col">
              <HairlineBrackets size="w-3.5 h-3.5" />
              <div className="max-h-full overflow-y-auto px-3 py-2.5 pr-3.5">
          {/* 1. Active Trade Route Readout */}
          {activeTradeRoute ? (
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="font-mono text-[10px] tracking-[0.22em] text-amber-200/90 uppercase">
                  TRADE CORRIDOR
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedTradeRouteId(null)}
                  className="text-white/65 transition hover:text-white"
                  aria-label="Close trade route readout"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <h2
                className="text-base font-bold tracking-[0.12em] text-white uppercase"
                style={{ ...DOC_FONT, ...DOC_GLOW }}
              >
                {activeTradeRoute.name}
              </h2>
              <div className="mt-3 space-y-1.5 font-mono text-[11px] leading-snug text-white/90">
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">ACTIVE: </span>
                  {activeTradeRoute.activeLabel}
                </p>
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">ENDPOINTS: </span>
                  {activeTradeRoute.endpoints}
                </p>
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">GOODS: </span>
                  {activeTradeRoute.goods}
                </p>
              </div>
              <p
                className="mt-3 text-xs leading-relaxed text-slate-200/90"
                style={DOC_SUB_GLOW}
              >
                {activeTradeRoute.summary}
              </p>
              {activeTradeRoute.linkedCivIds?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {activeTradeRoute.linkedCivIds.map((cid) => {
                    const civ = activeCivs.find((c) => c.id === cid);
                    if (!civ) return null;
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => focusCivilization(civ)}
                        className="border border-white/30 bg-black/40 px-2 py-0.5 font-mono text-[10px] tracking-wider text-white/90 uppercase transition hover:border-white hover:bg-white/15"
                      >
                        {civ.name.split(" · ")[0]}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : activeMonument ? (
            /* 1b. Active Monument / Wonder / Landmark Readout */
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="font-mono text-[10px] tracking-[0.22em] text-amber-200/95 uppercase">
                  LANDMARK · {activeMonument.type}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedMonumentId(null)}
                  className="text-white/65 transition hover:text-white"
                  aria-label="Close monument readout"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <h2
                className="text-base font-bold tracking-[0.12em] text-white uppercase"
                style={{ ...DOC_FONT, ...DOC_GLOW }}
              >
                {activeMonument.name}
              </h2>
              <div className="mt-3 space-y-1.5 font-mono text-[11px] leading-snug text-white/90">
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">BUILT / DATE: </span>
                  {activeMonument.builtDate}
                </p>
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">LOCATION: </span>
                  {activeMonument.location}
                </p>
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">CIVILIZATION: </span>
                  {activeMonument.civilization}
                </p>
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">TYPE: </span>
                  {activeMonument.type}
                </p>
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">SCALE: </span>
                  {activeMonument.scale}
                </p>
              </div>
              <p
                className="mt-3 text-xs leading-relaxed text-slate-200/90"
                style={DOC_SUB_GLOW}
              >
                {activeMonument.significance}
              </p>
              {(() => {
                const parentCiv = activeCivs.find(
                  (c) => c.id === activeMonument.civId
                );
                if (!parentCiv) return null;
                return (
                  <button
                    type="button"
                    onClick={() => focusCivilization(parentCiv)}
                    className="mt-3 border border-white/35 bg-black/40 px-2.5 py-1 font-mono text-[10px] tracking-widest text-white uppercase transition hover:border-white hover:bg-white/15"
                  >
                    OPEN DOSSIER · {parentCiv.name.split(" · ")[0]}
                  </button>
                );
              })()}
            </div>
          ) : activeCity ? (
            /* 2. Active City & Wonder Readout */
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="font-mono text-[10px] tracking-[0.22em] text-sky-200/90 uppercase">
                  ANCIENT CITY & WONDER
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedCityId(null)}
                  className="text-white/65 transition hover:text-white"
                  aria-label="Close city readout"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <h2
                className="text-base font-bold tracking-[0.12em] text-white uppercase"
                style={{ ...DOC_FONT, ...DOC_GLOW }}
              >
                {activeCity.name}
              </h2>
              <div className="mt-3 space-y-1.5 font-mono text-[11px] leading-snug text-white/90">
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">LOCATION: </span>
                  {activeCity.modernLocation}
                </p>
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">LANDMARK: </span>
                  {activeCity.wonder}
                </p>
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">PEAK POP: </span>
                  {activeCity.peakPop}
                </p>
              </div>
              <p
                className="mt-3 text-xs leading-relaxed text-slate-200/90"
                style={DOC_SUB_GLOW}
              >
                {activeCity.summary}
              </p>
              {(() => {
                const parentCiv = activeCivs.find(
                  (c) => c.id === activeCity.civId
                );
                if (!parentCiv) return null;
                return (
                  <button
                    type="button"
                    onClick={() => focusCivilization(parentCiv)}
                    className="mt-3 border border-white/35 bg-black/40 px-2.5 py-1 font-mono text-[10px] tracking-widest text-white uppercase transition hover:border-white hover:bg-white/15"
                  >
                    OPEN DOSSIER · {parentCiv.name.split(" · ")[0]}
                  </button>
                );
              })()}
            </div>
          ) : activeEvent ? (
            /* 2b. Active War or Natural Calamity Readout */
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span
                  className={`font-mono text-[10px] tracking-[0.22em] uppercase ${
                    activeEvent.kind === "war"
                      ? "text-rose-300/95"
                      : "text-orange-300/95"
                  }`}
                >
                  {activeEvent.kind === "war" ? "WAR / COLLAPSE" : "NATURAL CALAMITY"} · {activeEvent.type}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedEventId(null)}
                  className="text-white/65 transition hover:text-white"
                  aria-label="Close event readout"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <h2
                className="text-base font-bold tracking-[0.12em] text-white uppercase"
                style={{ ...DOC_FONT, ...DOC_GLOW }}
              >
                {activeEvent.title}
              </h2>
              <div className="mt-3 space-y-1.5 font-mono text-[11px] leading-snug text-white/90">
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">YEAR(S): </span>
                  {activeEvent.yearLabel}
                </p>
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">TYPE: </span>
                  {activeEvent.type}
                </p>
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">REGION: </span>
                  {activeEvent.region}
                </p>
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">IMPACT: </span>
                  {activeEvent.impact}
                </p>
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">OUTCOME: </span>
                  {activeEvent.outcome}
                </p>
              </div>
            </div>
          ) : selectedPolity ? (
            /* 2c. Regional Historical Polity from GeoJSON Basemap */
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="font-mono text-[10px] tracking-[0.22em] text-white/70 uppercase">
                  HISTORICAL POLITY · {borderSnapshot.label}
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
                className="text-base font-bold tracking-[0.12em] text-white uppercase"
                style={{ ...DOC_FONT, ...DOC_GLOW }}
              >
                {selectedPolity.name}
              </h2>
              <div className="mt-3 space-y-1.5 font-mono text-[11px] leading-snug text-white/90">
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">SNAPSHOT: </span>
                  {borderSnapshot.label} HISTORICAL BORDERS
                </p>
                {selectedPolity.subjectTo &&
                  selectedPolity.subjectTo !== selectedPolity.name && (
                    <p style={DOC_SUB_GLOW}>
                      <span className="text-white/55">SPHERE / REALM: </span>
                      {selectedPolity.subjectTo}
                    </p>
                  )}
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">ERA: </span>
                  {activeEra.name.toUpperCase()} ({activeEra.rangeLabel})
                </p>
              </div>
            </div>
          ) : showCivilizations && activeCiv ? (
            /* 3. Active Civilization Frameless Documentary Dossier */
            <div>
              <div className="mb-1 flex items-center justify-between font-mono text-[10px] tracking-[0.2em] text-white/65 uppercase">
                <span style={DOC_SUB_GLOW}>{activeCiv.subtitle}</span>
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: activeCiv.color,
                    boxShadow: `0 0 10px ${activeCiv.color}`,
                  }}
                />
              </div>

              <h2
                className="text-lg font-bold tracking-[0.11em] text-white uppercase"
                style={{ ...DOC_FONT, ...DOC_GLOW }}
              >
                {activeCiv.name}
              </h2>

              <div className="mt-3 space-y-1.5 font-mono text-[11px] leading-snug text-white/95">
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">ACTIVE: </span>
                  {activeCiv.activeLabel}
                </p>
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">CAPITAL / CORE: </span>
                  {activeCiv.capital}
                </p>
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">PEAK POP: </span>
                  {activeCiv.peakPop}
                </p>
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">WRITING / SYSTEM: </span>
                  {activeCiv.writingSystem}
                </p>

                {activeCiv.tradingWith?.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    <span className="text-white/55">TRADING WITH: </span>
                    {activeCiv.tradingWith.map((partner) => {
                      const isLiveNow = activeCivs.some(
                        (c) => c.id === partner.id
                      );
                      return (
                        <button
                          key={partner.id}
                          type="button"
                          disabled={!isLiveNow}
                          onClick={() => handleTradePartnerClick(partner.id)}
                          className={`border px-1.5 py-0.5 text-[10px] tracking-wider uppercase transition ${
                            isLiveNow
                              ? "border-amber-300/45 bg-amber-400/10 text-amber-100 hover:border-amber-200 hover:bg-amber-400/25"
                              : "cursor-default border-white/15 text-white/45"
                          }`}
                        >
                          {partner.name}
                        </button>
                      );
                    })}
                  </div>
                )}

                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">ACHIEVEMENTS: </span>
                  {activeCiv.achievements}
                </p>
                <p style={DOC_SUB_GLOW}>
                  <span className="text-white/55">FATE: </span>
                  {activeCiv.fate}
                </p>
              </div>

              <p
                className="mt-3 text-xs leading-relaxed text-slate-200/90"
                style={DOC_SUB_GLOW}
              >
                {activeCiv.summary}
              </p>

              {/* Pager 01 / 0N */}
              <div className="mt-3.5 flex items-center justify-between border-t border-white/15 pt-2.5 font-mono text-[11px] tracking-[0.18em] text-white/80">
                <span style={DOC_SUB_GLOW}>
                  {String(activeCivIndex + 1).padStart(2, "0")} /{" "}
                  {String(activeCivs.length).padStart(2, "0")}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handlePrevCiv}
                    className="flex h-6 w-6 items-center justify-center border border-white/25 bg-black/40 text-white/85 transition hover:border-white hover:bg-white/15"
                    aria-label="Previous active civilization"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextCiv}
                    className="flex h-6 w-6 items-center justify-center border border-white/25 bg-black/40 text-white/85 transition hover:border-white hover:bg-white/15"
                    aria-label="Next active civilization"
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

      {/* Full-Screen Translucent Simultaneous Civilizations Gallery (MORE — Parity with Prehistoric Life Gallery) */}
      {galleryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeEra.name} simultaneous civilizations gallery`}
          className="fixed inset-0 z-50 flex flex-col bg-black/85 backdrop-blur-md"
        >
          {/* Header + Minimalist Hairline Search Filter */}
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-end justify-between gap-4 px-6 pt-8 pb-5">
            <div>
              <p className="font-mono text-[10px] tracking-[0.22em] text-[#e8d6b3]/60 uppercase">
                SIMULTANEOUS CIVILIZATIONS · {formatAncientYear(selectedYear)}
              </p>
              <h2
                className="mt-1 text-xl font-extrabold tracking-[0.14em] text-[#fbf5e6] uppercase sm:text-2xl"
                style={{ ...DOC_FONT, ...DOC_GLOW }}
              >
                {activeEra.name}
              </h2>
              <div className="mt-2 flex items-center gap-3">
                <span className="doc-bracket-glow h-[1.5px] w-16 bg-[#e8d6b3]/90" />
                <span className="font-mono text-[11px] tracking-[0.18em] text-[#e8d6b3]/65 uppercase">
                  {String(filteredGalleryCivs.length).padStart(2, "0")} /{" "}
                  {String(activeCivs.length).padStart(2, "0")} CIVILIZATIONS
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="search"
                value={gallerySearch}
                onChange={(e) => setGallerySearch(e.target.value)}
                placeholder="FILTER CIVILIZATIONS..."
                aria-label="Filter active civilizations"
                className="w-48 border-b border-[#e8d6b3]/35 bg-transparent px-1 py-1 font-mono text-[11px] tracking-[0.14em] text-[#fbf5e6] placeholder:text-[#e8d6b3]/35 focus:border-[#e8d6b3] focus:outline-none sm:w-56"
              />
              <button
                type="button"
                onClick={() => setGalleryOpen(false)}
                className="border border-[#e8d6b3]/30 bg-transparent px-3 py-1.5 font-mono text-[11px] font-semibold tracking-[0.16em] text-[#f5ebd4] uppercase transition-colors hover:border-[#e8d6b3]/85 hover:text-white"
              >
                CLOSE [ESC]
              </button>
            </div>
          </div>

          {/* Responsive 4-Column Frameless L-Bracket Grid */}
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pr-2 pb-10">
            <div className="mx-auto grid w-full max-w-6xl auto-rows-max grid-cols-1 gap-5 pr-2 sm:grid-cols-2 lg:grid-cols-4">
              {filteredGalleryCivs.map((civ) => {
                const isCurrent = civ.id === activeCiv?.id;
                return (
                  <button
                    key={civ.id}
                    type="button"
                    onClick={() => {
                      focusCivilization(civ);
                      setGalleryOpen(false);
                    }}
                    className="group relative flex flex-col bg-transparent p-2.5 text-left transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    {/* Crisp 1px parchment-ivory corner L-brackets */}
                    <span
                      className={`doc-bracket-glow pointer-events-none absolute top-0 left-0 h-3.5 w-3.5 border-t border-l transition-colors ${
                        isCurrent
                          ? "border-[#fbf5e6]"
                          : "border-[#e8d6b3]/50 group-hover:border-[#fbf5e6]"
                      }`}
                    />
                    <span
                      className={`doc-bracket-glow pointer-events-none absolute top-0 right-0 h-3.5 w-3.5 border-t border-r transition-colors ${
                        isCurrent
                          ? "border-[#fbf5e6]"
                          : "border-[#e8d6b3]/50 group-hover:border-[#fbf5e6]"
                      }`}
                    />
                    <span
                      className={`doc-bracket-glow pointer-events-none absolute bottom-0 left-0 h-3.5 w-3.5 border-b border-l transition-colors ${
                        isCurrent
                          ? "border-[#fbf5e6]"
                          : "border-[#e8d6b3]/50 group-hover:border-[#fbf5e6]"
                      }`}
                    />
                    <span
                      className={`doc-bracket-glow pointer-events-none absolute right-0 bottom-0 h-3.5 w-3.5 border-r border-b transition-colors ${
                        isCurrent
                          ? "border-[#fbf5e6]"
                          : "border-[#e8d6b3]/50 group-hover:border-[#fbf5e6]"
                      }`}
                    />

                    {/* Clean 16:9 Photo with Subtle Hover Zoom */}
                    <div className="relative aspect-video w-full overflow-hidden bg-black/80">
                      {!failedImages[civ.id] && civ.image ? (
                        <img
                          src={civ.image}
                          alt={civ.name}
                          loading="lazy"
                          onError={() => markImageFailed(civ.id)}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-stone-900 to-black text-[#e8d6b3]/45">
                          <Landmark className="h-7 w-7 opacity-70" />
                          <span className="font-mono text-[9px] tracking-[0.2em] uppercase">
                            ARCHIVE
                          </span>
                        </div>
                      )}
                      {isCurrent && (
                        <span
                          aria-hidden="true"
                          className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[#e6c88a] shadow-[0_0_8px_rgba(230,200,138,0.9)]"
                        />
                      )}
                    </div>

                    {/* Unclipped Uppercase Name, Short Subtitle & ACTIVE Date Range */}
                    <div className="mt-2.5 flex flex-col gap-0.5 px-0.5">
                      <h3
                        className="text-xs leading-snug font-bold tracking-[0.1em] text-[#fbf5e6] uppercase"
                        style={{ ...DOC_FONT, ...DOC_GLOW }}
                      >
                        {civ.name}
                      </h3>
                      <p className="mt-0.5 truncate font-mono text-[10px] tracking-[0.13em] text-[#e8d6b3]/60 uppercase">
                        {civ.subtitle}
                      </p>
                      <p className="mt-1.5 font-mono text-[10px] tracking-[0.1em] text-[#f5ebd4]/85 uppercase">
                        ACTIVE: {civ.activeLabel}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Chronometer & Aligned Era Readout + Controls (lifted cleanly above Cesium Data attribution) */}
      <div className="pointer-events-none fixed inset-x-4 bottom-8 z-30 flex flex-col">
        {/* Era Readout (Left) + Play / Jump To Controls (Right) locked in one row directly above track */}
        <div className="mb-3 flex items-end justify-between gap-4 px-1">
          <div className="max-w-[440px]">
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
                {formatAncientYear(selectedYear)}
              </h1>
              <span
                className="font-mono text-[11px] tracking-[0.16em] text-white/75 uppercase"
                style={DOC_SUB_GLOW}
              >
                {activeEra.name} · {activeCivs.length} Civilizations
              </span>
            </div>
          </div>

          {/* Play + Jump To */}
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={handlePlayToggle}
              className="flex items-center gap-1.5 rounded-full border border-white/30 bg-black/55 px-3.5 py-1.5 font-mono text-[11px] tracking-widest text-white uppercase backdrop-blur-md transition hover:border-white hover:bg-white/15"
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

            <div ref={jumpMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setJumpMenuOpen((o) => !o)}
                className="flex items-center gap-1.5 rounded-full border border-white/30 bg-black/55 px-3.5 py-1.5 font-mono text-[11px] tracking-widest text-white uppercase backdrop-blur-md transition hover:border-white hover:bg-white/15"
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
                  <div className="px-2.5 py-1.5 font-mono text-[10px] tracking-[0.2em] text-white/50 uppercase">
                    HISTORICAL BENCHMARKS
                  </div>
                  <div className="max-h-72 space-y-0.5 overflow-y-auto pr-2">
                    {ANCIENT_JUMP_STOPS.map((stop) => (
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

        {/* Minimal Amber Hairline Turning-Point Flares Above Track */}
        <div className="relative h-6 w-full">
          {ANCIENT_TURNING_POINTS.map((tp) => {
            const pct = yearToPercent(tp.year);
            const isNear = Math.abs(selectedYear - tp.year) <= 90;
            return (
              <button
                key={tp.id}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setSelectedYear(tp.year);
                }}
                style={{ left: `${pct}%` }}
                className="group pointer-events-auto absolute bottom-0 -translate-x-1/2 flex flex-col items-center focus:outline-none"
                title={tp.label}
              >
                {/* Frameless Hover Tooltip */}
                <span
                  className="pointer-events-none absolute -top-7 whitespace-nowrap font-mono text-[10px] tracking-wider text-amber-100 opacity-0 transition-opacity group-hover:opacity-100"
                  style={DOC_SUB_GLOW}
                >
                  {tp.label}
                </span>
                {/* Amber Diamond Flare */}
                <span
                  className={`h-2 w-2 rotate-45 border border-amber-200 transition-transform group-hover:scale-125 ${
                    isNear
                      ? "bg-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.95)]"
                      : "bg-amber-400/75 shadow-[0_0_8px_rgba(251,191,36,0.55)]"
                  }`}
                />
                {/* Razor-Thin Amber Hairline */}
                <span className="h-3.5 w-px bg-gradient-to-b from-amber-300/90 to-transparent" />
              </button>
            );
          })}
        </div>

        {/* Translucent Antique Obsidian-Glass Chronometer Strip */}
        <div className="pointer-events-auto relative rounded-xl border border-[#e8d6b3]/20 bg-[#0b0a08]/60 px-2 pt-2 pb-1.5 backdrop-blur-md">
          {/* 6 Proportional Strata Track */}
          <div
            ref={trackRef}
            onPointerDown={(event) => {
              setIsPlaying(false);
              setIsDraggingBar(true);
              scrubFromClientX(event.clientX);
            }}
            className="relative flex h-8 w-full cursor-ew-resize overflow-hidden rounded-md border border-white/15"
          >
            {ANCIENT_ERAS.map((era) => {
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

            {/* Unified Glowing Warm Ivory-Gold Playhead */}
            <div
              style={{ left: `${playheadPct}%` }}
              className="pointer-events-none absolute inset-y-0 z-10 -translate-x-1/2"
            >
              <div className="h-full w-[2px] bg-[#fbf5e6] shadow-[0_0_12px_rgba(232,214,179,0.95),0_0_22px_rgba(201,169,110,0.75)]" />
            </div>
          </div>

          {/* Scientific Instrument Micro-Tick Ruler */}
          <div className="relative mt-1.5 h-4 w-full">
            {ANCIENT_RULER_TICKS.map((tick) => {
              const pct = yearToPercent(tick.year);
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

export default AncientPage;
