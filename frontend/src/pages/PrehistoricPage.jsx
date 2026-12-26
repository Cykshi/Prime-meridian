import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  ArrowLeft,
  Bone,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Feather,
  Globe,
  LayoutGrid,
  Leaf,
  Pause,
  Play,
  Ruler,
  Sparkles,
  Thermometer,
  Trees,
  Waves,
  Wind,
  X,
} from "lucide-react";
import GlobeCanvas from "../features/globe/GlobeCanvas";
import {
  DEFAULT_PREHISTORIC_HEIGHT,
  GEOLOGICAL_PERIODS,
  PREHISTORIC_STOPS,
  TIMELINE_MAX_MYA,
  TIMELINE_TICKS,
  getBracketingKeyframes,
  getDefaultViewForMya,
  getEpochInfoForMya,
  getFossilSitesForMya,
  getPeriodForMya,
  getSpecimensForMya,
} from "../data/prehistoricData";
import {
  getPaleoCoastlines,
  normalizeGPlatesTime,
} from "../services/gplatesService";
import { formatCoordinates } from "../utils/coordinates";

const GLOBAL_ALTITUDE = DEFAULT_PREHISTORIC_HEIGHT;

const PERIOD_GLASS_PALETTE = {
  tonian: { top: "#3B5B92", bottom: "#2E4A7D", accent: "#6C93D6" },
  cryogenian: { top: "#3572A5", bottom: "#275A86", accent: "#66ACE6" },
  ediacaran: { top: "#2B8A9E", bottom: "#216E7F", accent: "#5BC8DE" },
  cambrian: { top: "#2E967E", bottom: "#237864", accent: "#5CD4B8" },
  ordovician: { top: "#1F8A9C", bottom: "#176B7A", accent: "#4DC4D9" },
  silurian: { top: "#4A8AB8", bottom: "#386C91", accent: "#7BBDF0" },
  devonian: { top: "#9E7B4F", bottom: "#7C5F3B", accent: "#D6AD78" },
  carboniferous: { top: "#536E87", bottom: "#3E5468", accent: "#84A5C4" },
  permian: { top: "#A84255", bottom: "#823040", accent: "#E06C81" },
  triassic: { top: "#7D5BA6", bottom: "#604482", accent: "#B28CE0" },
  jurassic: { top: "#1FA2B8", bottom: "#167F92", accent: "#52D4EB" },
  cretaceous: { top: "#399E6F", bottom: "#2B7C57", accent: "#68D9A3" },
  paleogene: { top: "#C77F3E", bottom: "#9E612D", accent: "#F2AE6B" },
  neogene: { top: "#5DA0D6", bottom: "#457EAD", accent: "#8EC8F5" },
};

const MINOR_RULER_TICKS = Array.from({ length: 41 }, (_, i) => i * 25); // 0 .. 1000 Ma every 25 Ma

function myaToPercent(mya) {
  const clamped = Math.max(0, Math.min(TIMELINE_MAX_MYA, mya));
  return ((TIMELINE_MAX_MYA - clamped) / TIMELINE_MAX_MYA) * 100;
}

function findClosestStop(targetMya) {
  let best = PREHISTORIC_STOPS[0];
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const stop of PREHISTORIC_STOPS) {
    const diff = Math.abs(stop.mya - targetMya);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = stop;
    }
  }
  return { stop: best, diff: bestDiff };
}

function formatMyaHeadline(mya) {
  if (mya <= 0.001) return "Present Day";
  if (mya < 1) {
    return `${Math.round(mya * 1000).toLocaleString()} thousand years ago`;
  }
  return `${Math.round(mya)} million years ago`;
}

function getHabitatBadgeStyle(habitat) {
  if (habitat === "Ocean") {
    return "border-cyan-400/40 bg-cyan-500/20 text-cyan-200";
  }
  if (habitat === "Air") {
    return "border-violet-400/40 bg-violet-500/20 text-violet-200";
  }
  return "border-emerald-400/40 bg-emerald-500/20 text-emerald-200";
}

function HabitatIcon({ habitat, size = 12, className = "" }) {
  if (habitat === "Ocean") return <Waves size={size} className={className} />;
  if (habitat === "Air") return <Feather size={size} className={className} />;
  return <Trees size={size} className={className} />;
}

function getSizeBarPercent(sizeMeters) {
  // Log scale from 1 cm (0.01 m) to 40 m so both microbes/insects and giant sauropods read clearly
  const clamped = Math.max(0.01, Math.min(40, sizeMeters || 1));
  const minLog = Math.log10(0.01);
  const maxLog = Math.log10(40);
  return Math.round(((Math.log10(clamped) - minLog) / (maxLog - minLog)) * 100);
}

function SpecimenPopoverCard({ specimen, onClose }) {
  const [imgFailed, setImgFailed] = useState(false);
  const barPct = getSizeBarPercent(specimen.sizeMeters);
  const humanTickPct = getSizeBarPercent(1.75);

  return (
    <div className="pointer-events-auto w-76 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-white/15 bg-black/65 shadow-2xl backdrop-blur-md">
      {/* Top 16:10 Organism Image with Gradient Overlay */}
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900/90">
        {specimen.imageUrl && !imgFailed ? (
          <img
            src={specimen.imageUrl}
            alt={specimen.name}
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-900 text-slate-400">
            <HabitatIcon habitat={specimen.habitat} size={36} />
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close specimen card"
          className="absolute top-2 right-2 rounded-lg bg-black/50 p-1 text-white/80 backdrop-blur-sm transition-colors hover:bg-black/75 hover:text-white"
        >
          <X size={14} />
        </button>

        <div className="absolute right-3 bottom-2.5 left-3 flex items-end justify-between gap-2">
          <h3 className="text-sm font-bold leading-tight text-white drop-shadow">
            {specimen.name}
          </h3>
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold backdrop-blur-sm ${getHabitatBadgeStyle(
              specimen.habitat
            )}`}
          >
            <HabitatIcon habitat={specimen.habitat} size={10} />
            {specimen.habitat}
          </span>
        </div>
      </div>

      {/* Compact Body: Size Scale Bar + 1-line Hook + Tiny Credit */}
      <div className="space-y-2.5 p-3">
        <div>
          <div className="mb-1 flex items-center justify-between text-[10px] text-slate-300">
            <span className="inline-flex items-center gap-1 font-medium text-slate-400">
              <Ruler size={11} />
              Size Scale
            </span>
            <span className="font-semibold text-white">{specimen.sizeLabel}</span>
          </div>
          <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full rounded-full ${
                specimen.habitat === "Ocean"
                  ? "bg-cyan-400"
                  : specimen.habitat === "Air"
                    ? "bg-violet-400"
                    : "bg-emerald-400"
              }`}
              style={{ width: `${Math.max(6, barPct)}%` }}
            />
            <div
              title="Human height reference (~1.75 m)"
              className="absolute top-0 bottom-0 w-0.5 bg-white/75"
              style={{ left: `${humanTickPct}%` }}
            />
          </div>
          <div className="mt-0.5 flex justify-between text-[9px] text-slate-500">
            <span>1 cm</span>
            <span>Human (~1.8 m)</span>
            <span>40 m</span>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-slate-200">
          {specimen.hook}
        </p>

        {specimen.imageCredit && (
          <p className="text-[10px] text-slate-400">
            Image: {specimen.imageCredit}
          </p>
        )}
      </div>
    </div>
  );
}

function SpeciesImageFrame({ specimen, className = "", iconSize = 30 }) {
  const [failed, setFailed] = useState(false);

  if (!specimen?.imageUrl || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-black/80 text-white/40 ${className}`}
      >
        <HabitatIcon habitat={specimen?.habitat} size={iconSize} />
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-black/85 ${className}`}>
      <img
        src={specimen.imageUrl}
        alt={specimen.name}
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
      {/* Subtle dark radial edge blend so bright photo backgrounds melt into space */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(2,6,23,0) 56%, rgba(2,6,23,0.72) 100%)",
        }}
      />
    </div>
  );
}

