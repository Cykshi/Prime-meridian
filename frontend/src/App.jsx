import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./layouts/AppShell";
import HomePage from "./pages/HomePage";
import ModernPage from "./pages/ModernPage";
import AncientPage from "./pages/AncientPage";
import PrehistoricPage from "./pages/PrehistoricPage";
import HazardsPage from "./pages/HazardsPage";
import AtmospherePage from "./pages/AtmospherePage";
import SpaceOrbitalPage from "./pages/SpaceOrbitalPage";
import OuterSpacePage from "./pages/OuterSpacePage";
import LiveSkyPage from "./pages/LiveSkyPage";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<HomePage />} />

          {/* Earth Explorer */}
          <Route path="/explorer/modern" element={<ModernPage />} />
          <Route path="/explorer/ancient" element={<AncientPage />} />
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

          {/* Space & Orbital (Solar System + Outer Space) + Live Sky */}
          <Route path="/space" element={<SpaceOrbitalPage />} />
          <Route path="/solar-system" element={<SpaceOrbitalPage />} />
          <Route path="/space/outer-space" element={<OuterSpacePage />} />
          <Route path="/outer-space" element={<OuterSpacePage />} />
          <Route path="/space/live-sky" element={<LiveSkyPage />} />
          <Route path="/space/tracks" element={<Navigate to="/space" replace />} />
          <Route path="/space/missions" element={<Navigate to="/space" replace />} />
          <Route path="/space/weather" element={<Navigate to="/space" replace />} />
          <Route path="/space/asteroids" element={<Navigate to="/space" replace />} />

          {/* Compatibility redirects & fallback */}
          <Route path="/modern" element={<Navigate to="/explorer/modern" replace />} />
          <Route path="/ancient" element={<Navigate to="/explorer/ancient" replace />} />
          <Route path="/prehistoric" element={<Navigate to="/explorer/prehistoric" replace />} />
          <Route path="/live-sky" element={<Navigate to="/space/live-sky" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
