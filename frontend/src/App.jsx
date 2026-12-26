import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import {
  Activity,
  CloudLightning,
  CloudRain,
  Flame,
  Leaf,
  Mountain,
  Radar,
  Rocket,
  Sun,
  Thermometer,
  Wind,
} from "lucide-react";
import AppShell from "./layouts/AppShell";
import HomePage from "./pages/HomePage";
import ModernEarthPage from "./pages/ModernEarthPage";
import AncientEarthPage from "./pages/AncientEarthPage";
import PrehistoricEarthPage from "./pages/PrehistoricEarthPage";
import ModulePlaceholderPage from "./pages/ModulePlaceholderPage";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<HomePage />} />

          {/* Earth Explorer */}
          <Route path="/explorer/modern" element={<ModernEarthPage />} />
          <Route path="/explorer/ancient" element={<AncientEarthPage />} />
          <Route path="/explorer/prehistoric" element={<PrehistoricEarthPage />} />

          {/* Live Hazards */}
          <Route
            path="/hazards/volcanoes"
            element={
              <ModulePlaceholderPage
                category="Live Hazards"
                title="Active Volcanoes"
                description="Track global volcanic eruptions, ash plumes, and thermal alerts."
                dataSource="NASA EONET & Smithsonian Global Volcanism Program"
                icon={Mountain}
              />
            }
          />
          <Route
            path="/hazards/wildfires"
            element={
              <ModulePlaceholderPage
                category="Live Hazards"
                title="Wildfires"
                description="Monitor near-real-time fire hotspots and thermal anomalies worldwide."
                dataSource="NASA FIRMS (VIIRS / MODIS)"
                icon={Flame}
              />
            }
          />
          <Route
            path="/hazards/earthquakes"
            element={
              <ModulePlaceholderPage
                category="Live Hazards"
                title="Earthquakes"
                description="Explore recent seismic events, magnitudes, and tectonic fault zones."
                dataSource="USGS Earthquake Hazards Feed"
                icon={Activity}
              />
            }
          />
          <Route
            path="/hazards/storms"
            element={
              <ModulePlaceholderPage
                category="Live Hazards"
                title="Storms & Floods"
                description="Observe active cyclones, severe storms, and satellite flood extents."
                dataSource="NASA EONET & ISRO MOSDAC"
                icon={CloudLightning}
              />
            }
          />

          {/* Atmosphere & Climate */}
          <Route
            path="/atmosphere/aqi"
            element={
              <ModulePlaceholderPage
                category="Atmosphere & Climate"
                title="Air Quality"
                description="Inspect regional air quality index (AQI) and atmospheric particulates."
                dataSource="WAQI & NASA GIBS Aerosol Optical Depth"
                icon={Wind}
              />
            }
          />
          <Route
            path="/atmosphere/weather"
            element={
              <ModulePlaceholderPage
                category="Atmosphere & Climate"
                title="Weather & Temp"
                description="Analyze surface temperatures, wind fields, and local weather trends."
                dataSource="Open-Meteo & NASA POWER"
                icon={Thermometer}
              />
            }
          />
          <Route
            path="/atmosphere/precipitation"
            element={
              <ModulePlaceholderPage
                category="Atmosphere & Climate"
                title="Precipitation"
                description="Visualize global rainfall rates, monsoon patterns, and moisture anomalies."
                dataSource="NASA GPM IMERG & Open-Meteo"
                icon={CloudRain}
              />
            }
          />
          <Route
            path="/atmosphere/vegetation"
            element={
              <ModulePlaceholderPage
                category="Atmosphere & Climate"
                title="Vegetation"
                description="Study global NDVI plant health, forest cover, and seasonal greenness."
                dataSource="NASA GIBS MODIS NDVI & ISRO Bhuvan"
                icon={Leaf}
              />
            }
          />

          {/* Space & Orbital */}
          <Route
            path="/space/tracks"
            element={
              <ModulePlaceholderPage
                category="Space & Orbital"
                title="Satellite Tracks"
                description="Follow live orbital ground tracks for Earth observation satellites."
                dataSource="CelesTrak TLE & ISRO/NASA Earth Observation Catalog"
                icon={Radar}
              />
            }
          />
          <Route
            path="/space/missions"
            element={
              <ModulePlaceholderPage
                category="Space & Orbital"
                title="Missions"
                description="Learn about NASA and ISRO Earth-observing missions and instruments."
                dataSource="NASA & ISRO Mission Datasets"
                icon={Rocket}
              />
            }
          />
          <Route
            path="/space/weather"
            element={
              <ModulePlaceholderPage
                category="Space & Orbital"
                title="Space Weather"
                description="Monitor solar flares, geomagnetic storms, and auroral activity."
                dataSource="NASA DONKI & NOAA SWPC"
                icon={Sun}
              />
            }
          />

          {/* Compatibility redirects & fallback */}
          <Route path="/modern" element={<Navigate to="/explorer/modern" replace />} />
          <Route path="/ancient" element={<Navigate to="/explorer/ancient" replace />} />
          <Route path="/prehistoric" element={<Navigate to="/explorer/prehistoric" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
