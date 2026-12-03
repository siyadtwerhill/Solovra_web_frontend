import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";

const fieldClass = "field-input";
const money = (n) => `${Number(n || 0).toLocaleString()} MMK`;
const firstError = (err) => (err?.errors && Object.values(err.errors)[0]?.[0]) || err?.message;
const ymd = (d) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const STATUS_COLORS = {
  active: "bg-softlime/30 text-olive-dark",
  settled: "bg-charcoal/5 text-charcoal/60",
  cancelled: "bg-coral/10 text-coral",
};

/* ---------- Modal ---------- */
function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className="flex max-h-[92vh] w-full max-w-xl flex-col rounded-t-card border border-charcoal/10 bg-ivory text-charcoal shadow-2xl sm:rounded-card">
        <div className="flex items-center justify-between border-b border-charcoal/10 px-5 py-4">
          <h2 className="font-display text-lg font-semibold">{title}</h2>
          <button type="button" aria-label="Close dialog" onClick={onClose} className="px-2 text-lg leading-none text-charcoal/60 hover:text-charcoal">×</button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

function Field({ label, hint, className = "", children }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      <span className="text-xs font-medium text-charcoal/70">{label}</span>
      {children}
      {hint && <span className="block text-xs text-charcoal/50">{hint}</span>}
    </label>
  );
}

const ErrorBanner = ({ error }) => error
  ? <div role="alert" className="mb-3 rounded-field bg-coral/10 p-3 text-sm text-coral">{error}</div> : null;

/* ---------- Form Dialog ---------- */
function BudgetDialog({ budget, registers, saving, error, onSubmit, onClose }) {
  const editing = Boolean(budget);
  const [form, setForm] = useState({
    cash_register_id: budget?.cash_register_id ? String(budget.cash_register_id) : "",
    name: budget?.name ?? "",
    allocated_amount: budget?.allocated_amount ?? "",
    recipient: budget?.recipient ?? "",
    description: budget?.description ?? "",
    allocated_date: budget?.allocated_date ?? ymd(new Date()),
  });
  const [localError, setLocalError] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const openRegisters = registers.filter((r) => r.status === "open");

  function submit(e) {
    e.preventDefault();
    if (!form.cash_register_id) return setLocalError("Cash register is required.");
    onSubmit(form);
  }

  return (
    <Modal title={editing ? "Edit budget" : "Allocate new budget"} onClose={onClose}>
      <ErrorBanner error={localError || error} />
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Budget name" className="sm:col-span-2">
          <input className={fieldClass} required autoFocus placeholder="e.g. November supplies" value={form.name} onChange={set("name")} />
        </Field>

        <Field label="Cash register">
          <select className={fieldClass} required value={form.cash_register_id} onChange={set("cash_register_id")}>
            <option value="">Select register</option>
            {openRegisters.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.branch?.name} · {money(r.current_balance)} available</option>)}
          </select>
        </Field>

        <Field label="Amount (MMK)">
          <input className={fieldClass} type="number" min="0.01" step="0.01" required value={form.allocated_amount} onChange={set("allocated_amount")} />
        </Field>

        <Field label="Allocated date">
          <input className={fieldClass} type="date" required value={form.allocated_date} onChange={set("allocated_date")} />
        </Field>

        <Field label="Recipient (optional)" className="sm:col-span-2">
          <input className={fieldClass} placeholder="Who can use this budget" value={form.recipient} onChange={set("recipient")} />
        </Field>

        <Field label="Notes (optional)" className="sm:col-span-2">
          <textarea className={fieldClass} rows={2} maxLength={1000} value={form.description} onChange={set("description")} />
        </Field>

        <div className="flex justify-end gap-2 pt-1 sm:col-span-2">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Allocate"}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Page ---------- */
