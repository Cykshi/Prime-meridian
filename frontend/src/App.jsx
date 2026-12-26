import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Radar, Rocket, Sun } from "lucide-react";
import AppShell from "./layouts/AppShell";
import HomePage from "./pages/HomePage";
import ModernEarthPage from "./pages/ModernEarthPage";
import AncientEarthPage from "./pages/AncientEarthPage";
import PrehistoricEarthPage from "./pages/PrehistoricEarthPage";
import HazardsPage from "./pages/HazardsPage";
import AtmospherePage from "./pages/AtmospherePage";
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
            element={<HazardsPage key="volcanoes" type="volcanoes" />}
          />
          <Route
            path="/hazards/wildfires"
            element={<HazardsPage key="wildfires" type="wildfires" />}
          />
          <Route
            path="/hazards/earthquakes"
            element={<HazardsPage key="earthquakes" type="earthquakes" />}
          />
          <Route
            path="/hazards/storms"
            element={<HazardsPage key="storms" type="storms" />}
          />

          {/* Atmosphere & Climate */}
          <Route
            path="/atmosphere/air-quality"
            element={<AtmospherePage key="air-quality" type="air-quality" />}
          />
          <Route
            path="/atmosphere/aqi"
            element={<Navigate to="/atmosphere/air-quality" replace />}
          />
          <Route
            path="/atmosphere/weather"
            element={<AtmospherePage key="weather" type="weather" />}
          />
          <Route
            path="/atmosphere/precipitation"
            element={<AtmospherePage key="precipitation" type="precipitation" />}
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
