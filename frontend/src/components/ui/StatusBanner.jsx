import { AlertCircle, CheckCircle2, Info } from "lucide-react";

const STYLES = {
  info: {
    container: "border-sky-500/30 bg-sky-500/10 text-sky-200",
    Icon: Info,
  },
  success: {
    container: "border-emerald-500/30 bg-emerald-500/10 text-emerald-200",
    Icon: CheckCircle2,
  },
  error: {
    container: "border-rose-500/30 bg-rose-500/10 text-rose-200",
    Icon: AlertCircle,
  },
};

function StatusBanner({ variant = "info", title, message }) {
  const { container, Icon } = STYLES[variant] || STYLES.info;

  return (
    <div
      role="status"
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${container}`}
    >
      <Icon size={18} className="mt-0.5 shrink-0" />
      <div>
        {title && <p className="font-semibold">{title}</p>}
        {message && <p className="text-xs opacity-90">{message}</p>}
      </div>
    </div>
  );
}

export default StatusBanner;
