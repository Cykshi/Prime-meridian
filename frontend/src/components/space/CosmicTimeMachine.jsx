import { useState } from "react";
import { ArrowRight, Clock, Minus, Pause, Play, RotateCcw } from "lucide-react";
import {
  COSMIC_OUTCOMES,
  COSMIC_PLAYBACK_SPEEDS,
  COSMIC_SLIDER_TICKS,
  COSMIC_TIME_PRESETS,
  epochToSlider,
  formatCompactEpochPill,
  sliderToDeltaYears,
} from "../../utils/cosmologyPhysics";

const PANEL_SURFACE = {
  background: "rgba(5, 8, 17, 0.9)",
  backdropFilter: "blur(10px) saturate(125%)",
  WebkitBackdropFilter: "blur(10px) saturate(125%)",
  border: "1px solid rgba(255, 255, 255, 0.13)",
  boxShadow:
    "inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 16px 44px rgba(0, 0, 0, 0.72)",
};

const ACTIVE_VIOLET_PILL = {
  background: "rgba(139, 92, 246, 0.22)",
  borderColor: "rgba(167, 139, 250, 0.55)",
  boxShadow: "inset 0 0 10px rgba(139, 92, 246, 0.16)",
};

/**
 * Compact, clutter-free Cosmic Time Machine (collapsed by default).
 * 7-row obsidian-glass panel with unified sans + tabular-nums typography and zero clipping.
 */
