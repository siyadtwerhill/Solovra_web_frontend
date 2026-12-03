import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, FileBarChart2, RefreshCw } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import apiService from "../../services/api";
import { formatMMK, tenderLabel } from "../../utils/currency";

const today = new Date();
const dateInput = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const firstDay = dateInput(new Date(today.getFullYear(), today.getMonth(), 1));
const todayString = dateInput(today);
const filterControlClass = "mt-1 block w-full rounded-field border border-charcoal/15 bg-ivory px-3 py-2 text-sm text-charcoal focus:outline-none focus-visible:ring-2 focus-visible:ring-olive";

function readable(value, key) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  if (key === "payment_method") return tenderLabel(String(value));
  if (/(sales|amount|total|subtotal|discount|revenue|profit|cost|balance|expense|paid|due|valuation)/i.test(key ?? "")) return formatMMK(value);
  if (typeof value === "number") return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (typeof value === "string" && /^-?\d+\.\d+$/.test(value)) {
    return value.replace(/0+$/, "").replace(/\.$/, "");
  }
  return String(value);
}

function labelFor(key) {
  const english = ({ payment_method: "Payment method", transactions: "Transactions", branch_name: "Branch", cashier: "Cashier", product_name: "Product", total_sales: "Sales", sales: "Sales", quantity: "Quantity", units_sold: "Units sold", date: "Date", attendance_date: "Date" })[key]
    ?? key.replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());
  const burmese = ({ payment_method: "ငွေပေးချေမှုနည်းလမ်း", transactions: "အရောင်းအဝယ်အရေအတွက်", branch_name: "ဆိုင်ခွဲ", cashier: "ငွေကိုင်", product_name: "ကုန်ပစ္စည်း", total_sales: "ရောင်းအား", sales: "ရောင်းအား", quantity: "အရေအတွက်", units_sold: "ရောင်းရသည့်ယူနစ်", date: "ရက်စွဲ", attendance_date: "ရက်စွဲ" })[key]
    ?? english;
  return `${english} / ${burmese}`;
}

