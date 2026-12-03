import { useEffect, useState, useCallback } from "react";
import {
  Search,
  X,
  RefreshCw,
  CalendarPlus,
  Ban,
  ChevronRight,
  Loader2,
  History,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import apiService from "../../services/api";
import ShoppilotLoader from "../../components/ShoppilotLoader";

const STATUS_FILTERS = [
  { value: "", label: "All statuses" },
  { value: "trialing", label: "Trialing" },
  { value: "active", label: "Active" },
  { value: "past_due", label: "Past due" },
  { value: "cancelled", label: "Cancelled" },
  { value: "expired", label: "Expired" },
];

const STATUS_STYLES = {
  active: "badge-active",
  trialing: "badge bg-olive/10 text-olive-dark",
  past_due: "badge bg-coral/15 text-coral",
  cancelled: "badge-inactive",
  expired: "badge-inactive",
};

function StatusBadge({ status }) {
  const label = status ? status.replace("_", " ") : "unknown";
  return <span className={STATUS_STYLES[status] || "badge-neutral"}>{label}</span>;
}

function StatCard({ label, value }) {
  return (
    <div className="card">
      <p className="text-sm text-charcoal/60">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold text-charcoal">{value ?? "—"}</p>
    </div>
  );
}

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export default function SubscriptionsPage() {
  const { token } = useAuth();

  const [subscriptions, setSubscriptions] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  const [selectedId, setSelectedId] = useState(null);

  const loadSubscriptions = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const authToken = localStorage.getItem("auth_token");
      const data = await apiService.getSubscriptions(authToken, { status, search });
      setSubscriptions(data.subscriptions?.data ?? data.data ?? []);
      setStats(data.stats ?? null);
    } catch (error) {
      console.error("Failed to load subscriptions:", error);
      setLoadError(error.message || "Couldn't load subscriptions.");
    } finally {
      setLoading(false);
    }
  }, [status, search]);

  useEffect(() => {
    const timeout = setTimeout(loadSubscriptions, search ? 300 : 0);
    return () => clearTimeout(timeout);
  }, [loadSubscriptions]);

  // Plans seen so far — used to populate the change-plan dropdown without
  // needing a separate plans endpoint.
  const knownPlans = Array.from(
    new Map(
      subscriptions
        .filter((s) => s.plan)
        .map((s) => [s.plan.id, s.plan])
    ).values()
  );

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Subscriptions</h1>
          <p className="text-sm text-charcoal/60">Manage shop plans, trials, and cancellations</p>
        </div>
      </div>

      {stats && (
        <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <StatCard label="Active" value={stats.active_count} />
          <StatCard label="Trialing" value={stats.trialing_count} />
          <StatCard label="At risk" value={stats.at_risk_count} />
          <StatCard label="Expired this month" value={stats.expired_this_month} />
        </div>
      )}

      <div className="card mb-6 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-charcoal/40" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by shop name…"
            className="field-input pl-10"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="field-input w-auto">
          {STATUS_FILTERS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="card !p-0 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <ShoppilotLoader size={48} label="Loading subscriptions..." />
          </div>
        ) : loadError ? (
          <p className="p-6 text-center text-sm text-coral">{loadError}</p>
        ) : subscriptions.length === 0 ? (
          <p className="p-6 text-center text-sm text-charcoal/50">No subscriptions match these filters.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-charcoal/10 text-xs uppercase tracking-wide text-charcoal/50">
              <tr>
                <th className="px-6 py-3 font-medium">Shop</th>
                <th className="px-6 py-3 font-medium">Plan</th>
                <th className="px-6 py-3 font-medium">Status</th>
                <th className="px-6 py-3 font-medium">Trial ends</th>
                <th className="px-6 py-3 font-medium">Period ends</th>
                <th className="px-6 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal/10">
              {subscriptions.map((sub) => (
                <tr
                  key={sub.id}
                  onClick={() => setSelectedId(sub.id)}
                  className="cursor-pointer transition hover:bg-warmcream"
                >
                  <td className="px-6 py-4 font-medium text-charcoal">
                    {sub.shop_owner?.shop_name ?? "—"}
                  </td>
                  <td className="px-6 py-4 text-charcoal/70">{sub.plan?.name ?? "—"}</td>
                  <td className="px-6 py-4">
                    <StatusBadge status={sub.status} />
                  </td>
                  <td className="px-6 py-4 text-charcoal/60">{formatDate(sub.trial_ends_at)}</td>
                  <td className="px-6 py-4 text-charcoal/60">{formatDate(sub.current_period_end)}</td>
                  <td className="px-6 py-4 text-right text-charcoal/30">
                    <ChevronRight size={16} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selectedId && (
        <SubscriptionDrawer
          id={selectedId}
          plans={knownPlans}
          onClose={() => setSelectedId(null)}
          onChanged={loadSubscriptions}
        />
      )}
    </div>
  );
}

function SubscriptionDrawer({ id, plans, onClose, onChanged }) {
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState(null);

  const [savingAction, setSavingAction] = useState(null); // "plan" | "trial" | "cancel" | null
  const [actionError, setActionError] = useState(null);

  const [planId, setPlanId] = useState("");
  const [planReason, setPlanReason] = useState("");
  const [trialDays, setTrialDays] = useState(7);
  const [cancelReason, setCancelReason] = useState("");
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const authToken = localStorage.getItem("auth_token");
      const data = await apiService.getSubscription(authToken, id);
      setDetail(data.subscription ?? data);
      setPlanId(String((data.subscription ?? data).plan?.id ?? ""));
    } catch (err) {
      setError(err.message || "Couldn't load this subscription.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleChangePlan(e) {
    e.preventDefault();
    setSavingAction("plan");
    setActionError(null);
    try {
      const authToken = localStorage.getItem("auth_token");
      await apiService.changeSubscriptionPlan(authToken, id, { plan_id: planId, reason: planReason });
      setPlanReason("");
      await load();
      onChanged();
    } catch (err) {
      setActionError(err.message || "Couldn't change the plan.");
    } finally {
      setSavingAction(null);
    }
  }

  async function handleExtendTrial(e) {
    e.preventDefault();
    setSavingAction("trial");
    setActionError(null);
    try {
      const authToken = localStorage.getItem("auth_token");
      await apiService.extendSubscriptionTrial(authToken, id, { days: Number(trialDays) });
      await load();
      onChanged();
    } catch (err) {
      setActionError(err.message || "Couldn't extend the trial.");
    } finally {
      setSavingAction(null);
    }
  }

  async function handleCancel() {
    setSavingAction("cancel");
    setActionError(null);
    try {
      const authToken = localStorage.getItem("auth_token");
      await apiService.cancelSubscription(authToken, id, { reason: cancelReason });
      setConfirmingCancel(false);
      await load();
      onChanged();
    } catch (err) {
      setActionError(err.message || "Couldn't cancel the subscription.");
    } finally {
      setSavingAction(null);
    }
  }

  const isCancelled = detail?.status === "cancelled" || detail?.status === "expired";

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-charcoal/40" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-lg flex-col overflow-y-auto bg-warmcream shadow-2xl">
        <div className="flex items-center justify-between border-b border-charcoal/10 bg-ivory px-6 py-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-charcoal">
              {detail?.shop_owner?.shop_name ?? "Subscription"}
            </h2>
            {detail && <StatusBadge status={detail.status} />}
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
                <p className="text-charcoal/50">Current plan</p>
                <p className="font-medium text-charcoal">{detail.plan?.name ?? "—"}</p>
              </div>
              <div>
                <p className="text-charcoal/50">Trial ends</p>
                <p className="font-medium text-charcoal">{formatDate(detail.trial_ends_at)}</p>
              </div>
              <div>
                <p className="text-charcoal/50">Period ends</p>
                <p className="font-medium text-charcoal">{formatDate(detail.current_period_end)}</p>
              </div>
              <div>
                <p className="text-charcoal/50">Cancelled at</p>
                <p className="font-medium text-charcoal">{formatDate(detail.cancelled_at)}</p>
              </div>
            </div>

            {actionError && <p className="text-sm text-coral">{actionError}</p>}

            {!isCancelled && (
              <>
                {/* Change plan */}
                <form onSubmit={handleChangePlan} className="card space-y-3">
                  <div className="flex items-center gap-2 text-charcoal">
                    <RefreshCw size={16} className="text-olive" />
                    <h3 className="text-sm font-semibold">Change plan</h3>
                  </div>
                  <select
                    value={planId}
                    onChange={(e) => setPlanId(e.target.value)}
                    className="field-input"
                    required
                  >
                    <option value="" disabled>
                      Select a plan
                    </option>
                    {plans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name}
                      </option>
                    ))}
                  </select>
                  <textarea
                    value={planReason}
                    onChange={(e) => setPlanReason(e.target.value)}
                    className="field-input"
                    rows={2}
                    placeholder="Reason (optional)"
                  />
                  <button type="submit" className="btn-primary" disabled={savingAction === "plan"}>
                    {savingAction === "plan" ? "Changing…" : "Change plan"}
                  </button>
                </form>

                {/* Extend trial */}
                {detail.status === "trialing" && (
                  <form onSubmit={handleExtendTrial} className="card space-y-3">
                    <div className="flex items-center gap-2 text-charcoal">
                      <CalendarPlus size={16} className="text-olive" />
                      <h3 className="text-sm font-semibold">Extend trial</h3>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="number"
                        min={1}
                        value={trialDays}
                        onChange={(e) => setTrialDays(e.target.value)}
                        className="field-input w-28"
                      />
                      <span className="text-sm text-charcoal/60">days</span>
                    </div>
                    <button type="submit" className="btn-secondary" disabled={savingAction === "trial"}>
                      {savingAction === "trial" ? "Extending…" : "Extend trial"}
                    </button>
                  </form>
                )}

                {/* Cancel */}
                <div className="card space-y-3">
                  <div className="flex items-center gap-2 text-coral">
                    <Ban size={16} />
                    <h3 className="text-sm font-semibold">Cancel subscription</h3>
                  </div>
                  {confirmingCancel ? (
                    <>
                      <textarea
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        className="field-input"
                        rows={2}
                        placeholder="Reason (optional)"
                      />
                      <div className="flex gap-3">
                        <button
                          type="button"
                          onClick={() => setConfirmingCancel(false)}
                          className="btn-secondary"
                          disabled={savingAction === "cancel"}
                        >
                          Back
                        </button>
                        <button
                          type="button"
                          onClick={handleCancel}
                          className="btn-danger"
                          disabled={savingAction === "cancel"}
                        >
                          {savingAction === "cancel" ? "Cancelling…" : "Confirm cancel"}
                        </button>
                      </div>
                    </>
                  ) : (
                    <button type="button" onClick={() => setConfirmingCancel(true)} className="btn-danger">
                      Cancel subscription
                    </button>
                  )}
                </div>
              </>
            )}

            {/* Change history */}
            <div className="card space-y-3">
              <div className="flex items-center gap-2 text-charcoal">
                <History size={16} className="text-olive" />
                <h3 className="text-sm font-semibold">Change history</h3>
              </div>
              {!detail.changes?.length ? (
                <p className="text-sm text-charcoal/50">No changes recorded yet.</p>
              ) : (
                <ul className="space-y-3">
                  {detail.changes.map((change) => (
                    <li key={change.id} className="border-l-2 border-olive/30 pl-3 text-sm">
                      <p className="text-charcoal">
                        {change.from_plan?.name ?? "—"} → {change.to_plan?.name ?? "—"}
                      </p>
                      <p className="text-xs text-charcoal/50">
                        {formatDate(change.created_at)}
                        {change.changed_by?.name ? ` · by ${change.changed_by.name}` : ""}
                      </p>
                      {change.reason && <p className="mt-1 text-charcoal/70">{change.reason}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}