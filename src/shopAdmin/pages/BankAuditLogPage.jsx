import { useCallback, useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, ShieldCheck } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";

const fieldClass = "field-input";
const money = (n) => `${Number(n || 0).toLocaleString()} MMK`;
const firstError = (err) => (err?.errors && Object.values(err.errors)[0]?.[0]) || err?.message;
const listFrom = (r) => (Array.isArray(r) ? r : r?.data ?? r?.branches ?? []);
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
const SOURCES = { sale: "Sales", expense: "Expenses", reimbursement: "Reimbursements", manual: "Manual entries" };
const emptyFilters = { bank_account_id: "", branch_id: "", type: "", source: "", search: "" };

const sourceOf = (t) =>
  t.sale_id ? `Sale #${t.sale_id}`
  : t.expense_id ? `Expense #${t.expense_id}`
  : t.owner_reimbursement_payment_id ? `Reimbursement payment #${t.owner_reimbursement_payment_id}`
  : "Manual entry";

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
        className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-t-card border border-charcoal/10 bg-ivory text-charcoal shadow-2xl sm:rounded-card">
        <div className="flex items-center justify-between border-b border-charcoal/10 px-5 py-4">
          <h2 className="font-display text-lg font-semibold">{title}</h2>
          <button type="button" aria-label="Close dialog" onClick={onClose} className="px-2 text-lg leading-none text-charcoal/60 hover:text-charcoal">×</button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

