import { useCallback, useEffect, useRef, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "../components/navigation/Sidebar";

const SIDEBAR_STORAGE_KEY = "pm_sidebar_open";

function readSavedSidebarOpen() {
  try {
    const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
    return saved === null ? false : saved === "true";
  } catch {
    return false;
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
  const { pathname } = useLocation();
  const isOverview = pathname === "/";
  const prevPathRef = useRef(pathname);
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    pathname === "/" ? false : readSavedSidebarOpen()
  );

  // Start collapsed whenever landing on Overview so the hero, physics cards & news grid span 100% width
  useEffect(() => {
    if (prevPathRef.current !== pathname) {
      prevPathRef.current = pathname;
      if (pathname === "/") {
        const id = window.requestAnimationFrame(() => setSidebarOpen(false));
        return () => window.cancelAnimationFrame(id);
      }
    }
    return undefined;
  }, [pathname]);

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

      {/* Pure fixed overlay drawer floating cleanly above Overview and all 3D globes */}
      <Sidebar
        isOpen={sidebarOpen}
        isOverview={isOverview}
        onToggle={handleToggleSidebar}
        onClose={handleCloseSidebar}
      />
    </div>
  );
}

export default AppShell;
