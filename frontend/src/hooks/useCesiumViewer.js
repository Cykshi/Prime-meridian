import { useEffect, useRef, useState } from "react";
import {
  CameraEventType,
  Cartesian3,
  Cartographic,
  Color,
  EllipsoidTerrainProvider,
  HeightReference,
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

function getMarkerStyle(marker, isSelected) {
  if (marker.category === "volcanoes") {
    return {
      color: isSelected
        ? Color.fromCssColorString("#ef4444")
        : Color.fromCssColorString("#f97316"),
      pixelSize: isSelected ? 15 : 10,
      outlineColor: Color.WHITE,
      outlineWidth: isSelected ? 2.5 : 1.5,
    };
  }

  if (marker.category === "wildfires") {
    return {
      color: isSelected
        ? Color.fromCssColorString("#fb923c")
        : Color.fromCssColorString("#ff4500"),
      pixelSize: isSelected ? 14 : 9,
      outlineColor: Color.WHITE,
      outlineWidth: isSelected ? 2.5 : 1.5,
    };
  }

  if (marker.category === "storms") {
    const isFlood = marker.subCategory === "Floods";
    const fillHex = isSelected
      ? "#0ea5e9"
      : isFlood
        ? "#14b8a6" // teal-500 for floods
        : "#38bdf8"; // sky-400 for severe storms
    return {
      color: Color.fromCssColorString(fillHex),
      pixelSize: isSelected ? 15 : 10,
      outlineColor: Color.WHITE,
      outlineWidth: isSelected ? 2.5 : 1.5,
    };
  }

  // Earthquakes: amber/yellow scaled by magnitude
  const mag = typeof marker.magnitude === "number" ? marker.magnitude : 4.5;
  const baseSize = Math.max(7, Math.min(20, (mag - 3) * 3.8));
  let fillHex = "#facc15"; // yellow-400
  if (mag >= 6.0) {
    fillHex = "#ef4444"; // red-500 for strong quakes
  } else if (mag >= 5.0) {
    fillHex = "#f59e0b"; // amber-500
  }

  return {
    color: Color.fromCssColorString(fillHex),
    pixelSize: isSelected ? baseSize + 4 : baseSize,
    outlineColor: Color.WHITE,
    outlineWidth: isSelected ? 2.5 : 1.5,
  };
}

export function useCesiumViewer(
  containerRef,
  {
    markers = [],
    selectedMarkerId = null,
    flyToTarget = null,
    onReady,
    onLocationSelect,
    onMarkerSelect,
  } = {}
) {
  const viewerRef = useRef(null);
  const markerMapRef = useRef(new Map());
  const onReadyRef = useRef(onReady);
  const onLocationSelectRef = useRef(onLocationSelect);
  const onMarkerSelectRef = useRef(onMarkerSelect);
  const [error, setError] = useState(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    onLocationSelectRef.current = onLocationSelect;
  }, [onLocationSelect]);

  useEffect(() => {
    onMarkerSelectRef.current = onMarkerSelect;
  }, [onMarkerSelect]);

  // Initialize Cesium Viewer once per mount
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const markerMap = markerMapRef.current;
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

      // Configure camera zoom (wheel, pinch) and hide far-side markers behind Earth
      const cameraController = viewer.scene.screenSpaceCameraController;
      cameraController.enableZoom = true;
      cameraController.zoomEventTypes = [
        CameraEventType.WHEEL,
        CameraEventType.PINCH,
        CameraEventType.RIGHT_DRAG,
      ];
      cameraController.minimumZoomDistance = 1500;
      cameraController.maximumZoomDistance = 40000000;
      viewer.scene.globe.depthTestAgainstTerrain = true;

      // Frame Earth in the viewport immediately
      viewer.camera.setView({
        destination: Cartesian3.fromDegrees(78.96, 20.59, 18000000),
      });

      if (!hasIonToken && viewer.cesiumWidget?.creditContainer) {
        const logoEl = viewer.cesiumWidget.creditContainer.querySelector(
          ".cesium-credit-logoContainer"
        );
        if (logoEl) {
          logoEl.style.display = "none";
        }
      }

      // Click handler: check marker pick first, otherwise report globe coordinates
      handler = new ScreenSpaceEventHandler(viewer.scene.canvas);
      handler.setInputAction((movement) => {
        if (viewer.isDestroyed()) return;

        const picked = viewer.scene.pick(movement.position);
        const pickedId = picked?.id?.id;
        if (pickedId && markerMapRef.current.has(pickedId)) {
          if (onMarkerSelectRef.current) {
            onMarkerSelectRef.current(markerMapRef.current.get(pickedId));
          }
          return;
        }

        if (!onLocationSelectRef.current) return;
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

      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => {
          if (viewer && !viewer.isDestroyed()) {
            viewer.resize();
          }
        });
        resizeObserver.observe(container);
      }

      const handleWheel = (event) => {
        if (!viewer || viewer.isDestroyed()) return;
        event.preventDefault();
        event.stopPropagation();

        const delta = event.deltaY;
        if (!delta) return;

        const height = viewer.camera.positionCartographic.height;
        // Trackpad pinch on Windows/Chrome sets ctrlKey=true with smaller deltaY values
        const sensitivity = event.ctrlKey ? 0.015 : 0.0022;
        const clampedFactor = Math.min(Math.abs(delta) * sensitivity, 0.35);
        const zoomAmount = Math.max(height * clampedFactor, 250);

        if (delta < 0) {
          viewer.camera.zoomIn(zoomAmount);
        } else {
          viewer.camera.zoomOut(zoomAmount);
        }
      };

      container.addEventListener("wheel", handleWheel, {
        passive: false,
        capture: true,
      });

      const handleKeyDown = (event) => {
        if (!viewer || viewer.isDestroyed()) return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;

        const target = event.target;
        const tagName = target?.tagName?.toUpperCase();
        if (
          tagName === "INPUT" ||
          tagName === "TEXTAREA" ||
          tagName === "SELECT" ||
          target?.isContentEditable
        ) {
          return;
        }

        const { key, code } = event;
        if (key === "+" || key === "=" || code === "NumpadAdd") {
          event.preventDefault();
          const height = viewer.camera.positionCartographic.height;
          viewer.camera.zoomIn(height * 0.35);
        } else if (key === "-" || key === "_" || code === "NumpadSubtract") {
          event.preventDefault();
          const height = viewer.camera.positionCartographic.height;
          viewer.camera.zoomOut(height * 0.35);
        } else if (key === "0" || key === "r" || key === "R") {
          event.preventDefault();
          viewer.camera.flyTo({
            destination: Cartesian3.fromDegrees(78.96, 20.59, 18000000),
            duration: 1.2,
          });
        }
      };

      window.addEventListener("keydown", handleKeyDown);

      queueMicrotask(() => {
        if (!cancelled) {
          setIsReady(true);
        }
      });

      if (onReadyRef.current) {
        onReadyRef.current(viewer);
      }

      return () => {
        cancelled = true;
        setIsReady(false);
        container.removeEventListener("wheel", handleWheel, { capture: true });
        window.removeEventListener("keydown", handleKeyDown);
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
        markerMap.clear();
      };
    } catch (err) {
      const message = err?.message || "Failed to initialize CesiumJS 3D globe.";
      queueMicrotask(() => {
        if (!cancelled) {
          setError(message);
        }
      });

      return () => {
        cancelled = true;
        setIsReady(false);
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
        markerMap.clear();
      };
    }
  }, [containerRef]);

  // Sync point markers onto Cesium entities
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return;

    viewer.entities.removeAll();
    markerMapRef.current.clear();

    if (!Array.isArray(markers) || markers.length === 0) return;

    for (const marker of markers) {
      if (typeof marker.lat !== "number" || typeof marker.lng !== "number") {
        continue;
      }
      const isSelected = marker.id === selectedMarkerId;
      const style = getMarkerStyle(marker, isSelected);

      viewer.entities.add({
        id: marker.id,
        name: marker.title || "Hazard Event",
        position: Cartesian3.fromDegrees(marker.lng, marker.lat, 1000),
        point: {
          pixelSize: style.pixelSize,
          color: style.color,
          outlineColor: style.outlineColor,
          outlineWidth: style.outlineWidth,
          heightReference: HeightReference.CLAMP_TO_GROUND,
          disableDepthTestDistance: 0,
        },
      });
      markerMapRef.current.set(marker.id, marker);
    }
  }, [isReady, markers, selectedMarkerId]);

  // Fly camera to requested target
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed() || !flyToTarget) return;

    const { lat, lng, altitude = 1500000 } = flyToTarget;
    if (typeof lat !== "number" || typeof lng !== "number") return;

    viewer.camera.flyTo({
      destination: Cartesian3.fromDegrees(lng, lat, altitude),
      duration: 1.5,
    });
  }, [isReady, flyToTarget]);

  return { viewerRef, error };
}
