function MetricTile({ icon: Icon, label, value, hint }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 transition-colors hover:border-emerald-500/40">
      <div className="mb-2 flex items-center gap-2.5">
        {Icon && (
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
            <Icon size={16} />
          </div>
        )}
        <span className="text-xs font-medium text-slate-400">{label}</span>
      </div>
      <p className="text-xl font-bold tracking-tight text-white">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export default MetricTile;
