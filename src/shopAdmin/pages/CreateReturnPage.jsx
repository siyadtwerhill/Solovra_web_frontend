import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Package, Plus, Minus, X } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import FeatureGate from "../../components/FeatureGate";

// Rejected and voided returns don't consume returnable quantity
const NON_COUNTED_STATUSES = ["voided", "reject"];

function buildReturnedMap(returns) {
  const map = {};
  for (const ret of returns) {
    if (NON_COUNTED_STATUSES.includes(ret.status)) continue;
    for (const ri of ret.items || []) {
      map[ri.sale_item_id] = (map[ri.sale_item_id] || 0) + parseFloat(ri.quantity_returned);
    }
  }
  return map;
}

const round2 = (n) => Math.round(n * 100) / 100;

export default function CreateReturnPage() {
  return <FeatureGate feature="returns"><CreateReturnContent /></FeatureGate>;
}

function CreateReturnContent() {
  const { token } = useAuth();
  const { can, isBranchHead, user } = usePermissions();
  const navigate = useNavigate();
  const { saleId } = useParams();

  // Branch heads and staff with a fixed branch don't need to pick a branch
  const branchLocked = isBranchHead || !!user?.staff?.branch_id;
  const lockedBranchId = isBranchHead ? user?.branch?.id : user?.staff?.branch_id;

  const [sale, setSale] = useState(null);
  const [selectedItems, setSelectedItems] = useState([]);
  const [selectedBranch, setSelectedBranch] = useState("");
  const [branches, setBranches] = useState([]);
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (saleId) {
      loadSale(saleId);
    }
  }, [saleId]);

  const loadSale = async (id) => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiService.getSale(token, id);
      const returns = await apiService.getReturns(token, { sale_id: id, per_page: 100 });

      // Load branches only for owners/unrestricted users — branch-locked users
      // don't need this list and may not have branches.view permission.
      let branchList = [];
      if (!branchLocked && can("branches.view")) {
        try {
          const branchesData = await apiService.getBranches(token);
          branchList = (branchesData?.branches ?? branchesData?.data ?? (Array.isArray(branchesData) ? branchesData : []))
            .filter((b) => b.is_active !== false && b.is_active !== 0);
        } catch { /* fall back to sale's branch */ }
      }
      setBranches(branchList);

      // Pre-select branch: locked branch → sale's branch → only branch available
      const defaultBranch = lockedBranchId
        ? String(lockedBranchId)
        : result.branch_id
          ? String(result.branch_id)
          : branchList.length === 1 ? String(branchList[0].id) : "";
      setSelectedBranch(defaultBranch);

      setSale({ ...result, returnedMap: buildReturnedMap(returns.data || returns) });
    } catch (err) {
      setError(err.message || "Failed to load sale");
    } finally {
      setLoading(false);
    }
  };

  const toggleItem = (saleItem) => {
    const existing = selectedItems.find((i) => i.sale_item_id === saleItem.id);
    if (existing) {
      setSelectedItems(selectedItems.filter((i) => i.sale_item_id !== saleItem.id));
      return;
    }

    const alreadyReturned = sale.returnedMap[saleItem.id] || 0;
    const remainingReturnable = round2(saleItem.quantity - alreadyReturned);
    if (remainingReturnable <= 0) return;

    setSelectedItems([...selectedItems, {
      sale_item_id: saleItem.id,
      product_id: saleItem.product_id,
      variant_id: saleItem.variant_id,
      quantity_returned: remainingReturnable,
      unit_price: saleItem.unit_price,
      product: saleItem.product,
      variant: saleItem.variant,
      max_quantity: remainingReturnable,
      already_returned: alreadyReturned,
      original_quantity: saleItem.quantity,
      reason: "",
    }]);
  };

  const updateQuantity = (saleItemId, quantity) => {
    setSelectedItems(selectedItems.map(item => {
      if (item.sale_item_id === saleItemId) {
        const newQty = Math.min(Math.max(0, parseFloat(quantity) || 0), item.max_quantity);
        return { ...item, quantity_returned: newQty };
      }
      return item;
    }));
  };

  const updateItemReason = (saleItemId, reason) => {
    setSelectedItems(selectedItems.map(item => {
      if (item.sale_item_id === saleItemId) {
        return { ...item, reason };
      }
      return item;
    }));
  };

  const calculateTotalRefund = () => {
    return selectedItems.reduce((sum, item) => {
      return sum + (item.quantity_returned * item.unit_price);
    }, 0);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const items = selectedItems.filter((i) => i.quantity_returned > 0);
    if (items.length === 0) {
      setError("Please select at least one item to return");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const returnData = {
        sale_id: sale.id,
        branch_id: selectedBranch ? Number(selectedBranch) : null,
        items: items.map(item => ({
          sale_item_id: item.sale_item_id,
          quantity_returned: item.quantity_returned,
          reason: item.reason
        })),
        reason,
        notes
      };

      const result = await apiService.createReturn(token, returnData);
      navigate(`/${window.location.pathname.split('/')[1]}/v1/sales/returns/${result.id}`);
    } catch (err) {
      setError(err.message || "Failed to create return");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-charcoal/50">Loading sale details...</div>;
  }

  if (!sale) {
    return <div className="p-8 text-center text-charcoal/50">Sale not found</div>;
  }

  return (
    <div className="p-6">
      <div className="mb-6 flex items-center justify-between">
        <button
          onClick={() => navigate(`/${window.location.pathname.split('/')[1]}/v1/sales/returns`)}
          className="flex items-center gap-2 text-charcoal/60 hover:text-charcoal"
        >
          <ArrowLeft size={20} />
          Back to Returns
        </button>
        <h1 className="text-2xl font-semibold text-charcoal">Create Return</h1>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-coral/10 text-coral rounded-field">{error}</div>
      )}

      <div className="rounded-field border border-charcoal/10 bg-warmcream/50 p-6">
        <div className="mb-6 border-b border-charcoal/10 pb-4">
          <h2 className="text-lg font-semibold text-charcoal mb-2">Sale Information</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-charcoal/50">Sale #</p>
              <p className="font-medium text-charcoal">#{sale.id}</p>
            </div>
            <div>
              <p className="text-sm text-charcoal/50">Date</p>
              <p className="font-medium text-charcoal">{new Date(sale.created_at).toLocaleString()}</p>
            </div>
            <div>
              <p className="text-sm text-charcoal/50">Total Amount</p>
              <p className="font-medium text-charcoal">{Number(sale.total_amount).toLocaleString()} MMK</p>
            </div>
            <div>
              <p className="text-sm text-charcoal/50">Payment Method</p>
              <p className="font-medium text-charcoal">{sale.payment_method || 'N/A'}</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-charcoal mb-4">Select Items to Return</h2>
            {sale.items?.length === 0 ? (
              <p className="text-charcoal/50">No items in this sale</p>
            ) : (
              <div className="space-y-3">
                {sale.items.map((item) => {
                  const alreadyReturned = sale.returnedMap[item.id] || 0;
                  const remaining = round2(item.quantity - alreadyReturned);
                  const isFullyReturned = remaining <= 0;
                  const selectedItem = selectedItems.find((si) => si.sale_item_id === item.id);

                  return (
                    <div
                      key={item.id}
                      className={`relative p-4 rounded-field border ${
                        isFullyReturned ? 'border-charcoal/10 bg-charcoal/5' :
                        selectedItem ? 'border-olive bg-olive/5' : 'border-charcoal/10 bg-charcoal/5'
                      }`}
                    >
                      {isFullyReturned && (
                        <div
                          className="absolute inset-0 z-10 flex cursor-not-allowed items-center justify-center rounded-field bg-charcoal/80"
                          aria-label="Fully returned"
                        >
                          <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-charcoal">
                            Fully returned
                          </span>
                        </div>
                      )}

                      <div className="flex items-start justify-between mb-3">
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={!!selectedItem}
                            onChange={() => toggleItem(item)}
                            disabled={isFullyReturned}
                            className={`mt-1 w-5 h-5 rounded border-charcoal/20 text-olive focus:ring-olive ${isFullyReturned ? 'cursor-not-allowed opacity-50' : ''}`}
                          />
                          <div>
                            <p className="font-medium text-charcoal">{item.product?.name}</p>
                            <p className="text-sm text-charcoal/50">
                              Original: {item.quantity} × {Number(item.unit_price).toLocaleString()} MMK
                            </p>
                            {alreadyReturned > 0 && (
                              <p className="text-sm text-olive font-medium">
                                Already returned: {alreadyReturned} {isFullyReturned ? '(Fully returned)' : `| Returnable: ${remaining}`}
                              </p>
                            )}
                          </div>
                        </div>
                        <p className="font-medium text-charcoal">
                          {Number(item.quantity * item.unit_price).toLocaleString()} MMK
                        </p>
                      </div>

                      {selectedItem && (
                        <div className="mt-3 pt-3 border-t border-charcoal/10">
                          <div className="flex items-center gap-4">
                            <div className="flex items-center gap-2">
                              <label className="text-sm text-charcoal/70">Quantity:</label>
                              <input
                                type="number"
                                min="0"
                                max={selectedItem.max_quantity}
                                step="0.01"
                                value={selectedItem.quantity_returned}
                                onChange={(e) => updateQuantity(item.id, e.target.value)}
                                className="w-24 px-3 py-1 rounded-field border border-charcoal/10 focus:outline-none focus:ring-2 focus:ring-olive"
                              />
                              <span className="text-sm text-charcoal/50">/ {selectedItem.max_quantity} returnable</span>
                            </div>
                            <div className="flex-1">
                              <input
                                type="text"
                                placeholder="Reason (optional)"
                                value={selectedItem.reason}
                                onChange={(e) => updateItemReason(item.id, e.target.value)}
                                className="w-full px-3 py-1 rounded-field border border-charcoal/10 focus:outline-none focus:ring-2 focus:ring-olive"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {selectedItems.length > 0 && (
            <div className="mb-6 p-4 bg-olive/5 rounded-field border border-olive/20">
              <div className="flex justify-between items-center">
                <span className="font-medium text-charcoal">Total Refund Amount:</span>
                <span className="text-xl font-semibold text-olive">
                  {calculateTotalRefund().toLocaleString()} MMK
                </span>
              </div>
            </div>
          )}

          <div className="mb-6">
            <label className="block text-sm font-medium text-charcoal mb-2">
              Return Reason *
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              placeholder="e.g., Defective product, Wrong item, Customer request"
              className="w-full px-4 py-2 rounded-field border border-charcoal/10 focus:outline-none focus:ring-2 focus:ring-olive"
            />
          </div>

          <div className="mb-6">
            <label className="block text-sm font-medium text-charcoal mb-2">
              Branch *
            </label>
            {branchLocked ? (
              <p className="rounded-field border border-charcoal/10 bg-charcoal/5 px-4 py-2 text-sm text-charcoal">
                {user?.branch?.name || sale.branch?.name || "Your assigned branch"}
              </p>
            ) : (
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                required
                className="w-full px-4 py-2 rounded-field border border-charcoal/10 focus:outline-none focus:ring-2 focus:ring-olive"
              >
                <option value="">Select branch</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
            )}
            {sale.branch_id && !branchLocked && (
              <p className="mt-1 text-xs text-charcoal/50">
                Original sale branch: {sale.branch?.name || "Branch #" + sale.branch_id}
              </p>
            )}
          </div>

          <div className="mb-6">
            <label className="block text-sm font-medium text-charcoal mb-2">
              Notes (optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              placeholder="Additional notes about this return..."
              className="w-full px-4 py-2 rounded-field border border-charcoal/10 focus:outline-none focus:ring-2 focus:ring-olive"
            />
          </div>

          <div className="flex gap-4">
            <button
              type="button"
              onClick={() => navigate(`/${window.location.pathname.split('/')[1]}/v1/sales/returns`)}
              className="px-6 py-2 rounded-field border border-charcoal/20 text-charcoal hover:bg-charcoal/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || selectedItems.length === 0}
              className="px-6 py-2 bg-olive text-white rounded-field hover:bg-olive-dark disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? 'Creating...' : 'Create Return'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
