import { useEffect, useRef, useState } from "react";
import {
  Cartesian3,
  Cartographic,
  EllipsoidTerrainProvider,
  ImageryLayer,
  Ion,
  Math as CesiumMath,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
  UrlTemplateImageryProvider,
  Viewer,
} from "cesium";
import "cesium/Build/Cesium/Widgets/widgets.css";

const CESIUM_ION_TOKEN = (import.meta.env.VITE_CESIUM_ION_TOKEN || "").trim();

const ESRI_WORLD_IMAGERY_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const ESRI_ATTRIBUTION =
  "Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community";

export function useCesiumViewer(
  containerRef,
  { onReady, onLocationSelect } = {}
) {
  const viewerRef = useRef(null);
  const onReadyRef = useRef(onReady);
  const onLocationSelectRef = useRef(onLocationSelect);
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

    let viewer = null;
    let handler = null;
    let resizeObserver = null;
    let cancelled = false;

    try {
      const hasIonToken = Boolean(CESIUM_ION_TOKEN);
      if (hasIonToken) {
        Ion.defaultAccessToken = CESIUM_ION_TOKEN;
      }

      const viewerOptions = {
        animation: false,
        timeline: false,
        geocoder: false,
        homeButton: false,
        fullscreenButton: false,
        sceneModePicker: false,
        baseLayerPicker: false,
        navigationHelpButton: false,
        selectionIndicator: false,
        infoBox: false,
        shouldAnimate: false,
      };

      // High-contrast tokenless satellite basemap when no Cesium Ion token is set
      if (!hasIonToken) {
        const esriProvider = new UrlTemplateImageryProvider({
          url: ESRI_WORLD_IMAGERY_URL,
          maximumLevel: 18,
          credit: ESRI_ATTRIBUTION,
        });
        viewerOptions.baseLayer = new ImageryLayer(esriProvider);
        viewerOptions.terrainProvider = new EllipsoidTerrainProvider();
      }

      viewer = new Viewer(container, viewerOptions);
      viewerRef.current = viewer;

      // Frame Earth in the viewport immediately
      viewer.camera.setView({
        destination: Cartesian3.fromDegrees(78.96, 20.59, 18000000),
      });

      // Hide only the Cesium Ion logo credit when Ion is not configured,
      // while keeping the Esri imagery text attribution visible
      if (!hasIonToken && viewer.cesiumWidget?.creditContainer) {
        const logoEl = viewer.cesiumWidget.creditContainer.querySelector(
          ".cesium-credit-logoContainer"
        );
        if (logoEl) {
          logoEl.style.display = "none";
        }
      }

      // Click handler to report selected lat/lng
      handler = new ScreenSpaceEventHandler(viewer.scene.canvas);
      handler.setInputAction((movement) => {
        if (!onLocationSelectRef.current || viewer.isDestroyed()) return;
        const cartesian = viewer.camera.pickEllipsoid(
          movement.position,
          viewer.scene.globe.ellipsoid
        );
        if (!cartesian) return;

        const cartographic = Cartographic.fromCartesian(cartesian);
        const lat = CesiumMath.toDegrees(cartographic.latitude);
        const lng = CesiumMath.toDegrees(cartographic.longitude);
        onLocationSelectRef.current({ lat, lng });
      }, ScreenSpaceEventType.LEFT_CLICK);

      // Keep WebGL viewport synced with container size
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => {
          if (viewer && !viewer.isDestroyed()) {
            viewer.resize();
          }
        });
        resizeObserver.observe(container);
      }

      if (onReadyRef.current) {
        onReadyRef.current(viewer);
      }
    } catch (err) {
      const message = err?.message || "Failed to initialize CesiumJS 3D globe.";
      queueMicrotask(() => {
        if (!cancelled) {
          setError(message);
        }
      });
    }

    return () => {
      cancelled = true;
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      if (handler && !handler.isDestroyed()) {
        handler.destroy();
      }
      if (viewer && !viewer.isDestroyed()) {
        viewer.destroy();
      }
      viewerRef.current = null;
    };
  }, [containerRef]);

  return { viewerRef, error };
}
