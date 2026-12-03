import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import apiService from "../../services/api";
import ShoppilotLoader from "../../components/ShoppilotLoader";
import { useDialog } from "../../contexts/DialogContext";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "suspended", label: "Suspended" },
];

export default function ShopsPage() {
  const { token } = useAuth();
  const { confirm } = useDialog();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawStatus = searchParams.get("status");
  const status = FILTERS.some((filter) => filter.id === rawStatus) ? rawStatus : "all";

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [shops, setShops] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [counts, setCounts] = useState({ all: 0, active: 0, suspended: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [savingId, setSavingId] = useState(null);

  function changeStatus(nextStatus) {
    setPage(1);
    setSearchParams(nextStatus === "all" ? {} : { status: nextStatus }, { replace: true });
  }

  useEffect(() => {
    let cancelled = false;
    const timeout = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const params = { page };
        if (search) params.search = search;
        if (status !== "all") params.status = status;
        const data = await apiService.getAdminShops(token, params);
        if (cancelled) return;
        const paginator = data.shops;
        setShops(paginator?.data ?? []);
        setMeta({
          current_page: paginator?.current_page ?? 1,
          last_page: paginator?.last_page ?? 1,
          total: paginator?.total ?? 0,
        });
        if (data.counts) setCounts(data.counts);
      } catch (err) {
        if (!cancelled) setError(err.message || "Couldn't load shops.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, search ? 300 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [token, search, status, page, reloadKey]);

  async function toggleShop(shop) {
    const nextActive = !shop.is_active;
    if (!nextActive && !await confirm(`Suspend ${shop.shop_name}? Its owner and staff will lose access.`, { title: "Suspend shop", danger: true, confirmLabel: "Suspend shop" })) return;

    setSavingId(shop.id);
    setActionError("");
    try {
      await apiService.updateAdminShopStatus(token, shop.id, nextActive);
      setPage(1);
      setReloadKey((key) => key + 1);
    } catch (err) {
      setActionError(err.message || "Couldn't update shop status.");
    } finally {
      setSavingId(null);
    }
  }

  const firstLoad = loading && shops.length === 0;

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-charcoal">Shops</h1>
        <p className="text-sm text-charcoal/60">Every shop registered on the platform</p>
      </div>

      <div className="card mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex rounded-full bg-warmcream p-1" role="group" aria-label="Filter shops by status">
          {FILTERS.map((filter) => {
            const selected = status === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                aria-pressed={selected}
                onClick={() => changeStatus(filter.id)}
                className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition ${
                  selected ? "bg-white text-charcoal shadow-sm" : "text-charcoal/60 hover:text-charcoal"
                }`}
              >
                {filter.label}
                <span className={`rounded-full px-2 py-0.5 text-xs ${
                  selected
                    ? filter.id === "suspended" ? "bg-coral/10 text-coral" : "bg-softlime/40 text-olive-dark"
                    : "bg-charcoal/5 text-charcoal/50"
                }`}>
                  {counts[filter.id] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:max-w-sm">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-charcoal/40" />
          <input
            value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1); }}
            placeholder="Search shop or owner"
            className="field-input pl-10"
          />
        </div>
      </div>

      {actionError && (
        <div className="mb-4 flex items-center justify-between rounded-card border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError("")} aria-label="Dismiss"><X size={14} /></button>
        </div>
      )}
      {error && <p className="mb-4 rounded-card bg-coral/10 p-4 text-sm text-coral">{error}</p>}

      <div className="card !p-0 overflow-hidden">
        {firstLoad ? (
          <div className="flex justify-center py-16"><ShoppilotLoader size={48} label="Loading shops..." /></div>
        ) : shops.length === 0 ? (
          <p className="p-6 text-center text-sm text-charcoal/50">
            {status === "suspended" ? "No suspended shops." : status === "active" ? "No active shops." : "No shops found."}
          </p>
        ) : (
          <>
            <div className={`overflow-x-auto transition-opacity ${loading ? "opacity-50" : ""}`}>
              <table className="w-full text-left text-sm">
                <thead className="border-b border-charcoal/10 text-xs uppercase tracking-wide text-charcoal/50">
                  <tr>
                    <th className="px-6 py-3 font-medium">Shop</th>
                    <th className="px-6 py-3 font-medium">Owner</th>
                    <th className="px-6 py-3 font-medium">Email</th>
                    <th className="px-6 py-3 font-medium">Plan</th>
                    <th className="px-6 py-3 font-medium">Subscription</th>
                    <th className="px-6 py-3 font-medium">Status</th>
                    <th className="px-6 py-3 font-medium">Created</th>
                    <th className="px-6 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal/10">
                  {shops.map((shop) => (
                    <tr key={shop.id} className="hover:bg-warmcream">
                      <td className="px-6 py-4 font-medium text-charcoal">{shop.shop_name}</td>
                      <td className="px-6 py-4 text-charcoal/70">{shop.user?.name ?? "—"}</td>
                      <td className="px-6 py-4 text-charcoal/70">{shop.user?.email ?? "—"}</td>
                      <td className="px-6 py-4 text-charcoal/70">{shop.plan?.name ?? "No plan"}</td>
                      <td className="px-6 py-4 capitalize text-charcoal/70">
                        {shop.subscription?.status?.replaceAll("_", " ") ?? "None"}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                          shop.is_active ? "bg-softlime/40 text-olive-dark" : "bg-coral/10 text-coral"
                        }`}>
                          {shop.is_active ? "Active" : "Suspended"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-charcoal/60">
                        {shop.created_at ? new Date(shop.created_at).toLocaleDateString() : "—"}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => toggleShop(shop)}
                          disabled={savingId === shop.id}
                          className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                        >
                          {shop.is_active ? <X size={14} /> : <Check size={14} />}
                          {savingId === shop.id ? "Saving…" : shop.is_active ? "Suspend" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {meta.last_page > 1 && (
              <div className="flex items-center justify-between border-t border-charcoal/10 px-6 py-3 text-sm text-charcoal/60">
                <span>Page {meta.current_page} of {meta.last_page} · {meta.total} shops</span>
                <div className="flex gap-2">
                  <button type="button" className="btn-secondary inline-flex items-center px-2 py-1.5"
                    disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)} aria-label="Previous page">
                    <ChevronLeft size={16} />
                  </button>
                  <button type="button" className="btn-secondary inline-flex items-center px-2 py-1.5"
                    disabled={page >= meta.last_page || loading} onClick={() => setPage((current) => current + 1)} aria-label="Next page">
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
