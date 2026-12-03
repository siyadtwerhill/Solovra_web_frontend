import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Paperclip } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import { useFeatures } from "../../hooks/useFeatures";
import PaymentMethodSelect from "../../components/PaymentMethodSelect";

/* ---------- helpers ---------- */
const fieldClass = "field-input";
const money = (n) => `${Number(n || 0).toLocaleString()} MMK`;
const firstError = (err) => (err?.errors && Object.values(err.errors)[0]?.[0]) || err?.message;
const listFrom = (res, key) => {
  const raw = res?.[key] ?? res?.data ?? res;
  return Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
};
const ymd = (d) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const PERIODS = {
  today: ["Today", () => { const t = new Date(); return [ymd(t), ymd(t)]; }],
  week: ["Last 7 days", () => { const t = new Date(); const s = new Date(); s.setDate(t.getDate() - 6); return [ymd(s), ymd(t)]; }],
  month: ["This month", () => { const t = new Date(); return [ymd(new Date(t.getFullYear(), t.getMonth(), 1)), ymd(t)]; }],
  last: ["Last month", () => { const t = new Date(); return [ymd(new Date(t.getFullYear(), t.getMonth() - 1, 1)), ymd(new Date(t.getFullYear(), t.getMonth(), 0))]; }],
};
const METHODS = { cash: "Cash", bank_transfer: "Bank transfer", mobile_wallet: "Mobile wallet", card: "Card" };
const FUNDING_SOURCES = {
  business: "Business account",
  register: "Cash register",
  owner_paid: "Owner pays personally",
  owner_given: "Owner-provided budget",
};
const emptyFilters = { search: "", category_id: "", payment_method: "", branch_id: "", status: "active" };

/* ---------- small UI ---------- */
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

function Stat({ label, value, hint, tone }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-charcoal/50">{label}</p>
      <p className="mt-1 truncate text-xl font-semibold tabular-nums text-charcoal">{value}</p>
      {hint && <p className={`mt-0.5 text-xs ${tone === "bad" ? "text-coral" : "text-charcoal/50"}`}>{hint}</p>}
    </div>
  );
}

