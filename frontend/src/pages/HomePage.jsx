import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import * as Astronomy from "astronomy-engine";
import {
  ArrowRight,
  ArrowUpRight,
  Clock,
  Compass,
  Database,
  ExternalLink,
  Leaf,
  Orbit,
  Radio,
  RefreshCw,
  Sigma,
  Sparkles,
} from "lucide-react";
import OverviewSpaceBackdrop from "../components/overview/OverviewSpaceBackdrop";
import PhysicsMicroVisual from "../components/overview/PhysicsMicroVisuals";
import {
  CATEGORY_META,
  DISCOVERY_CATEGORIES,
  fetchScienceDiscoveries,
  formatRelativePublished,
} from "../services/scienceDiscoveryFeed";
import {
  AU_KM,
  EARTH_SMA_AU,
  MU_KM3_S2,
  dateToJulianDate,
  visVivaElliptical,
} from "../physics/physicsConstants";

function computeLiveObservatoryTelemetry(date) {
  const jd = dateToJulianDate(date);
  const vec = Astronomy.HelioVector(Astronomy.Body.Earth, Astronomy.MakeTime(date));
  const rAu = Math.hypot(vec.x, vec.y, vec.z) || 1.0;
  const rKm = rAu * AU_KM;
  // Exact heliocentric Vis-Viva equation using shared IAU constants
  const earthVelKms = visVivaElliptical(
    MU_KM3_S2.sun,
    rKm,
    EARTH_SMA_AU * AU_KM
  );
  const utcStr = date.toISOString().replace("T", " · ").slice(0, 21) + " UTC";

  return {
    utcStr,
    julianDate: jd.toFixed(4),
    earthVelKms: earthVelKms.toFixed(2),
    earthDistAu: rAu.toFixed(4),
  };
}

/**
 * Custom minimalist editorial SVG motifs for each of the 6 "Powers of Ten" scales.
 */
