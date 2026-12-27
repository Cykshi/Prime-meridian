import { useEffect, useRef } from "react";
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

const HUD_PANEL_GLASS_STYLE = {
  background:
    "radial-gradient(circle at 100% 0%, rgba(56, 189, 248, 0.11), transparent 55%), linear-gradient(165deg, rgba(8, 17, 31, 0.52) 0%, rgba(4, 9, 18, 0.44) 60%, rgba(7, 15, 28, 0.52) 100%)",
  backdropFilter: "blur(20px) saturate(150%)",
  WebkitBackdropFilter: "blur(20px) saturate(150%)",
  border: "1px solid rgba(125, 211, 252, 0.18)",
  boxShadow:
    "inset 0 1px 0 rgba(255, 255, 255, 0.06), 0 20px 56px rgba(0, 0, 0, 0.48)",
};

function useShrinkOnOutsideClick(ref, active, onShrink) {
  useEffect(() => {
    if (!active || typeof onShrink !== "function") return undefined;

    const handlePointerDown = (event) => {
      const node = ref.current;
      if (!node || node.contains(event.target)) return;
      onShrink();
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [ref, active, onShrink]);
}

export function HudCornerTicks() {
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2 left-2 h-2 w-2 border-t border-l border-[rgba(125,211,252,0.42)]"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2 left-2 h-2 w-2 border-b border-l border-[rgba(125,211,252,0.42)]"
      />
    </>
  );
}

export function HudPanelShell({ children, className = "", onClickOutside }) {
  const shellRef = useRef(null);
  useShrinkOnOutsideClick(shellRef, Boolean(onClickOutside), onClickOutside);

  return (
    <aside
      ref={shellRef}
      style={HUD_PANEL_GLASS_STYLE}
      className={`pointer-events-auto relative flex min-h-0 flex-1 flex-col rounded-2xl p-4 ${className}`}
    >
      <HudCornerTicks />
      {children}
    </aside>
  );
}

/**
 * Unified collapsible translucent spacecraft-HUD right-side panel for all live feeds
 * (Air Quality, Weather & Temp, Precipitation, Live Hazards, Space & Orbital).
 * Pure fixed overlay — collapsing to a compact pill causes zero globe resize or layout shift.
 */
function LiveHudPanel({
  icon: Icon,
  title,
  subtitle,
  count,
  badgeClass = "border-sky-400/35 bg-sky-400/15 text-sky-200",
  isCollapsed,
  onToggleCollapse,
  onRefresh,
  refreshing = false,
  refreshLabel = "Refresh live feed",
  headerSlot = null,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search...",
  searchLoading = false,
  children,
}) {
  const panelRef = useRef(null);
  useShrinkOnOutsideClick(panelRef, !isCollapsed, onToggleCollapse);

  // Compact floating header pill when minimized
  if (isCollapsed) {
    return (
      <div className="pointer-events-none fixed top-4 right-4 z-20 flex justify-end">
        <button
          type="button"
          onClick={onToggleCollapse}
          style={HUD_PANEL_GLASS_STYLE}
          aria-expanded="false"
          aria-label={`Expand ${title} panel`}
          className="pointer-events-auto group relative flex items-center gap-2.5 rounded-full px-3.5 py-2 text-left text-white transition-all duration-150 hover:border-[rgba(125,211,252,0.38)]"
        >
          {Icon && (
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-sky-300/25 bg-sky-400/15 text-sky-300">
              <Icon size={13} strokeWidth={1.75} />
            </span>
          )}
          <span className="text-xs font-semibold tracking-wide text-white">
            {title}
          </span>
          {count !== null && count !== undefined && (
            <span
              className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${badgeClass}`}
            >
              {count}
            </span>
          )}
          <ChevronDown
            size={14}
            strokeWidth={1.75}
            className="text-sky-200/80 transition-transform duration-150 group-hover:translate-y-0.5 group-hover:text-white"
          />
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed top-4 right-4 bottom-8 z-20 flex w-84 max-w-[calc(100vw-2rem)] flex-col gap-3">
      <aside
        ref={panelRef}
        style={HUD_PANEL_GLASS_STYLE}
        className="pointer-events-auto relative flex min-h-0 flex-1 flex-col rounded-2xl p-4"
      >
        <HudCornerTicks />

        {/* Optional top slot (e.g. SpacePage ISS / Asteroids switcher) */}
        {headerSlot}

        {/* Panel Header */}
        <div className="mb-3 flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            {Icon && (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-300/20 bg-sky-400/12 text-sky-300">
                <Icon size={16} strokeWidth={1.6} />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold text-white">{title}</h1>
              {subtitle && (
                <p className="truncate text-[11px] text-slate-300/75">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {count !== null && count !== undefined && (
              <span
                className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold ${badgeClass}`}
              >
                {count}
              </span>
            )}
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                aria-label={refreshLabel}
                title={refreshLabel}
                className="rounded-lg border border-white/10 bg-white/[0.06] p-1.5 text-slate-300 transition-colors hover:border-sky-300/35 hover:bg-sky-400/12 hover:text-white"
              >
                <RefreshCw
                  size={13}
                  className={refreshing ? "animate-spin" : ""}
                />
              </button>
            )}
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded="true"
              aria-label={`Minimize ${title} panel`}
              title="Minimize panel"
              className="rounded-lg border border-white/10 bg-white/[0.06] p-1.5 text-slate-300 transition-colors hover:border-sky-300/35 hover:bg-sky-400/12 hover:text-white"
            >
              <ChevronUp size={13} />
            </button>
          </div>
        </div>

        {/* Sleek Search Bar (optional) */}
        {typeof onSearchChange === "function" && (
          <div className="relative mb-3">
            <div className="flex items-center gap-2 rounded-xl border border-sky-300/20 bg-slate-950/45 px-2.5 py-1.5 transition-colors focus-within:border-sky-300/55 focus-within:bg-slate-950/65">
              {searchLoading ? (
                <Loader2
                  size={13}
                  className="shrink-0 animate-spin text-sky-300"
                />
              ) : (
                <Search size={13} className="shrink-0 text-slate-400" />
              )}
              <input
                type="text"
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-white placeholder:text-slate-400/80 focus:outline-none"
              />
              {searchValue && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label="Clear search"
                  className="rounded p-0.5 text-slate-400 transition-colors hover:text-white"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          </div>
        )}

        {children}
      </aside>
    </div>
  );
}

export default LiveHudPanel;
