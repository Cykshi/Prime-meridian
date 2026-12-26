import Card from "../components/ui/Card";
import StatusBanner from "../components/ui/StatusBanner";

function ModulePlaceholderPage({
  category,
  title,
  description,
  dataSource,
  icon: Icon,
}) {
  return (
    <div className="flex h-full w-full items-center justify-center overflow-y-auto px-4 py-16 sm:px-8 lg:pl-84 lg:pr-8">
      <div className="flex w-full max-w-2xl flex-col gap-4">
        <header>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            {category}
          </p>
          <h1 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
            {title}
          </h1>
        </header>

        <StatusBanner
          variant="info"
          title="Module Scheduled for Phase 3+"
          message={`Backend integration planned: ${dataSource}.`}
        />

        <Card
          title={title}
          subtitle={description}
          className="border-white/10 bg-slate-950/65"
        >
          <div className="flex h-56 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-slate-900/50 p-6 text-center">
            {Icon && <Icon size={32} className="mb-3 text-emerald-400" />}
            <p className="text-sm font-semibold text-white">{title} Workspace</p>
            <p className="mt-1 max-w-md text-xs text-slate-400">{description}</p>
          </div>
        </Card>
      </div>
    </div>
  );
}

export default ModulePlaceholderPage;
