import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { linePrice, money, stockOf, toItem } from "./bundleUtils";

/** Shared bundle items editor, used by CreateBundlePage and ProductBundlesPage. */
export default function BundleBuilder({ items, setItems, decimals, excludeId = null, branchId = null }) {
  const { token } = useAuth();
  const [query,   setQuery]   = useState("");
  const [results, setResults] = useState([]);
  const [error,   setError]   = useState(null);
  const timer = useRef(null);

  function search(term) {
    setQuery(term);
    clearTimeout(timer.current);
    if (!term.trim()) return setResults([]);
    timer.current = setTimeout(async () => {
      try {
        const data = await apiService.getProducts(token, {
          search: term, per_page: 6, status: "active", exclude_bundles: 1, branch_id: branchId,
        });
        setResults((data.products?.data ?? [])
          .filter((p) => p.id !== excludeId)
          .filter((p) => p.product_type !== "bundle"));
      } catch (e) { setError(e.message); }
    }, 300);
  }

  async function pick(p) {
    setError(null);
    try {
      const full = (await apiService.getProduct(token, p.id, branchId ? { branch_id: branchId } : {})).product;
      const variants = full.stock_mode === "from_variants"
        ? (await apiService.getVariants(token, p.id, branchId)).filter((v) => v.status === "active")
        : null;
      setItems((list) => [...list, toItem(full, variants)]);
      setQuery(""); setResults([]);
    } catch (e) { setError(e.message); }
  }

  const patch = (i, changes) =>
    setItems((list) => list.map((it, idx) => (idx === i ? { ...it, ...changes } : it)));

  return (
    <div>
      {error && <p className="mb-2 text-sm text-coral">{error}</p>}

      <div className="space-y-3">
        {items.map((it, i) => (
          <div key={i} className="flex flex-wrap items-end gap-3 rounded-field border border-charcoal/10 px-4 py-3">
            <div className="min-w-[10rem] flex-1">
              <div className="text-sm font-medium text-charcoal">{it.component.name}</div>
              {linePrice(it) != null && (
                <div className="text-xs text-charcoal/50">{money(linePrice(it))} each</div>
              )}
            </div>

            {it.variants && (
              <div>
                <label className="field-label text-xs">Variant</label>
                <select
                  className="field-input py-1.5 text-sm"
                  value={it.variantId}
                  onChange={(e) => patch(i, { variantId: e.target.value })}
                >
                  <option value="">Choose…</option>
                  {it.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.display_label} ({Number(v.current_stock ?? 0)} in stock)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="field-label text-xs">Unit</label>
              <select
                className="field-input py-1.5 text-sm"
                value={it.unitId}
                onChange={(e) => patch(i, { unitId: Number(e.target.value) })}
              >
                {it.units.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
              </select>
            </div>

            <div className="w-24">
              <label className="field-label text-xs">Qty</label>
              <input
                type="number"
                min={decimals ? "0.0001" : "1"}
                step={decimals ? "0.0001" : "1"}
                className="field-input py-1.5 text-sm"
                value={it.quantity}
                onChange={(e) => patch(i, { quantity: e.target.value })}
              />
              <p className="mt-1 text-xs text-charcoal/50">{stockOf(it)} in stock</p>
            </div>

            <button
              type="button"
              aria-label={`Remove ${it.component.name}`}
              className="rounded p-2 text-coral hover:bg-coral/5"
              onClick={() => setItems((list) => list.filter((_, idx) => idx !== i))}
            >
              <Trash2 size={16} />
            </button>
          </div>
        ))}
        {items.length === 0 && (
          <div className="py-6 text-center text-sm text-charcoal/50">No products added yet</div>
        )}
      </div>

      <div className="relative mt-4">
        <input
          className="field-input"
          placeholder="Search products to add..."
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        {results.length > 0 && (
          <div className="absolute z-10 mt-1 w-full overflow-hidden rounded-field border border-charcoal/10 bg-ivory shadow-lg">
            {results.map((p) => (
              <button
                key={p.id}
                type="button"
                className="flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-warmcream"
                onClick={() => pick(p)}
              >
                <span>{p.name}</span>
                {p.stock_mode === "from_variants" && (
                  <span className="text-xs text-charcoal/50">has variants</span>
                )}
              </button>
            ))}
          </div>
        )}
        {query.trim() && results.length === 0 && (
          <div className="absolute z-10 mt-1 w-full rounded-field border border-charcoal/10 bg-ivory px-4 py-3 text-sm text-charcoal/60 shadow-lg">
            No matching products found.
          </div>
        )}
      </div>
    </div>
  );
}
