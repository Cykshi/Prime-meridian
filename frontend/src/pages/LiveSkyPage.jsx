import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  Cloud,
  CloudOff,
  Compass,
  Crosshair,
  Grid,
  Loader2,
  MapPin,
  Orbit,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  Thermometer,
  Waves,
  X,
} from "lucide-react";
import {
  LIVE_SKY_PRESETS,
  PRECOMPUTED_STAR_BY_ID,
  azimuthToCompass,
  computeLiveSkyState,
  computeRiseSetInfo,
  describeWmoWeather,
  eqToHorizInto,
} from "../physics/skyAstronomy";
import {
  computeIssPassStatus,
  computeLocalAuroraProfile,
  fetchNoaaSpaceWeather,
  fetchTrackedSatellites,
  propagateTrackedSatellites,
} from "../features/sky/liveSkyData";
import { renderLiveSkyFrame } from "../features/sky/liveSkyRenderer";

const DOC_FONT = {
  fontFamily: '"Orbitron", system-ui, -apple-system, sans-serif',
};

const DOC_GLOW = {
  textShadow:
    "0 0 18px rgba(186, 230, 253, 0.52), 0 0 4px rgba(248, 250, 252, 0.8)",
};

const DOC_SUB_GLOW = {
  textShadow:
    "0 0 10px rgba(186, 230, 253, 0.28), 0 1px 3px rgba(0, 0, 0, 0.92)",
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

function formatLatLon(lat, lng) {
  const latDir = lat >= 0 ? "N" : "S";
  const lngDir = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(2)}° ${latDir}, ${Math.abs(lng).toFixed(2)}° ${lngDir}`;
}

function formatCityLocalTime(date, timezone) {
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
      timeZone: timezone || "UTC",
      timeZoneName: "short",
    }).format(date);
  } catch {
    return `${date.toISOString().slice(11, 19)} UTC`;
  }
}

function formatOffsetLabel(offsetMinutes) {
  if (offsetMinutes === 0) return "LIVE";
  const sign = offsetMinutes > 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return m === 0 ? `${sign}${h}h` : `${sign}${h}h ${m}m`;
}

function LiveSkyPage() {
  // Default city: Tromsø (or Tokyo — index 4 is Tokyo; let's start at Tokyo with Arctic presets one click away)
  const [city, setCity] = useState(
    () => LIVE_SKY_PRESETS.find((p) => p.id === "tokyo") || LIVE_SKY_PRESETS[0]
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [timeOffsetMin, setTimeOffsetMin] = useState(0);

  // Live weather state from Open-Meteo
  const [weather, setWeather] = useState({
    cloudCoverPct: 0,
    tempC: null,
    weatherCode: null,
    loading: false,
  });

  // Live CelesTrak TLE satellites & NOAA SWPC space weather (cached in liveSkyData.js)
  const [trackedTles, setTrackedTles] = useState([]);
  const [spaceWeather, setSpaceWeather] = useState(null);

  // Search state (Open-Meteo free geocoding API)
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [geoStatus, setGeoStatus] = useState("");

  // Display toggles (Light Pollution defaults to City Sky for urban cities, Dark Sky for Arctic/Atacama)
  const [showConstellations, setShowConstellations] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [showClouds, setShowClouds] = useState(true);
  const [showAurora, setShowAurora] = useState(true);
  const [darkSky, setDarkSky] = useState(false);

  // Inspected celestial object (Sun, Moon, planet, satellite, or ANY catalog star)
  const [selectedObjId, setSelectedObjId] = useState(null);
  const [viewHudAngles, setViewHudAngles] = useState({ az: 180, alt: 16 });

  const canvasRef = useRef(null);
  const searchBoxRef = useRef(null);
  const hitTargetsRef = useRef([]);
  const hoveredIdRef = useRef(null);
  const viewRef = useRef({
    viewAzRad: Math.PI, // Start facing South (180°) tilted 16° upward so horizon & compass ruler sit cleanly in view
    viewAltRad: (16 * Math.PI) / 180,
    fovDeg: 78,
  });
  const optionsRef = useRef({
    showConstellations,
    showLabels,
    showGrid,
    showClouds,
    showAurora,
    darkSky,
    terrainType: "city",
    cloudCoverPct: 0,
    selectedId: null,
    hoveredId: null,
    satellites: [],
    auroraProfile: null,
  });

  const isLive = timeOffsetMin === 0;
  const effectiveDate = useMemo(
    () => new Date(nowMs + timeOffsetMin * 60 * 1000),
    [nowMs, timeOffsetMin]
  );

  // Real-time ticking clock (1s interval = 1Hz satellite/astronomy updates)
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Fetch cached CelesTrak TLEs (30m TTL) & NOAA SWPC space weather (15m TTL) once on mount
  useEffect(() => {
    let active = true;
    fetchTrackedSatellites().then((sats) => {
      if (active) setTrackedTles(sats);
    });
    fetchNoaaSpaceWeather().then((sw) => {
      if (active) setSpaceWeather(sw);
    });
    return () => {
      active = false;
    };
  }, []);

  // Live astronomy calculation for active city & timestamp
  const skyState = useMemo(
    () => computeLiveSkyState(city.lat, city.lng, effectiveDate),
    [city.lat, city.lng, effectiveDate]
  );

  // Propagate ISS, Tiangong & Hubble at 1Hz
  const liveSatellites = useMemo(
    () => propagateTrackedSatellites(trackedTles, city.lat, city.lng, effectiveDate),
    [trackedTles, city.lat, city.lng, effectiveDate]
  );

  // Compute ISS pass status (refreshes per minute or city/offset change so pass scan never runs every second)
  const passMinuteBucket = Math.floor(effectiveDate.getTime() / 60000);
  const issPassStatus = useMemo(
    () =>
      computeIssPassStatus(
        trackedTles,
        city.lat,
        city.lng,
        new Date(passMinuteBucket * 60000)
      ),
    [trackedTles, city.lat, city.lng, passMinuteBucket]
  );

  // Compute live NOAA SWPC aurora profile for current city
  const auroraProfile = useMemo(
    () => computeLocalAuroraProfile(spaceWeather, city.lat, city.lng),
    [spaceWeather, city.lat, city.lng]
  );

  const skyStateRef = useRef(skyState);
  useEffect(() => {
    skyStateRef.current = skyState;
  }, [skyState]);

  const resolvedTerrainType =
    city.terrainType || (Math.abs(city.lat) >= 62 ? "arctic" : "city");

  useEffect(() => {
    optionsRef.current = {
      showConstellations,
      showLabels,
      showGrid,
      showClouds,
      showAurora,
      darkSky,
      terrainType: resolvedTerrainType,
      cloudCoverPct: weather.cloudCoverPct,
      selectedId: selectedObjId,
      hoveredId: hoveredIdRef.current,
      satellites: liveSatellites,
      auroraProfile,
    };
  }, [
    showConstellations,
    showLabels,
    showGrid,
    showClouds,
    showAurora,
    darkSky,
    resolvedTerrainType,
    weather.cloudCoverPct,
    selectedObjId,
    liveSatellites,
    auroraProfile,
  ]);

  // Fetch live Open-Meteo cloud cover, temperature & timezone whenever city changes
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadWeather() {
      setWeather((prev) => ({ ...prev, loading: true }));
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat.toFixed(
          4
        )}&longitude=${city.lng.toFixed(
          4
        )}&current=cloud_cover,temperature_2m,weather_code&timezone=auto`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!active) return;

        const cur = data?.current || {};
        setWeather({
          cloudCoverPct:
            typeof cur.cloud_cover === "number" ? Math.round(cur.cloud_cover) : 0,
          tempC:
            typeof cur.temperature_2m === "number"
              ? Math.round(cur.temperature_2m * 10) / 10
              : null,
          weatherCode:
            typeof cur.weather_code === "number" ? cur.weather_code : null,
          loading: false,
        });

        if (data?.timezone && data.timezone !== city.timezone) {
          setCity((prev) =>
            prev.lat === city.lat && prev.lng === city.lng
              ? { ...prev, timezone: data.timezone }
              : prev
          );
        }
      } catch {
        if (active) {
          setWeather((prev) => ({ ...prev, loading: false }));
        }
      }
    }

    loadWeather();
    return () => {
      active = false;
      controller.abort();
    };
  }, [city.lat, city.lng, city.timezone]);

  // Debounced Open-Meteo Geocoding city search (zero API keys)
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      return undefined;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      try {
        const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
          trimmed
        )}&count=6&language=en&format=json`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setSearchResults(Array.isArray(data?.results) ? data.results : []);
        setSearchOpen(true);
      } catch {
        setSearchResults([]);
      } finally {
        setSearchLoading(false);
      }
    }, 260);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  // Close search dropdown on outside click or Escape
  useEffect(() => {
    if (!searchOpen) return undefined;
    const handlePointer = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setSearchOpen(false);
    };
    document.addEventListener("pointerdown", handlePointer);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      window.removeEventListener("keydown", handleKey);
    };
  }, [searchOpen]);

  // 60fps Interactive Sky Dome Canvas Loop + Drag/Zoom/Click Hit-Testing
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let viewW = 1;
    let viewH = 1;

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      viewW = Math.max(1, rect.width);
      viewH = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const nextW = Math.max(1, Math.floor(viewW * dpr));
      const nextH = Math.max(1, Math.floor(viewH * dpr));
      if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncSize();
    window.addEventListener("resize", syncSize);

    let isDragging = false;
    let downX = 0;
    let downY = 0;
    let lastX = 0;
    let lastY = 0;
    let totalMove = 0;
    let lastHudSync = 0;
    let lastHoverCheck = 0;

    const syncHudAngles = (force = false) => {
      const now = performance.now();
      if (!force && now - lastHudSync < 80) return;
      lastHudSync = now;
      const azDeg = Math.round(
        (((viewRef.current.viewAzRad * 180) / Math.PI) % 360 + 360) % 360
      );
      const altDeg = Math.round((viewRef.current.viewAltRad * 180) / Math.PI);
      setViewHudAngles({ az: azDeg, alt: altDeg });
    };

    const findHitTarget = (clientX, clientY) => {
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const targets = hitTargetsRef.current;
      let bestId = null;
      let bestScore = Infinity;

      // Nearest-target picking within 18px hit radius with subtle priority bias for major bodies
      for (let i = 0; i < targets.length; i += 1) {
        const t = targets[i];
        const dx = x - t.x;
        const dy = y - t.y;
        const dSq = dx * dx + dy * dy;
        const rSq = t.hitRadius * t.hitRadius;
        if (dSq <= rSq) {
          const score = Math.sqrt(dSq) - t.priority * 3.5;
          if (score < bestScore) {
            bestScore = score;
            bestId = t.id;
          }
        }
      }
      return bestId;
    };

    const handlePointerDown = (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      isDragging = true;
      downX = e.clientX;
      downY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      totalMove = 0;
      hoveredIdRef.current = null;
      optionsRef.current.hoveredId = null;
      canvas.setPointerCapture?.(e.pointerId);
      canvas.style.cursor = "grabbing";
    };

    const handlePointerMove = (e) => {
      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        totalMove += Math.hypot(dx, dy);

        const sensitivity = ((viewRef.current.fovDeg / 78) * 0.0032);
        // Dragging right pulls the sky rightward -> looking slightly left (natural panorama feel)
        viewRef.current.viewAzRad =
          (viewRef.current.viewAzRad - dx * sensitivity + Math.PI * 2) %
          (Math.PI * 2);
        viewRef.current.viewAltRad = Math.max(
          0,
          Math.min(Math.PI * 0.5, viewRef.current.viewAltRad + dy * sensitivity)
        );
        syncHudAngles(false);
        return;
      }

      // Throttled zero-re-render hover lock-on check (updates ref directly for canvas reticle)
      const now = performance.now();
      if (now - lastHoverCheck < 32) return;
      lastHoverCheck = now;

      const hitId = findHitTarget(e.clientX, e.clientY);
      if (hitId !== hoveredIdRef.current) {
        hoveredIdRef.current = hitId;
        optionsRef.current.hoveredId = hitId;
        canvas.style.cursor = hitId ? "pointer" : "grab";
      }
    };

    const handlePointerUp = (e) => {
      if (!isDragging) return;
      isDragging = false;
      syncHudAngles(true);

      // Ignore drags: only select if pointer moved < 5px between pointerdown & pointerup
      if (totalMove < 5 && Math.hypot(e.clientX - downX, e.clientY - downY) < 5) {
        const hitId = findHitTarget(e.clientX, e.clientY);
        setSelectedObjId(hitId || null);
        hoveredIdRef.current = hitId || null;
        optionsRef.current.hoveredId = hitId || null;
        canvas.style.cursor = hitId ? "pointer" : "grab";
      } else {
        canvas.style.cursor = "grab";
      }
    };

    const handlePointerLeave = () => {
      if (!isDragging && hoveredIdRef.current !== null) {
        hoveredIdRef.current = null;
        optionsRef.current.hoveredId = null;
        canvas.style.cursor = "grab";
      }
    };

    const handleWheel = (e) => {
      e.preventDefault();
      const delta = e.deltaY * 0.05;
      viewRef.current.fovDeg = Math.max(
        35,
        Math.min(115, viewRef.current.fovDeg + delta)
      );
    };

    canvas.style.cursor = "grab";
    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointerleave", handlePointerLeave);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    canvas.addEventListener("wheel", handleWheel, { passive: false });

    let rafId = null;

    const loop = () => {
      if (!document.hidden) {
        // High-resolution continuous time in seconds for organic 60fps star scintillation & aurora
        const elapsedSec = performance.now() * 0.001;
        renderLiveSkyFrame(
          ctx,
          viewW,
          viewH,
          skyStateRef.current,
          viewRef.current,
          optionsRef.current,
          hitTargetsRef.current,
          elapsedSec
        );
      }
      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", syncSize);
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointerleave", handlePointerLeave);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      canvas.removeEventListener("wheel", handleWheel);
    };
  }, []);

  const selectCity = useCallback((nextCity) => {
    setCity(nextCity);
    // Auto-select Dark Sky for Arctic/remote observatory sites, City Sky for urban cities
    setDarkSky(Boolean(nextCity.defaultDarkSky));
    setSelectedObjId(null);
    setSearchOpen(false);
    setSearchQuery("");
    setGeoStatus("");
  }, []);

  const handleMyLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoStatus("Geolocation unavailable in this browser.");
      return;
    }
    setGeoStatus("Locating...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setCity({
          id: "my-location",
          name: "My Location",
          country: formatLatLon(lat, lng),
          lat,
          lng,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        });
        setSelectedObjId(null);
        setGeoStatus("");
      },
      () => {
        setGeoStatus("Location permission denied — try searching any city.");
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }, []);

  // Resolve live inspected object (Sun, Moon, planets, tracked satellites, or ANY catalog star)
  const inspectedObj = useMemo(() => {
    if (!selectedObjId) return null;
    if (selectedObjId === "sun") return skyState.sun;
    if (selectedObjId === "moon") return skyState.moon;
    const planet = skyState.planets.find((p) => p.id === selectedObjId);
    if (planet) return planet;
    const sat = liveSatellites.find((s) => s.id === selectedObjId);
    if (sat) return sat;
    const star = PRECOMPUTED_STAR_BY_ID.get(selectedObjId);
    if (star) {
      const horiz = { altRad: 0, azRad: 0 };
      eqToHorizInto(
        star.raRad,
        star.sinDec,
        star.cosDec,
        skyState.sinLat,
        skyState.cosLat,
        skyState.lstRad,
        horiz
      );
      return {
        id: star.id,
        name: star.displayName,
        designation: star.name ? star.designation : null,
        type: star.type,
        spectralClass: star.spectralClass,
        mag: star.mag,
        raHours: star.raHours,
        decDeg: star.decDeg,
        raStr: star.raStr,
        decStr: star.decStr,
        altDeg: (horiz.altRad * 180) / Math.PI,
        azDeg: (((horiz.azRad * 180) / Math.PI) % 360 + 360) % 360,
        color: star.color,
        isStar: true,
      };
    }
    return null;
  }, [selectedObjId, skyState, liveSatellites]);

  const riseSetInfo = useMemo(() => {
    if (!inspectedObj || inspectedObj.isSatellite) return null;
    return computeRiseSetInfo(
      inspectedObj,
      city.lat,
      city.lng,
      effectiveDate,
      city.timezone
    );
  }, [inspectedObj, city.lat, city.lng, effectiveDate, city.timezone]);

  const overheadSatellites = useMemo(
    () => liveSatellites.filter((s) => s.isVisible),
    [liveSatellites]
  );

  const localTimeStr = formatCityLocalTime(effectiveDate, city.timezone);
  const weatherSummary = describeWmoWeather(weather.weatherCode);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#060b16] text-white select-none">
      {/* Interactive 60fps 360° Grounded Surface Sky Dome Canvas */}
      <canvas
        ref={canvasRef}
        aria-label={`Live sky view from ${city.name}`}
        className="block h-full w-full touch-none"
      />

      {/* Side Observatory Elevation Ruler & ALT / AZ Readout */}
      <div
        aria-label="Observatory elevation and azimuth readout"
        className="pointer-events-none fixed top-1/2 left-5 z-20 hidden -translate-y-1/2 items-center gap-2.5 sm:flex"
      >
        {/* Vertical 0°–90° Elevation Scale */}
        <div className="relative flex h-36 flex-col justify-between border-l border-white/20 pl-1.5">
          {[90, 60, 30, 0].map((deg) => (
            <div key={deg} className="flex items-center gap-1">
              <span className="-ml-1.5 h-px w-2 bg-white/40" />
              <span
                className="font-mono text-[9px] text-white/45"
                style={DOC_SUB_GLOW}
              >
                {deg}°
              </span>
            </div>
          ))}
          {/* Live Altitude Pointer Marker */}
          <div
            className="absolute -left-[4px] flex items-center transition-[top] duration-75"
            style={{
              top: `${Math.max(0, Math.min(100, (1 - viewHudAngles.alt / 90) * 100))}%`,
              transform: "translateY(-50%)",
            }}
          >
            <span className="h-1.5 w-3 rounded-r-full bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.9)]" />
          </div>
        </div>

        {/* Crisp Frameless ALT / AZ Numeric Telemetry */}
        <div
          className="space-y-1 font-mono text-[10px] tracking-[0.14em] uppercase"
          style={DOC_SUB_GLOW}
        >
          <div>
            <span className="text-white/45">ALT </span>
            <span className="font-semibold text-sky-100">
              +{String(viewHudAngles.alt).padStart(2, "0")}°
            </span>
          </div>
          <div>
            <span className="text-white/45">AZ </span>
            <span className="font-semibold text-white">
              {String(viewHudAngles.az).padStart(3, "0")}°{" "}
              <span className="text-sky-300">
                {azimuthToCompass(viewHudAngles.az)}
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Top-Left Frameless City, Local Time, Sky Phase & Weather Readout */}
      <div className="pointer-events-none fixed top-16 left-6 z-20 flex max-w-[300px] flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.18em] uppercase backdrop-blur-md ${skyState.skyPhase.badgeClass}`}
          >
            {skyState.skyPhase.label}
          </span>
          <span
            className="font-mono text-[10px] tracking-[0.16em] text-sky-200/75 uppercase"
            style={DOC_SUB_GLOW}
          >
            OBSERVATORY
          </span>
        </div>

        <h1
          className="text-xl font-bold tracking-[0.1em] text-white uppercase"
          style={{ ...DOC_FONT, ...DOC_GLOW }}
        >
          {city.name}
        </h1>

        <div
          className="space-y-0.5 font-mono text-[11px] text-slate-200/90"
          style={DOC_SUB_GLOW}
        >
          <p className="flex items-center gap-1.5 text-white/75">
            <MapPin className="h-3 w-3 text-sky-300" />
            <span>
              {city.country} · {formatLatLon(city.lat, city.lng)}
            </span>
          </p>
          <p className="text-xs font-semibold tracking-wider text-sky-100">
            {localTimeStr}
            {!isLive && (
              <span className="ml-2 text-[10px] text-amber-300">
                ({formatOffsetLabel(timeOffsetMin)})
              </span>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-slate-200/85">
            <span className="inline-flex items-center gap-1">
              <Thermometer className="h-3 w-3 text-amber-300" />
              {weather.tempC !== null ? `${weather.tempC}°C` : "--°C"}
            </span>
            <span className="inline-flex items-center gap-1">
              <Cloud className="h-3 w-3 text-sky-300" />
              {weather.cloudCoverPct}% Clouds · {weatherSummary}
            </span>
          </div>

          {/* Compact Aurora KP & Live ISS Status Chips */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {auroraProfile?.visible && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-emerald-200 uppercase backdrop-blur-md">
                <Waves className="h-3 w-3 text-emerald-300" />
                AURORA · KP {auroraProfile.kp.toFixed(1)} ·{" "}
                {auroraProfile.probabilityPct}%
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] tracking-wider uppercase backdrop-blur-md ${
                overheadSatellites.length > 0
                  ? "border-sky-300/45 bg-sky-400/20 font-semibold text-sky-100"
                  : "border-white/15 bg-black/45 text-slate-300/80"
              }`}
            >
              <Orbit className="h-3 w-3 text-sky-300" />
              {overheadSatellites.length > 0
                ? `${overheadSatellites[0].name} · OVERHEAD (${Math.round(
                    overheadSatellites[0].altDeg
                  )}°)`
                : issPassStatus.label}
            </span>
          </div>
          {geoStatus && (
            <p className="pt-0.5 text-[10px] text-amber-200/90">{geoStatus}</p>
          )}
        </div>
      </div>

      {/* Top-Right Frameless City Search, My Location & Single-Row Quick Presets */}
      <div className="pointer-events-none fixed top-4 right-5 z-30 flex max-w-[min(780px,calc(100vw-5.5rem))] flex-col items-end gap-2">
        <div className="pointer-events-auto flex items-center gap-2">
          {/* City Search Bar */}
          <div ref={searchBoxRef} className="relative">
            <div className="flex items-center gap-2 rounded-full border border-white/20 bg-slate-950/65 px-3 py-1.5 backdrop-blur-md transition focus-within:border-sky-300/70">
              {searchLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-300" />
              ) : (
                <Search className="h-3.5 w-3.5 text-slate-300" />
              )}
              <input
                type="search"
                value={searchQuery}
                onFocus={() => {
                  if (searchResults.length > 0) setSearchOpen(true);
                }}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  if (val.trim().length < 2) {
                    setSearchResults([]);
                    setSearchLoading(false);
                    setSearchOpen(false);
                  }
                }}
                placeholder="Search any city on Earth..."
                aria-label="Search any city worldwide"
                className="w-44 bg-transparent font-mono text-[11px] text-white placeholder:text-slate-400 focus:outline-none sm:w-56"
              />
            </div>

            {searchOpen && searchResults.length > 0 && (
              <div className="absolute right-0 mt-1.5 w-72 overflow-hidden rounded-xl border border-white/20 bg-slate-950/92 p-1 shadow-2xl backdrop-blur-xl">
                <div className="max-h-64 space-y-0.5 overflow-y-auto pr-1">
                  {searchResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        selectCity({
                          id: String(item.id),
                          name: item.name,
                          country: [item.admin1, item.country]
                            .filter(Boolean)
                            .join(", "),
                          lat: item.latitude,
                          lng: item.longitude,
                          timezone: item.timezone || "UTC",
                        })
                      }
                      className="flex w-full flex-col rounded-lg px-2.5 py-2 text-left transition hover:bg-white/10"
                    >
                      <span className="font-mono text-xs font-semibold text-white">
                        {item.name}
                      </span>
                      <span className="truncate text-[11px] text-slate-400">
                        {[item.admin1, item.country].filter(Boolean).join(", ")} ·{" "}
                        {formatLatLon(item.latitude, item.longitude)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* My Location Button */}
          <button
            type="button"
            onClick={handleMyLocation}
            title="Use my current browser location"
            className="flex items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/65 px-3 py-1.5 font-mono text-[10px] font-medium tracking-wider text-sky-100 uppercase backdrop-blur-md transition hover:border-sky-300/60 hover:bg-sky-400/15"
          >
            <Crosshair className="h-3.5 w-3.5 text-sky-300" />
            <span>My Location</span>
          </button>
        </div>

        {/* Single Clean Row: North Pole + 8 Top Global Cities */}
        <div className="pointer-events-auto flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {LIVE_SKY_PRESETS.map((preset) => {
            const isActive = city.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => selectCity(preset)}
                className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] tracking-wider uppercase backdrop-blur-md transition ${
                  isActive
                    ? "border-sky-300/65 bg-sky-400/20 text-white shadow-[0_0_12px_rgba(56,189,248,0.25)]"
                    : "border-white/15 bg-black/45 text-slate-300/80 hover:border-white/35 hover:text-white"
                }`}
              >
                {preset.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Right-Rail Frameless Celestial Object Readout Card (click any Sun, Moon, planet, or bright star) */}
      {inspectedObj && (
        <div className="pointer-events-none fixed top-28 right-6 bottom-36 z-20 flex w-[310px] items-center p-1.5">
          <div className="pointer-events-auto relative w-full bg-slate-950/55 px-3.5 py-3 backdrop-blur-md">
            <HairlineBrackets size="w-3 h-3" />
            <div className="mb-1 flex items-center justify-between">
              <span className="font-mono text-[10px] tracking-[0.2em] text-sky-200/85 uppercase">
                {inspectedObj.type}
              </span>
              <button
                type="button"
                onClick={() => setSelectedObjId(null)}
                aria-label="Close celestial readout"
                className="text-white/65 transition hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{
                  backgroundColor: inspectedObj.color || "#f8fafc",
                  boxShadow: `0 0 10px ${inspectedObj.color || "#f8fafc"}`,
                }}
              />
              <h2
                className="text-base font-bold tracking-[0.12em] text-white uppercase"
                style={{ ...DOC_FONT, ...DOC_GLOW }}
              >
                {inspectedObj.name}
              </h2>
            </div>

            <div className="mt-3 space-y-1.5 font-mono text-[11px] text-white/95">
              {inspectedObj.isSatellite ? (
                <>
                  <p style={DOC_SUB_GLOW}>
                    <span className="text-white/55">NORAD ID: </span>
                    {inspectedObj.catnr}
                  </p>
                  <p style={DOC_SUB_GLOW}>
                    <span className="text-white/55">ALTITUDE: </span>
                    {inspectedObj.altDeg.toFixed(1)}°
                  </p>
                  <p style={DOC_SUB_GLOW}>
                    <span className="text-white/55">AZIMUTH: </span>
                    {inspectedObj.azDeg.toFixed(1)}° (
                    {azimuthToCompass(inspectedObj.azDeg)})
                  </p>
                  <p style={DOC_SUB_GLOW}>
                    <span className="text-white/55">SPEED: </span>
                    {inspectedObj.speedKms.toFixed(2)} km/s
                  </p>
                  <p style={DOC_SUB_GLOW}>
                    <span className="text-white/55">DISTANCE: </span>
                    {inspectedObj.rangeKm.toLocaleString()} km
                  </p>
                </>
              ) : (
                <>
                  {inspectedObj.designation && (
                    <p style={DOC_SUB_GLOW}>
                      <span className="text-white/55">CATALOG: </span>
                      {inspectedObj.designation}
                    </p>
                  )}
                  {inspectedObj.spectralClass && (
                    <p style={DOC_SUB_GLOW}>
                      <span className="text-white/55">SPECTRAL: </span>
                      {inspectedObj.spectralClass}
                    </p>
                  )}
                  <p style={DOC_SUB_GLOW}>
                    <span className="text-white/55">APPARENT MAG: </span>
                    {typeof inspectedObj.mag === "number"
                      ? `Mag ${inspectedObj.mag.toFixed(2)}`
                      : "—"}
                  </p>
                  <p style={DOC_SUB_GLOW}>
                    <span className="text-white/55">ALTITUDE: </span>
                    {inspectedObj.altDeg.toFixed(1)}°
                  </p>
                  <p style={DOC_SUB_GLOW}>
                    <span className="text-white/55">AZIMUTH: </span>
                    {inspectedObj.azDeg.toFixed(1)}° (
                    {azimuthToCompass(inspectedObj.azDeg)})
                  </p>
                  {inspectedObj.raStr && inspectedObj.decStr && (
                    <p style={DOC_SUB_GLOW}>
                      <span className="text-white/55">RA / DEC: </span>
                      {inspectedObj.raStr} · {inspectedObj.decStr}
                    </p>
                  )}
                  {inspectedObj.id === "moon" && (
                    <p style={DOC_SUB_GLOW}>
                      <span className="text-white/55">ILLUMINATION: </span>
                      {inspectedObj.illuminationPct}% · {inspectedObj.phaseName}
                    </p>
                  )}
                  {riseSetInfo && (
                    <>
                      <p style={DOC_SUB_GLOW}>
                        <span className="text-white/55">NEXT RISE: </span>
                        {riseSetInfo.rise}
                      </p>
                      <p style={DOC_SUB_GLOW}>
                        <span className="text-white/55">NEXT SET: </span>
                        {riseSetInfo.set}
                      </p>
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Minimalist Control Bar: Time Scrub (-12h -> +12h), LIVE Badge & Sky Toggles */}
      <div className="pointer-events-none fixed inset-x-4 bottom-5 z-30 flex flex-col items-center gap-2">
        {/* Compact Time-Scrub Strip (-12h to +12h) */}
        <div className="pointer-events-auto flex w-full max-w-xl items-center gap-3 rounded-full border border-white/15 bg-slate-950/60 px-4 py-1.5 backdrop-blur-md">
          <span className="font-mono text-[10px] tracking-wider text-slate-400">
            -12h
          </span>
          <input
            type="range"
            min={-720}
            max={720}
            step={5}
            value={timeOffsetMin}
            onChange={(e) => setTimeOffsetMin(Number(e.target.value))}
            aria-label="Scrub sky time between minus 12 hours and plus 12 hours"
            className="h-1 flex-1 cursor-ew-resize accent-sky-400"
          />
          <span className="font-mono text-[10px] tracking-wider text-slate-400">
            +12h
          </span>

          {!isLive && (
            <button
              type="button"
              onClick={() => setTimeOffsetMin(0)}
              className="flex items-center gap-1 rounded-full border border-amber-300/45 bg-amber-400/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-amber-100 uppercase transition hover:bg-amber-400/25"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset to Live</span>
            </button>
          )}
        </div>

        {/* Toggle Bar: Constellations, Labels, Alt/Az Grid, Live Clouds / Clear Sky & LIVE Indicator */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowConstellations((v) => !v)}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10px] tracking-wider uppercase backdrop-blur-md transition ${
              showConstellations
                ? "border-sky-300/55 bg-sky-400/20 text-sky-50"
                : "border-white/15 bg-black/50 text-slate-300/75 hover:border-white/35 hover:text-white"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-sky-300" />
            <span>Constellations</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10px] tracking-wider uppercase backdrop-blur-md transition ${
              showLabels
                ? "border-sky-300/55 bg-sky-400/20 text-sky-50"
                : "border-white/15 bg-black/50 text-slate-300/75 hover:border-white/35 hover:text-white"
            }`}
          >
            <Tag className="h-3.5 w-3.5 text-sky-300" />
            <span>Labels</span>
          </button>

          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10px] tracking-wider uppercase backdrop-blur-md transition ${
              showGrid
                ? "border-sky-300/55 bg-sky-400/20 text-sky-50"
                : "border-white/15 bg-black/50 text-slate-300/75 hover:border-white/35 hover:text-white"
            }`}
          >
            <Grid className="h-3.5 w-3.5 text-sky-300" />
            <span>Alt/Az Grid</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAurora((v) => !v)}
            title="Toggle real-time NOAA SWPC aurora curtains"
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10px] tracking-wider uppercase backdrop-blur-md transition ${
              showAurora
                ? "border-emerald-400/55 bg-emerald-500/20 text-emerald-100"
                : "border-white/15 bg-black/50 text-slate-300/75 hover:border-white/35 hover:text-white"
            }`}
          >
            <Waves className="h-3.5 w-3.5 text-emerald-300" />
            <span>Aurora</span>
          </button>

          <button
            type="button"
            onClick={() => setDarkSky((v) => !v)}
            title={
              darkSky
                ? "Dark Sky (Bortle 1) — click to preview City Sky light pollution"
                : "City Sky light pollution — click for Bortle 1 Dark Sky"
            }
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10px] tracking-wider uppercase backdrop-blur-md transition ${
              darkSky
                ? "border-indigo-300/55 bg-indigo-500/20 text-indigo-100"
                : "border-amber-300/50 bg-amber-500/18 text-amber-100"
            }`}
          >
            {darkSky ? (
              <>
                <Sparkles className="h-3.5 w-3.5 text-indigo-300" />
                <span>Dark Sky</span>
              </>
            ) : (
              <>
                <Building2 className="h-3.5 w-3.5 text-amber-300" />
                <span>City Sky</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowClouds((v) => !v)}
            title={
              showClouds
                ? "Showing live Open-Meteo cloud cover — click for Clear Sky"
                : "Clear Sky override active — click to show live clouds"
            }
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10px] tracking-wider uppercase backdrop-blur-md transition ${
              showClouds
                ? "border-sky-300/55 bg-sky-400/20 text-sky-50"
                : "border-emerald-300/50 bg-emerald-500/20 text-emerald-100"
            }`}
          >
            {showClouds ? (
              <>
                <Cloud className="h-3.5 w-3.5 text-sky-300" />
                <span>Live Clouds ({weather.cloudCoverPct}%)</span>
              </>
            ) : (
              <>
                <CloudOff className="h-3.5 w-3.5 text-emerald-300" />
                <span>Clear Sky</span>
              </>
            )}
          </button>

          <div
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10px] font-semibold tracking-[0.18em] uppercase backdrop-blur-md ${
              isLive
                ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                : "border-amber-300/45 bg-amber-500/15 text-amber-200"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isLive
                  ? "animate-pulse bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)]"
                  : "bg-amber-300"
              }`}
            />
            <span>{isLive ? "LIVE" : formatOffsetLabel(timeOffsetMin)}</span>
          </div>

          <span className="hidden items-center gap-1 pl-1 font-mono text-[10px] tracking-wider text-white/45 sm:inline-flex">
            <Compass className="h-3 w-3" />
            DRAG 360° · SCROLL ZOOM
          </span>
        </div>
      </div>
    </div>
  );
}

export default LiveSkyPage;
