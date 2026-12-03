import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams, useLocation } from "react-router-dom";
import { Archive, Layers, MoreVertical, Package, Pencil, Plus, Minus, QrCode, X } from "lucide-react";
import apiService, { API_BASE_URL } from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import ShoppilotLoader from "../../components/ShoppilotLoader";
import ProductVariantsPage from "./ProductVariantsPage";
import BranchStockSelector from "../components/BranchStockSelector";
import useInventoryBranch from "../hooks/useInventoryBranch";

const STORAGE_BASE = `${API_BASE_URL.replace(/\/api\/?$/, "")}/storage/`;

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "pricing", label: "Pricing" },
  { id: "units", label: "Units & conversion" },
  { id: "variants", label: "Variants" },
  { id: "inventory", label: "Inventory" },
  { id: "activity", label: "Activity" },
];

const REASONS = [
  ["count_correction", "Stock count correction"],
  ["damage", "Damaged"],
  ["expired", "Expired"],
  ["lost", "Lost / shrinkage"],
  ["theft", "Theft"],
  ["opening_balance", "Opening balance"],
  ["other", "Other"],
];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
const money = (n) => (n == null ? "—" : `${Number(n).toLocaleString("en-US")} MMK`);
const qty = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 4 });
const titleCase = (s) => String(s).replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

function pricingModeLabel(mode) {
  if (!mode) return "—";
  if (mode === "fixed") return "Fixed price";
  return titleCase(mode);
}

function stockStatus(stock, minStock) {
  if (stock <= 0) return { label: "Out of stock", className: "bg-coral/15 text-coral" };
  if (minStock != null && stock <= minStock) return { label: "Low stock", className: "bg-amber-500/15 text-amber-800" };
  return { label: "In stock", className: "bg-softlime/50 text-charcoal" };
}

function normalize(p) {
  const units = (p.units ?? []).map((u) => ({
    id: u.id,
    name: u.unit?.name ?? "—",
    symbol: u.unit?.symbol ?? "",
    conversion: Number(u.conversion_factor ?? 1),
    isBase: Boolean(u.is_base),
    isSellable: u.is_sellable !== false,
    isPurchasable: Boolean(u.is_purchasable),
    unitId: u.unit_id ?? u.unit?.id,
  }));

  const base = p.base_unit ?? p.units?.find((u) => u.is_base) ?? null;
  const sellingPrice = base?.selling_price != null ? Number(base.selling_price) : null;
  const costRaw = p.cost_price ?? base?.purchase_price;
  const costPrice = costRaw != null ? Number(costRaw) : null;

  const margin =
    sellingPrice && costPrice != null
      ? Math.round(((sellingPrice - costPrice) / sellingPrice) * 1000) / 10
      : null;

  const barcodes = p.barcodes ?? [];
  const barcode = (barcodes.find((b) => b.is_primary) ?? barcodes[0])?.barcode ?? null;

  return {
    id: p.id,
    name: p.name,
    status: p.status ?? "active",
    sku: p.sku ?? "—",
    barcode,
    category: p.category?.name ?? "—",
    brand: p.brand?.name ?? "—",
    image: p.image_url ?? (p.image_path ? STORAGE_BASE + p.image_path : null),
    costPrice,
    sellingPrice,
    margin,
    minMarginType: p.min_margin_type ?? "percentage",
    minMarginValue: p.min_margin_value ?? p.min_margin_percent ?? "",
    pricingMode: p.pricing_mode,
    stock: Number(p.available_stock ?? 0),
    inventoryBranchId: p.inventory_branch_id ?? null,
    minStock: p.min_stock != null ? Number(p.min_stock) : null,
    stockUnit: base?.unit?.symbol ?? base?.unit?.name ?? "",
    baseUnitId: base?.id ?? null,
    isBundle: p.product_type === "bundle",
    isVariant: p.product_type === "variant",
    allowsVariants: Boolean(p.blueprint?.capabilities?.variants),
    units,
    blueprint: p.blueprint,
    blueprintVersion: p.blueprint_version,
    stockMode: p.stock_mode,
    customFields: p.custom_fields,
  };
}

function useClickOutside(ref, handler) {
  useEffect(() => {
    const listener = (e) => {
      if (ref.current && !ref.current.contains(e.target)) handler();
    };
    document.addEventListener("mousedown", listener);
    return () => document.removeEventListener("mousedown", listener);
  }, [ref, handler]);
}

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */
function StatusBadge({ status }) {
  if (status === "active") return <span className="badge-active">Active</span>;
  if (status === "inactive") return <span className="badge-inactive">Inactive</span>;
  return <span className="badge-neutral capitalize">{status}</span>;
}

function InfoRow({ label, children }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <dt className="text-sm text-charcoal/60">{label}</dt>
      <dd className="text-right text-sm font-medium text-charcoal">{children}</dd>
    </div>
  );
}

function Stat({ label, value, children }) {
  return (
    <div className="card p-4 hover:shadow-none">
      <p className="text-xs font-medium uppercase tracking-wide text-charcoal/50">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-charcoal">{value}</p>
      {children}
    </div>
  );
}

function Alert({ children, onDismiss }) {
  return (
    <div role="alert" className="flex items-start justify-between gap-3 rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
      <span>{children}</span>
      {onDismiss && <button type="button" aria-label="Dismiss" className="shrink-0 opacity-70 hover:opacity-100" onClick={onDismiss}><X size={16} /></button>}
    </div>
  );
}

