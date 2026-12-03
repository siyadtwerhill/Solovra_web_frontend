import { useCallback, useEffect, useState } from "react";
import { Plus, Clock, AlertCircle } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import { useFeatures } from "../../hooks/useFeatures";
import PaymentMethodSelect from "../../components/PaymentMethodSelect";

const fieldClass = "field-input";
const money = (n) => `${Number(n || 0).toLocaleString()} MMK`;
const firstError = (err) => (err?.errors && Object.values(err.errors)[0]?.[0]) || err?.message;
const ymd = (d) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const FREQUENCIES = {
  weekly: "Weekly",
  monthly: "Monthly",
  quarterly: "Quarterly",
  yearly: "Yearly",
};

const AMOUNT_TYPES = {
  fixed: "Fixed amount",
  variable: "Variable (estimate shown)",
};

const FUNDING_SOURCES = {
  business: "Business account",
  register: "Cash register",
  owner_paid: "Owner pays personally",
  owner_given: "From a budget",
};

const PAYMENT_METHODS = {
  cash: "Cash",
  bank_transfer: "Bank transfer",
  mobile_wallet: "Mobile wallet",
  card: "Card",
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
function RecurringExpenseDialog({ template, categories, branches, bankAccounts = [], branchLocked, isOwner, saving, error, onSubmit, onClose }) {
  const editing = Boolean(template);
  const [form, setForm] = useState({
    name: template?.name ?? "",
    branch_id: template?.branch_id ? String(template.branch_id) : "",
    expense_category_id: template?.expense_category_id ? String(template.expense_category_id) : "",
    amount_type: template?.amount_type ?? "fixed",
    amount: template?.amount ?? "",
    frequency: template?.frequency ?? "monthly",
    next_due_date: template?.next_due_date ?? ymd(new Date()),
    end_date: template?.end_date ?? "",
    payment_method: template?.payment_method ?? "cash",
    bank_account_id: template?.bank_account_id ? String(template.bank_account_id) : "",
    funding_source: template?.funding_source ?? "business",
    payee: template?.payee ?? "",
    description: template?.description ?? "",
    is_active: template?.is_active ?? true,
  });
  const [localError, setLocalError] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  function submit(e) {
    e.preventDefault();
    if (form.amount_type === "fixed" && !form.amount) return setLocalError("Amount is required for fixed expenses.");
    onSubmit(form);
  }

  return (
    <Modal title={editing ? `Edit recurring expense` : "New recurring expense"} onClose={onClose}>
      <ErrorBanner error={localError || error} />
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2">
          <input className={fieldClass} required autoFocus placeholder="e.g. Shop rent, Electricity bill" value={form.name} onChange={set("name")} />
        </Field>

        <Field label="Category">
          <select className={fieldClass} required value={form.expense_category_id} onChange={set("expense_category_id")}>
            <option value="">Choose category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>

        <Field label="Amount type">
          <select className={fieldClass} required value={form.amount_type} onChange={(e) => setForm({ ...form, amount_type: e.target.value })}>
            {Object.entries(AMOUNT_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>

        <Field label="Amount (MMK)" hint={form.amount_type === "variable" ? "Optional estimate for variable bills" : undefined}>
          <input className={fieldClass} type="number" min="0.01" step="0.01" required={form.amount_type === "fixed"} value={form.amount} onChange={set("amount")} />
        </Field>

        <Field label="Frequency">
          <select className={fieldClass} required value={form.frequency} onChange={set("frequency")}>
            {Object.entries(FREQUENCIES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>

        <Field label="First due date">
          <input className={fieldClass} type="date" required value={form.next_due_date} onChange={set("next_due_date")} />
        </Field>

        <Field label="End date (optional)" hint="Leave empty to continue indefinitely">
          <input className={fieldClass} type="date" min={form.next_due_date} value={form.end_date} onChange={set("end_date")} />
        </Field>

        <Field label="Payment method">
          <PaymentMethodSelect method={form.payment_method} accountId={form.bank_account_id} accounts={bankAccounts}
            branchId={form.branch_id} disabled={form.funding_source === "owner_given" || form.funding_source === "register"}
            onChange={(p) => setForm({ ...form, ...p })} />
        </Field>

        <Field label="Funding source" hint="Who pays this bill?">
          <select className={fieldClass} required value={form.funding_source}
            onChange={(e) => {
              const v = e.target.value;
              setForm({ ...form, funding_source: v,
                payment_method: v === "owner_given" || v === "register" ? "cash" : form.payment_method,
                bank_account_id: v === "owner_given" || v === "register" ? "" : form.bank_account_id });
            }}>
            {Object.entries(FUNDING_SOURCES).map(([v, l]) => (
              <option key={v} value={v} disabled={!isOwner && v === "owner_paid"}>
                {l}{!isOwner && v === "owner_paid" ? " (owner only)" : ""}
              </option>
            ))}
          </select>
        </Field>

        {!branchLocked && (
          <Field label="Branch" hint="Leave empty for shop-wide expenses" className="sm:col-span-2">
            <select className={fieldClass} value={form.branch_id} onChange={set("branch_id")}>
              <option value="">Shop-wide</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
        )}

        <Field label="Payee (optional)" className="sm:col-span-2">
          <input className={fieldClass} placeholder="Landlord, utility company, etc." value={form.payee} onChange={set("payee")} />
        </Field>

        <Field label="Notes (optional)" className="sm:col-span-2">
          <textarea className={fieldClass} rows={2} maxLength={1000} value={form.description} onChange={set("description")} />
        </Field>

        {editing && (
          <Field label="Status" className="sm:col-span-2">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
              <span className="text-sm">Active (will generate expenses)</span>
            </label>
          </Field>
        )}

        <div className="flex justify-end gap-2 pt-1 sm:col-span-2">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Create"}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Pay Dialog ---------- */
function PayDialog({ template, budgets, saving, error, onSubmit, onClose }) {
  const src = template.funding_source;
  const [form, setForm] = useState({
    amount: template.amount ?? "",
    expense_date: ymd(new Date()),
    expense_budget_id: "",
    reference: "",
  });
  const [localError, setLocalError] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const chosenBud = budgets.find((b) => String(b.id) === form.expense_budget_id);

  function submit(e) {
    e.preventDefault();
    const amt = Number(form.amount);
    if (src === "owner_given" && !form.expense_budget_id) return setLocalError("Choose the budget.");
    if (src === "owner_given" && chosenBud) {
      if (chosenBud.register?.status !== "open") return setLocalError("The register for this budget is closed.");
      if (amt > Number(chosenBud.remaining_amount)) return setLocalError("This budget does not have enough left.");
    }
    const payload = { amount: form.amount, expense_date: form.expense_date };
    if (form.reference) payload.reference = form.reference;
    if (src === "owner_given") payload.expense_budget_id = form.expense_budget_id;
    onSubmit(payload);
  }

  return (
    <Modal title={`Pay: ${template.name}`} onClose={onClose}>
      <ErrorBanner error={localError || error} />
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Amount (MMK)" hint={template.amount_type === "variable" ? "Enter the actual bill. The template amount is only an estimate." : undefined}>
          <input className={fieldClass} type="number" min="0.01" step="0.01" required autoFocus value={form.amount} onChange={set("amount")} />
        </Field>
        <Field label="Payment date">
          <input className={fieldClass} type="date" required max={ymd(new Date())} value={form.expense_date} onChange={set("expense_date")} />
        </Field>
        {src === "owner_given" && (
          <Field label="Budget" className="sm:col-span-2" hint={budgets.length === 0 ? "No active budget available." : undefined}>
            <select className={fieldClass} required value={form.expense_budget_id} onChange={set("expense_budget_id")}>
              <option value="">Select budget</option>
              {budgets.map((b) => {
                const closed = b.register?.status !== "open";
                const empty  = Number(b.remaining_amount) <= 0;
                return (
                  <option key={b.id} value={b.id} disabled={closed || empty}>
                    {b.name} · {money(b.remaining_amount)} left{closed ? " (register closed)" : empty ? " (empty)" : ""}
                  </option>
                );
              })}
            </select>
          </Field>
        )}
        {src === "owner_paid" && (
          <p className="rounded-field bg-charcoal/5 p-3 text-sm text-charcoal/70 sm:col-span-2">
            The owner pays personally. A reimbursement will be created automatically.
          </p>
        )}
        <Field label="Bill / invoice no. (optional)" className="sm:col-span-2">
          <input className={fieldClass} value={form.reference} onChange={set("reference")} />
        </Field>
        <div className="flex justify-end gap-2 pt-1 sm:col-span-2">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" disabled={saving}>{saving ? "Saving…" : "Record payment"}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Page ---------- */
export default function RecurringExpensesPage() {
  const { token } = useAuth();
  const { can, user, isBranchHead } = usePermissions();
  const { features } = useFeatures();
  const branchLocked = isBranchHead || Boolean(user?.staff?.branch_id);
  const isOwner = user?.role === 'shop_owner';
  const cashOn = features?.cash_register === true;

  const [templates, setTemplates] = useState([]);
  const [categories, setCategories] = useState([]);
  const [branches, setBranches] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useState(null);
  const [dialogError, setDialogError] = useState(null);
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState(null); // { type: "form" | "skip" | "stop", template? }

  useEffect(() => {
    apiService.getExpenseCategories(token).then((r) => setCategories(Array.isArray(r) ? r : r?.data ?? [])).catch(() => {});
    if (!branchLocked && can("branches.view")) {
      apiService.getBranches(token).then((r) => setBranches(Array.isArray(r) ? r : r?.data ?? [])).catch(() => {});
    }
    if (cashOn && can("expenses.view")) {
      apiService.getExpenseBudgets(token).then((r) => setBudgets((Array.isArray(r) ? r : r?.data ?? []).filter((b) => b.status === "active"))).catch(() => {});
    }
    apiService.getBankAccounts(token, { all: true }).then((r) => setBankAccounts(Array.isArray(r) ? r : r?.data ?? [])).catch(() => {});
  }, [token, branchLocked, cashOn]);

  const load = useCallback(async () => {
    try {
      const r = await apiService.getRecurringExpenses(token, { all: true });
      setTemplates(Array.isArray(r) ? r : r?.data ?? []);
      setPageError(null);
    } catch (err) {
      setPageError(firstError(err) || "Could not load recurring expenses.");
    } finally { setLoading(false); }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const closeDialog = useCallback(() => { setDialog(null); setDialogError(null); }, []);
  const openDialog = (type, template) => { setDialogError(null); setNotice(""); setDialog({ type, template }); };

  async function run(fn, success) {
    setSaving(true); setDialogError(null);
    try {
      await fn();
      setNotice(success); closeDialog();
      await load();
    } catch (err) { setDialogError(firstError(err) || "That did not work. Try again."); }
    finally { setSaving(false); }
  }

  const active = templates.filter((t) => t.is_active);
  const inactive = templates.filter((t) => !t.is_active);

  if (loading) return <div className="p-8 text-center text-charcoal/50">Loading…</div>;

  return (
    <div className="w-full space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Recurring expenses</h1>
          <p className="mt-1 text-sm text-charcoal/60">Templates for bills that repeat (rent, electricity, salaries). When you pay one, it creates an expense and moves to the next due date.</p>
        </div>
        {can("expenses.create") && (
          <button type="button" className="btn-primary inline-flex items-center gap-2" onClick={() => openDialog("form")}><Plus size={16} /> New template</button>
        )}
      </header>

      <div className="sticky top-2 z-10 space-y-2 empty:hidden">
        {pageError && (
          <div role="alert" className="flex items-start justify-between gap-3 rounded-field bg-coral/10 p-3 text-sm text-coral shadow-sm">
            <span>{pageError}</span><button type="button" className="shrink-0 font-medium underline" onClick={load}>Try again</button>
          </div>
        )}
        {notice && <div role="status" className="rounded-field bg-softlime/30 p-3 text-sm text-olive-dark shadow-sm">{notice}</div>}
      </div>

      {active.length === 0 && inactive.length === 0 && (
        <div className="card p-8 text-center text-charcoal/50">
          No recurring expenses set up yet.
          {can("expenses.create") && <> <button type="button" className="underline" onClick={() => openDialog("form")}>Create the first one</button></>}
        </div>
      )}

      {active.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-charcoal">Active ({active.length})</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {active.map((t) => {
              const days = t.days_until_due;
              const overdue = days < 0;
              const dueSoon = days >= 0 && days <= 7;
              return (
                <div key={t.id} className="card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <h3 className="font-medium text-charcoal">{t.name}</h3>
                      <p className="text-xs text-charcoal/50">{t.category?.name} · {FREQUENCIES[t.frequency]}</p>
                    </div>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                      overdue ? "bg-coral/10 text-coral" : dueSoon ? "bg-amber/10 text-amber" : "bg-softlime/30 text-olive-dark"
                    }`}>
                      {overdue ? <AlertCircle size={12} /> : <Clock size={12} />}
                      {overdue ? `${Math.abs(days)} days overdue` : days === 0 ? "Due today" : `Due in ${days} days`}
                    </span>
                  </div>
                  <div className="mt-3 space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-charcoal/50">Due date</span>
                      <span className="text-charcoal">{t.next_due_date}</span>
                    </div>
                    {t.amount && (
                      <div className="flex justify-between">
                        <span className="text-charcoal/50">{t.amount_type === "fixed" ? "Amount" : "Estimate"}</span>
                        <span className="text-charcoal">{money(t.amount)}</span>
                      </div>
                    )}
                    {t.branch?.name && (
                      <div className="flex justify-between">
                        <span className="text-charcoal/50">Branch</span>
                        <span className="text-charcoal">{t.branch.name}</span>
                      </div>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {can("expenses.create") && (
                      <button type="button" className="btn-primary text-xs py-1" onClick={() => openDialog("pay", t)}>
                        Pay now
                      </button>
                    )}
                    {can("expenses.edit") && (
                      <button type="button" className="btn-secondary text-xs py-1" onClick={() => openDialog("form", t)}>Edit</button>
                    )}
                    {can("expenses.edit") && (
                      <button type="button" className="btn-secondary text-xs py-1" onClick={() => openDialog("skip", t)}>Skip</button>
                    )}
                    {can("expenses.delete") && (
                      <button type="button" className="text-xs text-coral underline" onClick={() => openDialog("stop", t)}>Stop</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {inactive.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-charcoal/60">Stopped ({inactive.length})</h2>
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-charcoal/10 text-charcoal/50">
                  <th className="p-3">Name</th><th className="p-3">Category</th><th className="p-3">Frequency</th><th className="p-3">Ended</th><th className="p-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {inactive.map((t) => (
                  <tr key={t.id} className="border-t border-charcoal/10 text-charcoal/40">
                    <td className="p-3">{t.name}</td>
                    <td className="p-3">{t.category?.name}</td>
                    <td className="p-3">{FREQUENCIES[t.frequency]}</td>
                    <td className="p-3">{t.end_date || "—"}</td>
                    <td className="p-3 text-right">
                      {can("expenses.edit") && <button type="button" className="text-olive" onClick={() => openDialog("form", t)}>Resume</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {dialog?.type === "pay" && (
        <PayDialog template={dialog.template} budgets={budgets}
          saving={saving} error={dialogError} onClose={closeDialog}
          onSubmit={(data) => run(
            () => apiService.payRecurringExpense(token, dialog.template.id, { ...data, due_date: dialog.template.next_due_date }),
            "Expense recorded. Next due date updated."
          )} />
      )}

      {dialog?.type === "form" && (        <RecurringExpenseDialog template={dialog.template} categories={categories} branches={branches} bankAccounts={bankAccounts} branchLocked={branchLocked} isOwner={isOwner}
          saving={saving} error={dialogError} onClose={closeDialog}
          onSubmit={(data) => run(() => dialog.template ? apiService.updateRecurringExpense(token, dialog.template.id, data) : apiService.createRecurringExpense(token, data), dialog.template ? "Template updated." : "Template created.")} />
      )}

      {dialog?.type === "skip" && (
        <Modal title={`Skip this period?`} onClose={closeDialog}>
          <ErrorBanner error={dialogError} />
          <p className="text-sm text-charcoal/70 mb-4">
            Skip <strong>{dialog.template.name}</strong> for the period ending {dialog.template.next_due_date}. No expense will be recorded, and the due date will move to the next period.
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={closeDialog} disabled={saving}>Cancel</button>
            <button className="btn-primary" disabled={saving} onClick={() => run(() => apiService.skipRecurringExpense(token, dialog.template.id), "Period skipped.")}>Skip period</button>
          </div>
        </Modal>
      )}

      {dialog?.type === "stop" && (
        <Modal title={`Stop this recurring expense?`} onClose={closeDialog}>
          <ErrorBanner error={dialogError} />
          <p className="text-sm text-charcoal/70 mb-4">
            Stop <strong>{dialog.template.name}</strong>? It will be kept in history but won't generate new expenses. You can resume it later by editing.
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={closeDialog} disabled={saving}>Cancel</button>
            <button className="btn-primary" disabled={saving} onClick={() => run(() => apiService.deleteRecurringExpense(token, dialog.template.id), "Recurring expense stopped.")}>Stop it</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
