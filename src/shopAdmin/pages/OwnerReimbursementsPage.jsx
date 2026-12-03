import { useCallback, useEffect, useState } from "react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";

const fieldClass = "field-input";
const money = (n) => `${Number(n || 0).toLocaleString()} MMK`;
const firstError = (err) => (err?.errors && Object.values(err.errors)[0]?.[0]) || err?.message;

const STATUS_COLORS = {
  pending: "bg-amber/10 text-amber",
  partial: "bg-softlime/30 text-olive-dark",
  settled: "bg-charcoal/5 text-charcoal/60",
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

/* ---------- Payment Dialog ---------- */
function PaymentDialog({ reimbursement, registers, bankAccounts = [], saving, error, onSubmit, onClose }) {
  const [form, setForm] = useState({
    amount: reimbursement?.outstanding_amount ?? "",
    payment_source: "cash_register",
    cash_register_id: "",
    bank_account_id: "",
    bank_account_ref: "",
    notes: "",
  });
  const [localError, setLocalError] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const openRegisters = registers.filter((r) => r.status === "open");

  function submit(e) {
    e.preventDefault();
    if (form.payment_source === "cash_register" && !form.cash_register_id) {
      return setLocalError("Cash register is required for register payments.");
    }
    if (Number(form.amount) > reimbursement.outstanding_amount) {
      return setLocalError("Payment amount cannot exceed outstanding balance.");
    }
    onSubmit(form);
  }

  return (
    <Modal title="Record reimbursement payment" onClose={onClose}>
      <ErrorBanner error={localError || error} />
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2 rounded-field bg-charcoal/5 p-3 text-sm">
          <p className="text-charcoal/70">Outstanding: <span className="font-medium text-charcoal">{money(reimbursement.outstanding_amount)}</span></p>
          <p className="text-charcoal/70">Original expense: <span className="text-charcoal">{money(reimbursement.original_amount)}</span></p>
        </div>

        <Field label="Payment amount (MMK)">
          <input className={fieldClass} type="number" min="0.01" step="0.01" required max={reimbursement.outstanding_amount} value={form.amount} onChange={set("amount")} />
        </Field>

        <Field label="Payment source">
          <select className={fieldClass} required value={form.payment_source} onChange={(e) => setForm({ ...form, payment_source: e.target.value })}>
            <option value="cash_register">Cash register</option>
            <option value="bank_account">Bank account</option>
            <option value="other">Other</option>
          </select>
        </Field>

        {form.payment_source === "cash_register" && (
          <Field label="Cash register" className="sm:col-span-2">
            <select className={fieldClass} required value={form.cash_register_id} onChange={set("cash_register_id")}>
              <option value="">Select register</option>
              {openRegisters.map((r) => <option key={r.id} value={r.id}>{r.name} · {r.branch?.name} · {money(r.current_balance)} available</option>)}
            </select>
          </Field>
        )}

        {form.payment_source === "bank_account" && (
          <Field label="Bank account" className="sm:col-span-2">
            {bankAccounts.length > 0 ? (
              <select className={fieldClass} required value={form.bank_account_id} onChange={set("bank_account_id")}>
                <option value="">Select account</option>
                {bankAccounts.map((a) => <option key={a.id} value={a.id}>{a.bank_name} · {a.account_name} · {a.number_masked}</option>)}
              </select>
            ) : (
              <input className={fieldClass} placeholder="Account number or reference" value={form.bank_account_ref} onChange={set("bank_account_ref")} />
            )}
          </Field>
        )}

        <Field label="Notes (optional)" className="sm:col-span-2">
          <textarea className={fieldClass} rows={2} maxLength={1000} value={form.notes} onChange={set("notes")} />
        </Field>

        <div className="flex justify-end gap-2 pt-1 sm:col-span-2">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" disabled={saving}>{saving ? "Processing…" : "Record payment"}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Page ---------- */
export default function OwnerReimbursementsPage() {
  const { token } = useAuth();
  const { can, user } = usePermissions();
  const isOwner = user?.role === 'shop_owner';

  const [reimbursements, setReimbursements] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [summary, setSummary] = useState(null);
  const [registers, setRegisters] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useState(null);
  const [dialogError, setDialogError] = useState(null);
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState(null); // { type: "pay", reimbursement? }

  useEffect(() => {
    apiService.getCashRegisters(token).then((r) => setRegisters(Array.isArray(r) ? r : r?.data ?? [])).catch(() => {});
    apiService.getBankAccounts(token).then((r) => setBankAccounts(Array.isArray(r) ? r : r?.data ?? [])).catch(() => {});
  }, [token]);

  const load = useCallback(async (page = 1) => {
    try {
      const [r, s] = await Promise.all([
        apiService.getOwnerReimbursements(token, { all: true, page, per_page: 50 }),
        apiService.getOwnerReimbursementSummary(token),
      ]);
      setReimbursements(Array.isArray(r) ? r : r?.data ?? []);
      setPagination(Array.isArray(r) ? null : {
        currentPage: r.current_page, lastPage: r.last_page, total: r.total, from: r.from, to: r.to,
      });
      setSummary(s);
      setPageError(null);
    } catch (err) {
      setPageError(firstError(err) || "Could not load reimbursements.");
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
  const openDialog = (type, reimbursement) => { setDialogError(null); setNotice(""); setDialog({ type, reimbursement }); };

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

  const outstanding = reimbursements.filter((r) => Number(r.outstanding_amount) > 0);
  const settled = reimbursements.filter((r) => Number(r.outstanding_amount) === 0);

  if (loading) return <div className="p-8 text-center text-charcoal/50">Loading…</div>;

  return (
    <div className="w-full space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Owner reimbursements</h1>
          <p className="mt-1 text-sm text-charcoal/60">Track expenses paid personally by the owner. When the owner pays a business expense, the system creates a reimbursement obligation that must be paid back.</p>
        </div>
      </header>

      <div className="sticky top-2 z-10 space-y-2 empty:hidden">
        {pageError && (
          <div role="alert" className="flex items-start justify-between gap-3 rounded-field bg-coral/10 p-3 text-sm text-coral shadow-sm">
            <span>{pageError}</span><button type="button" className="shrink-0 font-medium underline" onClick={() => load(pagination?.currentPage ?? 1)}>Try again</button>
          </div>
        )}
        {notice && <div role="status" className="rounded-field bg-softlime/30 p-3 text-sm text-olive-dark shadow-sm">{notice}</div>}
      </div>

      {summary && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="card p-4">
            <p className="text-xs text-charcoal/50">Total original</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-charcoal">{money(summary.total_original)}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-charcoal/50">Total reimbursed</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-olive-dark">{money(summary.total_reimbursed)}</p>
          </div>
          <div className="card p-4">
            <p className="text-xs text-charcoal/50">Outstanding</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-coral">{money(summary.total_outstanding)}</p>
          </div>
        </div>
      )}

      {outstanding.length === 0 && settled.length === 0 && (
        <div className="card p-8 text-center text-charcoal/50">
          No owner reimbursements recorded yet. Reimbursements are created automatically when you record an expense with "Owner pays personally" as the funding source.
        </div>
      )}

      {outstanding.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-charcoal">Outstanding ({outstanding.length})</h2>
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-charcoal/10 text-charcoal/50">
                  <th className="p-3">Expense</th><th className="p-3">Date</th><th className="p-3">Original</th><th className="p-3">Reimbursed</th><th className="p-3">Outstanding</th><th className="p-3">Status</th><th className="p-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {outstanding.map((r) => (
                  <tr key={r.id} className="border-t border-charcoal/10">
                    <td className="p-3">
                      <p className="text-charcoal">{r.expense?.description || "—"}</p>
                      <p className="text-xs text-charcoal/50">{r.expense?.category?.name}</p>
                    </td>
                    <td className="p-3">{r.expense_date}</td>
                    <td className="p-3">{money(r.original_amount)}</td>
                    <td className="p-3">{money(r.reimbursed_amount)}</td>
                    <td className="p-3 font-medium text-coral">{money(r.outstanding_amount)}</td>
                    <td className="p-3"><span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[r.status]}`}>{r.status}</span></td>
                    <td className="p-3 text-right">
                      {isOwner && can("expenses.edit") && (
                        <button type="button" className="btn-primary text-xs py-1" onClick={() => openDialog("pay", r)}>Pay</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {settled.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-charcoal/60">Settled ({settled.length})</h2>
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-charcoal/10 text-charcoal/50">
                  <th className="p-3">Expense</th><th className="p-3">Date</th><th className="p-3">Original</th><th className="p-3">Reimbursed</th><th className="p-3">Status</th><th className="p-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {settled.map((r) => (
                  <tr key={r.id} className="border-t border-charcoal/10 text-charcoal/40">
                    <td className="p-3">
                      <p className="text-charcoal">{r.expense?.description || "—"}</p>
                      <p className="text-xs text-charcoal/50">{r.expense?.category?.name}</p>
                    </td>
                    <td className="p-3">{r.expense_date}</td>
                    <td className="p-3">{money(r.original_amount)}</td>
                    <td className="p-3">{money(r.reimbursed_amount)}</td>
                    <td className="p-3"><span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[r.status]}`}>{r.status}</span></td>
                    <td className="p-3 text-right">
                      <button type="button" className="text-olive text-xs" onClick={() => {/* TODO: Show payment history */}}>History</button>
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
          <span>Showing {pagination.from}–{pagination.to} of {pagination.total} reimbursements</span>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" disabled={loading || pagination.currentPage <= 1}
              onClick={() => { setLoading(true); load(pagination.currentPage - 1); }}>Previous</button>
            <span className="self-center">{pagination.currentPage} / {pagination.lastPage}</span>
            <button type="button" className="btn-secondary" disabled={loading || pagination.currentPage >= pagination.lastPage}
              onClick={() => { setLoading(true); load(pagination.currentPage + 1); }}>Next</button>
          </div>
        </div>
      )}

      {dialog?.type === "pay" && (
        <PaymentDialog reimbursement={dialog.reimbursement} registers={registers} bankAccounts={bankAccounts} saving={saving} error={dialogError} onClose={closeDialog}
          onSubmit={(data) => run(() => apiService.payOwnerReimbursement(token, dialog.reimbursement.id, data), "Payment recorded.")} />
      )}
    </div>
  );
}
