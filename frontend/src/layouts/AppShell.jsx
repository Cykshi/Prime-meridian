import { useCallback, useState } from "react";
import { Outlet } from "react-router-dom";
import Sidebar from "../components/navigation/Sidebar";

const SIDEBAR_STORAGE_KEY = "pm_sidebar_open";

function readSavedSidebarOpen() {
  try {
    const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    return saved === null ? true : saved === "true";
  } catch {
    return true;
  }
}

function saveSidebarOpen(nextOpen) {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(nextOpen));
  } catch {
    // Ignore storage errors in private browsing or restricted contexts
  }
}

function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(readSavedSidebarOpen);

  const handleToggleSidebar = useCallback(() => {
    setSidebarOpen((prev) => {
      const next = !prev;
      saveSidebarOpen(next);
      return next;
    });
  }, []);

  const handleCloseSidebar = useCallback(() => {
    setSidebarOpen(false);
    saveSidebarOpen(false);
  }, []);

  return (
    <div className="fixed inset-0 h-screen w-screen overflow-hidden bg-slate-950 text-slate-100">
      {/* Full-bleed viewport layer — locked permanently at 100vw x 100vh with zero layout shift */}
      <main className="fixed inset-0 h-screen w-screen">
        <Outlet context={{ sidebarOpen }} />
      </main>

      {/* Pure fixed overlay drawer layer floating cleanly above the Cesium globe and all HUDs */}
      <Sidebar
        isOpen={sidebarOpen}
        onToggle={handleToggleSidebar}
        onClose={handleCloseSidebar}
      />
    </div>
  );
}

export default AppShell;
