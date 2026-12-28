import {
  AlertTriangle,
  ArrowLeft,
  ChevronUp,
  Crosshair,
  Globe2,
  Leaf,
  Navigation,
  Play,
  X,
} from "lucide-react";
import {
  AU_KM,
  BODY_BY_ID,
  CELESTIAL_BODIES,
  LD_KM,
  getMeteorShowerActivity,
} from "../../features/space/spaceCatalog";
import {
  CELESTIAL_DOSSIERS,
  COMET_DOSSIERS,
  MISSION_DOSSIERS,
  buildEarthObjectDossier,
} from "../../features/space/spaceDossiers";

function getCategoryStyle(obj, dossier) {
  if (obj.subKind === "meteor-shower") {
    return {
      label: "METEOR SHOWER",
      pill: "border-amber-400/35 bg-amber-500/15 text-amber-200",
    };
  }
  if (obj.subKind === "neo") {
    return {
      label: "NEO ASTEROID",
      pill: obj.isPha
        ? "border-rose-400/40 bg-rose-500/15 text-rose-200"
        : "border-amber-400/35 bg-amber-500/15 text-amber-200",
    };
  }
  if (obj.subKind === "comet") {
    return {
      label: "COMET",
      pill: "border-cyan-400/35 bg-cyan-500/15 text-cyan-200",
    };
  }
  const label =
    dossier?.categoryLabel ||
    (obj.category === "planet"
      ? "PLANET"
      : obj.category === "moons"
        ? "MOON"
        : obj.category === "stations"
          ? "STATION"
          : obj.category === "probes"
            ? "PROBE"
            : obj.category === "debris"
              ? "DEBRIS"
              : obj.category === "star"
                ? "STAR"
                : "SATELLITE");

  if (obj.category === "debris") {
    return {
      label,
      pill: "border-rose-400/35 bg-rose-500/15 text-rose-200",
    };
  }
  if (obj.category === "stations") {
    return {
      label,
      pill: "border-emerald-400/35 bg-emerald-500/15 text-emerald-200",
    };
  }
  if (obj.category === "probes") {
    return {
      label,
      pill: "border-sky-400/35 bg-sky-500/15 text-sky-200",
    };
  }
  if (obj.category === "star") {
    return {
      label,
      pill: "border-amber-400/35 bg-amber-500/15 text-amber-200",
    };
  }
  if (obj.category === "planet" || obj.category === "moons") {
    return {
      label,
      pill: "border-indigo-400/35 bg-indigo-500/15 text-indigo-200",
    };
  }
  return {
    label,
    pill: "border-sky-400/30 bg-sky-500/15 text-sky-200",
  };
}

function formatLiveDistEarth(km) {
  if (!Number.isFinite(km)) return "—";
  if (km < 1) return "0 km";
  const au = km / AU_KM;
  if (au >= 0.15) return `${au.toFixed(2)} AU`;
  const ld = km / LD_KM;
  if (km >= 250000) return `${ld.toFixed(2)} LD`;
  return `${Math.round(km).toLocaleString()} km`;
}

function formatLiveDistSun(au) {
  if (!Number.isFinite(au)) return "—";
  if (au < 0.001) return "0.00 AU";
  if (au < 0.1) return `${Math.round(au * AU_KM).toLocaleString()} km`;
  return `${au.toFixed(3)} AU`;
}

function formatAltitudeKm(km) {
  if (!Number.isFinite(km) || km <= 0) return null;
  if (km >= 1000000) return `${(km / 1000000).toFixed(2)}M km`;
  return `${Math.round(km).toLocaleString()} km`;
}

