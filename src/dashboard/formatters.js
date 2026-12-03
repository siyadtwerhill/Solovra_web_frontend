export function formatMoney(value, currency = "MMK") {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(value) || 0);
}

export function formatCompact(value) {
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(Number(value) || 0);
}

export function formatPct(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "";
  return `${Number(value) > 0 ? "+" : ""}${Number(value).toFixed(1)}%`;
}