function ModuleMotif({ id }) {
  switch (id) {
    case "outer-space":
      return (
        <svg
          viewBox="0 0 220 96"
          fill="none"
          aria-hidden="true"
          className="h-full w-full"
        >
          <defs>
            <radialGradient id="bhGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#000000" stopOpacity="1" />
              <stop offset="46%" stopColor="#000000" stopOpacity="1" />
              <stop offset="56%" stopColor="#fbbf24" stopOpacity="0.82" />
              <stop offset="72%" stopColor="#38bdf8" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="bhDisk" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
              <stop offset="30%" stopColor="#fde68a" stopOpacity="0.72" />
              <stop offset="50%" stopColor="#ffffff" stopOpacity="0.95" />
              <stop offset="72%" stopColor="#f59e0b" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </linearGradient>
          </defs>
          {/* Lensed upper & lower Gargantua photon arches */}
          <ellipse
            cx="110"
            cy="48"
            rx="34"
            ry="34"
            fill="url(#bhGlow)"
            className="transition-transform duration-500 ease-out group-hover:scale-105"
            style={{ transformOrigin: "110px 48px" }}
          />
          <circle
            cx="110"
            cy="48"
            r="22"
            stroke="rgba(253, 230, 138, 0.55)"
            strokeWidth="1"
          />
          <circle
            cx="110"
            cy="48"
            r="27"
            stroke="rgba(125, 211, 252, 0.22)"
            strokeWidth="0.75"
            strokeDasharray="3 4"
          />
          {/* Relativistic equatorial accretion ribbon */}
          <ellipse
            cx="110"
            cy="48"
            rx="78"
            ry="11"
            stroke="url(#bhDisk)"
            strokeWidth="2.2"
          />
          <ellipse
            cx="110"
            cy="48"
            rx="62"
            ry="7"
            stroke="rgba(255, 255, 255, 0.45)"
            strokeWidth="0.85"
          />
          <circle cx="110" cy="48" r="16.5" fill="#020408" />
          {/* Distant field stars */}
          <circle cx="34" cy="22" r="1" fill="#e2e8f0" opacity="0.65" />
          <circle cx="186" cy="24" r="1.2" fill="#bae6fd" opacity="0.7" />
          <circle cx="174" cy="74" r="0.9" fill="#fde68a" opacity="0.6" />
          <circle cx="48" cy="76" r="0.8" fill="#cbd5e1" opacity="0.5" />
        </svg>
      );

    case "solar-system":
      return (
        <svg
          viewBox="0 0 220 96"
          fill="none"
          aria-hidden="true"
          className="h-full w-full"
        >
          <defs>
            <radialGradient id="solCore" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fffbeb" />
              <stop offset="45%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </radialGradient>
          </defs>
          {/* Habitable Zone Green Belt ring */}
          <ellipse
            cx="110"
            cy="48"
            rx="50"
            ry="20"
            stroke="rgba(16, 185, 129, 0.28)"
            strokeWidth="6"
          />
          {/* Concentric Keplerian orbital rings */}
          <ellipse
            cx="110"
            cy="48"
            rx="28"
            ry="11"
            stroke="rgba(203, 213, 225, 0.28)"
            strokeWidth="0.8"
          />
          <ellipse
            cx="110"
            cy="48"
            rx="50"
            ry="20"
            stroke="rgba(52, 211, 153, 0.55)"
            strokeWidth="0.85"
          />
          <ellipse
            cx="110"
            cy="48"
            rx="76"
            ry="30"
            stroke="rgba(148, 163, 184, 0.25)"
            strokeWidth="0.8"
          />
          <ellipse
            cx="110"
            cy="48"
            rx="98"
            ry="38"
            stroke="rgba(148, 163, 184, 0.16)"
            strokeWidth="0.75"
            strokeDasharray="2 3"
          />
          {/* Sun & planets */}
          <circle cx="110" cy="48" r="12" fill="url(#solCore)" />
          <circle cx="110" cy="48" r="4.8" fill="#fef3c7" />
          <circle cx="137" cy="44" r="1.8" fill="#cbd5e1" />
          <circle
            cx="63"
            cy="42"
            r="2.8"
            fill="#38bdf8"
            className="transition-transform duration-500 group-hover:scale-125"
            style={{ transformOrigin: "63px 42px" }}
          />
          <circle cx="182" cy="57" r="3.4" fill="#fbbf24" />
          <ellipse
            cx="182"
            cy="57"
            rx="6.2"
            ry="2.2"
            transform="rotate(-16 182 57)"
            stroke="rgba(253, 230, 138, 0.65)"
            strokeWidth="0.8"
          />
        </svg>
      );

    case "atmosphere":
      return (
        <svg
          viewBox="0 0 220 96"
          fill="none"
          aria-hidden="true"
          className="h-full w-full"
        >
          <defs>
            <linearGradient id="atmoLimb" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
              <stop offset="48%" stopColor="#38bdf8" stopOpacity="0.32" />
              <stop offset="76%" stopColor="#bae6fd" stopOpacity="0.75" />
              <stop offset="100%" stopColor="#020617" stopOpacity="1" />
            </linearGradient>
          </defs>
          {/* Rayleigh-blue atmospheric envelope layers */}
          <path
            d="M 10 86 Q 110 18 210 86 L 210 96 L 10 96 Z"
            fill="url(#atmoLimb)"
          />
          <path
            d="M 16 74 Q 110 14 204 74"
            stroke="rgba(125, 211, 252, 0.25)"
            strokeWidth="0.85"
            strokeDasharray="3 4"
          />
          <path
            d="M 12 83 Q 110 26 208 83"
            stroke="rgba(186, 230, 253, 0.72)"
            strokeWidth="1.4"
          />
          <path
            d="M 14 91 Q 110 38 206 91"
            stroke="rgba(56, 189, 248, 0.3)"
            strokeWidth="0.9"
          />
          {/* Kármán altitude ticks */}
          <line
            x1="110"
            y1="20"
            x2="110"
            y2="46"
            stroke="rgba(186, 230, 253, 0.45)"
            strokeWidth="0.8"
          />
          <circle cx="110" cy="20" r="2" fill="#7dd3fc" />
          <text
            x="118"
            y="23"
            fill="rgba(186, 230, 253, 0.7)"
            fontSize="7"
            fontFamily="monospace"
          >
            100 KM · KÁRMÁN
          </text>
        </svg>
      );

    case "modern-earth":
      return (
        <svg
          viewBox="0 0 220 96"
          fill="none"
          aria-hidden="true"
          className="h-full w-full"
        >
          {/* Precision latitude/longitude globe reticle */}
          <circle
            cx="110"
            cy="48"
            r="34"
            stroke="rgba(125, 211, 252, 0.42)"
            strokeWidth="1"
          />
          <ellipse
            cx="110"
            cy="48"
            rx="16"
            ry="34"
            stroke="rgba(125, 211, 252, 0.25)"
            strokeWidth="0.8"
          />
          <ellipse
            cx="110"
            cy="48"
            rx="34"
            ry="13"
            stroke="rgba(125, 211, 252, 0.25)"
            strokeWidth="0.8"
          />
          <line
            x1="64"
            y1="48"
            x2="156"
            y2="48"
            stroke="rgba(186, 230, 253, 0.32)"
            strokeWidth="0.8"
          />
          <line
            x1="110"
            y1="8"
            x2="110"
            y2="88"
            stroke="rgba(56, 189, 248, 0.55)"
            strokeWidth="0.9"
          />
          {/* Corner calibration ticks */}
          <path d="M 68 18 L 74 18 M 68 18 L 68 24" stroke="rgba(148, 163, 184, 0.45)" strokeWidth="1" />
          <path d="M 152 18 L 146 18 M 152 18 L 152 24" stroke="rgba(148, 163, 184, 0.45)" strokeWidth="1" />
          <path d="M 68 78 L 74 78 M 68 78 L 68 72" stroke="rgba(148, 163, 184, 0.45)" strokeWidth="1" />
          <path d="M 152 78 L 146 78 M 152 78 L 152 72" stroke="rgba(148, 163, 184, 0.45)" strokeWidth="1" />
          <circle cx="110" cy="48" r="2.6" fill="#38bdf8" />
        </svg>
      );

    case "ancient-earth":
      return (
        <svg
          viewBox="0 0 220 96"
          fill="none"
          aria-hidden="true"
          className="h-full w-full"
        >
          {/* Antique parchment cartography compass rose & engraved frame */}
          <circle
            cx="110"
            cy="48"
            r="32"
            stroke="rgba(232, 200, 134, 0.36)"
            strokeWidth="0.9"
          />
          <circle
            cx="110"
            cy="48"
            r="27"
            stroke="rgba(232, 200, 134, 0.2)"
            strokeWidth="0.7"
            strokeDasharray="2 3"
          />
          {/* 4-point engraved compass star */}
          <path
            d="M 110 14 L 116 42 L 144 48 L 116 54 L 110 82 L 104 54 L 76 48 L 104 42 Z"
            fill="rgba(217, 175, 98, 0.16)"
            stroke="rgba(240, 207, 107, 0.68)"
            strokeWidth="0.95"
          />
          <path
            d="M 88 26 L 132 70 M 132 26 L 88 70"
            stroke="rgba(232, 200, 134, 0.32)"
            strokeWidth="0.75"
          />
          <circle cx="110" cy="48" r="3" fill="#f0cf6b" />
          <text
            x="107"
            y="11"
            fill="rgba(240, 207, 107, 0.72)"
            fontSize="7"
            fontFamily="Georgia, serif"
          >
            N
          </text>
          <path
            d="M 28 48 L 68 48 M 152 48 L 192 48"
            stroke="rgba(232, 200, 134, 0.22)"
            strokeWidth="0.8"
          />
        </svg>
      );

    case "live-sky":
      return (
        <svg
          viewBox="0 0 320 96"
          fill="none"
          aria-hidden="true"
          className="h-full w-full"
        >
          <defs>
            <linearGradient id="skyHorizon" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stopColor="#040814" stopOpacity="0" />
              <stop offset="68%" stopColor="#0f294a" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#34d399" stopOpacity="0.22" />
            </linearGradient>
            <linearGradient id="auroraRibbon" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0" />
              <stop offset="35%" stopColor="#34d399" stopOpacity="0.48" />
              <stop offset="65%" stopColor="#38bdf8" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="320" height="96" fill="url(#skyHorizon)" />
          {/* Subtle aurora wave */}
          <path
            d="M 16 56 Q 82 28 158 46 T 304 38"
            stroke="url(#auroraRibbon)"
            strokeWidth="7"
            strokeLinecap="round"
          />
          {/* Orion-style constellation lines */}
          <path
            d="M 52 24 L 84 30 L 106 46 L 118 48 L 130 50 L 154 34 M 84 30 L 106 46 M 130 50 L 146 68 M 106 46 L 90 66"
            stroke="rgba(186, 230, 253, 0.34)"
            strokeWidth="0.9"
          />
          {/* Secondary constellation */}
          <path
            d="M 206 24 L 232 32 L 254 26 L 274 42 L 260 60"
            stroke="rgba(148, 163, 184, 0.28)"
            strokeWidth="0.85"
          />
          {/* Crisp twinkling stars */}
          <circle cx="52" cy="24" r="2.1" fill="#fde68a" />
          <circle cx="84" cy="30" r="1.6" fill="#e0f2fe" />
          <circle cx="106" cy="46" r="1.7" fill="#ffffff" />
          <circle cx="118" cy="48" r="1.7" fill="#ffffff" />
          <circle cx="130" cy="50" r="1.7" fill="#ffffff" />
          <circle cx="154" cy="34" r="2.2" fill="#7dd3fc" />
          <circle cx="90" cy="66" r="1.5" fill="#bae6fd" />
          <circle cx="146" cy="68" r="1.5" fill="#cbd5e1" />
          <circle cx="206" cy="24" r="1.6" fill="#e0f2fe" />
          <circle cx="232" cy="32" r="1.9" fill="#34d399" />
          <circle cx="254" cy="26" r="1.5" fill="#ffffff" />
          <circle cx="274" cy="42" r="1.8" fill="#bae6fd" />
          <circle cx="260" cy="60" r="1.4" fill="#fde68a" />
          {/* Horizon silhouette + compass ticks */}
          <path
            d="M 0 84 Q 160 74 320 84 L 320 96 L 0 96 Z"
            fill="#03060d"
            stroke="rgba(125, 211, 252, 0.22)"
            strokeWidth="0.9"
          />
          <text x="26" y="92" fill="rgba(148, 163, 184, 0.65)" fontSize="7" fontFamily="monospace">E</text>
          <text x="156" y="90" fill="rgba(186, 230, 253, 0.85)" fontSize="7" fontFamily="monospace">S · ZENITH</text>
          <text x="286" y="92" fill="rgba(148, 163, 184, 0.65)" fontSize="7" fontFamily="monospace">W</text>
        </svg>
      );

    case "prehistoric-earth":
    default:
      return (
        <svg
          viewBox="0 0 220 96"
          fill="none"
          aria-hidden="true"
          className="h-full w-full"
        >
          {/* Deep-time geological strata curves */}
          <path
            d="M 14 76 C 58 66, 98 82, 146 70 C 174 63, 194 69, 208 64"
            stroke="rgba(16, 185, 129, 0.35)"
            strokeWidth="1"
          />
          <path
            d="M 14 66 C 62 56, 102 72, 150 59 C 176 52, 196 58, 208 54"
            stroke="rgba(251, 191, 36, 0.45)"
            strokeWidth="1.05"
          />
          <path
            d="M 14 85 C 64 78, 110 88, 158 79 C 180 75, 196 78, 208 75"
            stroke="rgba(148, 163, 184, 0.26)"
            strokeWidth="0.9"
          />
          {/* Chicxulub K-Pg bolide trajectory arc */}
          <path
            d="M 42 14 Q 106 24 148 59"
            stroke="rgba(251, 146, 60, 0.8)"
            strokeWidth="1.4"
            strokeDasharray="3 3"
          />
          <circle cx="148" cy="59" r="9" fill="rgba(251, 146, 60, 0.18)" />
          <circle cx="148" cy="59" r="3.4" fill="#fb923c" />
          <text
            x="160"
            y="45"
            fill="rgba(253, 186, 116, 0.78)"
            fontSize="7"
            fontFamily="monospace"
          >
            66 Ma · K-Pg
          </text>
        </svg>
      );
  }
}

