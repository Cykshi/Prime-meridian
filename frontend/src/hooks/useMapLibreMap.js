import { useEffect, useRef, useState } from "react";
import { Map as MapLibreMap, NavigationControl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

const DEFAULT_STYLE_URL =
  (import.meta.env.VITE_MAPLIBRE_STYLE_URL || "").trim() ||
  "https://demotiles.maplibre.org/style.json";

export function useMapLibreMap(
  containerRef,
  {
    styleUrl = DEFAULT_STYLE_URL,
    center = [78.9629, 22.5937],
    zoom = 3,
    showNavigationControl = true,
    onReady,
    onLocationSelect,
  } = {}
) {
  const mapRef = useRef(null);
  const onReadyRef = useRef(onReady);
  const onLocationSelectRef = useRef(onLocationSelect);
  const initialCenterRef = useRef(center);
  const initialZoomRef = useRef(zoom);
  const [error, setError] = useState(null);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    onLocationSelectRef.current = onLocationSelect;
  }, [onLocationSelect]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let map = null;
    let resizeObserver = null;
    let cancelled = false;

    try {
      map = new MapLibreMap({
        container,
        style: styleUrl,
        center: initialCenterRef.current,
        zoom: initialZoomRef.current,
        attributionControl: true,
      });

      if (showNavigationControl) {
        map.addControl(new NavigationControl(), "bottom-right");
      }
      mapRef.current = map;

      const handleLoad = () => {
        if (onReadyRef.current) {
          onReadyRef.current(map);
        }
      };

      const handleClick = (e) => {
        if (!onLocationSelectRef.current) return;
        const { lat, lng } = e.lngLat;
        onLocationSelectRef.current({ lat, lng });
      };

      map.on("load", handleLoad);
      map.on("click", handleClick);

      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => {
          if (map) {
            map.resize();
          }
        });
        resizeObserver.observe(container);
      }

      return () => {
        cancelled = true;
        if (resizeObserver) {
          resizeObserver.disconnect();
        }
        map.off("load", handleLoad);
        map.off("click", handleClick);
        map.remove();
        mapRef.current = null;
      };
    } catch (err) {
      const message =
        err?.message || "Failed to initialize MapLibre GL 2D map.";
      queueMicrotask(() => {
        if (!cancelled) {
          setError(message);
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [containerRef, styleUrl, showNavigationControl]);

  return { mapRef, error };
}
