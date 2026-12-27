import {
  AlertTriangle,
  ArrowLeft,
  ChevronUp,
  Crosshair,
  Navigation,
  X,
} from "lucide-react";
import {
  AU_KM,
  BODY_BY_ID,
  CELESTIAL_BODIES,
  LD_KM,
  getMeteorShowerActivity,
} from "../utils/spaceCatalog";
import {
  CELESTIAL_DOSSIERS,
  COMET_DOSSIERS,
  MISSION_DOSSIERS,
  buildEarthObjectDossier,
} from "../utils/spaceDossiers";

// Pure frameless Chicxulub-style legibility over starfield without any dark box slab
const TEXT_LEGIBILITY_SHADOW = {
  textShadow: "0 1px 10px rgba(0, 0, 0, 0.95), 0 0 14px rgba(210, 240, 255, 0.25)",
};

const SCROLL_FADE_MASK = {
  maskImage: "linear-gradient(to bottom, #000 0%, #000 88%, transparent 100%)",
  WebkitMaskImage:
    "linear-gradient(to bottom, #000 0%, #000 88%, transparent 100%)",
};

const PRIMARY_CTA_GLOW = {
  boxShadow: "0 0 24px rgba(220, 242, 255, 0.38), 0 4px 16px rgba(0, 0, 0, 0.55)",
};

function getCategoryLabel(obj, dossier) {
  if (obj.subKind === "meteor-shower") return "METEOR SHOWER";
  if (obj.subKind === "neo") return "NEO ASTEROID";
  if (obj.subKind === "comet") return "COMET";
  if (dossier?.categoryLabel) return dossier.categoryLabel;
  switch (obj.category) {
    case "planet":
      return "PLANET";
    case "moons":
      return "MOON";
    case "stations":
      return "STATION";
    case "probes":
      return "PROBE";
    case "debris":
      return "DEBRIS";
    default:
      return "SATELLITE";
  }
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
  return `${au.toFixed(2)} AU`;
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
    <div className="mb-2.5 flex items-center gap-2">
      <h3
        style={TEXT_LEGIBILITY_SHADOW}
        className="doc-font text-[9.5px] font-bold tracking-[0.2em] text-white/75 uppercase"
      >
        {title}
      </h3>
      <span className="h-[1px] flex-1 bg-white/20" />
    </div>
  );
}

