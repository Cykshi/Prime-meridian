import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Compass,
  Crosshair,
  ExternalLink,
  Gauge,
  Moon,
  Orbit,
  Radar,
  RefreshCw,
  Sun,
} from "lucide-react";
import GlobeCanvas from "../features/globe/GlobeCanvas";
import {
  fetchIssOrbit,
  fetchIssPosition,
  fetchNearEarthObjects,
} from "../services/spaceService";
import { formatCoordinates } from "../utils/coordinates";

const ISS_POLL_MS = 12000;
const ISS_ORBIT_POLL_MS = 60000;
const LUNAR_DISTANCE_KM = 384400;

function formatNumber(num) {
  if (typeof num !== "number" || Number.isNaN(num)) return "--";
  return num.toLocaleString();
}

function SpacePage({ mode = "iss" }) {
  const [activeTab, setActiveTab] = useState(mode);
  const [trackIss, setTrackIss] = useState(true);
  const [flyToTarget, setFlyToTarget] = useState(null);

  const [issState, setIssState] = useState({
    loading: true,
    data: null,
    error: null,
  });
  const [orbitPoints, setOrbitPoints] = useState([]);

  const [neoState, setNeoState] = useState({
    loading: true,
    data: null,
    error: null,
  });
  const [neoReloadNonce, setNeoReloadNonce] = useState(0);

  // Live ISS telemetry polling (every 12s) + orbital track (every 60s)
  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    async function loadIss() {
      try {
        const data = await fetchIssPosition(controller.signal);
        if (!mounted) return;
        setIssState({ loading: false, data, error: null });
      } catch (err) {
        if (!mounted || err.name === "AbortError") return;
        setIssState((prev) => ({
          loading: false,
          data: prev.data,
          error: err.message || "Unable to fetch live ISS telemetry.",
        }));
      }
    }

    async function loadOrbit() {
      try {
        const data = await fetchIssOrbit(controller.signal);
        if (!mounted) return;
        setOrbitPoints(Array.isArray(data?.points) ? data.points : []);
      } catch {
        // Keep last known orbital arc if a background refresh fails
      }
    }

    loadIss();
    loadOrbit();

    const issTimer = setInterval(loadIss, ISS_POLL_MS);
    const orbitTimer = setInterval(loadOrbit, ISS_ORBIT_POLL_MS);

    return () => {
      mounted = false;
      controller.abort();
      clearInterval(issTimer);
      clearInterval(orbitTimer);
    };
  }, []);

  // Auto-follow ISS camera when Track ISS is active
  useEffect(() => {
    if (activeTab !== "iss" || !trackIss || !issState.data) return;
    const { lat, lng, observedAt } = issState.data;
    queueMicrotask(() => {
      setFlyToTarget({
        lat,
        lng,
        altitude: 5800000,
        key: `iss-${observedAt}`,
      });
    });
  }, [activeTab, trackIss, issState.data]);

  // Fetch today's Near-Earth Asteroids from NASA NeoWs
  useEffect(() => {
    const controller = new AbortController();

    async function loadNeos() {
      setNeoState({ loading: true, data: null, error: null });
      try {
        const data = await fetchNearEarthObjects(controller.signal);
        setNeoState({ loading: false, data, error: null });
      } catch (err) {
        if (err.name === "AbortError") return;
        setNeoState({
          loading: false,
          data: null,
          error: err.message || "Unable to load NASA NeoWs asteroid feed.",
        });
      }
    }

    loadNeos();
    return () => controller.abort();
  }, [neoReloadNonce]);

  const issMarkers = useMemo(() => {
    if (!issState.data) return [];
    return [
      {
        id: issState.data.id,
        title: issState.data.name,
        category: "iss",
        lat: issState.data.lat,
        lng: issState.data.lng,
        altitudeM: (issState.data.altitudeKm || 420) * 1000,
      },
    ];
  }, [issState.data]);

  const handleCenterOnIss = useCallback(() => {
    if (!issState.data) return;
    setFlyToTarget({
      lat: issState.data.lat,
      lng: issState.data.lng,
      altitude: 5800000,
      key: `center-${Date.now()}`,
    });
  }, [issState.data]);

  const iss = issState.data;
  const isDaylight = iss?.visibility === "daylight";
  const asteroids = neoState.data?.asteroids || [];

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Full-bleed 3D satellite globe with live ISS marker & glowing orbital ribbon */}
      <GlobeCanvas
        globeStyle="satellite"
        markers={issMarkers}
        orbitPath={orbitPoints}
        flyToTarget={flyToTarget}
      />

      {/* Compact translucent right-side Space & Orbital HUD */}
      <div className="pointer-events-none fixed top-4 right-4 bottom-8 z-20 flex w-84 max-w-[calc(100vw-2rem)] flex-col gap-3">
        <aside className="pointer-events-auto flex min-h-0 flex-1 flex-col rounded-2xl border border-white/10 bg-slate-950/65 p-4 shadow-2xl backdrop-blur-md">
          {/* Tab switcher: ISS Tracker / Near-Earth Asteroids */}
          <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1">
            <button
              type="button"
              onClick={() => setActiveTab("iss")}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === "iss"
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-300 hover:bg-white/10"
              }`}
            >
              <Radar size={13} />
              <span>ISS Live</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("asteroids")}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === "asteroids"
                  ? "bg-emerald-500 text-slate-950"
                  : "text-slate-300 hover:bg-white/10"
              }`}
            >
              <Orbit size={13} />
              <span>Asteroids</span>
            </button>
          </div>

          {activeTab === "iss" ? (
            <div className="sidebar-scroll flex flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h1 className="text-sm font-bold text-white">
                    International Space Station
                  </h1>
                  <p className="text-[11px] text-slate-400">
                    NORAD 25544 • Live 12s telemetry
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400" />
                  LIVE
                </span>
              </div>

              {issState.loading && !iss && (
                <div className="py-10 text-center text-xs text-slate-400">
                  Acquiring live ISS orbital telemetry...
                </div>
              )}

              {issState.error && !iss && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
                  <p className="font-semibold">Telemetry unavailable</p>
                  <p className="mt-1 opacity-85">{issState.error}</p>
                </div>
              )}

              {iss && (
                <>
                  {/* Track ISS toggle + manual center */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTrackIss((prev) => !prev)}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                        trackIss
                          ? "border-cyan-400/50 bg-cyan-500/20 text-cyan-200"
                          : "border-white/10 bg-white/5 text-slate-200 hover:bg-white/10"
                      }`}
                    >
                      <Crosshair size={14} />
                      <span>{trackIss ? "Tracking ISS" : "Track ISS"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCenterOnIss}
                      title="Center camera on ISS"
                      aria-label="Center camera on ISS"
                      className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <Compass size={15} />
                    </button>
                  </div>

                  {/* Telemetry grid */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="col-span-2 rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">
                        Sub-Satellite Position
                      </p>
                      <p className="mt-0.5 font-mono text-xs font-semibold text-white">
                        {formatCoordinates(iss.lat, iss.lng, 3)}
                      </p>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">
                        Altitude
                      </p>
                      <p className="mt-0.5 text-base font-black text-cyan-300">
                        {iss.altitudeKm} km
                      </p>
                    </div>

                    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                      <p className="text-[10px] uppercase tracking-wider text-slate-400">
                        Velocity
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-sm font-black text-white">
                        <Gauge size={13} className="text-emerald-400" />
                        {formatNumber(Math.round(iss.velocityKmh))} km/h
                      </p>
                    </div>

                    <div className="col-span-2 flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs">
                      <span className="text-slate-400">Orbital Lighting</span>
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold capitalize ${
                          isDaylight ? "text-amber-300" : "text-indigo-300"
                        }`}
                      >
                        {isDaylight ? <Sun size={13} /> : <Moon size={13} />}
                        {iss.visibility}
                      </span>
                    </div>
                  </div>

                  <div className="mt-auto rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] text-slate-400">
                    Source:{" "}
                    <strong className="text-slate-200">{iss.source}</strong> •
                    Orbit arc: {orbitPoints.length} pts (~90 min)
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div>
                  <h1 className="text-sm font-bold text-white">
                    Near-Earth Asteroids
                  </h1>
                  <p className="text-[11px] text-slate-400">
                    NASA NeoWs • Today&apos;s close approaches
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {neoState.data && (
                    <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                      {neoState.data.count}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setNeoReloadNonce((n) => n + 1)}
                    aria-label="Refresh asteroid feed"
                    className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <RefreshCw
                      size={13}
                      className={neoState.loading ? "animate-spin" : ""}
                    />
                  </button>
                </div>
              </div>

              <div className="sidebar-scroll flex-1 space-y-2 overflow-y-auto pr-0.5">
                {neoState.loading && (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Loading today&apos;s NASA NeoWs approaches...
                  </div>
                )}

                {!neoState.loading && neoState.error && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-xs text-rose-200">
                    <p className="font-semibold">Unable to load NeoWs feed</p>
                    <p className="mt-1 opacity-85">{neoState.error}</p>
                    <button
                      type="button"
                      onClick={() => setNeoReloadNonce((n) => n + 1)}
                      className="mt-2 rounded-lg bg-rose-500/20 px-2.5 py-1 text-[11px] font-semibold text-rose-100 hover:bg-rose-500/30"
                    >
                      Retry
                    </button>
                  </div>
                )}

                {!neoState.loading &&
                  !neoState.error &&
                  asteroids.length === 0 && (
                    <div className="py-10 text-center text-xs text-slate-400">
                      No close approaches listed for today.
                    </div>
                  )}

                {!neoState.loading &&
                  !neoState.error &&
                  asteroids.map((neo) => {
                    const lunarDist =
                      typeof neo.missDistanceKm === "number"
                        ? (neo.missDistanceKm / LUNAR_DISTANCE_KM).toFixed(1)
                        : null;
                    return (
                      <div
                        key={neo.id}
                        className={`rounded-xl border p-3 text-xs ${
                          neo.isPotentiallyHazardous
                            ? "border-rose-500/40 bg-rose-500/10"
                            : "border-white/10 bg-white/[0.04]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-bold text-white">{neo.name}</p>
                          {neo.isPotentiallyHazardous && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-rose-200">
                              <AlertTriangle size={10} />
                              PHA
                            </span>
                          )}
                        </div>

                        <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-slate-300">
                          <span>
                            Miss:{" "}
                            <strong className="text-white">
                              {formatNumber(neo.missDistanceKm)} km
                            </strong>
                            {lunarDist ? ` (${lunarDist} LD)` : ""}
                          </span>
                          <span>
                            Size:{" "}
                            <strong className="text-white">
                              ~{formatNumber(neo.diameterM)} m
                            </strong>
                          </span>
                          <span>
                            Speed:{" "}
                            <strong className="text-white">
                              {formatNumber(neo.velocityKmh)} km/h
                            </strong>
                          </span>
                          <span className="truncate text-slate-400">
                            {neo.closeApproachAt}
                          </span>
                        </div>

                        {neo.sourceUrl && (
                          <a
                            href={neo.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400 hover:underline"
                          >
                            NASA JPL Record
                            <ExternalLink size={11} />
                          </a>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

export default SpacePage;
