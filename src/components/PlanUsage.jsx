export default function PlanUsage({ label, used, limit }) {
  if (used == null) return null;

  const limited = limit != null;
  const reached = limited && Number(used) >= Number(limit);

  return (
    <span className={`mt-1 inline-flex rounded-full px-3 py-1 text-xs font-medium ${
      reached ? "bg-coral/10 text-coral" : "bg-charcoal/5 text-charcoal/60"
    }`}>
      {label}: {Number(used).toLocaleString()} / {limited ? Number(limit).toLocaleString() : "Unlimited"}
    </span>
  );
}