const POWERS_OF_TEN_MODULES = [
  {
    id: "outer-space",
    title: "Outer Space",
    scale: "10²⁵ m",
    scaleShort: "10²⁵ m",
    to: "/space/outer-space",
    accentBorder: "hover:border-sky-400/50",
    accentGlow: "hover:shadow-[0_0_28px_rgba(56,189,248,0.16)]",
    badgeClass: "border-sky-400/35 bg-sky-500/12 text-sky-200",
    ctaClass: "text-sky-300 group-hover:text-sky-200",
    summary:
      "Cosmic Web, 4 raymarched Kerr/Schwarzschild black holes, and 6,488 confirmed NASA exoplanets.",
  },
  {
    id: "solar-system",
    title: "Solar System",
    scale: "10¹³ m",
    scaleShort: "10¹³ m",
    to: "/space",
    accentBorder: "hover:border-emerald-400/50",
    accentGlow: "hover:shadow-[0_0_28px_rgba(16,185,129,0.16)]",
    badgeClass: "border-emerald-400/35 bg-emerald-500/12 text-emerald-200",
    ctaClass: "text-emerald-300 group-hover:text-emerald-200",
    summary:
      "Live J2000 ephemeris, 1950–2100 Date Scrubber, Kopparapu Green Belt & Vis-Viva mission replays.",
  },
  {
    id: "atmosphere",
    title: "Atmosphere",
    scale: "10⁷ m",
    scaleShort: "10⁷ m",
    to: "/atmosphere/air-quality",
    accentBorder: "hover:border-cyan-400/50",
    accentGlow: "hover:shadow-[0_0_28px_rgba(34,211,238,0.15)]",
    badgeClass: "border-cyan-400/35 bg-cyan-500/12 text-cyan-200",
    ctaClass: "text-cyan-300 group-hover:text-cyan-200",
    summary:
      "Global planetary envelope, live air quality, weather systems, precipitation & orbital boundary.",
  },
  {
    id: "modern-earth",
    title: "Modern Earth",
    scale: "Present",
    scaleShort: "Present",
    to: "/explorer/modern",
    accentBorder: "hover:border-sky-300/50",
    accentGlow: "hover:shadow-[0_0_28px_rgba(125,211,252,0.15)]",
    badgeClass: "border-sky-300/30 bg-sky-400/10 text-sky-100",
    ctaClass: "text-sky-200 group-hover:text-white",
    summary:
      "Global polities across 1500–2026 CE, shipping & flight corridors, modern geography & live context.",
  },
  {
    id: "ancient-earth",
    title: "Ancient Earth",
    scale: "3500 BCE – 500 CE",
    scaleShort: "3500 BCE",
    to: "/explorer/ancient",
    accentBorder: "hover:border-amber-300/50",
    accentGlow: "hover:shadow-[0_0_28px_rgba(245,158,11,0.15)]",
    badgeClass: "border-amber-300/35 bg-amber-500/12 text-amber-200",
    ctaClass: "text-amber-200 group-hover:text-amber-100",
    summary:
      "Engraved antique atlas of bronze-to-classical civilizations, Silk Road corridors, wars & monuments.",
  },
  {
    id: "prehistoric-earth",
    title: "Prehistoric Earth",
    scale: "4.5 Ga – 10 ka",
    scaleShort: "4.5 Ga",
    to: "/explorer/prehistoric",
    accentBorder: "hover:border-orange-400/50",
    accentGlow: "hover:shadow-[0_0_28px_rgba(251,146,60,0.15)]",
    badgeClass: "border-orange-400/35 bg-orange-500/12 text-orange-200",
    ctaClass: "text-orange-300 group-hover:text-orange-200",
    summary:
      "Deep-time paleogeography, continental drift, Chicxulub impact sequence, fossil sites & species browser.",
  },
  {
    id: "live-sky",
    title: "Live Sky",
    scale: "Surface · Live",
    scaleShort: "Live Sky",
    to: "/space/live-sky",
    isWideObservatory: true,
    accentBorder: "hover:border-emerald-400/55",
    accentGlow: "hover:shadow-[0_0_28px_rgba(52,211,153,0.18)]",
    badgeClass: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
    ctaClass: "text-emerald-300 group-hover:text-emerald-100",
    summary:
      "Stand in any city on Earth to observe real-time constellations, planets, twinkling starlight, NOAA aurora ovals & live ISS passes.",
  },
];

