import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Globe2,
  Mountain,
  Satellite,
  Sparkles,
  Trees,
} from "lucide-react";
import Card from "../components/ui/Card";
import MetricTile from "../components/ui/MetricTile";
import StatusBanner from "../components/ui/StatusBanner";
import { getHealthStatus } from "../services/apiClient";
import { formatUptime } from "../utils/formatters";

const EXPLORATION_MODES = [
  {
    to: "/explorer/modern",
    title: "Modern Earth",
    description:
      "Explore live and historical satellite observations, thermal anomalies, weather, and atmospheric layers.",
    icon: Globe2,
    tag: "3D Globe + 2D Map",
  },
  {
    to: "/explorer/ancient",
    title: "Ancient Earth",
    description:
      "Trace continental drift, tectonic plate evolution, and deep geological epochs across Earth's history.",
    icon: Mountain,
    tag: "Geological Timeline",
  },
  {
    to: "/explorer/prehistoric",
    title: "Prehistoric Earth",
    description:
      "Investigate reconstructed prehistoric coastlines, paleoclimate regimes, and ancient ecosystems.",
    icon: Trees,
    tag: "Paleogeography",
  },
];

function HomePage() {
  const [health, setHealth] = useState({
    loading: true,
    data: null,
    error: null,
  });

  useEffect(() => {
    const controller = new AbortController();

    async function checkApi() {
      try {
        const data = await getHealthStatus(controller.signal);
        setHealth({ loading: false, data, error: null });
      } catch (err) {
        if (err.name === "AbortError") return;
        setHealth({
          loading: false,
          data: null,
          error: err.message || "Backend API unreachable",
        });
      }
    }

    checkApi();
    return () => controller.abort();
  }, []);

  return (
    <div className="h-full w-full overflow-y-auto px-4 py-16 sm:px-8 lg:py-8 lg:pr-8 lg:pl-84">
      <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
          Student Earth Observation Platform
        </p>
        <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
          Welcome to Prime Meridian
        </h1>
        <p className="max-w-2xl text-sm text-slate-400">
          Explore Earth across time and scale — from live NASA and ISRO
          satellite observations to continental evolution and prehistoric
          ecosystems.
        </p>
      </header>

      {health.loading && (
        <StatusBanner
          variant="info"
          title="Checking backend service..."
          message="Connecting to Prime Meridian API health endpoint."
        />
      )}

      {!health.loading && health.data && (
        <StatusBanner
          variant="success"
          title="Backend API Connected"
          message={`Service "${health.data.service}" is healthy (uptime: ${formatUptime(health.data.uptime)}).`}
        />
      )}

      {!health.loading && health.error && (
        <StatusBanner
          variant="error"
          title="Backend API Offline"
          message={`${health.error}. Start the backend server on port 5000 or configure VITE_API_BASE_URL.`}
        />
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {EXPLORATION_MODES.map((mode) => {
          const Icon = mode.icon;
          return (
            <Link
              key={mode.to}
              to={mode.to}
              className="group flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/75 p-5 transition-all hover:border-emerald-500/50 hover:bg-slate-900"
            >
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400">
                    <Icon size={22} />
                  </div>
                  <span className="rounded-full border border-slate-700 bg-slate-950/70 px-2.5 py-1 text-[11px] font-medium text-slate-300">
                    {mode.tag}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-white">{mode.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">
                  {mode.description}
                </p>
              </div>

              <div className="mt-5 flex items-center gap-1.5 text-sm font-semibold text-emerald-400 group-hover:translate-x-0.5 transition-transform">
                <span>Open workspace</span>
                <ArrowRight size={16} />
              </div>
            </Link>
          );
        })}
      </div>

      <Card
        title="Platform Architecture Status"
        subtitle="Phase 1 foundation modules prepared for upcoming scientific & AI integrations"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <MetricTile
            icon={Satellite}
            label="Geospatial Engines"
            value="CesiumJS + MapLibre"
            hint="Ready for 3D globe & 2D map views"
          />
          <MetricTile
            icon={Activity}
            label="Scientific Pipelines"
            value="NASA • FIRMS • ISRO"
            hint="Server-side proxy architecture ready"
          />
          <MetricTile
            icon={Sparkles}
            label="AI Educational Tutor"
            value="Groq Llama 3.3 70B"
            hint="Planned server-side AI endpoint"
          />
        </div>
      </Card>
      </div>
    </div>
  );
}

export default HomePage;