export default function ExpenseBudgetsPage() {
  const { token } = useAuth();
  const { can, user } = usePermissions();
  const isOwner = user?.role === 'shop_owner';

  const [budgets, setBudgets] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [registers, setRegisters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useState(null);
  const [dialogError, setDialogError] = useState(null);
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState(null); // { type: "form" | "settle" | "cancel", budget? }

  useEffect(() => {
    apiService.getCashRegisters(token).then((r) => setRegisters(Array.isArray(r) ? r : r?.data ?? [])).catch(() => {});
  }, [token]);

  const load = useCallback(async (page = 1) => {
    try {
      const r = await apiService.getExpenseBudgets(token, { all: true, page, per_page: 50 });
      setBudgets(Array.isArray(r) ? r : r?.data ?? []);
      setPagination(Array.isArray(r) ? null : {
        currentPage: r.current_page, lastPage: r.last_page, total: r.total, from: r.from, to: r.to,
      });
      setPageError(null);
    } catch (err) {
      setPageError(firstError(err) || "Could not load budgets.");
    } finally { setLoading(false); }
  }, [token]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- load performs the initial API request.
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const closeDialog = useCallback(() => { setDialog(null); setDialogError(null); }, []);
  const openDialog = (type, budget) => { setDialogError(null); setNotice(""); setDialog({ type, budget }); };

  async function run(fn, success) {
    setSaving(true); setDialogError(null);
    try {
      await fn();
      setNotice(success); closeDialog();
      await load();
      apiService.getCashRegisters(token).then((r) => setRegisters(Array.isArray(r) ? r : r?.data ?? [])).catch(() => {});
    } catch (err) { setDialogError(firstError(err) || "That did not work. Try again."); }
    finally { setSaving(false); }
  }

  const active = budgets.filter((b) => b.status === "active");
  const inactive = budgets.filter((b) => b.status !== "active");

  if (loading) return <div className="p-8 text-center text-charcoal/50">Loading…</div>;

  return (
    <div className="w-full space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Expense budgets</h1>
          <p className="mt-1 text-sm text-charcoal/60">Owner-allocated funds for front-counter expenses. When you allocate a budget, cash is added to the register. Expenses against the budget reduce both the budget and register balance.</p>
        </div>
        {isOwner && can("expenses.create") && (
          <button type="button" className="btn-primary inline-flex items-center gap-2" onClick={() => openDialog("form")}><Plus size={16} /> Allocate budget</button>
        )}
      </header>

      <div className="sticky top-2 z-10 space-y-2 empty:hidden">
        {pageError && (
          <div role="alert" className="flex items-start justify-between gap-3 rounded-field bg-coral/10 p-3 text-sm text-coral shadow-sm">
            <span>{pageError}</span><button type="button" className="shrink-0 font-medium underline" onClick={() => load(pagination?.currentPage ?? 1)}>Try again</button>
          </div>
        )}
        {notice && <div role="status" className="rounded-field bg-softlime/30 p-3 text-sm text-olive-dark shadow-sm">{notice}</div>}
      </div>

      {active.length === 0 && inactive.length === 0 && (
        <div className="card p-8 text-center text-charcoal/50">
          No budgets allocated yet.
          {isOwner && can("expenses.create") && <> <button type="button" className="underline" onClick={() => openDialog("form")}>Allocate the first budget</button></>}
        </div>
      )}

      {active.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-charcoal">Active budgets ({active.length})</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {active.map((b) => (
              <div key={b.id} className="card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1">
                    <h3 className="font-medium text-charcoal">{b.name}</h3>
                    <p className="text-xs text-charcoal/50">{b.register?.name} · {b.branch?.name}</p>
                  </div>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[b.status]}`}>
                    {b.status}
                  </span>
                </div>
                <div className="mt-3 space-y-1 text-sm">
                  <div className="flex justify-between">
                    <span className="text-charcoal/50">Allocated</span>
                    <span className="text-charcoal">{money(b.allocated_amount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-charcoal/50">Remaining</span>
                    <span className="font-medium text-charcoal">{money(b.remaining_amount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-charcoal/50">Spent</span>
                    <span className="text-charcoal">{money(b.allocated_amount - b.remaining_amount)}</span>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {isOwner && can("expenses.edit") && (
                    <button type="button" className="btn-secondary text-xs py-1" onClick={() => openDialog("form", b)}>Edit</button>
                  )}
                  {isOwner && can("expenses.edit") && (
                    <button type="button" className="btn-secondary text-xs py-1" onClick={() => openDialog("settle", b)}>Settle</button>
                  )}
                  {isOwner && can("expenses.delete") && (
                    <button type="button" className="text-xs text-coral underline" onClick={() => openDialog("cancel", b)}>Cancel</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {inactive.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-charcoal/60">Closed budgets ({inactive.length})</h2>
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-charcoal/10 text-charcoal/50">
                  <th className="p-3">Name</th><th className="p-3">Register</th><th className="p-3">Allocated</th><th className="p-3">Remaining</th><th className="p-3">Status</th><th className="p-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {inactive.map((b) => (
                  <tr key={b.id} className="border-t border-charcoal/10 text-charcoal/40">
                    <td className="p-3">{b.name}</td>
                    <td className="p-3">{b.register?.name}</td>
                    <td className="p-3">{money(b.allocated_amount)}</td>
                    <td className="p-3">{money(b.remaining_amount)}</td>
                    <td className="p-3"><span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[b.status]}`}>{b.status}</span></td>
                    <td className="p-3 text-right">
                      <button type="button" className="text-olive text-xs" onClick={() => {/* TODO: Show transactions */}}>History</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {pagination?.lastPage > 1 && (
        <div className="flex items-center justify-between gap-3 text-sm text-charcoal/60">
          <span>Showing {pagination.from}–{pagination.to} of {pagination.total} budgets</span>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" disabled={loading || pagination.currentPage <= 1}
              onClick={() => { setLoading(true); load(pagination.currentPage - 1); }}>Previous</button>
            <span className="self-center">{pagination.currentPage} / {pagination.lastPage}</span>
            <button type="button" className="btn-secondary" disabled={loading || pagination.currentPage >= pagination.lastPage}
              onClick={() => { setLoading(true); load(pagination.currentPage + 1); }}>Next</button>
          </div>
        </div>
      )}

      {dialog?.type === "form" && (
        <BudgetDialog budget={dialog.budget} registers={registers} saving={saving} error={dialogError} onClose={closeDialog}
          onSubmit={(data) => run(() => dialog.budget ? apiService.updateExpenseBudget(token, dialog.budget.id, data) : apiService.createExpenseBudget(token, data), dialog.budget ? "Budget updated." : "Budget allocated.")} />
      )}

      {dialog?.type === "settle" && (
        <Modal title={`Settle budget?`} onClose={closeDialog}>
          <ErrorBanner error={dialogError} />
          <p className="text-sm text-charcoal/70 mb-4">
            Settle <strong>{dialog.budget.name}</strong>? The remaining amount of {money(dialog.budget.remaining_amount)} will be returned to the owner, deducted from the register, and the budget will be closed.
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={closeDialog} disabled={saving}>Cancel</button>
            <button className="btn-primary" disabled={saving} onClick={() => run(() => apiService.settleExpenseBudget(token, dialog.budget.id), "Budget settled.")}>Settle budget</button>
          </div>
        </Modal>
      )}

      {dialog?.type === "cancel" && (
        <Modal title={`Cancel budget?`} onClose={closeDialog}>
          <ErrorBanner error={dialogError} />
          <p className="text-sm text-charcoal/70 mb-4">
            Cancel <strong>{dialog.budget.name}</strong>? This will close the budget without returning funds. Use this only for corrections. The budget will be kept in history.
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={closeDialog} disabled={saving}>Cancel</button>
            <button className="btn-primary" disabled={saving} onClick={() => run(() => apiService.deleteExpenseBudget(token, dialog.budget.id), "Budget cancelled.")}>Cancel budget</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
