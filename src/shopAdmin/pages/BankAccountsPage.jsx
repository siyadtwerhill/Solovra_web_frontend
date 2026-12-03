import { useCallback, useEffect, useState } from "react";
import { Plus, Landmark, Smartphone } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";

const fieldClass = "field-input";
const money = (n) => `${Number(n || 0).toLocaleString()} MMK`;
const firstError = (err) => (err?.errors && Object.values(err.errors)[0]?.[0]) || err?.message;
const listFrom = (r) => (Array.isArray(r) ? r : r?.data ?? []);

const PRESETS = [
  { name: "KBZ Bank", type: "bank" }, { name: "AYA Bank", type: "bank" }, { name: "CB Bank", type: "bank" },
  { name: "UAB Bank", type: "bank" }, { name: "Yoma Bank", type: "bank" }, { name: "AGD Bank", type: "bank" },
  { name: "MAB Bank", type: "bank" }, { name: "Innwa Bank", type: "bank" },
  { name: "KBZPay", type: "mobile_wallet" }, { name: "Wave Money", type: "mobile_wallet" },
  { name: "AYA Pay", type: "mobile_wallet" }, { name: "CB Pay", type: "mobile_wallet" },
  { name: "UAB Pay", type: "mobile_wallet" }, { name: "OK Dollar", type: "mobile_wallet" },
];
const OTHER = "__other__";
const TYPE_LABEL = { bank: "Bank account", mobile_wallet: "Mobile wallet" };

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

function AccountDialog({ account, branches, saving, error, onSubmit, onClose }) {
  const editing = Boolean(account);
  const knownPreset = editing && PRESETS.some((p) => p.name === account.bank_name);
  const [preset, setPreset] = useState(editing ? (knownPreset ? account.bank_name : OTHER) : "");
  const [custom, setCustom] = useState(editing && !knownPreset ? account.bank_name : "");
  const [form, setForm] = useState({
    account_type: account?.account_type ?? "bank",
    account_name: account?.account_name ?? "",
    account_number: account?.account_number ?? "",
    branch_id: account?.branch_id ? String(account.branch_id) : "",
    notes: account?.notes ?? "",
  });
  const [localError, setLocalError] = useState(null);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const presetObj = PRESETS.find((p) => p.name === preset);
  const type = presetObj ? presetObj.type : form.account_type;

  function submit(e) {
    e.preventDefault();
    const bank_name = preset === OTHER ? custom.trim() : preset;
    if (!bank_name) return setLocalError("Choose a bank or wallet.");
    onSubmit({ ...form, bank_name, account_type: type, branch_id: form.branch_id || null, notes: form.notes || null });
  }

  return (
    <Modal title={editing ? "Edit account" : "Add bank or wallet account"} onClose={onClose}>
      <ErrorBanner error={localError || error} />
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Bank or wallet" className="sm:col-span-2">
          <select className={fieldClass} required autoFocus value={preset} onChange={(e) => setPreset(e.target.value)}>
            <option value="">Choose…</option>
            <optgroup label="Banks">{PRESETS.filter((p) => p.type === "bank").map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}</optgroup>
            <optgroup label="Mobile wallets">{PRESETS.filter((p) => p.type === "mobile_wallet").map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}</optgroup>
            <option value={OTHER}>Other…</option>
          </select>
        </Field>

        {preset === OTHER && (
          <>
            <Field label="Name"><input className={fieldClass} required maxLength={100} value={custom} onChange={(e) => setCustom(e.target.value)} /></Field>
            <Field label="Type">
              <select className={fieldClass} value={form.account_type} onChange={set("account_type")}>
                <option value="bank">Bank account</option><option value="mobile_wallet">Mobile wallet</option>
              </select>
            </Field>
          </>
        )}

        <Field label="Account holder name"><input className={fieldClass} required maxLength={150} value={form.account_name} onChange={set("account_name")} /></Field>
        <Field label={type === "mobile_wallet" ? "Wallet phone number" : "Account number"}>
          <input className={fieldClass} required inputMode="numeric" maxLength={50} value={form.account_number} onChange={set("account_number")} />
        </Field>

        {branches.length > 0 && (
          <Field label="Branch" hint="Leave as shop-wide if every branch can use it." className="sm:col-span-2">
            <select className={fieldClass} value={form.branch_id} onChange={set("branch_id")}>
              <option value="">Whole shop</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
        )}

        <Field label="Notes (optional)" className="sm:col-span-2">
          <textarea className={fieldClass} rows={2} maxLength={500} value={form.notes} onChange={set("notes")} />
        </Field>

        <div className="flex justify-end gap-2 pt-1 sm:col-span-2">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" disabled={saving}>{saving ? "Saving…" : editing ? "Save changes" : "Add account"}</button>
        </div>
      </form>
    </Modal>
  );
}