function CosmicTimeMachine({
  isOpen,
  onToggleOpen,
  deltaYears,
  cosmicState,
  outcome,
  onSelectOutcome,
  isPlaying,
  onTogglePlay,
  playbackSpeedId,
  onSelectPlaybackSpeed,
  onJumpToYears,
  onScrubYears,
  onReset,
}) {
  const [showMath, setShowMath] = useState(false);

  const sliderVal = epochToSlider(deltaYears);
  const sliderPct = sliderVal * 100;
  const activeSpeed =
    COSMIC_PLAYBACK_SPEEDS.find((s) => s.id === playbackSpeedId) ||
    COSMIC_PLAYBACK_SPEEDS[2];

  if (!isOpen) {
    return (
      <div className="pointer-events-none fixed bottom-[76px] left-4 z-20">
        <button
          type="button"
          onClick={() => onToggleOpen(true)}
          style={PANEL_SURFACE}
          title="Open Cosmic Time Machine"
          className="pointer-events-auto group inline-flex cursor-pointer items-center gap-2 rounded-full px-3.5 py-2 text-left transition-all duration-150 ease-out hover:border-violet-400/55 hover:shadow-[0_0_20px_rgba(139,92,246,0.22)] active:scale-[0.98]"
        >
          <Clock
            size={13}
            className={`shrink-0 ${
              isPlaying ? "animate-pulse text-violet-300" : "text-violet-300/90"
            }`}
          />
          <span className="text-xs font-semibold tracking-tight text-white">
            Cosmic Time Machine
          </span>
          <span className="text-slate-500">·</span>
          <span className="text-[11.5px] font-semibold tabular-nums text-violet-200">
            {formatCompactEpochPill(deltaYears)}
          </span>
          <span className="ml-0.5 inline-flex items-center gap-0.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-200 transition-colors group-hover:border-violet-300/60 group-hover:bg-violet-500/25 group-hover:text-white">
            <span>Explore</span>
            <ArrowRight
              size={10}
              className="transition-transform duration-150 group-hover:translate-x-0.5"
            />
          </span>
        </button>
      </div>
    );
  }

  const stretchShort =
    cosmicState.expansionPercent < 0.05
      ? "+0.0%"
      : `+${cosmicState.expansionPercent.toFixed(1)}%`;

  const m31Short = cosmicState.m31IsMerged
    ? "Merged"
    : `${cosmicState.m31DistanceMly.toFixed(2)}M ly`;

  const lapsShort =
    cosmicState.solOrbits < 10
      ? cosmicState.solOrbits.toFixed(1)
      : cosmicState.solOrbits.toFixed(0);

  return (
    <div className="pointer-events-none fixed bottom-[76px] left-4 z-20 w-[332px] max-w-[calc(100vw-2rem)]">
      <section
        style={PANEL_SURFACE}
        aria-label="Cosmic Time Machine"
        className="pointer-events-auto rounded-2xl p-3.5 text-white"
      >
        {/* Row 1: Header */}
        <div className="flex items-center justify-between gap-2 pb-2.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <Clock size={13} className="shrink-0 text-violet-300" />
            <h2 className="truncate text-[12.5px] font-semibold tracking-tight text-white">
              Cosmic Time Machine
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onToggleOpen(false)}
            aria-label="Collapse Cosmic Time Machine"
            title="Minimize"
            className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 transition-colors hover:bg-white/12 hover:text-white"
          >
            <Minus size={12} />
          </button>
        </div>

        {/* Row 2: Epoch & Playback */}
        <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] py-2.5">
          <span className="truncate text-[14px] font-semibold tracking-tight tabular-nums text-violet-100">
            {formatCompactEpochPill(deltaYears)}
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onTogglePlay}
              style={isPlaying ? ACTIVE_VIOLET_PILL : undefined}
              className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                isPlaying
                  ? "text-violet-100"
                  : "border-white/15 bg-white/[0.07] text-white hover:border-violet-400/50 hover:bg-violet-500/20"
              }`}
            >
              {isPlaying ? <Pause size={11} /> : <Play size={11} />}
              <span>{isPlaying ? "Pause" : "Play"}</span>
            </button>
            <button
              type="button"
              onClick={onReset}
              aria-label="Reset to Today"
              title="Reset to Today"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-slate-300 transition-colors hover:bg-white/12 hover:text-white"
            >
              <RotateCcw size={11.5} />
            </button>
          </div>
        </div>

        {/* Row 3: Outcome Segmented Toggle */}
        <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] py-2">
          <span
            title="Sawala et al. (2025, Nature Astronomy): ~50% merger vs ~50% fly-by odds within 10 Gyr"
            className="text-[11px] font-medium text-slate-400"
          >
            Outcome
          </span>
          <div className="inline-flex rounded-lg bg-white/[0.04] p-0.5">
            {COSMIC_OUTCOMES.map((opt) => {
              const active = outcome === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectOutcome(opt.id)}
                  style={active ? ACTIVE_VIOLET_PILL : undefined}
                  className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] font-medium tabular-nums transition-colors ${
                    active
                      ? "text-violet-100"
                      : "border-transparent text-slate-400 hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 4: 3x2 Presets Grid */}
        <div className="grid grid-cols-3 gap-1.5 border-t border-white/[0.08] py-2.5">
          {COSMIC_TIME_PRESETS.map((preset) => {
            const isSelected =
              preset.deltaYears === 0
                ? deltaYears < 1e4
                : Math.abs(deltaYears - preset.deltaYears) / preset.deltaYears < 0.015;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onJumpToYears(preset.deltaYears)}
                style={isSelected ? ACTIVE_VIOLET_PILL : undefined}
                className={`cursor-pointer rounded-lg border py-1 text-[11px] font-medium tabular-nums transition-colors ${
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

        {/* Row 5: Slider with Active Purple Fill + Mathematically Aligned Ticks */}
        <div className="border-t border-white/[0.08] pt-2.5 pb-2">
          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={sliderVal}
            aria-label="Scrub future time from Today to +10 billion years"
            onChange={(e) => onScrubYears(sliderToDeltaYears(parseFloat(e.target.value)))}
            style={{
              background: `linear-gradient(to right, #8b5cf6 0%, #a78bfa ${sliderPct}%, rgba(255,255,255,0.14) ${sliderPct}%, rgba(255,255,255,0.14) 100%)`,
            }}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full [&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-violet-200 [&::-moz-range-thumb]:bg-violet-500 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-violet-200 [&::-webkit-slider-thumb]:bg-violet-500 [&::-webkit-slider-thumb]:shadow-[0_0_8px_rgba(139,92,246,0.65)]"
          />
          <div className="relative mt-1.5 h-3.5 w-full text-[10px] font-medium tabular-nums text-slate-400">
            {COSMIC_SLIDER_TICKS.map((tick) => {
              const translate =
                tick.pct <= 0.1
                  ? "translateX(0%)"
                  : tick.pct >= 99.9
                    ? "translateX(-100%)"
                    : "translateX(-50%)";
              return (
                <span
                  key={tick.id}
                  style={{ left: `${tick.pct}%`, transform: translate }}
                  className="absolute top-0 whitespace-nowrap"
                >
                  {tick.label}
                </span>
              );
            })}
          </div>
        </div>

        {/* Row 6: 4-Pill Segmented Playback Speed Bar (Zero Inline Caption) */}
        <div className="border-t border-white/[0.08] py-2">
          <div className="grid grid-cols-4 gap-1 rounded-lg bg-white/[0.04] p-0.5">
            {COSMIC_PLAYBACK_SPEEDS.map((sp) => {
              const active = sp.id === activeSpeed.id;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => onSelectPlaybackSpeed(sp.id)}
                  style={active ? ACTIVE_VIOLET_PILL : undefined}
                  title={sp.caption}
                  className={`cursor-pointer rounded-md border py-1 text-[10.5px] font-medium tabular-nums transition-colors ${
                    active
                      ? "text-violet-100"
                      : "border-transparent text-slate-400 hover:text-white"
                  }`}
                >
                  {sp.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 7: Compact 1-Row Live Telemetry Strip + Collapsible Math Chip */}
        <div className="border-t border-white/[0.08] pt-2">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10.5px] tabular-nums">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-300">
              <span title="Unbound deep-space expansion (a(t) - 1)">
                <span className="text-slate-500">Stretch </span>
                <span className="font-semibold text-violet-200">{stretchShort}</span>
              </span>
              <span title="Milky Way – Andromeda separation">
                <span className="text-slate-500">M31 </span>
                <span className="font-semibold text-emerald-200">{m31Short}</span>
              </span>
              <span title="Solar orbits around Sagittarius A*">
                <span className="text-slate-500">Laps </span>
                <span className="font-semibold text-amber-200">{lapsShort}</span>
              </span>
              <span title="Universe age since Big Bang (Planck 2018 flat ΛCDM)">
                <span className="text-slate-500">Age </span>
                <span className="font-semibold text-sky-200">
                  {cosmicState.universeAgeGyr.toFixed(1)}B
                </span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowMath((v) => !v)}
              aria-expanded={showMath}
              title="Toggle exact ΛCDM parameters"
              className="shrink-0 cursor-pointer rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-slate-300 transition-colors hover:border-violet-400/45 hover:text-white"
            >
              {showMath ? "Math ▾" : "Math ▸"}
            </button>
          </div>

          {showMath && (
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/[0.07] pt-1.5 text-[10px] tabular-nums text-slate-300">
              <span title="Friedmann scale factor a(t)">
                a(t) <strong className="font-semibold text-white">{cosmicState.scaleFactor.toFixed(4)}</strong>
              </span>
              <span title="Hubble parameter H(t) in km/s/Mpc">
                H(t) <strong className="font-semibold text-sky-200">{cosmicState.hubbleParameter.toFixed(1)}</strong>
              </span>
              <span title="CMB temperature T_CMB0 / a(t)">
                T<sub>CMB</sub>{" "}
                <strong className="font-semibold text-amber-200">
                  {cosmicState.cmbTempK.toFixed(3)} K
                </strong>
              </span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default CosmicTimeMachine;