function MoreMenu({ product, accountCode, canDelete, onArchive }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useClickOutside(ref, close);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label="More actions" aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen((o) => !o)} className="btn-secondary px-2.5">
        <MoreVertical size={18} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-20 mt-1 w-44 overflow-hidden rounded-field border border-charcoal/10 bg-ivory py-1 shadow-lg">
          <Link role="menuitem" to={`/${accountCode}/v1/products/${product.id}/label`} onClick={close}
            className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-charcoal hover:bg-warmcream">
            <QrCode size={15} className="text-charcoal/60" /> Print label
          </Link>
          {canDelete && (
            <button role="menuitem" type="button" onClick={() => { close(); onArchive(); }}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-coral hover:bg-coral/5">
              <Archive size={15} /> Archive
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function ArchiveDialog({ product, busy, onCancel, onConfirm }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape" && !busy) onCancel(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);
  return (
    <>
      <div className="fixed inset-0 z-30 bg-charcoal/40" onClick={busy ? undefined : onCancel} />
      <div role="alertdialog" aria-modal="true" aria-labelledby="archive-title"
        className="fixed left-1/2 top-1/2 z-40 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-card border border-charcoal/10 bg-ivory p-6 shadow-2xl">
        <h2 id="archive-title" className="font-display text-lg font-semibold text-charcoal">Archive this product?</h2>
        <p className="mt-2 text-sm text-charcoal/70">
          <span className="font-semibold text-charcoal">{product.name}</span> will be hidden from your catalog and the POS. Sales history stays intact, and you can restore it later from the Products list.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={onCancel} disabled={busy}>Keep product</button>
          <button type="button" className="btn-danger" onClick={onConfirm} disabled={busy} autoFocus>{busy ? "Archiving…" : "Archive product"}</button>
        </div>
      </div>
    </>
  );
}

function OverviewTab({ product, onGoToInventory, inventoryActionLabel, onOpenTab }) {
  const st = stockStatus(product.stock, product.minStock);

  return (
    <div className="space-y-5">
      {/* At-a-glance */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Selling price" value={money(product.sellingPrice)} />
        <Stat label="Cost price" value={money(product.costPrice)} />
        <Stat label="Margin" value={product.margin == null ? "—" : `${product.margin}%`} />
        <Stat label={product.isBundle ? "Available bundles" : "Stock"} value={`${qty(product.stock)} ${product.stockUnit}`}>
          <span className={`badge mt-2 ${st.className}`}>{st.label}</span>
        </Stat>
      </div>

      {product.blueprint && (
        <section className="card bg-softlime/5 hover:shadow-none">
          <h3 className="font-display text-lg font-semibold text-charcoal">Product type</h3>
          <dl className="mt-2 divide-y divide-charcoal/5">
            <InfoRow label="Name">{product.blueprint.name}</InfoRow>
            <InfoRow label="Version">{product.blueprintVersion || "—"}</InfoRow>
            <InfoRow label="Stock mode">
              <span className="rounded-full bg-olive/10 px-2.5 py-1 text-xs font-medium text-olive-dark">{product.stockMode || "own"}</span>
            </InfoRow>
          </dl>
          {product.customFields && Object.keys(product.customFields).length > 0 && (
            <div className="mt-4">
              <h4 className="mb-2 text-sm font-medium text-charcoal">Custom fields</h4>
              <div className="grid gap-2 md:grid-cols-2">
                {Object.entries(product.customFields).map(([key, value]) => (
                  <div key={key} className="rounded-lg bg-warmcream/30 p-2">
                    <p className="text-xs text-charcoal/50">{key}</p>
                    <p className="text-sm font-medium text-charcoal">{String(value)}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <section className="card hover:shadow-none">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-charcoal">Pricing</h3>
            <button type="button" className="text-sm font-medium text-olive-dark hover:underline" onClick={() => onOpenTab("pricing")}>Details</button>
          </div>
          <dl className="mt-2 divide-y divide-charcoal/5">
            <InfoRow label="Pricing mode">
              {product.pricingMode
                ? <span className="rounded-full bg-olive/10 px-2.5 py-1 text-xs font-medium text-olive-dark">{pricingModeLabel(product.pricingMode)}</span>
                : "—"}
            </InfoRow>
            <InfoRow label="Units">{product.units.length === 0 ? "None yet" : product.units.map((u) => u.name).join(", ")}</InfoRow>
          </dl>
          {product.units.length === 0 && (
            <p className="mt-3 text-sm text-charcoal/60">No units set up yet. Add a base unit and selling price to start selling this product.</p>
          )}
        </section>

        <section className="card hover:shadow-none">
          <h3 className="font-display text-lg font-semibold text-charcoal">{product.isBundle ? "Bundle availability" : "Inventory"}</h3>
          <dl className="mt-2 divide-y divide-charcoal/5">
            <InfoRow label={product.isBundle ? "Available bundles" : product.inventoryBranchId ? "Branch stock" : "Combined branch stock"}>
              {qty(product.stock)} {product.stockUnit}
            </InfoRow>
            {product.minStock != null && !product.isBundle && (
              <InfoRow label="Low-stock level">{qty(product.minStock)} {product.stockUnit}</InfoRow>
            )}
            {product.isBundle && <InfoRow label="Note">Calculated from component products</InfoRow>}
          </dl>
          {!product.isBundle && onGoToInventory && (
            <button type="button" onClick={onGoToInventory} className="btn-secondary mt-4 text-sm">{inventoryActionLabel}</button>
          )}
        </section>
      </div>
    </div>
  );
}

function movementLabel(type) {
  return type ? titleCase(type) : "Movement";
}

function PricingTab({ product, token, onChanged, canEdit, canViewRules, canCreateRules, canEditRules, canDeleteRules, editHref }) {
  const initialValues = () => ({
    costPrice: product.costPrice ?? "",
    minMarginType: product.minMarginType ?? "percentage",
    minMarginValue: product.minMarginValue ?? "",
    pricingMode: product.pricingMode ?? "fixed",
  });
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [tiers, setTiers] = useState([]);
  const [deletedTiers, setDeletedTiers] = useState([]);
  const [values, setValues] = useState(initialValues);
  const canManageRules = canViewRules && (canCreateRules || canEditRules || canDeleteRules);
  const canStartEditing = canEdit || canManageRules;
  const mode = editing ? values.pricingMode : product.pricingMode;

  useEffect(() => {
    if (product.pricingMode !== "wholesale" || !canViewRules) return;
    apiService.getPriceRules(token, product.id)
      .then((rows) => setTiers(rows.map((row) => ({ ...row, unit_id: String(row.unit_id), min_quantity: row.min_quantity ?? "", price: row.price ?? "" }))))
      .catch((err) => setError(err.message));
  }, [product.id, product.pricingMode, token, canViewRules]);

  const setValue = (key, value) => setValues((v) => ({ ...v, [key]: value }));
  const updateTier = (index, key, value) => setTiers((rows) => rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  const tierLocked = (tier) => !editing || (tier.id ? !canEditRules : !canCreateRules);

  function cancel() {
    setValues(initialValues());
    setDeletedTiers([]);
    setError(null);
    setEditing(false);
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const data = new FormData();
      data.append("cost_price", values.costPrice);
      data.append("min_margin_type", values.minMarginValue === "" ? "" : values.minMarginType);
      data.append("min_margin_value", values.minMarginValue);
      data.append("pricing_mode", values.pricingMode);
      if (canEdit) await apiService.updateProduct(token, product.id, data);
      if (canDeleteRules) {
        await Promise.all(deletedTiers.map((id) => apiService.deletePriceRule(token, product.id, id)));
      }
      if (values.pricingMode === "wholesale" && canViewRules) {
        await Promise.all(tiers.filter((tier) => (tier.id ? canEditRules : canCreateRules)).map((tier) => {
          const body = { unit_id: Number(tier.unit_id), min_quantity: tier.min_quantity, price: tier.price };
          return tier.id
            ? apiService.updatePriceRule(token, product.id, tier.id, body)
            : apiService.addPriceRule(token, product.id, body);
        }));
      }
      await onChanged();
      setDeletedTiers([]);
      setEditing(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const minMarginText = product.minMarginValue === "" || product.minMarginValue == null ? "—"
    : product.minMarginType === "amount" ? `${money(product.minMarginValue)} per unit` : `${product.minMarginValue}%`;

  return (
    <section className="card hover:shadow-none">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-display text-lg font-semibold text-charcoal">Pricing</h3>
        {canStartEditing && !editing && <button type="button" className="btn-secondary py-1.5 text-sm" onClick={() => setEditing(true)}>Edit pricing</button>}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-coral">{error}</p>}

      <form onSubmit={save}>
        <dl className="mt-2 divide-y divide-charcoal/5">
          <InfoRow label="Selling price (base unit)">{money(product.sellingPrice)}</InfoRow>
          <InfoRow label="Cost price">
            {editing && canEdit
              ? <input aria-label="Cost price" type="number" min="0" step="0.01" className="field-input max-w-48 text-right" value={values.costPrice} onChange={(e) => setValue("costPrice", e.target.value)} />
              : money(product.costPrice)}
          </InfoRow>
          <InfoRow label="Actual gross margin">{product.margin == null ? "—" : `${product.margin}%`}</InfoRow>
          <InfoRow label="Minimum margin">
            {editing && canEdit ? (
              <div className="grid w-72 max-w-full grid-cols-2 gap-2">
                <select aria-label="Minimum margin type" className="field-input" value={values.minMarginType} onChange={(e) => setValue("minMarginType", e.target.value)}>
                  <option value="percentage">Percentage</option>
                  <option value="amount">Fixed amount (MMK)</option>
                </select>
                <input aria-label="Minimum margin value" type="number" min="0" max={values.minMarginType === "percentage" ? "99.99" : undefined}
                  step={values.minMarginType === "percentage" ? "0.01" : "1"} className="field-input text-right" value={values.minMarginValue}
                  onChange={(e) => setValue("minMarginValue", e.target.value)} />
              </div>
            ) : minMarginText}
          </InfoRow>
          <InfoRow label="Pricing mode">
            {editing && canEdit ? (
              <select aria-label="Pricing mode" className="field-input max-w-48" value={values.pricingMode} onChange={(e) => setValue("pricingMode", e.target.value)}>
                {["fixed", "negotiable", "price_range", "wholesale"].map((m) => (
                  <option key={m} value={m} disabled={m === "wholesale" && product.pricingMode !== "wholesale" && (!canViewRules || !canCreateRules)}>{pricingModeLabel(m)}</option>
                ))}
              </select>
            ) : pricingModeLabel(product.pricingMode)}
          </InfoRow>
        </dl>

        {!editing && canEdit && (
          <p className="mt-3 text-xs text-charcoal/50">To change the selling price, unit or minimum price, use <Link className="font-medium text-olive-dark hover:underline" to={editHref}>Edit product</Link>.</p>
        )}

        {editing && (
          <div className="mt-4 flex gap-2">
            <button type="submit" disabled={saving} className="btn-primary">{saving ? "Saving…" : "Save changes"}</button>
            <button type="button" disabled={saving} className="btn-secondary" onClick={cancel}>Cancel</button>
          </div>
        )}
      </form>

      {mode === "wholesale" && (
        <div className="mt-5 border-t border-charcoal/10 pt-4">
          <div className="mb-3 flex items-center justify-between">
            <h4 className="font-semibold text-charcoal">Wholesale tiers</h4>
            {editing && canViewRules && canCreateRules && (
              <button type="button" className="btn-secondary py-1.5 text-sm" onClick={() => setTiers((rows) => [...rows, { unit_id: String(product.baseUnitId ?? product.units.find((unit) => unit.isBase)?.id ?? ""), min_quantity: "1", price: "" }])}><Plus size={14} /> Add tier</button>
            )}
          </div>
          <p className="mb-3 rounded-field bg-softlime/25 px-3 py-2 text-sm text-charcoal/75">
            Choose what the cashier sells. For <strong>1 box = 12 pieces</strong>, first add Box in Units &amp; conversion, then choose <strong>Box</strong> here and set minimum quantity to <strong>1</strong>. The tier price is for one box.
          </p>
          {!canViewRules ? (
            <p className="text-sm text-charcoal/60">You don’t have permission to view wholesale pricing tiers.</p>
          ) : tiers.length === 0 ? (
            <p className="text-sm text-charcoal/60">No wholesale tiers set.</p>
          ) : (
            <div className="space-y-3">
              {tiers.map((tier, i) => {
                const saleUnit = product.units.find((unit) => String(unit.id) === String(tier.unit_id));
                const baseUnit = product.units.find((unit) => unit.isBase);
                return (
                <div key={tier.id ?? `new-${i}`} className="grid items-end gap-3 md:grid-cols-[1fr_1fr_1fr_auto]">
                  <label className="text-xs text-charcoal/60">Sale unit
                    <select disabled={tierLocked(tier)} className="field-input mt-1" value={tier.unit_id ?? product.baseUnitId ?? ""} onChange={(e) => updateTier(i, "unit_id", e.target.value)}>
                      {product.units.filter((unit) => unit.isSellable).map((unit) => <option key={unit.id} value={unit.id}>{unit.name} (1 = {qty(unit.conversion)} {baseUnit?.name ?? "base units"})</option>)}
                    </select>
                  </label>
                  <label className="text-xs text-charcoal/60">Minimum {saleUnit?.name ?? "unit"} quantity
                    <input disabled={tierLocked(tier)} type="number" min="0.0001" step="0.0001" className="field-input mt-1" value={tier.min_quantity} onChange={(e) => updateTier(i, "min_quantity", e.target.value)} />
                    {saleUnit && <span className="mt-1 block text-charcoal/50">1 {saleUnit.name} uses {qty(saleUnit.conversion)} {baseUnit?.name ?? "base units"}.</span>}
                  </label>
                  <label className="text-xs text-charcoal/60">Tier price (MMK)
                    <input disabled={tierLocked(tier)} type="number" min="0" step="0.01" className="field-input mt-1" value={tier.price} onChange={(e) => updateTier(i, "price", e.target.value)} />
                  </label>
                  {editing && ((tier.id && canDeleteRules) || (!tier.id && canCreateRules)) && (
                    <button type="button" className="mb-2 text-sm text-coral hover:underline"
                      onClick={() => { if (tier.id) setDeletedTiers((ids) => [...ids, tier.id]); setTiers((rows) => rows.filter((_, index) => index !== i)); }}>
                      Remove
                    </button>
                  )}
                </div>
              );})}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function ActivityTab({ product, token }) {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    apiService.getProductActivity(token, product.id, page)
      .then((data) => { if (active) { setResult(data); setError(null); } })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [product.id, token, page]);

  const goTo = (next) => { setLoading(true); setPage(next); };
  const entries = result?.data ?? [];

  return (
    <section className="card hover:shadow-none" aria-busy={loading}>
      <h3 className="font-display text-lg font-semibold text-charcoal">Activity</h3>
      {error && <p role="alert" className="mt-3 text-sm text-coral">{error}</p>}
      {loading && entries.length === 0 ? (
        <div className="mt-3 space-y-3" aria-hidden="true">
          {[0, 1, 2].map((i) => <div key={i} className="animate-pulse space-y-2 py-2"><div className="h-4 w-2/3 rounded bg-charcoal/10" /><div className="h-3 w-1/3 rounded bg-charcoal/5" /></div>)}
        </div>
      ) : entries.length === 0 ? (
        <p className="mt-3 text-sm text-charcoal/60">No activity recorded for this product yet.</p>
      ) : (
        <div className={`mt-3 divide-y divide-charcoal/5 transition-opacity ${loading ? "opacity-50" : ""}`}>
          {entries.map((entry) => (
            <article key={entry.id} className="py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium text-charcoal">{entry.description || `${String(entry.action).replace(/_/g, " ")} ${entry.field || ""}`}</p>
                <time className="text-xs text-charcoal/50">{entry.created_at ? new Date(entry.created_at).toLocaleString() : "—"}</time>
              </div>
              <p className="mt-1 text-sm text-charcoal/60">{entry.user?.name || "System"}{entry.field ? ` · ${entry.field}` : ""}</p>
              {(entry.old_value != null || entry.new_value != null) && (
                <p className="mt-1.5 text-xs">
                  <span className="rounded bg-charcoal/5 px-1.5 py-0.5 text-charcoal/60 line-through">{entry.old_value ?? "—"}</span>
                  <span className="mx-1.5 text-charcoal/40">→</span>
                  <span className="rounded bg-softlime/40 px-1.5 py-0.5 text-charcoal">{entry.new_value ?? "—"}</span>
                </p>
              )}
            </article>
          ))}
        </div>
      )}
      {result?.last_page > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <button type="button" className="btn-secondary py-1.5" disabled={loading || page <= 1} onClick={() => goTo(page - 1)}>Previous</button>
          <span className="text-charcoal/60">Page {result.current_page} of {result.last_page}</span>
          <button type="button" className="btn-secondary py-1.5" disabled={loading || page >= result.last_page} onClick={() => goTo(page + 1)}>Next</button>
        </div>
      )}
    </section>
  );
}

function UnitsTab({ product, token, onChanged, canCreate, canEdit }) {
  const [catalog, setCatalog] = useState([]);
  const [unitId, setUnitId] = useState("");
  const [factor, setFactor] = useState("");
  const [canPurchase, setCanPurchase] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { apiService.getUnits(token).then((data) => setCatalog(Array.isArray(data) ? data : data.data ?? [])).catch((err) => setError(err.message)); }, [token]);
  const baseUnit = product.units.find((unit) => unit.isBase);
  const unusedUnits = catalog.filter((unit) => !product.units.some((existing) => String(existing.unitId) === String(unit.id)));
  async function addUnit(e) {
    e.preventDefault(); setSaving(true); setError(null);
    try {
      await apiService.addProductUnit(token, product.id, { unit_id: Number(unitId), conversion_factor: Number(factor), is_sellable: true, is_purchasable: canPurchase });
      setUnitId(""); setFactor(""); setCanPurchase(true); await onChanged();
    } catch (err) { setError(err.message || "Could not add this sale unit."); }
    finally { setSaving(false); }
  }
  async function togglePurchasable(unit) {
    try {
      await apiService.updateProductUnit(token, product.id, unit.id, { is_purchasable: !unit.isPurchasable });
      await onChanged();
    } catch (err) { setError(err.message || "Could not update the purchase setting."); }
  }
  return (
    <section className="card hover:shadow-none">
      <h3 className="font-display text-lg font-semibold text-charcoal">Units &amp; conversion</h3>
      {product.units.length === 0 ? (
        <p className="mt-3 text-sm text-charcoal/60">No units set up yet.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[420px] text-left text-sm">
            <thead>
              <tr className="border-b border-charcoal/10 text-charcoal/60">
                <th className="py-2.5 pr-4 font-semibold">Unit</th>
              <th className="py-2.5 pr-4 font-semibold">Equals ({baseUnit?.name ?? "base unit"})</th>
                <th className="py-2.5 pr-4 font-semibold">Sale status</th>
                <th className="py-2.5 font-semibold">Purchase status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal/5">
              {product.units.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 pr-4 font-medium text-charcoal">{u.name}{u.isBase && <span className="badge-neutral ml-2">Base</span>}{!u.isSellable && <span className="badge-neutral ml-2">Not for sale</span>}</td>
                  <td className="py-3 pr-4 tabular-nums text-charcoal/80">{qty(u.conversion)}</td>
                  <td className="py-3 pr-4 text-charcoal">{u.isSellable ? "Can sell" : "Not for sale"}</td>
                  <td className="py-3 text-charcoal">
                    {canEdit ? <button type="button" className="font-medium text-olive-dark hover:underline" onClick={() => togglePurchasable(u)}>{u.isPurchasable ? "Can purchase · Turn off" : "Not purchasable · Turn on"}</button> : (u.isPurchasable ? "Can purchase" : "Not purchasable")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-coral">{error}</p>}
      {product.pricingMode === "wholesale" && <p className="mt-3 text-sm text-charcoal/60">Set prices for each sale unit in the <button type="button" className="font-medium text-olive-dark hover:underline" onClick={() => document.getElementById("tab-pricing")?.click()}>Wholesale tiers</button> on the Pricing tab.</p>}
      {canCreate && unusedUnits.length > 0 && baseUnit && (
        <form onSubmit={addUnit} className="mt-5 rounded-field border border-charcoal/10 p-4">
          <h4 className="font-semibold text-charcoal">Add a sale unit</h4>
          <p className="mt-1 text-sm text-charcoal/60">Example: 1 box = 12 {baseUnit.name}. Stock is stored in {baseUnit.name}; the POS converts box quantities automatically.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-charcoal/60">Unit<select className="field-input mt-1" required value={unitId} onChange={(e) => setUnitId(e.target.value)}><option value="">Choose a unit</option>{unusedUnits.map((unit) => <option key={unit.id} value={unit.id}>{unit.name} ({unit.symbol})</option>)}</select></label>
            <label className="text-xs text-charcoal/60">Quantity in {baseUnit.name}<input className="field-input mt-1" type="number" min="0.0001" step="0.0001" required placeholder="12" value={factor} onChange={(e) => setFactor(e.target.value)} /></label>
          </div>
          <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-charcoal"><input type="checkbox" checked={canPurchase} onChange={(e) => setCanPurchase(e.target.checked)} /> Allow purchases in this unit too</label>
          <button className="btn-primary mt-3" type="submit" disabled={saving}>{saving ? "Adding…" : "Add unit"}</button>
        </form>
      )}
    </section>
  );
}

function InventoryTab({ product, token, canAdjust, inventoryBranch, onChanged }) {
  const { branchId } = inventoryBranch;
  const [direction, setDirection] = useState(1); // 1 = add, -1 = remove
  const [qtyIn, setQtyIn] = useState("");
  const [adjustUnitId, setAdjustUnitId] = useState(String(product.baseUnitId ?? ""));
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [movements, setMovements] = useState([]);
  const [loadingMoves, setLoadingMoves] = useState(true);
  const [movementError, setMovementError] = useState(null);

  const loadMoves = useCallback(async () => {
    setLoadingMoves(true);
    setMovementError(null);
    try {
      const data = await apiService.getMovements(token, product.id, branchId);
      setMovements(Array.isArray(data) ? data : data.data ?? []);
    } catch (err) {
      setMovementError(err.message || "Stock movements could not be loaded.");
    } finally {
      setLoadingMoves(false);
    }
  }, [token, product.id, branchId]);

  useEffect(() => {
    // Load the movement list asynchronously for non-bundle products.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!product.isBundle) loadMoves();
  }, [loadMoves, product.isBundle]);

  // Keep hooks unconditional; bundle products render their own stock explanation.
  if (product.isBundle) {
    return (
      <section className="card hover:shadow-none">
        <h3 className="font-display text-lg font-semibold text-charcoal">Bundle stock</h3>
        <p className="mt-2 text-sm text-charcoal/60">
          Bundle products don't track their own stock. Stock is calculated from component products.
          Go to the Bundles page to manage bundle components.
        </p>
      </section>
    );
  }

  const st = stockStatus(product.stock, product.minStock);
  const selectedUnit = product.units.find((unit) => String(unit.id) === String(adjustUnitId));
  const decimalQuantities = Boolean(product.blueprint?.capabilities?.decimal_quantities ?? true);
  const amount = Math.abs(Number(qtyIn)) || 0;
  const balanceAfter = branchId && selectedUnit && amount > 0 ? product.stock + direction * amount * selectedUnit.conversion : null;

  async function submit(e) {
    e.preventDefault();
    setSaved(false);
    if (!product.baseUnitId) return setError("This product has no base unit yet.");
    if (!adjustUnitId) return setError("Choose the unit for this adjustment.");
    if (!reason) return setError("Choose a reason so the stock change can be audited.");
    if (!amount) return setError("Enter a quantity greater than zero.");
    setSaving(true);
    setError(null);
    try {
      await apiService.addMovement(token, product.id, {
        unit_id: Number(adjustUnitId),
        quantity: direction * amount,
        branch_id: branchId,
        reason,
        note: note.trim() || undefined,
      });
      setQtyIn("");
      setReason("");
      setNote("");
      setSaved(true);
      await loadMoves();
      await onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const segment = (value, label, Icon) => (
    <button type="button" role="radio" aria-checked={direction === value} onClick={() => setDirection(value)}
      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${direction === value ? (value === 1 ? "bg-olive-dark text-ivory" : "bg-coral text-ivory") : "text-charcoal/70 hover:bg-warmcream"}`}>
      <Icon size={14} />{label}
    </button>
  );

  return (
    <div className="space-y-5">
      <section className="card hover:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-lg font-semibold text-charcoal">Branch stock</h3>
          <BranchStockSelector inventoryBranch={inventoryBranch} allowAll label="Stock" />
        </div>
        {!branchId && !inventoryBranch.isFixed && <p className="mt-2 text-sm text-charcoal/55">Showing combined stock across branches. Select one branch to make an adjustment.</p>}
        <p className="mt-2 text-2xl font-semibold tabular-nums text-charcoal">{qty(product.stock)} {product.stockUnit}</p>
        <span className={`badge mt-3 ${st.className}`}>{st.label}</span>
      </section>

      {canAdjust && (
        <section className="card hover:shadow-none">
          <h3 className="font-display text-lg font-semibold text-charcoal">Adjust stock</h3>
          <p className="mt-1 text-sm text-charcoal/60">Pick a unit you count in (case, bottle, kg…). It's converted to the base unit automatically. Every manual change needs a reason.</p>
          {error && <div role="alert" className="mt-3 rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">{error}</div>}
          {saved && !error && <div role="status" className="mt-3 rounded-field bg-softlime/30 px-4 py-3 text-sm text-olive-dark">Stock updated.</div>}
          {!branchId && <p className="mt-3 text-sm text-amber-800">Select a single branch above to adjust its stock.</p>}

          <form onSubmit={submit} className="mt-4 grid gap-4 md:grid-cols-4">
            <div className="md:col-span-4">
              <div role="radiogroup" aria-label="Adjustment direction" className="flex max-w-xs gap-1 rounded-field border border-charcoal/10 bg-ivory p-1">
                {segment(1, "Add stock", Plus)}
                {segment(-1, "Remove stock", Minus)}
              </div>
            </div>
            <div>
              <label htmlFor="adj-unit" className="field-label">Unit</label>
              <select id="adj-unit" className="field-input" required value={adjustUnitId} onChange={(e) => setAdjustUnitId(e.target.value)}>
                {product.units.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}{unit.symbol ? ` (${unit.symbol})` : ""}{unit.isBase ? " · base" : ""}</option>)}
              </select>
              {selectedUnit && <p className="mt-1 text-xs text-charcoal/50">1 {selectedUnit.name} = {qty(selectedUnit.conversion)} {product.stockUnit || "base units"}</p>}
            </div>
            <div>
              <label htmlFor="adj-qty" className="field-label">Quantity in {selectedUnit?.name || "unit"}</label>
              <input id="adj-qty" type="number" min="0" step={decimalQuantities ? "0.0001" : "1"} className="field-input" value={qtyIn}
                onChange={(e) => setQtyIn(e.target.value)} placeholder="e.g. 50" />
            </div>
            <div>
              <label htmlFor="adj-reason" className="field-label">Reason</label>
              <select id="adj-reason" className="field-input" required value={reason} onChange={(e) => setReason(e.target.value)}>
                <option value="">Choose reason</option>
                {REASONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="adj-note" className="field-label">Note (optional)</label>
              <input id="adj-note" className="field-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Delivery, stocktake, supplier…" />
            </div>
            <div className="flex items-end md:col-span-2">
              <button type="submit" disabled={saving || !branchId || !inventoryBranch.valid} className={direction === 1 ? "btn-primary" : "btn-danger"}>
                {direction === 1 ? <Plus size={16} /> : <Minus size={16} />}
                {saving ? "Saving…" : direction === 1 ? "Add stock" : "Remove stock"}
              </button>
            </div>
            {balanceAfter != null && (
              <p aria-live="polite" className={`md:col-span-4 rounded-field px-3 py-2 text-sm ${balanceAfter < 0 ? "bg-amber-500/10 text-amber-900" : "bg-softlime/25 text-olive-dark"}`}>
                Balance after this change: <span className="font-semibold tabular-nums">{qty(balanceAfter)} {product.stockUnit}</span>
                {balanceAfter < 0 && " — that's below zero, so the server may reject it."}
              </p>
            )}
          </form>
        </section>
      )}

      <section className="card hover:shadow-none">
        <h3 className="font-display text-lg font-semibold text-charcoal">Recent movements</h3>
        {loadingMoves ? (
          <div className="mt-3 space-y-2" aria-hidden="true">{[0, 1, 2].map((i) => <div key={i} className="h-5 animate-pulse rounded bg-charcoal/5" />)}</div>
        ) : movementError ? (
          <p className="mt-3 text-sm text-coral">{movementError} <button type="button" className="font-semibold underline" onClick={loadMoves}>Try again</button></p>
        ) : movements.length === 0 ? (
          <p className="mt-3 text-sm text-charcoal/60">No stock movements yet.{canAdjust ? " Add opening stock above to start." : ""}</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead>
                <tr className="border-b border-charcoal/10 text-charcoal/60">
                  <th className="py-2.5 pr-4 font-semibold">When</th>
                  <th className="py-2.5 pr-4 font-semibold">Type</th>
                  <th className="py-2.5 pr-4 font-semibold">Qty</th>
                  {!branchId && <th className="py-2.5 pr-4 font-semibold">Branch</th>}
                  <th className="py-2.5 font-semibold">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal/5">
                {movements.map((m) => {
                  const n = Number(m.quantity);
                  return (
                    <tr key={m.id}>
                      <td className="py-3 pr-4 text-charcoal/70">{m.created_at ? new Date(m.created_at).toLocaleString() : "—"}</td>
                      <td className="py-3 pr-4 text-charcoal">{movementLabel(m.movement_type)}</td>
                      <td className={`py-3 pr-4 tabular-nums ${n < 0 ? "text-coral" : "text-charcoal"}`}>
                        {n > 0 ? "+" : ""}{qty(m.quantity)} {m.unit?.unit?.symbol || m.unit?.unit?.name || product.stockUnit}
                      </td>
                      {!branchId && <td className="py-3 pr-4 text-charcoal/60">{m.branch?.name ?? "Historical / unassigned"}</td>}
                      <td className="py-3 text-charcoal/70">{[m.reason?.replaceAll("_", " "), m.note].filter(Boolean).join(" · ") || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function UnavailableTab({ label }) {
  return (
    <div className="card py-14 text-center hover:shadow-none">
      <Package size={32} className="mx-auto text-charcoal/30" />
      <p className="mt-3 font-semibold text-charcoal">{label} isn&rsquo;t available yet</p>
      <p className="mt-1 text-sm text-charcoal/60">This section is still being built.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
export default function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { token } = useAuth();
  const { can, isBranchHead } = usePermissions();
  const inventoryBranch = useInventoryBranch();
  const { branchId } = inventoryBranch;
  const { pathname } = useLocation();
  const accountCode = pathname.split("/")[1];

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const loadedId = useRef(null);

  const requestedTab = searchParams.get("tab");
  const activeTab = TABS.some((t) => t.id === requestedTab)
    && (requestedTab !== "variants" || can("products.variants.view"))
    && (requestedTab !== "inventory" || can("inventory.stock.view"))
    && (requestedTab !== "activity" || !isBranchHead)
    ? requestedTab
    : "overview";

  // Only the very first load of a product blanks the page; later reloads (branch switch,
  // saving a price, adjusting stock) keep the content on screen and just dim it.
  const load = useCallback(async () => {
    if (!token) return;
    const first = loadedId.current !== id;
    if (first) setLoading(true); else setRefreshing(true);
    try {
      const data = await apiService.getProduct(token, id, branchId ? { branch_id: branchId } : {});
      if (data.product?.product_type === "bundle") {
        navigate(`/${accountCode}/v1/products/${id}/bundles`, { replace: true });
        return;
      }
      setProduct(normalize(data.product));
      loadedId.current = id;
      setError(null);
    } catch (err) {
      console.error("Product load error:", err);
      setError(err.response?.data?.message || err.message || "Failed to load product");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, id, navigate, branchId, accountCode]);

  useEffect(() => {
    // Initial product load is asynchronous; state updates follow the API response.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function confirmArchive() {
    setArchiveBusy(true);
    try {
      await apiService.deleteProduct(token, product.id);
      navigate(`/${accountCode}/v1/products`);
    } catch (err) {
      setError(err.message);
      setArchiveOpen(false);
    } finally {
      setArchiveBusy(false);
    }
  }

  function selectTab(tabId) {
    setSearchParams(tabId === "overview" ? {} : { tab: tabId }, { replace: true });
  }

  if (loading && !product) {
    return (
      <div className="flex justify-center py-24">
        <ShoppilotLoader size={60} duration={1800} label="Loading product..." />
      </div>
    );
  }

  if (!product) {
    return (
      <div>
        <Link to={`/${accountCode}/v1/products`} className="text-sm text-charcoal/60 hover:text-charcoal">Products</Link>
        <div className="mt-4"><Alert>{error || "Product not found."}</Alert></div>
        <button type="button" className="btn-secondary mt-3" onClick={load}>Try again</button>
      </div>
    );
  }

  const visibleTabs = TABS.filter((tab) => {
    if (tab.id === "variants" && (!product.allowsVariants || !can("products.variants.view"))) return false;
    if (tab.id === "inventory" && (product.isBundle || !can("inventory.stock.view"))) return false;
    // Product activity is shop-wide and has no Branch Head scoped endpoint.
    if (tab.id === "activity" && isBranchHead) return false;
    return true;
  });
  const st = stockStatus(product.stock, product.minStock);

  return (
    <div>
      <nav aria-label="Breadcrumb" className="text-sm text-charcoal/60">
        <Link to={`/${accountCode}/v1/products`} className="hover:text-charcoal">Products</Link>
        <span className="mx-2 text-charcoal/30">/</span>
        <span className="text-charcoal">{product.name}</span>
      </nav>

      {error && <div className="mt-4"><Alert onDismiss={() => setError(null)}>{error}</Alert></div>}
      {product.status === "archived" && (
        <p role="status" className="mt-4 rounded-field bg-charcoal/5 px-4 py-2 text-sm text-charcoal/70">This product is archived and hidden from the catalog and POS.</p>
      )}

      {/* Header */}
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-4 sm:gap-5">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-card border border-charcoal/10 bg-ivory sm:h-24 sm:w-24">
            {product.image ? <img src={product.image} alt={product.name} className="h-full w-full object-cover" /> : <Package size={32} className="text-charcoal/30" />}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-semibold text-charcoal">{product.name}</h1>
              <StatusBadge status={product.status} />
              {!product.isBundle && st.label !== "In stock" && <span className={`badge ${st.className}`}>{st.label}</span>}
            </div>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
              <dt className="text-charcoal/50">SKU</dt><dd className="text-charcoal">{product.sku}</dd>
              <dt className="text-charcoal/50">Barcode</dt><dd className="text-charcoal">{product.barcode ?? "—"}</dd>
              <dt className="text-charcoal/50">Category</dt><dd className="text-charcoal">{product.category}</dd>
              <dt className="text-charcoal/50">Brand</dt><dd className="text-charcoal">{product.brand}</dd>
            </dl>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {product.allowsVariants && can("products.variants.view") && (
            <Link to={`/${accountCode}/v1/products/${product.id}/variants`} className="btn-secondary"><Layers size={16} /> Manage variants</Link>
          )}
          {can("products.edit") && (
            <Link to={`/${accountCode}/v1/products/${product.id}/edit`} className="btn-secondary border-olive/40 text-olive-dark"><Pencil size={16} /> Edit</Link>
          )}
          <MoreMenu product={product} accountCode={accountCode} canDelete={can("products.delete")} onArchive={() => setArchiveOpen(true)} />
        </div>
      </div>

      {/* Tabs + content */}
      <div className="mt-8 grid gap-5 md:grid-cols-[13rem_minmax(0,1fr)]">
        <div role="tablist" aria-label="Product details" aria-orientation="vertical"
          className="scrollbar-hide flex gap-1 overflow-x-auto md:block md:space-y-1 md:self-start md:sticky md:top-4">
          {visibleTabs.map((tab) => {
            const isActive = tab.id === activeTab;
            return (
              <button key={tab.id} id={`tab-${tab.id}`} role="tab" type="button" aria-selected={isActive} aria-controls="product-panel"
                onClick={() => selectTab(tab.id)}
                className={`whitespace-nowrap rounded-field px-4 py-2.5 text-left text-sm transition md:w-full ${isActive ? "bg-olive/10 font-semibold text-olive-dark" : "text-charcoal/60 hover:bg-charcoal/5 hover:text-charcoal"}`}>
                {tab.label}
              </button>
            );
          })}
        </div>

        <div id="product-panel" role="tabpanel" aria-labelledby={`tab-${activeTab}`} aria-busy={refreshing}
          className={`min-w-0 transition-opacity ${refreshing ? "opacity-60" : ""}`}>
          {activeTab === "overview" ? (
            <OverviewTab product={product} onOpenTab={selectTab}
              onGoToInventory={can("inventory.stock.view") ? () => selectTab("inventory") : null}
              inventoryActionLabel={can("inventory.stock.edit") ? "Add or adjust stock" : "View inventory"} />
          ) : activeTab === "pricing" ? (
            <PricingTab product={product} token={token} onChanged={load}
              editHref={`/${accountCode}/v1/products/${product.id}/edit`}
              canEdit={can("products.edit")}
              canViewRules={can("products.pricing.view")}
              canCreateRules={can("products.pricing.create")}
              canEditRules={can("products.pricing.edit")}
              canDeleteRules={can("products.pricing.delete")} />
          ) : activeTab === "units" ? (
            <UnitsTab product={product} token={token} onChanged={load} canCreate={can("products.units.create")} canEdit={can("products.units.edit")} />
          ) : activeTab === "inventory" && !product.isBundle ? (
            <InventoryTab product={product} token={token} canAdjust={can("inventory.stock.edit")} inventoryBranch={inventoryBranch} onChanged={load} />
          ) : activeTab === "variants" ? (
            <ProductVariantsPage embeddedProduct={product} embedded={true} onChanged={load} />
          ) : activeTab === "activity" ? (
            <ActivityTab product={product} token={token} />
          ) : (
            <UnavailableTab label={TABS.find((t) => t.id === activeTab).label} />
          )}
        </div>
      </div>

      {archiveOpen && <ArchiveDialog product={product} busy={archiveBusy} onCancel={() => setArchiveOpen(false)} onConfirm={confirmArchive} />}
    </div>
  );
}
