import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Plus, Lock, Unlock, ArrowLeftRight, History, ScrollText } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import FeatureGate from "../../components/FeatureGate";
import { offlineSaleQueue } from "../../features/sales/offlineSaleQueue";
import { offlineDataKey } from "../../features/sales/offlineModuleData";

/* ---------- helpers ---------- */
const fieldClass = "field-input";
const money = (n) => `${Number(n || 0).toLocaleString()} MMK`;
const firstError = (err) => (err?.errors && Object.values(err.errors)[0]?.[0]) || err?.message;
const listFrom = (res, key) => {
  const raw = res?.[key] ?? res?.data ?? res;
  return Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
};
const when = (d) => (d ? new Date(d).toLocaleString() : "—");

const TX_TYPES = {
  sale: "Sale", refund: "Refund", payout: "Payout", drop: "Cash drop", adjustment: "Adjustment",
};
const TX_FILTERS = [
  ["all", "All"], ["sale", "Sales"], ["refund", "Refunds"], ["out", "Payouts & drops"], ["adjustment", "Adjustments"],
];
const matchesFilter = (tx, f) =>
  f === "all" || (f === "out" ? ["payout", "drop"].includes(tx.transaction_type) : tx.transaction_type === f);

/* ---------- small UI ---------- */
function Modal({ title, onClose, wide = false, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className={`flex max-h-[92vh] w-full ${wide ? "max-w-2xl" : "max-w-md"} flex-col rounded-t-card border border-charcoal/10 bg-ivory text-charcoal shadow-2xl sm:rounded-card`}>
        <div className="flex items-center justify-between border-b border-charcoal/10 px-5 py-4">
          <h2 className="font-display text-lg font-semibold">{title}</h2>
          <button type="button" aria-label="Close dialog" onClick={onClose} className="px-2 text-lg leading-none text-charcoal/60 hover:text-charcoal">×</button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

function Field({ label, hint, children }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-charcoal/70">{label}</span>
      {children}
      {hint && <span className="block text-xs text-charcoal/50">{hint}</span>}
    </label>
  );
}

function ErrorBanner({ error }) {
  if (!error) return null;
  return <div role="alert" className="mb-3 rounded-field bg-coral/10 p-3 text-sm text-coral">{error}</div>;
}

function StatusPill({ status }) {
  const open = status === "open";
  return (
    <span className={`inline-flex items-center gap-1 ${open ? "badge-active" : "badge-neutral"}`}>
      {open ? <Unlock size={12} /> : <Lock size={12} />}{open ? "Open" : "Closed"}
    </span>
  );
}

function Stat({ label, value, hint }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-charcoal/50">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-charcoal">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-charcoal/50">{hint}</p>}
    </div>
  );
}