function SpecRow({ label, value, mono = false }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-white/12 py-1.5 last:border-b-0">
      <span
        style={TEXT_LEGIBILITY_SHADOW}
        className="shrink-0 font-mono text-[9.5px] tracking-[0.14em] text-white/55 uppercase"
      >
        {label}
      </span>
      <span
        style={TEXT_LEGIBILITY_SHADOW}
        className={`text-right text-[11.5px] font-semibold leading-snug text-slate-50 ${
          mono ? "font-mono tabular-nums" : ""
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function SpecGrid({ items }) {
  const valid = items.filter(
    (item) => item.value !== null && item.value !== undefined && item.value !== ""
  );
  if (valid.length === 0) return null;
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
      {valid.map((item) => (
        <div key={item.label} className="min-w-0 border-l border-white/25 pl-2.5">
          <p
            style={TEXT_LEGIBILITY_SHADOW}
            className="font-mono text-[8.5px] tracking-[0.15em] text-white/55 uppercase"
          >
            {item.label}
          </p>
          <p
            style={TEXT_LEGIBILITY_SHADOW}
            className={`mt-0.5 text-[11.5px] font-bold leading-snug text-slate-50 ${
              item.mono ? "font-mono tabular-nums" : ""
            }`}
          >
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}

function SpaceObjectInspector({
  obj,
  telemetry,
  focusBodyName,
  isInOrbit = false,
  onFlyTo,
  onSelectMoonOrParent,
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
  const categoryLabel = getCategoryLabel(obj, celestialDossier || cometDossier);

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

  const statusDotClass = isDebris
    ? "bg-rose-400"
    : isNeo && obj.isPha
      ? "bg-amber-300"
      : isMeteorShower && !showerActivity?.isActive
        ? "bg-white/55"
        : "bg-emerald-400";

  const canJumpParent = obj.parentId && BODY_BY_ID.has(obj.parentId);

  return (
    <aside className="pointer-events-auto relative flex min-h-0 flex-1 flex-col bg-transparent px-4 py-3.5 text-slate-50">
      {/* Ultra-subtle radial legibility veil strictly behind text (no visible box edge or wall!) */}
      <div
        aria-hidden="true"
        style={{
          background:
            "radial-gradient(ellipse at 60% 45%, rgba(2, 5, 12, 0.52) 0%, rgba(2, 5, 12, 0.24) 68%, transparent 100%)",
        }}
        className="pointer-events-none absolute -inset-2 -z-10"
      />

      {/* Exact Prehistoric Chicxulub 1px Crisp Glowing White Outer Corner L-Brackets */}
      <span className="doc-bracket-glow pointer-events-none absolute top-0 left-0 h-3.5 w-3.5 border-t border-l border-slate-50/95" />
      <span className="doc-bracket-glow pointer-events-none absolute top-0 right-0 h-3.5 w-3.5 border-t border-r border-slate-50/95" />
      <span className="doc-bracket-glow pointer-events-none absolute bottom-0 left-0 h-3.5 w-3.5 border-b border-l border-slate-50/95" />
      <span className="doc-bracket-glow pointer-events-none absolute right-0 bottom-0 h-3.5 w-3.5 border-r border-b border-slate-50/95" />

      {/* === STICKY TOP HEADER BLOCK (ALWAYS ACCESSIBLE WHILE SCROLLING) === */}
      <div className="shrink-0 pb-3">
        {/* Top Utility Bar + Exact Chicxulub Top-Right Hairline & 5 Micro-Blocks */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            style={TEXT_LEGIBILITY_SHADOW}
            className="inline-flex items-center gap-1.5 border border-white/25 bg-transparent px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.12em] text-white/85 uppercase transition-colors hover:border-white hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft size={11} />
            <span className="max-w-[120px] truncate">{focusBodyName}</span>
          </button>

          <div className="flex items-center gap-2">
            <div className="doc-bracket-glow hidden items-center gap-1.5 sm:flex">
              <span className="h-[1px] w-10 bg-slate-50/80" />
              <div className="flex items-center gap-0.5">
                <span className="h-1 w-1 bg-slate-50/95" />
                <span className="h-1 w-1 bg-slate-50/95" />
                <span className="h-1 w-1 bg-slate-50/95" />
                <span className="h-1 w-1 bg-slate-50/95" />
                <span className="h-1 w-1 bg-slate-50/70" />
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onCollapse}
                aria-label="Shrink object inspector"
                title="Minimize"
                className="border border-white/20 bg-transparent p-1 text-white/75 transition-colors hover:border-white hover:bg-white/10 hover:text-white"
              >
                <ChevronUp size={12} />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close object inspector"
                title="Close"
                className="border border-white/20 bg-transparent p-1 text-white/75 transition-colors hover:border-white hover:bg-white/10 hover:text-white"
              >
                <X size={12} />
              </button>
            </div>
          </div>
        </div>

        {/* Clean Single-Line Status Metadata (Tiny 6px Dot + Monochrome Text) */}
        <div
          style={TEXT_LEGIBILITY_SHADOW}
          className="flex items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.16em] text-white/75 uppercase"
        >
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDotClass}`} />
          <span>{categoryLabel}</span>
          <span className="text-white/35">·</span>
          <span className="truncate text-white">{liveStatus}</span>
        </div>

        {/* Exact Prehistoric Chicxulub Glowing Uppercase Title + Short Left Underline */}
        <h2 className="doc-font doc-glow mt-1 truncate text-lg font-extrabold tracking-[0.11em] uppercase">
          {obj.name}
        </h2>
        <div className="doc-bracket-glow mt-1.5 h-[1.5px] w-12 bg-slate-50/95" />

        {/* Muted Designation & Orbiting Parent Line */}
        <p
          style={TEXT_LEGIBILITY_SHADOW}
          className="mt-2 truncate font-mono text-[10px] tracking-[0.08em] text-white/65"
        >
          {designation && <span>{designation}</span>}
          {designation && obj.orbitingBody && <span className="mx-1.5 text-white/35">·</span>}
          {obj.orbitingBody && (
            <span>
              Orbiting{" "}
              {canJumpParent ? (
                <button
                  type="button"
                  onClick={() => onSelectMoonOrParent(obj.parentId)}
                  className="text-white underline decoration-white/40 underline-offset-2 transition-colors hover:decoration-white"
                >
                  {obj.orbitingBody}
                </button>
              ) : (
                <span className="text-white/90">{obj.orbitingBody}</span>
              )}
            </span>
          )}
        </p>

        {/* Prominent High-Contrast Solid White Primary CTA: FLY TO (Sticky) */}
        <button
          type="button"
          onClick={() => onFlyTo(obj.id)}
          style={isInOrbit ? undefined : PRIMARY_CTA_GLOW}
          className={`doc-font mt-3 flex w-full items-center justify-center gap-2 px-3.5 py-2.5 text-[11px] font-extrabold tracking-[0.14em] uppercase transition-all ${
            isInOrbit
              ? "border border-white/85 bg-white/10 text-white hover:bg-white hover:text-[#070b14]"
              : "bg-white text-[#070b14] hover:bg-white/90 active:scale-[0.99]"
          }`}
        >
          {isInOrbit ? (
            <>
              <Crosshair size={13} />
              <span>IN ORBIT · RE-CENTER</span>
            </>
          ) : (
            <>
              <Navigation size={13} />
              <span className="truncate">FLY TO {obj.name}</span>
            </>
          )}
        </button>
      </div>

      {/* === SCROLLABLE SPECIFICATION BODY (TRUE TRANSPARENT ALPHA MASK FADE) === */}
      <div
        style={SCROLL_FADE_MASK}
        className="sidebar-scroll min-h-0 flex-1 space-y-5 overflow-y-auto pr-1 pb-8"
      >
        {/* LIVE TELEMETRY STRIP (2x2 Hairline Cross Grid, Tabular Nums, Zero Box Clutter) */}
        <div className="grid grid-cols-2 border-y border-white/25">
          <div className="border-r border-b border-white/15 py-2 pr-3">
            <p
              style={TEXT_LEGIBILITY_SHADOW}
              className="font-mono text-[8.5px] tracking-[0.16em] text-white/55 uppercase"
            >
              Dist. Earth
            </p>
            <p className="doc-glow mt-0.5 font-mono text-xs font-bold tabular-nums">
              {formatLiveDistEarth(telemetry?.distEarthKm)}
            </p>
          </div>
          <div className="border-b border-white/15 py-2 pl-3">
            <p
              style={TEXT_LEGIBILITY_SHADOW}
              className="font-mono text-[8.5px] tracking-[0.16em] text-white/55 uppercase"
            >
              Dist. Sun
            </p>
            <p className="doc-glow mt-0.5 font-mono text-xs font-bold tabular-nums">
              {formatLiveDistSun(telemetry?.distSunAu)}
            </p>
          </div>
          <div className="border-r border-white/15 py-2 pr-3">
            <p
              style={TEXT_LEGIBILITY_SHADOW}
              className="font-mono text-[8.5px] tracking-[0.16em] text-white/55 uppercase"
            >
              {isMeteorShower ? "Entry Speed" : "Velocity"}
            </p>
            <p className="doc-glow mt-0.5 font-mono text-xs font-bold tabular-nums">
              {Number.isFinite(telemetry?.velocityKms)
                ? `${telemetry.velocityKms} km/s`
                : `${obj.orbitalVelocityKms || 0} km/s`}
            </p>
          </div>
          <div className="py-2 pl-3">
            <p
              style={TEXT_LEGIBILITY_SHADOW}
              className="font-mono text-[8.5px] tracking-[0.16em] text-white/55 uppercase"
            >
              {liveAltFormatted
                ? isCelestial
                  ? "Orbit Radius"
                  : "Altitude"
                : "Sector"}
            </p>
            <p className="doc-glow mt-0.5 truncate font-mono text-xs font-bold tabular-nums">
              {liveAltFormatted || obj.orbitingBody}
            </p>
          </div>
        </div>

        {/* === A. SUN / PLANETS / DWARF PLANETS / MOONS === */}
        {isCelestial && celestialDossier && (
          <>
            <section>
              <SectionHeading title="Overview" />
              <p
                style={TEXT_LEGIBILITY_SHADOW}
                className="text-[12px] leading-relaxed text-white/90"
              >
                {celestialDossier.summary}
              </p>

              {celestialDossier.atmosphere?.length > 0 && (
                <div className="mt-3.5 border-t border-white/15 pt-3">
                  <p
                    style={TEXT_LEGIBILITY_SHADOW}
                    className="mb-2 font-mono text-[9px] tracking-[0.15em] text-white/55 uppercase"
                  >
                    Atmosphere Composition
                  </p>
                  <div className="mb-2 flex h-[3px] w-full overflow-hidden bg-white/15">
                    {celestialDossier.atmosphere.map((g, idx) => (
                      <div
                        key={g.gas}
                        style={{
                          width: `${Math.max(4, g.pct)}%`,
                          opacity: Math.max(0.28, 1 - idx * 0.25),
                        }}
                        className="bg-white"
                        title={`${g.label}: ${g.pct}%`}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {celestialDossier.atmosphere.map((g) => (
                      <span
                        key={g.gas}
                        style={TEXT_LEGIBILITY_SHADOW}
                        className="inline-flex items-center gap-1 border border-white/25 bg-transparent px-2 py-0.5 font-mono text-[9.5px] text-white/90"
                      >
                        <span className="font-bold text-white">{g.gas}</span>
                        <span className="text-white/60">
                          {g.pct < 100 ? `${g.pct}%` : g.label}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {(childMoons.length > 0 || celestialDossier.knownMoonCount) && (
                <div className="mt-3.5 border-t border-white/15 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <p
                      style={TEXT_LEGIBILITY_SHADOW}
                      className="font-mono text-[9px] tracking-[0.15em] text-white/55 uppercase"
                    >
                      Natural Moons
                    </p>
                    <span
                      style={TEXT_LEGIBILITY_SHADOW}
                      className="font-mono text-[9.5px] text-white/75"
                    >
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
                          style={TEXT_LEGIBILITY_SHADOW}
                          className="border border-white/30 bg-transparent px-2.5 py-0.5 font-mono text-[10px] font-semibold text-white transition-colors hover:border-white hover:bg-white hover:text-[#070b14]"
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
              <SpecGrid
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
              <SpecGrid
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
                <ul
                  style={TEXT_LEGIBILITY_SHADOW}
                  className="space-y-1.5 text-[11.5px] leading-relaxed text-white/85"
                >
                  {celestialDossier.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1 w-1 shrink-0 bg-white/90" />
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
              <p
                style={TEXT_LEGIBILITY_SHADOW}
                className="mb-3 text-[12px] leading-relaxed text-white/90"
              >
                {craftDossier.missionPurpose || obj.description}
              </p>
              <div className="border-t border-white/15 pt-1">
                <SpecRow label="Agency" value={obj.agency} />
                <SpecRow label="Launch Date" value={craftDossier.launchDate} />
                <SpecRow label="Launch Vehicle" value={craftDossier.launchVehicle} />
                <SpecRow label="Payload" value={craftDossier.crewOrInstruments} />
              </div>
            </section>

            <section>
              <SectionHeading title="Orbital Mechanics" />
              <SpecGrid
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
              <SectionHeading title="Physical Specs" />
              <SpecGrid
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
              <p
                style={TEXT_LEGIBILITY_SHADOW}
                className="mb-3 text-[12px] leading-relaxed text-white/90"
              >
                {craftDossier.decayContext}
              </p>
              <div className="border-t border-white/15 pt-1">
                <SpecRow label="Origin Event" value={craftDossier.originEvent} />
                <SpecRow label="Object Class" value={craftDossier.objectType} mono />
                <SpecRow label="NORAD ID" value={obj.noradId || "Tracked"} mono />
              </div>
            </section>

            <section>
              <SectionHeading title="Orbital Mechanics" />
              <SpecGrid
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
              <p
                style={TEXT_LEGIBILITY_SHADOW}
                className="mb-3 text-[12px] leading-relaxed text-white/90"
              >
                {obj.description}
              </p>
              <div className="border-t border-white/15 pt-1">
                <SpecRow label="Parent Body" value={obj.parentBody} />
                <SpecRow label="Radiant" value={obj.radiant} />
              </div>
            </section>

            <section>
              <SectionHeading title="Activity & Entry Profile" />
              <SpecGrid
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
                <div
                  style={TEXT_LEGIBILITY_SHADOW}
                  className="mb-3 flex items-center gap-2 border border-white/35 bg-transparent px-2.5 py-2 font-mono text-[10px] tracking-wider text-white uppercase"
                >
                  <AlertTriangle size={13} className="shrink-0 text-amber-300" />
                  <span>Potentially Hazardous Asteroid (MOID ≤ 0.05 AU)</span>
                </div>
              )}
              <p
                style={TEXT_LEGIBILITY_SHADOW}
                className="mb-3 text-[12px] leading-relaxed text-white/90"
              >
                {obj.description}
              </p>
              <div className="border-t border-white/15 pt-1">
                <SpecRow label="Orbit Class" value={obj.orbitClass} />
                <SpecRow label="Source" value={obj.agency} />
              </div>
            </section>

            <section>
              <SectionHeading title="Approach & Physical Specs" />
              <SpecGrid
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
              <p
                style={TEXT_LEGIBILITY_SHADOW}
                className="mb-3 text-[12px] leading-relaxed text-white/90"
              >
                {cometDossier.summary}
              </p>
              <div className="border-t border-white/15 pt-1">
                <SpecRow label="Orbit Type" value={cometDossier.orbitType} />
                <SpecRow label="Notable Link" value={cometDossier.parentBody} />
                <SpecRow label="Composition" value={cometDossier.composition} />
              </div>
            </section>

            <section>
              <SectionHeading title="Orbital & Physical Specs" />
              <SpecGrid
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