const PHYSICS_VERIFICATION_CARDS = [
  {
    id: "vis-viva",
    label: "Orbital Mechanics · Vis-Viva",
    equation: "v = √(μ · (2/r − 1/a))",
    description:
      "Keplerian arc-length integration & Laplace SOI transitions across every spacecraft replay.",
    deepLinkLabel: "Watch Mission Replays",
    deepLinkTo: "/space?focus=mangalyaan&replay=true",
    Icon: Orbit,
    accent: "text-sky-300",
    hoverBorder: "hover:border-sky-400/45",
    eqBg: "border-sky-400/25 bg-sky-500/[0.08] text-sky-100",
    ctaClass: "text-sky-300 hover:text-sky-100",
  },
  {
    id: "relativity",
    label: "General Relativity",
    equation: "Δt₀ = Δt · √(1 − rₛ / r)",
    description:
      "Real-time Schwarzschild gravitational time dilation & raymarched photon-sphere lensing.",
    deepLinkLabel: "Orbit Sagittarius A*",
    deepLinkTo: "/space/outer-space?focus=sagittarius-a",
    Icon: Sigma,
    accent: "text-amber-300",
    hoverBorder: "hover:border-amber-400/45",
    eqBg: "border-amber-400/25 bg-amber-500/[0.08] text-amber-100",
    ctaClass: "text-amber-300 hover:text-amber-100",
  },
  {
    id: "habitable-zone",
    label: "Habitable Zone Physics",
    equation: "0.95 – 1.67 AU · Kopparapu",
    description:
      "Luminosity-scaled conservative & optimistic Green Belts across 4,877 host star systems.",
    deepLinkLabel: "Explore Green Belts",
    deepLinkTo: "/space/outer-space?focus=trappist-1&viewSystem=true&greenBelt=true",
    Icon: Leaf,
    accent: "text-emerald-300",
    hoverBorder: "hover:border-emerald-400/45",
    eqBg: "border-emerald-400/25 bg-emerald-500/[0.08] text-emerald-100",
    ctaClass: "text-emerald-300 hover:text-emerald-100",
  },
  {
    id: "catalogs",
    label: "Primary Scientific Catalogs",
    equation: "NASA · JPL · J2000",
    description:
      "NASA Exoplanet Archive, analytical J2000 ephemeris, spacecraft TLEs & deep-time fossil records.",
    deepLinkLabel: "Open Live Ephemeris",
    deepLinkTo: "/space?ephemeris=true",
    Icon: Database,
    accent: "text-sky-300",
    hoverBorder: "hover:border-sky-400/45",
    eqBg: "border-sky-400/25 bg-sky-500/[0.08] text-sky-100",
    ctaClass: "text-sky-300 hover:text-sky-100",
  },
];

