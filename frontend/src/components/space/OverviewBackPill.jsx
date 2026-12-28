import { ArrowLeft, Globe2 } from "lucide-react";

const PILL_SURFACE = {
  background: "rgba(5, 8, 17, 0.88)",
  backdropFilter: "blur(10px) saturate(125%)",
  WebkitBackdropFilter: "blur(10px) saturate(125%)",
  border: "1px solid rgba(255, 255, 255, 0.13)",
  boxShadow:
    "inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 10px 30px rgba(0, 0, 0, 0.62)",
};

/**
 * Reusable Obsidian Glass hierarchical step-back navigation pill for Solar System
 * and Outer Space. Sits cleanly in the upper-left HUD with a subtle Esc hint.
 */
function OverviewBackPill({
  primaryLabel = "Back to Overview",
  onPrimary,
  secondaryLabel = null,
  onSecondary = null,
  showEscHint = true,
  className = "",
}) {
  if (!onPrimary && !onSecondary) return null;

  return (
    <div className={`pointer-events-auto flex flex-wrap items-center gap-1.5 ${className}`}>
      {onPrimary && (
        <button
          type="button"
          onClick={onPrimary}
          style={PILL_SURFACE}
          title={`${primaryLabel} (Esc)`}
          className="group inline-flex cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-semibold tracking-wide text-sky-100 transition-all duration-150 ease-out hover:border-sky-400/60 hover:bg-sky-500/20 hover:text-white hover:shadow-[0_0_16px_rgba(56,189,248,0.28)] active:scale-[0.97]"
        >
          <ArrowLeft
            size={12}
            className="shrink-0 text-sky-300 transition-transform duration-150 group-hover:-translate-x-0.5"
          />
          <span className="whitespace-nowrap">{primaryLabel}</span>
          {showEscHint && (
            <kbd className="hidden rounded border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[8.5px] font-medium text-slate-400 sm:inline-block">
              ESC
            </kbd>
          )}
        </button>
      )}

      {secondaryLabel && onSecondary && (
        <button
          type="button"
          onClick={onSecondary}
          style={PILL_SURFACE}
          title={secondaryLabel}
          className="group inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1.5 font-mono text-[10px] font-semibold tracking-wider text-slate-200 transition-all duration-150 ease-out hover:border-sky-400/50 hover:bg-white/10 hover:text-white active:scale-[0.97]"
        >
          <Globe2 size={11} className="shrink-0 text-sky-300/90" />
          <span className="whitespace-nowrap">{secondaryLabel}</span>
        </button>
      )}
    </div>
  );
}

export default OverviewBackPill;
