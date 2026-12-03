import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { Layers3 } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import BundleBuilder from "../components/BundleBuilder";
import { itemsError, money, serializeItems, toItem, totals } from "../components/bundleUtils";
import BranchStockSelector from "../components/BranchStockSelector";
import useInventoryBranch from "../hooks/useInventoryBranch";
import { useDialog } from "../../contexts/DialogContext";

export default function ProductBundlesPage() {
  const { confirm } = useDialog();
  const { id }     = useParams();
  const { token }  = useAuth();
  const { can }    = usePermissions();
  const navigate   = useNavigate();
  const { pathname } = useLocation();
  const accountCode = pathname.split('/')[1];
  const inventoryBranch = useInventoryBranch();
  const { branchId } = inventoryBranch;

  const [product,       setProduct]       = useState(null);
  const [exists,        setExists]        = useState(false);
  const [price,         setPrice]         = useState("");
  const [items,         setItems]         = useState([]);
  const [available,     setAvailable]     = useState(null);
  const [serverWarning, setServerWarning] = useState(false);
  const [loading,       setLoading]       = useState(true);
  const [saving,        setSaving]        = useState(false);
  const [error,         setError]         = useState(null);
  const [saved,         setSaved]         = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, b] = await Promise.all([
        apiService.getProduct(token, id, branchId ? { branch_id: branchId } : {}),
        apiService.getProductBundles(token, id, branchId),
      ]);
      setProduct(p.product);
      if (b.bundle) {
        setExists(true);
        setPrice(b.bundle.bundle_price ?? "");
        setItems(
          b.bundle.items.map((it) =>
            toItem(
              it.component,
              it.component.variants?.filter((v) => v.status === "active"),
              {
                unitId:    it.unit_id,
                variantId: it.component_variant_id ?? "",
                quantity:  Number(it.quantity),
              }
            )
          )
        );
        setAvailable(b.available_stock);
        setServerWarning(!!b.summary?.below_cost);
      } else {
        setExists(false);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [token, id, branchId]);

  useEffect(() => {
    // Initial data load is asynchronous; state updates happen after the API responds.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const decimals = !!product?.blueprint?.capabilities?.decimal_quantities;
  const t        = useMemo(() => totals(items, price), [items, price]);
  const canEdit = exists
    ? can("products.bundles.edit")
    : can("products.bundles.create");
  const canDelete = can("products.bundles.delete");

  async function save() {
    setError(null); setSaved(false);
    if (price === "" || Number(price) < 0) return setError("Selling price is required.");
    const problem = itemsError(items, decimals);
    if (problem) return setError(problem);

    setSaving(true);
    try {
      const body = { bundle_price: Number(price), items: serializeItems(items) };
      await (exists
        ? apiService.updateBundle(token, id, body, branchId)
        : apiService.createBundle(token, id, body, branchId));
      setSaved(true);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!await confirm("Remove this bundle and archive its product? You can restore the product later.", { title: "Remove bundle", danger: true, confirmLabel: "Remove bundle" })) return;
    try {
      await apiService.deleteBundle(token, id);
      navigate(`/${accountCode}/v1/products`);
    } catch (e) {
      setError(e.message);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl py-16 text-center text-charcoal/50">
        Loading bundle…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-charcoal">
          <Layers3 size={24} className="text-olive-dark" /> Manage Bundle
        </h1>
        <button type="button" className="btn-secondary" onClick={() => navigate(`/${accountCode}/v1/bundles`)}>
          Back to Bundles
        </button>
      </div>

      {error && (
        <div className="mt-4 rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {error}
        </div>
      )}
      {saved && (
        <div className="mt-4 rounded-field border border-olive/30 bg-softlime/20 px-4 py-3 text-sm text-charcoal">
          Bundle saved.
        </div>
      )}

      <div className="mt-4">
        <BranchStockSelector inventoryBranch={inventoryBranch} allowAll label="Availability" />
      </div>

      <div className="card mt-4 hover:shadow-none">
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <div className="field-label">Bundle</div>
            <div className="text-charcoal">{product?.name ?? "—"}</div>
          </div>
          <div>
            <div className="field-label">SKU</div>
            <div className="text-charcoal">{product?.sku ?? "—"}</div>
          </div>
          {exists && (
            <div>
              <div className="field-label">Can be made {branchId ? `at ${inventoryBranch.branchName || "this branch"}` : "across branches"}</div>
              <div className="text-charcoal">{Number(available ?? 0).toLocaleString()}</div>
            </div>
          )}
        </div>
        <div className="mt-4">
          <label className="field-label">Selling Price</label>
          <input
            type="number"
            min="0"
            className="field-input max-w-xs"
            value={price}
            disabled={!canEdit}
            onChange={(e) => setPrice(e.target.value)}
          />
        </div>
      </div>

      <div className="card mt-4 hover:shadow-none">
        <h3 className="font-display text-lg font-semibold text-charcoal">Products in this bundle</h3>
        <div className="mt-4">
          {canEdit ? (
            <BundleBuilder
              items={items}
              setItems={setItems}
              decimals={decimals}
              excludeId={Number(id)}
              branchId={branchId}
            />
          ) : (
            <p className="text-sm text-charcoal/60">
              You don't have permission to edit this bundle.
            </p>
          )}
        </div>

        {items.length > 0 && (
          <dl className="mt-4 space-y-1 border-t border-charcoal/10 pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-charcoal/60">Normal total</dt>
              <dd>{t.complete ? money(t.normal) : "—"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-charcoal/60">Customer saves</dt>
              <dd>{t.complete ? money(t.savings) : "—"}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-charcoal/60">Cost of components</dt>
              <dd>{t.complete ? money(t.cost) : "Some costs are missing"}</dd>
            </div>
          </dl>
        )}
        {(t.belowCost || serverWarning) && (
          <p className="mt-2 text-sm text-coral">
            This price is below the cost of the components.
          </p>
        )}
      </div>

      {(canEdit || (exists && canDelete)) && (
        <div className="mt-4 flex gap-3">
          {canEdit && <button
              type="button"
              className="btn-primary flex-1"
              onClick={save}
              disabled={saving}
            >
              {saving ? "Saving…" : "Save Bundle"}
            </button>}
          {exists && canDelete && <button type="button" className="btn-secondary text-coral" onClick={remove}>
            Remove bundle and product
          </button>}
        </div>
      )}
    </div>
  );
}
