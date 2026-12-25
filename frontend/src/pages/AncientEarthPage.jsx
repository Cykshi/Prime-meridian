import { Mountain } from "lucide-react";
import Card from "../components/ui/Card";

function AncientEarthPage() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
          Geological History & Tectonics
        </p>
        <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
          Ancient Earth
        </h1>
      </header>

      <Card
        title="Continental Evolution Explorer"
        subtitle="Geological timeline & plate reconstruction workspace"
      >
        <div className="flex h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-6 text-center">
          <Mountain size={32} className="mb-3 text-amber-400" />
          <p className="text-sm font-semibold text-white">
            Ancient Earth Reconstruction Canvas
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-400">
            Prepared for geological epoch timelines, supercontinent drift
            overlays, and AI-assisted student explanations.
          </p>
        </div>
      </Card>
    </div>
  );
}

export default AncientEarthPage;
