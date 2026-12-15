import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Search, Eye, Ban, Filter, RotateCcw, ArrowRightLeft } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import { useDialog } from "../../contexts/DialogContext";

export default function OrdersPage() {
  const { token, logout } = useAuth();
  const { alert, prompt } = useDialog();
  const navigate = useNavigate();
  const { can, isUnrestricted } = usePermissions();
  const location = useLocation();
  const { pathname } = location;
  const accountCode = pathname.split('/')[1];
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState(location.state?.highlightSaleId ? String(location.state.highlightSaleId) : "");
  const [statusFilter, setStatusFilter] = useState("all");
  const [branches, setBranches] = useState([]);
  const [branchFilter, setBranchFilter] = useState("");
  const [selectedSale, setSelectedSale] = useState(null);
  const [showDetail, setShowDetail] = useState(false);

  // Owners can narrow the order list to one branch; staff are locked server-side.
  useEffect(() => {
    if (!isUnrestricted) return;
    apiService.getBranches(token)
      .then((res) => {
        const list = res?.branches ?? res?.data ?? (Array.isArray(res) ? res : []);
        setBranches(list.filter((b) => b.is_active !== false && b.is_active !== 0));
      })
      .catch(() => {});
  }, [token, isUnrestricted]);

  const loadSales = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (statusFilter !== "all") params.status = statusFilter;
      if (branchFilter) params.branch_id = branchFilter;
      const data = await apiService.getSales(token, params);
      setSales(data.data ?? data);
      setError(null);
    } catch (err) {
      setError(err.status === 403 ? "You don't have permission to view these orders." : err.message);
      if (err.status === 401) logout();
    } finally {
      setLoading(false);
    }
  }, [token, statusFilter, branchFilter, logout]);

  useEffect(() => {
    // Fetch the current permission-scoped order list when its filter changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadSales();
  }, [loadSales]);

  async function handleVoid(sale) {
    const reason = await prompt(`Void order #${sale.id}? Its stock will be returned. Enter a reason:`, { title: "Void order", placeholder: "Reason for voiding", required: true, confirmLabel: "Void order", danger: true });
    if (!reason || !reason.trim()) return;
    try {
      await apiService.voidSale(token, sale.id, reason.trim());
      await loadSales();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleViewDetail(sale) {
    try {
      const detail = await apiService.getSale(token, sale.id);
      setSelectedSale(detail);
      setShowDetail(true);
    } catch (err) {
      alert(err.message, { title: "Could not load order" });
    }
  }

  const filteredSales = sales.filter((sale) => {
    const matchesSearch =
      sale.id?.toString().includes(search) ||
      sale.created_by?.name?.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "all" || sale.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const STATUS_STYLE = {
    completed: "bg-softlime/50 text-charcoal",
    pending: "bg-amber-100 text-amber-700",
    voided: "bg-charcoal/10 text-charcoal/50",
    cancelled: "bg-red-100 text-red-700",
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-semibold text-charcoal">Orders</h1>
        {can("sales.pos.view") && <Link to={`/${accountCode}/v1/sales/pos`} className="btn-primary">New Sale</Link>}
      </div>

      <div className="card mt-4 hover:shadow-none">
        <div className="flex items-center gap-4">
          <div className="relative flex-1">
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-charcoal/40" />
            <input
              className="field-input pl-11"
              placeholder="Search orders..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter size={18} className="text-charcoal/40" />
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
            <select
              className="field-input"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Status</option>
              <option value="completed">Completed</option>
              <option value="pending">Pending</option>
              <option value="voided">Voided</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="mt-4 flex items-center justify-between gap-4 rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          <span>{error}</span>
          <button type="button" onClick={loadSales} className="font-semibold underline">Try again</button>
        </div>
      )}

      <div className="card mt-4 hover:shadow-none">
        {loading ? (
          <div className="py-12 text-center text-charcoal/50">Loading orders...</div>
        ) : error ? (
          <div className="py-12 text-center text-charcoal/50">Orders could not be loaded.</div>
        ) : filteredSales.length === 0 ? (
          <div className="py-12 text-center text-charcoal/50">No orders found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-charcoal/10 text-charcoal/50">
                  <th className="px-4 py-3 font-medium">Order ID</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Cashier</th>
                  <th className="px-4 py-3 font-medium">Items</th>
                  <th className="px-4 py-3 font-medium">Total</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Returns</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSales.map((sale) => (
                  <tr key={sale.id} className="border-b border-charcoal/5 last:border-0">
                    <td className="px-4 py-3 font-medium text-charcoal">#{sale.id}</td>
                    <td className="px-4 py-3 text-charcoal/60">
                      {sale.created_at ? new Date(sale.created_at).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-4 py-3 text-charcoal">
                      {sale.created_by?.name || "System"}
                    </td>
                    <td className="px-4 py-3 text-charcoal/60">{sale.items?.length || 0} items</td>
                    <td className="px-4 py-3 font-medium text-charcoal">
                      {formatMoney(sale.total_amount)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-medium ${STATUS_STYLE[sale.status] ?? STATUS_STYLE.pending}`}
                      >
                        {sale.status || "Unknown"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {sale.returns_count > 0 ? (
                        <span className="rounded-full bg-yellow-100 px-2 py-0.5 text-xs text-yellow-800">
                          {sale.returns_count} return{sale.returns_count > 1 ? 's' : ''}
                        </span>
                      ) : (
                        <span className="text-charcoal/40">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleViewDetail(sale)}
                          className="text-charcoal/60 hover:text-charcoal"
                          title="View Details"
                        >
                          <Eye size={16} />
                        </button>
                        {sale.status === "completed" && can("returns.create") && (
                          <button
                            type="button"
                            onClick={() => navigate(`/${window.location.pathname.split('/')[1]}/v1/sales/returns/create/${sale.id}`)}
                            className="text-charcoal/60 hover:text-olive"
                            title="Create Return"
                          >
                            <RotateCcw size={16} />
                          </button>
                        )}
                        {sale.status === "completed" && can("sales.refunds.create") && (
                          <button
                            type="button"
                            onClick={() => handleVoid(sale)}
                            className="text-charcoal/60 hover:text-coral"
                            title="Void order"
                          >
                            <Ban size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Order Detail Modal */}
      {showDetail && selectedSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50">
          <div className="card max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-charcoal">
                Order #{selectedSale.id}
              </h3>
              <button
                type="button"
                onClick={() => setShowDetail(false)}
                className="text-charcoal/60 hover:text-charcoal"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 grid gap-4 text-sm">
              <div className="flex justify-between">
                <span className="text-charcoal/60">Date:</span>
                <span className="text-charcoal">
                  {selectedSale.created_at
                    ? new Date(selectedSale.created_at).toLocaleString()
                    : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-charcoal/60">Created By:</span>
                <span className="text-charcoal">{selectedSale.created_by?.name || "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-charcoal/60">Status:</span>
                <span className="text-charcoal">{selectedSale.status || "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-charcoal/60">Payment Method:</span>
                <span className="text-charcoal">{selectedSale.payment_method || "—"}</span>
              </div>
            </div>

            <div className="mt-6">
              <h4 className="font-display text-base font-semibold text-charcoal">Items</h4>
              <div className="mt-3 space-y-2">
                {selectedSale.items?.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-field border border-charcoal/10 p-3"
                  >
                    <div>
                      <div className="font-medium text-charcoal">
                        {item.product?.name || "Unknown Product"}
                      </div>
                      <div className="text-sm text-charcoal/50">
                        {item.quantity} × {formatMoney(item.unit_price)}
                      </div>
                    </div>
                    <div className="font-semibold text-charcoal">
                      {formatMoney(item.quantity * item.unit_price)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {selectedSale.product_returns && selectedSale.product_returns.length > 0 && (
              <div className="mt-6">
                <h4 className="font-display text-base font-semibold text-charcoal">Returns</h4>
                <div className="mt-3 space-y-2">
                  {selectedSale.product_returns.map((ret) => (
                    <div
                      key={ret.id}
                      className="flex items-center justify-between rounded-field border border-charcoal/10 p-3"
                    >
                      <div>
                        <div className="font-medium text-charcoal">
                          {ret.return_number}
                        </div>
                        <div className="text-sm text-charcoal/50">
                          {ret.status}
                        </div>
                      </div>
                      <a
                        href={`/${accountCode}/v1/sales/returns/${ret.id}`}
                        className="text-olive hover:text-olive/80"
                      >
                        View
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedSale.cash_register_transactions?.length > 0 && (
              <div className="mt-6">
                <h4 className="font-display text-base font-semibold text-charcoal">Cash register</h4>
                <div className="mt-3 space-y-2">
                  {selectedSale.cash_register_transactions.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between rounded-field border border-charcoal/10 p-3">
                      <div>
                        <div className="font-medium text-charcoal capitalize">{tx.transaction_type}</div>
                        <div className="text-sm text-charcoal/50">{tx.cash_register?.name || "—"}</div>
                      </div>
                      <div className={`font-semibold ${Number(tx.amount) < 0 ? "text-coral" : "text-olive"}`}>
                        {Number(tx.amount) > 0 ? "+" : ""}{Number(tx.amount).toLocaleString()} MMK
                        {selectedSale.payment_method !== "cash" && (
                          <div className="text-xs text-charcoal/50 text-right">cash portion</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 border-t border-charcoal/10 pt-4">
              <div className="flex justify-between text-sm">
                <span className="text-charcoal/60">Subtotal:</span>
                <span className="text-charcoal">{formatMoney(selectedSale.subtotal)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-charcoal/60">Discount:</span>
                <span className="text-charcoal">
                  {formatMoney(selectedSale.total_discount)}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold">
                <span className="text-charcoal">Total:</span>
                <span className="text-charcoal">{formatMoney(selectedSale.total_amount)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function formatMoney(n) {
  return n == null ? "0 MMK" : `${Number(n).toLocaleString()} MMK`;
}
