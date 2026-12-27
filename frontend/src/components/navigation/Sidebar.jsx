import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Activity,
  ChevronDown,
  ChevronRight,
  CloudLightning,
  CloudRain,
  Compass,
  Flame,
  Globe2,
  Mountain,
  Orbit,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldAlert,
  Sparkles,
  Sunrise,
  Thermometer,
  Trees,
  Wind,
} from "lucide-react";

const NAV_SECTIONS = [
  {
    id: "explorer",
    label: "Earth Explorer",
    basePath: "/explorer",
    icon: Globe2,
    items: [
      { to: "/explorer/modern", label: "Modern Earth", icon: Globe2 },
      { to: "/explorer/ancient", label: "Ancient Earth", icon: Mountain },
      { to: "/explorer/prehistoric", label: "Prehistoric Earth", icon: Trees },
    ],
  },
  {
    id: "hazards",
    label: "Live Hazards",
    basePath: "/hazards",
    icon: ShieldAlert,
    items: [
      { to: "/hazards/volcanoes", label: "Active Volcanoes", icon: Mountain },
      { to: "/hazards/wildfires", label: "Wildfires", icon: Flame },
      { to: "/hazards/earthquakes", label: "Earthquakes", icon: Activity },
      { to: "/hazards/storms", label: "Storms & Floods", icon: CloudLightning },
    ],
  },
  {
    id: "atmosphere",
    label: "Atmosphere & Climate",
    basePath: "/atmosphere",
    icon: Wind,
    items: [
      { to: "/atmosphere/air-quality", label: "Air Quality", icon: Wind },
      { to: "/atmosphere/weather", label: "Weather & Temp", icon: Thermometer },
      { to: "/atmosphere/precipitation", label: "Precipitation", icon: CloudRain },
    ],
  },
  {
    id: "space",
    label: "Space & Orbital",
    basePath: "/space",
    icon: Orbit,
    items: [
      { to: "/space", label: "Solar System", icon: Orbit, end: true },
      { to: "/space/outer-space", label: "Outer Space", icon: Sparkles },
    ],
  },
];

const SIDEBAR_GLASS_STYLE = {
  background: "rgba(8, 12, 22, 0.56)",
  backdropFilter: "blur(22px) saturate(140%)",
  WebkitBackdropFilter: "blur(22px) saturate(140%)",
  border: "1px solid rgba(255, 255, 255, 0.09)",
  boxShadow: "0 16px 40px rgba(0, 0, 0, 0.45)",
};

const ACTIVE_PILL_STYLE = {
  background: "rgba(56, 189, 248, 0.12)",
  borderColor: "rgba(56, 189, 248, 0.35)",
  boxShadow: "inset 0 0 12px rgba(56, 189, 248, 0.08)",
};

function isLiveSkyPath(pathname) {
  return pathname.startsWith("/space/live-sky") || pathname.startsWith("/live-sky");
}

function isSpaceOrbitalPath(pathname) {
  return pathname.startsWith("/space") && !isLiveSkyPath(pathname);
}

function getSectionIdForPath(pathname) {
  if (isLiveSkyPath(pathname)) return null;
  if (isSpaceOrbitalPath(pathname)) return "space";
  const match = NAV_SECTIONS.find((section) =>
    pathname.startsWith(section.basePath)
  );
  return match ? match.id : "explorer";
}

function SidebarSubLink({ item, onNavigate }) {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.to}
      end={Boolean(item.end)}
      onClick={onNavigate}
      style={({ isActive }) => (isActive ? ACTIVE_PILL_STYLE : undefined)}
      className={({ isActive }) =>
        `group flex items-center gap-2.5 rounded-xl border px-3 py-2 text-xs transition-colors ${
          isActive
            ? "font-semibold text-sky-100"
            : "border-transparent font-medium text-slate-300 hover:bg-white/[0.05] hover:text-white"
        }`
      }
    >
      {({ isActive }) => (
        <>
          <Icon
            size={14}
            strokeWidth={1.5}
            className={`shrink-0 transition-colors ${
              isActive
                ? "text-sky-300"
                : "text-slate-400 group-hover:text-slate-100"
            }`}
          />
          <span className="truncate">{item.label}</span>
        </>
      )}
    </NavLink>
  );
}

