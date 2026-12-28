import { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./layouts/AppShell";

// Route-level code splitting keeps initial Overview load instant and defers CesiumJS / Three.js until visited
const HomePage = lazy(() => import("./pages/HomePage"));
const ModernPage = lazy(() => import("./pages/ModernPage"));
const AncientPage = lazy(() => import("./pages/AncientPage"));
const PrehistoricPage = lazy(() => import("./pages/PrehistoricPage"));
const HazardsPage = lazy(() => import("./pages/HazardsPage"));
const AtmospherePage = lazy(() => import("./pages/AtmospherePage"));
const SpaceOrbitalPage = lazy(() => import("./pages/SpaceOrbitalPage"));
const OuterSpacePage = lazy(() => import("./pages/OuterSpacePage"));
const CosmicHistoryPage = lazy(() => import("./pages/CosmicHistoryPage"));
const LiveSkyPage = lazy(() => import("./pages/LiveSkyPage"));

function RouteFallback() {
  return (
    <div className="flex h-screen w-screen items-center justify-center bg-[#03060c] text-slate-300">
      <div className="flex items-center gap-3 rounded-full border border-white/10 bg-[#070b14]/90 px-4 py-2 font-mono text-xs tracking-wider uppercase">
        <span className="h-2 w-2 animate-pulse rounded-full bg-sky-400" />
        <span>Loading Observatory Module…</span>
      </div>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<RouteFallback />}>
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
            <Route path="/cosmic-history" element={<CosmicHistoryPage />} />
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
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