function formatPeriodMinutes(mins) {
  if (!Number.isFinite(mins) || mins <= 0) return null;
  if (mins >= 2880) return `${(mins / 1440).toFixed(1)} d`;
  if (mins >= 180) return `${(mins / 60).toFixed(1)} hr`;
  return `${mins.toFixed(1)} min`;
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

function SpaceObjectInspector({
  obj,
  telemetry,
  focusBodyName,
  isInOrbit = false,
  isReplaying = false,
  onFlyTo,
  onReplayMission,
  onSelectMoonOrParent,
  onNavigateRoute,
  onClose,
  onCollapse,
}) {
  if (!obj) return null;

  const isCelestial =
    obj.category === "star" || obj.category === "planet" || obj.category === "moons";
  const isMeteorShower = obj.subKind === "meteor-shower";
  const isNeo = obj.subKind === "neo";
  const isComet = obj.subKind === "comet";
  const isDebris = obj.category === "debris";
  const isCraft =
    !isCelestial && !isMeteorShower && !isNeo && !isComet && !isDebris;

  const celestialDossier = isCelestial ? CELESTIAL_DOSSIERS[obj.id] : null;
  const cometDossier = isComet ? COMET_DOSSIERS[obj.id] : null;
  const earthDerived = obj.rawSat ? buildEarthObjectDossier(obj.rawSat) : null;
  const craftDossier =
    isCraft || isDebris
      ? earthDerived || MISSION_DOSSIERS[obj.id] || null
      : null;

  const showerActivity = isMeteorShower ? getMeteorShowerActivity(obj) : null;
  const categoryStyle = getCategoryStyle(obj, celestialDossier || cometDossier);

  const designation =
    celestialDossier?.designation ||
    cometDossier?.designation ||
    craftDossier?.designation ||
    obj.designation ||
    (obj.noradId ? `NORAD ${obj.noradId}` : null);

  const childMoons = isCelestial
    ? CELESTIAL_BODIES.filter(
        (b) => b.parentId === obj.id && b.category === "moons"
      )
    : [];

  const liveAltFormatted = formatAltitudeKm(telemetry?.altitudeKm);
  const liveStatus = isMeteorShower
    ? showerActivity?.badge
    : isNeo
      ? obj.isPha
        ? "PHA MONITORED"
        : obj.isLiveCad
          ? "JPL CAD LIVE"
          : "TRACKED NEO"
      : isDebris
        ? craftDossier?.objectType || "TRACKED"
        : isCelestial
          ? "STABLE ORBIT"
          : isComet
            ? "ACTIVE COMA"
            : craftDossier?.status?.split(" · ")[0] || "OPERATIONAL";

  const statusBadgeClass = isDebris
    ? "border-rose-400/35 bg-rose-500/15 text-rose-200"
    : isNeo && obj.isPha
      ? "border-amber-400/35 bg-amber-500/15 text-amber-200"
      : isMeteorShower && !showerActivity?.isActive
        ? "border-white/15 bg-white/[0.06] text-slate-300"
        : "border-emerald-400/35 bg-emerald-500/15 text-emerald-200";

  const statusDotClass = isDebris
    ? "bg-rose-400"
    : isNeo && obj.isPha
      ? "bg-amber-300"
      : isMeteorShower && !showerActivity?.isActive
        ? "bg-slate-400"
        : "bg-emerald-400";

  const canJumpParent = obj.parentId && BODY_BY_ID.has(obj.parentId);

  return (
    <aside className="pointer-events-auto flex min-h-0 flex-1 flex-col rounded-2xl border border-white/12 bg-[#050811]/88 p-4 text-[#f8fafc] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_14px_44px_rgba(0,0,0,0.72)] backdrop-blur-xl">
      {/* === STICKY HEADER: Back Pill, Window Actions, Badges, Full Wrapping Title, FLY TO === */}
      <div className="shrink-0 border-b border-white/10 pb-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-w-0 cursor-pointer items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-1 text-[10.5px] font-semibold text-sky-100 transition-all duration-150 ease-out hover:border-sky-400/65 hover:bg-sky-500/20 hover:text-white hover:shadow-[0_0_12px_rgba(56,189,248,0.28)] active:scale-[0.97]"
          >
            <ArrowLeft size={11} className="shrink-0" />
            <span className="truncate">{focusBodyName}</span>
          </button>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onCollapse}
              aria-label="Shrink object inspector"
              title="Minimize panel"
              className="cursor-pointer rounded-xl border border-white/10 bg-white/[0.05] p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <ChevronUp size={13} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close object inspector"
              title="Close inspector"
              className="cursor-pointer rounded-xl border border-white/10 bg-white/[0.05] p-1.5 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X size={13} />
            </button>
          </div>
        </div>

        {/* Category + Operational Status + Habitable Zone Pills */}
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider uppercase ${categoryStyle.pill}`}
          >
            {categoryStyle.label}
          </span>
          {(obj.id === "earth" || obj.id === "sun") && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider text-emerald-200 uppercase">
              <Leaf size={10} className="shrink-0 text-emerald-300" />
              <span>{obj.id === "earth" ? "HABITABLE ZONE" : "HZ: 0.95–1.67 AU"}</span>
            </span>
          )}
          {liveStatus && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider uppercase ${statusBadgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass}`} />
              <span>{liveStatus}</span>
            </span>
          )}
        </div>

        {/* Clean Sans-Serif Wrapping Title (Never Truncates Long Mission Names) */}
        <h2 className="break-words text-base font-bold leading-snug tracking-tight text-white">
          {obj.name}
        </h2>

        {/* Designation & Orbiting Parent Line */}
        {(designation || obj.orbitingBody) && (
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-400">
            {designation && <span className="font-mono text-[10.5px] text-slate-300">{designation}</span>}
            {designation && obj.orbitingBody && <span className="text-slate-600">·</span>}
            {obj.orbitingBody && (
              <span>
                Orbiting{" "}
                {canJumpParent ? (
                  <button
                    type="button"
                    onClick={() => onSelectMoonOrParent(obj.parentId)}
                    className="cursor-pointer font-medium text-sky-300 underline decoration-sky-400/40 underline-offset-2 transition-colors hover:text-sky-200 hover:decoration-sky-300"
                  >
                    {obj.orbitingBody}
                  </button>
                ) : (
                  <span className="font-medium text-slate-200">{obj.orbitingBody}</span>
                )}
              </span>
            )}
          </p>
        )}

        {/* Primary Actions: FLY TO / IN ORBIT + Earth Full-Scale Navigation */}
        <div className="mt-3 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onFlyTo(obj.id)}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3.5 py-2.5 text-[11px] font-semibold tracking-wider text-sky-100 uppercase transition-all duration-150 ease-out hover:border-sky-400/70 hover:bg-sky-500/25 hover:text-white hover:shadow-[0_0_14px_rgba(56,189,248,0.35)] active:scale-[0.98]"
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

          {isCraft && onReplayMission && (
            <button
              type="button"
              onClick={() => onReplayMission(obj)}
              className={`flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border px-3.5 py-2.5 text-[11px] font-semibold tracking-wider uppercase transition-all duration-150 ease-out active:scale-[0.98] ${
                isReplaying
                  ? "border-amber-300/70 bg-amber-500/20 text-amber-50 shadow-[0_0_16px_rgba(251,191,36,0.28)]"
                  : "border-amber-400/40 bg-amber-500/12 text-amber-100 hover:border-amber-300/75 hover:bg-amber-500/22 hover:text-white hover:shadow-[0_0_14px_rgba(251,191,36,0.32)]"
              }`}
            >
              <Play size={12} className="shrink-0 fill-current text-amber-300" />
              <span>{isReplaying ? "REPLAYING TRAJECTORY..." : "REPLAY MISSION"}</span>
            </button>
          )}

          {obj.id === "earth" && onNavigateRoute && (
            <>
              <button
                type="button"
                onClick={() => onNavigateRoute("/explorer/modern")}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3.5 py-2.5 text-[11px] font-semibold tracking-wider text-emerald-50 uppercase shadow-[0_0_14px_rgba(16,185,129,0.18)] transition-all duration-150 ease-out hover:border-emerald-300/80 hover:bg-emerald-500/25 hover:text-white hover:shadow-[0_0_18px_rgba(16,185,129,0.35)] active:scale-[0.98]"
              >
                <Globe2 size={13} className="shrink-0 text-emerald-300" />
                <span>OPEN MODERN EARTH</span>
              </button>

              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { label: "Ancient", path: "/explorer/ancient" },
                  { label: "Prehistoric", path: "/explorer/prehistoric" },
                  { label: "Atmosphere", path: "/atmosphere/air-quality" },
                ].map((link) => (
                  <button
                    key={link.path}
                    type="button"
                    onClick={() => onNavigateRoute(link.path)}
                    className="cursor-pointer rounded-xl border border-white/12 bg-white/[0.05] px-2 py-1.5 text-center font-mono text-[9.5px] font-semibold tracking-wider text-slate-200 uppercase transition-all duration-150 ease-out hover:border-sky-400/65 hover:bg-sky-500/20 hover:text-white hover:shadow-[0_0_10px_rgba(56,189,248,0.28)] active:scale-[0.97]"
                  >
                    {link.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* === SCROLLABLE DOSSIER BODY === */}
      <div className="sidebar-scroll mt-3.5 min-h-0 flex-1 space-y-4 overflow-y-auto pr-1 pb-4">
        {/* LIVE TELEMETRY BOX */}
        <div className="rounded-xl border border-sky-400/20 bg-sky-500/[0.06] p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[9.5px] font-semibold tracking-[0.14em] text-sky-300 uppercase">
              Live Telemetry
            </span>
            {telemetry?.isLive === false ? (
              <span className="inline-flex items-center gap-1.5 font-mono text-[9px] text-amber-300">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                SIMULATED
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-mono text-[9px] text-emerald-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                LIVE · 1× UTC
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
            <div>
              <p className="font-mono text-[9px] tracking-wider text-slate-400 uppercase">
                Dist. Earth
              </p>
              <p className="mt-0.5 font-mono text-xs font-bold tabular-nums text-white">
                {formatLiveDistEarth(telemetry?.distEarthKm)}
              </p>
            </div>
            <div>
              <p className="font-mono text-[9px] tracking-wider text-slate-400 uppercase">
                Dist. Sun
              </p>
              <p className="mt-0.5 font-mono text-xs font-bold tabular-nums text-white">
                {formatLiveDistSun(telemetry?.distSunAu)}
              </p>
              {Number.isFinite(telemetry?.distSunMkm) && telemetry.distSunMkm >= 1 && (
                <p className="font-mono text-[9.5px] tabular-nums text-slate-400">
                  {telemetry.distSunMkm >= 1000
                    ? `${telemetry.distSunMkm.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}M km`
                    : `${telemetry.distSunMkm.toFixed(1)}M km`}
                </p>
              )}
            </div>
            <div>
              <p className="font-mono text-[9px] tracking-wider text-slate-400 uppercase">
                {isMeteorShower ? "Entry Speed" : "Vis-Viva Speed"}
              </p>
              <p className="mt-0.5 font-mono text-xs font-bold tabular-nums text-white">
                {Number.isFinite(telemetry?.velocityKms)
                  ? `${telemetry.velocityKms.toFixed(2)} km/s`
                  : `${obj.orbitalVelocityKms || 0} km/s`}
              </p>
              {Number.isFinite(telemetry?.velocityKmh) && telemetry.velocityKmh > 0 && (
                <p className="font-mono text-[9.5px] tabular-nums text-slate-400">
                  {telemetry.velocityKmh.toLocaleString()} km/h
                </p>
              )}
            </div>
            <div className="min-w-0">
              <p className="font-mono text-[9px] tracking-wider text-slate-400 uppercase">
                {liveAltFormatted
                  ? isCelestial
                    ? "Orbit Radius"
                    : "Altitude"
                  : "Sector"}
              </p>
              <p className="mt-0.5 truncate font-mono text-xs font-bold tabular-nums text-white">
                {liveAltFormatted || obj.orbitingBody}
              </p>
            </div>
          </div>
        </div>

        {/* HABITABLE ZONE ("GREEN BELT") TELEMETRY NOTE FOR EARTH & SUN (1:1 Parity with Outer Space) */}
        {(obj.id === "earth" || obj.id === "sun") && (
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
                  Conservative Core
                </p>
                <p className="mt-0.5 font-mono font-semibold text-emerald-100">
                  0.95 – 1.68 AU
                </p>
              </div>
              <div>
                <p className="font-mono text-[8.5px] tracking-wider text-slate-400 uppercase">
                  Optimistic Belt
                </p>
                <p className="mt-0.5 font-mono font-semibold text-emerald-100">
                  0.75 – 1.77 AU
                </p>
              </div>
            </div>
            {obj.id === "earth" && (
              <p className="mt-2 font-mono text-[9.5px] text-emerald-200/85">
                Earth orbits at 1.00 AU — directly inside Sol&rsquo;s temperate liquid-water belt.
              </p>
            )}
          </div>
        )}

        {/* === A. SUN / PLANETS / DWARF PLANETS / MOONS === */}
        {isCelestial && celestialDossier && (
          <>
            <section>
              <SectionHeading title="Overview" />
              <p className="text-[12px] leading-relaxed text-slate-300">
                {celestialDossier.summary}
              </p>

              {celestialDossier.atmosphere?.length > 0 && (
                <div className="mt-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                  <p className="mb-2 font-mono text-[9.5px] tracking-[0.12em] text-slate-400 uppercase">
                    Atmosphere Composition
                  </p>
                  <div className="mb-2 flex h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    {celestialDossier.atmosphere.map((g, idx) => (
                      <div
                        key={g.gas}
                        style={{
                          width: `${Math.max(4, g.pct)}%`,
                          opacity: Math.max(0.32, 1 - idx * 0.22),
                        }}
                        className="bg-sky-400"
                        title={`${g.label}: ${g.pct}%`}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {celestialDossier.atmosphere.map((g) => (
                      <span
                        key={g.gas}
                        className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5 font-mono text-[9.5px] text-slate-200"
                      >
                        <span className="font-bold text-sky-200">{g.gas}</span>
                        <span className="text-slate-400">
                          {g.pct < 100 ? `${g.pct}%` : g.label}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(childMoons.length > 0 || celestialDossier.knownMoonCount) && (
                <div className="mt-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-[9.5px] tracking-[0.12em] text-slate-400 uppercase">
                      Natural Moons
                    </p>
                    <span className="font-mono text-[10px] text-slate-300">
                      {celestialDossier.knownMoonCount}
                    </span>
                  </div>
                  {childMoons.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {childMoons.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onSelectMoonOrParent(m.id)}
                          className="cursor-pointer rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-0.5 font-mono text-[10px] font-medium text-sky-100 transition-all duration-150 hover:border-sky-400/60 hover:bg-sky-500/20 hover:text-white"
                        >
                          {m.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

            <section>
              <SectionHeading title="Orbital Mechanics" />
              <SpecCardGrid
                items={[
                  { label: "Orbital Period", value: celestialDossier.orbitalPeriod },
                  { label: "Rotation (Day)", value: celestialDossier.rotationPeriod },
                  { label: "Axial Tilt", value: celestialDossier.axialTilt, mono: true },
                  {
                    label: "Escape Velocity",
                    value: celestialDossier.escapeVelocityKms,
                    mono: true,
                  },
                ]}
              />
            </section>

            <section>
              <SectionHeading title="Physical Specs" />
              <SpecCardGrid
                items={[
                  {
                    label: "Diameter · Radius",
                    value: `${celestialDossier.diameterKm.toLocaleString()} · ${(celestialDossier.diameterKm / 2).toLocaleString(undefined, { maximumFractionDigits: 1 })} km`,
                    mono: true,
                  },
                  {
                    label: "Surface Gravity",
                    value: celestialDossier.gravityMs2,
                    mono: true,
                  },
                  { label: "Mass", value: celestialDossier.mass, mono: true },
                  { label: "Temperature", value: celestialDossier.temperature },
                ]}
              />
            </section>

            {celestialDossier.highlights?.length > 0 && (
              <section>
                <SectionHeading title="Geological Highlights" />
                <ul className="space-y-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 text-[11.5px] leading-relaxed text-slate-300">
                  {celestialDossier.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-400/80" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}

        {/* === B. SPACE STATIONS / SATELLITES / DEEP-SPACE PROBES === */}
        {isCraft && craftDossier && (
          <>
            <section>
              <SectionHeading title="Mission Overview" />
              <p className="mb-2.5 text-[12px] leading-relaxed text-slate-300">
                {craftDossier.missionPurpose || obj.description}
              </p>
              <SpecCardGrid
                items={[
                  { label: "Agency", value: obj.agency },
                  { label: "Launch Date", value: craftDossier.launchDate },
                  {
                    label: "Launch Vehicle",
                    value: craftDossier.launchVehicle,
                    fullWidth: true,
                  },
                  {
                    label: "Payload & Instruments",
                    value: craftDossier.crewOrInstruments,
                    fullWidth: true,
                  },
                ]}
              />
            </section>

            <section>
              <SectionHeading title="Orbital Mechanics" />
              <SpecCardGrid
                items={[
                  { label: "Orbit Regime", value: craftDossier.orbitRegime },
                  {
                    label: "Perigee · Apogee",
                    value:
                      craftDossier.perigeeKm > 0
                        ? `${formatAltitudeKm(craftDossier.perigeeKm)} · ${formatAltitudeKm(craftDossier.apogeeKm)}`
                        : null,
                    mono: true,
                  },
                  {
                    label: "Inclination",
                    value: `${craftDossier.inclinationDeg}°`,
                    mono: true,
                  },
                  {
                    label: "Orbital Period",
                    value: formatPeriodMinutes(craftDossier.orbitalPeriodMin),
                    mono: true,
                  },
                ]}
              />
            </section>

            <section>
              <SectionHeading title="Spacecraft Specs" />
              <SpecCardGrid
                items={[
                  { label: "Mass", value: craftDossier.mass, mono: true },
                  { label: "Power", value: craftDossier.power },
                  { label: "Dimensions", value: craftDossier.dimensions },
                  { label: "Status", value: craftDossier.status },
                ]}
              />
            </section>
          </>
        )}

        {/* === C. SPACE DEBRIS === */}
        {isDebris && craftDossier && (
          <>
            <section>
              <SectionHeading title="Origin & Risk Profile" />
              <p className="mb-2.5 text-[12px] leading-relaxed text-slate-300">
                {craftDossier.decayContext}
              </p>
              <SpecCardGrid
                items={[
                  {
                    label: "Origin Event",
                    value: craftDossier.originEvent,
                    fullWidth: true,
                  },
                  { label: "Object Class", value: craftDossier.objectType, mono: true },
                  { label: "NORAD ID", value: obj.noradId || "Tracked", mono: true },
                ]}
              />
            </section>

            <section>
              <SectionHeading title="Orbital Mechanics" />
              <SpecCardGrid
                items={[
                  { label: "Orbit Regime", value: craftDossier.orbitRegime },
                  {
                    label: "Perigee · Apogee",
                    value: `${craftDossier.perigeeKm.toLocaleString()} · ${craftDossier.apogeeKm.toLocaleString()} km`,
                    mono: true,
                  },
                  {
                    label: "Inclination",
                    value: `${craftDossier.inclinationDeg}°`,
                    mono: true,
                  },
                  {
                    label: "Orbital Period",
                    value: formatPeriodMinutes(craftDossier.orbitalPeriodMin),
                    mono: true,
                  },
                ]}
              />
            </section>
          </>
        )}

        {/* === D. ANNUAL METEOROID STREAMS === */}
        {isMeteorShower && (
          <>
            <section>
              <SectionHeading title="Stream Overview" />
              <p className="mb-2.5 text-[12px] leading-relaxed text-slate-300">
                {obj.description}
              </p>
              <SpecCardGrid
                items={[
                  { label: "Parent Body", value: obj.parentBody },
                  { label: "Radiant", value: obj.radiant },
                ]}
              />
            </section>

            <section>
              <SectionHeading title="Activity & Entry Profile" />
              <SpecCardGrid
                items={[
                  { label: "Active Dates", value: obj.activeRange },
                  { label: "Peak Window", value: obj.peakWindow },
                  { label: "Peak Rate (ZHR)", value: obj.zhr, mono: true },
                  {
                    label: "Entry Velocity",
                    value: `${obj.entrySpeedKms} km/s`,
                    mono: true,
                  },
                  {
                    label: "Inclination",
                    value: `${obj.inclinationDeg}°`,
                    mono: true,
                  },
                  { label: "Status", value: showerActivity?.badge, mono: true },
                ]}
              />
            </section>
          </>
        )}

        {/* === E. LIVE NEAR-EARTH ASTEROIDS (NEOs) === */}
        {isNeo && (
          <>
            <section>
              <SectionHeading title="Close-Approach Brief" />
              {obj.isPha && (
                <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-2 font-mono text-[10px] tracking-wider text-amber-200 uppercase">
                  <AlertTriangle size={13} className="shrink-0 text-amber-300" />
                  <span>Potentially Hazardous Asteroid (MOID ≤ 0.05 AU)</span>
                </div>
              )}
              <p className="mb-2.5 text-[12px] leading-relaxed text-slate-300">
                {obj.description}
              </p>
              <SpecCardGrid
                items={[
                  { label: "Orbit Class", value: obj.orbitClass },
                  { label: "Source", value: obj.agency },
                ]}
              />
            </section>

            <section>
              <SectionHeading title="Approach & Physical Specs" />
              <SpecCardGrid
                items={[
                  {
                    label: "Close Approach",
                    value: obj.closeApproachDate,
                    mono: true,
                  },
                  {
                    label: "Miss Distance",
                    value: `${obj.missDistLd} LD (${obj.missDistKm.toLocaleString()} km)`,
                    mono: true,
                  },
                  {
                    label: "Rel. Velocity",
                    value: `${obj.relVelocityKms} km/s`,
                    mono: true,
                  },
                  {
                    label: "Est. Diameter",
                    value:
                      obj.diameterM >= 1000
                        ? `${(obj.diameterM / 1000).toFixed(2)} km`
                        : `~${obj.diameterM.toLocaleString()} m`,
                    mono: true,
                  },
                  {
                    label: "Abs. Mag (H)",
                    value: obj.absMagH !== null ? `H = ${obj.absMagH}` : "Catalogued",
                    mono: true,
                  },
                  {
                    label: "Hazard Class",
                    value: obj.isPha ? "PHA (Monitored)" : "Non-Hazardous",
                  },
                ]}
              />
            </section>
          </>
        )}

        {/* === F. ACTIVE COMETS === */}
        {isComet && cometDossier && (
          <>
            <section>
              <SectionHeading title="Comet Overview" />
              <p className="mb-2.5 text-[12px] leading-relaxed text-slate-300">
                {cometDossier.summary}
              </p>
              <SpecCardGrid
                items={[
                  { label: "Orbit Type", value: cometDossier.orbitType },
                  { label: "Notable Link", value: cometDossier.parentBody },
                  {
                    label: "Composition",
                    value: cometDossier.composition,
                    fullWidth: true,
                  },
                ]}
              />
            </section>

            <section>
              <SectionHeading title="Orbital & Physical Specs" />
              <SpecCardGrid
                items={[
                  {
                    label: "Perihelion · Aphelion",
                    value: `${cometDossier.perihelionAu} · ${cometDossier.aphelionAu}`,
                    mono: true,
                  },
                  {
                    label: "Orbital Period",
                    value: cometDossier.orbitalPeriod,
                    mono: true,
                  },
                  {
                    label: "Nucleus Size",
                    value: cometDossier.nucleusDiameter,
                    mono: true,
                  },
                  { label: "Last Perihelion", value: cometDossier.lastPerihelion },
                  { label: "Next Perihelion", value: cometDossier.nextPerihelion },
                  {
                    label: "Inclination",
                    value: `${cometDossier.inclinationDeg}°`,
                    mono: true,
                  },
                ]}
              />
            </section>
          </>
        )}
      </div>
    </aside>
  );
}

export default SpaceObjectInspector;
