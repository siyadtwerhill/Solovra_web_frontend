import { useEffect, useMemo, useState } from "react";
import { Search, Plus, Edit, Trash2, Phone, Mail, MapPin, Wallet, BookOpen, X } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import BranchStockSelector from "../components/BranchStockSelector";
import useInventoryBranch from "../hooks/useInventoryBranch";
import { usePermissions } from "../../hooks/usePermissions";
import { useDialog } from "../../contexts/DialogContext";

export default function CustomersPage() {
  const { token } = useAuth();
  const { confirm, alert } = useDialog();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [form, setForm] = useState({ name: "", email: "", phone: "", address: "", status: "active" });
  const { can } = usePermissions();
  const inventoryBranch = useInventoryBranch();
  const [onlyOwing, setOnlyOwing] = useState(false);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [payFor, setPayFor] = useState(null);
  const [pay, setPay] = useState({ amount: "", method: "cash", note: "" });
  const [payError, setPayError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [paying, setPaying] = useState(false);
  const [ledger, setLedger] = useState(null);

  useEffect(() => {
    const t = setTimeout(loadCustomers, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [token, search, onlyOwing]); // eslint-disable-line

  useEffect(() => {
    apiService.getBankAccounts(token).then((r) => setBankAccounts(Array.isArray(r) ? r : r?.data ?? [])).catch(() => {});
  }, [token]);

  async function loadCustomers() {
    setLoading(true);
    try {
      const data = await apiService.getCustomers(token, {
        ...(search ? { search } : {}), ...(onlyOwing ? { has_balance: 1 } : {}),
      });
      setCustomers(data.data ?? data);
    } finally { setLoading(false); }
  }

  const payOptions = useMemo(() => {
    const accounts = bankAccounts.filter((a) => a.is_active && (!a.branch_id || !inventoryBranch.branchId || String(a.branch_id) === String(inventoryBranch.branchId)));
    return [
      { value: "cash", label: "Cash" },
      ...accounts.map((a) => ({ value: `a:${a.id}`, label: `${a.bank_name} · ${a.number_masked}`, account: a })),
      ...(accounts.length ? [] : [{ value: "bank_transfer", label: "Bank transfer" }, { value: "mobile_wallet", label: "Mobile wallet" }]),
      { value: "card", label: "Card" },
    ];
  }, [bankAccounts, inventoryBranch.branchId]);

  function openPay(c) {
    setPayError(null);
    setPay({ amount: String(Number(c.balance)), method: "cash", note: "" });
    setPayFor(c);
  }

  async function submitPay(e) {
    e.preventDefault();
    if (payInvalid) return;
    setPaying(true); setPayError(null);
    const opt = payOptions.find((o) => o.value === pay.method);
    const isAccount = pay.method.startsWith("a:");
    try {
      const res = await apiService.receiveCustomerPayment(token, payFor.id, {
        amount: Number(pay.amount),
        method: isAccount ? (opt?.account?.account_type === "mobile_wallet" ? "mobile_wallet" : "bank_transfer") : pay.method,
        bank_account_id: isAccount ? Number(pay.method.slice(2)) : null,
        branch_id: inventoryBranch.branchId,
        note: pay.note || null,
      });
      setNotice(`Received ${formatMoney(pay.amount)} from ${payFor.name}. Remaining balance: ${formatMoney(res.balance)}.`);
      setTimeout(() => setNotice(null), 8000);
      setPayFor(null);
      loadCustomers();
    } catch (err) {
      setPayError(Object.values(err.errors ?? {})[0]?.[0] ?? err.message);
      loadCustomers();   // balance may have changed
    } finally { setPaying(false); }
  }

  const balanceCents = Math.round(Number(payFor?.balance || 0) * 100);
  const amountCents  = Math.round(Number(pay.amount || 0) * 100);
  const overBalance  = amountCents > balanceCents;
  const payInvalid   = !(amountCents > 0) || overBalance;

  function openLedger(c) {
    apiService.getCustomerLedger(token, c.id).then(setLedger).catch((e) => alert(e.message, { title: "Could not load ledger" }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    try {
      if (editingCustomer) {
        await apiService.updateCustomer(token, editingCustomer.id, form);
      } else {
        await apiService.createCustomer(token, form);
      }
      setForm({ name: "", email: "", phone: "", address: "", status: "active" });
      setEditingCustomer(null);
      setShowForm(false);
      loadCustomers();
    } catch (err) {
      alert(err.message, { title: "Could not save customer" });
    }
  }

  async function handleEdit(customer) {
    setEditingCustomer(customer);
    setForm({
      name: customer.name,
      email: customer.email || "",
      phone: customer.phone || "",
      address: customer.address || "",
      status: customer.status || "active",
    });
    setShowForm(true);
  }

  async function handleDelete(id) {
    if (!await confirm("Are you sure you want to delete this customer?", { title: "Delete customer", danger: true, confirmLabel: "Delete customer" })) return;
    try {
      await apiService.deleteCustomer(token, id);
      loadCustomers();
    } catch (err) {
      alert(err.message, { title: "Could not delete customer" });
    }
  }

  function handleCancel() {
    setForm({ name: "", email: "", phone: "", address: "", status: "active" });
    setEditingCustomer(null);
    setShowForm(false);
  }

  const filteredCustomers = customers.filter((c) =>
    c.name?.toLowerCase().includes(search.toLowerCase()) ||
    c.email?.toLowerCase().includes(search.toLowerCase()) ||
    c.phone?.includes(search)
  );

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-semibold text-charcoal">Customers</h1>
        <button type="button" className="btn-primary" onClick={() => setShowForm(true)}>
          <Plus size={16} /> Add Customer
        </button>
      </div>

      {notice && <p className="mt-4 rounded-field bg-olive/10 p-3 text-sm text-olive">{notice}</p>}

      {showForm && (
        <div className="card mt-4 hover:shadow-none">
          <h3 className="font-display text-lg font-semibold text-charcoal">
            {editingCustomer ? "Edit Customer" : "Add Customer"}
          </h3>
          <form className="mt-4 grid gap-4 md:grid-cols-2" onSubmit={handleSubmit}>
            <div>
              <label className="field-label">Name *</label>
              <input
                className="field-input"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="field-label">Email</label>
              <input
                type="email"
                className="field-input"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">Phone</label>
              <input
                className="field-input"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">Status</label>
              <select
                className="field-input"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="field-label">Address</label>
              <textarea
                className="field-input"
                rows={2}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
            <div className="md:col-span-2 flex justify-end gap-3">
              <button type="button" className="btn-secondary" onClick={handleCancel}>
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                {editingCustomer ? "Update" : "Create"}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="card mt-4 hover:shadow-none">
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-charcoal/40" />
          <input
            className="field-input pl-11"
            placeholder="Search customers..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-charcoal/70">
          <input type="checkbox" checked={onlyOwing} onChange={(e) => setOnlyOwing(e.target.checked)} />
          Only customers who owe money
        </label>
      </div>

      <div className="card mt-4 hover:shadow-none">
        {loading ? (
          <div className="py-12 text-center text-charcoal/50">Loading customers...</div>
        ) : filteredCustomers.length === 0 ? (
          <div className="py-12 text-center text-charcoal/50">No customers found.</div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredCustomers.map((customer) => (
              <div
                key={customer.id}
                className="rounded-field border border-charcoal/10 p-4 hover:border-charcoal/20"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <h3 className="font-display text-lg font-semibold text-charcoal">
                      {customer.name}
                    </h3>
                    <span
                      className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                        customer.status === "active"
                          ? "bg-olive/20 text-olive"
                          : "bg-charcoal/10 text-charcoal/60"
                      }`}
                    >
                      {customer.status}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleEdit(customer)}
                      className="text-charcoal/60 hover:text-charcoal"
                      title="Edit"
                    >
                      <Edit size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(customer.id)}
                      className="text-charcoal/60 hover:text-coral"
                      title="Delete"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                <div className="mt-3 space-y-2 text-sm">
                  {customer.email && (
                    <div className="flex items-center gap-2 text-charcoal/60">
                      <Mail size={14} />
                      <span>{customer.email}</span>
                    </div>
                  )}
                  {customer.phone && (
                    <div className="flex items-center gap-2 text-charcoal/60">
                      <Phone size={14} />
                      <span>{customer.phone}</span>
                    </div>
                  )}
                  {customer.address && (
                    <div className="flex items-start gap-2 text-charcoal/60">
                      <MapPin size={14} className="mt-0.5" />
                      <span className="line-clamp-2">{customer.address}</span>
                    </div>
                  )}
                </div>

                <div className="mt-3 space-y-2 border-t border-charcoal/10 pt-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-charcoal/50">Total Purchases</span>
                    <span className="font-medium text-charcoal">{formatMoney(customer.total_purchases)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-charcoal/50">Balance owed</span>
                    <span className={`font-medium ${Number(customer.balance) > 0 ? "text-coral" : "text-charcoal"}`}>{formatMoney(customer.balance)}</span>
                  </div>
                  <div className="flex gap-3 pt-1">
                    <button type="button" className="flex items-center gap-1 text-olive" onClick={() => openLedger(customer)}><BookOpen size={14} /> Ledger</button>
                    {Number(customer.balance) > 0 && can("customers.collect_payments") && (
                      <button type="button" className="flex items-center gap-1 text-olive" onClick={() => openPay(customer)}><Wallet size={14} /> Receive payment</button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {payFor && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <form onSubmit={submitPay} className="card w-full max-w-md space-y-3 p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-charcoal">Receive payment · {payFor.name}</h3>
              <button type="button" aria-label="Close" onClick={() => setPayFor(null)}><X size={20} /></button>
            </div>
            <p className="text-sm text-charcoal/60">Owed: {formatMoney(payFor.balance)}. Applied to the oldest unpaid sales first.</p>
            <BranchStockSelector inventoryBranch={inventoryBranch} label="Collected at" />
            <div>
              <div className="flex gap-2">
                <input type="number" min="0.01" max={Number(payFor.balance)} step="0.01"
                  className={`field-input flex-1 ${overBalance ? "border-coral" : ""}`}
                  value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} required />
                <button type="button" className="btn-secondary"
                  onClick={() => setPay({ ...pay, amount: String(Number(payFor.balance)) })}>
                  Full balance
                </button>
              </div>
              {overBalance && (
                <p className="mt-1 text-xs text-coral">
                  Amount can't be more than what the customer owes ({formatMoney(payFor.balance)}).
                </p>
              )}
            </div>
            <select className="field-input" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>
              {payOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <input className="field-input" placeholder="Note (optional)" value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} />
            {payError && <p className="text-sm text-coral">{payError}</p>}
            <div className="flex justify-end gap-3">
              <button type="button" className="btn-secondary" onClick={() => setPayFor(null)}>Cancel</button>
              <button type="submit" className="btn-primary" disabled={paying || !inventoryBranch.branchId || payInvalid}>
                {paying ? "Saving…" : "Receive"}
              </button>
            </div>
          </form>
        </div>
      )}

      {ledger && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4">
          <div className="card max-h-[85vh] w-full max-w-2xl overflow-y-auto p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-charcoal">{ledger.customer.name} · Balance {formatMoney(ledger.balance)}</h3>
              <button type="button" aria-label="Close" onClick={() => setLedger(null)}><X size={20} /></button>
            </div>
            {ledger.open_sales.length > 0 && (
              <div className="mt-4">
                <p className="text-sm font-semibold text-charcoal">Unpaid sales</p>
                {ledger.open_sales.map((s) => (
                  <div key={s.id} className="flex justify-between border-b border-charcoal/10 py-1.5 text-sm">
                    <span>Sale #{s.id} · {new Date(s.created_at).toLocaleDateString()}</span>
                    <span className="text-coral">{formatMoney(s.amount_due)} of {formatMoney(s.total_amount)}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-4">
              <p className="text-sm font-semibold text-charcoal">History</p>
              {ledger.entries.data.map((en) => (
                <div key={en.id} className="flex justify-between border-b border-charcoal/10 py-1.5 text-sm">
                  <span>
                    {new Date(en.created_at).toLocaleString()} · <span className="capitalize">{en.type}</span>
                    {en.sale_id ? ` · Sale #${en.sale_id}` : ""}{en.created_by?.name ? ` · ${en.created_by.name}` : ""}
                  </span>
                  <span className={Number(en.amount) < 0 ? "text-olive" : "text-charcoal"}>{formatMoney(en.amount)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function formatMoney(n) {
  return n == null ? "0 MMK" : `${Number(n).toLocaleString()} MMK`;
}
