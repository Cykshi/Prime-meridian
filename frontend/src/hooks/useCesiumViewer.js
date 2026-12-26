import { useEffect, useRef, useState } from "react";
import {
  ArcType,
  CameraEventType,
  Cartesian3,
  Cartographic,
  Color,
  CustomDataSource,
  EllipsoidTerrainProvider,
  GridImageryProvider,
  HeightReference,
  ImageryLayer,
  Ion,
  Math as CesiumMath,
  Rectangle,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
  SingleTileImageryProvider,
  UrlTemplateImageryProvider,
  Viewer,
} from "cesium";
import "cesium/Build/Cesium/Widgets/widgets.css";

const CESIUM_ION_TOKEN = (import.meta.env.VITE_CESIUM_ION_TOKEN || "").trim();

const ESRI_WORLD_IMAGERY_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const ESRI_ATTRIBUTION =
  "Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community";
const WORLD_COUNTRIES_GEOJSON_URL =
  "https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json";

let cachedWorldBordersPromise = null;

function fetchWorldBordersGeoJson() {
  if (!cachedWorldBordersPromise) {
    cachedWorldBordersPromise = fetch(WORLD_COUNTRIES_GEOJSON_URL)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to fetch world borders: HTTP ${res.status}`);
        }
        return res.json();
      })
      .catch((err) => {
        console.error("[Prime Meridian] World borders GeoJSON load error:", err);
        cachedWorldBordersPromise = null;
        return null;
      });
  }
  return cachedWorldBordersPromise;
}

function buildBordersDataSource(geojson) {
  const dataSource = new CustomDataSource("world-borders");
  const borderMaterial = Color.WHITE.withAlpha(0.75);
  const BORDER_HEIGHT_M = 15000;

  const addRing = (ring) => {
    if (!Array.isArray(ring) || ring.length < 2) return;
    const flatCoords = [];
    for (const coord of ring) {
      if (
        Array.isArray(coord) &&
        typeof coord[0] === "number" &&
        typeof coord[1] === "number"
      ) {
        flatCoords.push(coord[0], coord[1], BORDER_HEIGHT_M);
      }
    }
    if (flatCoords.length < 6) return;

    dataSource.entities.add({
      polyline: {
        positions: Cartesian3.fromDegreesArrayHeights(flatCoords),
        width: 1.2,
        material: borderMaterial,
        arcType: ArcType.GEODESIC,
        clampToGround: false,
      },
    });
  };

  const features = Array.isArray(geojson?.features) ? geojson.features : [];
  for (const feature of features) {
    const geom = feature?.geometry;
    if (!geom) continue;
    if (geom.type === "Polygon" && Array.isArray(geom.coordinates)) {
      for (const ring of geom.coordinates) {
        addRing(ring);
      }
    } else if (geom.type === "MultiPolygon" && Array.isArray(geom.coordinates)) {
      for (const polygon of geom.coordinates) {
        if (!Array.isArray(polygon)) continue;
        for (const ring of polygon) {
          addRing(ring);
        }
      }
    }
  }

  return dataSource;
}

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

  if (marker.category === "weather") {
    const temp = typeof marker.tempC === "number" ? marker.tempC : 15;
    let fillHex = "#f3e6c9"; // pale cream (~15°C)
    if (temp < 0) {
      fillHex = "#0b3c8a"; // deep icy blue
    } else if (temp < 10) {
      fillHex = "#3b82c4"; // cool blue
    } else if (temp >= 34) {
      fillHex = "#9e1212"; // deep crimson
    } else if (temp >= 22) {
      fillHex = "#e86f24"; // vivid orange
    }
    return {
      color: Color.fromCssColorString(fillHex),
      pixelSize: isSelected ? 8 : 4.5,
      outlineColor: Color.WHITE,
      outlineWidth: isSelected ? 1.5 : 1,
    };
  }

  if (marker.category === "air-quality") {
    const aqi = typeof marker.aqi === "number" ? marker.aqi : 0;
    let fillHex = "#5b2c83"; // violet-purple
    if (aqi >= 180) {
      fillHex = "#f6d04d"; // luminous yellow
    } else if (aqi >= 130) {
      fillHex = "#ec6b36"; // bright orange
    } else if (aqi >= 80) {
      fillHex = "#b82e5a"; // magenta-crimson
    } else if (aqi < 30) {
      fillHex = "#3b3554"; // subtle slate-violet
    }
    return {
      color: Color.fromCssColorString(fillHex),
      pixelSize: isSelected ? 8 : 4.5,
      outlineColor: Color.WHITE,
      outlineWidth: isSelected ? 1.5 : 1,
    };
  }

  if (marker.category === "precipitation") {
    const precip =
      typeof marker.precipitationMm === "number" ? marker.precipitationMm : 0;
    let fillHex = "#64748b"; // slate (0 mm)
    if (precip >= 5) {
      fillHex = "#6366f1"; // indigo (5+ mm)
    } else if (precip >= 1) {
      fillHex = "#3b82f6"; // blue (1–5 mm)
    } else if (precip > 0) {
      fillHex = "#38bdf8"; // sky (> 0–1 mm)
    }
    return {
      color: Color.fromCssColorString(fillHex),
      pixelSize: isSelected ? 8 : 4.5,
      outlineColor: Color.WHITE,
      outlineWidth: isSelected ? 1.5 : 1,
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
    globeStyle = "satellite",
    markers = [],
    selectedMarkerId = null,
    flyToTarget = null,
    imageryOverlay = null,
    onReady,
    onLocationSelect,
    onMarkerSelect,
  } = {}
) {
  const viewerRef = useRef(null);
  const markerMapRef = useRef(new Map());
  const baseLayerRef = useRef(null);
  const graticuleLayerRef = useRef(null);
  const bordersDataSourceRef = useRef(null);
  const overlayLayerRef = useRef(null);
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
      baseLayerRef.current =
        viewer.imageryLayers.length > 0 ? viewer.imageryLayers.get(0) : null;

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

  // Switch between Esri satellite and minimal-dark wireframe globe style
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    let cancelled = false;

    const cleanupMinimalDark = () => {
      if (graticuleLayerRef.current && !viewer.isDestroyed()) {
        viewer.imageryLayers.remove(graticuleLayerRef.current, true);
      }
      graticuleLayerRef.current = null;

      if (bordersDataSourceRef.current && !viewer.isDestroyed()) {
        viewer.dataSources.remove(bordersDataSourceRef.current, true);
      }
      bordersDataSourceRef.current = null;
    };

    if (globeStyle === "minimal-dark") {
      if (baseLayerRef.current) {
        baseLayerRef.current.show = false;
      }

      viewer.scene.globe.baseColor = Color.fromCssColorString("#060c18");
      viewer.scene.backgroundColor = Color.BLACK;
      viewer.scene.globe.showGroundAtmosphere = false;

      // Subtle translucent lat/lng graticule grid (below heatmap overlay)
      const graticuleProvider = new GridImageryProvider({
        cells: 8,
        color: Color.WHITE,
        glowWidth: 0,
        backgroundColor: Color.TRANSPARENT,
      });
      const graticuleIndex = Math.min(1, viewer.imageryLayers.length);
      const graticuleLayer = viewer.imageryLayers.addImageryProvider(
        graticuleProvider,
        graticuleIndex
      );
      graticuleLayer.alpha = 0.08;
      graticuleLayerRef.current = graticuleLayer;

      // Crisp white 3D polyline coastlines & country borders floating ON TOP of heatmap
      fetchWorldBordersGeoJson().then((geojson) => {
        if (!geojson || cancelled || viewer.isDestroyed()) return;
        const dataSource = buildBordersDataSource(geojson);
        viewer.dataSources.add(dataSource);
        bordersDataSourceRef.current = dataSource;
      });

      return () => {
        cancelled = true;
        cleanupMinimalDark();
      };
    }

    // Restore satellite mode
    cleanupMinimalDark();
    if (baseLayerRef.current) {
      baseLayerRef.current.show = true;
    }
    viewer.scene.globe.baseColor = Color.fromCssColorString("#0b1220");
    viewer.scene.globe.showGroundAtmosphere = true;

    return undefined;
  }, [isReady, globeStyle]);

  // Mount/unmount optional imagery overlay cleanly
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    let cancelled = false;

    const removeCurrentOverlay = () => {
      if (overlayLayerRef.current && !viewer.isDestroyed()) {
        viewer.imageryLayers.remove(overlayLayerRef.current, true);
      }
      overlayLayerRef.current = null;
    };

    removeCurrentOverlay();

    if (!imageryOverlay?.url) {
      return undefined;
    }

    async function mountOverlay() {
      try {
        let provider = null;
        if (imageryOverlay.type === "single-tile") {
          provider = await SingleTileImageryProvider.fromUrl(
            imageryOverlay.url,
            {
              rectangle: Rectangle.MAX_VALUE,
              tileWidth: 1024,
              tileHeight: 512,
            }
          );
        } else if (imageryOverlay.type === "xyz") {
          provider = new UrlTemplateImageryProvider({
            url: imageryOverlay.url,
            maximumLevel: 7,
            credit: imageryOverlay.credit || undefined,
          });
        }

        if (!provider || cancelled || viewer.isDestroyed()) return;

        const layer = viewer.imageryLayers.addImageryProvider(provider);
        layer.alpha =
          typeof imageryOverlay.alpha === "number" ? imageryOverlay.alpha : 0.55;
        overlayLayerRef.current = layer;
      } catch {
        // Gracefully ignore overlay mount failure so base satellite imagery stays intact
      }
    }

    mountOverlay();

    return () => {
      cancelled = true;
      removeCurrentOverlay();
    };
  }, [isReady, imageryOverlay]);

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
