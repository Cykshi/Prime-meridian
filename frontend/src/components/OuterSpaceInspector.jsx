import { ArrowLeft, ChevronUp, Crosshair, Navigation, X } from "lucide-react";
import {
  OUTER_OBJECT_BY_ID,
  OUTER_SPACE_OBJECTS,
} from "../utils/outerSpaceCatalog";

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

function getCategoryLabel(obj) {
  if (obj.kind === "pulsar") return "PULSAR · NEUTRON STAR";
  switch (obj.category) {
    case "stars":
      return "STAR";
    case "exoplanets":
      return "EXOPLANET";
    case "nebulae":
      return "NEBULA";
    case "black-holes":
      return "BLACK HOLE";
    case "galaxies":
      return "GALAXY";
    default:
      return "DEEP SPACE";
  }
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
  if (!value) return null;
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
  const valid = items.filter((item) => item.value);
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

function OuterSpaceInspector({
  obj,
  backLabel,
  isInOrbit = false,
  onFlyTo,
  onJumpChildOrParent,
  onClose,
  onCollapse,
}) {
  if (!obj) return null;

  const categoryLabel = getCategoryLabel(obj);
  const children = OUTER_SPACE_OBJECTS.filter((item) => item.parentId === obj.id);
  const parentObj = obj.parentId ? OUTER_OBJECT_BY_ID.get(obj.parentId) : null;

  const statusDot =
    obj.category === "black-holes"
      ? "bg-amber-300"
      : obj.category === "exoplanets"
        ? "bg-emerald-400"
        : "bg-white/90";

  return (
    <aside className="pointer-events-auto relative flex min-h-0 flex-1 flex-col bg-transparent px-4 py-3.5 text-slate-50">
      {/* Ultra-subtle radial legibility veil strictly behind text (no box wall) */}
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

      {/* === STICKY TOP HEADER === */}
      <div className="shrink-0 pb-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            style={TEXT_LEGIBILITY_SHADOW}
            className="inline-flex items-center gap-1.5 border border-white/25 bg-transparent px-2 py-0.5 font-mono text-[10px] font-semibold tracking-[0.12em] text-white/85 uppercase transition-colors hover:border-white hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft size={11} />
            <span className="max-w-[125px] truncate">{backLabel}</span>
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
                aria-label="Minimize Outer Space inspector"
                title="Minimize"
                className="border border-white/20 bg-transparent p-1 text-white/75 transition-colors hover:border-white hover:bg-white/10 hover:text-white"
              >
                <ChevronUp size={12} />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Outer Space inspector"
                title="Close"
                className="border border-white/20 bg-transparent p-1 text-white/75 transition-colors hover:border-white hover:bg-white/10 hover:text-white"
              >
                <X size={12} />
              </button>
            </div>
          </div>
        </div>

        {/* Monochrome Category & Constellation Status Line */}
        <div
          style={TEXT_LEGIBILITY_SHADOW}
          className="flex items-center gap-2 font-mono text-[10px] font-semibold tracking-[0.16em] text-white/75 uppercase"
        >
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDot}`} />
          <span>{categoryLabel}</span>
          <span className="text-white/35">·</span>
          <span className="truncate text-white">{obj.constellation}</span>
        </div>

        <h2 className="doc-font doc-glow mt-1 truncate text-lg font-extrabold tracking-[0.1em] uppercase">
          {obj.name}
        </h2>
        <div className="doc-bracket-glow mt-1.5 h-[1.5px] w-12 bg-slate-50/95" />

        <p
          style={TEXT_LEGIBILITY_SHADOW}
          className="mt-2 truncate font-mono text-[10px] tracking-[0.08em] text-white/65"
        >
          <span>{obj.designation}</span>
          {parentObj && (
            <>
              <span className="mx-1.5 text-white/35">·</span>
              <button
                type="button"
                onClick={() => onJumpChildOrParent(parentObj.id)}
                className="text-white underline decoration-white/40 underline-offset-2 transition-colors hover:decoration-white"
              >
                {parentObj.name}
              </button>
            </>
          )}
        </p>

        {/* High-Contrast Solid White Primary CTA: FLY TO (Sticky) */}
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

      {/* === SCROLLABLE ASTROPHYSICS BODY WITH TRANSPARENT BOTTOM MASK === */}
      <div
        style={SCROLL_FADE_MASK}
        className="sidebar-scroll min-h-0 flex-1 space-y-5 overflow-y-auto pr-1 pb-8"
      >
        {/* LIVE TELEMETRY STRIP (2x2 Hairline Cross Grid, Tabular Nums) */}
        <div className="grid grid-cols-2 border-y border-white/25">
          <div className="border-r border-b border-white/15 py-2 pr-3">
            <p
              style={TEXT_LEGIBILITY_SHADOW}
              className="font-mono text-[8.5px] tracking-[0.16em] text-white/55 uppercase"
            >
              Dist. from Earth
            </p>
            <p className="doc-glow mt-0.5 font-mono text-xs font-bold tabular-nums">
              {obj.distanceLabel}
            </p>
          </div>
          <div className="border-b border-white/15 py-2 pl-3">
            <p
              style={TEXT_LEGIBILITY_SHADOW}
              className="font-mono text-[8.5px] tracking-[0.16em] text-white/55 uppercase"
            >
              Galactic Coords
            </p>
            <p className="doc-glow mt-0.5 truncate font-mono text-[11px] font-bold tabular-nums">
              {obj.raDec}
            </p>
          </div>
          <div className="border-r border-white/15 py-2 pr-3">
            <p
              style={TEXT_LEGIBILITY_SHADOW}
              className="font-mono text-[8.5px] tracking-[0.16em] text-white/55 uppercase"
            >
              Apparent / Abs. Mag
            </p>
            <p className="doc-glow mt-0.5 truncate font-mono text-[11px] font-bold tabular-nums">
              {obj.apparentMag} · {obj.absMag}
            </p>
          </div>
          <div className="py-2 pl-3">
            <p
              style={TEXT_LEGIBILITY_SHADOW}
              className="font-mono text-[8.5px] tracking-[0.16em] text-white/55 uppercase"
            >
              Radial Velocity
            </p>
            <p className="doc-glow mt-0.5 truncate font-mono text-[11px] font-bold tabular-nums">
              {obj.radialVelocityKms}
            </p>
          </div>
        </div>

        {/* OVERVIEW & SYSTEM MEMBERS */}
        <section>
          <SectionHeading title="Astrophysics Overview" />
          <p
            style={TEXT_LEGIBILITY_SHADOW}
            className="text-[12px] leading-relaxed text-white/90"
          >
            {obj.summary}
          </p>

          {children.length > 0 && (
            <div className="mt-3.5 border-t border-white/15 pt-3">
              <div className="flex items-center justify-between gap-2">
                <p
                  style={TEXT_LEGIBILITY_SHADOW}
                  className="font-mono text-[9px] tracking-[0.15em] text-white/55 uppercase"
                >
                  Inside {obj.name}
                </p>
                <span className="font-mono text-[9.5px] text-white/75">
                  {children.length} objects
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {children.slice(0, 12).map((child) => (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => onJumpChildOrParent(child.id)}
                    style={TEXT_LEGIBILITY_SHADOW}
                    className="border border-white/30 bg-transparent px-2.5 py-0.5 font-mono text-[10px] font-semibold text-white transition-colors hover:border-white hover:bg-white hover:text-[#070b14]"
                  >
                    {child.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* PHYSICAL & SPECTRAL SPECS */}
        <section>
          <SectionHeading title="Physical & Spectral Specs" />
          <SpecGrid
            items={[
              { label: "Spectral Class", value: obj.spectralClass },
              { label: "Mass", value: obj.mass, mono: true },
              { label: "Radius / Span", value: obj.radius, mono: true },
              { label: "Surface Temp", value: obj.surfaceTempK, mono: true },
              { label: "Luminosity", value: obj.luminosity, mono: true },
              { label: "Estimated Age", value: obj.age },
            ]}
          />
        </section>

        {/* CONTEXT & DISCOVERY */}
        <section>
          <SectionHeading title="System & Discovery" />
          <div className="border-t border-white/15 pt-1">
            <SpecRow label="Constellation" value={obj.constellation} />
            <SpecRow label="Host System" value={obj.hostSystem} />
            <SpecRow label="Discovery" value={obj.discovery} />
          </div>
        </section>
      </div>
    </aside>
  );
}

export default OuterSpaceInspector;
