import { useState } from "react";
import {
  ArrowLeft,
  ChevronUp,
  Clock,
  Crosshair,
  Globe2,
  Leaf,
  Navigation,
  Orbit,
  Rocket,
  Scale,
  X,
} from "lucide-react";
import {
  OUTER_OBJECT_BY_ID,
  OUTER_SPACE_OBJECTS,
  formatEarthTimePerLocalHour,
  formatSchwarzschildRatio,
} from "../../features/outerSpace/outerSpaceCatalog";
import {
  AU_KM,
  C_KMH,
  EARTH_RADIUS_KM,
  JULIAN_YEAR_HOURS as HOURS_PER_YEAR,
  JUPITER_TO_EARTH_RADIUS,
  SUN_TO_EARTH_RADIUS,
} from "../../physics/physicsConstants";

function getCategoryStyle(obj) {
  if (obj.kind === "pulsar") {
    return {
      label: "PULSAR · NEUTRON STAR",
      pill: "border-cyan-400/35 bg-cyan-500/15 text-cyan-200",
    };
  }
  switch (obj.category) {
    case "stars":
      return {
        label: obj.starCount >= 2 ? `${obj.starCount}-STAR SYSTEM` : "STAR",
        pill: "border-sky-400/35 bg-sky-500/15 text-sky-200",
      };
    case "exoplanets":
      return {
        label: obj.archetype ? obj.archetype.toUpperCase() : "EXOPLANET",
        pill: obj.inHabitableZone
          ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
          : "border-sky-400/35 bg-sky-500/15 text-sky-200",
      };
    case "nebulae":
      return {
        label: "NEBULA",
        pill: "border-pink-400/35 bg-pink-500/15 text-pink-200",
      };
    case "black-holes":
      return {
        label: "BLACK HOLE",
        pill: "border-amber-400/35 bg-amber-500/15 text-amber-200",
      };
    case "galaxies":
      return {
        label: "GALAXY",
        pill: "border-violet-400/35 bg-violet-500/15 text-violet-200",
      };
    default:
      return {
        label: "DEEP SPACE",
        pill: "border-sky-400/30 bg-sky-500/15 text-sky-200",
      };
  }
}

function SectionHeading({ title }) {
  return (
    <div className="mb-2 flex items-center gap-2">
      <h3 className="font-mono text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
        {title}
      </h3>
      <span className="h-px flex-1 bg-white/10" />
    </div>
  );
}

function SpecCard({ label, value, mono = false, fullWidth = false }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div
      className={`min-w-0 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 ${
        fullWidth ? "col-span-2" : ""
      }`}
    >
      <p className="font-mono text-[9px] font-medium tracking-[0.12em] text-slate-400 uppercase">
        {label}
      </p>
      <p
        className={`mt-0.5 break-words text-[11.5px] font-semibold leading-snug text-slate-100 ${
          mono ? "font-mono tabular-nums" : ""
        }`}
      >
        {value}
      </p>
    </div>
  );
}

function SpecCardGrid({ items }) {
  const valid = items.filter(
    (item) => item.value !== null && item.value !== undefined && item.value !== ""
  );
  if (valid.length === 0) return null;
  return (
    <div className="grid grid-cols-2 gap-2">
      {valid.map((item) => (
        <SpecCard
          key={item.label}
          label={item.label}
          value={item.value}
          mono={item.mono}
          fullWidth={item.fullWidth}
        />
      ))}
    </div>
  );
}

const PARKER_KMH = 692000;
const VOYAGER_KMH = 61500;