export default function ReportsPage() {
  const { token } = useAuth();
  const location = useLocation();
  const pathPart = location.pathname.split("/").filter(Boolean).at(-1);
  const [catalog, setCatalog] = useState([]);
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [familyKey, setFamilyKey] = useState(pathPart === "reports" ? "" : pathPart);
  const [slug, setSlug] = useState("");
  const [from, setFrom] = useState(firstDay);
  const [to, setTo] = useState(todayString);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let live = true;
    apiService.getReportCatalog(token)
      .then((families) => {
        if (!live) return;
        setCatalog(families.families ?? []);
        setBranches(families.branches ?? []);
        const matching = (families.families ?? []).find((family) => family.key === pathPart) ?? families.families?.[0];
        if (matching) {
          setFamilyKey(matching.key);
          setSlug((current) => matching.reports.some((item) => item.slug === current) ? current : matching.reports[0]?.slug ?? "");
        }
      })
      .catch((cause) => live && setError(cause.message || "Could not load report access."));
    return () => { live = false; };
  }, [token, pathPart]);

  const family = useMemo(() => catalog.find((item) => item.key === familyKey), [catalog, familyKey]);
  const selectedReport = family?.reports.find((item) => item.slug === slug);

  const loadReport = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setError("");
    try {
      setData(await apiService.getReport(token, slug, { from, to, ...(branchId ? { branch_id: branchId } : {}) }));
    } catch (cause) {
      setData(null);
      setError(cause.message || "Could not load this report.");
    } finally {
      setLoading(false);
    }
  }, [token, slug, from, to, branchId]);

  useEffect(() => {
    const timer = window.setTimeout(() => loadReport(), 0);
    return () => window.clearTimeout(timer);
  }, [loadReport]);

  async function exportCsv() {
    setExporting(true);
    setError("");
    try {
      const blob = await apiService.downloadReport(token, slug, { from, to, ...(branchId ? { branch_id: branchId } : {}) });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${slug}-${from}-to-${to}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause.message || "Could not export this report.");
    } finally {
      setExporting(false);
    }
  }

  const rows = data?.rows ?? [];
  const columns = rows.length ? Object.keys(rows[0]).slice(0, 12) : [];

  return (
    <main className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-olive"><FileBarChart2 size={18} /><span className="text-xs font-semibold uppercase tracking-wider">Reports</span></div>
          <h1 className="mt-1 font-display text-2xl font-semibold text-charcoal">{selectedReport?.label || "Report center"}</h1>
          <p className="mt-1 text-sm text-charcoal/55">Filter a date range, review scoped results, and export the current report as CSV.</p>
        </div>
        <button type="button" onClick={exportCsv} disabled={!slug || exporting} className="inline-flex items-center gap-2 rounded-field bg-olive px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
          <Download size={16} />{exporting ? "Exporting…" : "Export CSV"}
        </button>
      </header>

      <section className="grid gap-3 rounded-card border border-charcoal/10 bg-ivory p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-xs font-medium text-charcoal/60">Report family
          <select value={familyKey} onChange={(event) => { const next = catalog.find((item) => item.key === event.target.value); setFamilyKey(next?.key ?? ""); setSlug(next?.reports[0]?.slug ?? ""); }} className={filterControlClass}>
            {catalog.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-charcoal/60">Report
          <select value={slug} onChange={(event) => setSlug(event.target.value)} className={filterControlClass}>
            {(family?.reports ?? []).map((item) => <option key={item.slug} value={item.slug}>{item.label}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-charcoal/60">From
          <input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} className={filterControlClass} />
        </label>
        <label className="text-xs font-medium text-charcoal/60">To
          <input type="date" value={to} min={from} max={todayString} onChange={(event) => setTo(event.target.value)} className={filterControlClass} />
        </label>
        {branches.length > 1 && <label className="text-xs font-medium text-charcoal/60">Branch
          <select value={branchId} onChange={(event) => setBranchId(event.target.value)} className={filterControlClass}>
            <option value="">All branches</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select>
        </label>}
      </section>

      {error && <div role="alert" className="rounded-field border border-coral/20 bg-coral/5 px-4 py-3 text-sm text-coral">{error}</div>}
      {data?.note && <div className="rounded-field border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-charcoal">{data.note}</div>}

      <section className="overflow-hidden rounded-card border border-charcoal/10 bg-ivory">
        <div className="flex items-center justify-between border-b border-charcoal/10 px-4 py-3">
          <div><h2 className="font-semibold text-charcoal">{selectedReport?.label || "Report results"}</h2><p className="mt-0.5 text-xs text-charcoal/50">{data?.filters?.from} to {data?.filters?.to} · {rows.length.toLocaleString()} rows</p></div>
          <button type="button" onClick={loadReport} disabled={loading} aria-label="Refresh report" className="rounded-field p-2 text-charcoal/60 hover:bg-charcoal/5 disabled:opacity-50"><RefreshCw size={16} className={loading ? "animate-spin" : ""} /></button>
        </div>
        {loading ? <div className="space-y-3 p-5" aria-label="Loading report"><div className="h-4 w-1/3 animate-pulse rounded bg-charcoal/10" /><div className="h-24 animate-pulse rounded bg-charcoal/5" /></div> : rows.length ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
          <thead className="bg-charcoal/[0.03] text-xs uppercase tracking-wide text-charcoal/55"><tr>{columns.map((column) => <th key={column} className="whitespace-nowrap px-4 py-3 font-semibold">{labelFor(column)}</th>)}</tr></thead>
              <tbody className="divide-y divide-charcoal/10">{rows.map((row, index) => <tr key={row.id ?? `${slug}-${index}`} className="hover:bg-charcoal/[0.025]">{columns.map((column) => <td key={column} className="max-w-xs whitespace-nowrap px-4 py-3 text-charcoal/80">{readable(row[column], column)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        ) : <div className="p-10 text-center"><p className="font-medium text-charcoal">{loading ? "Loading report…" : "No results for this range"}</p><p className="mt-1 text-sm text-charcoal/50">Try widening the dates or choosing another report.</p></div>}
      </section>
    </main>
  );
}
