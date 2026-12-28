import { useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  Minus,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import {
  COSMIC_OUTCOMES,
  COSMIC_PLAYBACK_SPEEDS,
  COSMIC_TIME_PRESETS,
  buildCosmicNarrative,
  deltaYearsToSlider,
  formatCompactEpochPill,
  formatPlainTimeOffset,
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
  background: "rgba(139, 92, 246, 0.2)",
  borderColor: "rgba(167, 139, 250, 0.5)",
  boxShadow: "inset 0 0 12px rgba(139, 92, 246, 0.14)",
};

/**
 * Visitor-first Cosmic Time Machine (collapsed by default so initial galaxy view stays uncluttered).
 * Uses exact closed-form Planck 2018 flat LCDM + self-consistent Milky Way / M31 kinematics.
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
  const [showPhysics, setShowPhysics] = useState(false);

  const sliderVal = deltaYearsToSlider(deltaYears);
  const activeSpeed =
    COSMIC_PLAYBACK_SPEEDS.find((s) => s.id === playbackSpeedId) ||
    COSMIC_PLAYBACK_SPEEDS[2];
  const narrative = buildCosmicNarrative(cosmicState);

  // Collapsed by default: sleek bottom-left obsidian-glass pill with clear Explore cue
  if (!isOpen) {
    return (
      <div className="pointer-events-none fixed bottom-[76px] left-4 z-20">
        <button
          type="button"
          onClick={() => onToggleOpen(true)}
          style={PANEL_SURFACE}
          title="Open Cosmic Time Machine — see how the galaxy and universe evolve over billions of years"
          className="pointer-events-auto group inline-flex cursor-pointer items-center gap-2.5 rounded-full px-3.5 py-2 text-left transition-all duration-150 ease-out hover:border-violet-400/55 hover:shadow-[0_0_20px_rgba(139,92,246,0.22)] active:scale-[0.98]"
        >
          <Clock
            size={13}
            className={`shrink-0 ${
              isPlaying ? "animate-pulse text-violet-300" : "text-violet-300/90"
            }`}
          />
          <span className="text-[11.5px] font-semibold tracking-wide text-white">
            Future Time Machine
          </span>
          <span className="text-slate-500">·</span>
          <span className="font-mono text-[11px] font-semibold tabular-nums text-violet-200">
            {formatCompactEpochPill(deltaYears)}
          </span>
          <span className="ml-0.5 inline-flex items-center gap-0.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-2 py-0.5 font-mono text-[9.5px] font-semibold text-violet-200 transition-colors group-hover:border-violet-300/60 group-hover:bg-violet-500/25 group-hover:text-white">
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

  const stretchText =
    cosmicState.expansionPercent < 0.0005
      ? "+0.0%"
      : cosmicState.expansionPercent < 1
        ? `+${cosmicState.expansionPercent.toFixed(3)}%`
        : `+${cosmicState.expansionPercent.toFixed(1)}% larger`;

  return (
    <div className="pointer-events-none fixed bottom-[76px] left-4 z-20 w-[23rem] max-w-[calc(100vw-2rem)]">
      <section
        style={PANEL_SURFACE}
        aria-label="Cosmic Time Machine"
        className="pointer-events-auto max-h-[calc(100vh-195px)] overflow-y-auto rounded-2xl p-3.5 text-white sidebar-scroll"
      >
        {/* 1. Header: Clear Title + 1-Line Purpose Subtitle + Collapse Button */}
        <div className="mb-2.5 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Clock size={13} className="shrink-0 text-violet-300" />
              <h2 className="text-xs font-bold tracking-wide text-white">
                Cosmic Time Machine
              </h2>
            </div>
            <p className="mt-0.5 text-[10.5px] leading-snug text-slate-400">
              See how our galaxy and the universe change over billions of years.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onToggleOpen(false)}
            aria-label="Collapse Cosmic Time Machine"
            title="Minimize to pill"
            className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] text-slate-300 transition-colors hover:bg-white/12 hover:text-white"
          >
            <Minus size={12} />
          </button>
        </div>

        {/* 2. Live Offset Badge + Play/Pause + Reset */}
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-violet-400/25 bg-violet-500/[0.08] px-2.5 py-1.5">
          <span className="truncate font-mono text-[11px] font-semibold tabular-nums text-violet-100">
            {formatPlainTimeOffset(deltaYears)}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onTogglePlay}
              style={isPlaying ? ACTIVE_VIOLET_PILL : undefined}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[9.5px] font-semibold tracking-wider transition-colors ${
                isPlaying
                  ? "text-violet-100"
                  : "border-white/15 bg-white/[0.07] text-white hover:border-violet-400/50 hover:bg-violet-500/20"
              }`}
            >
              {isPlaying ? <Pause size={10} /> : <Play size={10} />}
              <span>{isPlaying ? "PAUSE" : "PLAY"}</span>
            </button>
            <button
              type="button"
              onClick={onReset}
              aria-label="Reset to Today"
              title="Jump back to Today"
              className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.05] text-slate-300 transition-colors hover:bg-white/12 hover:text-white"
            >
              <RotateCcw size={10.5} />
            </button>
          </div>
        </div>

        {/* 2B. Sawala et al. (2025) Two-Outcome Toggle: Merger (~50%) vs Fly-by (~50%) */}
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5">
          <span
            title="Sawala et al. (2025, Nature Astronomy) Hubble/Gaia simulations including LMC & M33 find ~50% odds of a Milky Way–Andromeda merger within 10 billion years."
            className="font-mono text-[9px] font-semibold tracking-wider text-slate-400 uppercase"
          >
            Outcome
          </span>
          <div className="flex items-center gap-1">
            {COSMIC_OUTCOMES.map((opt) => {
              const active = outcome === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectOutcome(opt.id)}
                  style={active ? ACTIVE_VIOLET_PILL : undefined}
                  className={`cursor-pointer rounded-lg border px-2 py-0.5 font-mono text-[9px] font-semibold transition-colors ${
                    active
                      ? "text-violet-100"
                      : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Live Plain-English "What's Happening" Narrative */}
        <div className="mb-2.5 rounded-xl border border-white/[0.07] bg-black/35 px-2.5 py-2 text-[10.5px] leading-relaxed text-slate-200">
          {narrative}
        </div>

        {/* 4. Human-Readable Preset Buttons (Smooth Ease-In-Out Jumps) */}
        <div className="mb-2 grid grid-cols-3 gap-1">
          {COSMIC_TIME_PRESETS.map((preset) => {
            const isSelected =
              preset.deltaYears === 0
                ? deltaYears < 1e4
                : Math.abs(deltaYears - preset.deltaYears) / preset.deltaYears <
                  0.015;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onJumpToYears(preset.deltaYears)}
                style={isSelected ? ACTIVE_VIOLET_PILL : undefined}
                className={`cursor-pointer rounded-lg border px-1.5 py-1 font-mono text-[9.5px] font-semibold tracking-wide transition-colors ${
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

        {/* 5. Readable Scrubber Slider with Clear Tick Labels */}
        <div className="mb-2.5 px-0.5">
          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={sliderVal}
            aria-label="Scrub future time from Today to +10 billion years"
            onChange={(e) => onScrubYears(sliderToDeltaYears(parseFloat(e.target.value)))}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-violet-400"
          />
          <div className="mt-1 flex items-center justify-between font-mono text-[8.5px] text-slate-400">
            <span>Today</span>
            <span>1B</span>
            <span>4.5B</span>
            <span>10B yrs</span>
          </div>
        </div>

        {/* 6. Strictly Linear Playback Speed Selector + Plain Caption */}
        <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.025] px-2 py-1.5">
          <div className="flex items-center gap-0.5">
            {COSMIC_PLAYBACK_SPEEDS.map((sp) => {
              const active = sp.id === activeSpeed.id;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => onSelectPlaybackSpeed(sp.id)}
                  style={active ? ACTIVE_VIOLET_PILL : undefined}
                  title={`Linear playback: ${sp.caption}`}
                  className={`cursor-pointer rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-semibold transition-colors ${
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
          <span className="truncate font-mono text-[9px] text-slate-400">
            {activeSpeed.caption}
          </span>
        </div>

        {/* 7. 3-Bullet Visual "What Moves & Why" Legend */}
        <div className="mb-2.5 space-y-1 rounded-xl border border-white/[0.06] bg-black/25 px-2.5 py-2 text-[9.5px] leading-snug text-slate-300">
          <div className="flex items-start gap-2">
            <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300" />
            <span>
              <strong className="font-semibold text-slate-100">
                Milky Way (stays same size):
              </strong>{" "}
              Spins steadily — gravity holds it together.
            </span>
          </div>
          <div className="flex items-start gap-2">
            <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-300" />
            <span>
              <strong className="font-semibold text-slate-100">
                Andromeda (moves closer):
              </strong>{" "}
              Gravity is pulling our neighboring galaxy toward us.
            </span>
          </div>
          <div className="flex items-start gap-2">
            <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-300" />
            <span>
              <strong className="font-semibold text-slate-100">
                Distant galaxies (spread apart):
              </strong>{" "}
              Space itself stretches between faraway galaxies.
            </span>
          </div>
        </div>

        {/* 8. Primary Plain-English 2x2 Metrics Grid */}
        <div className="mb-2 grid grid-cols-2 gap-1.5">
          <div
            title="How much farther apart unbound distant galaxies have stretched due to cosmic expansion (bound galaxies like the Milky Way do not stretch)."
            className="rounded-xl border border-white/[0.07] bg-black/35 px-2.5 py-1.5"
          >
            <p className="text-[9px] font-medium text-slate-400">
              Deep Space Stretch
            </p>
            <p className="font-mono text-xs font-semibold tabular-nums text-violet-200">
              {stretchText}
            </p>
            <p className="text-[8.5px] text-slate-500">
              {deltaYears < 1e4 ? "today's size" : "distant galaxies only"}
            </p>
          </div>

          <div
            title="Full orbits the Solar System has completed around Sagittarius A* at 230 km/s (1 galactic year ≈ 219 million years)."
            className="rounded-xl border border-white/[0.07] bg-black/35 px-2.5 py-1.5"
          >
            <p className="text-[9px] font-medium text-slate-400">
              Sun&apos;s Galaxy Laps
            </p>
            <p className="font-mono text-xs font-semibold tabular-nums text-amber-200">
              {cosmicState.solOrbits < 10
                ? cosmicState.solOrbits.toFixed(2)
                : cosmicState.solOrbits.toFixed(1)}{" "}
              laps
            </p>
            <p className="text-[8.5px] text-slate-500">1 lap ≈ 219M yrs</p>
          </div>

          <div
            title="Distance between the Milky Way and Andromeda (M31) along the selected Sawala et al. (2025) Merger or Fly-by trajectory."
            className="rounded-xl border border-white/[0.07] bg-black/35 px-2.5 py-1.5"
          >
            <p className="text-[9px] font-medium text-slate-400">
              Andromeda Distance
            </p>
            <p className="truncate font-mono text-xs font-semibold tabular-nums text-emerald-200">
              {cosmicState.m31IsMerged
                ? "Elliptical remnant"
                : `${cosmicState.m31DistanceMly.toFixed(2)}M ly`}
            </p>
            <p className="truncate text-[8.5px] text-slate-500">
              {cosmicState.m31PhaseLabel}
            </p>
          </div>

          <div
            title="Total elapsed time since the Big Bang in Planck 2018 flat ΛCDM cosmology (today ≈ 13.80 billion years)."
            className="rounded-xl border border-white/[0.07] bg-black/35 px-2.5 py-1.5"
          >
            <p className="text-[9px] font-medium text-slate-400">
              Universe Age
            </p>
            <p className="font-mono text-xs font-semibold tabular-nums text-sky-200">
              {cosmicState.universeAgeGyr.toFixed(2)}B yrs
            </p>
            <p className="text-[8.5px] text-slate-500">since Big Bang</p>
          </div>
        </div>

        {/* 9. Tier 2 Collapsible Accordion: Exact Physics & Model Assumptions (Closed by Default) */}
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.02]">
          <button
            type="button"
            onClick={() => setShowPhysics((v) => !v)}
            aria-expanded={showPhysics}
            className="flex w-full cursor-pointer items-center justify-between px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 transition-colors hover:text-white"
          >
            <span>Show Physics &amp; Assumptions</span>
            {showPhysics ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>

          {showPhysics && (
            <div className="space-y-2 border-t border-white/[0.07] px-2.5 py-2 text-[9.5px]">
              <div className="grid grid-cols-3 gap-1.5">
                <div
                  title="Dimensionless Friedmann scale factor a(t) relative to today (a(t0) = 1)."
                  className="rounded-lg bg-black/35 px-2 py-1"
                >
                  <p className="font-mono text-[8px] text-slate-400">a(t)</p>
                  <p className="font-mono text-[10.5px] font-semibold tabular-nums text-white">
                    {cosmicState.scaleFactor.toFixed(5)}×
                  </p>
                  <p className="text-[8px] text-slate-500">scale factor</p>
                </div>
                <div
                  title="Instantaneous Hubble expansion rate H(t) = H0 * sqrt(Ωm a^-3 + ΩΛ)."
                  className="rounded-lg bg-black/35 px-2 py-1"
                >
                  <p className="font-mono text-[8px] text-slate-400">H(t)</p>
                  <p className="font-mono text-[10.5px] font-semibold tabular-nums text-sky-200">
                    {cosmicState.hubbleParameter.toFixed(2)}
                  </p>
                  <p className="text-[8px] text-slate-500">expansion rate</p>
                </div>
                <div
                  title="Cosmic Microwave Background blackbody temperature T_CMB(t) = 2.7255 K / a(t)."
                  className="rounded-lg bg-black/35 px-2 py-1"
                >
                  <p className="font-mono text-[8px] text-slate-400">T_CMB</p>
                  <p className="font-mono text-[10.5px] font-semibold tabular-nums text-amber-200">
                    {cosmicState.cmbTempK.toFixed(4)} K
                  </p>
                  <p className="text-[8px] text-slate-500">Big Bang afterglow</p>
                </div>
              </div>

              <div
                className={`rounded-lg border px-2 py-1 font-mono text-[8.5px] font-semibold ${
                  cosmicState.isMergerRegime
                    ? "border-amber-400/35 bg-amber-500/12 text-amber-200"
                    : "border-emerald-400/25 bg-emerald-500/10 text-emerald-200"
                }`}
              >
                {cosmicState.modelRegimeLabel}
              </div>

              <p className="text-[8.5px] leading-relaxed text-slate-400">
                Closed-form Planck 2018 flat ΛCDM (H₀=67.4 km/s/Mpc, Ωₘ=0.315, Ω_Λ=0.685; Ωᵣ
                neglected for Δt≥0). Milky Way uses density-wave arms (Ωₚ=27 km/s/kpc) and
                v₀=230 km/s at R₀=8.2 kpc. M31 Merger (~50%, ~7.6 Gyr median) vs Fly-by (~50%)
                follows Sawala et al. (2025, Nature Astronomy) including LMC/M33 perturbations.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default CosmicTimeMachine;
