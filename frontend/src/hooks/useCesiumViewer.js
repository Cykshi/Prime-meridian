import { useEffect, useRef, useState } from "react";
import {
  ArcType,
  CallbackProperty,
  CameraEventType,
  Cartesian2,
  Cartesian3,
  Cartographic,
  Color,
  CustomDataSource,
  EllipsoidTerrainProvider,
  GridImageryProvider,
  HeightReference,
  HorizontalOrigin,
  ImageMaterialProperty,
  ImageryLayer,
  Ion,
  LabelStyle,
  Math as CesiumMath,
  PolylineGlowMaterialProperty,
  Rectangle,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
  SingleTileImageryProvider,
  TextureMagnificationFilter,
  TextureMinificationFilter,
  UrlTemplateImageryProvider,
  VerticalOrigin,
  Viewer,
} from "cesium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import {
  getAsteroidRockDataUrl,
  getBlueWhiteFlashDataUrl,
  getPlasmaHeadDataUrl,
  getSimpleSmokePatchDataUrl,
} from "../utils/chicxulubTextures";

const CESIUM_ION_TOKEN = (import.meta.env.VITE_CESIUM_ION_TOKEN || "").trim();

const ESRI_WORLD_IMAGERY_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const ESRI_ATTRIBUTION =
  "Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community";
const WORLD_COUNTRIES_GEOJSON_URL =
  "https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json";

let cachedWorldBordersPromise = null;
let cachedSnowballIceDataUrl = null;
let cachedSouthPolarIceDataUrl = null;
let cachedNorthPolarIceDataUrl = null;
let cachedPrehistoricCloudsDataUrl = null;

function getHabitatRingColor(habitat) {
  if (habitat === "Ocean") return "#22d3ee";
  if (habitat === "Air") return "#a78bfa";
  return "#34d399";
}

