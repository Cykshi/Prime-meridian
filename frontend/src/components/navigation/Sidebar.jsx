import { useEffect, useRef, useState } from "react";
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
  Radar,
  Rocket,
  ShieldAlert,
  Sun,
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
      { to: "/space/tracks", label: "Satellite Tracks", icon: Radar },
      { to: "/space/missions", label: "Missions", icon: Rocket },
      { to: "/space/weather", label: "Space Weather", icon: Sun },
    ],
  },
];

function getSectionIdForPath(pathname) {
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
      onClick={onNavigate}
      className={({ isActive }) =>
        `flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs transition-colors drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
          isActive
            ? "bg-emerald-500/20 font-semibold text-emerald-300"
            : "font-medium text-slate-200/90 hover:bg-white/10 hover:text-white"
        }`
      }
    >
      {({ isActive }) => (
        <>
          <Icon
            size={15}
            className={`shrink-0 ${
              isActive ? "text-emerald-400" : "text-slate-300"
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

  return (
    <div className="flex flex-col">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isExpanded}
        className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/10 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Icon
            size={16}
            className={`shrink-0 ${
              isSectionActive ? "text-emerald-400" : "text-slate-200"
            }`}
          />
          <span
            className={`truncate text-xs font-semibold ${
              isSectionActive ? "text-emerald-300" : "text-white"
            }`}
          >
            {section.label}
          </span>
        </div>
        {isExpanded ? (
          <ChevronDown size={15} className="shrink-0 text-slate-300" />
        ) : (
          <ChevronRight size={15} className="shrink-0 text-slate-400" />
        )}
      </button>

      {isExpanded && (
        <div className="mt-0.5 flex flex-col gap-0.5 pl-4">
          {section.items.map((item) => (
            <SidebarSubLink key={item.to} item={item} onNavigate={onNavigate} />
          ))}
        </div>
      )}
    </div>
  );
}

function Sidebar({ isOpen, onToggle, onClose }) {
  const { pathname } = useLocation();
  const sidebarRef = useRef(null);
  const reopenBtnRef = useRef(null);
  const [openSectionId, setOpenSectionId] = useState(() =>
    getSectionIdForPath(pathname)
  );

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleOutsidePointerDown = (event) => {
      const target = event.target;
      if (
        sidebarRef.current?.contains(target) ||
        reopenBtnRef.current?.contains(target)
      ) {
        return;
      }
      onClose();
    };

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
    };
  }, [isOpen, onClose]);

  const handleToggleSection = (id) => {
    setOpenSectionId((prev) => (prev === id ? null : id));
  };

  const handleMobileNavigate = () => {
    if (window.innerWidth < 1024) {
      onClose();
    }
  };

  return (
    <>
      {!isOpen && (
        <button
          ref={reopenBtnRef}
          type="button"
          onClick={onToggle}
          title="Open sidebar"
          aria-label="Open navigation sidebar"
          className="pointer-events-auto fixed top-4 left-4 z-50 flex items-center justify-center rounded-lg border border-white/15 bg-black/40 p-2 text-white/80 shadow-xl backdrop-blur-md transition-colors hover:bg-black/60 hover:text-white"
        >
          <PanelLeftOpen size={18} />
        </button>
      )}

      <aside
        ref={sidebarRef}
        aria-label="Prime Meridian sidebar"
        aria-hidden={!isOpen}
        className={`fixed top-4 bottom-4 left-4 flex w-68 max-w-[calc(100vw-2rem)] flex-col bg-transparent p-3 backdrop-blur-sm transition-all duration-300 ease-in-out ${
          isOpen
            ? "pointer-events-auto translate-x-0 opacity-100"
            : "pointer-events-none -translate-x-[calc(100%+2rem)] opacity-0"
        }`}
      >
      <div className="mb-4 flex items-center justify-between gap-2 px-2 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
        <div>
          <h1 className="text-xl font-black tracking-tight text-white">
            Prime Meridian
          </h1>
          <p className="mt-0.5 text-[11px] text-slate-300">
            Earth Observation Platform
          </p>
        </div>
        <button
          type="button"
          onClick={onToggle}
          aria-label="Collapse navigation sidebar"
          className="rounded-lg p-1.5 text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
        >
          <PanelLeftClose size={16} />
        </button>
      </div>

      <nav
        className="sidebar-scroll flex flex-1 flex-col gap-1 overflow-y-auto"
        aria-label="Primary navigation"
      >
        <NavLink
          to="/"
          end
          onClick={handleMobileNavigate}
          className={({ isActive }) =>
            `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs transition-colors drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
              isActive
                ? "bg-emerald-500/20 font-semibold text-emerald-300"
                : "font-semibold text-white hover:bg-white/10"
            }`
          }
        >
          {({ isActive }) => (
            <>
              <Compass
                size={16}
                className={`shrink-0 ${
                  isActive ? "text-emerald-400" : "text-slate-200"
                }`}
              />
              <span>Overview</span>
            </>
          )}
        </NavLink>

        {NAV_SECTIONS.map((section) => {
          const isSectionActive = pathname.startsWith(section.basePath);
          const isExpanded = openSectionId === section.id;
          return (
            <SidebarSection
              key={section.id}
              section={section}
              isExpanded={isExpanded}
              isSectionActive={isSectionActive}
              onToggle={() => handleToggleSection(section.id)}
              onNavigate={handleMobileNavigate}
            />
          );
        })}
      </nav>

      <div className="mt-3 px-2 pt-2 text-[11px] text-slate-300/80 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
        Student Geospatial Foundation
      </div>
      </aside>
    </>
  );
}

export default Sidebar;
