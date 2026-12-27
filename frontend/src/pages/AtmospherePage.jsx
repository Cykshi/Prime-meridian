import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronUp,
  Clock,
  Cloud,
  CloudRain,
  Droplets,
  Globe2,
  Loader2,
  MapPin,
  Pin,
  Thermometer,
  Wind,
} from "lucide-react";
import LiveHudPanel, { HudPanelShell } from "../components/ui/LiveHudPanel";
import GlobeCanvas from "../features/globe/GlobeCanvas";
import {
  fetchCityAtmosphereData,
  fetchGlobalAirQuality,
  fetchGlobalPrecipitation,
  fetchGlobalWeather,
  fetchRainViewerRadarUrl,
  getWindGrid,
  searchGlobalCities,
} from "../services/atmosphereService";
import { formatCoordinates } from "../utils/coordinates";
import { generateHeatmapDataUrl } from "../features/globe/globeHeatmap";
import { startWindParticlesOverlay } from "../features/globe/windOverlay";

const DEFAULT_GLOBE_VIEW = {
  lat: 20.59,
  lng: 78.96,
  altitude: 18000000,
};

const ATMOSPHERE_CONFIG = {
  weather: {
    title: "Weather & Temp",
    categoryLabel: "Surface Weather",
    subtitle: "Open-Meteo Global Stations",
    badgeClass: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
    icon: Thermometer,
    fetcher: fetchGlobalWeather,
  },
  "air-quality": {
    title: "Air Quality (US AQI)",
    categoryLabel: "Air Quality",
    subtitle: "Open-Meteo Global AQI & PM",
    badgeClass: "bg-amber-500/20 text-amber-300 border-amber-500/30",
    icon: Wind,
    fetcher: fetchGlobalAirQuality,
  },
  precipitation: {
    title: "Precipitation",
    categoryLabel: "Rainfall & Moisture",
    subtitle: "Open-Meteo Current Rainfall",
    badgeClass: "bg-sky-500/20 text-sky-300 border-sky-500/30",
    icon: CloudRain,
    fetcher: fetchGlobalPrecipitation,
  },
};

function getAqiMeta(aqi) {
  if (typeof aqi !== "number") return { label: "Unknown", dot: "bg-slate-400", text: "text-slate-300" };
  if (aqi <= 50) return { label: "Good", dot: "bg-green-500", text: "text-green-400" };
  if (aqi <= 100) return { label: "Moderate", dot: "bg-yellow-400", text: "text-yellow-300" };
  if (aqi <= 150) return { label: "Sensitive", dot: "bg-orange-500", text: "text-orange-400" };
  return { label: "Unhealthy", dot: "bg-red-500", text: "text-red-400" };
}

function getTempDot(tempC) {
  if (typeof tempC !== "number") return "bg-slate-400";
  if (tempC < 5) return "bg-sky-400";
  if (tempC <= 18) return "bg-emerald-500";
  if (tempC <= 28) return "bg-amber-500";
  return "bg-red-500";
}

function getPrecipDot(precipMm) {
  if (typeof precipMm !== "number" || precipMm <= 0) return "bg-slate-500";
  if (precipMm < 1) return "bg-sky-400";
  if (precipMm < 5) return "bg-blue-500";
  return "bg-indigo-500";
}

function describeWeatherCode(code) {
  if (typeof code !== "number") return "N/A";
  if (code === 0) return "Clear sky";
  if (code <= 3) return "Partly cloudy";
  if (code <= 48) return "Fog / Mist";
  if (code <= 57) return "Drizzle";
  if (code <= 67) return "Rain";
  if (code <= 77) return "Snow";
  if (code <= 82) return "Rain showers";
  if (code <= 86) return "Snow showers";
  if (code >= 95) return "Thunderstorm";
  return `WMO ${code}`;
}

function formatPrimaryMetric(station, type) {
  if (type === "air-quality") {
    const aqiText = typeof station.aqi === "number" ? `AQI ${station.aqi}` : "AQI --";
    const pmText = typeof station.pm25 === "number" ? `PM2.5 ${station.pm25}` : "";
    return pmText ? `${aqiText} • ${pmText}` : aqiText;
  }
  if (type === "precipitation") {
    const precip =
      typeof station.precipitationMm === "number"
        ? `${station.precipitationMm} mm`
        : "-- mm";
    const hum =
      typeof station.humidityPct === "number" ? `${station.humidityPct}% RH` : "";
    return hum ? `${precip} • ${hum}` : precip;
  }
  const temp = typeof station.tempC === "number" ? `${station.tempC.toFixed(1)}°C` : "--°C";
  const cond = describeWeatherCode(station.weatherCode);
  return `${temp} • ${cond}`;
}

