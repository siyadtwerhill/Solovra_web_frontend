import { useCallback, useEffect, useState } from "react";
import {
  ArrowUp,
  ArrowDown,
  Upload,
  Copy,
  Check,
  Clock,
  History,
  Loader2,
  X,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import apiService from "../../services/api";
import ShoppilotLoader from "../../components/ShoppilotLoader";
import { useDialog } from "../../contexts/DialogContext";

const SUB_STATUS_STYLES = {
  active: "badge-active",
  trialing: "badge bg-olive/10 text-olive-dark",
  past_due: "badge bg-coral/15 text-coral",
  cancelled: "badge-inactive",
  expired: "badge-inactive",
};

const PAYMENT_STATUS_STYLES = {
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

function StatusBadge({ status, styles }) {
  const label = status ? status.replace(/_/g, " ") : "unknown";
  return <span className={styles[status] || "badge-neutral"}>{label}</span>;
}

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function formatCurrency(amount) {
  if (amount == null) return "—";
  return `${Number(amount).toLocaleString()} MMK`;
}

export default function SubscriptionPage() {
  const { token, refreshUser } = useAuth();
  const { alert } = useDialog();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [plans, setPlans] = useState([]);
  const [pendingPayment, setPendingPayment] = useState(null);

  const [planAction, setPlanAction] = useState(null); // { plan, kind: "upgrade" | "downgrade" }
  const [method, setMethod] = useState("kbz_pay");
  const [actionSaving, setActionSaving] = useState(false);
  const [actionError, setActionError] = useState(null);

  const [proofFile, setProofFile] = useState(null);
  const [proofPreview, setProofPreview] = useState(null);
  const [uploading, setUploading] = useState(false);

  const [copied, setCopied] = useState(false);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiService.getMySubscription(token);
      setSubscription(data.subscription ?? null);
      setPlans(data.plans ?? []);
      setPendingPayment(data.pending_payment ?? null);
      refreshUser?.(token);
    } catch (err) {
      setError(err.message || "Couldn't load your subscription.");
    } finally {
      setLoading(false);
    }
  }, [token, refreshUser]);

  useEffect(() => {
    load();
  }, [load]);

  const currentPrice = subscription?.plan?.price_monthly ?? 0;

  function openPlanAction(plan) {
    setActionError(null);
    const kind = plan.price_monthly >= currentPrice ? "upgrade" : "downgrade";
    setPlanAction({ plan, kind });
  }

  async function handleUpgradeConfirm() {
    setActionSaving(true);
    setActionError(null);
    try {
      await apiService.initiatePayment(token, { plan_id: planAction.plan.id, method });
      setPlanAction(null);
      await load();
      refreshUser?.(token);
    } catch (err) {
      setActionError(err.message || "Couldn't start the payment.");
    } finally {
      setActionSaving(false);
    }
  }

  async function handleDowngradeConfirm() {
    setActionSaving(true);
    setActionError(null);
    try {
      const res = await apiService.scheduleDowngrade(token, { plan_id: planAction.plan.id });
      setPlanAction(null);
      await load();
      await alert(res.message || "Downgrade scheduled.", { title: "Plan updated" });
    } catch (err) {
      setActionError(err.message || "Couldn't schedule the downgrade.");
    } finally {
      setActionSaving(false);
    }
  }

  function handleProofSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setProofFile(file);
    setProofPreview(URL.createObjectURL(file));
  }

  async function handleProofUpload() {
    if (!proofFile || !pendingPayment) return;
    setUploading(true);
    try {
      await apiService.uploadPaymentProof(token, pendingPayment.id, proofFile);
      setProofFile(null);
      setProofPreview(null);
      await load();
      refreshUser?.(token);
    } catch (err) {
      await alert(err.message || "Couldn't upload proof.", { title: "Upload failed" });
    } finally {
      setUploading(false);
    }
  }

  function copyReference() {
    if (!pendingPayment) return;
    navigator.clipboard.writeText(pendingPayment.reference_code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  async function toggleHistory() {
    const next = !historyOpen;
    setHistoryOpen(next);
    if (next && !history) {
      setHistoryLoading(true);
      try {
        const data = await apiService.getPaymentHistory(token);
        setHistory(data.payments?.data ?? data.payments ?? []);
      } catch (err) {
        console.error("Failed to load payment history:", err);
      } finally {
        setHistoryLoading(false);
      }
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <ShoppilotLoader size={60} label="Loading subscription..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-2xl">
        <p className="text-sm text-coral">{error}</p>
      </div>
    );
  }

  const changesBlocked = !!pendingPayment;

  return (
    <div className="max-w-4xl">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-semibold text-charcoal">Subscription & Billing</h1>
        <p className="text-sm text-charcoal/60">Manage your plan and payments</p>
      </div>

      {/* Current plan */}
      <div className="card mb-6">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div>
            <p className="text-sm text-charcoal/60">Current plan</p>
            <p className="font-display text-xl font-semibold text-charcoal">
              {subscription?.plan?.name ?? "No plan"}
            </p>
          </div>

          <div className="flex flex-1 items-center justify-end gap-8 text-sm">
            <div>
              <p className="text-charcoal/50">Price</p>
              <p className="font-medium text-charcoal">{formatCurrency(currentPrice)}/mo</p>
            </div>
            <div>
              <p className="text-charcoal/50">Renews</p>
              <p className="font-medium text-charcoal">{formatDate(subscription?.current_period_end)}</p>
            </div>
            {subscription?.status === "trialing" && (
              <div>
                <p className="text-charcoal/50">Trial ends</p>
                <p className="font-medium text-charcoal">{formatDate(subscription?.trial_ends_at)}</p>
              </div>
            )}
            {subscription && <StatusBadge status={subscription.status} styles={SUB_STATUS_STYLES} />}
          </div>
        </div>

        {subscription?.pendingPlan && (
          <p className="mt-4 rounded-field bg-charcoal/5 px-4 py-2.5 text-sm text-charcoal/70">
            Downgrade to <span className="font-medium text-charcoal">{subscription.pendingPlan.name}</span>{" "}
            scheduled for {formatDate(subscription.current_period_end)}.
          </p>
        )}
      </div>

      {/* Pending payment */}
      {pendingPayment && (
        <div className="card mb-6 border-olive/30">
          <div className="flex items-center gap-2 text-charcoal">
            <Clock size={18} className="text-olive" />
            <h2 className="text-sm font-semibold">Payment awaiting verification</h2>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            <div>
              <p className="text-charcoal/50">Plan</p>
              <p className="font-medium text-charcoal">{pendingPayment.plan?.name ?? "—"}</p>
            </div>
            <div>
              <p className="text-charcoal/50">Amount</p>
              <p className="font-medium text-charcoal">{formatCurrency(pendingPayment.amount)}</p>
            </div>
            <div>
              <p className="text-charcoal/50">Method</p>
              <p className="font-medium text-charcoal">{METHOD_LABELS[pendingPayment.method]}</p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-field bg-charcoal/5 px-4 py-3">
            <span className="text-sm text-charcoal/60">Reference code</span>
            <span className="font-display text-lg font-semibold tracking-wide text-charcoal">
              {pendingPayment.reference_code}
            </span>
            <button type="button" onClick={copyReference} className="btn-secondary !px-3 !py-1.5 text-xs">
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? "Copied" : "Copy"}
            </button>
            <span className="ml-auto text-xs text-charcoal/50">
              Expires {formatDate(pendingPayment.expires_at)}
            </span>
          </div>

          <p className="mt-3 text-sm text-charcoal/60">
            Send {formatCurrency(pendingPayment.amount)} via {METHOD_LABELS[pendingPayment.method]} using the
            reference code above, then upload your payment proof below.
          </p>

          <div className="mt-4">
            {pendingPayment.proof_url && !proofPreview ? (
              <div className="flex items-center gap-4">
                <img
                  src={pendingPayment.proof_url}
                  alt="Payment proof"
                  className="h-20 w-20 rounded-field border border-charcoal/10 object-cover"
                />
                <p className="text-sm text-charcoal/60">
                  Proof uploaded — awaiting verification. You can replace it below if needed.
                </p>
              </div>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center gap-3">
              <label className="btn-secondary cursor-pointer">
                <Upload size={16} />
                {pendingPayment.proof_url ? "Replace proof" : "Upload proof"}
                <input type="file" accept="image/*" onChange={handleProofSelect} className="hidden" />
              </label>
              {proofPreview && (
                <>
                  <img src={proofPreview} alt="Preview" className="h-12 w-12 rounded-field object-cover" />
                  <button
                    type="button"
                    onClick={handleProofUpload}
                    className="btn-primary"
                    disabled={uploading}
                  >
                    {uploading ? "Uploading…" : "Submit proof"}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Available plans */}
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-charcoal">Available plans</h2>
        {changesBlocked && (
          <p className="text-xs text-charcoal/50">Resolve your pending payment before changing plans.</p>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {plans
          .filter((p) => p.id !== subscription?.plan?.id)
          .map((plan) => {
            const isUpgrade = plan.price_monthly >= currentPrice;
            return (
              <div key={plan.id} className="card flex flex-col">
                <p className="font-display text-lg font-semibold text-charcoal">{plan.name}</p>
                <p className="mt-1 text-sm text-charcoal/60">{formatCurrency(plan.price_monthly)}/mo</p>
                <button
                  type="button"
                  onClick={() => openPlanAction(plan)}
                  disabled={changesBlocked}
                  className={`mt-4 ${isUpgrade ? "btn-primary" : "btn-secondary"}`}
                >
                  {isUpgrade ? <ArrowUp size={16} /> : <ArrowDown size={16} />}
                  {isUpgrade ? "Upgrade" : "Downgrade"}
                </button>
              </div>
            );
          })}
      </div>

      {/* Payment history */}
      <div className="mt-8">
        <button
          type="button"
          onClick={toggleHistory}
          className="flex items-center gap-2 text-sm font-semibold text-charcoal/70 hover:text-charcoal"
        >
          <History size={16} />
          Payment history
        </button>
        {historyOpen && (
          <div className="card mt-3 !p-0 overflow-hidden">
            {historyLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 size={20} className="animate-spin text-charcoal/40" />
              </div>
            ) : !history?.length ? (
              <p className="p-6 text-center text-sm text-charcoal/50">No payments yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-charcoal/10 text-xs uppercase tracking-wide text-charcoal/50">
                  <tr>
                    <th className="px-6 py-3 font-medium">Plan</th>
                    <th className="px-6 py-3 font-medium">Amount</th>
                    <th className="px-6 py-3 font-medium">Method</th>
                    <th className="px-6 py-3 font-medium">Status</th>
                    <th className="px-6 py-3 font-medium">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal/10">
                  {history.map((p) => (
                    <tr key={p.id}>
                      <td className="px-6 py-3 text-charcoal">{p.plan?.name ?? "—"}</td>
                      <td className="px-6 py-3 text-charcoal/70">{formatCurrency(p.amount)}</td>
                      <td className="px-6 py-3 text-charcoal/70">{METHOD_LABELS[p.method]}</td>
                      <td className="px-6 py-3">
                        <StatusBadge status={p.status} styles={PAYMENT_STATUS_STYLES} />
                      </td>
                      <td className="px-6 py-3 text-charcoal/60">{formatDate(p.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* Plan action modal */}
      {planAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-charcoal/40" onClick={() => setPlanAction(null)} />
          <div className="card relative w-full max-w-sm">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-charcoal">
                {planAction.kind === "upgrade" ? "Upgrade" : "Downgrade"} to {planAction.plan.name}
              </h3>
              <button type="button" onClick={() => setPlanAction(null)} className="text-charcoal/50">
                <X size={18} />
              </button>
            </div>

            {actionError && <p className="mb-3 text-sm text-coral">{actionError}</p>}

            {planAction.kind === "upgrade" ? (
              <>
                <p className="mb-3 text-sm text-charcoal/60">
                  {formatCurrency(planAction.plan.price_monthly)}/mo — choose how you'll pay:
                </p>
                <div className="space-y-2">
                  {Object.entries(METHOD_LABELS).map(([value, label]) => (
                    <label
                      key={value}
                      className={`flex cursor-pointer items-center gap-3 rounded-field border px-4 py-2.5 text-sm transition ${
                        method === value ? "border-olive bg-olive/5 text-charcoal" : "border-charcoal/10 text-charcoal/70"
                      }`}
                    >
                      <input
                        type="radio"
                        name="method"
                        value={value}
                        checked={method === value}
                        onChange={() => setMethod(value)}
                        className="accent-olive"
                      />
                      {label}
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleUpgradeConfirm}
                  className="btn-primary mt-4 w-full justify-center"
                  disabled={actionSaving}
                >
                  {actionSaving ? "Starting…" : "Continue"}
                </button>
              </>
            ) : (
              <>
                <p className="mb-4 text-sm text-charcoal/60">
                  This takes effect at the end of your current billing period (
                  {formatDate(subscription?.current_period_end)}) — you keep what you've already paid for
                  until then.
                </p>
                <button
                  type="button"
                  onClick={handleDowngradeConfirm}
                  className="btn-primary w-full justify-center"
                  disabled={actionSaving}
                >
                  {actionSaving ? "Scheduling…" : "Confirm downgrade"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
