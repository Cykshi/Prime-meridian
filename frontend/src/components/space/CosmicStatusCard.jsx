import { Expand, Orbit, Thermometer } from "lucide-react";
import { buildCosmicStatus } from "../../utils/cosmologyPhysics";

const TEXT_SHADOW_STYLE = {
  textShadow: "0 2px 14px rgba(0, 0, 0, 0.9), 0 1px 3px rgba(0, 0, 0, 0.96)",
};

const PHASE_COLOR_BY_ACCENT = {
  emerald: "text-emerald-300",
  amber: "text-amber-300",
  violet: "text-violet-300",
  sky: "text-cyan-300",
};

/**
 * Frameless Floating Cosmic Epoch Readout (inspired by Prime Meridian's Prehistoric Epoch view).
 * Zero box, zero border, zero background fill, pointer-events-none.
 * Completely hidden on initial load at Today / idle; smoothly fades in on Play or when scrubbed past Today.
 */
function CosmicStatusCard({
  cosmicState,
  deltaYears,
  isPlaying,
  rightDrawerOpen,
  hidden = false,
}) {
  const isActive = !hidden && (isPlaying || deltaYears >= 1e4);
  const status = buildCosmicStatus(cosmicState);
  const phaseColor = PHASE_COLOR_BY_ACCENT[status.accent] || "text-emerald-300";

  const stretchVal =
    cosmicState.expansionPercent < 0.05
      ? "0.0"
      : cosmicState.expansionPercent.toFixed(1);
  const m31Stat = cosmicState.m31IsMerged
    ? "Merged"
    : `${cosmicState.m31DistanceMly.toFixed(2)} Mly M31`;
  const tcmbStat = `${cosmicState.cmbTempK.toFixed(2)} K CMB`;

  // Shift cleanly left of the 22rem right-hand inspector drawer when open (zero overlap at 1280x720 & 1440x900)
  const rightPosClass = rightDrawerOpen
    ? "right-5 lg:right-[23.75rem]"
    : "right-5";

  return (
    <div
      aria-live="polite"
      aria-hidden={!isActive}
      style={TEXT_SHADOW_STYLE}
      className={`pointer-events-none fixed bottom-[80px] z-20 w-[340px] max-w-[calc(100vw-2.5rem)] select-none transition-all duration-300 ease-out ${rightPosClass} ${
        isActive ? "translate-y-0 opacity-100" : "translate-y-1.5 opacity-0"
      }`}
    >
      {/* 1. Short Narrative (2-3 concise lines, regular weight, soft off-white) */}
      <p className="text-[12.5px] leading-relaxed font-normal text-slate-100/85">
        {status.text}
      </p>

      {/* 2. Inline Icon Stats Row (no pill boxes, clean icons + tabular-nums) */}
      <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11.5px] font-medium tabular-nums text-slate-200/90">
        <span className="inline-flex items-center gap-1">
          <Expand size={12} className="shrink-0 text-violet-300" />
          <span>+{stretchVal}% stretch</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <Orbit size={12} className="shrink-0 text-emerald-300" />
          <span>{m31Stat}</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <Thermometer size={12} className="shrink-0 text-amber-300" />
          <span>{tcmbStat}</span>
        </span>
      </div>

      {/* 3. Oversized Hero Epoch Line (crisp white display text) */}
      <p className="mt-1.5 text-[27px] leading-[1.12] font-bold tracking-tight tabular-nums text-white">
        {status.heroEpoch}
      </p>

      {/* 4. Colored Phase Title • Short Descriptor */}
      <p className="mt-1 flex items-center gap-1.5 text-[12.5px] font-medium">
        <span className={`font-semibold ${phaseColor}`}>{status.phaseTitle}</span>
        <span className="text-slate-400">•</span>
        <span className="text-slate-200/90">{status.phaseDescriptor}</span>
      </p>
    </div>
  );
}

export default CosmicStatusCard;
