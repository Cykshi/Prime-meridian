import { useRef } from "react";
import { useMapLibreMap } from "../../hooks/useMapLibreMap";

function Map2DCanvas({
  styleUrl,
  center,
  zoom,
  showNavigationControl = true,
  onReady,
  onLocationSelect,
  className = "",
}) {
  const containerRef = useRef(null);
  const { error } = useMapLibreMap(containerRef, {
    styleUrl,
    center,
    zoom,
    showNavigationControl,
    onReady,
    onLocationSelect,
  });

  if (error) {
    return (
      <div
        role="alert"
        className={`flex h-full w-full items-center justify-center bg-slate-950 p-6 text-center text-sm text-rose-200 ${className}`}
      >
        <div className="rounded-2xl border border-rose-500/30 bg-rose-950/40 px-5 py-4 backdrop-blur-md">
          <p className="font-semibold">2D Map Unavailable</p>
          <p className="mt-1 text-xs opacity-80">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full overflow-hidden ${className}`}
    />
  );
}

export default Map2DCanvas;