function PrehistoricPage() {
  const { sidebarOpen = true } = useOutletContext() || {};
  // Continuous geological age in Ma (1000 -> 0), starting at Late Jurassic (150 Ma)
  const [selectedMya, setSelectedMya] = useState(150);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isImpactSlowMo, setIsImpactSlowMo] = useState(false);
  const [impactStageLabel, setImpactStageLabel] = useState(
    "Chicxulub Impactor · Deep-Space Approach"
  );
  const [showImpactorCard, setShowImpactorCard] = useState(false);
  const [chicxulubImpactKey, setChicxulubImpactKey] = useState(null);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [hoverTooltip, setHoverTooltip] = useState(null);
  const [jumpMenuOpen, setJumpMenuOpen] = useState(false);
  const [sitesPanelOpen, setSitesPanelOpen] = useState(false);
  const [lifePanelOpen, setLifePanelOpen] = useState(true);
  const [lifeSelection, setLifeSelection] = useState({
    periodId: null,
    index: 0,
  });
  const [moreGalleryPeriodId, setMoreGalleryPeriodId] = useState(null);
  const [galleryQuery, setGalleryQuery] = useState("");
  const [showAxis, setShowAxis] = useState(true);
  const [showCoastlines, setShowCoastlines] = useState(false);
  const [coastlinesGeoJson, setCoastlinesGeoJson] = useState(null);
  const [selectedSite, setSelectedSite] = useState(null);
  const [selectedSpecimen, setSelectedSpecimen] = useState(null);
  const [flyToTarget, setFlyToTarget] = useState({
    ...getDefaultViewForMya(150),
    altitude: GLOBAL_ALTITUDE,
    key: "init-150",
  });

  const trackRef = useRef(null);
  const jumpMenuRef = useRef(null);
  const isDraggingRef = useRef(false);
  const impactPlayedThisRunRef = useRef(false);
  const isImpactActiveRef = useRef(false);

  const knobPercent = myaToPercent(selectedMya);
  const epochInfo = useMemo(() => getEpochInfoForMya(selectedMya), [selectedMya]);
  const activePeriod = useMemo(() => getPeriodForMya(selectedMya), [selectedMya]);
  const { stop: nearestStop, diff: nearestDiff } = useMemo(
    () => findClosestStop(selectedMya),
    [selectedMya]
  );

  // Smooth keyframe crossfade between bracketing local paleomaps
  const prehistoricBlend = useMemo(
    () => getBracketingKeyframes(selectedMya),
    [selectedMya]
  );

  // Optional GPlates PALEOMAP reconstructed coastlines (debounced + cached)
  const gplatesTime = useMemo(
    () => normalizeGPlatesTime(selectedMya),
    [selectedMya]
  );

  useEffect(() => {
    if (!showCoastlines || selectedMya <= 0.1) {
      queueMicrotask(() => setCoastlinesGeoJson(null));
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      getPaleoCoastlines(gplatesTime).then((geojson) => {
        if (!cancelled && geojson) {
          setCoastlinesGeoJson(geojson);
        }
      });
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [showCoastlines, gplatesTime, selectedMya]);

  const eraSpecimens = useMemo(
    () => getSpecimensForMya(selectedMya),
    [selectedMya]
  );

  const eraFossilSites = useMemo(
    () => getFossilSitesForMya(selectedMya),
    [selectedMya]
  );

  // Only keep selectedSite if it belongs to the active period
  const activeSite = useMemo(() => {
    if (!selectedSite) return null;
    return eraFossilSites.find((s) => s.id === selectedSite.id) || null;
  }, [selectedSite, eraFossilSites]);

  // Active species index for the split Life showcase (auto-resets to 0 when entering a new period)
  const activeLifeIndex =
    lifeSelection.periodId === activePeriod.id &&
    lifeSelection.index >= 0 &&
    lifeSelection.index < eraSpecimens.length
      ? lifeSelection.index
      : 0;
  const activeLifeSpecies = eraSpecimens[activeLifeIndex] || null;
  const isMoreGalleryOpen = moreGalleryPeriodId === activePeriod.id;

  const filteredGallerySpecies = useMemo(() => {
    const q = galleryQuery.trim().toLowerCase();
    if (!q) {
      return eraSpecimens.map((spec, idx) => ({ spec, idx }));
    }
    return eraSpecimens
      .map((spec, idx) => ({ spec, idx }))
      .filter(
        ({ spec }) =>
          spec.name.toLowerCase().includes(q) ||
          spec.classification.toLowerCase().includes(q) ||
          spec.habitatDetail.toLowerCase().includes(q) ||
          spec.role.toLowerCase().includes(q)
      );
  }, [eraSpecimens, galleryQuery]);

  // Close Full-Screen Era Species Overlay on Escape key
  useEffect(() => {
    if (!isMoreGalleryOpen) return undefined;
    const handleEsc = (event) => {
      if (event.key === "Escape") {
        setMoreGalleryPeriodId(null);
      }
    };
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("keydown", handleEsc);
    };
  }, [isMoreGalleryOpen]);

  // Only keep selectedSpecimen if it belongs to the currently active period (used when Life showcase is off)
  const activeSpecimen = useMemo(() => {
    if (!selectedSpecimen || lifePanelOpen) return null;
    return eraSpecimens.find((s) => s.id === selectedSpecimen.id) || null;
  }, [selectedSpecimen, eraSpecimens, lifePanelOpen]);

  const globeMarkers = useMemo(() => {
    const lifePins = eraSpecimens.map((spec) => ({
      ...spec,
      id: `life-${spec.id}`,
      specimenId: spec.id,
      title: spec.name,
      category: "life",
    }));
    const fossilPins = eraFossilSites.map((site) => ({
      ...site,
      lng: site.lon,
      title: site.name,
      category: "fossil",
    }));
    return [...lifePins, ...fossilPins];
  }, [eraSpecimens, eraFossilSites]);

  const cancelActiveImpact = useCallback(() => {
    if (isImpactActiveRef.current) {
      isImpactActiveRef.current = false;
      setIsImpactSlowMo(false);
      setShowImpactorCard(false);
      setImpactStageLabel("Chicxulub Impactor · Deep-Space Approach");
      setChicxulubImpactKey(null);
    }
  }, []);

  const handleChicxulubStageChange = useCallback((stage) => {
    if (!stage) return;
    setImpactStageLabel(stage.label);
    setShowImpactorCard(Boolean(stage.showInfoCard));
  }, []);

  const handleChicxulubComplete = useCallback(() => {
    isImpactActiveRef.current = false;
    setIsImpactSlowMo(false);
    setShowImpactorCard(false);
    setImpactStageLabel("Chicxulub Impactor · Deep-Space Approach");
    setChicxulubImpactKey(null);
    // Pull camera smoothly back to standard orbital framing as playback resumes into the Paleogene
    const view = getDefaultViewForMya(64);
    setFlyToTarget({
      lat: view.lat,
      lng: view.lng,
      altitude: GLOBAL_ALTITUDE,
      key: `post-impact-${Date.now()}`,
    });
  }, []);

  // Close "Jump to..." menu on outside click (pointerdown) or Escape key
  useEffect(() => {
    if (!jumpMenuOpen) return undefined;

    const handleOutsidePointerDown = (event) => {
      if (jumpMenuRef.current?.contains(event.target)) return;
      setJumpMenuOpen(false);
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setJumpMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [jumpMenuOpen]);

  // Smooth continuous playback across geological eras (older -> Today) with Chicxulub Slow-Mo around 66 Ma
  useEffect(() => {
    if (!isPlaying) return undefined;

    let rafId = null;
    let lastTime = performance.now();
    const BASE_MA_PER_SECOND = 16;

    const tick = (now) => {
      const dtSec = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      let reachedToday = false;
      let shouldTriggerImpact = false;

      setSelectedMya((prev) => {
        // Hold gently right around 66 Ma (~0.025 Ma/s) across the 22-second 6-stage orbital impact sequence
        if (isImpactActiveRef.current) {
          return Math.max(65.4, prev - 0.025 * dtSec);
        }

        // Dynamic speed multiplier: decelerate cleanly approaching 66 Ma (69 -> 66 Ma)
        let speedMultiplier = 1.0;
        if (!impactPlayedThisRunRef.current && prev <= 69 && prev > 66) {
          speedMultiplier = 0.22;
        }

        const next = prev - BASE_MA_PER_SECOND * speedMultiplier * dtSec;

        // Trigger the 7-second cinematic Chicxulub space-to-surface impact right as we cross 66.2 Ma
        if (!impactPlayedThisRunRef.current && prev > 66.0 && next <= 66.2) {
          impactPlayedThisRunRef.current = true;
          isImpactActiveRef.current = true;
          shouldTriggerImpact = true;
          return 66.0;
        }

        if (next <= 0) {
          reachedToday = true;
          return 0;
        }
        return next;
      });

      if (shouldTriggerImpact) {
        setIsImpactSlowMo(true);
        setChicxulubImpactKey(Date.now());
      }

      if (reachedToday) {
        setIsPlaying(false);
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [isPlaying]);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => {
      if (prev) {
        // Pausing mid-impact cleanly cancels the impact entities & restores normal speed
        cancelActiveImpact();
        return false;
      }
      setJumpMenuOpen(false);
      setSelectedSite(null);
      setSelectedSpecimen(null);
      // If already at Today (0 Ma), rewind to 750 Ma and reset impact guard
      setSelectedMya((curr) => {
        if (curr <= 1) {
          impactPlayedThisRunRef.current = false;
          return 750;
        }
        if (curr > 70) {
          impactPlayedThisRunRef.current = false;
        }
        return curr;
      });
      return true;
    });
  }, [cancelActiveImpact]);

  const handleJumpToMya = useCallback(
    (mya, shouldOrientCamera = true) => {
      const clamped = Math.max(0, Math.min(TIMELINE_MAX_MYA, mya));
      cancelActiveImpact();
      if (clamped > 70) {
        impactPlayedThisRunRef.current = false;
      }
      setIsPlaying(false);
      setSelectedMya(clamped);
      setJumpMenuOpen(false);
      setSelectedSite(null);
      if (shouldOrientCamera) {
        const view = getDefaultViewForMya(clamped);
        setFlyToTarget({
          lat: view.lat,
          lng: view.lng,
          altitude: GLOBAL_ALTITUDE,
          key: `era-${clamped}-${Date.now()}`,
        });
      }
    },
    [cancelActiveImpact]
  );

  const handleSelectPeriod = useCallback(
    (period) => {
      const stop = PREHISTORIC_STOPS.find((s) => s.id === period.defaultStopId);
      const targetMya = stop
        ? stop.mya
        : Math.round((period.startMya + period.endMya) / 2);
      handleJumpToMya(targetMya, true);
    },
    [handleJumpToMya]
  );

  const scrubFromClientX = useCallback((clientX) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const rawMya = TIMELINE_MAX_MYA * (1 - ratio);
    const nextMya = rawMya < 0.5 ? 0 : Math.round(rawMya);
    if (nextMya > 70) {
      impactPlayedThisRunRef.current = false;
    }
    setSelectedMya(nextMya);
    setSelectedSite(null);
  }, []);

  const handleTrackPointerDown = useCallback(
    (e) => {
      cancelActiveImpact();
      setIsPlaying(false);
      isDraggingRef.current = true;
      setIsScrubbing(true);
      e.currentTarget.setPointerCapture?.(e.pointerId);
      scrubFromClientX(e.clientX);
    },
    [cancelActiveImpact, scrubFromClientX]
  );

  const handleTrackPointerMove = useCallback(
    (e) => {
      if (!isDraggingRef.current) return;
      scrubFromClientX(e.clientX);
    },
    [scrubFromClientX]
  );

  const handleTrackPointerUp = useCallback(() => {
    isDraggingRef.current = false;
    setIsScrubbing(false);
  }, []);

  const handleSelectSpecimen = useCallback(
    (specimen) => {
      const idx = eraSpecimens.findIndex((s) => s.id === specimen.id);
      if (lifePanelOpen && idx >= 0) {
        setLifeSelection({ periodId: activePeriod.id, index: idx });
      } else {
        setSelectedSpecimen(specimen);
      }
      setSelectedSite(null);
      setSitesPanelOpen(false);
      setJumpMenuOpen(false);
      setFlyToTarget({
        lat: specimen.lat,
        lng: specimen.lng,
        altitude: DEFAULT_PREHISTORIC_HEIGHT * 0.72,
        key: `specimen-${specimen.id}-${Date.now()}`,
      });
    },
    [eraSpecimens, lifePanelOpen, activePeriod.id]
  );

  const handleCycleLifeSpecies = useCallback(
    (delta) => {
      if (eraSpecimens.length <= 1) return;
      const nextIdx =
        (activeLifeIndex + delta + eraSpecimens.length) % eraSpecimens.length;
      setLifeSelection({ periodId: activePeriod.id, index: nextIdx });
    },
    [eraSpecimens.length, activeLifeIndex, activePeriod.id]
  );

  const handleSelectSite = useCallback((site) => {
    const lng = typeof site.lon === "number" ? site.lon : site.lng;
    setSelectedSite(site);
    setSelectedSpecimen(null);
    setSitesPanelOpen(false);
    setJumpMenuOpen(false);
    setFlyToTarget({
      lat: site.lat,
      lng,
      altitude: 6800000,
      key: `site-${site.id}-${Date.now()}`,
    });
  }, []);

  const handleJumpToKeyFossil = useCallback(
    (speciesId) => {
      if (!speciesId) return;
      const idx = eraSpecimens.findIndex((s) => s.id === speciesId);
      if (idx < 0) return;
      setLifeSelection({ periodId: activePeriod.id, index: idx });
      setLifePanelOpen(true);
      setSelectedSite(null);
      setSitesPanelOpen(false);
    },
    [eraSpecimens, activePeriod.id]
  );

  const handleGlobeMarkerSelect = useCallback(
    (marker) => {
      if (marker?.category === "life") {
        const match = eraSpecimens.find((s) => s.id === marker.specimenId);
        if (match) {
          handleSelectSpecimen(match);
        }
        return;
      }
      handleSelectSite(marker);
    },
    [eraSpecimens, handleSelectSpecimen, handleSelectSite]
  );

  const handleClearSite = useCallback(() => {
    setSelectedSite(null);
    const view = getDefaultViewForMya(selectedMya);
    setFlyToTarget({
      lat: view.lat,
      lng: view.lng,
      altitude: GLOBAL_ALTITUDE,
      key: `reset-${Date.now()}`,
    });
  }, [selectedMya]);

  const isOnMilestone = nearestDiff <= 3;

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Full-bleed 3D Prehistoric Earth sphere with continuous keyframe crossfade */}
      <GlobeCanvas
        globeStyle="satellite"
        defaultAltitude={DEFAULT_PREHISTORIC_HEIGHT}
        prehistoricBlend={prehistoricBlend}
        paleoCoastlinesGeoJson={showCoastlines ? coastlinesGeoJson : null}
        showPolarAxis={showAxis}
        chicxulubImpactKey={chicxulubImpactKey}
        onChicxulubStageChange={handleChicxulubStageChange}
        onChicxulubComplete={handleChicxulubComplete}
        isAutoRotating={isPlaying && !isImpactSlowMo}
        markers={globeMarkers}
        selectedMarkerId={
          activeSite
            ? activeSite.id
            : lifePanelOpen && activeLifeSpecies
              ? `life-${activeLifeSpecies.id}`
              : activeSpecimen
                ? `life-${activeSpecimen.id}`
                : null
        }
        flyToTarget={flyToTarget}
        onMarkerSelect={handleGlobeMarkerSelect}
      />

      {/* Top-right compact Axis + Life + Coastline Outlines + Fossil Sites toggles */}
      <div className="pointer-events-none fixed top-4 right-4 z-30 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setShowAxis((prev) => !prev)}
          title="Toggle North–South Polar Axis and Equator"
          className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold shadow-2xl backdrop-blur-md transition-colors ${
            showAxis
              ? "border-sky-400/50 bg-sky-500/20 text-sky-200"
              : "border-white/10 bg-slate-950/65 text-slate-200 hover:bg-slate-900/80 hover:text-white"
          }`}
        >
          <Compass size={14} className="text-sky-400" />
          <span>Axis</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setLifePanelOpen((prev) => !prev);
            setSitesPanelOpen(false);
            setJumpMenuOpen(false);
          }}
          title="View oceans, land life, milestones, and extinctions in this era"
          className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold shadow-2xl backdrop-blur-md transition-colors ${
            lifePanelOpen
              ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
              : "border-white/10 bg-slate-950/65 text-slate-200 hover:bg-slate-900/80 hover:text-white"
          }`}
        >
          <Leaf size={14} className="text-emerald-400" />
          <span>Life</span>
        </button>

        <button
          type="button"
          onClick={() => setShowCoastlines((prev) => !prev)}
          title="Toggle exact GPlates PALEOMAP plate-tectonic coastline outlines"
          className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold shadow-2xl backdrop-blur-md transition-colors ${
            showCoastlines
              ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-200"
              : "border-white/10 bg-slate-950/65 text-slate-200 hover:bg-slate-900/80 hover:text-white"
          }`}
        >
          <Globe size={14} className="text-cyan-400" />
          <span>Coastline Outlines</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSitesPanelOpen((prev) => !prev);
            setLifePanelOpen(false);
            setJumpMenuOpen(false);
          }}
          className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold shadow-2xl backdrop-blur-md transition-colors ${
            sitesPanelOpen
              ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
              : "border-white/10 bg-slate-950/65 text-slate-200 hover:bg-slate-900/80 hover:text-white"
          }`}
        >
          <Bone size={14} className="text-amber-400" />
          <span>Fossil Sites ({eraFossilSites.length})</span>
        </button>
      </div>

      {/* Compact Frameless Space-Documentary Overlay in Right-Hand Open Starfield */}
      <div
        aria-hidden={!showImpactorCard}
        className={`pointer-events-none fixed top-1/2 right-8 z-30 w-full max-w-[340px] -translate-y-1/2 bg-transparent transition-opacity duration-300 ${
          showImpactorCard ? "opacity-100" : "opacity-0"
        }`}
      >
        {showImpactorCard && (
          <div
            key={chicxulubImpactKey || "doc"}
            className="doc-font relative bg-transparent px-4 py-3.5"
          >
            {/* Thin 1px crisp white outer corner L-brackets */}
            <span className="doc-bracket-glow pointer-events-none absolute top-0 left-0 h-3.5 w-3.5 border-t border-l border-slate-50/90" />
            <span className="doc-bracket-glow pointer-events-none absolute top-0 right-0 h-3.5 w-3.5 border-t border-r border-slate-50/90" />
            <span className="doc-bracket-glow pointer-events-none absolute bottom-0 left-0 h-3.5 w-3.5 border-b border-l border-slate-50/90" />
            <span className="doc-bracket-glow pointer-events-none absolute right-0 bottom-0 h-3.5 w-3.5 border-r border-b border-slate-50/90" />

            {/* Top-right extending hairline + tiny micro-blocks */}
            <div className="doc-bracket-glow mb-1.5 flex items-center justify-end gap-1.5">
              <span className="h-[1px] w-14 bg-slate-50/80" />
              <div className="flex items-center gap-0.5">
                <span className="h-1 w-1 bg-slate-50/95" />
                <span className="h-1 w-1 bg-slate-50/95" />
                <span className="h-1 w-1 bg-slate-50/95" />
                <span className="h-1 w-1 bg-slate-50/95" />
                <span className="h-1 w-1 bg-slate-50/70" />
              </div>
            </div>

            {/* Compact glowing uppercase title + short left underline */}
            <div className="doc-stagger" style={{ animationDelay: "0ms" }}>
              <h2 className="doc-glow text-lg font-extrabold tracking-[0.11em] uppercase">
                CHICXULUB ASTEROID
              </h2>
              <div className="doc-bracket-glow mt-1.5 h-[1.5px] w-12 bg-slate-50/95" />
            </div>

            {/* Single-line compact telemetry lines */}
            <div className="mt-3.5 space-y-2 text-left">
              <p
                className="doc-stagger doc-glow whitespace-nowrap text-xs font-bold tracking-[0.09em] uppercase"
                style={{ animationDelay: "140ms" }}
              >
                SIZE: ~10–15 KM
              </p>
              <p
                className="doc-stagger doc-glow whitespace-nowrap text-xs font-bold tracking-[0.09em] uppercase"
                style={{ animationDelay: "280ms" }}
              >
                SPEED: ~20 KM/S
              </p>
              <p
                className="doc-stagger doc-glow whitespace-nowrap text-xs font-bold tracking-[0.09em] uppercase"
                style={{ animationDelay: "420ms" }}
              >
                ORIGIN: BEYOND JUPITER
              </p>
              <p
                className="doc-stagger doc-glow whitespace-nowrap text-xs font-bold tracking-[0.09em] uppercase"
                style={{ animationDelay: "560ms" }}
              >
                ERA: 66 MILLION YEARS AGO
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Visual Specimen Popover Card when a Life Pin is clicked while split Life mode is OFF */}
      {activeSpecimen && !lifePanelOpen && (
        <div className="pointer-events-none fixed top-16 right-4 z-30 transition-all duration-300">
          <SpecimenPopoverCard
            key={activeSpecimen.id}
            specimen={activeSpecimen}
            onClose={() => setSelectedSpecimen(null)}
          />
        </div>
      )}

      {/* SPLIT LIFE SHOWCASE — TOP-LEFT: Frameless Species Gallery in Open Dark Starfield */}
      <div
        aria-hidden={!lifePanelOpen || !activeLifeSpecies}
        className={`pointer-events-none fixed top-16 z-20 w-[224px] max-w-[42vw] bg-transparent transition-all duration-300 ease-in-out ${
          sidebarOpen ? "left-6 lg:left-[304px]" : "left-6"
        } ${
          lifePanelOpen && activeLifeSpecies
            ? "opacity-100"
            : "opacity-0"
        }`}
      >
        {lifePanelOpen && activeLifeSpecies && (
          <div key={activeLifeSpecies.id} className="doc-stagger bg-transparent">
            {/* Active Hero Image framed ONLY with ultra-thin 1px white corner L-brackets */}
            <div className="relative p-1.5">
              <span className="doc-bracket-glow pointer-events-none absolute top-0 left-0 h-3 w-3 border-t border-l border-slate-50/90" />
              <span className="doc-bracket-glow pointer-events-none absolute top-0 right-0 h-3 w-3 border-t border-r border-slate-50/90" />
              <span className="doc-bracket-glow pointer-events-none absolute bottom-0 left-0 h-3 w-3 border-b border-l border-slate-50/90" />
              <span className="doc-bracket-glow pointer-events-none absolute right-0 bottom-0 h-3 w-3 border-r border-b border-slate-50/90" />

              <SpeciesImageFrame
                key={activeLifeSpecies.id}
                specimen={activeLifeSpecies}
                className="aspect-[4/3] w-full"
                iconSize={34}
              />
            </div>

            {/* Tiny glowing uppercase caption label directly beneath hero image */}
            <div className="mt-1.5 flex items-center justify-between gap-2 px-0.5">
              <span className="doc-font doc-glow truncate text-[10px] font-bold tracking-[0.14em] uppercase">
                {activeLifeSpecies.name}
              </span>
              <span className="shrink-0 font-mono text-[9px] tracking-widest text-white/55 uppercase">
                {activeLifeSpecies.habitat}
              </span>
            </div>

            {/* Compact Thumbnail Switcher Strip: 3 Featured Species + 4th MORE Tile */}
            {eraSpecimens.length > 0 && (
              <div className="pointer-events-auto mt-2.5 flex items-center gap-2">
                {eraSpecimens.slice(0, 3).map((spec, idx) => {
                  const isCurrent = idx === activeLifeIndex;
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      title={spec.name}
                      aria-label={`View ${spec.name}`}
                      onClick={() =>
                        setLifeSelection({
                          periodId: activePeriod.id,
                          index: idx,
                        })
                      }
                      className={`relative h-12 w-12 shrink-0 p-[2px] transition-all duration-200 ${
                        isCurrent
                          ? "opacity-100"
                          : "opacity-45 hover:opacity-85"
                      }`}
                    >
                      {isCurrent && (
                        <>
                          <span className="doc-bracket-glow pointer-events-none absolute top-0 left-0 h-2 w-2 border-t border-l border-slate-50" />
                          <span className="doc-bracket-glow pointer-events-none absolute top-0 right-0 h-2 w-2 border-t border-r border-slate-50" />
                          <span className="doc-bracket-glow pointer-events-none absolute bottom-0 left-0 h-2 w-2 border-b border-l border-slate-50" />
                          <span className="doc-bracket-glow pointer-events-none absolute right-0 bottom-0 h-2 w-2 border-r border-b border-slate-50" />
                        </>
                      )}
                      <SpeciesImageFrame
                        specimen={spec}
                        className="h-full w-full"
                        iconSize={16}
                      />
                    </button>
                  );
                })}

                {/* 4th MORE Tile opening Full-Screen Era Species Gallery */}
                <button
                  type="button"
                  onClick={() => {
                    setGalleryQuery("");
                    setMoreGalleryPeriodId(activePeriod.id);
                    setJumpMenuOpen(false);
                    setSitesPanelOpen(false);
                  }}
                  title={`Explore all ${eraSpecimens.length} ${activePeriod.label} species`}
                  aria-label={`Open full-screen ${activePeriod.label} species gallery`}
                  className="group relative flex h-12 w-12 shrink-0 flex-col items-center justify-center bg-black/45 text-white/85 transition-all duration-200 hover:bg-black/70 hover:text-white"
                >
                  <span className="doc-bracket-glow pointer-events-none absolute top-0 left-0 h-2 w-2 border-t border-l border-slate-50/85" />
                  <span className="doc-bracket-glow pointer-events-none absolute top-0 right-0 h-2 w-2 border-t border-r border-slate-50/85" />
                  <span className="doc-bracket-glow pointer-events-none absolute bottom-0 left-0 h-2 w-2 border-b border-l border-slate-50/85" />
                  <span className="doc-bracket-glow pointer-events-none absolute right-0 bottom-0 h-2 w-2 border-r border-b border-slate-50/85" />
                  <LayoutGrid
                    size={13}
                    className="mb-0.5 text-slate-100/90 transition-transform group-hover:scale-110"
                  />
                  <span className="font-mono text-[8px] font-bold tracking-wider text-slate-50 uppercase">
                    {eraSpecimens.length > 3
                      ? `+${eraSpecimens.length - 3} MORE`
                      : "MORE"}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* SPLIT LIFE SHOWCASE — RIGHT: Frameless Space-Documentary Species Telemetry Readout (yields to Chicxulub HUD & Active Fossil Site) */}
      <div
        aria-hidden={
          !lifePanelOpen ||
          !activeLifeSpecies ||
          showImpactorCard ||
          sitesPanelOpen ||
          Boolean(activeSite)
        }
        className={`pointer-events-none fixed top-[47%] right-6 z-20 w-full max-w-[330px] -translate-y-1/2 bg-transparent transition-opacity duration-300 ${
          lifePanelOpen &&
          activeLifeSpecies &&
          !showImpactorCard &&
          !sitesPanelOpen &&
          !activeSite
            ? "opacity-100"
            : "opacity-0"
        }`}
      >
        {lifePanelOpen &&
          activeLifeSpecies &&
          !showImpactorCard &&
          !sitesPanelOpen &&
          !activeSite && (
            <div
              key={activeLifeSpecies.id}
              className="relative bg-transparent px-4 py-3.5"
            >
              {/* Thin 1px crisp white outer corner L-brackets */}
              <span className="doc-bracket-glow pointer-events-none absolute top-0 left-0 h-3.5 w-3.5 border-t border-l border-slate-50/90" />
              <span className="doc-bracket-glow pointer-events-none absolute top-0 right-0 h-3.5 w-3.5 border-t border-r border-slate-50/90" />
              <span className="doc-bracket-glow pointer-events-none absolute bottom-0 left-0 h-3.5 w-3.5 border-b border-l border-slate-50/90" />
              <span className="doc-bracket-glow pointer-events-none absolute right-0 bottom-0 h-3.5 w-3.5 border-r border-b border-slate-50/90" />

              {/* Top-right extending hairline + 5 micro-blocks */}
              <div className="doc-bracket-glow mb-1.5 flex items-center justify-end gap-1.5">
                <span className="h-[1px] w-14 bg-slate-50/80" />
                <div className="flex items-center gap-0.5">
                  <span className="h-1 w-1 bg-slate-50/95" />
                  <span className="h-1 w-1 bg-slate-50/95" />
                  <span className="h-1 w-1 bg-slate-50/95" />
                  <span className="h-1 w-1 bg-slate-50/95" />
                  <span className="h-1 w-1 bg-slate-50/70" />
                </div>
              </div>

              {/* Uppercase Species Name + Classification Subtitle + Short Left Underline */}
              <div className="doc-stagger" style={{ animationDelay: "0ms" }}>
                <h2 className="doc-font doc-glow text-lg font-extrabold tracking-[0.1em] uppercase">
                  {activeLifeSpecies.name}
                </h2>
                <p className="mt-0.5 font-mono text-[10px] tracking-[0.16em] text-white/60 uppercase">
                  {activeLifeSpecies.classification}
                </p>
                <div className="doc-bracket-glow mt-1.5 h-[1.5px] w-12 bg-slate-50/95" />
              </div>

              {/* Expanded Scientific Telemetry Rows */}
              <div className="doc-font mt-3 space-y-1.5 text-left">
                <p
                  className="doc-stagger doc-glow truncate text-[11px] font-bold tracking-[0.07em] uppercase"
                  style={{ animationDelay: "60ms" }}
                >
                  <span className="text-white/60">LIVED:</span>{" "}
                  {activeLifeSpecies.lived}
                </p>
                <p
                  className="doc-stagger doc-glow truncate text-[11px] font-bold tracking-[0.07em] uppercase"
                  style={{ animationDelay: "110ms" }}
                >
                  <span className="text-white/60">SIZE:</span>{" "}
                  {activeLifeSpecies.sizeLabel}
                </p>
                {activeLifeSpecies.weight && (
                  <p
                    className="doc-stagger doc-glow truncate text-[11px] font-bold tracking-[0.07em] uppercase"
                    style={{ animationDelay: "160ms" }}
                  >
                    <span className="text-white/60">WEIGHT:</span>{" "}
                    {activeLifeSpecies.weight}
                  </p>
                )}
                <p
                  className="doc-stagger doc-glow truncate text-[11px] font-bold tracking-[0.07em] uppercase"
                  style={{ animationDelay: "210ms" }}
                >
                  <span className="text-white/60">HABITAT:</span>{" "}
                  {activeLifeSpecies.habitatDetail}
                </p>
                <p
                  className="doc-stagger doc-glow truncate text-[11px] font-bold tracking-[0.07em] uppercase"
                  style={{ animationDelay: "260ms" }}
                >
                  <span className="text-white/60">DIET / ROLE:</span>{" "}
                  {activeLifeSpecies.role}
                </p>
                <p
                  className="doc-stagger doc-glow truncate text-[11px] font-bold tracking-[0.07em] uppercase"
                  style={{ animationDelay: "310ms" }}
                >
                  <span className="text-white/60">REGION:</span>{" "}
                  {activeLifeSpecies.region}
                </p>
                <p
                  className="doc-stagger doc-glow truncate text-[11px] font-bold tracking-[0.07em] uppercase"
                  style={{ animationDelay: "360ms" }}
                >
                  <span className="text-white/60">EXTINCTION:</span>{" "}
                  {activeLifeSpecies.extinction}
                </p>
              </div>

              {/* Expanded 3–4 Line Documentary Summary */}
              <p
                className="doc-stagger mt-3 text-xs leading-relaxed text-white/75 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]"
                style={{ animationDelay: "410ms" }}
              >
                {activeLifeSpecies.description}
              </p>

              {/* Minimal Hairline Pager (01 / 04 + < >) */}
              <div className="pointer-events-auto mt-3 flex items-center justify-between pt-1">
                <span className="font-mono text-[10px] tracking-[0.16em] text-white/55">
                  {String(activeLifeIndex + 1).padStart(2, "0")} /{" "}
                  {String(eraSpecimens.length).padStart(2, "0")}
                </span>
                {eraSpecimens.length > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCycleLifeSpecies(-1)}
                      aria-label="Previous species"
                      className="flex h-6 w-6 items-center justify-center border border-white/25 bg-transparent text-white/80 transition-colors hover:border-white/75 hover:text-white"
                    >
                      <ChevronLeft size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCycleLifeSpecies(1)}
                      aria-label="Next species"
                      className="flex h-6 w-6 items-center justify-center border border-white/25 bg-transparent text-white/80 transition-colors hover:border-white/75 hover:text-white"
                    >
                      <ChevronRight size={13} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
      </div>

      {/* FRAMELESS GLOWING-WHITE FOSSIL SITE READOUT (when a Fossil Site marker is clicked) */}
      {activeSite && !showImpactorCard && !sitesPanelOpen && (
        <div className="pointer-events-none fixed top-[47%] right-6 z-30 w-full max-w-[330px] -translate-y-1/2 bg-transparent">
          <div
            key={activeSite.id}
            className="pointer-events-auto relative bg-transparent px-4 py-3.5"
          >
            {/* Thin 1px crisp white corner L-brackets */}
            <span className="doc-bracket-glow pointer-events-none absolute top-0 left-0 h-3.5 w-3.5 border-t border-l border-slate-50/90" />
            <span className="doc-bracket-glow pointer-events-none absolute top-0 right-0 h-3.5 w-3.5 border-t border-r border-slate-50/90" />
            <span className="doc-bracket-glow pointer-events-none absolute bottom-0 left-0 h-3.5 w-3.5 border-b border-l border-slate-50/90" />
            <span className="doc-bracket-glow pointer-events-none absolute right-0 bottom-0 h-3.5 w-3.5 border-r border-b border-slate-50/90" />

            {/* Top bar: Fossil Locality label + micro-blocks + close */}
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="font-mono text-[9px] tracking-[0.18em] text-amber-300/90 uppercase">
                FOSSIL LOCALITY · {activePeriod.label.toUpperCase()}
              </span>
              <button
                type="button"
                onClick={handleClearSite}
                aria-label="Close fossil site readout"
                className="p-0.5 text-white/60 transition-colors hover:text-white"
              >
                <X size={13} />
              </button>
            </div>

            {/* Site Name & Short Left Underline */}
            <div className="doc-stagger" style={{ animationDelay: "0ms" }}>
              <h2 className="doc-font doc-glow text-lg font-extrabold tracking-[0.08em] uppercase">
                {activeSite.name}
              </h2>
              <p className="mt-0.5 font-mono text-[10px] tracking-[0.14em] text-amber-200/85 uppercase">
                {activeSite.age}
              </p>
              <div className="doc-bracket-glow mt-1.5 h-[1.5px] w-12 bg-slate-50/95" />
            </div>

            {/* Telemetry Rows */}
            <div className="doc-font mt-3 space-y-1.5 text-left">
              <p className="doc-glow truncate text-[11px] font-bold tracking-[0.07em] uppercase">
                <span className="text-white/60">LOCATION:</span>{" "}
                {activeSite.modernLocation}
              </p>
              <p className="doc-glow truncate text-[11px] font-bold tracking-[0.07em] uppercase">
                <span className="text-white/60">ENVIRONMENT:</span>{" "}
                {activeSite.environment}
              </p>
              <p className="font-mono text-[10px] text-white/60">
                COORDS: {formatCoordinates(activeSite.lat, activeSite.lon, 1)}
              </p>
            </div>

            {/* Key Fossils (clickable links to Life module when speciesId matches!) */}
            {activeSite.keyFossils?.length > 0 && (
              <div className="mt-3">
                <p className="mb-1.5 font-mono text-[9px] tracking-[0.16em] text-white/55 uppercase">
                  KEY FOSSILS
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {activeSite.keyFossils.map((kf) => {
                    const matchedSpecies = kf.speciesId
                      ? eraSpecimens.find((s) => s.id === kf.speciesId)
                      : null;
                    if (matchedSpecies) {
                      return (
                        <button
                          key={kf.name}
                          type="button"
                          onClick={() => handleJumpToKeyFossil(kf.speciesId)}
                          title={`Inspect ${matchedSpecies.name} in Life showcase`}
                          className="border border-white/35 bg-white/5 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-white transition-colors hover:border-amber-300 hover:bg-amber-400/15 hover:text-amber-200"
                        >
                          {kf.name} ↗
                        </button>
                      );
                    }
                    return (
                      <span
                        key={kf.name}
                        className="border border-white/15 px-2 py-0.5 font-mono text-[10px] tracking-wider text-white/70"
                      >
                        {kf.name}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Significance */}
            <p className="mt-3 text-xs leading-relaxed text-white/75 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
              {activeSite.significance}
            </p>

            {/* Footer actions */}
            <div className="mt-3 flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  setSitesPanelOpen(true);
                  setSelectedSite(null);
                }}
                className="inline-flex items-center gap-1 border border-white/25 px-2 py-1 font-mono text-[10px] tracking-wider text-white/80 uppercase transition-colors hover:border-white/75 hover:text-white"
              >
                <ArrowLeft size={11} />
                <span>ALL {eraFossilSites.length} SITES</span>
              </button>
              <button
                type="button"
                onClick={handleClearSite}
                className="font-mono text-[10px] tracking-wider text-white/60 uppercase hover:text-white"
              >
                RESET VIEW
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Right-Side Fossil Sites List Drawer */}
      {sitesPanelOpen && (
        <div className="pointer-events-none fixed top-16 right-4 bottom-36 z-20 flex w-80 max-w-[calc(100vw-2rem)] flex-col">
          <aside className="pointer-events-auto flex min-h-0 flex-1 flex-col rounded-2xl border border-white/10 bg-slate-950/75 p-4 shadow-2xl backdrop-blur-md">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Compass size={15} className="text-amber-400" />
                <div>
                  <h2 className="text-xs font-bold text-white">
                    {activePeriod.label} Fossil Sites ({eraFossilSites.length})
                  </h2>
                  <p className="text-[10px] text-slate-400">
                    Click a locality to fly &amp; inspect
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSitesPanelOpen(false)}
                aria-label="Close panel"
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X size={15} />
              </button>
            </div>

            <div className="sidebar-scroll flex-1 space-y-1.5 overflow-y-auto pr-0.5">
              {eraFossilSites.map((site) => (
                <button
                  key={site.id}
                  type="button"
                  onClick={() => handleSelectSite(site)}
                  className="flex w-full items-start gap-2.5 rounded-xl border border-white/5 bg-white/[0.04] px-3 py-2 text-left transition-colors hover:border-amber-400/35 hover:bg-white/10"
                >
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-amber-400" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-white">
                      {site.name}
                    </p>
                    <p className="truncate font-mono text-[10px] text-amber-300/80">
                      {site.age}
                    </p>
                    <p className="truncate text-[10px] text-slate-400">
                      {site.modernLocation}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </aside>
        </div>
      )}

      {/* FULL-SCREEN ERA SPECIES OVERLAY (MORE View) */}
      {isMoreGalleryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activePeriod.label} species gallery`}
          className="fixed inset-0 z-50 flex flex-col bg-black/85 backdrop-blur-md"
        >
          {/* Header + Minimalist Hairline Search Filter */}
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-end justify-between gap-4 px-6 pt-8 pb-5">
            <div>
              <h2 className="doc-font doc-glow text-xl font-extrabold tracking-[0.14em] uppercase sm:text-2xl">
                {activePeriod.id === "neogene"
                  ? "NEOGENE & QUATERNARY LIFE"
                  : `${activePeriod.label.toUpperCase()} SPECIES`}
              </h2>
              <div className="mt-2 flex items-center gap-3">
                <span className="doc-bracket-glow h-[1.5px] w-16 bg-slate-50/90" />
                <span className="font-mono text-[11px] tracking-[0.18em] text-white/60 uppercase">
                  {String(filteredGallerySpecies.length).padStart(2, "0")} /{" "}
                  {String(eraSpecimens.length).padStart(2, "0")} SPECIES
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="search"
                value={galleryQuery}
                onChange={(e) => setGalleryQuery(e.target.value)}
                placeholder="FILTER SPECIES..."
                aria-label="Filter species in this period"
                className="w-48 border-b border-white/30 bg-transparent px-1 py-1 font-mono text-[11px] tracking-[0.14em] text-white placeholder:text-white/35 focus:border-white focus:outline-none sm:w-56"
              />
              <button
                type="button"
                onClick={() => setMoreGalleryPeriodId(null)}
                className="border border-white/25 bg-transparent px-3 py-1.5 font-mono text-[11px] font-semibold tracking-[0.16em] text-white/85 uppercase transition-colors hover:border-white/80 hover:text-white"
              >
                CLOSE [ESC]
              </button>
            </div>
          </div>

          {/* Responsive Frameless Species Grid */}
          <div className="sidebar-scroll flex-1 overflow-y-auto px-6 pb-10">
            <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {filteredGallerySpecies.map(({ spec, idx }) => {
                const isSelected = idx === activeLifeIndex;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => {
                      setLifeSelection({
                        periodId: activePeriod.id,
                        index: idx,
                      });
                      setLifePanelOpen(true);
                      setMoreGalleryPeriodId(null);
                    }}
                    className="group relative flex flex-col bg-transparent p-2.5 text-left transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    {/* Crisp 1px white corner L-brackets */}
                    <span
                      className={`doc-bracket-glow pointer-events-none absolute top-0 left-0 h-3.5 w-3.5 border-t border-l transition-colors ${
                        isSelected
                          ? "border-white"
                          : "border-slate-50/55 group-hover:border-white"
                      }`}
                    />
                    <span
                      className={`doc-bracket-glow pointer-events-none absolute top-0 right-0 h-3.5 w-3.5 border-t border-r transition-colors ${
                        isSelected
                          ? "border-white"
                          : "border-slate-50/55 group-hover:border-white"
                      }`}
                    />
                    <span
                      className={`doc-bracket-glow pointer-events-none absolute bottom-0 left-0 h-3.5 w-3.5 border-b border-l transition-colors ${
                        isSelected
                          ? "border-white"
                          : "border-slate-50/55 group-hover:border-white"
                      }`}
                    />
                    <span
                      className={`doc-bracket-glow pointer-events-none absolute right-0 bottom-0 h-3.5 w-3.5 border-r border-b transition-colors ${
                        isSelected
                          ? "border-white"
                          : "border-slate-50/55 group-hover:border-white"
                      }`}
                    />

                    {/* Clean 4:3 Image with Subtle Hover Zoom */}
                    <div className="overflow-hidden bg-black/80">
                      <SpeciesImageFrame
                        specimen={spec}
                        className="aspect-[4/3] w-full transition-transform duration-300 group-hover:scale-105"
                        iconSize={36}
                      />
                    </div>

                    {/* Uppercase Name, Subtitle & LIVED Line */}
                    <div className="mt-2.5 px-0.5">
                      <h3 className="doc-font doc-glow truncate text-sm font-bold tracking-[0.1em] uppercase">
                        {spec.name}
                      </h3>
                      <p className="mt-0.5 truncate font-mono text-[10px] tracking-[0.14em] text-white/55 uppercase">
                        {spec.classification}
                      </p>
                      <p className="mt-1.5 truncate font-mono text-[10px] tracking-[0.1em] text-white/80 uppercase">
                        LIVED: {spec.lived}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Open, Airy Frameless Bottom Chronometer anchored on a soft feathered dark gradient */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-6 pt-10 pb-3">
        {/* Unified Row Directly Above Timeline Track: Era Readout (left) + Play / Jump to... (right) */}
        <div className="mb-3 flex items-end justify-between gap-4">
          {/* Bottom-left borderless era readout locked cleanly above the timeline */}
          <div
            className={`pointer-events-none max-w-[420px] transition-all duration-300 ease-in-out ${
              sidebarOpen ? "lg:pl-[284px]" : ""
            }`}
          >
            <p className="mb-1.5 text-xs leading-relaxed text-slate-200/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
              {nearestStop.summary}
            </p>

            <div className="mb-1 flex items-center gap-3 font-mono text-[11px] text-slate-300 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
              <span className="inline-flex items-center gap-1">
                <Thermometer size={12} className="text-orange-400" />
                ~{nearestStop.avgTempC}°C avg
              </span>
              <span className="inline-flex items-center gap-1">
                <Wind size={12} className="text-emerald-400" />
                {nearestStop.oxygenPct}% O₂
              </span>
            </div>

            <h1 className="text-2xl font-black tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] sm:text-3xl">
              {formatMyaHeadline(selectedMya)}
            </h1>
            <p className="mt-0.5 text-sm font-semibold text-amber-300 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
              {epochInfo.epoch}
              {isOnMilestone && (
                <>
                  <span className="mx-2 text-white/40">•</span>
                  <span className="text-slate-200">{nearestStop.milestone}</span>
                </>
              )}
            </p>
          </div>

          <div
            ref={jumpMenuRef}
            className="pointer-events-auto relative flex shrink-0 flex-col items-end"
          >
            {jumpMenuOpen && (
              <div className="sidebar-scroll mb-2 max-h-[58vh] w-80 max-w-[calc(100vw-2.5rem)] overflow-y-auto rounded-2xl border border-white/15 bg-slate-950/90 p-1.5 shadow-2xl backdrop-blur-xl">
                {PREHISTORIC_STOPS.map((stop) => {
                  const isActive = Math.abs(stop.mya - selectedMya) <= 1;
                  return (
                    <button
                      key={stop.id}
                      type="button"
                      onClick={() => handleJumpToMya(stop.mya, true)}
                      className={`flex w-full flex-col gap-0.5 rounded-xl px-3 py-2 text-left transition-colors ${
                        isActive
                          ? "bg-emerald-500/20 text-emerald-200"
                          : "text-slate-200 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: stop.color }}
                          />
                          <span className="truncate text-xs font-bold">
                            {stop.milestone}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-slate-400">
                          {stop.period} · {stop.ageLabel}
                        </span>
                      </div>
                      <p className="pl-4 text-[11px] leading-snug text-slate-400">
                        {stop.shortNote}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center gap-2">
              {isImpactSlowMo && (
                <div className="inline-flex items-center gap-2 rounded-xl border border-amber-400/35 bg-slate-950/55 px-3 py-1.5 text-xs font-semibold text-amber-200 shadow-lg backdrop-blur-md">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
                  <span>{impactStageLabel}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? "Pause timeline" : "Play timeline"}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold shadow-lg backdrop-blur-md transition-all ${
                  isPlaying
                    ? "border-amber-400/45 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30"
                    : "border-white/15 bg-slate-950/55 text-white hover:border-white/35 hover:bg-slate-900/75"
                }`}
              >
                {isPlaying ? (
                  <>
                    <Pause size={13} className="fill-current" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play size={13} className="fill-current text-emerald-400" />
                    <span>Play</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setJumpMenuOpen((prev) => !prev);
                  setSitesPanelOpen(false);
                }}
                aria-expanded={jumpMenuOpen}
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/55 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg backdrop-blur-md transition-all hover:border-white/35 hover:bg-slate-900/75"
              >
                <Sparkles size={13} className="text-emerald-400" />
                <span>Jump to...</span>
                <ChevronUp
                  size={14}
                  className={`text-slate-400 transition-transform ${
                    jumpMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Timeline Track */}
        <div className="pointer-events-auto relative">
          {/* Frameless Floating Hover Tooltip above cursor/target */}
          {hoverTooltip && !isScrubbing && (
            <div
              style={{
                left: `${Math.max(8, Math.min(92, hoverTooltip.pct))}%`,
              }}
              className="pointer-events-none absolute -top-11 z-40 -translate-x-1/2 whitespace-nowrap text-center transition-opacity duration-150"
            >
              <p
                className={`font-mono text-[11px] font-bold tracking-wider drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)] ${
                  hoverTooltip.accent === "extinction"
                    ? "text-amber-300"
                    : "text-slate-50"
                }`}
              >
                {hoverTooltip.primary}
              </p>
              {hoverTooltip.secondary && (
                <p className="text-[10px] text-slate-300/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                  {hoverTooltip.secondary}
                </p>
              )}
            </div>
          )}

          <div
            ref={trackRef}
            onPointerDown={handleTrackPointerDown}
            onPointerMove={handleTrackPointerMove}
            onPointerUp={handleTrackPointerUp}
            onPointerCancel={handleTrackPointerUp}
            onPointerLeave={() => setHoverTooltip(null)}
            className="relative cursor-ew-resize select-none touch-none"
          >
            {/* Single Chicxulub Meteor Impact Marker at 66 Ma (Cretaceous | Pg boundary) */}
            {(() => {
              const pct66 = myaToPercent(66);
              const isKpgActive =
                isImpactSlowMo || Math.abs(selectedMya - 66) <= 4;
              return (
                <button
                  type="button"
                  aria-label="Jump to 66 Ma: Chicxulub Impact"
                  onPointerDown={(e) => e.stopPropagation()}
                  onMouseEnter={() =>
                    setHoverTooltip({
                      pct: pct66,
                      primary: "66 Ma · Chicxulub Impact",
                      secondary: "K–Pg Asteroid Strike & Mass Extinction",
                      accent: "extinction",
                    })
                  }
                  onMouseLeave={() => setHoverTooltip(null)}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleJumpToMya(66, true);
                  }}
                  style={{ left: `${pct66}%` }}
                  className="group absolute -top-6 z-20 flex -translate-x-1/2 flex-col items-center"
                >
                  {/* Minimal tilted glowing amber-white meteor streak fading up-right into space */}
                  <svg
                    width="22"
                    height="16"
                    viewBox="0 0 22 16"
                    className={`overflow-visible transition-transform group-hover:scale-115 ${
                      isKpgActive
                        ? "animate-pulse drop-shadow-[0_0_8px_rgba(255,159,67,0.95)]"
                        : "drop-shadow-[0_0_5px_rgba(255,159,67,0.75)]"
                    }`}
                  >
                    <defs>
                      <linearGradient
                        id="kpg-meteor-trail"
                        x1="0%"
                        y1="100%"
                        x2="100%"
                        y2="0%"
                      >
                        <stop offset="0%" stopColor="#FFF7E6" stopOpacity="1" />
                        <stop
                          offset="35%"
                          stopColor="#FF9F43"
                          stopOpacity="0.85"
                        />
                        <stop
                          offset="100%"
                          stopColor="#FF9F43"
                          stopOpacity="0"
                        />
                      </linearGradient>
                    </defs>
                    <line
                      x1="11"
                      y1="12"
                      x2="21"
                      y2="2"
                      stroke="url(#kpg-meteor-trail)"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <circle cx="11" cy="12" r="2.2" fill="#FFFDF5" />
                  </svg>
                  {/* Razor-thin 1px vertical amber hairline dropping straight onto the 66 Ma seam */}
                  <span className="-mt-1 h-4 w-[1px] bg-gradient-to-b from-[#FF9F43] to-transparent" />
                </button>
              );
            })()}

            {/* 14 Sleek Translucent Deep-Space Glass Period Segments */}
            <div className="relative flex h-[30px] w-full items-center gap-[2px]">
              {GEOLOGICAL_PERIODS.map((period) => {
                const widthPct =
                  ((period.startMya - period.endMya) / TIMELINE_MAX_MYA) * 100;
                const isActivePeriod =
                  epochInfo.period.toLowerCase() === period.id;
                const pal = PERIOD_GLASS_PALETTE[period.id] || {
                  top: period.color,
                  bottom: period.color,
                  accent: period.color,
                };

                return (
                  <button
                    key={period.id}
                    type="button"
                    aria-label={`${period.label} (${period.startMya}–${period.endMya} Ma)`}
                    onMouseEnter={() =>
                      setHoverTooltip({
                        pct: myaToPercent(
                          (period.startMya + period.endMya) / 2
                        ),
                        primary: `${period.label} · ${period.startMya}–${period.endMya} Ma`,
                        secondary: "Click to explore period",
                        accent: "period",
                      })
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectPeriod(period);
                    }}
                    style={{
                      width: `${widthPct}%`,
                      minWidth: period.id === "neogene" ? "22px" : undefined,
                      background: isActivePeriod
                        ? `linear-gradient(180deg, ${pal.top}e6 0%, ${pal.bottom}cc 100%)`
                        : `linear-gradient(180deg, ${pal.top}73 0%, ${pal.bottom}59 100%)`,
                      boxShadow: isActivePeriod
                        ? `0 0 16px ${pal.accent}70, inset 0 2px 0 ${pal.accent}`
                        : "inset 0 1px 0 rgba(255,255,255,0.22)",
                    }}
                    className={`group relative flex h-full items-center justify-center overflow-hidden rounded-[3px] px-0.5 text-[10px] font-semibold tracking-[0.04em] transition-all duration-200 ${
                      isActivePeriod
                        ? "z-10 -translate-y-[1px] text-white"
                        : "text-white/80 hover:z-10 hover:-translate-y-[1px] hover:text-white hover:brightness-125"
                    }`}
                  >
                    <span
                      className={`truncate ${
                        isActivePeriod
                          ? "drop-shadow-[0_0_8px_rgba(255,255,255,0.75)]"
                          : "group-hover:drop-shadow-[0_0_6px_rgba(255,255,255,0.6)]"
                      }`}
                    >
                      {period.shortLabel || period.label}
                    </span>
                  </button>
                );
              })}

              {/* Single Unified Ice-White Scanline Playhead (one clean diamond cap, zero extra dots) */}
              <div
                aria-hidden="true"
                style={{ left: `${knobPercent}%` }}
                className="pointer-events-none absolute -top-1.5 -bottom-1 z-30 flex -translate-x-1/2 flex-col items-center"
              >
                {isScrubbing && (
                  <span className="mb-1.5 -translate-y-1 rounded border border-white/20 bg-slate-950/85 px-1.5 py-0.5 font-mono text-[10px] font-bold whitespace-nowrap text-slate-50 shadow-lg backdrop-blur-md">
                    {selectedMya < 0.5
                      ? "Today"
                      : `${Math.round(selectedMya)} Ma`}
                  </span>
                )}
                <span className="h-[7px] w-[7px] rotate-45 bg-slate-50 shadow-[0_0_8px_rgba(220,245,255,0.95)]" />
                <span className="-mt-[2px] w-[1.5px] flex-1 bg-slate-50 shadow-[0_0_10px_rgba(220,245,255,0.85)]" />
              </div>
            </div>
          </div>

          {/* Clean Bottom Scale Ruler */}
          <div className="relative mt-1.5 h-5 w-full">
            {MINOR_RULER_TICKS.map((ma) => {
              const pct = myaToPercent(ma);
              const isMajor =
                ma === 1000 || ma === 540 || ma === 250 || ma === 66 || ma === 0;
              return (
                <span
                  key={ma}
                  style={{ left: `${pct}%` }}
                  className={`pointer-events-none absolute top-0 w-[1px] -translate-x-1/2 ${
                    isMajor ? "h-2 bg-white/35" : "h-1 bg-white/15"
                  }`}
                />
              );
            })}

            {TIMELINE_TICKS.map((tick) => {
              const pct = myaToPercent(tick.mya);
              const alignClass =
                tick.mya === TIMELINE_MAX_MYA
                  ? "translate-x-0"
                  : tick.mya === 0
                    ? "-translate-x-full"
                    : "-translate-x-1/2";
              const formattedLabel =
                tick.mya === 1000 || tick.mya === 0
                  ? tick.label
                  : `${tick.label} Ma`;
              const is66 = tick.mya === 66;
              return (
                <span
                  key={tick.label}
                  style={{
                    left: `${pct}%`,
                    color: is66 ? "#FFB36B" : undefined,
                  }}
                  className={`absolute top-2 whitespace-nowrap font-mono text-[10px] tracking-[0.14em] ${
                    is66 ? "font-semibold" : "text-white/45"
                  } ${alignClass}`}
                >
                  {formattedLabel}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default PrehistoricPage;
