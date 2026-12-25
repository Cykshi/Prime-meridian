import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./layouts/AppShell";
import HomePage from "./pages/HomePage";
import ModernEarthPage from "./pages/ModernEarthPage";
import AncientEarthPage from "./pages/AncientEarthPage";
import PrehistoricEarthPage from "./pages/PrehistoricEarthPage";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/modern" element={<ModernEarthPage />} />
          <Route path="/ancient" element={<AncientEarthPage />} />
          <Route path="/prehistoric" element={<PrehistoricEarthPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