const toPayload = (a, over = {}) => ({
  bank_name: a.bank_name, account_type: a.account_type, account_name: a.account_name, account_number: a.account_number,
  branch_id: a.branch_id ?? null, notes: a.notes ?? null, is_active: a.is_active, ...over,
});

export default function BankAccountsPage() {
  const { token } = useAuth();
  const { can, user } = usePermissions();
  const isOwner = user?.role === "shop_owner";

  const [accounts, setAccounts] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useState(null);
  const [dialogError, setDialogError] = useState(null);
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState(null); // { type: "form" | "archive" | "history", account? }
  const [txs, setTxs] = useState(null);

  useEffect(() => {
    if (can("branches.view")) apiService.getBranches(token).then((r) => setBranches(listFrom(r).filter((b) => b.is_active !== false && b.is_active !== 0))).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const load = useCallback(async () => {
    try {
      setAccounts(listFrom(await apiService.getBankAccounts(token, { all: true })));
      setPageError(null);
    } catch (err) { setPageError(firstError(err) || "Could not load accounts."); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const closeDialog = useCallback(() => { setDialog(null); setDialogError(null); }, []);
  const openDialog = (type, account) => { setDialogError(null); setNotice(""); setDialog({ type, account }); };

  function openHistory(a) {
    setDialog({ type: "history", account: a });
    setTxs(null);
    apiService.getBankAccountTransactions(token, a.id).then((r) => setTxs(r?.data ?? [])).catch(() => setTxs([]));
  }

  async function run(fn, success) {
    setSaving(true); setDialogError(null);
    try { await fn(); setNotice(success); closeDialog(); await load(); }
    catch (err) { setDialogError(firstError(err) || "That did not work. Try again."); }
    finally { setSaving(false); }
  }

  const active = accounts.filter((a) => a.is_active);
  const archived = accounts.filter((a) => !a.is_active);

  if (loading) return <div className="p-8 text-center text-charcoal/50">Loading…</div>;

  return (
    <div className="w-full space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Bank accounts</h1>
          <p className="mt-1 text-sm text-charcoal/60">Banks and mobile wallets your shop pays from. Each one appears in the “Paid by” list when you record an expense.</p>
        </div>
        {isOwner && <button type="button" className="btn-primary inline-flex items-center gap-2" onClick={() => openDialog("form")}><Plus size={16} /> Add account</button>}
      </header>

      <div className="sticky top-2 z-10 space-y-2 empty:hidden">
        {pageError && (
          <div role="alert" className="flex items-start justify-between gap-3 rounded-field bg-coral/10 p-3 text-sm text-coral shadow-sm">
            <span>{pageError}</span><button type="button" className="shrink-0 font-medium underline" onClick={load}>Try again</button>
          </div>
        )}
        {notice && <div role="status" className="rounded-field bg-softlime/30 p-3 text-sm text-olive-dark shadow-sm">{notice}</div>}
      </div>

      {accounts.length === 0 && (
        <div className="card p-8 text-center text-charcoal/50">
          No accounts yet.
          {isOwner && <> <button type="button" className="underline" onClick={() => openDialog("form")}>Add your first bank or wallet</button></>}
        </div>
      )}

      {active.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-charcoal">Active ({active.length})</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {active.map((a) => {
              const Icon = a.account_type === "mobile_wallet" ? Smartphone : Landmark;
              return (
                <div key={a.id} className="card p-4">
                  <div className="flex items-start gap-3">
                    <span className="rounded-field bg-charcoal/5 p-2 text-charcoal/70"><Icon size={18} /></span>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-medium text-charcoal">{a.bank_name}</h3>
                      <p className="truncate text-sm text-charcoal/70">{a.account_name}</p>
                      <p className="text-sm tabular-nums text-charcoal/50">{isOwner ? a.account_number : a.number_masked}</p>
                      <p className="mt-1 text-xs text-charcoal/50">{TYPE_LABEL[a.account_type]} · {a.branch?.name ?? "Whole shop"}</p>
                    </div>
                  </div>
                  {isOwner && (
                    <div className="mt-3 flex gap-2">
                      <button type="button" className="btn-secondary text-xs py-1" onClick={() => openDialog("form", a)}>Edit</button>
                      <button type="button" className="text-xs text-olive underline" onClick={() => openHistory(a)}>History</button>
                      <button type="button" className="text-xs text-coral underline" onClick={() => openDialog("archive", a)}>Archive</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {archived.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold text-charcoal/60">Archived ({archived.length})</h2>
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="border-b border-charcoal/10 text-charcoal/50">
                <th className="p-3">Bank / wallet</th><th className="p-3">Holder</th><th className="p-3">Number</th><th className="p-3"><span className="sr-only">Actions</span></th>
              </tr></thead>
              <tbody>
                {archived.map((a) => (
                  <tr key={a.id} className="border-t border-charcoal/10 text-charcoal/40">
                    <td className="p-3">{a.bank_name}</td><td className="p-3">{a.account_name}</td>
                    <td className="p-3 tabular-nums">{isOwner ? a.account_number : a.number_masked}</td>
                    <td className="p-3 text-right">
                      {isOwner && <button type="button" className="text-olive" disabled={saving}
                        onClick={() => run(() => apiService.updateBankAccount(token, a.id, toPayload(a, { is_active: true })), "Account restored.")}>Restore</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {dialog?.type === "form" && (
        <AccountDialog account={dialog.account} branches={branches} saving={saving} error={dialogError} onClose={closeDialog}
          onSubmit={(data) => run(() => dialog.account ? apiService.updateBankAccount(token, dialog.account.id, { ...data, is_active: dialog.account.is_active }) : apiService.createBankAccount(token, data),
            dialog.account ? "Account updated." : "Account added.")} />
      )}

      {dialog?.type === "history" && (
        <Modal title={`${dialog.account.bank_name} — history`} onClose={closeDialog}>
          {!txs ? <p className="text-sm text-charcoal/50">Loading…</p> : txs.length === 0 ? (
            <p className="text-sm text-charcoal/50">No transactions yet.</p>
          ) : (
            <div className="max-h-[60vh] overflow-y-auto">
              <table className="w-full text-left text-sm">
                <thead><tr className="border-b border-charcoal/10 text-charcoal/50">
                  <th className="py-2">Time</th><th className="py-2">Type</th><th className="py-2">Description</th><th className="py-2 text-right">Amount</th>
                </tr></thead>
                <tbody>
                  {txs.map((t) => (
                    <tr key={t.id} className="border-t border-charcoal/10">
                      <td className="py-2 text-charcoal/60">{new Date(t.created_at).toLocaleString()}</td>
                      <td className="py-2"><span className={t.type === "in" ? "text-olive-dark" : "text-coral"}>{t.type === "in" ? "In" : "Out"}</span></td>
                      <td className="py-2 text-charcoal/70">{t.description ?? "—"}</td>
                      <td className={`py-2 text-right tabular-nums ${t.type === "in" ? "text-olive-dark" : "text-charcoal"}`}>{money(t.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}

      {dialog?.type === "archive" && (
        <Modal title="Archive this account?" onClose={closeDialog}>
          <ErrorBanner error={dialogError} />
          <p className="mb-4 text-sm text-charcoal/70">
            <strong>{dialog.account.bank_name}</strong> · {dialog.account.account_name} will no longer appear in “Paid by”. Past expenses keep it, and you can restore it any time.
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={closeDialog} disabled={saving}>Keep it</button>
            <button className="btn-primary" disabled={saving}
              onClick={() => run(() => apiService.updateBankAccount(token, dialog.account.id, toPayload(dialog.account, { is_active: false })), "Account archived.")}>Archive</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
