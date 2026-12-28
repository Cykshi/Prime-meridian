import { Info, Minus } from "lucide-react";
import { buildCosmicStatus } from "../../utils/cosmologyPhysics";

const CARD_SURFACE = {
  background: "rgba(5, 8, 17, 0.88)",
  backdropFilter: "blur(10px) saturate(125%)",
  WebkitBackdropFilter: "blur(10px) saturate(125%)",
  border: "1px solid rgba(255, 255, 255, 0.13)",
  boxShadow:
    "inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 14px 40px rgba(0, 0, 0, 0.7)",
};

const DOT_COLOR_BY_ACCENT = {
  violet: "bg-violet-400 shadow-[0_0_8px_rgba(167,139,250,0.75)]",
  emerald: "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]",
  amber: "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]",
  sky: "bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.75)]",
};

/**
 * Compact Bottom-Right Live Status Card ("What's Happening") for Outer Space.
 * Automatically shifts clear of the right-hand drawer when open and clears the bottom dock.
 */
function CosmicStatusCard({
  cosmicState,
  isOpen,
  onToggleOpen,
  rightDrawerOpen,
  hidden = false,
}) {
  if (hidden) return null;

  const status = buildCosmicStatus(cosmicState);
  const dotClass = DOT_COLOR_BY_ACCENT[status.accent] || DOT_COLOR_BY_ACCENT.violet;

  // Automatically shift left of the 22rem right-hand drawer when open (zero overlap at 1280x720 & 1440x900)
  const rightPosClass = rightDrawerOpen
    ? "right-4 lg:right-[23.75rem]"
    : "right-4";

  if (!isOpen) {
    return (
      <div
        className={`pointer-events-none fixed bottom-[76px] z-20 transition-all duration-200 ${rightPosClass}`}
      >
        <button
          type="button"
          onClick={() => onToggleOpen(true)}
          style={CARD_SURFACE}
          title="Show live cosmic status"
          className="pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium text-slate-200 transition-colors hover:border-violet-400/50 hover:text-white"
        >
          <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
          <span className="tracking-wide uppercase">{status.phaseLabel}</span>
          <Info size={12} className="text-slate-400" />
        </button>
      </div>
    );
  }

  return (
    <div
      className={`pointer-events-none fixed bottom-[76px] z-20 w-[308px] max-w-[calc(100vw-2rem)] transition-all duration-200 ${rightPosClass}`}
    >
      <section
        style={CARD_SURFACE}
        aria-label="Cosmic live status"
        className="pointer-events-auto rounded-2xl px-3.5 py-2.5 text-white"
      >
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
            <span className="truncate text-[10.5px] font-semibold tracking-wider text-slate-200 tabular-nums uppercase">
              {status.phaseLabel} · {status.epochLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onToggleOpen(false)}
            aria-label="Collapse live status card"
            title="Minimize"
            className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md border border-white/10 bg-white/[0.04] text-slate-400 transition-colors hover:bg-white/12 hover:text-white"
          >
            <Minus size={11} />
          </button>
        </div>

        <p className="text-[11.5px] leading-snug text-slate-300 tabular-nums">
          {status.text}
        </p>
      </section>
    </div>
  );
}

export default CosmicStatusCard;
