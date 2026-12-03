import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import apiService from "../../services/api";
import AttendanceClockCard from "../../features/attendance/AttendanceClockCard";
import MyScheduleCard from "../../features/attendance/MyScheduleCard";
import {
  AttentionList, ChartCard, ColumnChart, HorizontalBarChart, KpiCard, Meter,
  QuickActions, SalesAreaChart, SalesHourlyLineChart,
  ShareDonut, ShiftCard,
} from "../../dashboard/DashboardWidgets";
import { formatMoney } from "../../dashboard/formatters";

function DateRangeSelect({ value, onChange }) {
  return <label className="text-xs font-medium text-charcoal/55">Date range
    <select value={value} onChange={(event) => onChange(event.target.value)} className="mt-1 block rounded-lg border border-charcoal/10 bg-ivory px-3 py-2 text-sm text-charcoal focus:outline-none focus:ring-2 focus:ring-olive">
      <option value="today">Today</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option><option value="month">This month</option>
    </select>
  </label>;
}

function BranchSelect({ options, value, onChange }) {
  if (!options?.length) return null;
  return <label className="text-xs font-medium text-charcoal/55">Branch
    <select value={value} onChange={(event) => onChange(event.target.value)} className="mt-1 block max-w-56 rounded-lg border border-charcoal/10 bg-ivory px-3 py-2 text-sm text-charcoal focus:outline-none focus:ring-2 focus:ring-olive">
      <option value="">All branches</option>{options.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
    </select>
  </label>;
}

function DashboardSkeleton() {
  return <div className="space-y-4" aria-label="Loading dashboard"><div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{[1, 2, 3, 4].map((item) => <div key={item} className="h-24 animate-pulse rounded-xl bg-charcoal/10" />)}</div><div className="h-72 animate-pulse rounded-xl bg-charcoal/10" /><div className="grid gap-4 md:grid-cols-2"><div className="h-60 animate-pulse rounded-xl bg-charcoal/10" /><div className="h-60 animate-pulse rounded-xl bg-charcoal/10" /></div></div>;
}

function DashboardError({ message, retry }) {
  return <section role="alert" className="rounded-xl border border-coral/20 bg-coral/5 p-6 text-sm text-charcoal"><h2 className="font-medium">Dashboard unavailable</h2><p className="mt-1 text-charcoal/60">{message}</p><button type="button" onClick={retry} className="mt-4 inline-flex items-center gap-2 rounded-lg border border-charcoal/15 px-3 py-2 font-medium hover:bg-charcoal/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-olive"><RefreshCw size={14} />Try again</button></section>;
}

function SalesSummary({ sales }) {
  if (!sales) return null;
  return <ChartCard title="My sales today"><div className="grid grid-cols-3 gap-2"><div><p className="text-xl font-medium text-charcoal">{formatMoney(sales.value)}</p><p className="text-xs text-charcoal/50">Sales</p></div><div><p className="text-xl font-medium text-charcoal">{Number(sales.count).toLocaleString()}</p><p className="text-xs text-charcoal/50">Transactions</p></div><div><p className="text-xl font-medium text-charcoal">{formatMoney(sales.average)}</p><p className="text-xs text-charcoal/50">Average</p></div></div><Meter value={sales.value} goal={sales.goal} currency="MMK" /></ChartCard>;
}

function stockQty(value) {
  return Number(value ?? 0).toLocaleString(undefined, { maximumFractionDigits: 4 });
}

function StockPulse({ pulse }) {
  if (!pulse) return null;
  const low = pulse.low_stock ?? [];
  const fast = pulse.fast_moving ?? [];
  return <ChartCard title="Stock pulse">
    <div className="grid gap-5 md:grid-cols-2">
      <section>
        <h3 className="text-sm font-semibold text-charcoal">Low stock</h3>
        {low.length ? <ul className="mt-2 divide-y divide-charcoal/10">{low.map((item) => <li key={`${item.id}-${item.branch ?? "shop"}`} className="flex items-center justify-between gap-3 py-2 text-sm">
          <span className="min-w-0"><span className="block truncate font-medium text-charcoal">{item.name}</span><span className="text-xs text-charcoal/50">{item.branch || "All branches"}</span></span>
          <span className="shrink-0 text-right tabular-nums text-coral">{stockQty(item.current_stock)} {item.unit || "units"}<span className="block text-xs text-charcoal/45">reorder at {stockQty(item.reorder_level)}</span></span>
        </li>)}</ul> : <p className="mt-2 text-sm text-charcoal/45">No products below reorder level.</p>}
      </section>
      <section>
        <h3 className="text-sm font-semibold text-charcoal">Fast movers · selected range</h3>
        {fast.length ? <ul className="mt-2 divide-y divide-charcoal/10">{fast.map((item) => <li key={item.id} className="flex items-center justify-between gap-3 py-2 text-sm">
          <span className="min-w-0"><span className="block truncate font-medium text-charcoal">{item.name}</span><span className="text-xs text-charcoal/50">{Number(item.sale_count).toLocaleString()} sales · {stockQty(item.sold_quantity)} {item.unit || "units"} sold</span></span>
          <span className="shrink-0 text-right tabular-nums text-charcoal/70">{stockQty(item.current_stock)}<span className="block text-xs text-charcoal/45">in stock</span></span>
        </li>)}</ul> : <p className="mt-2 text-sm text-charcoal/45">No completed sales in this range.</p>}
      </section>
    </div>
    <p className="mt-3 text-xs text-charcoal/40">Sold and on-hand quantities use each product’s base unit. Reorder warnings use that product’s configured stock threshold.</p>
  </ChartCard>;
}

export default function DashboardPage() {
  const { token, logout } = useAuth();
  const [data, setData] = useState(null);
  const [range, setRange] = useState("today");
  const [branchId, setBranchId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true); else setLoading(true);
    setError("");
    try {
      const filters = { range, ...(branchId ? { branch_id: branchId } : {}) };
      setData(await apiService.getDashboard(token, filters));
    } catch (cause) {
      setError(cause.status === 403 ? "Your dashboard access could not be verified. Contact the shop owner." : cause.message || "Please try again in a moment.");
      if (cause.status === 401) logout();
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, range, branchId, logout]);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => load(), 0);
    const interval = window.setInterval(() => load(true), 60_000);
    const focus = () => load(true);
    window.addEventListener("focus", focus);
    return () => { window.clearTimeout(initialLoad); window.clearInterval(interval); window.removeEventListener("focus", focus); };
  }, [load]);

  if (loading && !data) return <DashboardSkeleton />;
  if (error && !data) return <DashboardError message={error} retry={() => load()} />;

  const scope = data?.scope ?? {};
  const widgets = data?.widgets ?? {};
  const staffLayout = scope.role === "staff";
  const ownerLayout = scope.role === "shop_owner";
  const currency = scope.currency || "MMK";
  const kpis = widgets.kpis ?? [];

  return <div className="min-w-0 space-y-4">
    {error && <p role="alert" className="rounded-lg border border-coral/20 bg-coral/5 px-3 py-2 text-sm text-coral">{error}</p>}
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="text-xs font-medium text-olive-dark">Solvera Retail</p><h1 className="mt-1 text-2xl font-medium text-charcoal">Dashboard</h1><p className="mt-1 text-sm text-charcoal/50">{scope.branch_id ? "Branch activity" : "Business activity"} · {scope.timezone || "Asia/Yangon"}</p></div>
      <div className="flex flex-wrap items-end gap-3"><DateRangeSelect value={range} onChange={setRange} /><BranchSelect options={scope.branch_options} value={branchId} onChange={setBranchId} /><button type="button" onClick={() => load(true)} aria-label="Refresh dashboard" disabled={refreshing} className="mb-0.5 rounded-lg border border-charcoal/10 bg-ivory p-2.5 text-charcoal/60 hover:bg-charcoal/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-olive disabled:opacity-50"><RefreshCw size={16} className={refreshing ? "animate-spin" : ""} /></button></div>
    </header>

    {!staffLayout && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">{kpis.map((item) => <KpiCard key={item.key} item={item} currency={currency} />)}</div>}

    {ownerLayout && <>
      <ChartCard title="Sales trend"><SalesAreaChart trend={widgets.sales_trend} currency={currency} /></ChartCard>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        {widgets.sales_by_branch && <ChartCard title="Sales by branch"><ColumnChart data={widgets.sales_by_branch} labelKey="branch" titleLabel="Sales by branch" currency={currency} /></ChartCard>}
        {widgets.payment_methods && <ChartCard title="Payment methods"><ShareDonut data={widgets.payment_methods} nameKey="method" currency={currency} /></ChartCard>}
      </div>
      <StockPulse pulse={widgets.stock_pulse} />
      {kpis.some((item) => ["gross_profit", "net_profit"].includes(item.key)) && <p className="text-xs text-charcoal/45">Estimated profit uses current product cost prices; historical cost snapshots are not stored.</p>}
      {widgets.attention && <ChartCard title="Needs attention"><AttentionList items={widgets.attention} /></ChartCard>}
    </>}

    {!ownerLayout && !staffLayout && <>
      {scope.role === "branch_head" && <div className="grid min-w-0 gap-4 lg:grid-cols-2"><ChartCard title="My attendance"><AttendanceClockCard /></ChartCard><ChartCard title="My schedule"><MyScheduleCard /></ChartCard></div>}
      {widgets.team_attendance && <ChartCard title="Team attendance"><div className="grid grid-cols-3 gap-3 text-center"><div><p className="text-2xl font-medium text-charcoal">{widgets.team_attendance.present}</p><p className="text-xs text-charcoal/50">Present</p></div><div><p className="text-2xl font-medium text-charcoal">{widgets.team_attendance.scheduled}</p><p className="text-xs text-charcoal/50">Scheduled</p></div><div><p className="text-2xl font-medium text-amber-700">{widgets.team_attendance.late}</p><p className="text-xs text-charcoal/50">Late</p></div></div></ChartCard>}
      {widgets.sales_by_hour && <ChartCard title="Sales by hour"><ColumnChart data={widgets.sales_by_hour} titleLabel="Sales by hour" currency={currency} /></ChartCard>}
      <StockPulse pulse={widgets.stock_pulse} />
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        {widgets.top_products && <ChartCard title="Top products"><HorizontalBarChart data={widgets.top_products} currency={currency} /></ChartCard>}
        {widgets.sales_by_cashier && <ChartCard title="Sales by cashier"><ShareDonut data={widgets.sales_by_cashier} nameKey="name" currency={currency} ariaLabel="Sales share by cashier" /></ChartCard>}
        {widgets.payment_methods && <ChartCard title="Payment methods"><ShareDonut data={widgets.payment_methods} nameKey="method" currency={currency} /></ChartCard>}
        {widgets.attention && <ChartCard title="Needs attention"><AttentionList items={widgets.attention} /></ChartCard>}
      </div>
    </>}

    {staffLayout && <>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2"><ChartCard title="My attendance"><AttendanceClockCard /></ChartCard>{widgets.shift && <ChartCard title="My shift"><ShiftCard shift={widgets.shift} /></ChartCard>}<SalesSummary sales={widgets.my_sales} /></div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2"><ChartCard title="My sales by hour"><SalesHourlyLineChart data={widgets.my_sales_by_hour} currency={currency} /></ChartCard>{widgets.my_payment_methods && <ChartCard title="My payment methods"><ShareDonut data={widgets.my_payment_methods} nameKey="method" currency={currency} /></ChartCard>}</div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">{widgets.leave && <ChartCard title="My leave"><div className="space-y-2"><p className="text-2xl font-medium text-charcoal">{widgets.leave.balance_days.toLocaleString()} days remaining</p>{widgets.leave.pending.length ? <ul className="divide-y divide-charcoal/10">{widgets.leave.pending.map((item) => <li key={item.id} className="py-2 text-sm text-charcoal/65">{item.type_name} · {item.start_date} to {item.end_date} · waiting for approval</li>)}</ul> : <p className="text-sm text-charcoal/50">No leave requests waiting for approval.</p>}</div></ChartCard>}{widgets.quick_actions && <ChartCard title="Quick actions"><QuickActions actions={widgets.quick_actions} /></ChartCard>}</div>
    </>}
  </div>;
}
