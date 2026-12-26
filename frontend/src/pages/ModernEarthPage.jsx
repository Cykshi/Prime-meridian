import { useCallback, useState } from "react";
import { Globe2, Map, MapPin } from "lucide-react";
import GlobeCanvas from "../features/globe/GlobeCanvas";
import Map2DCanvas from "../features/map2d/Map2DCanvas";
import { formatCoordinates } from "../utils/coordinates";

function ModernEarthPage() {
  const [viewMode, setViewMode] = useState("globe");
  const [selectedCoords, setSelectedCoords] = useState(null);

  const handleLocationSelect = useCallback((coords) => {
    setSelectedCoords(coords);
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Full-bleed geospatial canvas */}
      {viewMode === "globe" ? (
        <GlobeCanvas onLocationSelect={handleLocationSelect} />
      ) : (
        <Map2DCanvas onLocationSelect={handleLocationSelect} />
      )}

      {/* Floating top-right 3D / 2D switcher */}
      <div className="pointer-events-none fixed top-4 right-4 z-20">
        <div className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-white/10 bg-slate-950/65 p-1 shadow-2xl backdrop-blur-md">
          <button
            type="button"
            onClick={() => setViewMode("globe")}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              viewMode === "globe"
                ? "bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20"
                : "text-slate-200 hover:bg-white/10"
            }`}
          >
            <Globe2 size={14} />
            <span>3D Globe</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("map")}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              viewMode === "map"
                ? "bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20"
                : "text-slate-200 hover:bg-white/10"
            }`}
          >
            <Map size={14} />
            <span>2D Map</span>
          </button>
        </div>
      </div>

      {/* Floating bottom-right coordinate readout pill */}
      {selectedCoords && (
        <div className="pointer-events-none fixed right-14 bottom-8 z-20">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/70 px-3.5 py-2 text-xs font-medium text-slate-100 shadow-2xl backdrop-blur-md">
            <MapPin size={14} className="shrink-0 text-emerald-400" />
            <span className="tabular-nums">
              {formatCoordinates(selectedCoords.lat, selectedCoords.lng)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export default ModernEarthPage;
