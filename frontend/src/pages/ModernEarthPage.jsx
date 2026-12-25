import { useState } from "react";
import { Globe2, Layers, Map } from "lucide-react";
import Card from "../components/ui/Card";

function ModernEarthPage() {
  const [viewMode, setViewMode] = useState("globe");

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            Live & Historical Observation
          </p>
          <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
            Modern Earth
          </h1>
        </div>

        <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setViewMode("globe")}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              viewMode === "globe"
                ? "bg-emerald-500 text-slate-950"
                : "text-slate-300 hover:bg-slate-800"
            }`}
          >
            <Globe2 size={15} />
            <span>3D Globe</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("map")}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              viewMode === "map"
                ? "bg-emerald-500 text-slate-950"
                : "text-slate-300 hover:bg-slate-800"
            }`}
          >
            <Map size={15} />
            <span>2D Map</span>
          </button>
        </div>
      </header>

      <Card
        title={
          viewMode === "globe"
            ? "CesiumJS 3D Globe Viewport"
            : "MapLibre GL 2D Map Viewport"
        }
        subtitle="Geospatial canvas container — ready for Step 4 engine mounting"
      >
        <div className="flex h-[420px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-6 text-center">
          <Layers size={32} className="mb-3 text-emerald-400" />
          <p className="text-sm font-semibold text-white">
            {viewMode === "globe"
              ? "3D CesiumJS Globe Canvas Slot"
              : "2D MapLibre GL Map Canvas Slot"}
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-400">
            Will host interactive satellite imagery, NASA GIBS, NASA FIRMS
            thermal anomalies, and ISRO Earth observation overlays.
          </p>
        </div>
      </Card>
    </div>
  );
}

export default ModernEarthPage;
