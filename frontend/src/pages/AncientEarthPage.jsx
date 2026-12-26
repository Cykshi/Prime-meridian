import { Mountain } from "lucide-react";
import Card from "../components/ui/Card";

function AncientEarthPage() {
  return (
    <div className="flex h-full w-full items-center justify-center overflow-y-auto px-4 py-16 sm:px-8 lg:pr-8 lg:pl-84">
      <div className="flex w-full max-w-2xl flex-col gap-4">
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
          className="border-white/10 bg-slate-950/65"
        >
          <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-slate-900/50 p-6 text-center">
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
    </div>
  );
}

export default AncientEarthPage;
