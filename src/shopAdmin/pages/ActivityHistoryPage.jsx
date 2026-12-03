import { useEffect, useState } from "react";
import { CircleDollarSign, Package2, ScanBarcode, Tag, PlusCircle } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";

const ACTION_META = {
  price_changed: { icon: CircleDollarSign, dot: "bg-olive", label: "Price changed" },
  cost_changed: { icon: Tag, dot: "bg-amber-500", label: "Cost changed" },
  stock_adjusted: { icon: Package2, dot: "bg-olive", label: "Stock adjusted" },
  barcode_added: { icon: ScanBarcode, dot: "bg-sky-500", label: "Barcode added" },
  variant_added: { icon: PlusCircle, dot: "bg-olive", label: "New variant added" },
  bundle_created: { icon: PlusCircle, dot: "bg-olive", label: "Bundle created" },
};

const FILTERS = [
  { value: "", label: "All Activities" },
  { value: "price_changed", label: "Price Changes" },
  { value: "cost_changed", label: "Cost Changes" },
  { value: "stock_adjusted", label: "Stock Adjustments" },
  { value: "barcode_added", label: "Barcode Added" },
];

export default function ActivityHistoryPage() {
  const { token } = useAuth();
  const [logs, setLogs] = useState([]);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiService.getAllActivity(token, filter ? { action: filter } : {})
      .then((data) => { if (!cancelled) setLogs(data.data ?? data); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [token, filter]);

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-semibold text-charcoal">Activity History</h1>
        <select className="field-input w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
          {FILTERS.map((f) => (
            <option key={f.value} value={f.value}>{f.label}</option>
          ))}
        </select>
      </div>

      <div className="card mt-4 hover:shadow-none">
        <ul className="divide-y divide-charcoal/5">
          {!loading && logs.map((log) => {
            const meta = ACTION_META[log.action] ?? { icon: PlusCircle, dot: "bg-charcoal/30", label: log.action };
            const Icon = meta.icon;
            return (
              <li key={log.id} className="flex items-start gap-3 py-4">
                <span className={`mt-1 h-2.5 w-2.5 flex-shrink-0 rounded-full ${meta.dot}`} />
                <Icon size={16} className="mt-0.5 flex-shrink-0 text-charcoal/40" />
                <div className="flex-1">
                  <div className="text-sm font-medium text-charcoal">
                    {log.description ?? meta.label}
                    {log.product?.name && <span className="text-charcoal/50"> — {log.product.name}</span>}
                  </div>
                  <div className="mt-0.5 text-xs text-charcoal/50">
                    {new Date(log.created_at).toLocaleDateString()}{" "}
                    {new Date(log.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    {" · by "}{log.user?.name ?? "System"}
                  </div>
                </div>
              </li>
            );
          })}
          {!loading && logs.length === 0 && (
            <li className="py-8 text-center text-sm text-charcoal/50">No activity yet.</li>
          )}
          {loading && <li className="py-8 text-center text-sm text-charcoal/50">Loading…</li>}
        </ul>
      </div>
    </div>
  );
}