function parseRadiusEarth(obj) {
  if (!obj) return null;
  if (Number.isFinite(obj.radiusEarth) && obj.radiusEarth > 0) {
    return obj.radiusEarth;
  }
  if (
    obj.kind === "star" &&
    Number.isFinite(obj.nasaSystem?.sr) &&
    obj.nasaSystem.sr > 0
  ) {
    return obj.nasaSystem.sr * SUN_TO_EARTH_RADIUS;
  }
  const raw = typeof obj.radius === "string" ? obj.radius : "";
  if (raw) {
    const nums = raw.match(/\d+(?:,\d{3})*(?:\.\d+)?/g);
    if (nums && nums.length > 0) {
      const parsed = nums
        .map((n) => Number.parseFloat(n.replace(/,/g, "")))
        .filter((n) => Number.isFinite(n) && n > 0);
      if (parsed.length > 0) {
        const val =
          parsed.length >= 2 ? (parsed[0] + parsed[1]) * 0.5 : parsed[0];
        if (/R☉|R_sun|solar/i.test(raw)) return val * SUN_TO_EARTH_RADIUS;
        if (/RJ|R_J|jupiter/i.test(raw)) return val * JUPITER_TO_EARTH_RADIUS;
        if (/R⊕|R_earth|earth/i.test(raw)) return val;
        if (/km/i.test(raw)) return val / EARTH_RADIUS_KM;
      }
    }
  }
  if (obj.kind === "star") return SUN_TO_EARTH_RADIUS;
  if (obj.kind === "exoplanet") return 1.5;
  return null;
}

function formatScaleRatio(ratio, unitSymbol) {
  if (!Number.isFinite(ratio) || ratio <= 0) return `— ${unitSymbol}`;
  if (ratio < 0.001) return `${ratio.toFixed(5)}× ${unitSymbol}`;
  if (ratio < 0.05) return `${ratio.toFixed(4)}× ${unitSymbol}`;
  if (ratio < 1) return `${ratio.toFixed(3)}× ${unitSymbol}`;
  if (ratio < 20) return `${ratio.toFixed(2)}× ${unitSymbol}`;
  if (ratio < 200) return `${ratio.toFixed(1)}× ${unitSymbol}`;
  return `${Math.round(ratio).toLocaleString()}× ${unitSymbol}`;
}

function formatTravelDurationHours(hours) {
  if (!Number.isFinite(hours) || hours <= 0) return "—";
  if (hours < 1) {
    const mins = hours * 60;
    return mins < 1 ? `${Math.round(mins * 60)} sec` : `${mins.toFixed(1)} min`;
  }
  if (hours < 48) return `${hours.toFixed(1)} hrs`;
  const days = hours / 24;
  if (days < 365.25) return `${days.toFixed(1)} days`;
  const yrs = hours / HOURS_PER_YEAR;
  if (yrs < 10) return `${yrs.toFixed(2)} yrs`;
  if (yrs < 100) return `${yrs.toFixed(1)} yrs`;
  if (yrs < 1000) return `${Math.round(yrs).toLocaleString()} yrs`;
  if (yrs < 1e6) return `${(yrs / 1e3).toFixed(1)} kyr`;
  if (yrs < 1e9) return `${(yrs / 1e6).toFixed(1)} Myr`;
  if (yrs < 1e12) return `${(yrs / 1e9).toFixed(2)} Gyr`;
  return `${(yrs / 1e12).toFixed(2)} Tyr`;
}

function computeTravelBreakdown(obj) {
  if (!obj) return null;
  if (obj.id === "solar-system") {
    return {
      basisLabel: "1.00 AU",
      rows: [
        {
          label: "Light Speed",
          sub: "c · 299,792 km/s",
          value: formatTravelDurationHours(AU_KM / C_KMH),
          accent: "text-sky-200",
        },
        {
          label: "Parker Solar Probe",
          sub: "692,000 km/h",
          value: formatTravelDurationHours(AU_KM / PARKER_KMH),
          accent: "text-amber-200",
        },
        {
          label: "Voyager 1",
          sub: "61,500 km/h",
          value: formatTravelDurationHours(AU_KM / VOYAGER_KMH),
          accent: "text-slate-100",
        },
      ],
    };
  }
  if (!Number.isFinite(obj.distanceLy) || obj.distanceLy <= 0) return null;
  const lightHours = obj.distanceLy * HOURS_PER_YEAR;
  const parkerHours = lightHours * (C_KMH / PARKER_KMH);
  const voyagerHours = lightHours * (C_KMH / VOYAGER_KMH);
  return {
    basisLabel: obj.distanceLabel || `${obj.distanceLy} ly`,
    rows: [
      {
        label: "Light Speed",
        sub: "c · 299,792 km/s",
        value: formatTravelDurationHours(lightHours),
        accent: "text-sky-200",
      },
      {
        label: "Parker Solar Probe",
        sub: "692,000 km/h",
        value: formatTravelDurationHours(parkerHours),
        accent: "text-amber-200",
      },
      {
        label: "Voyager 1",
        sub: "61,500 km/h",
        value: formatTravelDurationHours(voyagerHours),
        accent: "text-slate-100",
      },
    ],
  };
}

