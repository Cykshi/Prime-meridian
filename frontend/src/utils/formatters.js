export function formatMetric(value, unit = "") {
  if (value === null || value === undefined || value === "" || Number.isNaN(value)) {
    return "--";
  }
  return unit ? `${value}${unit}` : String(value);
}

export function formatUptime(seconds) {
  if (typeof seconds !== "number" || Number.isNaN(seconds) || seconds < 0) {
    return "--";
  }
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${secs}s`;
}