function createSeededRandom(initialSeed) {
  let seed = initialSeed;
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

function getSnowballIceDataUrl() {
  if (cachedSnowballIceDataUrl) return cachedSnowballIceDataUrl;

  const width = 1024;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Polar bright snow-white fading to faint glacial sea-ice blue-white at the equator
  const latGrad = ctx.createLinearGradient(0, 0, 0, height);
  latGrad.addColorStop(0.0, "#f5faff");
  latGrad.addColorStop(0.24, "#ebf4ff");
  latGrad.addColorStop(0.5, "#d8ebff");
  latGrad.addColorStop(0.76, "#ebf4ff");
  latGrad.addColorStop(1.0, "#f5faff");
  ctx.fillStyle = latGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle deterministic pack-ice & frost mottling for realistic orbital texture
  const nextRand = createSeededRandom(660);
  for (let i = 0; i < 65; i += 1) {
    const cx = nextRand() * width;
    const cy = nextRand() * height;
    const r = 45 + nextRand() * 140;
    const isBright = i % 2 === 0;
    const radGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    radGrad.addColorStop(
      0,
      isBright ? "rgba(255, 255, 255, 0.28)" : "rgba(186, 218, 250, 0.22)"
    );
    radGrad.addColorStop(1, "rgba(230, 242, 255, 0)");
    ctx.fillStyle = radGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  cachedSnowballIceDataUrl = canvas.toDataURL("image/png");
  return cachedSnowballIceDataUrl;
}

function getPolarIceDataUrl(hemisphere) {
  if (hemisphere === "south" && cachedSouthPolarIceDataUrl) {
    return cachedSouthPolarIceDataUrl;
  }
  if (hemisphere === "north" && cachedNorthPolarIceDataUrl) {
    return cachedNorthPolarIceDataUrl;
  }

  const width = 1024;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, width, height);

  if (hemisphere === "south") {
    // South polar cap (bottom of equirectangular image, ~-58° to -90°)
    const grad = ctx.createLinearGradient(0, height * 0.78, 0, height);
    grad.addColorStop(0.0, "rgba(232, 244, 255, 0)");
    grad.addColorStop(0.35, "rgba(236, 246, 255, 0.45)");
    grad.addColorStop(0.7, "rgba(244, 250, 255, 0.88)");
    grad.addColorStop(1.0, "rgba(255, 255, 255, 0.98)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, height * 0.78, width, height * 0.22);

    const nextRand = createSeededRandom(310);
    for (let i = 0; i < 36; i += 1) {
      const cx = nextRand() * width;
      const cy = height * (0.83 + nextRand() * 0.14);
      const r = 24 + nextRand() * 64;
      const rad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      rad.addColorStop(0, "rgba(250, 253, 255, 0.45)");
      rad.addColorStop(1, "rgba(232, 244, 255, 0)");
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    cachedSouthPolarIceDataUrl = canvas.toDataURL("image/png");
    return cachedSouthPolarIceDataUrl;
  }

  // North polar cap (top of equirectangular image, ~+60° to +90°)
  const grad = ctx.createLinearGradient(0, 0, 0, height * 0.2);
  grad.addColorStop(0.0, "rgba(255, 255, 255, 0.96)");
  grad.addColorStop(0.32, "rgba(244, 250, 255, 0.84)");
  grad.addColorStop(0.68, "rgba(236, 246, 255, 0.4)");
  grad.addColorStop(1.0, "rgba(232, 244, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height * 0.2);

  const nextRand = createSeededRandom(15);
  for (let i = 0; i < 32; i += 1) {
    const cx = nextRand() * width;
    const cy = height * (0.03 + nextRand() * 0.14);
    const r = 22 + nextRand() * 58;
    const rad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    rad.addColorStop(0, "rgba(250, 253, 255, 0.4)");
    rad.addColorStop(1, "rgba(232, 244, 255, 0)");
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  cachedNorthPolarIceDataUrl = canvas.toDataURL("image/png");
  return cachedNorthPolarIceDataUrl;
}

function getPrehistoricCloudsDataUrl() {
  if (cachedPrehistoricCloudsDataUrl) return cachedPrehistoricCloudsDataUrl;

  const width = 1024;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, width, height);
  const nextRand = createSeededRandom(100);

  // Soft banded trade-wind and mid-latitude cyclone cloud systems (wrapped seamlessly at x=0/width)
  const drawWrappedCloud = (x, y, rx, ry, rotation, alpha) => {
    for (const offset of [-width, 0, width]) {
      ctx.save();
      ctx.translate(x + offset, y);
      ctx.rotate(rotation);
      ctx.scale(1, ry / rx);
      const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      grad.addColorStop(0.45, `rgba(245, 250, 255, ${alpha * 0.55})`);
      grad.addColorStop(1, "rgba(240, 248, 255, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  // Tropical ITCZ + mid-latitude storm tracks
  for (let i = 0; i < 110; i += 1) {
    const bandChoice = nextRand();
    let y;
    if (bandChoice < 0.34) {
      // Equatorial ITCZ band
      y = height * (0.44 + nextRand() * 0.12);
    } else if (bandChoice < 0.67) {
      // Northern mid-latitude storm track
      y = height * (0.14 + nextRand() * 0.22);
    } else {
      // Southern mid-latitude storm track
      y = height * (0.64 + nextRand() * 0.22);
    }
    const x = nextRand() * width;
    const rx = 36 + nextRand() * 115;
    const ry = rx * (0.22 + nextRand() * 0.25);
    const rotation = (nextRand() - 0.5) * 0.42;
    const alpha = 0.24 + nextRand() * 0.34;
    drawWrappedCloud(x, y, rx, ry, rotation, alpha);
  }

  cachedPrehistoricCloudsDataUrl = canvas.toDataURL("image/png");
  return cachedPrehistoricCloudsDataUrl;
}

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

function buildBordersDataSource(
  geojson,
  {
    name = "world-borders",
    color = Color.WHITE.withAlpha(0.75),
    width = 1.2,
    heightM = 15000,
  } = {}
) {
  const dataSource = new CustomDataSource(name);

  const addRing = (ring) => {
    if (!Array.isArray(ring) || ring.length < 2) return;
    const flatCoords = [];
    for (const coord of ring) {
      if (
        Array.isArray(coord) &&
        typeof coord[0] === "number" &&
        typeof coord[1] === "number"
      ) {
        flatCoords.push(coord[0], coord[1], heightM);
      }
    }
    if (flatCoords.length < 6) return;

    dataSource.entities.add({
      polyline: {
        positions: Cartesian3.fromDegreesArrayHeights(flatCoords),
        width,
        material: color,
        arcType: ArcType.GEODESIC,
        clampToGround: false,
      },
    });
  };

  const features = Array.isArray(geojson?.features) ? geojson.features : [];
  for (const feature of features) {
    const geom = feature?.geometry;
    if (!geom) continue;
    if (geom.type === "LineString" && Array.isArray(geom.coordinates)) {
      addRing(geom.coordinates);
    } else if (
      geom.type === "MultiLineString" &&
      Array.isArray(geom.coordinates)
    ) {
      for (const line of geom.coordinates) {
        addRing(line);
      }
    } else if (geom.type === "Polygon" && Array.isArray(geom.coordinates)) {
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
  if (marker.category === "life") {
    const fillHex = getHabitatRingColor(marker.habitat);
    return {
      color: Color.fromCssColorString(fillHex),
      pixelSize: isSelected ? 12 : 8,
      outlineColor: Color.WHITE,
      outlineWidth: isSelected ? 2 : 1.5,
    };
  }

  if (marker.category === "fossil") {
    return {
      color: isSelected
        ? Color.fromCssColorString("#fde047")
        : Color.fromCssColorString("#f59e0b"),
      pixelSize: isSelected ? 12 : 8,
      outlineColor: Color.WHITE,
      outlineWidth: isSelected ? 2 : 1.5,
    };
  }

  if (marker.category === "iss") {
    return {
      color: Color.fromCssColorString("#22d3ee"),
      pixelSize: isSelected ? 15 : 12,
      outlineColor: Color.WHITE,
      outlineWidth: 2.5,
    };
  }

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
    defaultAltitude = 18000000,
    prehistoricMapUrl = null,
    prehistoricBlend = null,
    paleoCoastlinesGeoJson = null,
    showPolarAxis = false,
    chicxulubImpactKey = null,
    onChicxulubStageChange,
    onChicxulubAsteroidScreenPos,
    onChicxulubComplete,
    isAutoRotating = false,
    markers = [],
    orbitPath = null,
    selectedMarkerId = null,
    flyToTarget = null,
    imageryOverlay = null,
    onReady,
    onLocationSelect,
    onMarkerSelect,
  } = {}
) {
  const viewerRef = useRef(null);
  const defaultAltitudeRef = useRef(defaultAltitude);
  const markerMapRef = useRef(new Map());
  const selectedMarkerIdRef = useRef(selectedMarkerId);
  const hoveredMarkerIdRef = useRef(null);
  const baseLayerRef = useRef(null);
  const graticuleLayerRef = useRef(null);
  const bordersDataSourceRef = useRef(null);
  const paleoCoastlinesRef = useRef(null);
  const polarAxisRef = useRef(null);
  const impactDataSourceRef = useRef(null);
  const isImpactRunningRef = useRef(false);
  const impactRunIdRef = useRef(0);
  const orbitDataSourceRef = useRef(null);
  const prehistoricPoolRef = useRef(new Map());
  const prehistoricPendingRef = useRef(new Map());
  const overlayLayerRef = useRef(null);
  const onReadyRef = useRef(onReady);
  const onLocationSelectRef = useRef(onLocationSelect);
  const onMarkerSelectRef = useRef(onMarkerSelect);
  const onChicxulubStageChangeRef = useRef(onChicxulubStageChange);
  const onChicxulubAsteroidScreenPosRef = useRef(onChicxulubAsteroidScreenPos);
  const onChicxulubCompleteRef = useRef(onChicxulubComplete);
  const [error, setError] = useState(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    defaultAltitudeRef.current = defaultAltitude;
  }, [defaultAltitude]);

  useEffect(() => {
    selectedMarkerIdRef.current = selectedMarkerId;
  }, [selectedMarkerId]);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    onLocationSelectRef.current = onLocationSelect;
  }, [onLocationSelect]);

  useEffect(() => {
    onMarkerSelectRef.current = onMarkerSelect;
  }, [onMarkerSelect]);

  useEffect(() => {
    onChicxulubStageChangeRef.current = onChicxulubStageChange;
  }, [onChicxulubStageChange]);

  useEffect(() => {
    onChicxulubAsteroidScreenPosRef.current = onChicxulubAsteroidScreenPos;
  }, [onChicxulubAsteroidScreenPos]);

  useEffect(() => {
    onChicxulubCompleteRef.current = onChicxulubComplete;
  }, [onChicxulubComplete]);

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
      viewer.resolutionScale = Math.min(window.devicePixelRatio || 1, 2);
      viewer.scene.globe.maximumScreenSpaceError = 1.5;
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
        destination: Cartesian3.fromDegrees(
          78.96,
          20.59,
          defaultAltitudeRef.current
        ),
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

      // Hover handler: subtle crisp size bump (~8px -> 12px) on hovered globe markers (no giant billboards)
      const applyMarkerHoverSize = (entityId, isHovered) => {
        if (!viewer || viewer.isDestroyed() || !entityId) return;
        const marker = markerMapRef.current.get(entityId);
        if (!marker) return;
        const entity = viewer.entities.getById(entityId);
        if (!entity?.point) return;

        const isActive = isHovered || selectedMarkerIdRef.current === entityId;
        const style = getMarkerStyle(marker, isActive);
        entity.point.pixelSize = style.pixelSize;
        entity.point.outlineWidth = style.outlineWidth;
      };

      handler.setInputAction((movement) => {
        if (viewer.isDestroyed()) return;
        const picked = viewer.scene.pick(movement.endPosition);
        const pickedId = picked?.id?.id || null;
        const isKnownMarker = Boolean(
          pickedId && markerMapRef.current.has(pickedId)
        );
        const nextHoverId = isKnownMarker ? pickedId : null;
        const prevHoverId = hoveredMarkerIdRef.current;

        if (nextHoverId === prevHoverId) return;
        hoveredMarkerIdRef.current = nextHoverId;

        if (prevHoverId) {
          applyMarkerHoverSize(prevHoverId, false);
        }
        if (nextHoverId) {
          applyMarkerHoverSize(nextHoverId, true);
        }
        viewer.scene.canvas.style.cursor = nextHoverId ? "pointer" : "";
      }, ScreenSpaceEventType.MOUSE_MOVE);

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
            destination: Cartesian3.fromDegrees(
              78.96,
              20.59,
              defaultAltitudeRef.current
            ),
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
        isImpactRunningRef.current = false;
        impactRunIdRef.current += 1;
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
      const hasAltitude =
        typeof marker.altitudeM === "number" && marker.altitudeM > 0;

      // Place surface markers slightly above 12-15km coastline polylines (22km) with HeightReference.NONE
      // so coastlines never z-fight or slice through dot fills, while depthTestAgainstTerrain cleanly occludes far-side dots
      viewer.entities.add({
        id: marker.id,
        name: marker.title || marker.name || "Earth Event",
        position: Cartesian3.fromDegrees(
          marker.lng,
          marker.lat,
          hasAltitude ? marker.altitudeM : 22000
        ),
        point: {
          pixelSize: style.pixelSize,
          color: style.color,
          outlineColor: style.outlineColor,
          outlineWidth: style.outlineWidth,
          heightReference: HeightReference.NONE,
          disableDepthTestDistance: 0,
        },
      });
      markerMapRef.current.set(marker.id, marker);
    }
  }, [isReady, markers, selectedMarkerId]);

  // Render optional 3D orbital ground-track ribbon (e.g., ISS orbit)
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    const removeOrbit = () => {
      if (orbitDataSourceRef.current && !viewer.isDestroyed()) {
        viewer.dataSources.remove(orbitDataSourceRef.current, true);
      }
      orbitDataSourceRef.current = null;
    };

    removeOrbit();

    if (!Array.isArray(orbitPath) || orbitPath.length < 2) {
      return undefined;
    }

    const flatCoords = [];
    for (const pt of orbitPath) {
      if (typeof pt.lat !== "number" || typeof pt.lng !== "number") continue;
      const altM =
        typeof pt.altitudeKm === "number" ? pt.altitudeKm * 1000 : 420000;
      flatCoords.push(pt.lng, pt.lat, altM);
    }

    if (flatCoords.length < 6) return undefined;

    const ds = new CustomDataSource("orbital-track");
    ds.entities.add({
      name: "Orbital Track",
      polyline: {
        positions: Cartesian3.fromDegreesArrayHeights(flatCoords),
        width: 4,
        arcType: ArcType.GEODESIC,
        clampToGround: false,
        material: new PolylineGlowMaterialProperty({
          glowPower: 0.28,
          color: Color.fromCssColorString("#22d3ee"),
        }),
      },
    });

    viewer.dataSources.add(ds);
    orbitDataSourceRef.current = ds;

    return () => {
      removeOrbit();
    };
  }, [isReady, orbitPath]);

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

    const hasPrehistoric = Boolean(
      prehistoricBlend?.baseUrl || prehistoricMapUrl
    );
    const revealEsri = Boolean(prehistoricBlend?.revealEsri);

    // Restore satellite mode (unless opaque prehistoric paleomap is active)
    cleanupMinimalDark();
    if (baseLayerRef.current) {
      baseLayerRef.current.show = !hasPrehistoric || revealEsri;
    }
    viewer.scene.globe.baseColor = Color.fromCssColorString("#0b1220");
    viewer.scene.globe.showGroundAtmosphere = !hasPrehistoric || revealEsri;

    return undefined;
  }, [
    isReady,
    globeStyle,
    prehistoricMapUrl,
    prehistoricBlend?.baseUrl,
    prehistoricBlend?.revealEsri,
  ]);

  // Single crisp paleomap keyframe per era (no overlapping/double-vision blending)
  const blendBaseUrl = prehistoricBlend?.baseUrl || prehistoricMapUrl || null;
  const visualProfile = prehistoricBlend?.visualProfile || null;
  const blendBrightness =
    typeof visualProfile?.brightness === "number" ? visualProfile.brightness : 1;
  const blendContrast =
    typeof visualProfile?.contrast === "number" ? visualProfile.contrast : 1;
  const blendSaturation =
    typeof visualProfile?.saturation === "number" ? visualProfile.saturation : 1;
  const blendHue =
    typeof visualProfile?.hueShift === "number" ? visualProfile.hueShift : 0;
  const blendCloudAlpha =
    typeof visualProfile?.cloudAlpha === "number" ? visualProfile.cloudAlpha : 0;
  const blendSnowballAlpha =
    typeof visualProfile?.snowballAlpha === "number"
      ? visualProfile.snowballAlpha
      : typeof prehistoricBlend?.iceAlpha === "number"
        ? prehistoricBlend.iceAlpha
        : 0;
  const blendSouthPolarAlpha =
    typeof visualProfile?.southPolarAlpha === "number"
      ? visualProfile.southPolarAlpha
      : 0;
  const blendNorthPolarAlpha =
    typeof visualProfile?.northPolarAlpha === "number"
      ? visualProfile.northPolarAlpha
      : 0;
  const blendRevealEsri = Boolean(prehistoricBlend?.revealEsri);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    const pool = prehistoricPoolRef.current;
    const pending = prehistoricPendingRef.current;

    if (!blendBaseUrl) {
      for (const layer of pool.values()) {
        layer.show = false;
      }
      if (baseLayerRef.current && globeStyle === "satellite") {
        baseLayerRef.current.show = true;
      }
      viewer.scene.globe.showGroundAtmosphere = true;
      return undefined;
    }

    if (baseLayerRef.current) {
      baseLayerRef.current.show = blendRevealEsri;
    }
    viewer.scene.globe.enableLighting = false;
    viewer.scene.globe.showGroundAtmosphere = blendRevealEsri;
    viewer.scene.globe.baseColor = Color.fromCssColorString("#082038");

    let cancelled = false;

    const ensureLayer = (url) => {
      if (!url) return Promise.resolve(null);
      if (pool.has(url)) return Promise.resolve(pool.get(url));
      if (pending.has(url)) return pending.get(url);

      const loadPromise = SingleTileImageryProvider.fromUrl(url, {
        rectangle: Rectangle.MAX_VALUE,
      })
        .then((provider) => {
          if (viewer.isDestroyed()) return null;
          if (pool.has(url)) return pool.get(url);

          const layer = viewer.imageryLayers.addImageryProvider(provider);
          layer.magnificationFilter = TextureMagnificationFilter.LINEAR;
          layer.minificationFilter = TextureMinificationFilter.LINEAR;
          layer.show = false;
          layer.alpha = 0;
          pool.set(url, layer);
          return layer;
        })
        .catch((err) => {
          console.error(
            `[Prime Meridian] Failed to load paleomap "${url}":`,
            err
          );
          return null;
        })
        .finally(() => {
          pending.delete(url);
        });

      pending.set(url, loadPromise);
      return loadPromise;
    };

    const SPECIAL_KEYS = new Set([
      "__snowball_ice__",
      "__polar_south_ice__",
      "__polar_north_ice__",
      "__prehistoric_clouds__",
      "__chicxulub_wildfires__",
      "__chicxulub_winter__",
      "__chicxulub_recovery__",
    ]);

    const applyColorGrading = (layer) => {
      if (isImpactRunningRef.current) return;
      layer.brightness = blendBrightness;
      layer.contrast = blendContrast;
      layer.saturation = blendSaturation;
      layer.hue = blendHue;
    };

    const ensureProceduralLayer = (key, alphaNeeded, dataUrlFn) => {
      if (alphaNeeded <= 0.005) {
        return Promise.resolve(pool.get(key) || null);
      }
      if (pool.has(key)) {
        return Promise.resolve(pool.get(key));
      }
      if (pending.has(key)) {
        return pending.get(key);
      }

      const dataUrl = dataUrlFn();
      if (!dataUrl) return Promise.resolve(null);

      const loadPromise = SingleTileImageryProvider.fromUrl(dataUrl, {
        rectangle: Rectangle.MAX_VALUE,
      })
        .then((provider) => {
          if (viewer.isDestroyed()) return null;
          if (pool.has(key)) return pool.get(key);

          const layer = viewer.imageryLayers.addImageryProvider(provider);
          layer.magnificationFilter = TextureMagnificationFilter.LINEAR;
          layer.minificationFilter = TextureMinificationFilter.LINEAR;
          layer.show = false;
          layer.alpha = 0;
          pool.set(key, layer);
          return layer;
        })
        .catch(() => null)
        .finally(() => {
          pending.delete(key);
        });

      pending.set(key, loadPromise);
      return loadPromise;
    };

    const syncOptionalLayer = (layer, alpha, maxAlpha = 0.9) => {
      if (!layer) return;
      const clamped = Math.max(0, Math.min(maxAlpha, alpha));
      layer.show = clamped > 0.005;
      layer.alpha = clamped;
      if (layer.show) {
        viewer.imageryLayers.raiseToTop(layer);
      }
    };

    const applySingleLayer = (
      baseLayer,
      snowballLayer,
      southPolarLayer,
      northPolarLayer,
      cloudsLayer
    ) => {
      if (cancelled || viewer.isDestroyed() || !baseLayer) return;

      for (const [url, layer] of pool.entries()) {
        if (url !== blendBaseUrl && !SPECIAL_KEYS.has(url)) {
          layer.show = false;
        }
      }

      baseLayer.show = true;
      baseLayer.alpha = 1.0;
      applyColorGrading(baseLayer);
      viewer.imageryLayers.raiseToTop(baseLayer);

      syncOptionalLayer(
        snowballLayer || pool.get("__snowball_ice__") || null,
        blendSnowballAlpha,
        0.9
      );
      syncOptionalLayer(
        southPolarLayer || pool.get("__polar_south_ice__") || null,
        blendSouthPolarAlpha,
        0.9
      );
      syncOptionalLayer(
        northPolarLayer || pool.get("__polar_north_ice__") || null,
        blendNorthPolarAlpha,
        0.9
      );
      if (!isImpactRunningRef.current) {
        syncOptionalLayer(
          cloudsLayer || pool.get("__prehistoric_clouds__") || null,
          blendCloudAlpha,
          0.65
        );
      }
    };

    // Apply immediately when already cached in the pool (zero async lag)
    const cachedBase = pool.get(blendBaseUrl) || null;
    const cachedSnowball = pool.get("__snowball_ice__") || null;
    const cachedSouthPolar = pool.get("__polar_south_ice__") || null;
    const cachedNorthPolar = pool.get("__polar_north_ice__") || null;
    const cachedClouds = pool.get("__prehistoric_clouds__") || null;

    const needsLoad =
      !cachedBase ||
      (blendSnowballAlpha > 0.005 && !cachedSnowball) ||
      (blendSouthPolarAlpha > 0.005 && !cachedSouthPolar) ||
      (blendNorthPolarAlpha > 0.005 && !cachedNorthPolar) ||
      (blendCloudAlpha > 0.005 && !cachedClouds);

    if (!needsLoad) {
      applySingleLayer(
        cachedBase,
        cachedSnowball,
        cachedSouthPolar,
        cachedNorthPolar,
        cachedClouds
      );
      return undefined;
    }

    Promise.all([
      ensureLayer(blendBaseUrl),
      ensureProceduralLayer(
        "__snowball_ice__",
        blendSnowballAlpha,
        getSnowballIceDataUrl
      ),
      ensureProceduralLayer("__polar_south_ice__", blendSouthPolarAlpha, () =>
        getPolarIceDataUrl("south")
      ),
      ensureProceduralLayer("__polar_north_ice__", blendNorthPolarAlpha, () =>
        getPolarIceDataUrl("north")
      ),
      ensureProceduralLayer(
        "__prehistoric_clouds__",
        blendCloudAlpha,
        getPrehistoricCloudsDataUrl
      ),
    ]).then(
      ([
        baseLayer,
        snowballLayer,
        southPolarLayer,
        northPolarLayer,
        cloudsLayer,
      ]) => {
        applySingleLayer(
          baseLayer,
          snowballLayer,
          southPolarLayer,
          northPolarLayer,
          cloudsLayer
        );
      }
    );

    return () => {
      cancelled = true;
    };
  }, [
    isReady,
    blendBaseUrl,
    blendBrightness,
    blendContrast,
    blendSaturation,
    blendHue,
    blendCloudAlpha,
    blendSnowballAlpha,
    blendSouthPolarAlpha,
    blendNorthPolarAlpha,
    blendRevealEsri,
    globeStyle,
  ]);

  // Clean up prehistoric layer pool on viewer unmount
  useEffect(() => {
    const pool = prehistoricPoolRef.current;
    const pending = prehistoricPendingRef.current;
    return () => {
      pool.clear();
      pending.clear();
    };
  }, []);

  // Render optional GPlates PALEOMAP reconstructed coastlines (subtle turquoise shelf rim)
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    const removeCoastlines = () => {
      if (paleoCoastlinesRef.current && !viewer.isDestroyed()) {
        viewer.dataSources.remove(paleoCoastlinesRef.current, true);
      }
      paleoCoastlinesRef.current = null;
    };

    removeCoastlines();

    if (!paleoCoastlinesGeoJson) return undefined;

    const ds = buildBordersDataSource(paleoCoastlinesGeoJson, {
      name: "paleo-coastlines",
      color: Color.fromCssColorString("#22d3ee").withAlpha(0.28),
      width: 1.25,
      heightM: 12000,
    });
    viewer.dataSources.add(ds);
    paleoCoastlinesRef.current = ds;

    return () => {
      removeCoastlines();
    };
  }, [isReady, paleoCoastlinesGeoJson]);

  // Render optional North-South Polar Axis (NP -> SP) and faint Equator
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    const removePolarAxis = () => {
      if (polarAxisRef.current && !viewer.isDestroyed()) {
        viewer.dataSources.remove(polarAxisRef.current, true);
      }
      polarAxisRef.current = null;
    };

    removePolarAxis();

    if (!showPolarAxis) return undefined;

    const ds = new CustomDataSource("polar-axis");
    const AXIS_EXTENSION_M = 1800000;
    const northTip = Cartesian3.fromDegrees(0, 90, AXIS_EXTENSION_M);
    const southTip = Cartesian3.fromDegrees(0, -90, AXIS_EXTENSION_M);
    const axisColor = Color.fromCssColorString("#a5f3fc").withAlpha(0.65);
    const poleDotColor = Color.fromCssColorString("#67e8f9");

    // Straight rotational axis line passing through Earth from South Pole to North Pole
    ds.entities.add({
      name: "Polar Axis",
      polyline: {
        positions: [southTip, northTip],
        width: 1.5,
        arcType: ArcType.NONE,
        clampToGround: false,
        material: axisColor,
      },
    });

    // North Pole tip dot + N label
    ds.entities.add({
      name: "North Pole",
      position: northTip,
      point: {
        pixelSize: 6,
        color: poleDotColor,
        outlineColor: Color.WHITE,
        outlineWidth: 1.5,
      },
      label: {
        text: "N",
        font: "700 13px system-ui, -apple-system, sans-serif",
        fillColor: Color.fromCssColorString("#e0f2fe"),
        outlineColor: Color.fromCssColorString("#020617"),
        outlineWidth: 3,
        style: LabelStyle.FILL_AND_OUTLINE,
        pixelOffset: new Cartesian2(0, -12),
        horizontalOrigin: HorizontalOrigin.CENTER,
        verticalOrigin: VerticalOrigin.BOTTOM,
      },
    });

    // South Pole tip dot + S label
    ds.entities.add({
      name: "South Pole",
      position: southTip,
      point: {
        pixelSize: 6,
        color: poleDotColor,
        outlineColor: Color.WHITE,
        outlineWidth: 1.5,
      },
      label: {
        text: "S",
        font: "700 13px system-ui, -apple-system, sans-serif",
        fillColor: Color.fromCssColorString("#e0f2fe"),
        outlineColor: Color.fromCssColorString("#020617"),
        outlineWidth: 3,
        style: LabelStyle.FILL_AND_OUTLINE,
        pixelOffset: new Cartesian2(0, 12),
        horizontalOrigin: HorizontalOrigin.CENTER,
        verticalOrigin: VerticalOrigin.TOP,
      },
    });

    // Faint Equator ring (lat 0°) for orientation while spinning ancient Earths
    const equatorCoords = [];
    for (let lng = -180; lng <= 180; lng += 4) {
      equatorCoords.push(lng, 0, 15000);
    }
    ds.entities.add({
      name: "Equator",
      polyline: {
        positions: Cartesian3.fromDegreesArrayHeights(equatorCoords),
        width: 1,
        arcType: ArcType.GEODESIC,
        clampToGround: false,
        material: Color.WHITE.withAlpha(0.18),
      },
    });

    viewer.dataSources.add(ds);
    polarAxisRef.current = ds;

    return () => {
      removePolarAxis();
    };
  }, [isReady, showPolarAxis]);

  // Simple, guaranteed-visible 6-stage ~22s Chicxulub Impact (Stages 1-3 asteroid/flash + Stages 4-6 smoke/winter/recovery)
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!isReady || !viewer || viewer.isDestroyed()) return undefined;

    const runId = impactRunIdRef.current + 1;
    impactRunIdRef.current = runId;

    const SPECIAL_NON_BASE = new Set([
      "__snowball_ice__",
      "__polar_south_ice__",
      "__polar_north_ice__",
      "__prehistoric_clouds__",
    ]);

    const getVisiblePaleomapLayers = () => {
      const list = [];
      for (const [key, layer] of prehistoricPoolRef.current.entries()) {
        if (!SPECIAL_NON_BASE.has(key) && layer.show) {
          list.push(layer);
        }
      }
      return list;
    };

    const cleanupImpact = (savedState) => {
      isImpactRunningRef.current = false;
      if (impactDataSourceRef.current && !viewer.isDestroyed()) {
        viewer.dataSources.remove(impactDataSourceRef.current, true);
      }
      impactDataSourceRef.current = null;
      if (savedState?.baseLayers) {
        for (const { layer, brightness, saturation } of savedState.baseLayers) {
          if (layer && !viewer.isDestroyed()) {
            layer.brightness = brightness;
            layer.saturation = saturation;
          }
        }
      }
      const cloudsLayer = prehistoricPoolRef.current.get("__prehistoric_clouds__");
      if (cloudsLayer && savedState?.clouds && !viewer.isDestroyed()) {
        cloudsLayer.alpha = savedState.clouds.alpha;
        cloudsLayer.brightness = savedState.clouds.brightness;
        cloudsLayer.saturation = savedState.clouds.saturation;
        cloudsLayer.show = savedState.clouds.show;
      }
    };

    cleanupImpact(null);

    if (!chicxulubImpactKey) return undefined;

    isImpactRunningRef.current = true;

    const IMPACT_LAT = 21.4;
    const IMPACT_LNG = -89.5;
    const TOTAL_DURATION_SEC = 22.0;

    const cloudsAtStart = prehistoricPoolRef.current.get("__prehistoric_clouds__");
    const savedState = {
      baseLayers: getVisiblePaleomapLayers().map((layer) => ({
        layer,
        brightness: layer.brightness,
        saturation: layer.saturation,
      })),
      clouds: cloudsAtStart
        ? {
            alpha: cloudsAtStart.alpha,
            brightness: cloudsAtStart.brightness,
            saturation: cloudsAtStart.saturation,
            show: cloudsAtStart.show,
          }
        : null,
    };

    // Frame both the incoming SE asteroid in deep space and Yucatán Peninsula below
    viewer.camera.flyTo({
      destination: Cartesian3.fromDegrees(-74.0, 14.0, 20500000),
      duration: 1.4,
    });

    const asteroidImg = getAsteroidRockDataUrl();
    const plasmaImg = getPlasmaHeadDataUrl();
    const flashImg = getBlueWhiteFlashDataUrl();
    const smokePatchImg = getSimpleSmokePatchDataUrl();

    const ds = new CustomDataSource("chicxulub-impact");
    impactDataSourceRef.current = ds;
    viewer.dataSources.add(ds);

    const startPt = { lat: -10.0, lng: -26.0, alt: 14000000 };
    const freezeStartPt = { lat: 6.5, lng: -58.5, alt: 6500000 };
    const freezeEndPt = { lat: 8.2, lng: -62.0, alt: 5900000 };
    const atmoPt = { lat: 18.2, lng: -83.2, alt: 1000000 };
    const impactPt = { lat: IMPACT_LAT, lng: IMPACT_LNG, alt: 5000 };

    const interpGeo = (a, b, t) =>
      Cartesian3.fromDegrees(
        a.lng + (b.lng - a.lng) * t,
        a.lat + (b.lat - a.lat) * t,
        a.alt + (b.alt - a.alt) * t
      );

    let elapsedSec = 0;
    let rafId = null;
    let lastStageKey = "";
    const startTime = performance.now();

    const getBolidePos = () => {
      if (elapsedSec <= 2.0) {
        const t = Math.max(0, Math.min(1, elapsedSec / 2.0));
        const eased = 1 - Math.pow(1 - t, 2.2);
        return interpGeo(startPt, freezeStartPt, eased);
      }
      if (elapsedSec <= 7.0) {
        const t = (elapsedSec - 2.0) / 5.0;
        return interpGeo(freezeStartPt, freezeEndPt, t);
      }
      if (elapsedSec <= 7.75) {
        const t = (elapsedSec - 7.0) / 0.75;
        return interpGeo(freezeEndPt, atmoPt, t * t);
      }
      const t = Math.max(0, Math.min(1, (elapsedSec - 7.75) / 0.75));
      return interpGeo(atmoPt, impactPt, t);
    };

    const getAtmoTrailPositions = () => {
      const t = Math.max(0, Math.min(1, (elapsedSec - 7.75) / 0.75));
      const head = interpGeo(atmoPt, impactPt, t);
      const tail = interpGeo(atmoPt, impactPt, Math.max(0, t - 0.65));
      return [tail, head];
    };

    // Stage 1 & 2: Jagged tumbling rocky asteroid
    if (asteroidImg) {
      ds.entities.add({
        name: "Chicxulub Asteroid",
        position: new CallbackProperty(() => getBolidePos(), false),
        billboard: {
          show: new CallbackProperty(() => elapsedSec < 7.85, false),
          image: asteroidImg,
          width: new CallbackProperty(() => {
            if (elapsedSec <= 2.0) return 22 + (elapsedSec / 2.0) * 16;
            if (elapsedSec <= 7.0) return 38;
            return 36;
          }, false),
          height: new CallbackProperty(() => {
            if (elapsedSec <= 2.0) return 22 + (elapsedSec / 2.0) * 16;
            if (elapsedSec <= 7.0) return 38;
            return 36;
          }, false),
          rotation: new CallbackProperty(() => {
            if (elapsedSec <= 2.0) return elapsedSec * 0.55;
            if (elapsedSec <= 7.0) return 1.1 + (elapsedSec - 2.0) * 0.14;
            return 1.8 + (elapsedSec - 7.0) * 0.9;
          }, false),
          verticalOrigin: VerticalOrigin.CENTER,
          horizontalOrigin: HorizontalOrigin.CENTER,
          disableDepthTestDistance: 0,
        },
      });
    }

    // Stage 3: White-blue atmospheric entry streak (7.72s -> 8.54s)
    if (plasmaImg) {
      ds.entities.add({
        name: "Chicxulub Plasma Head",
        position: new CallbackProperty(() => getBolidePos(), false),
        billboard: {
          show: new CallbackProperty(
            () => elapsedSec >= 7.72 && elapsedSec < 8.54,
            false
          ),
          image: plasmaImg,
          width: new CallbackProperty(() => {
            const t = Math.max(0, Math.min(1, (elapsedSec - 7.72) / 0.78));
            return 20 + t * 40;
          }, false),
          height: new CallbackProperty(() => {
            const t = Math.max(0, Math.min(1, (elapsedSec - 7.72) / 0.78));
            return 20 + t * 40;
          }, false),
          verticalOrigin: VerticalOrigin.CENTER,
          horizontalOrigin: HorizontalOrigin.CENTER,
          disableDepthTestDistance: 0,
        },
      });
    }

    ds.entities.add({
      name: "Chicxulub Entry Streak",
      polyline: {
        show: new CallbackProperty(
          () => elapsedSec >= 7.75 && elapsedSec < 8.58,
          false
        ),
        positions: new CallbackProperty(() => getAtmoTrailPositions(), false),
        width: new CallbackProperty(() => {
          const t = Math.max(0, Math.min(1, (elapsedSec - 7.75) / 0.75));
          return 3.5 + t * 7;
        }, false),
        arcType: ArcType.NONE,
        material: new PolylineGlowMaterialProperty({
          glowPower: 0.36,
          color: new CallbackProperty(() => {
            const fade =
              elapsedSec <= 8.5
                ? 0.95
                : Math.max(0, 1 - (elapsedSec - 8.5) / 0.08);
            return Color.fromCssColorString("#E0F4FF").withAlpha(fade);
          }, false),
        }),
      },
    });

    const impactSurfacePos = Cartesian3.fromDegrees(IMPACT_LNG, IMPACT_LAT, 8000);

    // Impact Flash (8.48s -> 9.6s)
    if (flashImg) {
      ds.entities.add({
        name: "Chicxulub Impact Flash",
        position: impactSurfacePos,
        billboard: {
          show: new CallbackProperty(
            () => elapsedSec >= 8.48 && elapsedSec <= 9.65,
            false
          ),
          image: flashImg,
          width: new CallbackProperty(() => {
            const rise = Math.min(1, Math.max(0, (elapsedSec - 8.48) / 0.16));
            const decay = Math.max(0, 1 - Math.max(0, elapsedSec - 8.7) / 0.95);
            return (90 + rise * 370) * Math.max(0.2, decay);
          }, false),
          height: new CallbackProperty(() => {
            const rise = Math.min(1, Math.max(0, (elapsedSec - 8.48) / 0.16));
            const decay = Math.max(0, 1 - Math.max(0, elapsedSec - 8.7) / 0.95);
            return (90 + rise * 370) * Math.max(0.2, decay);
          }, false),
          color: new CallbackProperty(() => {
            const decay = Math.max(0, 1 - Math.max(0, elapsedSec - 8.68) / 0.97);
            return Color.WHITE.withAlpha(decay);
          }, false),
          verticalOrigin: VerticalOrigin.CENTER,
          horizontalOrigin: HorizontalOrigin.CENTER,
          disableDepthTestDistance: 0,
        },
      });
    }

    const smooth01 = (x) => {
      const c = Math.max(0, Math.min(1, x));
      return c * c * (3 - 2 * c);
    };

    // Stage 4: One simple, soft, dark charcoal-gray feathered smoke patch (300 km -> 3,500 km, alpha -> 0.78 -> 0)
    if (smokePatchImg) {
      ds.entities.add({
        name: "Chicxulub Smoke Patch",
        position: impactSurfacePos,
        ellipse: {
          show: new CallbackProperty(
            () => elapsedSec >= 8.5 && elapsedSec <= TOTAL_DURATION_SEC,
            false
          ),
          semiMajorAxis: new CallbackProperty(() => {
            const t = Math.max(0, Math.min(1, (elapsedSec - 8.5) / 4.0));
            const eased = 1 - Math.pow(1 - t, 2.0);
            return 300000 + eased * 3200000;
          }, false),
          semiMinorAxis: new CallbackProperty(() => {
            const t = Math.max(0, Math.min(1, (elapsedSec - 8.5) / 4.0));
            const eased = 1 - Math.pow(1 - t, 2.0);
            return 300000 + eased * 3200000;
          }, false),
          height: 16000,
          outline: false,
          material: new ImageMaterialProperty({
            image: smokePatchImg,
            transparent: true,
            color: new CallbackProperty(() => {
              let alpha = 0;
              if (elapsedSec >= 8.5 && elapsedSec < 12.5) {
                alpha = smooth01((elapsedSec - 8.5) / 2.2) * 0.78;
              } else if (elapsedSec >= 12.5 && elapsedSec < 17.5) {
                alpha = 0.78;
              } else if (elapsedSec >= 17.5) {
                alpha =
                  (1 - smooth01((elapsedSec - 17.5) / (TOTAL_DURATION_SEC - 17.5))) *
                  0.78;
              }
              return Color.WHITE.withAlpha(alpha);
            }, false),
          }),
        },
      });
    }

    const getStageInfo = (sec) => {
      if (sec < 2.0) {
        return {
          key: "stage1",
          label: "Stage 1 · Deep-Space Approach",
          showInfoCard: false,
        };
      }
      if (sec < 7.0) {
        return {
          key: "stage2",
          label: "Stage 2 · Chicxulub Asteroid",
          showInfoCard: true,
        };
      }
      if (sec < 8.5) {
        return {
          key: "stage3",
          label: "Stage 3 · Atmospheric Entry & Strike",
          showInfoCard: false,
        };
      }
      if (sec < 12.5) {
        return {
          key: "stage4",
          label: "Stage 4 · Spreading Smoke & Fire",
          showInfoCard: false,
        };
      }
      if (sec < 17.5) {
        return {
          key: "stage5",
          label: "Stage 5 · Impact Winter",
          showInfoCard: false,
        };
      }
      return {
        key: "stage6",
        label: "Stage 6 · Clearing & Recovery",
        showInfoCard: false,
      };
    };

    let prevShakeX = 0;
    let prevShakeY = 0;

    const animate = (now) => {
      if (runId !== impactRunIdRef.current || viewer.isDestroyed()) return;
      elapsedSec = (now - startTime) / 1000;

      const stage = getStageInfo(elapsedSec);
      if (stage.key !== lastStageKey) {
        lastStageKey = stage.key;
        if (onChicxulubStageChangeRef.current) {
          onChicxulubStageChangeRef.current(stage);
        }
      }

      // Subtle damped camera micro-shake on strike (8.5s -> 9.2s)
      if (elapsedSec >= 8.5 && elapsedSec <= 9.2) {
        const dt = elapsedSec - 8.5;
        const amp = Math.exp(-6.2 * dt) * 120000;
        const nextX = Math.sin(dt * 44) * amp;
        const nextY = Math.cos(dt * 57) * amp * 0.7;
        viewer.camera.moveRight(nextX - prevShakeX);
        viewer.camera.moveUp(nextY - prevShakeY);
        prevShakeX = nextX;
        prevShakeY = nextY;
      } else if (prevShakeX !== 0 || prevShakeY !== 0) {
        viewer.camera.moveRight(-prevShakeX);
        viewer.camera.moveUp(-prevShakeY);
        prevShakeX = 0;
        prevShakeY = 0;
      }

      // Stage 4 (8.5->12.5s): dim brightness -> 0.72
      // Stage 5 (12.5->17.5s): dim brightness 0.72 -> 0.35, saturation -> 0.25, CSS haze 0 -> 1 (hold ~2.5s)
      // Stage 6 (17.5->22.0s): restore brightness -> base, saturation -> base, CSS haze 1 -> 0
      let targetBrightRatio = 0; // 0 = base, 1 = 0.72, 2 = 0.35
      let hazeOpacity = 0;
      let satDrop = 0;

      if (elapsedSec >= 8.5 && elapsedSec < 12.5) {
        const t = smooth01((elapsedSec - 8.5) / 4.0);
        targetBrightRatio = t; // base -> 0.72
        satDrop = t * 0.25;
      } else if (elapsedSec >= 12.5 && elapsedSec < 17.5) {
        // Ramp into full Impact Winter (12.5 -> 14.6s) and hold ~2.5s (14.6 -> 17.5s)
        const t = smooth01((elapsedSec - 12.5) / 2.1);
        targetBrightRatio = 1 + t; // 0.72 -> 0.35
        satDrop = 0.25 + t * 0.75; // -> 0.25 final sat
        hazeOpacity = t;
      } else if (elapsedSec >= 17.5 && elapsedSec <= TOTAL_DURATION_SEC) {
        const rec = smooth01(
          (elapsedSec - 17.5) / (TOTAL_DURATION_SEC - 17.5)
        );
        targetBrightRatio = 2 * (1 - rec);
        satDrop = 1 - rec;
        hazeOpacity = 1 - rec;
      }

      for (const { layer, brightness, saturation } of savedState.baseLayers) {
        if (!layer || viewer.isDestroyed()) continue;
        const nextBright =
          targetBrightRatio <= 1
            ? brightness + (0.72 - brightness) * targetBrightRatio
            : 0.72 + (0.35 - 0.72) * (targetBrightRatio - 1);
        const nextSat = saturation + (0.25 - saturation) * satDrop;
        layer.brightness = Math.max(0.35, Math.min(1.05, nextBright));
        layer.saturation = Math.max(0.25, Math.min(1.3, nextSat));
      }

      // Wrap dusty winter haze strictly on the Earth's cloud layer (outer space stays pitch-black)
      const cloudsLayer = prehistoricPoolRef.current.get("__prehistoric_clouds__");
      if (cloudsLayer && savedState.clouds && !viewer.isDestroyed()) {
        cloudsLayer.show = true;
        cloudsLayer.alpha =
          savedState.clouds.alpha +
          (0.62 - savedState.clouds.alpha) * hazeOpacity;
        cloudsLayer.brightness =
          savedState.clouds.brightness +
          (0.45 - savedState.clouds.brightness) * hazeOpacity;
        cloudsLayer.saturation =
          savedState.clouds.saturation +
          (0.4 - savedState.clouds.saturation) * hazeOpacity;
      }

      if (elapsedSec >= TOTAL_DURATION_SEC) {
        cleanupImpact(savedState);
        if (onChicxulubCompleteRef.current) {
          onChicxulubCompleteRef.current();
        }
        return;
      }

      rafId = window.requestAnimationFrame(animate);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      impactRunIdRef.current += 1;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (prevShakeX !== 0 || prevShakeY !== 0) {
        if (!viewer.isDestroyed()) {
          viewer.camera.moveRight(-prevShakeX);
          viewer.camera.moveUp(-prevShakeY);
        }
      }
      cleanupImpact(savedState);
    };
  }, [isReady, chicxulubImpactKey]);

  // Slow, smooth 3D globe auto-rotation during timeline playback
  useEffect(() => {
    const viewer = viewerRef.current;
    const container = containerRef.current;
    if (!isReady || !isAutoRotating || !viewer || viewer.isDestroyed() || !container) {
      return undefined;
    }

    const canvas = viewer.scene.canvas;
    const SPIN_RATE_RAD_PER_SEC = 0.08; // ~1 full 360° turn every ~78 seconds
    let rafId = null;
    let lastTime = performance.now();
    let isInteracting = false;
    let wheelTimer = null;

    const handlePointerDown = () => {
      isInteracting = true;
    };
    const handlePointerUp = () => {
      isInteracting = false;
    };
    const handleWheelPause = () => {
      isInteracting = true;
      if (wheelTimer) clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => {
        isInteracting = false;
      }, 400);
    };

    canvas.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    container.addEventListener("wheel", handleWheelPause, {
      passive: true,
      capture: true,
    });

    const spin = (now) => {
      if (viewer.isDestroyed()) return;
      const dtSec = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      if (!isInteracting) {
        viewer.camera.rotate(Cartesian3.UNIT_Z, -SPIN_RATE_RAD_PER_SEC * dtSec);
      }

      rafId = window.requestAnimationFrame(spin);
    };

    rafId = window.requestAnimationFrame(spin);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (wheelTimer) clearTimeout(wheelTimer);
      canvas.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      container.removeEventListener("wheel", handleWheelPause, { capture: true });
    };
  }, [isReady, isAutoRotating, containerRef]);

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