function getStationDot(station, type) {
  if (type === "air-quality") return getAqiMeta(station.aqi).dot;
  if (type === "precipitation") return getPrecipDot(station.precipitationMm);
  return getTempDot(station.tempC);
}

function StationDetailCard({ station, type, config, onBack, onCollapse }) {
  const aqiMeta = getAqiMeta(station.aqi);

  return (
    <HudPanelShell onClickOutside={onCollapse}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:border-sky-300/40 hover:bg-sky-400/12 hover:text-sky-200"
        >
          <ArrowLeft size={14} />
          <span>Back to list</span>
        </button>

        <div className="flex items-center gap-1.5">
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${config.badgeClass}`}
          >
            {config.categoryLabel}
          </span>
          <button
            type="button"
            onClick={onCollapse}
            aria-label="Minimize panel"
            title="Minimize panel"
            className="rounded-lg border border-white/10 bg-white/[0.06] p-1.5 text-slate-300 transition-colors hover:border-sky-300/35 hover:bg-sky-400/12 hover:text-white"
          >
            <ChevronUp size={13} />
          </button>
        </div>
      </div>

      <div className="sidebar-scroll flex-1 space-y-3.5 overflow-y-auto pr-0.5">
        <div>
          <h2 className="text-base font-bold text-white">{station.title}</h2>
          <div className="mt-2 flex flex-col gap-1.5 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={12} className="shrink-0 text-sky-300" />
              {formatCoordinates(station.lat, station.lng, 3)}
            </span>
            {station.observedAt && (
              <span className="inline-flex items-center gap-1.5">
                <Clock size={12} className="shrink-0 text-slate-400" />
                {station.observedAt}
              </span>
            )}
          </div>
        </div>

        {type === "air-quality" ? (
          <div className="grid grid-cols-2 gap-2">
            <div className="col-span-2 rounded-xl border border-white/10 bg-white/[0.04] p-3">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                US Air Quality Index
              </p>
              <div className="mt-1 flex items-baseline justify-between">
                <p className={`text-2xl font-black ${aqiMeta.text}`}>
                  {typeof station.aqi === "number" ? station.aqi : "--"}
                </p>
                <span className={`text-xs font-semibold ${aqiMeta.text}`}>
                  {aqiMeta.label}
                </span>
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                PM2.5
              </p>
              <p className="mt-0.5 text-base font-black text-white">
                {typeof station.pm25 === "number" ? `${station.pm25} µg/m³` : "--"}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                PM10
              </p>
              <p className="mt-0.5 text-base font-black text-white">
                {typeof station.pm10 === "number" ? `${station.pm10} µg/m³` : "--"}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                Temperature
              </p>
              <p className="mt-0.5 text-lg font-black text-white">
                {typeof station.tempC === "number"
                  ? `${station.tempC.toFixed(1)}°C`
                  : "--"}
              </p>
              {typeof station.apparentTempC === "number" && (
                <p className="mt-0.5 text-[10px] text-slate-400">
                  Feels {station.apparentTempC.toFixed(1)}°C
                </p>
              )}
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                Humidity
              </p>
              <p className="mt-0.5 flex items-center gap-1 text-lg font-black text-sky-300">
                <Droplets size={14} />
                {typeof station.humidityPct === "number"
                  ? `${station.humidityPct}%`
                  : "--"}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                Precipitation
              </p>
              <p className="mt-0.5 text-base font-black text-indigo-300">
                {typeof station.precipitationMm === "number"
                  ? `${station.precipitationMm} mm`
                  : "--"}
              </p>
              {typeof station.snowfallCm === "number" && station.snowfallCm > 0 && (
                <p className="mt-0.5 text-[10px] text-sky-200">
                  Snow {station.snowfallCm} cm
                </p>
              )}
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                Wind Speed
              </p>
              <p className="mt-0.5 text-base font-black text-white">
                {typeof station.windKmh === "number"
                  ? `${station.windKmh} km/h`
                  : "--"}
              </p>
            </div>
            {typeof station.cloudCoverPct === "number" && (
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                <p className="text-[10px] uppercase tracking-wider text-slate-400">
                  Cloud Cover
                </p>
                <p className="mt-0.5 flex items-center gap-1 text-base font-black text-slate-100">
                  <Cloud size={13} className="text-sky-300" />
                  {station.cloudCoverPct}%
                </p>
              </div>
            )}
            <div
              className={`${
                typeof station.cloudCoverPct === "number" ? "" : "col-span-2"
              } rounded-xl border border-white/10 bg-white/[0.04] p-2.5`}
            >
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                Condition
              </p>
              <p className="mt-0.5 text-sm font-semibold text-emerald-300">
                {describeWeatherCode(station.weatherCode)}
              </p>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs">
          <span className="text-slate-400">
            Source:{" "}
            <strong className="font-semibold text-slate-200">
              {station.source}
            </strong>
          </span>
          <span className="text-[11px] capitalize text-sky-300">
            {station.dataType}
          </span>
        </div>
      </div>
    </HudPanelShell>
  );
}

const LEGEND_CONFIG = {
  weather: {
    minLabel: "-5°C",
    maxLabel: "40°C+",
    gradient:
      "linear-gradient(to right, #0b3c8a, #3b82c4, #f3e6c9, #e86f24, #9e1212, #1a0303)",
  },
  "air-quality": {
    minLabel: "0 AQI",
    maxLabel: "200+",
    gradient:
      "linear-gradient(to right, #1e1b29, #5b2c83, #b82e5a, #ec6b36, #f6d04d)",
  },
  precipitation: {
    minLabel: "Calm",
    maxLabel: "Storm",
    gradient:
      "linear-gradient(to right, #38bdf8, #2dd4bf, #facc15, #f97316, #ef4444)",
  },
};

function ColourGradientLegend({ type }) {
  const legend = LEGEND_CONFIG[type] || LEGEND_CONFIG.weather;

  return (
    <div
      aria-label="Colour gradient legend"
      className="pointer-events-none fixed bottom-5 left-5 z-20 w-44 rounded-lg border border-white/10 bg-black/25 px-2.5 py-1.5 backdrop-blur-sm"
    >
      <div
        className="h-1.5 w-full rounded-full"
        style={{ background: legend.gradient }}
      />
      <div className="mt-1 flex items-center justify-between font-mono text-[10px] tracking-wide text-white/75 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
        <span>{legend.minLabel}</span>
        <span>{legend.maxLabel}</span>
      </div>
    </div>
  );
}

function AtmospherePage({ type = "weather" }) {
  const config = ATMOSPHERE_CONFIG[type] || ATMOSPHERE_CONFIG.weather;
  const Icon = config.icon;

  const [state, setState] = useState({
    loading: true,
    stations: [],
    error: null,
  });
  const [selectedStation, setSelectedStation] = useState(null);
  const [flyToTarget, setFlyToTarget] = useState(null);
  const [radarUrl, setRadarUrl] = useState(null);
  const [windGrid, setWindGrid] = useState(null);
  const [globeViewer, setGlobeViewer] = useState(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [panelCollapsed, setPanelCollapsed] = useState(false);

  // Dual-mode global city search state
  const [searchQuery, setSearchQuery] = useState("");
  const [geoResults, setGeoResults] = useState([]);
  const [geoLoading, setGeoLoading] = useState(false);
  const [fetchingCityId, setFetchingCityId] = useState(null);
  const [cityFetchError, setCityFetchError] = useState(null);

  const windCanvasRef = useRef(null);

  const handleGlobeReady = useCallback((viewer) => {
    setGlobeViewer(viewer);
  }, []);

  const handleSearchChange = useCallback((val) => {
    setSearchQuery(val);
    setCityFetchError(null);
    if (val.trim().length < 2) {
      setGeoResults([]);
      setGeoLoading(false);
    }
  }, []);

  // Debounced 300ms worldwide city geocoding lookup
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return undefined;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setGeoLoading(true);
      try {
        const matches = await searchGlobalCities(trimmed, controller.signal);
        setGeoResults(matches);
      } catch (err) {
        if (err.name !== "AbortError") {
          setGeoResults([]);
        }
      } finally {
        setGeoLoading(false);
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setState({ loading: true, stations: [], error: null });
      setSelectedStation(null);
      setFlyToTarget(null);
      setRadarUrl(null);
      setWindGrid(null);

      try {
        const [data, liveRadarUrl, liveWindGrid] = await Promise.all([
          config.fetcher(controller.signal),
          type === "precipitation"
            ? fetchRainViewerRadarUrl(controller.signal)
            : Promise.resolve(null),
          type === "precipitation"
            ? getWindGrid(controller.signal).catch(() => null)
            : Promise.resolve(null),
        ]);
        setState({
          loading: false,
          stations: Array.isArray(data?.stations) ? data.stations : [],
          error: null,
        });
        setRadarUrl(liveRadarUrl);
        setWindGrid(liveWindGrid);
      } catch (err) {
        if (err.name === "AbortError") return;
        setState({
          loading: false,
          stations: [],
          error: err.message || "Failed to load atmospheric observations.",
        });
      }
    }

    load();
    return () => controller.abort();
  }, [type, config, reloadNonce]);

  const imageryOverlay = useMemo(() => {
    if (type === "precipitation") {
      if (!radarUrl) return null;
      return {
        type: "xyz",
        url: radarUrl,
        alpha: 0.78,
        credit: "Weather data by RainViewer",
      };
    }

    if (state.stations.length === 0) return null;

    const dataUrl = generateHeatmapDataUrl(state.stations, type);
    if (!dataUrl) return null;

    return {
      type: "single-tile",
      url: dataUrl,
      alpha: 0.78,
    };
  }, [type, radarUrl, state.stations]);

  // Animate global wind streamlines over the Precipitation globe
  useEffect(() => {
    if (
      type !== "precipitation" ||
      !globeViewer ||
      globeViewer.isDestroyed() ||
      !windCanvasRef.current ||
      !windGrid
    ) {
      return undefined;
    }

    const stopWind = startWindParticlesOverlay(
      windCanvasRef.current,
      globeViewer,
      windGrid
    );

    return () => {
      stopWind();
    };
  }, [type, globeViewer, windGrid]);

  const handleSelectStation = useCallback((station) => {
    setSelectedStation(station);
    setPanelCollapsed(false);
    setFlyToTarget({
      lat: station.lat,
      lng: station.lng,
      altitude: 1200000,
      key: `${station.id}-${Date.now()}`,
    });
  }, []);

  // Click any worldwide searched city -> live on-demand fetch -> pin/deduplicate -> plot & fly globe!
  const handleSelectGeoCity = useCallback(
    async (geoCity) => {
      setFetchingCityId(geoCity.geoId);
      setCityFetchError(null);
      try {
        const liveStation = await fetchCityAtmosphereData(geoCity, type);
        setState((prev) => {
          const existing = Array.isArray(prev.stations) ? prev.stations : [];
          const deduped = existing.filter((s) => {
            if (s.id === liveStation.id) return false;
            if (s.title.toLowerCase() === liveStation.title.toLowerCase()) {
              return false;
            }
            const nearLat = Math.abs(s.lat - liveStation.lat) < 0.08;
            const nearLng = Math.abs(s.lng - liveStation.lng) < 0.08;
            return !(nearLat && nearLng);
          });
          return {
            ...prev,
            stations: [liveStation, ...deduped],
          };
        });
        setSelectedStation(liveStation);
        setSearchQuery("");
        setGeoResults([]);
        setFlyToTarget({
          lat: liveStation.lat,
          lng: liveStation.lng,
          altitude: 1200000,
          key: `${liveStation.id}-${Date.now()}`,
        });
      } catch (err) {
        setCityFetchError(
          err.message || `Could not fetch live data for ${geoCity.name}.`
        );
      } finally {
        setFetchingCityId(null);
      }
    },
    [type]
  );

  const handleBackToList = useCallback(() => {
    setSelectedStation(null);
    setFlyToTarget({
      ...DEFAULT_GLOBE_VIEW,
      key: `reset-${Date.now()}`,
    });
  }, []);

  const filteredStations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return state.stations;
    return state.stations.filter((s) => s.title.toLowerCase().includes(q));
  }, [state.stations, searchQuery]);

  // Hide geocoding suggestions that already match a local station by close coordinates
  const visibleGeoResults = useMemo(() => {
    if (searchQuery.trim().length < 2) return [];
    return geoResults.filter((geo) => {
      return !filteredStations.some(
        (st) =>
          Math.abs(st.lat - geo.lat) < 0.08 && Math.abs(st.lng - geo.lng) < 0.08
      );
    });
  }, [geoResults, filteredStations, searchQuery]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <GlobeCanvas
        globeStyle="minimal-dark"
        markers={state.stations}
        selectedMarkerId={selectedStation?.id || null}
        flyToTarget={flyToTarget}
        imageryOverlay={imageryOverlay}
        onReady={handleGlobeReady}
        onMarkerSelect={handleSelectStation}
      />

      {type === "precipitation" && (
        <canvas
          ref={windCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 h-full w-full"
        />
      )}

      <ColourGradientLegend type={type} />

      {selectedStation && !panelCollapsed ? (
        <div className="pointer-events-none fixed top-4 right-4 bottom-8 z-20 flex w-84 max-w-[calc(100vw-2rem)] flex-col gap-3">
          <StationDetailCard
            station={selectedStation}
            type={type}
            config={config}
            onBack={handleBackToList}
            onCollapse={() => setPanelCollapsed(true)}
          />
        </div>
      ) : (
        <LiveHudPanel
          icon={Icon}
          title={selectedStation ? selectedStation.title : config.title}
          subtitle={config.subtitle}
          count={
            !state.loading && !state.error ? state.stations.length : null
          }
          badgeClass={config.badgeClass}
          isCollapsed={panelCollapsed}
          onToggleCollapse={() => setPanelCollapsed((v) => !v)}
          onRefresh={() => setReloadNonce((n) => n + 1)}
          refreshing={state.loading}
          refreshLabel="Refresh atmospheric data"
          searchValue={searchQuery}
          onSearchChange={handleSearchChange}
          searchPlaceholder="Search any city worldwide..."
          searchLoading={geoLoading || fetchingCityId !== null}
        >
          <div className="sidebar-scroll flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {cityFetchError && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-950/40 px-3 py-2 text-[11px] text-rose-200">
                {cityFetchError}
              </div>
            )}

            {/* Worldwide Geocoding Results (live on-demand fetch on click) */}
            {visibleGeoResults.length > 0 && (
              <div className="mb-2 space-y-1">
                <p className="flex items-center gap-1.5 px-1 font-mono text-[10px] font-semibold tracking-[0.16em] text-sky-300/85 uppercase">
                  <Globe2 size={11} />
                  <span>Worldwide Cities · Live Fetch</span>
                </p>
                {visibleGeoResults.map((geo) => {
                  const isFetching = fetchingCityId === geo.geoId;
                  return (
                    <button
                      key={geo.geoId}
                      type="button"
                      disabled={fetchingCityId !== null}
                      onClick={() => handleSelectGeoCity(geo)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl border border-sky-400/25 bg-sky-500/10 px-3 py-2 text-left text-slate-100 transition-colors hover:border-sky-300/50 hover:bg-sky-400/20 disabled:opacity-60"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-white">
                          {geo.name}
                        </p>
                        <p className="truncate text-[10px] text-sky-200/80">
                          {geo.subtitle || formatCoordinates(geo.lat, geo.lng, 2)}
                        </p>
                      </div>
                      {isFetching ? (
                        <Loader2
                          size={13}
                          className="shrink-0 animate-spin text-sky-300"
                        />
                      ) : (
                        <span className="shrink-0 rounded-md border border-sky-300/30 bg-sky-400/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-sky-200 uppercase">
                          LOAD
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {state.loading && (
              <div className="py-10 text-center text-xs text-slate-400">
                Loading global {config.title.toLowerCase()}...
              </div>
            )}

            {!state.loading && state.error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
                <p className="font-semibold">Unable to load observations</p>
                <p className="mt-1 opacity-85">{state.error}</p>
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="mt-2 rounded-lg bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30"
                >
                  Retry
                </button>
              </div>
            )}

            {!state.loading &&
              !state.error &&
              filteredStations.length === 0 &&
              visibleGeoResults.length === 0 &&
              !geoLoading && (
                <div className="py-8 text-center text-xs text-slate-400">
                  No matching cities found for &ldquo;{searchQuery}&rdquo;.
                </div>
              )}

            {!state.loading &&
              !state.error &&
              filteredStations.map((station) => (
                <button
                  key={station.id}
                  type="button"
                  onClick={() => handleSelectStation(station)}
                  className={`flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left text-slate-200 transition-colors ${
                    station.pinned
                      ? "border-sky-400/30 bg-sky-500/10 hover:border-sky-300/50 hover:bg-sky-400/15"
                      : "border-white/5 bg-white/[0.04] hover:border-sky-300/25 hover:bg-sky-400/10"
                  }`}
                >
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${getStationDot(station, type)}`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-semibold text-white">
                        {station.title}
                      </p>
                      {station.pinned && (
                        <Pin size={10} className="shrink-0 text-sky-300" />
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-300/80">
                      {formatPrimaryMetric(station, type)}
                    </p>
                  </div>
                </button>
              ))}
          </div>
        </LiveHudPanel>
      )}
    </div>
  );
}

export default AtmospherePage;
