import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import FeatureGate from "../../components/FeatureGate";

const fieldClass = "field-input";
const money = (n) => `${Number(n || 0).toLocaleString()} MMK`;
const firstError = (err) => (err?.errors && Object.values(err.errors)[0]?.[0]) || err?.message;

const ACTIONS = {
  created: "Register created", opened: "Opened", closed: "Closed", sale: "Cash sale",
  refund: "Refund", payout: "Payout", drop: "Cash drop", adjustment: "Adjustment",
};
const ACTION_BADGE = {
  created: "badge-neutral", opened: "badge-active", closed: "badge-warn",
  sale: "badge-active", refund: "badge-danger", payout: "badge-danger", drop: "badge-warn", adjustment: "badge-neutral",
};
const emptyFilters = { cash_register_id: "", action: "", from: "", to: "", search: "" };

const csvCell = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;

function exportCsv(rows) {
  const head = ["Time", "Branch", "Register", "Order #", "Action", "Amount", "Balance before", "Balance after", "By", "Details"];
  const body = rows.map((r) => [
    new Date(r.created_at).toLocaleString(), r.branch?.name, r.register?.name, r.sale_id ?? "", ACTIONS[r.action] || r.action,
    r.amount, r.balance_before, r.balance_after, r.user?.name, r.description,
  ]);
  const csv = [head, ...body].map((line) => line.map(csvCell).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = `cash-audit-log-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  URL.revokeObjectURL(url);
}

export default function CashAuditLogPage() {
  return (
    <FeatureGate feature="cash_register">
      <AuditContent />
    </FeatureGate>
  );
}

function AuditContent() {
  const { token } = useAuth();
  const { can } = usePermissions();
  const { accountCode } = useParams();

  const [registers, setRegisters] = useState([]);
  const [filters, setFilters] = useState(emptyFilters);
  const [applied, setApplied] = useState(emptyFilters);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [expanded, setExpanded] = useState(null);

  useEffect(() => {
    apiService.getCashRegisters(token)
      .then((r) => setRegisters(Array.isArray(r) ? r : r?.data ?? []))
      .catch(() => {});
  }, [token]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await apiService.getCashRegisterAuditLog(token, { ...applied, page, per_page: 25 }));
      setError(null);
    } catch (err) {
      setError(firstError(err) || "Could not load the audit log.");
    } finally { setLoading(false); }
  }, [token, applied, page]);

  useEffect(() => { if (can("cash_registers.audit")) load(); }, [load]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!can("cash_registers.audit")) {
    return (
      <section className="card p-6">
        <h1 className="font-display text-2xl font-semibold text-charcoal">Cash audit log</h1>
        <p role="alert" className="mt-2 text-sm text-charcoal/60">You don't have permission to view this page. Ask an administrator to grant you access.</p>
      </section>
    );
  }

  const set = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });
  const apply = (e) => { e?.preventDefault(); setPage(1); setApplied(filters); };
  const reset = () => { setFilters(emptyFilters); setApplied(emptyFilters); setPage(1); };
  const rows = data?.data ?? [];
  const filtered = JSON.stringify(applied) !== JSON.stringify(emptyFilters);

  return (
    <div className="w-full space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to={`/${accountCode}/v1/cash-registers`} className="text-sm text-olive">← Cash registers</Link>
          <h1 className="mt-1 font-display text-2xl font-semibold text-charcoal">Cash audit log</h1>
          <p className="mt-1 text-sm text-charcoal/60">Every open, close, sale, payout and correction, with who did it and the drawer balance before and after. Entries cannot be edited.</p>
        </div>
        <button type="button" className="btn-secondary" disabled={rows.length === 0} onClick={() => exportCsv(rows)}>Export this page (CSV)</button>
      </header>

      <form onSubmit={apply} className="card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <label className="space-y-1"><span className="text-xs font-medium text-charcoal/70">Register</span>
          <select className={fieldClass} value={filters.cash_register_id} onChange={set("cash_register_id")}>
            <option value="">All registers</option>
            {registers.map((r) => <option key={r.id} value={r.id}>{r.name}{r.branch?.name ? ` · ${r.branch.name}` : ""}</option>)}
          </select>
        </label>
        <label className="space-y-1"><span className="text-xs font-medium text-charcoal/70">Action</span>
          <select className={fieldClass} value={filters.action} onChange={set("action")}>
            <option value="">All actions</option>
            {Object.entries(ACTIONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="space-y-1"><span className="text-xs font-medium text-charcoal/70">From</span>
          <input type="date" className={fieldClass} value={filters.from} max={filters.to || undefined} onChange={set("from")} /></label>
        <label className="space-y-1"><span className="text-xs font-medium text-charcoal/70">To</span>
          <input type="date" className={fieldClass} value={filters.to} min={filters.from || undefined} onChange={set("to")} /></label>
        <label className="space-y-1 lg:col-span-2"><span className="text-xs font-medium text-charcoal/70">Search details</span>
          <input type="search" className={fieldClass} placeholder="e.g. Sale #120, supplies" value={filters.search} onChange={set("search")} /></label>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-6">
          <button className="btn-primary">Apply filters</button>
          {filtered && <button type="button" className="btn-secondary" onClick={reset}>Clear</button>}
        </div>
      </form>

      {error && <div role="alert" className="rounded-field bg-coral/10 p-3 text-sm text-coral">{error}</div>}

      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-charcoal/10 text-charcoal/50">
              <th scope="col" className="p-3">Time</th>
              <th scope="col" className="p-3">Register</th>
              <th scope="col" className="p-3">Action</th>
              <th scope="col" className="p-3 text-right">Amount</th>
              <th scope="col" className="p-3 text-right">Balance</th>
              <th scope="col" className="p-3">By</th>
              <th scope="col" className="p-3">Details</th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 && <tr><td colSpan={7} className="p-8 text-center text-charcoal/50">Loading…</td></tr>}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={7} className="p-8 text-center text-charcoal/50">{filtered ? "No entries match these filters." : "No cash activity has been recorded yet."}</td></tr>
            )}
            {rows.map((r) => {
              const amt = r.amount == null ? null : Number(r.amount);
              const isClose = r.action === "closed";
              const diff = isClose ? Number(r.meta?.difference ?? 0) : null;
              return (
                <tr key={r.id} className="border-t border-charcoal/10 align-top">
                  <td className="whitespace-nowrap p-3 text-charcoal/70">{new Date(r.created_at).toLocaleString()}</td>
                  <td className="p-3">{r.register?.name || "—"}<span className="block text-xs text-charcoal/50">{r.branch?.name}</span></td>
                  <td className="p-3"><span className={`inline-block ${ACTION_BADGE[r.action] ?? "badge-neutral"}`}>{ACTIONS[r.action] || r.action}</span></td>
                  <td className={`whitespace-nowrap p-3 text-right tabular-nums ${amt !== null && amt < 0 ? "text-coral" : ""}`}>
                    {amt === null ? "—" : `${amt > 0 && !isClose ? "+" : ""}${money(amt)}`}
                    {isClose && <span className="block text-xs text-charcoal/50">counted</span>}
                  </td>
                  <td className="whitespace-nowrap p-3 text-right tabular-nums text-charcoal/70">
                    {r.balance_before == null ? "—" : <>{money(r.balance_before)} → {money(r.balance_after)}</>}
                  </td>
                  <td className="p-3">{r.user?.name || "System"}</td>
                  <td className="p-3">
                    <p>{r.description || "—"}</p>
                    {r.sale_id && (
                      <Link
                        to={`/${accountCode}/v1/sales/orders`}
                        state={{highlightSaleId: r.sale_id}}
                        className="text-xs text-olive underline"
                      >
                        Order #{r.sale_id}
                      </Link>
                    )}
                    {isClose && diff !== 0 && <p className="text-xs font-medium text-coral">{diff > 0 ? "Over" : "Short"} by {money(Math.abs(diff))}</p>}
                    {r.meta && Object.keys(r.meta).length > 0 && (
                      <>
                        <button type="button" className="text-xs text-olive underline" aria-expanded={expanded === r.id} onClick={() => setExpanded(expanded === r.id ? null : r.id)}>
                          {expanded === r.id ? "Hide details" : "More details"}
                        </button>
                        {expanded === r.id && (
                          <dl className="mt-1 space-y-0.5 text-xs text-charcoal/60">
                            {Object.entries(r.meta).map(([k, v]) => <div key={k}><dt className="inline">{k.replaceAll("_", " ")}: </dt><dd className="inline">{String(v)}</dd></div>)}
                            {r.ip_address && <div>IP: {r.ip_address}</div>}
                          </dl>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {data && data.last_page > 1 && (
        <nav className="flex items-center justify-between text-sm" aria-label="Pagination">
          <p className="text-charcoal/60">Page {data.current_page} of {data.last_page} · {data.total} entries</p>
          <div className="flex gap-2">
            <button className="btn-secondary" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>Previous</button>
            <button className="btn-secondary" disabled={page >= data.last_page || loading} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </nav>
      )}
    </div>
  );
}
