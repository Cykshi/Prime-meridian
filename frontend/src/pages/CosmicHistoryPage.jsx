import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  Expand,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Waves,
} from "lucide-react";
import {
  COSMIC_HISTORY_CHAPTERS,
  TODAY_SLIDER_VALUE,
  getCosmicHistoryState,
} from "../utils/cosmicHistoryPhysics.js";
import { createCosmicHistoryEngine } from "../features/cosmicHistory/cosmicHistoryEngine.js";

const PLAYBACK_DURATION_SEC = 48; // Full 0 -> 23.8 Gyr journey in 48 seconds

const PHASE_ACCENT_STYLES = {
  violet: "text-violet-300",
  amber: "text-amber-300",
  emerald: "text-emerald-300",
  sky: "text-sky-300",
  slate: "text-slate-300",
};

const TEXT_SHADOW = {
  textShadow: "0 2px 14px rgba(0,0,0,0.92), 0 1px 4px rgba(0,0,0,0.96)",
};

export default function CosmicHistoryPage() {
  const navigate = useNavigate();
  const mountRef = useRef(null);
  const engineRef = useRef(null);

  // Mutable playback refs keep Three.js locked at 60fps while React HUD stays throttled to ~9Hz
  const sliderRef = useRef(0.0);
  const playingRef = useRef(true);
  const outcomeRef = useRef("merger");

  const [sliderUi, setSliderUi] = useState(0.0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [outcome, setOutcome] = useState("merger");

  // Mount standalone lightweight Three.js engine once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return undefined;

    const engine = createCosmicHistoryEngine(el);
    engineRef.current = engine;
    engine.setState(sliderRef.current, outcomeRef.current);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // 60fps ref-driven playback driver with ~9Hz throttled React HUD updates
  useEffect(() => {
    let rafId = 0;
    let lastFrameTime = performance.now();
    let lastUiSyncTime = 0;

    const tick = (now) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - lastFrameTime) * 0.001);
      lastFrameTime = now;

      if (playingRef.current) {
        const next = sliderRef.current + dt / PLAYBACK_DURATION_SEC;
        if (next >= 1.0) {
          sliderRef.current = 1.0;
          playingRef.current = false;
          engineRef.current?.setState(1.0, outcomeRef.current);
          setSliderUi(1.0);
          setIsPlaying(false);
          lastUiSyncTime = now;
          return;
        }
        sliderRef.current = next;
        engineRef.current?.setState(next, outcomeRef.current);

        if (now - lastUiSyncTime >= 110) {
          setSliderUi(next);
          lastUiSyncTime = now;
        }
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Esc key navigates straight back to Outer Space
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        navigate("/outer-space");
      } else if (e.code === "Space" && e.target.tagName !== "INPUT") {
        e.preventDefault();
        if (sliderRef.current >= 0.999) {
          sliderRef.current = 0;
          setSliderUi(0);
        }
        playingRef.current = !playingRef.current;
        setIsPlaying(playingRef.current);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigate]);

  const setSliderImmediate = useCallback((val, pausePlayback = false) => {
    const clamped = Math.max(0, Math.min(1, Number(val) || 0));
    sliderRef.current = clamped;
    if (pausePlayback) {
      playingRef.current = false;
      setIsPlaying(false);
    }
    engineRef.current?.setState(clamped, outcomeRef.current);
    setSliderUi(clamped);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (!playingRef.current && sliderRef.current >= 0.998) {
      sliderRef.current = 0;
      setSliderUi(0);
      engineRef.current?.setState(0, outcomeRef.current);
    }
    playingRef.current = !playingRef.current;
    setIsPlaying(playingRef.current);
  }, []);

  const handleReset = useCallback(() => {
    sliderRef.current = 0;
    playingRef.current = false;
    setIsPlaying(false);
    setSliderUi(0);
    engineRef.current?.setState(0, outcomeRef.current);
    engineRef.current?.resetCamera();
  }, []);

  const handleOutcomeChange = useCallback((nextOutcome) => {
    const safe = nextOutcome === "flyby" ? "flyby" : "merger";
    outcomeRef.current = safe;
    setOutcome(safe);
    engineRef.current?.setState(sliderRef.current, safe);
  }, []);

  const state = useMemo(
    () => getCosmicHistoryState(sliderUi, outcome),
    [sliderUi, outcome]
  );

  const isPreToday = state.slider < TODAY_SLIDER_VALUE - 0.025;
  const isNearToday = Math.abs(state.slider - TODAY_SLIDER_VALUE) < 0.045;
  const phaseAccent = PHASE_ACCENT_STYLES[state.phaseColor] || "text-sky-300";

  const redshiftLabel =
    state.redshiftZ >= 1000
      ? `z ≈ ${Math.round(state.redshiftZ).toLocaleString()}`
      : state.redshiftZ >= 10
        ? `z = ${state.redshiftZ.toFixed(1)}`
        : `z = ${Math.max(0, state.redshiftZ).toFixed(2)}`;

  const stretchLabel =
    state.deltaFromTodayYears < -2.5e7
      ? `a = ${state.scaleFactorA < 0.001 ? state.scaleFactorA.toExponential(1) : state.scaleFactorA.toFixed(3)}`
      : state.stretchPct >= 1
        ? `+${state.stretchPct.toFixed(0)}% stretch`
        : "a = 1.000";

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#02040a] text-slate-100 select-none">
      {/* Standalone 3D WebGL Viewport */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Top-Left Navigation & Scientific Context Pills */}
      <div className="pointer-events-none fixed top-4 left-16 z-30 flex flex-wrap items-center gap-2 pr-4">
        <button
          type="button"
          onClick={() => navigate("/outer-space")}
          className="pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-[#070b14]/82 px-3.5 py-1.5 text-xs font-medium text-slate-100 shadow-lg backdrop-blur-xl transition-all duration-150 hover:border-sky-400/60 hover:bg-sky-500/20 hover:text-white active:scale-[0.97]"
          title="Return to Outer Space (Esc)"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-sky-300" />
          <span>Back to Outer Space</span>
          <span className="ml-0.5 rounded bg-white/10 px-1.5 py-0.5 font-mono text-[9px] text-slate-300">
            ESC
          </span>
        </button>

        {isNearToday && (
          <button
            type="button"
            onClick={() => navigate("/outer-space")}
            className="pointer-events-auto inline-flex cursor-pointer items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 backdrop-blur-xl transition-all duration-150 hover:border-emerald-300/70 hover:bg-emerald-500/25 hover:text-white"
          >
            <span>Open Live Outer Space</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        )}

        {state.milestoneNote && (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/25 bg-[#070b14]/75 px-3 py-1 text-[11px] font-medium text-sky-200 backdrop-blur-xl">
            <Sparkles className="h-3 w-3 text-sky-300" />
            <span>{state.milestoneNote}</span>
          </div>
        )}

        {isPreToday && (
          <div className="hidden items-center rounded-full border border-white/10 bg-[#070b14]/65 px-2.5 py-1 text-[10px] text-slate-300/90 backdrop-blur-lg md:inline-flex">
            Cosmological average — individual galaxy positions cannot be rewound accurately 13.8B yrs.
          </div>
        )}
      </div>

      {/* Frameless Bottom-Right Epoch Readout (No Card Box / Border, pointer-events: none) */}
      <div
        className="pointer-events-none fixed right-6 bottom-[78px] z-20 max-w-[420px] text-right"
        style={TEXT_SHADOW}
      >
        <p className="text-[13px] leading-relaxed font-normal text-slate-100/92">
          {state.summaryText}
        </p>

        {state.modelCaveat && (
          <p className="mt-1 text-[10.5px] leading-snug text-slate-300/75">
            {state.modelCaveat}
          </p>
        )}

        {/* Inline Tabular Physics Stats */}
        <div className="mt-2.5 flex flex-wrap items-center justify-end gap-x-4 gap-y-1 font-mono text-[11.5px] text-slate-200/90 tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <Flame className="h-3.5 w-3.5 text-amber-300/90" />
            <span>{state.tCmbStr}</span>
          </span>

          <span className="inline-flex items-center gap-1.5">
            <Waves className="h-3.5 w-3.5 text-sky-300/90" />
            <span>
              {state.deltaFromTodayYears < -2.5e7
                ? redshiftLabel
                : `M31 ${state.m31DistanceMly.toFixed(2)} Mly`}
            </span>
          </span>

          <span className="inline-flex items-center gap-1.5">
            <Expand className="h-3.5 w-3.5 text-emerald-300/90" />
            <span>{stretchLabel}</span>
          </span>
        </div>

        {/* Oversized Bold Hero Cosmic Age */}
        <div className="mt-1.5 text-[30px] leading-none font-bold tracking-tight text-white tabular-nums sm:text-[36px]">
          {state.heroAgeText}
        </div>

        {/* Colored Phase • Descriptor */}
        <div className="mt-1 text-[13px] font-medium">
          <span className={phaseAccent}>{state.phaseTitle}</span>
          <span className="mx-1.5 text-slate-400">•</span>
          <span className="text-slate-200/85">{state.phaseDescriptor}</span>
        </div>
      </div>

      {/* Slim Single-Row Chaptered Timeline Bar (Fits 1280x720 & 1440x900 with Zero Clipping) */}
      <div className="fixed right-4 bottom-3 left-4 z-30 mx-auto flex max-w-[1160px] items-center gap-2.5 rounded-2xl border border-white/10 bg-[#070b14]/86 px-3 py-2 shadow-2xl backdrop-blur-xl">
        {/* Play / Pause & Reset */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/20 px-3 text-xs font-semibold text-white transition-all duration-150 hover:border-sky-300/80 hover:bg-sky-500/30 active:scale-[0.97]"
            title="Play / Pause Cosmic History (Space)"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-300 transition-all duration-150 hover:border-white/25 hover:bg-white/10 hover:text-white active:scale-[0.96]"
            title="Reset to Big Bang (t = 0)"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Scrubber + Clickable Chapter Ticks */}
        <div className="relative flex min-w-0 flex-1 flex-col justify-center px-1">
          <input
            type="range"
            min={0}
            max={1}
            step={0.0005}
            value={sliderUi}
            onChange={(e) => setSliderImmediate(parseFloat(e.target.value), true)}
            aria-label="Cosmic History Timeline"
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-sky-400"
          />

          <div className="relative mt-1 h-4 w-full">
            {COSMIC_HISTORY_CHAPTERS.map((ch) => {
              const active = state.chapterId === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSliderImmediate(ch.slider, false)}
                  style={{ left: `${ch.slider * 100}%` }}
                  className={`absolute top-0 -translate-x-1/2 cursor-pointer whitespace-nowrap font-mono text-[9.5px] transition-colors ${
                    active
                      ? "font-semibold text-sky-300"
                      : "text-slate-400 hover:text-slate-100"
                  }`}
                >
                  {ch.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Merger (~50%) | Fly-by (~50%) Outcome Toggle */}
        <div className="flex shrink-0 items-center rounded-xl border border-white/10 bg-black/35 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => handleOutcomeChange("merger")}
            className={`cursor-pointer rounded-lg px-2.5 py-1 font-medium transition-all duration-150 ${
              outcome === "merger"
                ? "bg-violet-500/30 text-violet-100 shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Merger (~50%)
          </button>
          <button
            type="button"
            onClick={() => handleOutcomeChange("flyby")}
            className={`cursor-pointer rounded-lg px-2.5 py-1 font-medium transition-all duration-150 ${
              outcome === "flyby"
                ? "bg-sky-500/30 text-sky-100 shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Fly-by (~50%)
          </button>
        </div>
      </div>
    </div>
  );
}
