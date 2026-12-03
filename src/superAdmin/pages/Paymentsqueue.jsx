import { useCallback, useEffect, useState } from "react";
import {
  Check,
  X,
  ChevronRight,
  Loader2,
  ImageOff,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import apiService from "../../services/api";
import ShoppilotLoader from "../../components/ShoppilotLoader";

const STATUS_FILTERS = [
  { value: "pending_verification", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "expired", label: "Expired" },
];

const STATUS_STYLES = {
  pending_verification: "badge bg-olive/10 text-olive-dark",
  approved: "badge-active",
  rejected: "badge bg-coral/15 text-coral",
  expired: "badge-inactive",
};

const METHOD_LABELS = {
  bank_transfer: "Bank Transfer",
  kbz_pay: "KBZ Pay",
  wave_pay: "Wave Pay",
  other: "Other",
};

function StatusBadge({ status }) {
  const label = status ? status.replace(/_/g, " ") : "unknown";
  return <span className={STATUS_STYLES[status] || "badge-neutral"}>{label}</span>;
}

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function formatCurrency(amount) {
  if (amount == null) return "—";
  return `${Number(amount).toLocaleString()} MMK`;
}

export default function PaymentsQueuePage() {
  const { token } = useAuth();

  const [payments, setPayments] = useState([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [status, setStatus] = useState("pending_verification");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [selectedId, setSelectedId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiService.getPayments(token, { status });
      setPayments(data.payments?.data ?? data.payments ?? []);
      setPendingCount(data.pending_count ?? 0);
    } catch (err) {
      setLoadError(err.message || "Couldn't load payments.");
    } finally {
      setLoading(false);
    }
  }, [token, status]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Payments Queue</h1>
          <p className="text-sm text-charcoal/60">Verify shop-owner payment proofs</p>
        </div>
        {pendingCount > 0 && (
          <span className="badge bg-coral/15 text-coral">{pendingCount} awaiting verification</span>
        )}
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            onClick={() => setStatus(f.value)}
            className={`rounded-field px-4 py-2 text-sm font-medium transition ${
              status === f.value
                ? "bg-olive text-ivory"
                : "border border-charcoal/10 bg-ivory text-charcoal/70 hover:bg-warmcream"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="card !p-0 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <ShoppilotLoader size={48} label="Loading payments..." />
          </div>
        ) : loadError ? (
          <p className="p-6 text-center text-sm text-coral">{loadError}</p>
        ) : payments.length === 0 ? (
          <p className="p-6 text-center text-sm text-charcoal/50">No payments in this queue.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[980px] w-full text-left text-sm">
            <thead className="border-b border-charcoal/10 text-xs uppercase tracking-wide text-charcoal/50">
              <tr>
                <th className="min-w-[180px] px-6 py-3 font-medium">Shop</th>
                <th className="px-6 py-3 font-medium">Plan</th>
                <th className="px-6 py-3 font-medium">Amount</th>
                <th className="px-6 py-3 font-medium">Method</th>
                <th className="min-w-[140px] px-6 py-3 font-medium">Reference</th>
                <th className="px-6 py-3 font-medium">Status</th>
                <th className="px-6 py-3 font-medium">Submitted</th>
                <th className="px-6 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal/10">
              {payments.map((p) => (
                <tr
                  key={p.id}
                  onClick={() => setSelectedId(p.id)}
                  className="cursor-pointer transition hover:bg-warmcream"
                >
                  <td className="max-w-[220px] truncate px-6 py-4 font-medium text-charcoal">{p.shop_owner?.shop_name ?? "-"}</td>
                  <td className="px-6 py-4 text-charcoal/70">{p.plan?.name ?? "-"}</td>
                  <td className="px-6 py-4 text-charcoal/70">{formatCurrency(p.amount)}</td>
                  <td className="px-6 py-4 text-charcoal/70">{METHOD_LABELS[p.method] ?? p.method ?? "-"}</td>
                  <td className="whitespace-nowrap px-6 py-4 font-mono text-xs text-charcoal/60">{p.reference_code}</td>
                  <td className="px-6 py-4">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-6 py-4 text-charcoal/60">{formatDate(p.created_at)}</td>
                  <td className="px-6 py-4 text-right text-charcoal/30">
                    <ChevronRight size={16} />
                  </td>
                </tr>
              ))}
            </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedId && (
        <PaymentDrawer
          id={selectedId}
          token={token}
          onClose={() => setSelectedId(null)}
          onResolved={load}
        />
      )}
    </div>
  );
}

function PaymentDrawer({ id, token, onClose, onResolved }) {
  const [loading, setLoading] = useState(true);
  const [payment, setPayment] = useState(null);
  const [error, setError] = useState(null);

  const [saving, setSaving] = useState(null); // "approve" | "reject" | null
  const [actionError, setActionError] = useState(null);
  const [rejecting, setRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiService.getPayment(token, id);
      setPayment(data.payment ?? data);
    } catch (err) {
      setError(err.message || "Couldn't load this payment.");
    } finally {
      setLoading(false);
    }
  }, [token, id]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleApprove() {
    setSaving("approve");
    setActionError(null);
    try {
      await apiService.approvePayment(token, id);
      onResolved();
      onClose();
    } catch (err) {
      setActionError(err.message || "Couldn't approve this payment.");
    } finally {
      setSaving(null);
    }
  }

  async function handleReject() {
    setSaving("reject");
    setActionError(null);
    try {
      await apiService.rejectPayment(token, id, { rejection_reason: rejectionReason });
      onResolved();
      onClose();
    } catch (err) {
      setActionError(err.message || "Couldn't reject this payment.");
    } finally {
      setSaving(null);
    }
  }

  const isPending = payment?.status === "pending_verification";

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-charcoal/40" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-lg flex-col overflow-y-auto bg-warmcream shadow-2xl">
        <div className="flex items-center justify-between border-b border-charcoal/10 bg-ivory px-6 py-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-charcoal">
              {payment?.shop_owner?.shop_name ?? "Payment"}
            </h2>
            {payment && <StatusBadge status={payment.status} />}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-charcoal/50 transition hover:bg-charcoal/5 hover:text-charcoal"
          >
            <X size={18} />
          </button>
        </div>

        {loading ? (
          <div className="flex flex-1 items-center justify-center">
            <ShoppilotLoader size={40} label="Loading..." />
          </div>
        ) : error ? (
          <p className="p-6 text-sm text-coral">{error}</p>
        ) : (
          <div className="flex-1 space-y-6 p-6">
            <div className="card grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-charcoal/50">Requested plan</p>
                <p className="font-medium text-charcoal">{payment.plan?.name ?? "—"}</p>
              </div>
              <div>
                <p className="text-charcoal/50">Current plan</p>
                <p className="font-medium text-charcoal">
                  {payment.shop_owner?.subscription?.plan?.name ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-charcoal/50">Amount</p>
                <p className="font-medium text-charcoal">{formatCurrency(payment.amount)}</p>
              </div>
              <div>
                <p className="text-charcoal/50">Method</p>
                <p className="font-medium text-charcoal">{METHOD_LABELS[payment.method] ?? payment.method ?? "-"}</p>
              </div>
              <div>
                <p className="text-charcoal/50">Reference</p>
                <p className="break-all font-mono text-charcoal">{payment.reference_code}</p>
              </div>
              <div>
                <p className="text-charcoal/50">Submitted</p>
                <p className="font-medium text-charcoal">{formatDate(payment.created_at)}</p>
              </div>
              {!isPending && (
                <>
                  <div>
                    <p className="text-charcoal/50">Verified by</p>
                    <p className="font-medium text-charcoal">{payment.verified_by?.name ?? "—"}</p>
                  </div>
                  <div>
                    <p className="text-charcoal/50">Verified at</p>
                    <p className="font-medium text-charcoal">{formatDate(payment.verified_at)}</p>
                  </div>
                </>
              )}
              {payment.status === "rejected" && payment.rejection_reason && (
                <div className="col-span-2">
                  <p className="text-charcoal/50">Rejection reason</p>
                  <p className="font-medium text-charcoal">{payment.rejection_reason}</p>
                </div>
              )}
            </div>

            <div className="card">
              <h3 className="mb-3 text-sm font-semibold text-charcoal">Payment proof</h3>
              {payment.proof_url ? (
                <a href={payment.proof_url} target="_blank" rel="noreferrer">
                  <img
                    src={payment.proof_url}
                    alt="Payment proof"
                    className="max-h-80 w-full rounded-field border border-charcoal/10 object-contain"
                  />
                </a>
              ) : (
                <div className="flex flex-col items-center gap-2 py-8 text-charcoal/40">
                  <ImageOff size={28} />
                  <p className="text-sm">No proof uploaded yet</p>
                </div>
              )}
            </div>

            {isPending && (
              <div className="card space-y-3">
                {actionError && <p className="text-sm text-coral">{actionError}</p>}

                {rejecting ? (
                  <>
                    <textarea
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      className="field-input"
                      rows={3}
                      placeholder="Reason for rejecting (required)"
                      required
                    />
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setRejecting(false)}
                        className="btn-secondary"
                        disabled={saving === "reject"}
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={handleReject}
                        className="btn-danger"
                        disabled={saving === "reject" || !rejectionReason.trim()}
                      >
                        {saving === "reject" ? "Rejecting..." : "Confirm reject"}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setRejecting(true)}
                      className="btn-danger flex flex-1 items-center justify-center gap-2"
                      disabled={!!saving}
                    >
                      <X size={16} />
                      Reject
                    </button>
                    <button
                      type="button"
                      onClick={handleApprove}
                      className="btn-primary flex flex-1 items-center justify-center gap-2"
                      disabled={!!saving}
                    >
                      {saving === "approve" ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <Check size={16} />
                      )}
                      Approve
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}