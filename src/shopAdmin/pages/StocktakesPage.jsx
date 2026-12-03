import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import useInventoryBranch from "../hooks/useInventoryBranch";
import { useDialog } from "../../contexts/DialogContext";

const qty = (v) => Number(v).toLocaleString("en-US", { maximumFractionDigits: 4 });
const asInput = (v) => (v == null ? "" : String(Number(v)));
function stocktakeError(err, fallback, stocktakeId) {
  const validation = Object.values(err?.errors ?? {}).flat().find(Boolean);
  if (validation) return validation;
  if (Number(err?.status) >= 500) {
    return `The server could not finish this stock count action. No stock adjustments were applied. Your entered counts are still available; retry, and contact support with count #${stocktakeId} if it happens again.`;
  }
  return err?.message || fallback;
}
const diff = (counted, expected) =>
  counted === "" || counted == null ? null : Math.round((Number(counted) - Number(expected)) * 10000) / 10000;

function StocktakeDetail({ id, onBack }) {
  const { token } = useAuth();
  const { confirm } = useDialog();
  const { can } = usePermissions();
  const { t } = useTranslation();
  const [st, setSt] = useState(null);
  const [counts, setCounts] = useState({});
  const [search, setSearch] = useState("");
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const { stocktake } = await apiService.getStocktake(token, id);
      setSt(stocktake);
      setCounts(Object.fromEntries(stocktake.items.map((i) => [i.id, asInput(i.counted)])));
    } catch (err) { setError(err.message || "Could not load this count."); }
  }, [token, id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const open = st?.status === "counting";
  const editable = open && can("inventory.stocktakes.edit");
  const items = st?.items ?? [];
  const countedTotal = items.filter((i) => counts[i.id] !== "").length;
  const diffTotal = items.filter((i) => { const d = diff(counts[i.id], i.expected); return d !== null && d !== 0; }).length;

  const rows = useMemo(() => items.filter((i) => {
    const text = `${i.product} ${i.variant ?? ""} ${i.sku ?? ""}`.toLowerCase();
    const d = diff(counts[i.id], i.expected);
    return text.includes(search.toLowerCase()) && (!onlyDiff || (d !== null && d !== 0));
  }), [items, counts, search, onlyDiff]);

  async function saveCounts() {
    const changed = items
      .filter((i) => (counts[i.id] ?? "") !== asInput(i.counted))
      .map((i) => ({ id: i.id, counted_qty: counts[i.id] === "" ? null : counts[i.id] }));
    if (changed.length) await apiService.saveStocktakeCounts(token, id, changed);
  }

  async function run(action, message) {
    setBusy(true); setError(""); setNotice("");
    try { await action(); setNotice(message); await load(); }
    catch (err) { setError(stocktakeError(err, "Could not complete this stock count action.", id)); }
    finally { setBusy(false); }
  }

  const approve = async () => {
    if (!await confirm(`Apply ${diffTotal} stock adjustment(s) from ${countedTotal} counted item(s)? This can't be undone.`, { title: "Apply stock adjustments", danger: true, confirmLabel: "Approve count" })) return;
    run(async () => { await saveCounts(); await apiService.approveStocktake(token, id); }, "Count approved. Stock has been adjusted.");
  };
  const cancel = async () => {
    if (!await confirm("Cancel this count? Nothing will be adjusted.", { title: "Cancel stock count", danger: true, confirmLabel: "Cancel count" })) return;
    run(() => apiService.cancelStocktake(token, id), "Count cancelled.");
  };

  if (!st) return <p className="py-8 text-sm text-charcoal/50">{error || t('common.loading')}</p>;

  return (
    <div className="w-full space-y-5">
      <button type="button" className="text-sm text-charcoal/60 hover:text-charcoal" onClick={onBack}>← {t('inventory.stockCount')}</button>
      <header>
        <h1 className="font-display text-2xl font-semibold text-charcoal">{t('inventory.stockCount')} #{st.id}</h1>
        <p className="mt-1 text-sm text-charcoal/60">
          {st.location_type === "branch" ? t('inventory.branch') : t('inventory.warehouse')} · {st.location_name} · <span className="uppercase text-olive">{st.status}</span>
        </p>
        {open && <p className="mt-1 text-xs text-charcoal/55">Expected quantities are frozen at the moment the count started. Items left blank are not changed.</p>}
      </header>

      {error && <p role="alert" className="rounded-field bg-coral/10 p-3 text-sm text-coral">{error}</p>}
      {notice && <p role="status" className="rounded-field bg-softlime/30 p-3 text-sm text-olive-dark">{notice}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <input className="field-input max-w-xs" placeholder={t('common.search') + " " + t('products.productName') + " " + t('or') + " SKU…"} value={search} onChange={(e) => setSearch(e.target.value)} />
        <label className="flex items-center gap-2 text-sm text-charcoal/70">
          <input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} /> {t('inventory.difference')} only
        </label>
        <span className="text-sm text-charcoal/55">{countedTotal} {t('common.of')} {items.length} {t('inventory.counted')} · {diffTotal} {t('inventory.difference')}(s)</span>
        <div className="ml-auto flex gap-2">
          {editable && <button type="button" className="btn-secondary" disabled={busy} onClick={() => run(saveCounts, "Counts saved.")}>{t('common.save')} counts</button>}
          {open && can("inventory.stocktakes.approve") && <button type="button" className="btn-primary" disabled={busy || countedTotal === 0} onClick={approve}>{t('inventory.approve')} &amp; adjust stock</button>}
          {open && can("inventory.stocktakes.delete") && <button type="button" className="btn-secondary text-coral" disabled={busy} onClick={cancel}>{t('common.cancel')} count</button>}
        </div>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="border-b border-charcoal/10 text-charcoal/60">
              <th className="p-3 font-semibold">Product</th>
              <th className="p-3 text-right font-semibold">Expected</th>
              <th className="p-3 text-right font-semibold">Counted</th>
              <th className="p-3 text-right font-semibold">Difference</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-charcoal/5">
            {rows.map((i) => {
              const d = diff(counts[i.id], i.expected);
              return (
                <tr key={i.id}>
                  <td className="p-3">
                    <p className="font-medium text-charcoal">{i.product}{i.variant ? ` · ${i.variant}` : ""}</p>
                    <p className="text-xs text-charcoal/50">{i.sku || "no SKU"}{i.unit ? ` · counted in ${i.unit}` : ""}</p>
                  </td>
                  <td className="p-3 text-right tabular-nums text-charcoal/70">{qty(i.expected)}</td>
                  <td className="p-3 text-right">
                    {editable ? (
                      <input type="number" min="0" step={i.decimal_quantities ? "0.0001" : "1"} className="field-input ml-auto w-28 py-1 text-right"
                        value={counts[i.id] ?? ""} onChange={(e) => setCounts((c) => ({ ...c, [i.id]: e.target.value }))} />
                    ) : (
                      <span className="tabular-nums">{i.counted == null ? "—" : qty(i.counted)}</span>
                    )}
                  </td>
                  <td className={`p-3 text-right tabular-nums ${d > 0 ? "text-olive-dark" : d < 0 ? "text-coral" : "text-charcoal/50"}`}>
                    {d === null ? "—" : d > 0 ? `+${qty(d)}` : qty(d)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && <p className="p-5 text-sm text-charcoal/50">No items match.</p>}
      </div>
    </div>
  );
}

export default function StocktakesPage() {
  const { token, user } = useAuth();
  const { can } = usePermissions();
  const inventoryBranch = useInventoryBranch();
  const [rows, setRows] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [location, setLocation] = useState("");
  const [note, setNote] = useState("");
  const [includeZeroStock, setIncludeZeroStock] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const canWarehouses = user?.inventory_logistics_enabled === true && can("inventory.warehouses.view") && !inventoryBranch.isFixed;

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [list, wh] = await Promise.all([
        apiService.getStocktakes(token),
        canWarehouses ? apiService.getWarehouses(token) : Promise.resolve({ warehouses: [] }),
      ]);
      setRows(list?.data ?? []);
      setWarehouses((wh?.warehouses ?? []).filter((w) => w.is_active));
    } catch (err) { setError(err.message || "Could not load stock counts."); }
    finally { setLoading(false); }
  }, [token, canWarehouses]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const locations = useMemo(() => [
    ...inventoryBranch.branches.map((b) => ({ value: `branch:${b.id}`, label: `Branch · ${b.name}` })),
    ...warehouses.map((w) => ({ value: `warehouse:${w.id}`, label: `Warehouse · ${w.name}` })),
  ], [inventoryBranch.branches, warehouses]);

  async function start(event) {
    event.preventDefault();
    const [type, id] = location.split(":");
    setSaving(true); setError("");
    try {
      const res = await apiService.createStocktake(token, {
        location_type: type,
        location_id: Number(id),
        note: note.trim() || undefined,
        include_zero_stock: includeZeroStock ? 1 : undefined,
      });
      setLocation(""); setNote(""); setIncludeZeroStock(false);
      setSelectedId(res.stocktake.id);
    } catch (err) { setError(err.message || "Could not start the count."); }
    finally { setSaving(false); }
  }

  if (selectedId) {
    return <StocktakeDetail id={selectedId} onBack={() => { setSelectedId(null); load(); }} />;
  }

  return (
    <div className="w-full space-y-5">
      <header>
        <h1 className="font-display text-2xl font-semibold text-charcoal">Stock counts</h1>
        <p className="mt-1 text-sm text-charcoal/60">Count what is on the shelf, review the differences, then approve to correct your stock.</p>
      </header>

      {error && <p role="alert" className="rounded-field bg-coral/10 p-3 text-sm text-coral">{error}</p>}

      {can("inventory.stocktakes.create") && (
        <form onSubmit={start} className="card space-y-3 p-5">
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <select className="field-input" required value={location} onChange={(e) => setLocation(e.target.value)}>
              <option value="">Choose location to count</option>
              {locations.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
            <input className="field-input" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
            <button className="btn-primary" disabled={saving || !location}>{saving ? "Starting…" : "Start count"}</button>
          </div>
          <label className="flex items-center gap-2 text-sm text-charcoal/70">
            <input type="checkbox" checked={includeZeroStock} onChange={(e) => setIncludeZeroStock(e.target.checked)} />
            Include products with zero stock (creates a larger list)
          </label>
        </form>
      )}

      {loading ? <p className="py-8 text-sm text-charcoal/50">Loading…</p> : (
        <div className="space-y-3">
          {rows.map((s) => (
            <article key={s.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <strong>Count #{s.id}</strong>
                <p className="text-sm text-charcoal/60">{s.location_name} · {s.counted_count}/{s.items_count} counted</p>
                <p className="text-xs uppercase text-olive">{s.status} · {new Date(s.created_at).toLocaleDateString()}</p>
              </div>
              <button type="button" className="btn-secondary" onClick={() => setSelectedId(s.id)}>{s.status === "counting" ? "Continue" : "View"}</button>
            </article>
          ))}
          {rows.length === 0 && <p className="card p-5 text-sm text-charcoal/50">No stock counts yet.</p>}
        </div>
      )}
    </div>
  );
}
