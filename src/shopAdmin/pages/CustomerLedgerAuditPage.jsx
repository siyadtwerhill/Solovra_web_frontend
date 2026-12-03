import { useCallback, useEffect, useRef, useState } from "react";
import {
  ShieldCheck, AlertTriangle, Search, X, ChevronLeft, ChevronRight,
  RefreshCw, ArrowUpRight, ArrowDownLeft, Scale, Wallet,
} from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";

const fmt = (n) => Number(n || 0).toLocaleString("en-US");
const mmk = (n) => `${fmt(n)} MMK`;
const iso = (d) => d.toLocaleDateString("en-CA");

const TYPE_META = {
  sale:       { label: "Sale",       tone: "bg-coral/15 text-coral" },
  payment:    { label: "Payment",    tone: "bg-olive/15 text-olive" },
  return:     { label: "Return",     tone: "bg-amber-100 text-amber-800" },
  reversal:   { label: "Void",       tone: "bg-charcoal/10 text-charcoal/70" },
  adjustment: { label: "Adjustment", tone: "bg-sky-100 text-sky-800" },
};

const PERIODS = [["all", "All time"], ["today", "Today"], ["7d", "Last 7 days"], ["month", "This month"]];

function periodRange(key) {
  const now = new Date();
  if (key === "today") return { from: iso(now), to: iso(now) };
  if (key === "7d") { const d = new Date(now); d.setDate(d.getDate() - 6); return { from: iso(d), to: iso(now) }; }
  if (key === "month") return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(now) };
  return { from: "", to: "" };
}

const describe = (e) => ({
  sale: "Sale on account",
  payment: e.customer_payment_id ? `Collection #${e.customer_payment_id}` : "Paid at checkout",
  return: `Return refund #${e.refund_id ?? "—"}`,
  reversal: "Sale voided",
  adjustment: "Adjustment",
}[e.type] ?? e.type);

const EMPTY = { customer: null, type: "", sale_id: "", from: "", to: "" };

