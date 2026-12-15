import { useCallback, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, Calendar, DollarSign, Receipt, RefreshCw, ShoppingCart, TrendingUp } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";

const formatMoney = (n) => (n == null ? "0 MMK" : `${Number(n).toLocaleString("en-US")} MMK`);
const formatCount = (n) => Number(n || 0).toLocaleString("en-US");

function formatWhen(value) {
  if (!value) return "—";
  const date = new Date(value);
  const sameDay = date.toDateString() === new Date().toDateString();
  const time = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return sameDay ? `Today, ${time}` : `${date.toLocaleDateString([], { day: "numeric", month: "short" })}, ${time}`;
}

export default function SalesOverviewPage() {
  const { token, logout } = useAuth();
  const { isUnrestricted } = usePermissions();
  const { pathname } = useLocation();
  const accountCode = pathname.split("/")[1];
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [branches, setBranches] = useState([]);
  const [branchFilter, setBranchFilter] = useState("");

  // Owners can scope the overview to one branch; staff are locked server-side.
  useEffect(() => {
    if (!isUnrestricted) return;
    apiService.getBranches(token)
      .then((res) => {
        const list = res?.branches ?? res?.data ?? (Array.isArray(res) ? res : []);
        setBranches(list.filter((b) => b.is_active !== false && b.is_active !== 0));
      })
      .catch(() => {});
  }, [token, isUnrestricted]);

  // Keeps the previous numbers on screen while refreshing, so the page doesn't flash empty.
  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await apiService.getSalesOverview(token, branchFilter ? { branch_id: branchFilter } : {}));
      setUpdatedAt(new Date());
    } catch (err) {
      setError(err.status === 403 ? "You don't have permission to view these sales." : err.message);
      if (err.status === 403) setData(null);
      if (err.status === 401) logout();
    } finally {
      setLoading(false);
    }
  }, [token, branchFilter, logout]);

  useEffect(() => {
    // Fetch the current permission-scoped sales summary when the session changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadOverview();
  }, [loadOverview]);

  const metrics = data?.metrics || {};
  const recentSales = data?.recent_sales || [];
  const topProducts = data?.top_products || [];
  const maxRevenue = Math.max(0, ...topProducts.map((item) => Number(item.total_revenue) || 0));
  const averageOrder = Number(metrics.total_orders) > 0 ? Number(metrics.total_sales || 0) / Number(metrics.total_orders) : null;
  const firstLoad = loading && !data;

  return (
    <div>
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Sales overview</h1>
          <p className="mt-1 text-sm text-charcoal/60">
            {updatedAt ? `Updated ${updatedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "Loading the latest figures…"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isUnrestricted && branches.length > 1 && (
            <select
              className="field-input"
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              aria-label="Filter by branch"
            >
              <option value="">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          )}
          <button type="button" onClick={loadOverview} disabled={loading} className="btn-secondary inline-flex items-center gap-2">
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            {loading ? "Refreshing…" : "Refresh"}
          </button>
          <Link to={`/${accountCode}/v1/sales/orders`} className="btn-secondary inline-flex items-center gap-2">
            View all orders <ArrowRight size={16} />
          </Link>
        </div>
      </div>

      {error && (
        <div role="alert" className="mt-4 flex items-center justify-between gap-4 rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          <span>{data ? `Couldn't refresh: ${error} Showing the last loaded figures.` : error}</span>
          <button type="button" onClick={loadOverview} className="shrink-0 font-semibold underline">Try again</button>
        </div>
      )}

      {/* Metrics */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy={loading}>
        {firstLoad ? (
          Array.from({ length: 4 }, (_, i) => <MetricSkeleton key={i} />)
        ) : (
          <>
            <MetricCard title="Today" value={formatMoney(metrics.today_sales)} icon={TrendingUp} emphasis
              note={Number(metrics.today_sales) > 0 ? null : "No sales yet today"} />
            <MetricCard title="This month" value={formatMoney(metrics.month_sales)} icon={Calendar} />
            <MetricCard title="All-time sales" value={formatMoney(metrics.total_sales)} icon={DollarSign}
              note={`${formatCount(metrics.total_orders)} order${Number(metrics.total_orders) === 1 ? "" : "s"}`} />
            <MetricCard title="Average order" value={averageOrder == null ? "—" : formatMoney(Math.round(averageOrder))} icon={ShoppingCart}
              note={averageOrder == null ? "Needs at least one order" : "All-time sales ÷ orders"} />
          </>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Recent sales */}
        <section className="card hover:shadow-none" aria-labelledby="recent-sales">
          <div className="flex items-center justify-between">
            <h2 id="recent-sales" className="font-display text-lg font-semibold text-charcoal">Recent sales</h2>
            {recentSales.length > 0 && (
              <Link to={`/${accountCode}/v1/sales/orders`} className="text-sm font-medium text-olive-dark hover:underline">See all</Link>
            )}
          </div>
          <div className="mt-3 divide-y divide-charcoal/10">
            {firstLoad ? (
              Array.from({ length: 4 }, (_, i) => <RowSkeleton key={i} />)
            ) : recentSales.length === 0 ? (
              <EmptyState icon={Receipt} title="No sales yet" hint="Completed POS sales will show up here." />
            ) : (
              recentSales.map((sale) => {
                const itemCount = sale.items?.length || 0;
                return (
                  <div key={sale.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <div className="font-medium text-charcoal">Order #{sale.id}</div>
                      <div className="text-sm text-charcoal/55">{formatWhen(sale.created_at)}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold tabular-nums text-charcoal">{formatMoney(sale.total_amount)}</div>
                      <div className="text-sm text-charcoal/55">{itemCount} item{itemCount === 1 ? "" : "s"}</div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Top products */}
        <section className="card hover:shadow-none" aria-labelledby="top-products">
          <h2 id="top-products" className="font-display text-lg font-semibold text-charcoal">Top selling products</h2>
          <p className="text-xs text-charcoal/50">Bars compare revenue between these products.</p>
          <div className="mt-3 space-y-4">
            {firstLoad ? (
              Array.from({ length: 4 }, (_, i) => <RowSkeleton key={i} />)
            ) : topProducts.length === 0 ? (
              <EmptyState icon={TrendingUp} title="No sales data yet" hint="Your best sellers will appear after your first sales." />
            ) : (
              topProducts.map((item, index) => {
                const revenue = Number(item.total_revenue) || 0;
                const width = maxRevenue > 0 ? Math.max(4, Math.round((revenue / maxRevenue) * 100)) : 0;
                return (
                  <div key={item.product_id}>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-olive/20 text-xs font-semibold text-olive-dark">{index + 1}</span>
                        <div className="min-w-0">
                          <div className="truncate font-medium text-charcoal">{item.product?.name || "—"}</div>
                          <div className="text-sm text-charcoal/55">{formatCount(item.total_quantity)} sold</div>
                        </div>
                      </div>
                      <div className="shrink-0 font-semibold tabular-nums text-charcoal">{formatMoney(revenue)}</div>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-charcoal/5" aria-hidden="true">
                      <div className="h-full rounded-full bg-olive/60" style={{ width: `${width}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function MetricCard({ title, value, icon: Icon, note, emphasis = false }) {
  return (
    <div className={`card hover:shadow-none ${emphasis ? "border-olive/30 bg-softlime/20" : ""}`}>
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium text-charcoal/60">{title}</div>
        <div className="rounded-field bg-olive/10 p-2"><Icon size={18} className="text-olive" /></div>
      </div>
      <div className="mt-2 text-2xl font-semibold tabular-nums text-charcoal">{value}</div>
      <div className="mt-1 min-h-[1.25rem] text-xs text-charcoal/50">{note}</div>
    </div>
  );
}

function MetricSkeleton() {
  return (
    <div className="card animate-pulse hover:shadow-none" aria-hidden="true">
      <div className="h-4 w-24 rounded bg-charcoal/10" />
      <div className="mt-4 h-7 w-36 rounded bg-charcoal/10" />
      <div className="mt-3 h-3 w-20 rounded bg-charcoal/5" />
    </div>
  );
}

function RowSkeleton() {
  return (
    <div className="flex animate-pulse items-center justify-between gap-3 py-3" aria-hidden="true">
      <div className="space-y-2"><div className="h-4 w-28 rounded bg-charcoal/10" /><div className="h-3 w-20 rounded bg-charcoal/5" /></div>
      <div className="space-y-2"><div className="h-4 w-24 rounded bg-charcoal/10" /><div className="ml-auto h-3 w-12 rounded bg-charcoal/5" /></div>
    </div>
  );
}

function EmptyState({ icon: Icon, title, hint }) {
  return (
    <div className="py-8 text-center">
      <Icon size={28} className="mx-auto text-charcoal/30" />
      <p className="mt-2 font-medium text-charcoal/70">{title}</p>
      <p className="text-sm text-charcoal/50">{hint}</p>
    </div>
  );
}