function HomePage() {
  const [telemetry, setTelemetry] = useState(() =>
    computeLiveObservatoryTelemetry(new Date())
  );
  const [hoveredScaleId, setHoveredScaleId] = useState(null);

  // Live Science & Discovery Feed state
  const [feedState, setFeedState] = useState({
    loading: true,
    isLive: false,
    articles: [],
  });
  const [activeCategory, setActiveCategory] = useState("all");
  const [isRefreshingFeed, setIsRefreshingFeed] = useState(false);

  // 1Hz live observatory telemetry clock (UTC, Julian Date, real-time Vis-Viva Earth velocity)
  useEffect(() => {
    const id = window.setInterval(() => {
      setTelemetry(computeLiveObservatoryTelemetry(new Date()));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    fetchScienceDiscoveries({ forceRefresh: false }).then((result) => {
      if (!active) return;
      setFeedState({
        loading: false,
        isLive: result.isLive,
        articles: result.articles || [],
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const handleRefreshFeed = useCallback(async () => {
    setIsRefreshingFeed(true);
    try {
      const result = await fetchScienceDiscoveries({ forceRefresh: true });
      setFeedState({
        loading: false,
        isLive: result.isLive,
        articles: result.articles || [],
      });
    } finally {
      setIsRefreshingFeed(false);
    }
  }, []);

  const categoryCounts = useMemo(() => {
    const counts = { all: feedState.articles.length };
    for (const c of DISCOVERY_CATEGORIES) {
      if (c.id !== "all") counts[c.id] = 0;
    }
    for (const art of feedState.articles) {
      if (counts[art.category] !== undefined) counts[art.category] += 1;
    }
    return counts;
  }, [feedState.articles]);

  const filteredArticles = useMemo(() => {
    if (activeCategory === "all") return feedState.articles;
    return feedState.articles.filter((a) => a.category === activeCategory);
  }, [feedState.articles, activeCategory]);

  const leadStory = filteredArticles[0] || null;
  const secondaryStories = filteredArticles.slice(1, 7);

  return (
    <div className="relative h-full w-full overflow-x-hidden overflow-y-auto bg-[#03060c] text-slate-100">
      {/* Pure Canvas2D 60fps Deep-Space Observatory Backdrop (Zero WebGL Overhead) */}
      <OverviewSpaceBackdrop />

      {/* Main Editorial Observatory Container (Full 100% width — floating overlay sidebar causes zero layout shift) */}
      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 pt-4 pb-20 sm:px-6 lg:px-10">
        {/* === 1. TOP LIVE OBSERVATORY TELEMETRY TICKER === */}
        <header className="pl-28 2xl:pl-0">
          <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 rounded-2xl border border-white/12 bg-[#050811]/88 px-4 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_14px_44px_rgba(0,0,0,0.72)] backdrop-blur-xl">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-[10.5px] tabular-nums">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]" />
                OBSERVATORY LIVE
              </span>
              <span className="hidden h-3 w-px bg-white/15 sm:inline-block" />
              <span className="inline-flex items-center gap-1.5 text-slate-200">
                <Clock size={11} className="text-sky-300" />
                {telemetry.utcStr}
              </span>
              <span className="hidden h-3 w-px bg-white/15 md:inline-block" />
              <span className="text-slate-300">
                <span className="text-slate-500">JD</span> {telemetry.julianDate}
              </span>
              <span className="hidden h-3 w-px bg-white/15 lg:inline-block" />
              <span
                title="Live Earth heliocentric speed via Vis-Viva equation"
                className="text-sky-200"
              >
                <span className="text-slate-400">v⊕</span>{" "}
                <strong className="font-semibold text-white">
                  {telemetry.earthVelKms} km/s
                </strong>{" "}
                <span className="text-slate-400">({telemetry.earthDistAu} AU)</span>
              </span>
            </div>

            <div className="hidden font-mono text-[10px] tracking-[0.12em] text-slate-400 uppercase xl:block">
              7 MODULES · 6,488 EXOPLANETS · 750+ SPACECRAFT · 4.5B YRS EARTH HISTORY
            </div>
          </div>
        </header>

        {/* === 2. CINEMATIC EDITORIAL HERO & LOGARITHMIC SCALE RULER === */}
        <section className="relative flex flex-col gap-6 pt-2 pb-1">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-500/[0.08] px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.18em] text-sky-200 uppercase">
                <Compass size={12} className="text-sky-300" />
                <span>Computational Astrophysics &amp; Earth Observatory</span>
              </div>

              <h1 className="text-4xl font-black tracking-[-0.03em] text-white sm:text-5xl lg:text-6xl">
                PRIME MERIDIAN
              </h1>

              <p className="mt-3.5 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
                A physics-driven observatory spanning the observable universe,
                real-time orbital mechanics, and 4.5 billion years of Earth
                history.
              </p>
            </div>

            {/* Two Clean Primary Observatory Actions */}
            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/space/outer-space"
                className="inline-flex items-center gap-2 rounded-xl border border-sky-400/60 bg-sky-500/20 px-5 py-3 font-mono text-xs font-semibold tracking-[0.14em] text-white uppercase shadow-[0_0_24px_rgba(56,189,248,0.22)] transition-all duration-150 hover:border-sky-300 hover:bg-sky-500/30 hover:shadow-[0_0_32px_rgba(56,189,248,0.38)] active:scale-[0.98]"
              >
                <Sparkles size={14} className="text-sky-200" />
                <span>ENTER OUTER SPACE</span>
                <ArrowRight size={14} />
              </Link>

              <Link
                to="/space"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#070b14]/80 px-5 py-3 font-mono text-xs font-semibold tracking-[0.14em] text-slate-100 uppercase backdrop-blur-xl transition-all duration-150 hover:border-emerald-400/55 hover:bg-emerald-500/15 hover:text-white active:scale-[0.98]"
              >
                <Orbit size={14} className="text-emerald-300" />
                <span>OPEN SOLAR SYSTEM</span>
              </Link>
            </div>
          </div>

          {/* Interactive Logarithmic Scale Ruler (10^25 m -> 10^13 m -> 10^7 m -> Present -> 3500 BCE -> 4.5 Ga) */}
          <div className="rounded-2xl border border-white/10 bg-[#070b14]/75 px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] backdrop-blur-xl">
            <div className="mb-2 flex items-center justify-between gap-2 font-mono text-[9.5px] tracking-[0.16em] text-slate-400 uppercase">
              <span>Powers of Ten · Cosmic Scale to Deep Time</span>
              <span className="hidden text-slate-500 sm:inline">
                10²⁵ m → 10¹³ m → 10⁷ m → 4.5 Ga
              </span>
            </div>
            <div className="relative flex items-center justify-between gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <div className="pointer-events-none absolute top-1/2 right-4 left-4 h-px -translate-y-1/2 bg-gradient-to-r from-sky-400/45 via-emerald-400/35 to-amber-400/45" />
              {POWERS_OF_TEN_MODULES.map((mod) => {
                const isLit = hoveredScaleId === mod.id;
                return (
                  <Link
                    key={mod.id}
                    to={mod.to}
                    onMouseEnter={() => setHoveredScaleId(mod.id)}
                    onMouseLeave={() => setHoveredScaleId(null)}
                    className={`relative z-10 flex shrink-0 items-center gap-2 rounded-full border px-3 py-1 font-mono text-[10px] transition-all duration-150 ${
                      isLit
                        ? "border-sky-300/65 bg-sky-500/20 text-white shadow-[0_0_14px_rgba(56,189,248,0.28)]"
                        : "border-white/12 bg-[#070b14] text-slate-300 hover:border-sky-400/45 hover:text-white"
                    }`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-sky-300" />
                    <span className="font-semibold text-white">{mod.scaleShort}</span>
                    <span className="hidden text-slate-400 md:inline">
                      {mod.title}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        {/* === 3. "POWERS OF TEN" INTERACTIVE 6-MODULE SHOWCASE === */}
        <section aria-labelledby="powers-of-ten-heading" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] font-semibold tracking-[0.18em] text-sky-300 uppercase">
                Six Scales of Observation
              </p>
              <h2
                id="powers-of-ten-heading"
                className="mt-0.5 text-xl font-bold tracking-tight text-white sm:text-2xl"
              >
                Explore Across Space &amp; Deep Time
              </h2>
            </div>
            <p className="font-mono text-[10.5px] text-slate-400">
              Instant transition into 60fps Three.js &amp; CesiumJS engines
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {POWERS_OF_TEN_MODULES.map((mod) =>
              mod.isWideObservatory ? (
                <Link
                  key={mod.id}
                  to={mod.to}
                  onMouseEnter={() => setHoveredScaleId(mod.id)}
                  onMouseLeave={() => setHoveredScaleId(null)}
                  className={`group relative flex flex-col gap-4 overflow-hidden rounded-2xl border border-white/12 bg-[#050811]/88 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_14px_44px_rgba(0,0,0,0.72)] backdrop-blur-xl transition-all duration-150 hover:-translate-y-0.5 sm:col-span-2 lg:col-span-3 lg:flex-row lg:items-center lg:gap-6 ${mod.accentBorder} ${mod.accentGlow}`}
                >
                  <div className="h-24 w-full shrink-0 overflow-hidden rounded-xl border border-white/[0.06] bg-[#04070e]/90 lg:w-72">
                    <ModuleMotif id={mod.id} />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-base font-bold tracking-tight text-white">
                        {mod.title}
                      </h3>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider uppercase ${mod.badgeClass}`}
                      >
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                        <span>{mod.scale}</span>
                      </span>
                    </div>
                    <p className="mt-2 max-w-2xl text-xs leading-relaxed text-slate-300">
                      {mod.summary}
                    </p>
                  </div>
                  <div
                    className={`flex shrink-0 items-center gap-2 font-mono text-[10.5px] font-semibold tracking-wider uppercase transition-colors ${mod.ctaClass}`}
                  >
                    <span>Open Observatory</span>
                    <ArrowUpRight
                      size={14}
                      className="transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    />
                  </div>
                </Link>
              ) : (
                <Link
                  key={mod.id}
                  to={mod.to}
                  onMouseEnter={() => setHoveredScaleId(mod.id)}
                  onMouseLeave={() => setHoveredScaleId(null)}
                  className={`group relative flex flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#050811]/88 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_14px_44px_rgba(0,0,0,0.72)] backdrop-blur-xl transition-all duration-150 hover:-translate-y-0.5 ${mod.accentBorder} ${mod.accentGlow}`}
                >
                  {/* Bespoke Minimalist SVG Visual Centerpiece */}
                  <div className="mb-4 h-24 w-full overflow-hidden rounded-xl border border-white/[0.06] bg-[#04070e]/90">
                    <ModuleMotif id={mod.id} />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold tracking-tight text-white">
                      {mod.title}
                    </h3>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider ${mod.badgeClass}`}
                    >
                      {mod.scale}
                    </span>
                  </div>

                  <p className="mt-2 flex-1 text-xs leading-relaxed text-slate-300">
                    {mod.summary}
                  </p>

                  <div
                    className={`mt-4 flex items-center justify-between border-t border-white/[0.07] pt-3 font-mono text-[10.5px] font-semibold tracking-wider uppercase transition-colors ${mod.ctaClass}`}
                  >
                    <span>Launch Workspace</span>
                    <ArrowUpRight
                      size={14}
                      className="transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    />
                  </div>
                </Link>
              )
            )}
          </div>
        </section>

        {/* === 4. "BUILT ON REAL PHYSICS" — MATHEMATICAL VERIFICATION STRIP === */}
        <section
          aria-labelledby="physics-verification-heading"
          className="flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] font-semibold tracking-[0.18em] text-emerald-300 uppercase">
                Mathematical Rigor
              </p>
              <h2
                id="physics-verification-heading"
                className="mt-0.5 text-xl font-bold tracking-tight text-white sm:text-2xl"
              >
                Built on Real Physics
              </h2>
            </div>
            <p className="font-mono text-[10.5px] text-slate-400">
              Analytical astrophysics computed live — never hand-keyed loops
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PHYSICS_VERIFICATION_CARDS.map((card) => {
              const Icon = card.Icon;
              return (
                <div
                  key={card.id}
                  className={`group flex flex-col justify-between rounded-2xl border border-white/12 bg-[#050811]/88 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_14px_44px_rgba(0,0,0,0.72)] backdrop-blur-xl transition-all duration-150 hover:-translate-y-0.5 ${card.hoverBorder}`}
                >
                  <div>
                    {/* 1. Live 60fps Canvas2D Micro-Simulation Viewport (IntersectionObserver gated) */}
                    <div className="relative mb-3.5 h-[132px] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#03060d]">
                      <PhysicsMicroVisual id={card.id} />
                    </div>

                    {/* 2. Compact Title + Equation Pill */}
                    <div className="mb-2 flex items-center gap-1.5">
                      <Icon size={13} className={`shrink-0 ${card.accent}`} />
                      <h3 className="truncate font-mono text-[9.5px] font-semibold tracking-[0.13em] text-slate-200 uppercase">
                        {card.label}
                      </h3>
                    </div>

                    <div
                      className={`mb-2.5 inline-flex max-w-full items-center rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold tracking-tight tabular-nums ${card.eqBg}`}
                    >
                      <span className="truncate">{card.equation}</span>
                    </div>

                    {/* 3. Concise 1-Sentence Explanation */}
                    <p className="text-[11.5px] leading-relaxed text-slate-400">
                      {card.description}
                    </p>
                  </div>

                  {/* Direct Deep-Link Action */}
                  <div className="mt-3.5 border-t border-white/[0.07] pt-2.5">
                    <Link
                      to={card.deepLinkTo}
                      className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider uppercase transition-colors duration-150 ${card.ctaClass}`}
                    >
                      <span>{card.deepLinkLabel}</span>
                      <ArrowRight
                        size={11}
                        className="transition-transform duration-150 group-hover:translate-x-0.5"
                      />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* === 5. LIVE SCIENCE & DISCOVERY FEED ("LATEST SIGNALS & DISCOVERIES") === */}
        <section
          aria-labelledby="discoveries-heading"
          className="flex flex-col gap-5"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Radio size={12} className="text-sky-300" />
                <p className="font-mono text-[10px] font-semibold tracking-[0.18em] text-sky-300 uppercase">
                  {feedState.isLive
                    ? "Live Telemetry & Science Dispatches"
                    : "Curated Observatory Dispatches"}
                </p>
              </div>
              <h2
                id="discoveries-heading"
                className="mt-0.5 text-xl font-bold tracking-tight text-white sm:text-2xl"
              >
                Latest Signals &amp; Discoveries
              </h2>
            </div>

            <button
              type="button"
              onClick={handleRefreshFeed}
              disabled={isRefreshingFeed}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/12 bg-[#070b14]/82 px-3 py-1.5 font-mono text-[10px] font-semibold tracking-wider text-slate-200 uppercase backdrop-blur-xl transition-colors duration-150 hover:border-sky-400/50 hover:text-white disabled:opacity-50"
            >
              <RefreshCw
                size={11}
                className={isRefreshingFeed ? "animate-spin text-sky-300" : "text-sky-300"}
              />
              <span>{isRefreshingFeed ? "Syncing..." : "Refresh Feed"}</span>
            </button>
          </div>

          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {DISCOVERY_CATEGORIES.map((cat) => {
              const active = activeCategory === cat.id;
              const count = categoryCounts[cat.id] ?? 0;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(cat.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10.5px] font-semibold tracking-wider transition-all duration-150 ${
                    active
                      ? "border-sky-400/55 bg-sky-500/20 text-white shadow-[0_0_14px_rgba(56,189,248,0.2)]"
                      : "border-white/10 bg-[#070b14]/75 text-slate-300 hover:border-white/25 hover:text-white"
                  }`}
                >
                  <span>{cat.label}</span>
                  <span
                    className={`text-[9.5px] tabular-nums ${
                      active ? "text-sky-200" : "text-slate-500"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Editorial Bento Feed: 1 Large Featured Lead Story + 3-Column Secondary Stories */}
          {feedState.loading && !leadStory ? (
            <div className="grid grid-cols-1 gap-5">
              <div className="h-72 animate-pulse rounded-2xl border border-white/10 bg-[#070b14]/75" />
              <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-72 animate-pulse rounded-2xl border border-white/10 bg-[#070b14]/75"
                  />
                ))}
              </div>
            </div>
          ) : (
            <>
              {/* Featured Lead Story Card */}
              {leadStory && (
                <article className="group relative overflow-hidden rounded-2xl border border-white/12 bg-[#050811]/88 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_14px_44px_rgba(0,0,0,0.72)] backdrop-blur-xl transition-all duration-150 hover:border-sky-400/45">
                  <div className="grid grid-cols-1 lg:grid-cols-12">
                    {/* Hero Image with Dark Editorial Scrim */}
                    <div className="relative min-h-[220px] overflow-hidden bg-[#04070e] lg:col-span-7 lg:min-h-[320px]">
                      <img
                        src={leadStory.imageUrl}
                        alt={leadStory.title}
                        loading="eager"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src =
                            leadStory.fallbackImage || "/textures/space/milky_way.jpg";
                        }}
                        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070b14] via-[#070b14]/35 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-[#070b14]/35 lg:to-[#070b14]" />
                      <div className="absolute top-4 left-4 flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-white/20 bg-black/65 px-2.5 py-0.5 font-mono text-[9.5px] font-semibold tracking-[0.14em] text-white uppercase backdrop-blur-md">
                          FEATURED DISPATCH
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 font-mono text-[9.5px] font-semibold tracking-wider uppercase backdrop-blur-md ${
                            (CATEGORY_META[leadStory.category] || CATEGORY_META.missions)
                              .badgeClass
                          }`}
                        >
                          {(CATEGORY_META[leadStory.category] || CATEGORY_META.missions).label}
                        </span>
                      </div>
                    </div>

                    {/* Lead Editorial Copy & Actions */}
                    <div className="flex flex-col justify-between p-6 lg:col-span-5 lg:p-7">
                      <div>
                        <div className="mb-3 flex flex-wrap items-center gap-2 font-mono text-[10px] text-slate-400">
                          <span className="font-semibold text-slate-200">
                            {leadStory.source}
                          </span>
                          <span>·</span>
                          <span className="tabular-nums">
                            {formatRelativePublished(leadStory.publishedAt)}
                          </span>
                        </div>

                        <h3 className="text-xl font-bold leading-snug tracking-tight text-white sm:text-2xl">
                          {leadStory.title}
                        </h3>

                        <p className="mt-3 text-xs leading-relaxed text-slate-300 sm:text-[13px]">
                          {leadStory.summary}
                        </p>
                      </div>

                      <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-white/10 pt-4">
                        <Link
                          to={
                            (CATEGORY_META[leadStory.category] || CATEGORY_META.missions)
                              .deepLinkTo
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/18 px-3.5 py-2 font-mono text-[10.5px] font-semibold tracking-wider text-sky-100 uppercase transition-all duration-150 hover:border-sky-300 hover:bg-sky-500/28 hover:text-white"
                        >
                          <span>
                            {
                              (CATEGORY_META[leadStory.category] || CATEGORY_META.missions)
                                .deepLinkLabel
                            }
                          </span>
                          <ArrowRight size={12} />
                        </Link>

                        <a
                          href={leadStory.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2 font-mono text-[10.5px] font-semibold tracking-wider text-slate-300 uppercase transition-colors duration-150 hover:border-white/25 hover:bg-white/[0.09] hover:text-white"
                        >
                          <span>Read Source</span>
                          <ExternalLink size={11} />
                        </a>
                      </div>
                    </div>
                  </div>
                </article>
              )}

              {/* 3-Column Secondary Story Cards */}
              {secondaryStories.length > 0 && (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {secondaryStories.map((story) => {
                    const meta = CATEGORY_META[story.category] || CATEGORY_META.missions;
                    return (
                      <article
                        key={story.id}
                        className="group flex flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#050811]/88 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_14px_44px_rgba(0,0,0,0.72)] backdrop-blur-xl transition-all duration-150 hover:-translate-y-0.5 hover:border-white/25"
                      >
                        <a
                          href={story.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="relative block aspect-[16/9] w-full overflow-hidden bg-[#04070e]"
                        >
                          <img
                            src={story.imageUrl}
                            alt={story.title}
                            loading="lazy"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src =
                                story.fallbackImage || "/textures/space/milky_way.jpg";
                            }}
                            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                          />
                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070b14]/90 via-transparent to-transparent" />
                          <span
                            className={`absolute top-3 left-3 rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold tracking-wider uppercase backdrop-blur-md ${meta.badgeClass}`}
                          >
                            {meta.shortLabel}
                          </span>
                        </a>

                        <div className="flex flex-1 flex-col justify-between p-4">
                          <div>
                            <div className="mb-2 flex items-center justify-between gap-2 font-mono text-[9.5px] text-slate-400">
                              <span className="truncate font-semibold text-slate-300">
                                {story.source}
                              </span>
                              <span className="shrink-0 tabular-nums">
                                {formatRelativePublished(story.publishedAt)}
                              </span>
                            </div>

                            <a
                              href={story.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="block text-sm font-bold leading-snug text-white transition-colors hover:text-sky-200"
                            >
                              {story.title}
                            </a>

                            {story.summary && (
                              <p className="mt-2 line-clamp-3 text-[11.5px] leading-relaxed text-slate-400">
                                {story.summary}
                              </p>
                            )}
                          </div>

                          <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
                            <Link
                              to={meta.deepLinkTo}
                              className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold tracking-wider text-sky-300 uppercase transition-colors hover:text-white"
                            >
                              <span>{meta.deepLinkLabel}</span>
                              <ArrowRight size={11} />
                            </Link>
                            <a
                              href={story.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Read original article: ${story.title}`}
                              className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
                            >
                              <ExternalLink size={12} />
                            </a>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export default HomePage;