function getBodyDiscStyle(obj) {
  if (obj.kind === "star") {
    const col = obj.color || "#fde68a";
    return {
      background: `radial-gradient(circle at 35% 32%, #ffffff 0%, ${col} 52%, #b45309 100%)`,
      boxShadow: `0 0 14px ${col}66`,
    };
  }
  const base = obj.color || (obj.inHabitableZone ? "#34d399" : "#38bdf8");
  return {
    background: `radial-gradient(circle at 32% 30%, #e0f2fe 0%, ${base} 56%, #0f172a 100%)`,
    boxShadow: `0 0 10px ${base}44`,
  };
}

function ScaleDisc({ diameterPx, style, label, sublabel, isTiny }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
      <div className="flex h-[62px] w-full items-center justify-center">
        {isTiny ? (
          <div className="flex h-[14px] w-[14px] items-center justify-center rounded-full border border-white/30 bg-white/[0.04]">
            <span
              className="block rounded-full"
              style={{
                width: `${Math.max(2, diameterPx)}px`,
                height: `${Math.max(2, diameterPx)}px`,
                ...style,
              }}
            />
          </div>
        ) : (
          <span
            className="block shrink-0 rounded-full border border-white/15"
            style={{
              width: `${diameterPx}px`,
              height: `${diameterPx}px`,
              ...style,
            }}
          />
        )}
      </div>
      <div className="w-full text-center">
        <p className="truncate text-[10.5px] font-semibold text-white">
          {label}
        </p>
        <p className="truncate font-mono text-[9.5px] tabular-nums text-slate-400">
          {sublabel}
        </p>
      </div>
    </div>
  );
}

function formatPeriodDays(days) {
  if (!Number.isFinite(days) || days <= 0) return null;
  if (days < 2) return `${(days * 24).toFixed(1)} hours`;
  if (days < 730) return `${days.toFixed(2)} days`;
  return `${(days / 365.25).toFixed(2)} years`;
}

