import { useState } from "react";
import { Outlet } from "react-router-dom";
import Sidebar from "../components/navigation/Sidebar";

function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="fixed inset-0 h-screen w-screen overflow-hidden bg-slate-950 text-slate-100">
      {/* Full-bleed viewport layer */}
      <main className="h-full w-full">
        <Outlet />
      </main>

      {/* Floating UI overlay layer — pointer-events-none so globe/map drags freely */}
      <div className="pointer-events-none fixed inset-0 z-30">
        <Sidebar
          isOpen={sidebarOpen}
          onToggle={() => setSidebarOpen((prev) => !prev)}
          onClose={() => setSidebarOpen(false)}
        />
      </div>
    </div>
  );
}

export default AppShell;