function Stat({ label, value, hint, tone }) {
  return (
    <div className="card p-4">
      <p className="text-xs text-charcoal/50">{label}</p>
      <p className={`mt-1 truncate text-xl font-semibold tabular-nums ${tone === "bad" ? "text-coral" : tone === "good" ? "text-olive-dark" : "text-charcoal"}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-charcoal/50">{hint}</p>}
    </div>
  );
}

export default function BankAuditLogPage() {
  const { token } = useAuth();
  const { can } = usePermissions();

  const [period, setPeriod] = useState("month");
  const [range, setRange] = useState(() => PERIODS.month[1]());
  const [filters, setFilters] = useState(emptyFilters);
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);

  const [data, setData] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState(null);
  const [check, setCheck] = useState(null); // null | { loading } | { error } | { result }

  const [from, to] = range;

  useEffect(() => {
    apiService.getBankAccounts(token, { all: true }).then((r) => setAccounts(listFrom(r))).catch(() => {});
    if (can("branches.view")) apiService.getBranches(token).then((r) => setBranches(listFrom(r).filter((b) => b.is_active !== false && b.is_active !== 0))).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    const t = setTimeout(() => { setFilters((f) => (f.search === searchInput ? f : { ...f, search: searchInput })); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    try {
      setData(await apiService.getBankAccountAuditLog(token, { from, to, ...filters, page, per_page: 30 }));
      setPageError(null);
    } catch (err) { setPageError(firstError(err) || "Could not load the audit log."); }
    finally { setLoading(false); }
  }, [token, from, to, filters, page]);

  useEffect(() => { load(); }, [load]);

  async function verify() {
    setCheck({ loading: true });
    try { setCheck({ result: await apiService.getBankAccountIntegrity(token) }); }
    catch (err) { setCheck({ error: firstError(err) || "The check could not run." }); }
  }

  const pickPeriod = (key) => { setPeriod(key); setRange(PERIODS[key][1]()); setPage(1); };
  const setFilter = (k) => (e) => { setFilters({ ...filters, [k]: e.target.value }); setPage(1); };
  const filtersActive = Object.values(filters).some(Boolean);

  const rows = data?.page?.data ?? [];
  const summary = data?.summary;

  if (loading) return <div className="p-8 text-center text-charcoal/50">Loading…</div>;

  return (
    <div className="w-full space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Bank audit log</h1>
          <p className="mt-1 text-sm text-charcoal/60">Every payment in or out of your bank and wallet accounts: sales, expenses and owner reimbursements, with who recorded it and the balance afterwards.</p>
        </div>
        <button type="button" className="btn-secondary inline-flex items-center gap-2" onClick={verify}><ShieldCheck size={16} /> Verify ledger</button>
      </header>

      {pageError && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-field bg-coral/10 p-3 text-sm text-coral">
          <span>{pageError}</span><button type="button" className="shrink-0 font-medium underline" onClick={load}>Try again</button>
        </div>
      )}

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
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Money in" value={money(summary.total_in)} tone="good" />
          <Stat label="Money out" value={money(summary.total_out)} />
          <Stat label="Net movement" value={money(summary.net)} tone={summary.net < 0 ? "bad" : undefined} />
          <Stat label="Transactions" value={summary.count.toLocaleString()} />
        </div>
      )}

      {data?.by_account?.length > 0 && (
        <section className="card p-4" aria-label="By account">
          <h2 className="mb-3 text-sm font-semibold text-charcoal">By account</h2>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.by_account.map((a) => (
              <li key={a.bank_account_id}>
                <button type="button" className="block w-full rounded-field border border-charcoal/10 p-3 text-left text-sm hover:bg-warmcream"
                  onClick={() => { setFilters({ ...filters, bank_account_id: String(a.bank_account_id) }); setPage(1); }}>
                  <span className="block font-medium text-charcoal">{a.name}</span>
                  <span className="mt-1 flex justify-between text-xs text-charcoal/60"><span>In {money(a.total_in)}</span><span>Out {money(a.total_out)}</span></span>
                  <span className="mt-0.5 block text-xs text-charcoal/50">Net {money(a.total_in - a.total_out)} · {a.count} entries</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <input type="search" className={fieldClass} placeholder="Search description" aria-label="Search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
        <select className={fieldClass} aria-label="Account" value={filters.bank_account_id} onChange={setFilter("bank_account_id")}>
          <option value="">All accounts</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.bank_name} · {a.account_name}{a.is_active ? "" : " (archived)"}</option>)}
        </select>
        <select className={fieldClass} aria-label="Direction" value={filters.type} onChange={setFilter("type")}>
          <option value="">Money in and out</option><option value="in">Money in</option><option value="out">Money out</option>
        </select>
        <select className={fieldClass} aria-label="Source" value={filters.source} onChange={setFilter("source")}>
          <option value="">All sources</option>
          {Object.entries(SOURCES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {branches.length > 0
          ? <select className={fieldClass} aria-label="Branch" value={filters.branch_id} onChange={setFilter("branch_id")}>
              <option value="">All branches</option>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          : <span className="hidden lg:block" />}
        {filtersActive && (
          <button type="button" className="text-left text-sm text-olive underline sm:col-span-2 lg:col-span-5"
            onClick={() => { setFilters(emptyFilters); setSearchInput(""); setPage(1); }}>Clear filters</button>
        )}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-charcoal/10 text-charcoal/50">
              <th scope="col" className="p-3">When</th><th scope="col" className="p-3">Account</th><th scope="col" className="p-3">Source</th>
              <th scope="col" className="p-3">Details</th><th scope="col" className="p-3">Branch</th><th scope="col" className="p-3">By</th>
              <th scope="col" className="p-3 text-right">Amount</th><th scope="col" className="p-3 text-right">Balance after</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={8} className="p-8 text-center text-charcoal/50">{filtersActive ? "No transactions match these filters." : "No bank transactions in this period."}</td></tr>
            )}
            {rows.map((t) => {
              const isIn = t.type === "in";
              return (
                <tr key={t.id} className="border-t border-charcoal/10 align-top">
                  <td className="whitespace-nowrap p-3 text-charcoal/70">{new Date(t.created_at).toLocaleString()}</td>
                  <td className="p-3">
                    <p className="text-charcoal">{t.account?.bank_name ?? "—"}</p>
                    <p className="text-xs text-charcoal/50">{t.account?.account_name}</p>
                  </td>
                  <td className="whitespace-nowrap p-3">{sourceOf(t)}</td>
                  <td className="p-3 text-charcoal/70">{t.description ?? "—"}</td>
                  <td className="p-3">{t.branch?.name ?? <span className="text-charcoal/40">Shop-wide</span>}</td>
                  <td className="p-3">{t.creator?.name ?? "—"}</td>
                  <td className={`whitespace-nowrap p-3 text-right font-medium tabular-nums ${isIn ? "text-olive-dark" : "text-charcoal"}`}>
                    <span className="inline-flex items-center gap-1">
                      {isIn ? <ArrowDownLeft size={14} aria-label="In" /> : <ArrowUpRight size={14} aria-label="Out" />}
                      {isIn ? "+" : "−"}{money(Math.abs(t.amount))}
                    </span>
                  </td>
                  <td className="whitespace-nowrap p-3 text-right tabular-nums text-charcoal/70">{t.balance_after == null ? "—" : money(t.balance_after)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {data?.page && data.page.last_page > 1 && (
        <nav className="flex items-center justify-between text-sm" aria-label="Pagination">
          <p className="text-charcoal/60">Page {data.page.current_page} of {data.page.last_page} · {data.page.total} transactions</p>
          <div className="flex gap-2">
            <button className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <button className="btn-secondary" disabled={page >= data.page.last_page} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </nav>
      )}

      {check && (
        <Modal title="Ledger check" onClose={() => setCheck(null)}>
          {check.loading && <p className="text-sm text-charcoal/50">Checking every account…</p>}
          {check.error && <div role="alert" className="rounded-field bg-coral/10 p-3 text-sm text-coral">{check.error}</div>}
          {check.result && (
            <div className="space-y-3">
              <p className={`rounded-field p-3 text-sm ${check.result.ok ? "bg-softlime/30 text-olive-dark" : "bg-coral/10 text-coral"}`} role="status">
                {check.result.ok ? "All ledgers are consistent." : "Some accounts have a problem. Details below."}
              </p>
              <p className="text-xs text-charcoal/50">Each row’s “balance after” is checked against the row before it. The first row of an account is the starting point. This catches edited or out-of-order balances; it cannot tell whether a payment was never recorded.</p>
              <ul className="divide-y divide-charcoal/10">
                {check.result.accounts.map((a) => {
                  const bad = a.chain_breaks > 0 || a.missing_balance > 0 || a.balance_matches === false;
                  return (
                    <li key={a.account_id} className="py-3 text-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-medium text-charcoal">{a.name}</p>
                          <p className="text-xs text-charcoal/50">
                            {a.rows} entries{a.ledger_balance != null && <> · ledger balance {money(a.ledger_balance)}</>}
                            {a.stored_balance != null && <> · account balance {money(a.stored_balance)}</>}
                          </p>
                        </div>
                        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${bad ? "bg-coral/10 text-coral" : "bg-softlime/30 text-olive-dark"}`}>{bad ? "Needs review" : "OK"}</span>
                      </div>
                      {a.balance_matches === false && <p className="mt-1 text-xs text-coral">The account’s stored balance does not match the ledger.</p>}
                      {a.missing_balance > 0 && <p className="mt-1 text-xs text-coral">{a.missing_balance} {a.missing_balance === 1 ? "entry has" : "entries have"} no recorded balance, so the chain was restarted after {a.missing_balance === 1 ? "it" : "them"}.</p>}
                      {a.chain_breaks > 0 && (
                        <ul className="mt-2 space-y-0.5 text-xs text-coral">
                          {a.breaks.map((b) => <li key={b.transaction_id}>Entry #{b.transaction_id}: expected {money(b.expected)}, found {money(b.actual)}</li>)}
                          {a.chain_breaks > a.breaks.length && <li>…and {a.chain_breaks - a.breaks.length} more</li>}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