function OuterSpaceInspector({
  obj,
  backLabel,
  childObjects,
  parentObject,
  bhTelemetry = null,
  isInOrbit = false,
  onFlyTo,
  onViewSystem,
  onOpenSolarSystem,
  onJumpChildOrParent,
  onClose,
  onCollapse,
}) {
  const [compareOverride, setCompareOverride] = useState({ id: null, mode: null });

  if (!obj) return null;

  const compareMode =
    compareOverride.id === obj.id && compareOverride.mode
      ? compareOverride.mode
      : obj.kind === "star"
        ? "sun"
        : "earth";

  const showScaleCard = obj.kind === "exoplanet" || obj.kind === "star";
  const objRadiusEarth = showScaleCard ? parseRadiusEarth(obj) : null;
  const refRadiusEarth = compareMode === "sun" ? SUN_TO_EARTH_RADIUS : 1.0;
  const scaleRatio =
    objRadiusEarth && refRadiusEarth ? objRadiusEarth / refRadiusEarth : null;
  const maxDiscPx = 56;
  const objDiscPx =
    scaleRatio && scaleRatio >= 1
      ? maxDiscPx
      : scaleRatio
        ? maxDiscPx * scaleRatio
        : maxDiscPx;
  const refDiscPx =
    scaleRatio && scaleRatio >= 1
      ? maxDiscPx / scaleRatio
      : maxDiscPx;

  const travelBreakdown = computeTravelBreakdown(obj);
  const isLiveBh = Boolean(
    obj.kind === "black-hole" &&
      bhTelemetry?.active &&
      bhTelemetry.id === obj.id
  );

  const categoryStyle = getCategoryStyle(obj);
  const children =
    childObjects ?? OUTER_SPACE_OBJECTS.filter((item) => item.parentId === obj.id);
  const parentObj =
    parentObject !== undefined
      ? parentObject
      : obj.parentId
        ? OUTER_OBJECT_BY_ID.get(obj.parentId) || null
        : null;

  // Show VIEW SYSTEM button whenever an exoplanet or an exoplanet/multi-body host star is inspected
  const systemHostObj =
    obj.kind === "exoplanet"
      ? parentObj
      : obj.kind === "star" && (obj.isNasaSystem || children.length > 0)
        ? obj
        : null;

  const statusDot =
    obj.category === "black-holes"
      ? "bg-amber-300"
      : obj.inHabitableZone || obj.hasHabitableZonePlanet
        ? "bg-emerald-400"
        : "bg-sky-300";

  return (
    <aside className="pointer-events-auto flex min-h-0 flex-1 flex-col rounded-2xl border border-white/12 bg-[#050811]/88 p-4 text-[#f8fafc] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_14px_44px_rgba(0,0,0,0.72)] backdrop-blur-xl">
      {/* === STICKY HEADER: Back Pill, Minimize/Close, Badges, Full Wrapping Title, FLY TO === */}
      <div className="shrink-0 border-b border-white/10 pb-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-w-0 cursor-pointer items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[10.5px] font-semibold text-sky-100 transition-all duration-150 ease-out hover:border-sky-400/65 hover:bg-sky-500/20 hover:text-white hover:shadow-[0_0_12px_rgba(56,189,248,0.28)] active:scale-[0.97]"
          >
            <ArrowLeft size={11} className="shrink-0" />
            <span className="truncate">{backLabel}</span>
          </button>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onCollapse}
              aria-label="Minimize Outer Space inspector"
              title="Minimize panel"
              className="cursor-pointer rounded-xl border border-white/10 bg-white/[0.05] p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <ChevronUp size={13} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Outer Space inspector"
              title="Close inspector"
              className="cursor-pointer rounded-xl border border-white/10 bg-white/[0.05] p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X size={13} />
            </button>
          </div>
        </div>

        {/* Clean Category, Habitable Zone & Constellation Pills */}
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider uppercase ${categoryStyle.pill}`}
          >
            {categoryStyle.label}
          </span>
          {(obj.inHabitableZone || obj.hasHabitableZonePlanet) && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider text-emerald-200 uppercase">
              <Leaf size={10} className="shrink-0 text-emerald-300" />
              <span>{obj.inHabitableZone ? "HABITABLE ZONE" : "HAS HZ WORLD"}</span>
            </span>
          )}
          {obj.constellation && !obj.isDynamicNasa && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider text-slate-200 uppercase">
              <span className={`h-1.5 w-1.5 rounded-full ${statusDot}`} />
              <span>{obj.constellation}</span>
            </span>
          )}
        </div>

        {/* Clean Sans-Serif Wrapping Title */}
        <h2 className="break-words text-base font-bold leading-snug tracking-tight text-white">
          {obj.name}
        </h2>

        {/* Designation & Host Parent Link (clickable Orbiting [Host] opens full star system view!) */}
        {(obj.designation || parentObj) && (
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-400">
            {obj.designation && (
              <span className="break-words font-mono text-[10.5px] text-slate-300">
                {obj.designation}
              </span>
            )}
            {obj.designation && parentObj && <span className="text-slate-600">·</span>}
            {parentObj && (
              <span>
                {obj.kind === "exoplanet" ? "Orbiting " : "In "}
                <button
                  type="button"
                  onClick={() =>
                    obj.kind === "exoplanet" && onViewSystem
                      ? onViewSystem(parentObj.id)
                      : onJumpChildOrParent(parentObj.id)
                  }
                  className="cursor-pointer font-medium text-sky-300 underline decoration-sky-400/40 underline-offset-2 transition-colors hover:text-sky-200 hover:decoration-sky-300"
                >
                  {parentObj.name}
                </button>
              </span>
            )}
          </p>
        )}

        {/* Primary Action Row: FLY TO / IN ORBIT + VIEW [HOST] SYSTEM */}
        <div className="mt-3 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onFlyTo(obj.id)}
            className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-[11px] font-semibold tracking-wider uppercase transition-all duration-150 ease-out active:scale-[0.98] ${
              isInOrbit
                ? "border-white/15 bg-white/[0.06] text-slate-200 hover:border-sky-400/70 hover:bg-sky-500/25 hover:text-white hover:shadow-[0_0_14px_rgba(56,189,248,0.35)]"
                : "border-sky-400/55 bg-sky-500/20 text-sky-50 shadow-[0_0_14px_rgba(56,189,248,0.22)] hover:border-sky-400/75 hover:bg-sky-500/25 hover:text-white hover:shadow-[0_0_16px_rgba(56,189,248,0.38)]"
            }`}
          >
            {isInOrbit ? (
              <>
                <Crosshair size={13} className="shrink-0 text-sky-300" />
                <span>IN ORBIT · RE-CENTER</span>
              </>
            ) : (
              <>
                <Navigation size={13} className="shrink-0 text-sky-300" />
                <span className="break-words text-center leading-tight">
                  FLY TO {obj.name}
                </span>
              </>
            )}
          </button>

          {obj.id === "solar-system" && onOpenSolarSystem && (
            <>
              <button
                type="button"
                onClick={onOpenSolarSystem}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-amber-300/50 bg-amber-400/15 px-3.5 py-2.5 text-[11px] font-semibold tracking-wider text-amber-50 uppercase shadow-[0_0_16px_rgba(251,191,36,0.2)] transition-all duration-150 ease-out hover:border-amber-300/80 hover:bg-amber-400/25 hover:text-white hover:shadow-[0_0_20px_rgba(251,191,36,0.38)] active:scale-[0.98]"
              >
                <Globe2 size={13} className="shrink-0 text-amber-300" />
                <span>OPEN SOLAR SYSTEM</span>
              </button>
              <p className="px-1 text-center font-mono text-[9px] leading-snug text-slate-400">
                Enlarged galactic marker · True heliopause ~120 AU (0.0019 ly) vs. 26,670 ly to Sgr A*
              </p>
            </>
          )}

          {systemHostObj && onViewSystem && (
            <button
              type="button"
              onClick={() => onViewSystem(systemHostObj.id)}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-[10.5px] font-semibold tracking-wider text-sky-100 uppercase transition-all duration-150 ease-out hover:border-sky-400/70 hover:bg-sky-500/25 hover:text-white hover:shadow-[0_0_14px_rgba(56,189,248,0.35)] active:scale-[0.98]"
            >
              <Orbit size={13} className="shrink-0 text-sky-300" />
              <span className="break-words text-center leading-tight">
                VIEW {systemHostObj.name} SYSTEM
              </span>
            </button>
          )}
        </div>
      </div>

      {/* === SCROLLABLE ASTROPHYSICS DOSSIER BODY === */}
      <div className="sidebar-scroll mt-3.5 min-h-0 flex-1 space-y-4 overflow-y-auto pr-1 pb-6">
        {/* LIVE TELEMETRY BOX (All coordinates & values wrap cleanly — ZERO ellipsis truncation!) */}
        <div className="rounded-xl border border-sky-400/20 bg-sky-500/[0.06] p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[9.5px] font-semibold tracking-[0.14em] text-sky-300 uppercase">
              Live Telemetry
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono text-[9px] text-emerald-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              {obj.isNasaPlanet || obj.isNasaSystem ? "NASA ARCHIVE" : "EPOCH J2000"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
            <div className="min-w-0">
              <p className="font-mono text-[9px] tracking-wider text-slate-400 uppercase">
                Dist. from Earth
              </p>
              <p className="mt-0.5 break-words font-mono text-[11.5px] font-bold leading-snug tabular-nums text-white">
                {obj.distanceLabel}
              </p>
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[9px] tracking-wider text-slate-400 uppercase">
                Sky Coords (RA/Dec)
              </p>
              <p className="mt-0.5 break-words font-mono text-[11px] font-bold leading-snug tabular-nums text-white">
                {obj.raDec}
              </p>
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[9px] tracking-wider text-slate-400 uppercase">
                {obj.isNasaPlanet ? "Orbit · Period" : "Apparent / Abs. Mag"}
              </p>
              <p className="mt-0.5 break-words font-mono text-[11px] font-bold leading-snug tabular-nums text-white">
                {obj.apparentMag} · {obj.absMag}
              </p>
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[9px] tracking-wider text-slate-400 uppercase">
                {obj.isNasaPlanet ? "Detection Method" : "Radial Velocity"}
              </p>
              <p className="mt-0.5 break-words font-mono text-[11px] font-bold leading-snug tabular-nums text-white">
                {obj.radialVelocityKms}
              </p>
            </div>
          </div>
        </div>

        {/* LIVE GRAVITATIONAL TIME DILATION TELEMETRY (Black Holes) */}
        {obj.kind === "black-hole" && (
          <div className="rounded-xl border border-amber-400/25 bg-amber-500/[0.06] p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] font-semibold tracking-[0.14em] text-amber-300 uppercase">
                <Clock size={11} className="shrink-0" />
                Gravitational Time Dilation
              </span>
              {isLiveBh ? (
                <span className="inline-flex items-center gap-1.5 font-mono text-[9px] font-semibold text-amber-200">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300" />
                  LIVE
                </span>
              ) : (
                <span className="font-mono text-[9px] text-amber-200/75">
                  SCHWARZSCHILD
                </span>
              )}
            </div>

            {isLiveBh ? (
              <>
                <p className="font-mono text-[12px] font-bold leading-snug tabular-nums text-white">
                  1 hr here ={" "}
                  <span className="text-amber-300">
                    {formatEarthTimePerLocalHour(bhTelemetry.dilationFactor)}
                  </span>{" "}
                  on Earth
                </p>
                <p className="mt-1 font-mono text-[9px] text-amber-200/80">
                  Stationary observer · Δt₀ = Δt√(1 − rₛ/r)
                  {Number.isFinite(bhTelemetry.circularDilationFactor)
                    ? ` · Circular orbit: ${formatEarthTimePerLocalHour(bhTelemetry.circularDilationFactor)}/hr`
                    : " · Inside photon sphere (r ≤ 1.5 rₛ, no circular orbits)"}
                </p>

                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <div className="min-w-0 rounded-lg border border-white/[0.08] bg-black/30 px-2.5 py-1.5">
                    <p className="font-mono text-[8.5px] tracking-wider text-slate-400 uppercase">
                      Orbital Radius
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] font-semibold tabular-nums text-amber-100">
                      r = {formatSchwarzschildRatio(bhTelemetry.rOverRs)} r_s
                    </p>
                  </div>
                  <div className="min-w-0 rounded-lg border border-white/[0.08] bg-black/30 px-2.5 py-1.5">
                    <p className="font-mono text-[8.5px] tracking-wider text-slate-400 uppercase">
                      Escape Velocity
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] font-semibold tabular-nums text-amber-100">
                      {bhTelemetry.escapeVelPctC.toFixed(2)}% c
                    </p>
                  </div>
                </div>

                <div className="mt-2.5">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-300 via-orange-400 to-rose-400 transition-[width] duration-100"
                      style={{
                        width: `${Math.max(4, Math.round(bhTelemetry.proximity * 100))}%`,
                      }}
                    />
                  </div>
                  <p className="mt-1.5 text-[10px] text-slate-400">
                    Zoom closer to the photon sphere (1.5 r_s) to intensify time dilation.
                  </p>
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <p className="text-[11px] leading-snug text-slate-300">
                  Fly to {obj.name} and zoom toward its photon sphere to measure live Schwarzschild time dilation.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-white/[0.08] bg-black/30 px-2.5 py-1.5">
                    <p className="font-mono text-[8.5px] tracking-wider text-slate-400 uppercase">
                      Photon Sphere
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] font-semibold text-amber-100">
                      r = 1.50 r_s
                    </p>
                  </div>
                  <div className="rounded-lg border border-white/[0.08] bg-black/30 px-2.5 py-1.5">
                    <p className="font-mono text-[8.5px] tracking-wider text-slate-400 uppercase">
                      Event Horizon
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] font-semibold text-amber-100">
                      v_esc = 100% c
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* HABITABLE ZONE ("GREEN BELT") CARD FOR NASA HOST STARS */}
        {obj.habitableZoneOptAu && obj.kind === "star" && (
          <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.07] p-3">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] font-semibold tracking-[0.14em] text-emerald-300 uppercase">
                <Leaf size={11} />
                Habitable Zone (Green Belt)
              </span>
              <span className="font-mono text-[9px] text-emerald-200/80">KOPPARAPU</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <p className="font-mono text-[8.5px] tracking-wider text-slate-400 uppercase">
                  Optimistic Belt
                </p>
                <p className="mt-0.5 font-mono font-semibold text-emerald-100">
                  {obj.habitableZoneOptAu}
                </p>
              </div>
              <div>
                <p className="font-mono text-[8.5px] tracking-wider text-slate-400 uppercase">
                  Conservative Core
                </p>
                <p className="mt-0.5 font-mono font-semibold text-emerald-100">
                  {obj.habitableZoneConsAu}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* SIDE-BY-SIDE SCALE COMPARISON (vs. Earth | vs. Sun) FOR EXOPLANETS & STARS */}
        {showScaleCard && objRadiusEarth && scaleRatio && (
          <div className="rounded-xl border border-white/[0.09] bg-white/[0.035] p-3">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] font-semibold tracking-[0.14em] text-slate-300 uppercase">
                <Scale size={11} className="shrink-0 text-sky-300" />
                Scale Comparison
              </span>
              <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-black/40 p-0.5">
                {[
                  { id: "earth", label: "vs. Earth" },
                  { id: "sun", label: "vs. Sun" },
                ].map((opt) => {
                  const active = compareMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        setCompareOverride({ id: obj.id, mode: opt.id })
                      }
                      className={`cursor-pointer rounded-md px-2 py-0.5 font-mono text-[9px] font-semibold transition-colors ${
                        active
                          ? "bg-sky-500/25 text-sky-100"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-end justify-between gap-3 rounded-xl border border-white/[0.06] bg-black/30 px-3 py-2.5">
              <ScaleDisc
                diameterPx={Math.max(2, Math.min(maxDiscPx, objDiscPx))}
                isTiny={objDiscPx < 3}
                style={getBodyDiscStyle(obj)}
                label={obj.name}
                sublabel={
                  compareMode === "sun"
                    ? formatScaleRatio(objRadiusEarth / SUN_TO_EARTH_RADIUS, "R☉")
                    : formatScaleRatio(objRadiusEarth, "R⊕")
                }
              />

              <div className="flex shrink-0 flex-col items-center pb-5">
                <span className="font-mono text-[9px] tracking-widest text-slate-500 uppercase">
                  VS
                </span>
              </div>

              <ScaleDisc
                diameterPx={Math.max(2, Math.min(maxDiscPx, refDiscPx))}
                isTiny={refDiscPx < 3}
                style={
                  compareMode === "sun"
                    ? {
                        background:
                          "radial-gradient(circle at 35% 32%, #fef9c3 0%, #f59e0b 60%, #b45309 100%)",
                        boxShadow: "0 0 14px rgba(251, 191, 36, 0.45)",
                      }
                    : {
                        background:
                          "radial-gradient(circle at 32% 30%, #bae6fd 0%, #2563eb 58%, #0f172a 100%)",
                        boxShadow: "0 0 12px rgba(56, 189, 248, 0.4)",
                      }
                }
                label={compareMode === "sun" ? "Sun (Sol)" : "Earth"}
                sublabel={compareMode === "sun" ? "1.00 R☉" : "1.00 R⊕"}
              />
            </div>

            <div className="mt-2 flex items-center justify-between gap-2 px-0.5 font-mono text-[10px]">
              <span className="text-slate-400">Relative Radius</span>
              <span className="font-semibold tabular-nums text-sky-200">
                {formatScaleRatio(
                  scaleRatio,
                  compareMode === "sun" ? "R☉" : "R⊕"
                )}
              </span>
            </div>
          </div>
        )}

        {/* REAL-TIME TRAVEL TIME FROM EARTH BREAKDOWN */}
        {travelBreakdown && (
          <div className="rounded-xl border border-white/[0.09] bg-white/[0.035] p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] font-semibold tracking-[0.14em] text-slate-300 uppercase">
                <Rocket size={11} className="shrink-0 text-sky-300" />
                Travel Time from Earth
              </span>
              <span className="font-mono text-[9px] tabular-nums text-slate-400">
                {travelBreakdown.basisLabel}
              </span>
            </div>

            <div className="space-y-1.5">
              {travelBreakdown.rows.map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-black/30 px-2.5 py-1.5"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold leading-tight text-slate-100">
                      {row.label}
                    </p>
                    <p className="font-mono text-[9px] text-slate-400">
                      {row.sub}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-[11.5px] font-bold tabular-nums ${row.accent}`}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ASTROPHYSICS OVERVIEW & SYSTEM MEMBERS */}
        <section>
          <SectionHeading title="Astrophysics Overview" />
          <p className="text-[12px] leading-relaxed text-slate-300">
            {obj.summary}
          </p>

          {children.length > 0 && (
            <div className="mt-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[9.5px] tracking-[0.12em] text-slate-400 uppercase">
                  {obj.kind === "star" ? `Planets Orbiting ${obj.name}` : `Inside ${obj.name}`}
                </p>
                <span className="font-mono text-[10px] text-slate-300">
                  {children.length} {children.length === 1 ? "object" : "objects"}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {children.slice(0, 16).map((child) => (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => onJumpChildOrParent(child.id)}
                    className={`cursor-pointer rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium transition-all duration-150 ${
                      child.inHabitableZone
                        ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:border-emerald-300 hover:bg-emerald-500/25 hover:text-white"
                        : "border-white/12 bg-white/[0.05] text-sky-100 hover:border-sky-400/60 hover:bg-sky-500/20 hover:text-white"
                    }`}
                  >
                    {child.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* ORBITAL MECHANICS (For NASA Exoplanets) */}
        {obj.isNasaPlanet && (
          <section>
            <SectionHeading title="Keplerian Orbital Parameters" />
            <SpecCardGrid
              items={[
                {
                  label: "Semi-Major Axis",
                  value:
                    obj.semiMajorAxisAu !== null && obj.semiMajorAxisAu !== undefined
                      ? `${obj.semiMajorAxisAu} AU`
                      : null,
                  mono: true,
                },
                {
                  label: "Orbital Period",
                  value: formatPeriodDays(obj.orbitalPeriodDays),
                  mono: true,
                },
                {
                  label: "Eccentricity",
                  value:
                    obj.eccentricity !== null && obj.eccentricity !== undefined
                      ? `${obj.eccentricity}`
                      : null,
                  mono: true,
                },
                {
                  label: "Inclination",
                  value:
                    obj.inclinationDeg !== null && obj.inclinationDeg !== undefined
                      ? `${obj.inclinationDeg}°`
                      : null,
                  mono: true,
                },
                {
                  label: "Host Green Belt",
                  value: obj.habitableZoneOptAu,
                  mono: true,
                  fullWidth: true,
                },
              ]}
            />
          </section>
        )}

        {/* PHYSICAL & SPECTRAL SPECS */}
        <section>
          <SectionHeading title="Physical & Spectral Specs" />
          <SpecCardGrid
            items={[
              { label: obj.isNasaPlanet ? "Archetype" : "Spectral Class", value: obj.spectralClass },
              { label: "Mass", value: obj.mass, mono: true },
              { label: "Radius / Span", value: obj.radius, mono: true },
              { label: "Surface / Eq. Temp", value: obj.surfaceTempK, mono: true },
              { label: "Luminosity / Zone", value: obj.luminosity, mono: true },
              { label: "Age / Discovery", value: obj.age },
            ]}
          />
        </section>

        {/* SYSTEM & DISCOVERY */}
        <section>
          <SectionHeading title="System & Discovery" />
          <SpecCardGrid
            items={[
              { label: "Host System", value: obj.hostSystem },
              {
                label: "Discovery Method",
                value: obj.discoveryMethod || obj.constellation,
              },
              {
                label: "Discovery & Facility",
                value: obj.discovery,
                fullWidth: true,
              },
            ]}
          />
        </section>
      </div>
    </aside>
  );
}

export default OuterSpaceInspector;
