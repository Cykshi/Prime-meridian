import { NavLink } from "react-router-dom";
import {
  Compass,
  Globe2,
  Mountain,
  Trees,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  {
    to: "/",
    label: "Overview",
    subtitle: "Mission control & modes",
    icon: Compass,
    end: true,
  },
  {
    to: "/modern",
    label: "Modern Earth",
    subtitle: "Live & historical satellite data",
    icon: Globe2,
  },
  {
    to: "/ancient",
    label: "Ancient Earth",
    subtitle: "Geological history & plates",
    icon: Mountain,
  },
  {
    to: "/prehistoric",
    label: "Prehistoric Earth",
    subtitle: "Reconstructed paleoenvironments",
    icon: Trees,
  },
];

function SidebarNavItem({ item, onNavigate }) {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-2xl border px-3.5 py-3 transition-all ${
          isActive
            ? "border-emerald-400 bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/20"
            : "border-slate-800 bg-slate-900/70 text-slate-100 hover:border-slate-700 hover:bg-slate-800/80"
        }`
      }
    >
      {({ isActive }) => (
        <>
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              isActive
                ? "bg-slate-950/15 text-slate-950"
                : "bg-slate-800 text-emerald-400"
            }`}
          >
            <Icon size={19} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{item.label}</p>
            <p
              className={`truncate text-xs ${
                isActive ? "text-slate-900/80" : "text-slate-400"
              }`}
            >
              {item.subtitle}
            </p>
          </div>
        </>
      )}
    </NavLink>
  );
}

function Sidebar({ isOpen, onClose }) {
  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/70 backdrop-blur-sm lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-slate-800 bg-slate-950 p-4 transition-transform duration-200 lg:static lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="mb-6 flex items-center justify-between px-2 pt-2">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white">
              Prime Meridian
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Earth Observation Platform
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex flex-col gap-2.5" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => (
            <SidebarNavItem key={item.to} item={item} onNavigate={onClose} />
          ))}
        </nav>

        <div className="mt-auto border-t border-slate-800/80 px-2 pt-4 text-xs text-slate-500">
          <p className="font-medium text-slate-400">Prime Meridian</p>
          <p className="mt-0.5">Student Geospatial Foundation</p>
        </div>
      </aside>
    </>
  );
}

export default Sidebar;
