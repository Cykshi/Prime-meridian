import { useRef } from "react";
import { useCesiumViewer } from "../../hooks/useCesiumViewer";

function GlobeCanvas({
  globeStyle = "satellite",
  defaultAltitude = 18000000,
  prehistoricMapUrl = null,
  prehistoricBlend = null,
  paleoCoastlinesGeoJson = null,
  showPolarAxis = false,
  showNightLights = false,
  chicxulubImpactKey = null,
  onChicxulubStageChange,
  onChicxulubAsteroidScreenPos,
  onChicxulubComplete,
  isAutoRotating = true,
  isPlaying = false,
  markers,
  orbitPath,
  ancientBordersUrl = null,
  ancientActiveCivs = null,
  ancientAllCivs = null,
  selectedTerritoryId = null,
  onTerritorySelect,
  onBordersMatchedIds,
  ancientTradeRoutes = null,
  selectedTradeRouteId = null,
  onTradeRouteSelect,
  modernBordersUrl = null,
  modernActiveNations = null,
  modernAllNations = null,
  selectedModernNationId = null,
  onModernTerritorySelect,
  modernRoutes = null,
  selectedModernRouteId = null,
  onModernRouteSelect,
  selectedMarkerId,
  flyToTarget,
  imageryOverlay,
  onReady,
  onLocationSelect,
  onMarkerSelect,
  className = "",
}) {
  const containerRef = useRef(null);
  const { error } = useCesiumViewer(containerRef, {
    globeStyle,
    defaultAltitude,
    prehistoricMapUrl,
    prehistoricBlend,
    paleoCoastlinesGeoJson,
    showPolarAxis,
    showNightLights,
    chicxulubImpactKey,
    onChicxulubStageChange,
    onChicxulubAsteroidScreenPos,
    onChicxulubComplete,
    isAutoRotating,
    isPlaying,
    markers,
    orbitPath,
    ancientBordersUrl,
    ancientActiveCivs,
    ancientAllCivs,
    selectedTerritoryId,
    onTerritorySelect,
    onBordersMatchedIds,
    ancientTradeRoutes,
    selectedTradeRouteId,
    onTradeRouteSelect,
    modernBordersUrl,
    modernActiveNations,
    modernAllNations,
    selectedModernNationId,
    onModernTerritorySelect,
    modernRoutes,
    selectedModernRouteId,
    onModernRouteSelect,
    selectedMarkerId,
    flyToTarget,
    imageryOverlay,
    onReady,
    onLocationSelect,
    onMarkerSelect,
  });

  if (error) {
    return (
      <div
        role="alert"
        className={`flex h-full w-full items-center justify-center bg-slate-950 p-6 text-center text-sm text-rose-200 ${className}`}
      >
        <div className="rounded-2xl border border-rose-500/30 bg-rose-950/40 px-5 py-4 backdrop-blur-md">
          <p className="font-semibold">3D Globe Unavailable</p>
          <p className="mt-1 text-xs opacity-80">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full touch-none overflow-hidden ${className}`}
    />
  );
}

export default GlobeCanvas;
