import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Search, ArrowLeft, Package, Clock, CheckCircle, XCircle, Ban, Plus } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import FeatureGate from "../../components/FeatureGate";
import { useDialog } from "../../contexts/DialogContext";

const statusColors = {
  pending: "bg-yellow-100 text-yellow-800",
  approved: "bg-green-100 text-green-800",
  reject: "bg-red-100 text-red-800",
  voided: "bg-gray-100 text-gray-800",
};

const statusIcons = {
  pending: Clock,
  approved: CheckCircle,
  reject: XCircle,
  voided: Ban,
};

const person = (u) => (u ? `${u.name} (#${u.id})` : "—");

export default function ReturnsPage() {
  return <FeatureGate feature="returns"><ReturnsContent /></FeatureGate>;
}

function ReturnsContent() {
  const { token } = useAuth();
  const { confirm, prompt } = useDialog();
  const navigate = useNavigate();
  const { id } = useParams();
  const { can, isUnrestricted, isBranchHead } = usePermissions();

  // Branch heads and staff have their branch enforced by the backend.
  // Only shop owners (isUnrestricted) need a branch picker.
  const showBranchFilter = isUnrestricted;

  const [returns, setReturns] = useState([]);
  const [branches, setBranches] = useState([]);
  const [selectedReturn, setSelectedReturn] = useState(null);
  const [loading, setLoading] = useState(!id);
  const [error, setError] = useState(null);
  const [filters, setFilters] = useState({ status: '', q: '', branch_id: '' });

  const isDetail = !!id;
  const canCreate = can('returns.create');
  const canProcess = can('returns.process');
  const canDelete = can('returns.delete');

  // Load branches once for the filter dropdown (owners only)
  useEffect(() => {
    if (!showBranchFilter) return;
    apiService.getBranches(token)
      .then((res) => {
        const list = res?.branches ?? res?.data ?? (Array.isArray(res) ? res : []);
        setBranches(list.filter((b) => b.is_active !== false && b.is_active !== 0));
      })
      .catch(() => {});
  }, [token, showBranchFilter]);

  useEffect(() => {
    if (isDetail) {
      loadReturnDetail(id);
    } else {
      loadReturns();
    }
  }, [id, filters]);

  const loadReturns = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiService.getReturns(token, filters);
      // Handle paginated response
      const returnsData = result.data || result;
      setReturns(Array.isArray(returnsData) ? returnsData : []);
    } catch (err) {
      console.error('Failed to load returns:', err);
      setError(err.message || "Failed to load returns");
    } finally {
      setLoading(false);
    }
  };

  const loadReturnDetail = async (returnId) => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiService.getReturn(token, returnId);
      setSelectedReturn(result);
    } catch (err) {
      setError(err.message || "Failed to load return details");
    } finally {
      setLoading(false);
    }
  };

  const handleStatusUpdate = async (newStatus) => {
    if (!await confirm(`Are you sure you want to change status to ${newStatus}?`, { title: "Update return status", confirmLabel: "Update status" })) return;

    try {
      await apiService.updateReturn(token, selectedReturn.id, { status: newStatus });
      await loadReturnDetail(selectedReturn.id);
    } catch (err) {
      setError(err.message || "Failed to update return status");
    }
  };

  const handleDelete = async () => {
    if (!await confirm("Are you sure you want to delete this return?", { title: "Delete return", danger: true, confirmLabel: "Delete return" })) return;

    try {
      await apiService.deleteReturn(token, selectedReturn.id);
      navigate(`/${window.location.pathname.split('/')[1]}/v1/sales/returns`);
    } catch (err) {
      setError(err.message || "Failed to delete return");
    }
  };

  const [refundPreview, setRefundPreview] = useState(null);
  const [refundMethod, setRefundMethod] = useState("cash");
  const [refunding, setRefunding] = useState(false);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [refundAccount, setRefundAccount] = useState("");

  useEffect(() => {
    apiService.getBankAccounts(token).then((r) => setBankAccounts(Array.isArray(r) ? r : r?.data ?? [])).catch(() => {});
  }, [token]);

  const refundOptions = [
    { value: "cash", label: "Cash" },
    ...bankAccounts.filter((a) => a.is_active).map((a) => ({ value: `a:${a.id}`, label: `${a.bank_name} · ${a.number_masked}`, account: a })),
    ...(bankAccounts.some((a) => a.is_active) ? [] : [{ value: "mobile_wallet", label: "Mobile wallet" }, { value: "bank_transfer", label: "Bank transfer" }]),
    { value: "card", label: "Card" },
  ];

  const handleProcessRefund = async () => {
    setError(null);
    try {
      const preview = await apiService.getRefundPreview(token, selectedReturn.id);
      setRefundPreview(preview);
      setRefundMethod("cash");
      setRefundAccount("");
    } catch (err) {
      setError(err.message || "Failed to load refund preview");
    }
  };

  const handleConfirmRefund = async () => {
    setRefunding(true);
    try {
      const opt = refundOptions.find((o) => o.value === refundMethod);
      const isAccount = refundMethod.startsWith("a:");
      await apiService.processRefund(token, selectedReturn.id, {
        refund_method: isAccount ? (opt?.account?.account_type === "mobile_wallet" ? "mobile_wallet" : "bank_transfer") : refundMethod,
        bank_account_id: isAccount ? Number(refundMethod.slice(2)) : null,
      });
      setRefundPreview(null);
      await loadReturnDetail(selectedReturn.id);
    } catch (err) {
      setError(err.message || "Failed to process refund");
    } finally {
      setRefunding(false);
    }
  };

  if (isDetail && loading) {
    return <div className="p-8 text-center text-charcoal/50">Loading return details...</div>;
  }

  if (isDetail && !selectedReturn) {
    return <div className="p-8 text-center text-charcoal/50">Return not found</div>;
  }

  if (isDetail) {
    const StatusIcon = statusIcons[selectedReturn.status];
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
          <div className="flex gap-2">
            {selectedReturn.status === 'pending' && canProcess && (
              <>
                <button
                  onClick={() => handleStatusUpdate('approved')}
                  className="px-4 py-2 bg-olive text-white rounded-field hover:bg-olive-dark"
                >
                  Approve
                </button>
                <button
                  onClick={() => handleStatusUpdate('reject')}
                  className="px-4 py-2 bg-coral text-white rounded-field hover:bg-red-600"
                >
                  Reject
                </button>
              </>
            )}
            {selectedReturn.status === 'approved' && canProcess && (
              <button
                onClick={handleProcessRefund}
                className="px-4 py-2 bg-olive text-white rounded-field hover:bg-olive-dark"
              >
                Process Refund
              </button>
            )}
            {selectedReturn.status === 'pending' && canDelete && (
              <button
                onClick={handleDelete}
                className="px-4 py-2 bg-charcoal/10 text-charcoal rounded-field hover:bg-charcoal/20"
              >
                Delete
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="mb-4 p-4 bg-coral/10 text-coral rounded-field">{error}</div>
        )}

        <div className="rounded-field border border-charcoal/10 bg-warmcream/50 p-6">
          <div className="mb-6">
            <h1 className="text-2xl font-semibold text-charcoal">Return #{selectedReturn.return_number}</h1>
            <div className="mt-2 flex items-center gap-2">
              <StatusIcon size={16} />
              <span className={`px-2 py-1 rounded-full text-sm ${statusColors[selectedReturn.status]}`}>
                {selectedReturn.status}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-6">
            <div>
              <p className="text-sm text-charcoal/50">Sale ID</p>
              <p className="font-medium text-charcoal">#{selectedReturn.sale_id}</p>
            </div>
            <div>
              <p className="text-sm text-charcoal/50">Branch</p>
              <p className="font-medium text-charcoal">{selectedReturn.branch?.name}</p>
            </div>
            <div>
              <p className="text-sm text-charcoal/50">Customer</p>
              <p className="font-medium text-charcoal">{selectedReturn.customer?.name || 'Walk-in'}</p>
            </div>
            <div>
              <p className="text-sm text-charcoal/50">Refund Amount</p>
              <p className="font-medium text-charcoal">{Number(selectedReturn.total_refund_amount).toLocaleString()} MMK</p>
            </div>
            <div>
              <p className="text-sm text-charcoal/50">Reason</p>
              <p className="font-medium text-charcoal">{selectedReturn.reason || 'N/A'}</p>
            </div>
            <div>
              <p className="text-sm text-charcoal/50">Created</p>
              <p className="font-medium text-charcoal">{new Date(selectedReturn.created_at).toLocaleString()}</p>
            </div>
            <div>
              <p className="text-sm text-charcoal/50">Created by</p>
              <p className="font-medium text-charcoal">{person(selectedReturn.created_by)}</p>
            </div>
            {selectedReturn.processed_by && (
              <div>
                <p className="text-sm text-charcoal/50">
                  {selectedReturn.status === "reject" ? "Rejected by" : selectedReturn.status === "voided" ? "Voided by" : "Approved by"}
                </p>
                <p className="font-medium text-charcoal">{person(selectedReturn.processed_by)}</p>
              </div>
            )}
          </div>

          <div className="border-t border-charcoal/10 pt-4">
            <h2 className="text-lg font-semibold text-charcoal mb-4">Returned Items</h2>
            <div className="space-y-2">
              {selectedReturn.items?.map((item) => (
                <div key={item.id} className="flex justify-between items-center p-3 bg-charcoal/5 rounded-field">
                  <div>
                    <p className="font-medium text-charcoal">{item.product?.name}</p>
                    <p className="text-sm text-charcoal/50">Qty: {item.quantity_returned} × {Number(item.unit_price).toLocaleString()} MMK</p>
                  </div>
                  <p className="font-medium text-charcoal">{Number(item.refund_amount).toLocaleString()} MMK</p>
                </div>
              ))}
            </div>
          </div>

          {refundPreview && (
            <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
              <div className="card w-full max-w-md space-y-3 p-5">
                <h3 className="font-display text-lg font-semibold text-charcoal">Process refund · {selectedReturn.return_number}</h3>
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between"><dt className="text-charcoal/60">Refund amount</dt><dd>{Number(refundPreview.refund_amount).toLocaleString()} MMK</dd></div>
                  {Number(refundPreview.offset_amount) > 0 && (
                    <div className="flex justify-between"><dt className="text-charcoal/60">Applied to customer balance</dt><dd className="text-olive">{Number(refundPreview.offset_amount).toLocaleString()} MMK</dd></div>
                  )}
                  <div className="flex justify-between border-t border-charcoal/10 pt-1 font-medium">
                    <dt>Paid out</dt><dd>{Number(refundPreview.payout_amount).toLocaleString()} MMK</dd>
                  </div>
                </dl>
                {Number(refundPreview.payout_amount) > 0 && (
                  <select className="field-input" value={refundMethod} onChange={(e) => setRefundMethod(e.target.value)}>
                    {refundOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                )}
                <div className="flex justify-end gap-3">
                  <button type="button" className="btn-secondary" onClick={() => setRefundPreview(null)}>Cancel</button>
                  <button type="button" className="btn-primary" disabled={refunding} onClick={handleConfirmRefund}>
                    {refunding ? "Processing…" : "Confirm refund"}
                  </button>
                </div>
              </div>
            </div>
          )}
          {selectedReturn.refunds?.length > 0 && (
            <div className="border-t border-charcoal/10 pt-4 mt-4">
              <h2 className="text-lg font-semibold text-charcoal mb-4">Refunds</h2>
              <div className="space-y-2">
                {selectedReturn.refunds.map((refund) => (
                  <div key={refund.id} className="flex justify-between items-center p-3 bg-charcoal/5 rounded-field">
                    <div>
                      <p className="font-medium text-charcoal">{refund.refund_number}</p>
                      <p className="text-sm text-charcoal/50">{refund.refund_method} · {person(refund.processed_by)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium text-charcoal">{Number(refund.refund_amount).toLocaleString()} MMK</p>
                      <p className={`text-sm ${refund.status === 'completed' ? 'text-green-600' : 'text-yellow-600'}`}>
                        {refund.status}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-charcoal">Returns</h1>
        {canCreate && (
          <button
            onClick={async () => {
              const saleId = await prompt("Enter Sale ID to create return for:", { title: "Create return", placeholder: "Sale ID", required: true, confirmLabel: "Continue" });
              if (saleId) {
                navigate(`/${window.location.pathname.split('/')[1]}/v1/sales/returns/create/${saleId}`);
              }
            }}
            className="flex items-center gap-2 px-4 py-2 bg-olive text-white rounded-field hover:bg-olive-dark"
          >
            <Plus size={20} />
            Create Return
          </button>
        )}
      </div>

      <div className="mb-6 flex gap-4">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-charcoal/40" size={20} />
          <input
            type="text"
            placeholder="Search return number..."
            value={filters.q}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            className="w-full pl-10 pr-4 py-2 rounded-field border border-charcoal/10 focus:outline-none focus:ring-2 focus:ring-olive"
          />
        </div>
        {showBranchFilter && branches.length > 1 && (
          <select
            value={filters.branch_id}
            onChange={(e) => setFilters({ ...filters, branch_id: e.target.value })}
            className="px-4 py-2 rounded-field border border-charcoal/10 focus:outline-none focus:ring-2 focus:ring-olive"
          >
            <option value="">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        )}
        <select
          value={filters.status}
          onChange={(e) => setFilters({ ...filters, status: e.target.value })}
          className="px-4 py-2 rounded-field border border-charcoal/10 focus:outline-none focus:ring-2 focus:ring-olive"
        >
          <option value="">All Status</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="reject">Rejected</option>
          <option value="voided">Voided</option>
        </select>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-coral/10 text-coral rounded-field">{error}</div>
      )}

      {loading ? (
        <div className="text-center text-charcoal/50 py-8">Loading returns...</div>
      ) : returns.length === 0 ? (
        <div className="text-center text-charcoal/50 py-8">No returns found</div>
      ) : (
        <div className="rounded-field border border-charcoal/10 bg-warmcream/50 overflow-hidden">
          <table className="w-full">
            <thead className="bg-charcoal/5">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-medium text-charcoal/70">Return #</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-charcoal/70">Sale #</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-charcoal/70">Branch</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-charcoal/70">Status</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-charcoal/70">Refund Amount</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-charcoal/70">Date</th>
                <th className="px-4 py-3 text-left text-sm font-medium text-charcoal/70">Actions</th>
              </tr>
            </thead>
            <tbody>
              {returns.map((ret) => {
                const StatusIcon = statusIcons[ret.status];
                return (
                  <tr key={ret.id} className="border-t border-charcoal/10 hover:bg-charcoal/5">
                    <td className="px-4 py-3 font-medium text-charcoal">{ret.return_number}</td>
                    <td className="px-4 py-3 text-charcoal">#{ret.sale_id}</td>
                    <td className="px-4 py-3 text-charcoal/70">{ret.branch?.name || "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-sm ${statusColors[ret.status]}`}>
                        <StatusIcon size={14} />
                        {ret.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-charcoal">{Number(ret.total_refund_amount).toLocaleString()} MMK</td>
                    <td className="px-4 py-3 text-charcoal/70">{new Date(ret.created_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      <button
                        onClick={() => navigate(`/${window.location.pathname.split('/')[1]}/v1/sales/returns/${ret.id}`)}
                        className="text-olive hover:text-olive-dark"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