/* ---------- add / edit dialog ---------- */
function ExpenseDialog({ expense, categories, branches, budgets, bankAccounts = [], branchLocked, isOwner, onCategoryAdded, saving, error, onSubmit, onClose, token }) {
  const editing = Boolean(expense);
  const drawerLocked = editing && (expense.cash_register_id != null || expense.funding_source === "owner_paid");
  const [form, setForm] = useState({
    expense_date:        expense?.expense_date ?? ymd(new Date()),
    amount:              expense?.amount ?? "",
    expense_category_id: expense?.expense_category_id ? String(expense.expense_category_id) : "",
    payee:               expense?.payee ?? "",
    description:         expense?.description ?? "",
    reference:           expense?.reference ?? "",
    payment_method:      expense?.payment_method ?? "cash",
    branch_id:           expense?.branch_id ? String(expense.branch_id) : "",
    funding_source:      expense?.funding_source ?? "business",
    expense_budget_id:   "",
    bank_account_id:      expense?.bank_account_id ? String(expense.bank_account_id) : "",
  });
  const [receipt, setReceipt] = useState(null);
  const [removeReceipt, setRemoveReceipt] = useState(false);
  const [newCategory, setNewCategory] = useState(null);
  const [localError, setLocalError] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const budgetFunded   = form.funding_source === "owner_given";
  const chosenBudget   = budgets.find((b) => String(b.id) === form.expense_budget_id);
  const fixedBranchId  = chosenBudget?.branch_id ?? null;
  const usableBudgets  = budgets.filter((b) => !form.branch_id || String(b.branch_id) === form.branch_id);

  // Encode funding choice as a single <select> value:
  //   "none"      → funding_source=business
  //   "owner_paid" → funding_source=owner_paid
  //   "b:<id>"    → funding_source=owner_given, expense_budget_id=<id>
  const fundingValue = budgetFunded
    ? `b:${form.expense_budget_id}`
    : form.funding_source === "owner_paid" ? "owner_paid" : "none";

  const pickFunding = (v) => {
    if (v.startsWith("b:")) {
      setForm({ ...form, funding_source: "owner_given", expense_budget_id: v.slice(2), payment_method: "cash", bank_account_id: "" });
    } else {
      setForm({ ...form, funding_source: v === "owner_paid" ? "owner_paid" : "business", expense_budget_id: "" });
    }
  };

  async function addCategory() {
    const name = newCategory.trim();
    if (!name) return;
    try {
      const created = await apiService.createExpenseCategory(token, { name });
      onCategoryAdded(created);
      setForm((f) => ({ ...f, expense_category_id: String(created.id) }));
      setNewCategory(null);
      setLocalError(null);
    } catch (err) { setLocalError(firstError(err) || "Could not add the category."); }
  }

  function submit(e) {
    e.preventDefault();
    if (receipt && receipt.size > 4 * 1024 * 1024) return setLocalError("The receipt must be 4 MB or smaller.");
    if (!editing && budgetFunded) {
      if (!form.expense_budget_id) return setLocalError('Choose a budget, or pick "No budget".');
      if (Number(form.amount) > Number(chosenBudget?.remaining_amount ?? 0))
        return setLocalError("This budget does not have enough left.");
    }
    const fd = new FormData();
    const add = (k, v) => { if (v !== "" && v != null) fd.append(k, v); };
    add("expense_date", form.expense_date);
    add("expense_category_id", form.expense_category_id);
    fd.append("payee", form.payee);
    fd.append("description", form.description);
    fd.append("reference", form.reference);
    if (!drawerLocked) { add("amount", form.amount); add("payment_method", form.payment_method); add("bank_account_id", form.bank_account_id); }
    if (!editing) {
      add("funding_source", form.funding_source);
      if (budgetFunded) add("expense_budget_id", form.expense_budget_id);
      const branch = fixedBranchId != null ? String(fixedBranchId) : form.branch_id;
      if (!branchLocked) add("branch_id", branch);
    }
    if (receipt) fd.append("receipt", receipt);
    if (removeReceipt) fd.append("remove_receipt", "1");
    onSubmit(fd);
  }

  return (
    <Modal title={editing ? `Edit expense #${expense.id}` : "Add expense"} onClose={onClose}>
      <ErrorBanner error={localError || error} />
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Date"><input className={fieldClass} type="date" required max={ymd(new Date())} value={form.expense_date} onChange={set("expense_date")} /></Field>
        <Field label="Amount (MMK)" hint={drawerLocked ? "Locked — paid from a register or by the owner." : undefined}>
          <input className={fieldClass} type="number" min="0.01" step="0.01" required autoFocus={!editing} disabled={drawerLocked} value={form.amount} onChange={set("amount")} />
        </Field>

        <Field label="Category" className="sm:col-span-2">
          <select className={fieldClass} required={newCategory === null} value={newCategory === null ? form.expense_category_id : "__new__"}
            onChange={(e) => e.target.value === "__new__" ? setNewCategory("") : (setNewCategory(null), set("expense_category_id")(e))}>
            <option value="">Choose category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            <option value="__new__">+ New category…</option>
          </select>
          {newCategory !== null && (
            <span className="mt-2 flex gap-2">
              <input className={fieldClass} placeholder="Category name" autoFocus maxLength={100} value={newCategory} onChange={(e) => setNewCategory(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCategory())} />
              <button type="button" className="btn-secondary shrink-0" onClick={addCategory}>Add</button>
            </span>
          )}
        </Field>

        <Field label="Paid to" hint="Optional"><input className={fieldClass} placeholder="Shop or person" value={form.payee} onChange={set("payee")} /></Field>
        <Field label="Invoice / bill no." hint="Optional"><input className={fieldClass} value={form.reference} onChange={set("reference")} /></Field>

        <Field label="Paid by" hint={budgetFunded ? "Fixed to cash for budget expenses." : undefined}>
          <PaymentMethodSelect method={form.payment_method} accountId={form.bank_account_id} accounts={bankAccounts}
            branchId={fixedBranchId ?? form.branch_id} disabled={drawerLocked || budgetFunded}
            onChange={(p) => setForm({ ...form, ...p })} />
        </Field>

        {!editing && !branchLocked && (
          <Field label="Branch" hint={fixedBranchId != null ? "Set from the budget." : "Leave as shop-wide for costs like head-office rent."}>
            <select className={fieldClass} disabled={fixedBranchId != null}
              value={fixedBranchId != null ? String(fixedBranchId) : form.branch_id}
              onChange={(e) => setForm({ ...form, branch_id: e.target.value, expense_budget_id: "", funding_source: budgetFunded ? "business" : form.funding_source })}>
              <option value="">Shop-wide (no branch)</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
        )}

        {!editing && (
          <Field label="Paid from" className="sm:col-span-2"
            hint={form.funding_source === "owner_paid"
              ? "The owner paid personally. A reimbursement is created automatically."
              : budgetFunded
                ? "Cash comes out of this budget's register."
                : "Not taken from a cash drawer."}>
            <select className={fieldClass} required value={fundingValue} onChange={(e) => pickFunding(e.target.value)}>
              <option value="none">No budget</option>
              {isOwner && <option value="owner_paid">Owner pays personally</option>}
              {usableBudgets.length > 0 && (
                <optgroup label="Budgets">
                  {usableBudgets.map((b) => {
                    const closed = b.register?.status !== "open";
                    const empty  = Number(b.remaining_amount) <= 0;
                    return (
                      <option key={b.id} value={`b:${b.id}`} disabled={closed || empty}>
                        {b.name} · {b.register?.name} · {money(b.remaining_amount)} left
                        {closed ? " (register closed)" : empty ? " (empty)" : ""}
                      </option>
                    );
                  })}
                </optgroup>
              )}
            </select>
          </Field>
        )}

        {editing && expense.funding_source !== "business" && (
          <p className="rounded-field bg-charcoal/5 p-3 text-sm text-charcoal/70 sm:col-span-2">
            {expense.funding_source === "owner_given"
              ? <>Paid from budget <strong>{expense.budget?.name}</strong>{expense.register ? <> · {expense.register.name}</> : ""}.</>
              : expense.funding_source === "owner_paid"
                ? <>Paid personally by the owner.</>
                : <>Paid from register <strong>{expense.register?.name}</strong>.</>}
            {" "}Amount and method are locked.
          </p>
        )}

        <Field label="Notes" hint="Optional" className="sm:col-span-2">
          <textarea className={fieldClass} rows={2} maxLength={1000} value={form.description} onChange={set("description")} />
        </Field>

        <Field label="Receipt" hint="Photo or PDF, up to 4 MB. Optional." className="sm:col-span-2">
          <input className={fieldClass} type="file" accept="image/jpeg,image/png,application/pdf" onChange={(e) => setReceipt(e.target.files?.[0] ?? null)} />
          {editing && expense.receipt_url && !receipt && (
            <span className="mt-1 flex items-center gap-3 text-xs">
              <a href={expense.receipt_url} target="_blank" rel="noreferrer" className="text-olive underline">View current receipt</a>
              <label className="flex items-center gap-1 text-charcoal/70"><input type="checkbox" checked={removeReceipt} onChange={(e) => setRemoveReceipt(e.target.checked)} /> Remove it</label>
            </span>
          )}
        </Field>

        <div className="flex justify-end gap-2 pt-1 sm:col-span-2">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Add expense"}</button>
        </div>
      </form>
    </Modal>
  );
}

