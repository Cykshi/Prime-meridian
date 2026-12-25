import { Trees } from "lucide-react";
import Card from "../components/ui/Card";

function PrehistoricEarthPage() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
          Paleogeography & Ecosystems
        </p>
        <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
          Prehistoric Earth
        </h1>
      </header>

      <Card
        title="Prehistoric Environment Explorer"
        subtitle="Reconstructed prehistoric geography, climate, and biomes"
      >
        <div className="flex h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-6 text-center">
          <Trees size={32} className="mb-3 text-cyan-400" />
          <p className="text-sm font-semibold text-white">
            Prehistoric Earth Reconstruction Canvas
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-400">
            Prepared for reconstructed paleogeographic maps, climate indicators,
            and interactive student learning guides.
          </p>
        </div>
      </Card>
    </div>
  );
}

export default PrehistoricEarthPage;
