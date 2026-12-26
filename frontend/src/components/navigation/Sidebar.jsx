import { useState } from "react";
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
  Leaf,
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
      { to: "/atmosphere/aqi", label: "Air Quality", icon: Wind },
      { to: "/atmosphere/weather", label: "Weather & Temp", icon: Thermometer },
      { to: "/atmosphere/precipitation", label: "Precipitation", icon: CloudRain },
      { to: "/atmosphere/vegetation", label: "Vegetation", icon: Leaf },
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

function SidebarSubLink({ item, onNavigate }) {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      className={({ isActive }) =>
        `flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
          isActive
            ? "bg-emerald-500 font-semibold text-slate-950 shadow-md shadow-emerald-500/20"
            : "text-slate-200 hover:bg-white/10 hover:text-white"
        }`
      }
    >
      <Icon size={15} className="shrink-0" />
      <span className="truncate">{item.label}</span>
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
    <div
      className={`rounded-xl border transition-colors ${
        isSectionActive
          ? "border-emerald-500/40 bg-white/10"
          : "border-white/10 bg-white/[0.04]"
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isExpanded}
        className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
              isSectionActive
                ? "bg-emerald-500/20 text-emerald-400"
                : "bg-white/10 text-slate-200"
            }`}
          >
            <Icon size={15} />
          </div>
          <span className="truncate text-xs font-semibold text-slate-100">
            {section.label}
          </span>
        </div>
        {isExpanded ? (
          <ChevronDown size={15} className="shrink-0 text-slate-400" />
        ) : (
          <ChevronRight size={15} className="shrink-0 text-slate-400" />
        )}
      </button>

      {isExpanded && (
        <div className="flex flex-col gap-1 px-2 pb-2">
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
  const [expanded, setExpanded] = useState({
    explorer: true,
    hazards: false,
    atmosphere: false,
    space: false,
  });

  const toggleSection = (id) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleMobileNavigate = () => {
    if (window.innerWidth < 1024) {
      onClose();
    }
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-label="Open navigation sidebar"
        className="pointer-events-auto fixed top-4 left-4 flex items-center gap-2 rounded-2xl border border-white/10 bg-slate-950/65 px-3.5 py-2.5 text-xs font-semibold text-slate-100 shadow-2xl backdrop-blur-md transition-colors hover:border-emerald-500/40 hover:bg-slate-900/80"
      >
        <PanelLeftOpen size={16} className="text-emerald-400" />
        <span>Prime Meridian</span>
      </button>
    );
  }

  return (
    <aside
      aria-label="Prime Meridian sidebar"
      className="pointer-events-auto fixed top-4 bottom-4 left-4 flex w-72 max-w-[calc(100vw-2rem)] flex-col rounded-2xl border border-white/10 bg-slate-950/65 p-4 shadow-2xl backdrop-blur-md"
    >
      <div className="mb-4 flex items-center justify-between gap-2 px-1">
        <div>
          <h1 className="text-xl font-black tracking-tight text-white">
            Prime Meridian
          </h1>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Earth Observation Platform
          </p>
        </div>
        <button
          type="button"
          onClick={onToggle}
          aria-label="Collapse navigation sidebar"
          className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
        >
          <PanelLeftClose size={16} />
        </button>
      </div>

      <nav
        className="flex flex-1 flex-col gap-2 overflow-y-auto pr-0.5"
        aria-label="Primary navigation"
      >
        <NavLink
          to="/"
          end
          onClick={handleMobileNavigate}
          className={({ isActive }) =>
            `flex items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-all ${
              isActive
                ? "border-emerald-400 bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/20"
                : "border-white/10 bg-white/[0.04] text-slate-100 hover:bg-white/10"
            }`
          }
        >
          {({ isActive }) => (
            <>
              <div
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                  isActive
                    ? "bg-slate-950/15 text-slate-950"
                    : "bg-white/10 text-emerald-400"
                }`}
              >
                <Compass size={15} />
              </div>
              <span className="text-xs font-semibold">Overview</span>
            </>
          )}
        </NavLink>

        {NAV_SECTIONS.map((section) => {
          const isSectionActive = pathname.startsWith(section.basePath);
          const isExpanded = expanded[section.id] || isSectionActive;
          return (
            <SidebarSection
              key={section.id}
              section={section}
              isExpanded={isExpanded}
              isSectionActive={isSectionActive}
              onToggle={() => toggleSection(section.id)}
              onNavigate={handleMobileNavigate}
            />
          );
        })}
      </nav>

      <div className="mt-3 border-t border-white/10 px-1 pt-3 text-[11px] text-slate-400">
        Student Geospatial Foundation
      </div>
    </aside>
  );
}

export default Sidebar;
