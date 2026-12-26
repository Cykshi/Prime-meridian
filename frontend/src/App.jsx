import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Rocket } from "lucide-react";
import AppShell from "./layouts/AppShell";
import HomePage from "./pages/HomePage";
import ModernEarthPage from "./pages/ModernEarthPage";
import AncientEarthPage from "./pages/AncientEarthPage";
import PrehistoricPage from "./pages/PrehistoricPage";
import HazardsPage from "./pages/HazardsPage";
import AtmospherePage from "./pages/AtmospherePage";
import SpacePage from "./pages/SpacePage";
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
          <Route path="/explorer/prehistoric" element={<PrehistoricPage />} />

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
            element={<SpacePage key="tracks" mode="iss" />}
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
            element={<SpacePage key="weather" mode="asteroids" />}
          />
          <Route
            path="/space/asteroids"
            element={<SpacePage key="asteroids" mode="asteroids" />}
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