function SidebarSection({
  section,
  isExpanded,
  isSectionActive,
  onToggle,
  onNavigate,
}) {
  const Icon = section.icon;
  const hasChildren = Array.isArray(section.items) && section.items.length > 0;

  return (
    <div className="flex flex-col">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isExpanded}
        style={isSectionActive && !isExpanded ? ACTIVE_PILL_STYLE : undefined}
        className={`group flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors ${
          isSectionActive && !isExpanded
            ? "font-semibold text-sky-100"
            : "border-transparent font-medium text-slate-200 hover:bg-white/[0.05] hover:text-white"
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Icon
            size={16}
            strokeWidth={1.5}
            className={`shrink-0 transition-colors ${
              isSectionActive
                ? "text-sky-300"
                : "text-slate-300 group-hover:text-white"
            }`}
          />
          <span
            className={`truncate text-xs ${
              isSectionActive ? "font-semibold text-white" : ""
            }`}
          >
            {section.label}
          </span>
        </div>
        {hasChildren &&
          (isExpanded ? (
            <ChevronDown
              size={14}
              strokeWidth={1.5}
              className="shrink-0 text-slate-300"
            />
          ) : (
            <ChevronRight
              size={14}
              strokeWidth={1.5}
              className="shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-slate-200"
            />
          ))}
      </button>

      {hasChildren && isExpanded && (
        <div className="mt-1 flex flex-col gap-0.5 pl-8">
          {section.items.map((item) => (
            <SidebarSubLink key={item.to} item={item} onNavigate={onNavigate} />
          ))}
        </div>
      )}
    </div>
  );
}

function Sidebar({ isOpen, isOverview = false, onToggle, onClose }) {
  const { pathname } = useLocation();
  const [openSectionId, setOpenSectionId] = useState(() =>
    getSectionIdForPath(pathname)
  );

  // Close overlay drawer immediately on Escape
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  const handleToggleSection = (id) => {
    setOpenSectionId((prev) => (prev === id ? null : id));
  };

  // Auto-close overlay drawer whenever any navigation link/mode item is selected
  const handleNavigate = () => {
    onClose();
  };

  const liveSkyActive = isLiveSkyPath(pathname);
  const spaceOrbitalActive = isSpaceOrbitalPath(pathname);

  return (
    <>
      {!isOpen &&
        (isOverview ? (
          <button
            type="button"
            onClick={onToggle}
            title="Open navigation menu"
            aria-label="Open navigation menu"
            className="pointer-events-auto fixed top-4 left-4 z-50 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-cyan-400/35 bg-[#070b14]/90 px-3.5 py-2 font-mono text-[11px] font-semibold tracking-[0.16em] text-slate-100 uppercase shadow-[0_8px_28px_rgba(0,0,0,0.6)] backdrop-blur-xl transition-all duration-150 hover:border-cyan-400/70 hover:bg-[#0b1222]/95 hover:text-white active:scale-[0.98]"
          >
            <PanelLeftOpen size={15} strokeWidth={1.75} className="text-cyan-300" />
            <span>MENU</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggle}
            title="Open sidebar"
            aria-label="Open navigation sidebar"
            style={SIDEBAR_GLASS_STYLE}
            className="pointer-events-auto fixed top-4 left-4 z-50 flex cursor-pointer items-center justify-center rounded-xl p-2 text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
          >
            <PanelLeftOpen size={17} strokeWidth={1.5} />
          </button>
        ))}

      {/* Dark backdrop — clicking anywhere outside the floating drawer smoothly collapses it */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`fixed inset-0 z-40 transition-opacity duration-200 ease-out ${
          isOverview ? "bg-black/50 backdrop-blur-[2px]" : "bg-black/15"
        } ${
          isOpen
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0"
        }`}
      />

      {/* Pure fixed floating rounded dark-glass drawer — zero layout shift */}
      <aside
        aria-label="Prime Meridian sidebar"
        aria-hidden={!isOpen}
        style={SIDEBAR_GLASS_STYLE}
        className={`fixed top-3 bottom-3 left-3 z-50 flex w-72 max-w-[calc(100vw-1.5rem)] flex-col rounded-2xl p-4 transition-[transform,opacity] duration-200 ease-out ${
          isOpen
            ? "pointer-events-auto translate-x-0 opacity-100"
            : "pointer-events-none -translate-x-[calc(100%+1.5rem)] opacity-0"
        }`}
      >
        {/* Clean Minimal Brand Header */}
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-white/[0.07] px-2 pb-3.5">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white">
              Prime Meridian
            </h1>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Earth Observation System
            </p>
          </div>
          <button
            type="button"
            onClick={onToggle}
            aria-label="Collapse navigation sidebar"
            className="rounded-xl p-1.5 text-slate-300 transition-colors hover:bg-white/[0.07] hover:text-white"
          >
            <PanelLeftClose size={16} strokeWidth={1.5} />
          </button>
        </div>

        <nav
          className="sidebar-scroll flex flex-1 flex-col gap-1 overflow-y-auto"
          aria-label="Primary navigation"
        >
          {/* Overview (direct link — no chevron) */}
          <NavLink
            to="/"
            end
            onClick={handleNavigate}
            style={({ isActive }) => (isActive ? ACTIVE_PILL_STYLE : undefined)}
            className={({ isActive }) =>
              `group flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                isActive
                  ? "font-semibold text-sky-100"
                  : "border-transparent font-medium text-slate-200 hover:bg-white/[0.05] hover:text-white"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Compass
                  size={16}
                  strokeWidth={1.5}
                  className={`shrink-0 transition-colors ${
                    isActive
                      ? "text-sky-300"
                      : "text-slate-300 group-hover:text-white"
                  }`}
                />
                <span className="truncate">Overview</span>
              </>
            )}
          </NavLink>

          {/* Expandable Navigation Sections (Earth Explorer, Live Hazards, Atmosphere & Climate, Space & Orbital) */}
          {NAV_SECTIONS.map((section) => {
            const isSectionActive =
              section.id === "space"
                ? spaceOrbitalActive
                : pathname.startsWith(section.basePath) &&
                  !liveSkyActive &&
                  !spaceOrbitalActive;
            const isExpanded = openSectionId === section.id;
            return (
              <SidebarSection
                key={section.id}
                section={section}
                isExpanded={isExpanded}
                isSectionActive={isSectionActive}
                onToggle={() => handleToggleSection(section.id)}
                onNavigate={handleNavigate}
              />
            );
          })}

          {/* Live Sky (direct link — no chevron, clean rounded LIVE pill matching Live Sky bar) */}
          <NavLink
            to="/space/live-sky"
            onClick={handleNavigate}
            style={liveSkyActive ? ACTIVE_PILL_STYLE : undefined}
            className={() =>
              `group flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                liveSkyActive
                  ? "font-semibold text-sky-100"
                  : "border-transparent font-medium text-slate-200 hover:bg-white/[0.05] hover:text-white"
              }`
            }
          >
            {() => (
              <>
                <div className="flex min-w-0 items-center gap-2.5">
                  <Sunrise
                    size={16}
                    strokeWidth={1.5}
                    className={`shrink-0 transition-colors ${
                      liveSkyActive
                        ? "text-sky-300"
                        : "text-slate-300 group-hover:text-white"
                    }`}
                  />
                  <span className="truncate">Live Sky</span>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 font-mono text-[9px] font-semibold tracking-[0.14em] text-emerald-200 uppercase">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
                  <span>LIVE</span>
                </span>
              </>
            )}
          </NavLink>
        </nav>
      </aside>
    </>
  );
}

export default Sidebar;