/* ---------- dialogs ---------- */
function CreateDialog({ branches, lockedBranch, staffOptions, saving, error, onSubmit, onClose }) {
  const [form, setForm] = useState({
    branch_id: lockedBranch?.id ? String(lockedBranch.id) : branches.length === 1 ? String(branches[0].id) : "",
    name: "", assigned_to: "", notes: "",
  });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <Modal title="New cash register" onClose={onClose}>
      <ErrorBanner error={error} />
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSubmit({ ...form, assigned_to: form.assigned_to || null }); }}>
        {lockedBranch ? (
          <p className="rounded-field bg-charcoal/5 p-3 text-sm text-charcoal/70">
            This register will be created in <strong>{lockedBranch.name || "your branch"}</strong>.
          </p>
        ) : (
          <Field label="Branch" hint={branches.length === 0 ? "No branches found. Check the Branches permission." : undefined}>
            <select className={fieldClass} required value={form.branch_id} onChange={set("branch_id")}>
              <option value="">Choose branch</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Register name"><input className={fieldClass} required autoFocus placeholder="e.g. Front counter" value={form.name} onChange={set("name")} /></Field>
        {staffOptions.length > 0 && (
          <Field label="Assigned cashier" hint="Optional. Sales by this person go to this register first.">
            <select className={fieldClass} value={form.assigned_to} onChange={set("assigned_to")}>
              <option value="">Anyone in the branch</option>
              {staffOptions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Notes" hint="Optional"><input className={fieldClass} value={form.notes} onChange={set("notes")} /></Field>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" disabled={saving}>{saving ? "Creating…" : "Create register"}</button>
        </div>
      </form>
    </Modal>
  );
}

function OpenDialog({ reg, saving, error, onSubmit, onClose }) {
  const [amount, setAmount] = useState("");
  const last = reg.counted_balance != null ? Number(reg.counted_balance) : null;
  return (
    <Modal title={`Open ${reg.name}`} onClose={onClose}>
      <ErrorBanner error={error} />
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSubmit(Number(amount)); }}>
        <Field label="Starting cash in drawer (MMK)" hint="Count the float before you start selling.">
          <input className={fieldClass} type="number" min="0" step="0.01" required autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        {last !== null && (
          <button type="button" className="btn-secondary text-sm" onClick={() => setAmount(String(last))}>
            Use last closing count ({money(last)})
          </button>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" disabled={saving || amount === ""}>{saving ? "Opening…" : "Open register"}</button>
        </div>
      </form>
    </Modal>
  );
}

function CloseDialog({ reg, saving, error, onSubmit, onClose }) {
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const expected = Number(reg.current_balance || 0);
  const diff = counted === "" ? null : Number(counted) - expected;
  const needsNote = diff !== null && diff !== 0;

  return (
    <Modal title={`Close ${reg.name}`} onClose={onClose}>
      <ErrorBanner error={error} />
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSubmit(Number(counted), note.trim()); }}>
        <div className="rounded-field bg-charcoal/5 p-3 text-sm">
          <p className="text-charcoal/60">The system expects</p>
          <p className="text-lg font-semibold tabular-nums">{money(expected)}</p>
        </div>
        <Field label="Cash you counted (MMK)">
          <input className={fieldClass} type="number" min="0" step="0.01" required autoFocus value={counted} onChange={(e) => setCounted(e.target.value)} />
        </Field>
        {diff !== null && (
          <p className={`text-sm font-medium ${diff === 0 ? "text-olive" : "text-coral"}`} role="status">
            {diff === 0 ? "Cash matches." : `${diff > 0 ? "Over" : "Short"} by ${money(Math.abs(diff))}`}
          </p>
        )}
        <Field label={needsNote ? "Explain the difference" : "Note"} hint={needsNote ? "Required when the count does not match." : "Optional"}>
          <input className={fieldClass} maxLength={255} required={needsNote} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" disabled={saving || counted === ""}>{saving ? "Closing…" : "Close register"}</button>
        </div>
      </form>
    </Modal>
  );
}

function MovementDialog({ reg, saving, error, onSubmit, onClose }) {
  const [type, setType] = useState("payout");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const current = Number(reg.current_balance || 0);
  const n = Number(amount) || 0;
  const delta = type === "adjustment" ? n : -Math.abs(n);
  const after = current + delta;
  const types = [["payout", "Payout"], ["drop", "Cash drop"], ["adjustment", "Adjustment"]];
  const help = {
    payout: "Cash taken out to pay for something, like supplies.",
    drop: "Cash moved from the drawer to the safe.",
    adjustment: "Fix a counting mistake. Use a minus sign to remove cash.",
  }[type];

  return (
    <Modal title={`Cash in or out · ${reg.name}`} onClose={onClose}>
      <ErrorBanner error={error} />
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSubmit({ transaction_type: type, amount: n, description: reason.trim() }); }}>
        <div className="flex gap-2" role="group" aria-label="Movement type">
          {types.map(([v, l]) => (
            <button key={v} type="button" aria-pressed={type === v} onClick={() => setType(v)}
              className={type === v ? "btn-primary py-1.5 text-sm" : "btn-secondary py-1.5 text-sm"}>{l}</button>
          ))}
        </div>
        <p className="text-xs text-charcoal/55">{help}</p>
        <Field label="Amount (MMK)">
          <input className={fieldClass} type="number" step="0.01" min={type === "adjustment" ? undefined : "0.01"} required autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Reason" hint={type === "drop" ? "Optional" : "Required"}>
          <input className={fieldClass} maxLength={255} required={type !== "drop"} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {n !== 0 && (
          <p className={`text-sm ${after < 0 ? "text-coral" : "text-charcoal/70"}`} role="status">
            Drawer after this: <strong className="tabular-nums">{money(after)}</strong>
            {after < 0 && " — not enough cash in the drawer."}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" disabled={saving || n === 0 || after < 0}>{saving ? "Saving…" : "Record"}</button>
        </div>
      </form>
    </Modal>
  );
}

function HistoryDialog({ reg, token, owner, onClose }) {
  const [rows, setRows] = useState(null);
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    const key = offlineDataKey(owner, reg.branch_id, "register-history", reg.id);
    apiService.getCashRegisterTransactions(token, reg.id)
      .then(async (r) => {
        const data = listFrom(r);
        await offlineSaleQueue.putCache({ id: key, value: data, savedAt: new Date().toISOString() }).catch(() => {});
        if (active) setRows(data);
      })
      .catch(async (e) => {
        const cached = await offlineSaleQueue.getCache(key).catch(() => null);
        if (active && cached) { setRows(cached.value); setError(`Offline history · last saved ${new Date(cached.savedAt).toLocaleString()}.`); }
        else if (active) setError(firstError(e) || "Could not load transactions.");
      });
    return () => { active = false; };
  }, [token, reg.id, reg.branch_id, owner]);

  const visible = (rows ?? []).filter((t) => matchesFilter(t, filter));
  const totalIn = visible.reduce((s, t) => (Number(t.amount) > 0 ? s + Number(t.amount) : s), 0);
  const totalOut = visible.reduce((s, t) => (Number(t.amount) < 0 ? s + Number(t.amount) : s), 0);

  return (
    <Modal title={`History · ${reg.name}`} onClose={onClose} wide>
      <ErrorBanner error={error} />
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filter transactions">
        {TX_FILTERS.map(([v, l]) => (
          <button key={v} type="button" aria-pressed={filter === v} onClick={() => setFilter(v)}
            className={filter === v ? "btn-primary py-1 text-xs" : "btn-secondary py-1 text-xs"}>{l}</button>
        ))}
      </div>
      {rows === null && !error && <p className="py-6 text-center text-sm text-charcoal/50">Loading…</p>}
      {rows !== null && visible.length === 0 && <p className="py-6 text-center text-sm text-charcoal/50">Nothing here yet.</p>}
      {visible.length > 0 && (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2 text-sm">
            <p className="rounded-field bg-charcoal/5 p-2">In <strong className="tabular-nums text-olive">{money(totalIn)}</strong></p>
            <p className="rounded-field bg-charcoal/5 p-2">Out <strong className="tabular-nums text-coral">{money(Math.abs(totalOut))}</strong></p>
          </div>
          <ul className="divide-y divide-charcoal/10">
            {visible.map((tx) => {
              const amt = Number(tx.amount);
              return (
                <li key={tx.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{TX_TYPES[tx.transaction_type] || tx.transaction_type}</p>
                    <p className="truncate text-sm text-charcoal/60">{tx.description || (tx.sale_id ? `Sale #${tx.sale_id}` : "—")}</p>
                    <p className="text-xs text-charcoal/40">{tx.created_by?.name || "System"} · {when(tx.created_at)}</p>
                  </div>
                  <p className={`shrink-0 font-medium tabular-nums ${amt < 0 ? "text-coral" : "text-olive"}`}>{amt > 0 ? "+" : ""}{money(amt)}</p>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Modal>
  );
}

/* ---------- page ---------- */
export default function CashRegistersPage() {
  return (
    <FeatureGate feature="cash_register">
      <CashRegistersContent />
    </FeatureGate>
  );
}

function CashRegistersContent() {
  const { token, user: authUser } = useAuth();
  const { can, user, isBranchHead } = usePermissions();
  const { accountCode } = useParams();

  const [registers, setRegisters] = useState([]);
  const [branches, setBranches] = useState([]);
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useState(null);
  const [dialogError, setDialogError] = useState(null);
  const [notice, setNotice] = useState("");
  const [dialog, setDialog] = useState(null); // { type, reg? }
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [online, setOnline] = useState(() => navigator.onLine);
  const offlineOwner = `${accountCode || "shop"}:${authUser?.id || "unknown"}`;

  // Staff and branch heads are locked to one branch; the server enforces it.
  const lockedBranch = isBranchHead ? user?.branch
    : user?.staff?.branch_id ? { id: user.staff.branch_id, name: user.staff.branch?.name } : null;

  const loadRegisters = useCallback(async () => {
    try {
      const rows = listFrom(await apiService.getCashRegisters(token));
      setRegisters(rows);
      await offlineSaleQueue.putCache({ id: offlineDataKey(offlineOwner, null, "registers"), value: rows, savedAt: new Date().toISOString() }).catch(() => {});
      setPageError(null);
    } catch (err) {
      const cached = await offlineSaleQueue.getCache(offlineDataKey(offlineOwner, null, "registers")).catch(() => null);
      if (cached) {
        setRegisters(cached.value);
        setPageError(`Offline register snapshot · last saved ${new Date(cached.savedAt).toLocaleString()}. Money actions are disabled until reconnected.`);
      } else setPageError(firstError(err) || "Could not load cash registers.");
    } finally { setLoading(false); }
  }, [token, offlineOwner]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => active && loadRegisters());
    return () => { active = false; };
  }, [loadRegisters]);

  useEffect(() => {
    const update = () => {
      const connected = navigator.onLine;
      setOnline(connected);
      if (connected) loadRegisters();
    };
    window.addEventListener("online", update); window.addEventListener("offline", update);
    return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); };
  }, [loadRegisters]);

  // Lookups for the create form. The branches API returns { branches: [...] }, not a bare array.
  useEffect(() => {
    if (!can("cash_registers.create")) return;
    let active = true;
    (async () => {
      try {
        if (!lockedBranch && can("branches.view")) {
          const res = await apiService.getBranches(token);
          if (active) setBranches(listFrom(res, "branches").filter((b) => b.is_active !== false && b.is_active !== 0));
        }
        if (can("employees.view")) {
          const res = await apiService.getEmployees(token);
          if (active) setStaff(listFrom(res, "employees"));
        }
      } catch (err) {
        if (active) setPageError(firstError(err) || "Could not load branches.");
      }
    })();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const staffOptions = useMemo(
    () => staff.map((s) => ({ id: s.user_id ?? s.user?.id, name: s.user?.name ?? s.name })).filter((s) => s.id),
    [staff],
  );

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const closeDialog = useCallback(() => { setDialog(null); setDialogError(null); }, []);
  const openDialog = (type, reg) => { setDialogError(null); setNotice(""); setDialog({ type, reg }); };

  async function run(fn, success) {
    setSaving(true); setDialogError(null);
    try {
      await fn();
      setNotice(success);
      closeDialog();
      await loadRegisters();
    } catch (err) {
      setDialogError(firstError(err) || "That did not work. Try again.");
    } finally { setSaving(false); }
  }

  const visible = registers.filter((r) =>
    (status === "all" || r.status === status)
    && (!search.trim() || [r.name, r.branch?.name, r.assigned_to?.name].filter(Boolean).join(" ").toLowerCase().includes(search.trim().toLowerCase())));

  const openRegs = registers.filter((r) => r.status === "open");
  const cashOnHand = openRegs.reduce((s, r) => s + Number(r.current_balance || 0), 0);

  if (loading) return <div className="p-8 text-center text-charcoal/50">Loading…</div>;

  return (
    <div className="w-full space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Cash registers</h1>
          <p className="mt-1 text-sm text-charcoal/60">Open a register to take cash sales, then count and close it at the end of the shift.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can("cash_registers.audit") && (
            <Link to={`/${accountCode}/v1/cash-registers/audit-log`} className="btn-secondary inline-flex items-center gap-2">
              <ScrollText size={16} /> Audit log
            </Link>
          )}
          {can("cash_registers.create") && (
            <button type="button" className="btn-primary inline-flex items-center gap-2" disabled={!online} onClick={() => openDialog("create")}>
              <Plus size={16} /> New register
            </button>
          )}
        </div>
      </header>

      {!online && <div role="status" className="rounded-field border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800">Offline snapshot only. Registers and history can be viewed; opening, closing, and cash movements require a live connection to prevent balance conflicts.</div>}

      <div className="sticky top-2 z-10 space-y-2 empty:hidden">
        {pageError && (
          <div role="alert" className="flex items-start justify-between gap-3 rounded-field bg-coral/10 p-3 text-sm text-coral shadow-sm">
            <span>{pageError}</span>
            <button type="button" className="shrink-0 font-medium underline" onClick={() => setPageError(null)}>Dismiss</button>
          </div>
        )}
        {notice && <div role="status" className="rounded-field bg-softlime/30 p-3 text-sm text-olive-dark shadow-sm">{notice}</div>}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Cash in open drawers" value={money(cashOnHand)} />
        <Stat label="Open now" value={openRegs.length} hint={openRegs.length ? undefined : "No register is taking cash sales"} />
        <Stat label="Closed" value={registers.length - openRegs.length} />
      </div>

      {registers.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <input type="search" className={`${fieldClass} sm:max-w-xs`} placeholder="Search by name, branch or cashier" aria-label="Search registers"
            value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="flex gap-2" role="group" aria-label="Filter by status">
            {[["all", "All"], ["open", "Open"], ["closed", "Closed"]].map(([v, l]) => (
              <button key={v} type="button" aria-pressed={status === v} onClick={() => setStatus(v)}
                className={status === v ? "btn-primary py-1 text-xs" : "btn-secondary py-1 text-xs"}>{l}</button>
            ))}
          </div>
        </div>
      )}

      {registers.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-sm font-medium text-charcoal/70">No cash registers yet</p>
          <p className="mt-1 text-sm text-charcoal/50">{can("cash_registers.create") ? "Create one for each till so every cash sale is tracked." : "Ask an administrator to create one."}</p>
          {can("cash_registers.create") && <button type="button" className="btn-primary mt-4" disabled={!online} onClick={() => openDialog("create")}>New register</button>}
        </div>
      ) : visible.length === 0 ? (
        <div className="card p-8 text-center text-sm text-charcoal/60">
          No registers match your filters.{" "}
          <button type="button" className="underline" onClick={() => { setSearch(""); setStatus("all"); }}>Clear filters</button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((reg) => {
            const isOpen = reg.status === "open";
            return (
              <article key={reg.id} className="card flex flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold text-charcoal">{reg.name}</h2>
                    <p className="text-sm text-charcoal/55">{reg.branch?.name || "—"}</p>
                  </div>
                  <StatusPill status={reg.status} />
                </div>

                <div>
                  <p className="text-xs text-charcoal/50">{isOpen ? "Cash in drawer" : "Last known balance"}</p>
                  <p className="text-2xl font-semibold tabular-nums text-charcoal">{money(reg.current_balance)}</p>
                </div>

                <dl className="space-y-0.5 text-xs text-charcoal/60">
                  <div className="flex justify-between gap-2"><dt>Cashier</dt><dd className="truncate text-charcoal/80">{reg.assigned_to?.name || "Anyone"}</dd></div>
                  {isOpen
                    ? <div className="flex justify-between gap-2"><dt>Opened</dt><dd className="truncate text-charcoal/80">{reg.opened_by?.name || "—"} · {when(reg.opened_at)}</dd></div>
                    : reg.closed_at && (
                      <div className="flex justify-between gap-2">
                        <dt>Last closed</dt>
                        <dd className="truncate text-charcoal/80">
                          {when(reg.closed_at)}
                          {reg.difference != null && Number(reg.difference) !== 0 && (
                            <span className="ml-1 text-coral">({Number(reg.difference) > 0 ? "over" : "short"} {money(Math.abs(reg.difference))})</span>
                          )}
                        </dd>
                      </div>
                    )}
                </dl>

                <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-charcoal/10 pt-3">
                  {!isOpen && can("cash_registers.open") && (
                    <button type="button" className="btn-primary py-1.5 text-sm" disabled={!online} onClick={() => openDialog("open", reg)}>Open register</button>
                  )}
                  {isOpen && can("cash_registers.close") && (
                    <button type="button" className="btn-primary py-1.5 text-sm" disabled={!online} onClick={() => openDialog("close", reg)}>Close register</button>
                  )}
                  {isOpen && can("cash_registers.edit") && (
                    <button type="button" className="btn-secondary inline-flex items-center gap-1.5 py-1.5 text-sm" disabled={!online} onClick={() => openDialog("move", reg)}>
                      <ArrowLeftRight size={14} /> Cash in/out
                    </button>
                  )}
                  <button type="button" className="ml-auto inline-flex items-center gap-1.5 text-sm text-charcoal/60 hover:text-charcoal" onClick={() => openDialog("history", reg)}>
                    <History size={14} /> History
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {dialog?.type === "create" && (
        <CreateDialog branches={branches} lockedBranch={lockedBranch} staffOptions={staffOptions} saving={saving} error={dialogError} onClose={closeDialog}
          onSubmit={(form) => run(() => apiService.createCashRegister(token, form), "Register created.")} />
      )}
      {dialog?.type === "open" && (
        <OpenDialog reg={dialog.reg} saving={saving} error={dialogError} onClose={closeDialog}
          onSubmit={(amount) => run(() => apiService.openCashRegister(token, dialog.reg.id, { opening_balance: amount }), `${dialog.reg.name} is open.`)} />
      )}
      {dialog?.type === "close" && (
        <CloseDialog reg={dialog.reg} saving={saving} error={dialogError} onClose={closeDialog}
          onSubmit={(counted, note) => run(() => apiService.closeCashRegister(token, dialog.reg.id, { counted_balance: counted, note: note || undefined }), `${dialog.reg.name} is closed.`)} />
      )}
      {dialog?.type === "move" && (
        <MovementDialog reg={dialog.reg} saving={saving} error={dialogError} onClose={closeDialog}
          onSubmit={(body) => run(() => apiService.addCashRegisterTransaction(token, dialog.reg.id, body), "Cash movement recorded.")} />
      )}
      {dialog?.type === "history" && <HistoryDialog reg={dialog.reg} token={token} owner={offlineOwner} onClose={closeDialog} />}
    </div>
  );
}