function VoidDialog({ expense, saving, error, onSubmit, onClose }) {
  const [reason, setReason] = useState("");
  return (
    <Modal title={`Void expense #${expense.id}`} onClose={onClose}>
      <ErrorBanner error={error} />
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSubmit(reason.trim()); }}>
        <p className="text-sm text-charcoal/70">
          {money(expense.amount)} · {expense.category?.name}{expense.payee ? ` · ${expense.payee}` : ""}. It stays in the list as voided and is left out of totals.
          {expense.cash_register_id && <> The cash goes back into <strong>{expense.register?.name}</strong> if that register is still open.</>}
        </p>
        <Field label="Why is it being voided?"><input className={fieldClass} required autoFocus maxLength={255} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Keep it</button>
          <button className="btn-primary" disabled={saving || !reason.trim()}>{saving ? "Voiding…" : "Void expense"}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- page ---------- */
export default function ExpensesPage() {
  const { token } = useAuth();
  const { can, user, isBranchHead } = usePermissions();
  const { features } = useFeatures();
  const branchLocked = isBranchHead || Boolean(user?.staff?.branch_id);
  const isOwner = user?.role === "shop_owner";
  const cashOn = features?.cash_register === true;

  const [period, setPeriod] = useState("month");
  const [range, setRange] = useState(() => PERIODS.month[1]());
  const [filters, setFilters] = useState(emptyFilters);
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);

  const [data, setData] = useState(null);
  const [summary, setSummary] = useState(null);
  const [categories, setCategories] = useState([]);
  const [branches, setBranches] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useState(null);
  const [dialogError, setDialogError] = useState(null);
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState(null); // { type: "form" | "void", expense? }

  const [from, to] = range;

  const loadBudgets = useCallback(() => {
    if (!cashOn) return;
    apiService.getExpenseBudgets(token)
      .then((r) => setBudgets(listFrom(r).filter((b) => b.status === "active")))
      .catch(() => {});
  }, [token, cashOn]);

  // Lookups once
  useEffect(() => {
    apiService.getExpenseCategories(token).then((r) => setCategories(listFrom(r))).catch(() => {});
    if (!branchLocked && can("branches.view")) {
      apiService.getBranches(token).then((r) => setBranches(listFrom(r, "branches").filter((b) => b.is_active !== false && b.is_active !== 0))).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => { loadBudgets(); }, [loadBudgets]);

  useEffect(() => {
    apiService.getBankAccounts(token, { all: true })
      .then((r) => setBankAccounts(listFrom(r)))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Debounce the search box
  useEffect(() => {
    const t = setTimeout(() => { setFilters((f) => (f.search === searchInput ? f : { ...f, search: searchInput })); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    try {
      const params = { from, to, ...filters, page, per_page: 20 };
      const [list, sum] = await Promise.all([
        apiService.getExpenses(token, params),
        apiService.getExpenseSummary(token, { from, to, branch_id: filters.branch_id }),
      ]);
      setData(list); setSummary(sum); setPageError(null);
    } catch (err) {
      setPageError(firstError(err) || "Could not load expenses.");
    } finally { setLoading(false); }
  }, [token, from, to, filters, page]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const closeDialog = useCallback(() => { setDialog(null); setDialogError(null); }, []);
  const openDialog = (type, expense) => { setDialogError(null); setNotice(""); setDialog({ type, expense }); };

  async function run(fn, success) {
    setSaving(true); setDialogError(null);
    try {
      await fn();
      setNotice(success); closeDialog();
      await load();
      loadBudgets(); // budget balances change after every expense
    } catch (err) { setDialogError(firstError(err) || "That did not work. Try again."); }
    finally { setSaving(false); }
  }

  const pickPeriod = (key) => { setPeriod(key); setRange(PERIODS[key][1]()); setPage(1); };
  const setFilter = (k) => (e) => { setFilters({ ...filters, [k]: e.target.value }); setPage(1); };
  const filtersActive = JSON.stringify({ ...filters, search: "" }) !== JSON.stringify({ ...emptyFilters, search: "" }) || filters.search !== "";

  const change = useMemo(() => {
    if (!summary) return null;
    if (summary.previous_total <= 0) return summary.total > 0 ? { text: "No spending in the period before", bad: false } : null;
    const pct = ((summary.total - summary.previous_total) / summary.previous_total) * 100;
    if (Math.abs(pct) < 0.5) return { text: "Same as the period before", bad: false };
    return { text: `${Math.abs(pct).toFixed(0)}% ${pct > 0 ? "more" : "less"} than the period before`, bad: pct > 0 };
  }, [summary]);

  const rows = data?.data ?? [];
  const maxCat = Math.max(1, ...(summary?.by_category ?? []).map((c) => c.total));

  if (loading) return <div className="p-8 text-center text-charcoal/50">Loading…</div>;

  return (
    <div className="w-full space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Expenses</h1>
          <p className="mt-1 text-sm text-charcoal/60">Record what the business spends, by category and branch. Cash paid from a register is deducted from the drawer.</p>
        </div>
        {can("expenses.create") && (
          <button type="button" className="btn-primary inline-flex items-center gap-2" onClick={() => openDialog("form")}><Plus size={16} /> Add expense</button>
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

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Period">
        {Object.entries(PERIODS).map(([k, [label]]) => (
          <button key={k} type="button" aria-pressed={period === k} onClick={() => pickPeriod(k)}
            className={period === k ? "btn-primary py-1 text-xs" : "btn-secondary py-1 text-xs"}>{label}</button>
        ))}
        <button type="button" aria-pressed={period === "custom"} onClick={() => setPeriod("custom")}
          className={period === "custom" ? "btn-primary py-1 text-xs" : "btn-secondary py-1 text-xs"}>Custom</button>
        {period === "custom" && (
          <span className="flex items-center gap-2">
            <input type="date" className={`${fieldClass} w-auto`} aria-label="From" value={from} max={to} onChange={(e) => { setRange([e.target.value, to]); setPage(1); }} />
            <span className="text-charcoal/50">to</span>
            <input type="date" className={`${fieldClass} w-auto`} aria-label="To" value={to} min={from} max={ymd(new Date())} onChange={(e) => { setRange([from, e.target.value]); setPage(1); }} />
          </span>
        )}
      </div>

      {summary && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="grid gap-3 sm:grid-cols-3 lg:col-span-3 lg:grid-cols-3">
            <Stat label="Total spent" value={money(summary.total)} hint={change?.text} tone={change?.bad ? "bad" : undefined} />
            <Stat label="Expenses recorded" value={summary.count} />
            <Stat label="Biggest category" value={summary.by_category[0]?.name ?? "—"} hint={summary.by_category[0] ? money(summary.by_category[0].total) : undefined} />
          </div>
          {summary.by_category.length > 0 && (
            <section className="card p-4 lg:col-span-3" aria-label="Spending by category">
              <h2 className="mb-3 text-sm font-semibold text-charcoal">Where the money went</h2>
              <ul className="space-y-2">
                {summary.by_category.map((c) => (
                  <li key={c.category_id}>
                    <button type="button" className="block w-full text-left" onClick={() => { setFilters({ ...filters, category_id: String(c.category_id) }); setPage(1); }}>
                      <span className="flex justify-between text-sm"><span>{c.name} <span className="text-charcoal/40">({c.count})</span></span>
                        <span className="tabular-nums">{money(c.total)} · {summary.total ? Math.round((c.total / summary.total) * 100) : 0}%</span></span>
                      <span className="mt-1 block h-2 rounded-full bg-charcoal/10"><span className="block h-2 rounded-full bg-olive" style={{ width: `${(c.total / maxCat) * 100}%` }} /></span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      <div className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <input type="search" className={fieldClass} placeholder="Search payee, bill no. or notes" aria-label="Search expenses" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
        <select className={fieldClass} aria-label="Category" value={filters.category_id} onChange={setFilter("category_id")}>
          <option value="">All categories</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select className={fieldClass} aria-label="Payment method" value={filters.payment_method} onChange={setFilter("payment_method")}>
          <option value="">All payment methods</option>{Object.entries(METHODS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {!branchLocked && branches.length > 0
          ? <select className={fieldClass} aria-label="Branch" value={filters.branch_id} onChange={setFilter("branch_id")}>
              <option value="">All branches</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          : <span className="hidden lg:block" />}
        <select className={fieldClass} aria-label="Status" value={filters.status} onChange={setFilter("status")}>
          <option value="active">Active</option><option value="voided">Voided</option><option value="all">Active and voided</option>
        </select>
        {filtersActive && <button type="button" className="text-left text-sm text-olive underline sm:col-span-2 lg:col-span-5" onClick={() => { setFilters(emptyFilters); setSearchInput(""); setPage(1); }}>Clear filters</button>}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-charcoal/10 text-charcoal/50">
              <th scope="col" className="p-3">Date</th><th scope="col" className="p-3">Category</th><th scope="col" className="p-3">Details</th>
              <th scope="col" className="p-3">Branch</th><th scope="col" className="p-3">Paid by</th>
              <th scope="col" className="p-3 text-right">Amount</th><th scope="col" className="p-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={7} className="p-8 text-center text-charcoal/50">
                {filtersActive ? "No expenses match these filters." : "No expenses in this period."}
                {can("expenses.create") && !filtersActive && <> <button type="button" className="underline" onClick={() => openDialog("form")}>Add the first one</button></>}
              </td></tr>
            )}
            {rows.map((x) => {
              const voided = x.status === "voided";
              return (
                <tr key={x.id} className={`border-t border-charcoal/10 align-top ${voided ? "text-charcoal/40" : ""}`}>
                  <td className="whitespace-nowrap p-3">{x.expense_date}</td>
                  <td className="p-3">{x.category?.name || "—"}</td>
                  <td className="p-3">
                    <p className={voided ? "line-through" : ""}>{x.payee || x.description || "—"}</p>
                    {x.payee && x.description && <p className="text-xs text-charcoal/50">{x.description}</p>}
                    {x.reference && <p className="text-xs text-charcoal/50">Bill {x.reference}</p>}
                    {voided && <p className="text-xs text-coral">Voided: {x.void_reason}</p>}
                  </td>
                  <td className="p-3">{x.branch?.name || <span className="text-charcoal/40">Shop-wide</span>}</td>
                  <td className="p-3">{METHODS[x.payment_method] || x.payment_method}
                    {x.register && <span className="block text-xs text-charcoal/50">from {x.register.name}</span>}
                    {x.bank_account && <span className="block text-xs text-charcoal/50">{x.bank_account.bank_name}</span>}
                    {x.funding_source === "owner_given" && x.budget && <span className="block text-xs text-charcoal/50">budget: {x.budget.name}</span>}
                    {x.funding_source === "owner_paid" && <span className="block text-xs text-charcoal/50">owner paid</span>}
                  </td>
                  <td className={`whitespace-nowrap p-3 text-right tabular-nums ${voided ? "line-through" : "font-medium text-charcoal"}`}>{money(x.amount)}</td>
                  <td className="whitespace-nowrap p-3 text-right">
                    <span className="flex items-center justify-end gap-3">
                      {x.receipt_url && <a href={x.receipt_url} target="_blank" rel="noreferrer" title="View receipt" aria-label={`Receipt for expense ${x.id}`} className="text-charcoal/60 hover:text-charcoal"><Paperclip size={15} /></a>}
                      {!voided && can("expenses.edit") && <button type="button" className="text-olive" onClick={() => openDialog("form", x)}>Edit</button>}
                      {!voided && can("expenses.delete") && <button type="button" className="text-coral" onClick={() => openDialog("void", x)}>Void</button>}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {data && data.last_page > 1 && (
        <nav className="flex items-center justify-between text-sm" aria-label="Pagination">
          <p className="text-charcoal/60">Page {data.current_page} of {data.last_page} · {data.total} expenses</p>
          <div className="flex gap-2">
            <button className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <button className="btn-secondary" disabled={page >= data.last_page} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </nav>
      )}

      {dialog?.type === "form" && (
        <ExpenseDialog token={token} expense={dialog.expense} categories={categories} branches={branches}
          budgets={budgets} bankAccounts={bankAccounts} isOwner={isOwner} branchLocked={branchLocked}
          onCategoryAdded={(c) => setCategories((list) => [...list, c].sort((a, b) => a.name.localeCompare(b.name)))}
          saving={saving} error={dialogError} onClose={closeDialog}
          onSubmit={(fd) => run(() => dialog.expense ? apiService.updateExpense(token, dialog.expense.id, fd) : apiService.createExpense(token, fd), dialog.expense ? "Expense updated." : "Expense added.")} />
      )}
      {dialog?.type === "void" && (
        <VoidDialog expense={dialog.expense} saving={saving} error={dialogError} onClose={closeDialog}
          onSubmit={(reason) => run(() => apiService.voidExpense(token, dialog.expense.id, reason), "Expense voided.")} />
      )}
    </div>
  );
}