function CustomerPicker({ token, value, onChange }) {
  const [term, setTerm] = useState("");
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => {
      apiService.getCustomers(token, { search: term, per_page: 8 })
        .then((r) => setResults(r?.data ?? (Array.isArray(r) ? r : [])))
        .catch(() => setResults([]));
    }, 200);
    return () => clearTimeout(t);
  }, [token, term, open]);

  useEffect(() => {
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  if (value) {
    return (
      <span className="inline-flex items-center gap-2 rounded-field border border-olive/40 bg-olive/10 px-3 py-2 text-sm text-charcoal">
        {value.name}
        <button type="button" aria-label="Clear customer" onClick={() => onChange(null)}><X size={14} /></button>
      </span>
    );
  }

  return (
    <div ref={box} className="relative w-64">
      <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-charcoal/40" />
      <input className="field-input py-2 pl-9 text-sm" placeholder="Find a customer…" value={term}
        onFocus={() => setOpen(true)} onChange={(e) => { setTerm(e.target.value); setOpen(true); }} />
      {open && (
        <div className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-field border border-charcoal/10 bg-ivory shadow-lg">
          {results.length === 0 ? (
            <p className="px-3 py-2 text-sm text-charcoal/50">No customers found.</p>
          ) : results.map((c) => (
            <button key={c.id} type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-warmcream"
              onClick={() => { onChange({ id: c.id, name: c.name }); setOpen(false); setTerm(""); }}>
              {c.name}{c.phone && <span className="ml-2 text-charcoal/50">{c.phone}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, tone = "text-charcoal", hint }) {
  return (
    <div className="rounded-field border border-charcoal/10 bg-warmcream/50 p-4">
      <div className="flex items-center gap-2 text-xs text-charcoal/50"><Icon size={14} /> {label}</div>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${tone}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-charcoal/50">{hint}</p>}
    </div>
  );
}

export default function CustomerLedgerAuditPage() {
  const { token } = useAuth();
  const { isUnrestricted } = usePermissions();

  const [filters, setFilters] = useState(EMPTY);
  const [period, setPeriod] = useState("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [balance, setBalance] = useState(null);

  const [integrity, setIntegrity] = useState(null);
  const [checking, setChecking] = useState(false);
  const [checkedAt, setCheckedAt] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const { customer, ...rest } = filters;
      setData(await apiService.getCustomerLedgerAudit(token, { ...rest, customer_id: customer?.id ?? "", page, per_page: 25 }));
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }, [token, filters, page]);

  useEffect(() => {
    const t = setTimeout(load, filters.sale_id ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, filters.sale_id]);

  useEffect(() => {
    if (!filters.customer) { setBalance(null); return undefined; }
    let live = true;
    apiService.getCustomerLedger(token, filters.customer.id)
      .then((r) => live && setBalance(r.balance))
      .catch(() => live && setBalance(null));
    return () => { live = false; };
  }, [token, filters.customer]);

  const update = (patch) => { setPage(1); setFilters((f) => ({ ...f, ...patch })); };
  const hasFilters = !!(filters.customer || filters.type || filters.sale_id || filters.from || filters.to);
  const clearAll = () => { setFilters(EMPTY); setPeriod("all"); setPage(1); };
  const pickPeriod = (key) => { setPeriod(key); update(periodRange(key)); };

  async function runIntegrity() {
    setChecking(true);
    try { setIntegrity(await apiService.getCustomerLedgerIntegrity(token)); setCheckedAt(new Date()); }
    catch (e) { setError(e.message); }
    finally { setChecking(false); }
  }

  const entries = data?.entries?.data ?? [];
  const meta = data?.entries;
  const summary = data?.summary;
  const dateInput = "rounded-field border border-charcoal/10 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-olive";

  return (
    <div className="space-y-5 p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Customer ledger audit</h1>
          <p className="mt-1 text-sm text-charcoal/60">
            Every change to what customers owe, newest first. Click a customer or sale to filter by it.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn-secondary flex items-center gap-2" onClick={load} disabled={loading}>
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
          {isUnrestricted && (
            <button type="button" className="btn-secondary flex items-center gap-2" onClick={runIntegrity} disabled={checking}>
              <ShieldCheck size={16} /> {checking ? "Checking…" : "Integrity check"}
            </button>
          )}
        </div>
      </header>

      {integrity && (
        <div className={`rounded-field border p-4 ${integrity.ok ? "border-olive/30 bg-olive/10" : "border-coral/30 bg-coral/10"}`}>
          <div className="flex items-start justify-between gap-3">
            {integrity.ok ? (
              <p className="flex items-center gap-2 text-sm text-olive">
                <ShieldCheck size={16} /> All {integrity.checked_customers} accounts reconcile with their open sales.
              </p>
            ) : (
              <p className="flex items-center gap-2 text-sm font-medium text-coral">
                <AlertTriangle size={16} /> {integrity.mismatches.length + integrity.unbalanced_payments.length} discrepancies found
              </p>
            )}
            <div className="flex items-center gap-3 text-xs text-charcoal/50">
              {checkedAt && <span>Checked {checkedAt.toLocaleTimeString()}</span>}
              <button type="button" aria-label="Dismiss" onClick={() => setIntegrity(null)}><X size={16} /></button>
            </div>
          </div>

          {!integrity.ok && (
            <div className="mt-3 space-y-3 text-sm">
              {integrity.mismatches.length > 0 && (
                <table className="w-full text-left">
                  <thead className="text-xs text-charcoal/60">
                    <tr><th className="py-1">Customer</th><th>Ledger</th><th>Open sales</th><th className="text-right">Difference</th></tr>
                  </thead>
                  <tbody>
                    {integrity.mismatches.map((m) => (
                      <tr key={m.customer_id} className="border-t border-charcoal/10">
                        <td className="py-1.5">
                          <button type="button" className="text-olive underline"
                            onClick={() => update({ customer: { id: m.customer_id, name: m.name } })}>{m.name}</button>
                        </td>
                        <td>{mmk(m.ledger)}</td><td>{mmk(m.open_sales)}</td>
                        <td className="text-right font-medium text-coral">{mmk(m.difference)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {integrity.unbalanced_payments.length > 0 && (
                <div>
                  <p className="font-medium text-charcoal">Collections whose allocations don't match the amount received</p>
                  {integrity.unbalanced_payments.map((p) => (
                    <p key={p.payment_id} className="text-charcoal/70">
                      Collection #{p.payment_id}: received {mmk(p.amount)}, allocated {mmk(p.allocated)}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <section className="space-y-3 rounded-field border border-charcoal/10 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <CustomerPicker token={token} value={filters.customer} onChange={(c) => update({ customer: c })} />
          <input className={`${dateInput} w-28`} type="number" min="1" placeholder="Sale #"
            value={filters.sale_id} onChange={(e) => update({ sale_id: e.target.value })} />
          <div className="flex flex-wrap gap-1.5">
            {PERIODS.map(([k, label]) => (
              <button key={k} type="button" onClick={() => pickPeriod(k)}
                className={`rounded-full px-3 py-1 text-sm transition ${period === k ? "bg-olive text-white" : "bg-charcoal/5 text-charcoal/70 hover:bg-charcoal/10"}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input className={dateInput} type="date" value={filters.from}
              onChange={(e) => { setPeriod("custom"); update({ from: e.target.value }); }} />
            <span className="text-charcoal/40">to</span>
            <input className={dateInput} type="date" value={filters.to}
              onChange={(e) => { setPeriod("custom"); update({ to: e.target.value }); }} />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {[["", "All"], ...Object.entries(TYPE_META).map(([k, m]) => [k, m.label])].map(([k, label]) => (
              <button key={k || "all"} type="button" onClick={() => update({ type: k })}
                className={`rounded-full px-3 py-1 text-sm transition ${filters.type === k ? "bg-charcoal text-ivory" : "bg-charcoal/5 text-charcoal/70 hover:bg-charcoal/10"}`}>
                {label}
              </button>
            ))}
          </div>
          {hasFilters && (
            <button type="button" className="text-sm text-olive underline" onClick={clearAll}>Clear filters</button>
          )}
        </div>
      </section>

      <div className={`grid gap-3 sm:grid-cols-2 ${filters.customer ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        {summary ? (
          <>
            <StatCard icon={ArrowUpRight} label="Added to accounts" value={mmk(summary.debits)} hint="Credit sales" />
            <StatCard icon={ArrowDownLeft} label="Paid or reduced" value={mmk(summary.credits)} tone="text-olive" hint="Payments, returns, voids" />
            <StatCard icon={Scale} label="Net movement" value={mmk(summary.net)}
              tone={Number(summary.net) > 0 ? "text-coral" : "text-charcoal"} hint="For the filtered entries" />
          </>
        ) : [0, 1, 2].map((i) => <div key={i} className="h-[84px] animate-pulse rounded-field bg-charcoal/5" />)}
        {filters.customer && balance != null && (
          <StatCard icon={Wallet} label={`${filters.customer.name} owes now`} value={mmk(balance)}
            tone={Number(balance) > 0 ? "text-coral" : "text-olive"} hint="Whole account, not just this filter" />
        )}
      </div>

      {error && (
        <div className="flex items-center justify-between rounded-field bg-coral/10 p-4 text-sm text-coral">
          <span>{error}</span>
          <button type="button" className="underline" onClick={load}>Try again</button>
        </div>
      )}

      <div className="overflow-x-auto rounded-field border border-charcoal/10 bg-warmcream/50">
        <table className="w-full text-sm">
          <thead className="bg-charcoal/5 text-left text-xs uppercase tracking-wide text-charcoal/60">
            <tr>
              <th className="px-4 py-3 font-medium">When</th>
              <th className="px-4 py-3 font-medium">Customer</th>
              <th className="px-4 py-3 font-medium">What happened</th>
              <th className="px-4 py-3 font-medium">Sale</th>
              <th className="px-4 py-3 font-medium">By</th>
              <th className="px-4 py-3 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            {loading && !data && [0, 1, 2, 3, 4, 5].map((i) => (
              <tr key={i} className="border-t border-charcoal/10">
                {[0, 1, 2, 3, 4, 5].map((j) => <td key={j} className="px-4 py-3"><div className="h-4 animate-pulse rounded bg-charcoal/10" /></td>)}
              </tr>
            ))}

            {entries.map((e) => {
              const meta2 = TYPE_META[e.type] ?? { label: e.type, tone: "bg-charcoal/10 text-charcoal/70" };
              const d = new Date(e.created_at);
              const negative = Number(e.amount) < 0;
              return (
                <tr key={e.id} className={`border-t border-charcoal/10 hover:bg-charcoal/5 ${loading ? "opacity-60" : ""}`}>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <div className="text-charcoal">{d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</div>
                    <div className="text-xs text-charcoal/50">{d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
                  </td>
                  <td className="px-4 py-2.5">
                    <button type="button" className="text-left text-charcoal hover:text-olive hover:underline"
                      onClick={() => update({ customer: { id: e.customer_id, name: e.customer?.name ?? `#${e.customer_id}` } })}>
                      {e.customer?.name ?? `#${e.customer_id}`}
                    </button>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${meta2.tone}`}>{meta2.label}</span>
                    <div className="mt-0.5 text-xs text-charcoal/60">{describe(e)}</div>
                  </td>
                  <td className="px-4 py-2.5">
                    {e.sale_id ? (
                      <button type="button" className="text-olive hover:underline" onClick={() => update({ sale_id: String(e.sale_id) })}>
                        #{e.sale_id}
                      </button>
                    ) : <span className="text-charcoal/40">—</span>}
                  </td>
                  <td className="px-4 py-2.5 text-charcoal/70">
                    {e.created_by?.name ?? "—"}
                    {e.branch?.name && <div className="text-xs text-charcoal/50">{e.branch.name}</div>}
                  </td>
                  <td className={`whitespace-nowrap px-4 py-2.5 text-right text-base font-semibold tabular-nums ${negative ? "text-olive" : "text-charcoal"}`}>
                    {negative ? "−" : "+"}{fmt(Math.abs(Number(e.amount)))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {!loading && entries.length === 0 && !error && (
          <div className="px-4 py-12 text-center">
            <p className="text-charcoal/60">{hasFilters ? "No entries match these filters." : "No ledger entries yet. Credit sales and collections will appear here."}</p>
            {hasFilters && <button type="button" className="btn-secondary mt-3" onClick={clearAll}>Clear filters</button>}
          </div>
        )}
      </div>

      {meta && meta.total > 0 && (
        <div className="flex items-center justify-between text-sm text-charcoal/60">
          <span>Showing {meta.from}–{meta.to} of {meta.total.toLocaleString()}</span>
          <div className="flex items-center gap-2">
            <button type="button" className="btn-secondary flex items-center gap-1" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft size={16} /> Previous
            </button>
            <span>Page {meta.current_page} of {meta.last_page}</span>
            <button type="button" className="btn-secondary flex items-center gap-1" disabled={page >= meta.last_page || loading} onClick={() => setPage((p) => p + 1)}>
              Next <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
