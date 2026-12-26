import { useCallback, useRef, useState } from "react";
import { Cartesian3 } from "cesium";
import { Globe2, Map, MapPin, Minus, Plus, RotateCcw } from "lucide-react";
import GlobeCanvas from "../features/globe/GlobeCanvas";
import Map2DCanvas from "../features/map2d/Map2DCanvas";
import { formatCoordinates } from "../utils/coordinates";

const DEFAULT_VIEW = {
  lng: 78.96,
  lat: 20.59,
  globeAltitude: 18000000,
  mapZoom: 2,
};

function ModernEarthPage() {
  const [viewMode, setViewMode] = useState("globe");
  const [selectedCoords, setSelectedCoords] = useState(null);

  const globeViewerRef = useRef(null);
  const map2dRef = useRef(null);

  const handleLocationSelect = useCallback((coords) => {
    setSelectedCoords(coords);
  }, []);

  const handleGlobeReady = useCallback((viewer) => {
    globeViewerRef.current = viewer;
  }, []);

  const handleMapReady = useCallback((map) => {
    map2dRef.current = map;
  }, []);

  const handleSwitchMode = useCallback((nextMode) => {
    if (nextMode === "globe") {
      map2dRef.current = null;
    } else {
      globeViewerRef.current = null;
    }
    setViewMode(nextMode);
  }, []);

  const handleZoomIn = useCallback(() => {
    if (viewMode === "globe") {
      const viewer = globeViewerRef.current;
      if (!viewer || viewer.isDestroyed()) return;
      const height = viewer.camera.positionCartographic.height;
      viewer.camera.zoomIn(height * 0.4);
      return;
    }
    const map = map2dRef.current;
    if (map) {
      map.zoomIn();
    }
  }, [viewMode]);

  const handleZoomOut = useCallback(() => {
    if (viewMode === "globe") {
      const viewer = globeViewerRef.current;
      if (!viewer || viewer.isDestroyed()) return;
      const height = viewer.camera.positionCartographic.height;
      viewer.camera.zoomOut(height * 0.4);
      return;
    }
    const map = map2dRef.current;
    if (map) {
      map.zoomOut();
    }
  }, [viewMode]);

  const handleResetView = useCallback(() => {
    if (viewMode === "globe") {
      const viewer = globeViewerRef.current;
      if (!viewer || viewer.isDestroyed()) return;
      viewer.camera.flyTo({
        destination: Cartesian3.fromDegrees(
          DEFAULT_VIEW.lng,
          DEFAULT_VIEW.lat,
          DEFAULT_VIEW.globeAltitude
        ),
        duration: 1.2,
      });
      return;
    }
    const map = map2dRef.current;
    if (map) {
      map.flyTo({
        center: [DEFAULT_VIEW.lng, DEFAULT_VIEW.lat],
        zoom: DEFAULT_VIEW.mapZoom,
        duration: 900,
      });
    }
  }, [viewMode]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Full-bleed geospatial canvas */}
      {viewMode === "globe" ? (
        <GlobeCanvas
          onReady={handleGlobeReady}
          onLocationSelect={handleLocationSelect}
        />
      ) : (
        <Map2DCanvas
          showNavigationControl={false}
          onReady={handleMapReady}
          onLocationSelect={handleLocationSelect}
        />
      )}

      {/* Floating top-right 3D/2D switcher + Zoom/Reset controls */}
      <div className="pointer-events-none fixed top-4 right-4 z-20 flex flex-col items-end gap-2">
        <div className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-white/10 bg-slate-950/65 p-1 shadow-2xl backdrop-blur-md">
          <button
            type="button"
            onClick={() => handleSwitchMode("globe")}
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
            onClick={() => handleSwitchMode("map")}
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

        {/* Compact Zoom In / Zoom Out / Reset View stack */}
        <div
          aria-label="Map zoom and view controls"
          className="pointer-events-auto flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-950/65 p-1 shadow-2xl backdrop-blur-md"
        >
          <button
            type="button"
            onClick={handleZoomIn}
            title="Zoom in"
            aria-label="Zoom in"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-200 transition-colors hover:bg-white/10 hover:text-white active:bg-emerald-500/20"
          >
            <Plus size={16} />
          </button>
          <div className="mx-1.5 h-px bg-white/10" />
          <button
            type="button"
            onClick={handleZoomOut}
            title="Zoom out"
            aria-label="Zoom out"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-200 transition-colors hover:bg-white/10 hover:text-white active:bg-emerald-500/20"
          >
            <Minus size={16} />
          </button>
          <div className="mx-1.5 h-px bg-white/10" />
          <button
            type="button"
            onClick={handleResetView}
            title="Reset view"
            aria-label="Reset view"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-200 transition-colors hover:bg-white/10 hover:text-emerald-400 active:bg-emerald-500/20"
          >
            <RotateCcw size={15} />
          </button>
        </div>
      </div>

      {/* Floating bottom-right coordinate readout pill */}
      {selectedCoords && (
        <div className="pointer-events-none fixed right-4 bottom-8 z-20">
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
