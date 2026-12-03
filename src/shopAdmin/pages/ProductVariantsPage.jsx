import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, Link, useLocation } from "react-router-dom";
import { Plus, Pencil, Trash2, X } from "lucide-react";
import apiService, { API_BASE_URL } from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import VariantGrid from "../components/VariantGrid";
import BranchStockSelector from "../components/BranchStockSelector";
import useInventoryBranch from "../hooks/useInventoryBranch";
import { useDialog } from "../../contexts/DialogContext";

const STORAGE_BASE = API_BASE_URL.replace(/\/api\/?$/, "") + "/storage/";

function imageUrl(path) {
  if (!path) return null;
  return path.startsWith("http") ? path : STORAGE_BASE + path;
}

function money(n) {
  return n == null ? "—" : `${Number(n).toLocaleString("en-US")} MMK`;
}

const emptyForm = { attrs: {}, selling_price: "", purchase_price: "", image: null };

export default function ProductVariantsPage({ embeddedProduct = null, embedded = false }) {
  const { confirm } = useDialog();
  const { id } = useParams();
  const { token } = useAuth();
  const { can } = usePermissions();
  const inventoryBranch = useInventoryBranch();
  const { branchId } = inventoryBranch;
  const { pathname } = useLocation();
  const accountCode = pathname.split('/')[1];
  const hasEmbeddedProduct = Boolean(embeddedProduct);
  const [product, setProduct] = useState(embeddedProduct);
  const [variants, setVariants] = useState([]);
  const [axesInfo, setAxesInfo] = useState(null); // null while loading
  const [loading, setLoading] = useState(!hasEmbeddedProduct);
  const [error, setError] = useState(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef(null);

  const [showGrid, setShowGrid] = useState(false);
  const [gridRows, setGridRows] = useState([]);
  const [assign, setAssign] = useState({ variantId: "", quantity: "" });
  const [previewVariant, setPreviewVariant] = useState(null);

  const axes = axesInfo?.axes ?? [];
  const perVariantPrice = !!axesInfo?.price_per_variant;
  const decimals = !!product?.blueprint?.capabilities?.decimal_quantities;
  const blocked = !!axesInfo && !axesInfo.can_have_variants;
  const noAxes = !!axesInfo && axesInfo.can_have_variants && axes.length === 0;
  const canAdd = !!axesInfo && !blocked && !noAxes;
  const canCreate = canAdd && can("products.variants.create");
  const canEdit = can("products.variants.edit");
  const canDelete = can("products.variants.delete");
  const canSaveForm = editingId ? canEdit : canCreate;
  const unassigned = Number(axesInfo?.unassigned_stock ?? 0);
  const editingSku = variants.find((v) => v.id === editingId)?.sku;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [variantData, axesData, productData] = await Promise.all([
        apiService.getVariants(token, id, branchId),
        apiService.getVariantAxes(token, id, branchId),
        hasEmbeddedProduct ? null : apiService.getProduct(token, id, branchId ? { branch_id: branchId } : {}),
      ]);
      if (productData) setProduct(productData.product);
      setAxesInfo(axesData);
      setVariants(variantData);
      setPreviewVariant((prev) => prev ?? variantData[0] ?? null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token, id, hasEmbeddedProduct, branchId]);

  useEffect(() => {
    // Load server data asynchronously when the product context changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  function openAddForm() {
    setEditingId(null);
    setForm(emptyForm);
    setShowGrid(false);
    setShowForm(true);
  }

  function openEditForm(variant) {
    setEditingId(variant.id);
    setForm({
      attrs: { ...(variant.attributes ?? {}) },
      selling_price: variant.selling_price ?? "",
      purchase_price: variant.purchase_price ?? "",
      image: null,
    });
    setShowGrid(false);
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function submitForm(e) {
    e.preventDefault();
    setError(null);

    // Only current axes are sent: the backend rejects unknown option keys.
    const axisKeys = axes.map((a) => a.key);
    const attrs = Object.fromEntries(
      Object.entries(form.attrs)
        .filter(([k]) => axisKeys.includes(k))
        .map(([k, v]) => [k, String(v ?? "").trim()])
        .filter(([, v]) => v)
    );
    const missing = axes.filter((a) => a.required && !attrs[a.key]);
    if (missing.length) {
      return setError(`${missing.map((a) => a.label).join(", ")} ${missing.length > 1 ? "are" : "is"} required.`);
    }
    if (!Object.keys(attrs).length) return setError("Fill in at least one option.");

    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(attrs).forEach(([k, v]) => fd.append(`attributes[${k}]`, v));
      if (perVariantPrice && form.selling_price !== "") fd.append("selling_price", form.selling_price);
      if (form.purchase_price !== "") fd.append("purchase_price", form.purchase_price);
      if (form.image) fd.append("image", form.image);
      if (branchId) fd.append("branch_id", branchId);

      if (editingId) {
        await apiService.updateVariant(token, id, editingId, fd);
      } else {
        await apiService.addVariant(token, id, fd);
      }
      closeForm();
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function addGridVariants() {
    setError(null);
    setSaving(true);
    try {
      await apiService.bulkAddVariants(token, id, { variants: gridRows, skip_existing: true, branch_id: branchId });
      setShowGrid(false);
      setGridRows([]);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function assignStock() {
    setError(null);
    if (!assign.variantId || assign.quantity === "") return setError("Choose a variant and a quantity.");
    try {
      if (!branchId) return setError("Choose a branch before assigning stock to a variant.");
      await apiService.assignVariantStock(token, id, assign.variantId, assign.quantity, branchId);
      setAssign({ variantId: "", quantity: "" });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function removeVariant(variant) {
    if (!await confirm(`Delete variant "${variant.display_label}"? This can't be undone.`, { title: "Delete variant", danger: true, confirmLabel: "Delete variant" })) return;
    try {
      await apiService.deleteVariant(token, id, variant.id);
      if (previewVariant?.id === variant.id) setPreviewVariant(null);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <div className="py-16 text-center text-charcoal/50">Loading…</div>;

  return (
    <div>
      {!embedded && (
        <nav className="text-sm text-charcoal/60">
          <Link to={`/${accountCode}/v1/products`} className="hover:text-charcoal">Products</Link>
          <span className="mx-2 text-charcoal/30">/</span>
          <span className="text-charcoal">Variants</span>
        </nav>
      )}

      {error && (
        <div className="mt-4 rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {error}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded-field border border-charcoal/10 bg-ivory">
            {previewVariant?.image_path || product?.image_path ? (
              <img
                src={imageUrl(previewVariant?.image_path || product?.image_path)}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-xs text-charcoal/30">No image</span>
            )}
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold text-charcoal">{product?.name}</h1>
            <p className="text-sm text-charcoal/50">Category: {product?.category?.name ?? "—"}</p>
          </div>
        </div>
        {canCreate && (
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={() => { setShowGrid((s) => !s); setShowForm(false); }}>
              Add many
            </button>
            <button type="button" className="btn-primary" onClick={openAddForm}>
              <Plus size={16} /> Add Variant
            </button>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <BranchStockSelector inventoryBranch={inventoryBranch} allowAll label="Stock" />
        {!branchId && !inventoryBranch.isFixed && <span className="text-xs text-charcoal/55">Combined stock is shown until a branch is selected.</span>}
      </div>

      {blocked && (
        <div className="card mt-4 text-sm text-charcoal/70 hover:shadow-none">
          This product type doesn't allow variants, or this product is a bundle.
        </div>
      )}
      {noAxes && (
        <div className="card mt-4 text-sm text-charcoal/70 hover:shadow-none">
          No variant options are set up yet. Edit the product type and tick <strong>Variant axis</strong> on a field
          (like Color or Size).{" "}
          {product?.blueprint_id && (
            <Link className="font-semibold text-olive-dark" to={`/${accountCode}/v1/blueprints/${product.blueprint_id}/edit`}>
              Edit product type
            </Link>
          )}
        </div>
      )}

      {unassigned > 0 && variants.length > 0 && (
        <div className="mt-4 rounded-field border border-amber-300 bg-amber-100/60 px-4 py-3 text-sm text-charcoal">
          <p className="font-medium">{unassigned.toLocaleString()} in stock isn't assigned to a variant yet.</p>
          {canEdit && (
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <select className="field-input w-48" value={assign.variantId}
              onChange={(e) => setAssign((a) => ({ ...a, variantId: e.target.value }))}>
              <option value="">Choose variant</option>
              {variants.map((v) => <option key={v.id} value={v.id}>{v.display_label}</option>)}
            </select>
            <input type="number" min="0" step={decimals ? "0.0001" : "1"} className="field-input w-28"
              placeholder="Qty" value={assign.quantity}
              onChange={(e) => setAssign((a) => ({ ...a, quantity: e.target.value }))} />
            <button type="button" className="btn-secondary" onClick={assignStock} disabled={!branchId}>Assign</button>
          </div>
          )}
        </div>
      )}

      {showForm && canSaveForm && (
        <form className="card mt-4 hover:shadow-none" onSubmit={submitForm}>
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-charcoal">
              {editingId ? "Edit Variant" : "New Variant"}
            </h3>
            <button type="button" onClick={closeForm} className="text-charcoal/40 hover:text-charcoal">
              <X size={18} />
            </button>
          </div>

          <div className="mt-3 grid gap-4 md:grid-cols-3">
            {axes.map((a) => {
              const opts = (a.options ?? []).map((o) => (typeof o === "string" ? o : o.label ?? o.value));
              const val = form.attrs[a.key] ?? "";
              const setVal = (v) => setForm((f) => ({ ...f, attrs: { ...f.attrs, [a.key]: v } }));
              return (
                <div key={a.key}>
                  <label className="field-label">{a.label}{a.required && <span className="text-coral"> *</span>}</label>
                  {a.strict && opts.length ? (
                    <select className="field-input" value={val} onChange={(e) => setVal(e.target.value)}>
                      <option value="">Select {a.label}</option>
                      {val && !opts.includes(val) && <option>{val}</option>}
                      {opts.map((o) => <option key={o}>{o}</option>)}
                    </select>
                  ) : (
                    <>
                      <input className="field-input" list={`axis-${a.key}`} value={val}
                        onChange={(e) => setVal(e.target.value)} />
                      {opts.length > 0 && (
                        <datalist id={`axis-${a.key}`}>{opts.map((o) => <option key={o} value={o} />)}</datalist>
                      )}
                    </>
                  )}
                </div>
              );
            })}
            {perVariantPrice && (
              <div>
                <label className="field-label">Price</label>
                <input type="number" step="0.01" className="field-input" value={form.selling_price}
                  onChange={(e) => setForm((f) => ({ ...f, selling_price: e.target.value }))} />
              </div>
            )}
            <div>
              <label className="field-label">Purchase Price</label>
              <input type="number" step="0.01" className="field-input" value={form.purchase_price}
                onChange={(e) => setForm((f) => ({ ...f, purchase_price: e.target.value }))} />
            </div>
            <div className="md:col-span-3">
              <label className="field-label">Image</label>
              <input ref={fileInputRef} type="file" accept="image/*" className="field-input"
                onChange={(e) => setForm((f) => ({ ...f, image: e.target.files?.[0] ?? null }))} />
            </div>
          </div>

          <p className="mt-3 text-xs text-charcoal/50">
            {editingId ? `SKU: ${editingSku ?? "—"}. ` : "SKU and barcode are generated automatically. "}
            {!perVariantPrice && "This variant uses the product's price."}
          </p>

          <button type="submit" className="btn-primary mt-4" disabled={saving}>
            {saving ? "Saving…" : editingId ? "Save Changes" : "Add Variant"}
          </button>
        </form>
      )}

      {showGrid && canCreate && (
        <div className="card mt-4 hover:shadow-none">
          <h3 className="font-display text-lg font-semibold text-charcoal">Add many variants</h3>
          <p className="mt-1 text-sm text-charcoal/60">Type values and press Enter. Every combination becomes a variant.</p>
          <div className="mt-3">
            <VariantGrid axes={axes} perVariantPrice={perVariantPrice} decimals={decimals}
              onChange={(rows) => setGridRows(rows)} />
          </div>
          <button type="button" className="btn-primary mt-4" disabled={saving || gridRows.length === 0} onClick={addGridVariants}>
            {saving ? "Adding…" : `Add ${gridRows.length} variant${gridRows.length === 1 ? "" : "s"}`}
          </button>
        </div>
      )}

      <div className="card mt-5 overflow-hidden p-0 hover:shadow-none">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-charcoal/10 text-charcoal/50">
              <th className="px-5 py-3 font-medium">Image</th>
              <th className="px-5 py-3 font-medium">Variant</th>
              <th className="px-5 py-3 font-medium">Price</th>
              <th className="px-5 py-3 font-medium">{branchId ? `${inventoryBranch.branchName || "Branch"} stock` : "Combined stock"}</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {variants.map((v) => (
              <tr key={v.id}
                className="cursor-pointer border-b border-charcoal/5 last:border-0 hover:bg-warmcream/60"
                onClick={() => setPreviewVariant(v)}>
                <td className="px-5 py-3">
                  <div className="h-10 w-10 overflow-hidden rounded-field border border-charcoal/10 bg-ivory">
                    {v.image_path && <img src={imageUrl(v.image_path)} alt="" className="h-full w-full object-cover" />}
                  </div>
                </td>
                <td className="px-5 py-3 font-medium text-charcoal">{v.display_label}</td>
                <td className="px-5 py-3 text-charcoal/80">
                  {v.selling_price != null ? money(v.selling_price) : "Product price"}
                </td>
                <td className="px-5 py-3 text-charcoal/80">{Number(v.current_stock ?? 0).toLocaleString()}</td>
                <td className="px-5 py-3">
                  <span className={v.status === "active" ? "badge-active" : "badge-inactive"}>
                    {v.status === "active" ? "Active" : v.status}
                  </span>
                </td>
                <td className="px-5 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                  <div className="flex justify-end gap-1">
                    {canEdit && <button type="button"
                      className="rounded-field p-1.5 text-charcoal/40 hover:bg-charcoal/5 hover:text-charcoal"
                      onClick={() => openEditForm(v)}>
                      <Pencil size={15} />
                    </button>}
                    {canDelete && <button type="button"
                      className="rounded-field p-1.5 text-charcoal/40 hover:bg-coral/10 hover:text-coral"
                      onClick={() => removeVariant(v)}>
                      <Trash2 size={15} />
                    </button>}
                  </div>
                </td>
              </tr>
            ))}
            {variants.length === 0 && (
              <tr><td colSpan={6} className="px-5 py-10 text-center text-charcoal/40">No variants yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
