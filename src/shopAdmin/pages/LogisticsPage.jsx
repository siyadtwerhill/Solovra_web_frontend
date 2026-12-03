import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import useInventoryBranch from "../hooks/useInventoryBranch";

/* ---------- helpers ---------- */
const listOf = (value, key) => {
  const result = value?.[key] ?? value?.data ?? value;
  return Array.isArray(result) ? result : Array.isArray(result?.data) ? result.data : [];
};
const locationLabel = (type, id, branches, warehouses) =>
  (type === "branch" ? branches : warehouses).find((item) => String(item.id) === String(id))?.name ?? `${type} #${id}`;
const fmt = (n) => Number(n || 0).toLocaleString();
const numericInputValue = (value) => {
  if (value === "" || value == null) return "";
  const text = String(value);
  return text.includes(".") ? text.replace(/(\.\d*?[1-9])0+$|\.0+$/, "$1") : text;
};
const finiteOrNull = (n) => (Number.isFinite(Number(n)) && n !== "" && n != null ? Number(n) : null);
const matches = (query, ...parts) => !query.trim() || parts.filter(Boolean).join(" ").toLowerCase().includes(query.trim().toLowerCase());

const fieldClass = "field-input";
const emptyAdjust = { product_id: "", variant_id: "", type: "write_off", reason: "damage", quantity: "", note: "" };
const emptyWarehouse = { name: "", code: "", address: "", phone: "" };
const emptySupplier = { name: "", code: "", address: "", phone: "", contact_person: "", email: "", tax_id: "" };
const emptyPurchaseLine = { product_id: "", product_unit_id: "", variant_id: "", quantity: "1", unit_cost: "" };
const emptyTransferLine = { product_id: "", product_unit_id: "", variant_id: "", quantity: "1" };
const emptyReturn = { reason: "", notes: "", items: [] };
const toLocation = (type, label) => (item) => ({ ...item, type, label: `${label} · ${item.name}` });
const unitsOf = (product, capability) => (product?.units ?? []).filter((unit) => unit[capability] !== false);
const allUnitsOf = (product) => product?.units ?? [];
const defaultUnitId = (product, capability) => {
  const units = unitsOf(product, capability);
  return String(units.find((unit) => unit.is_base)?.id ?? product?.base_unit?.id ?? units[0]?.id ?? "");
};
const productUnit = (product, id) => product?.units?.find((unit) => String(unit.id) === String(id)) ?? product?.base_unit ?? null;
const unitText = (unit) => unit?.unit?.symbol || unit?.unit?.name || unit?.name || "unit";

const STATUS_STYLES = {
  draft: "badge-neutral",
  in_transit: "badge-warn",
  received: "badge-active",
  active: "badge-active",
  inactive: "badge-inactive",
  cancelled: "badge-danger",
};

/* ---------- small UI pieces ---------- */
function StatusBadge({ status }) {
  const key = String(status || "").toLowerCase();
  return (
    <span className={`inline-block ${STATUS_STYLES[key] ?? "badge-neutral"}`}>
      {key.replaceAll("_", " ") || "unknown"}
    </span>
  );
}

function Field({ label, hint, className = "", children }) {
  return (
    <label className={`block space-y-1 ${className}`}>
      <span className="text-xs font-medium text-charcoal/70">{label}</span>
      {children}
      {hint && <span className="block text-xs text-charcoal/50">{hint}</span>}
    </label>
  );
}

function SearchBox({ value, onChange, placeholder }) {
  return (
    <input type="search" className={`${fieldClass} sm:max-w-xs`} value={value} onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder} aria-label={placeholder} />
  );
}

function FilterChips({ options, value, onChange }) {
  if (options.length < 2) return null;
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
      {["all", ...options].map((option) => (
        <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}
          className={value === option ? "btn-primary py-1 text-xs" : "btn-secondary py-1 text-xs"}>
          {option === "all" ? "All" : option.replaceAll("_", " ")}
        </button>
      ))}
    </div>
  );
}

function EmptyState({ title, hint, children }) {
  return (
    <div className="p-6 text-center">
      <p className="text-sm font-medium text-charcoal/70">{title}</p>
      {hint && <p className="mt-1 text-sm text-charcoal/50">{hint}</p>}
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {[0, 1, 2].map((i) => (
        <div key={i} className="card animate-pulse space-y-2 p-4">
          <div className="h-4 w-1/3 rounded bg-charcoal/10" />
          <div className="h-3 w-2/3 rounded bg-charcoal/10" />
        </div>
      ))}
    </div>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Accessible dialog: Esc closes, focus is trapped and restored, page scroll is locked, sheet-style on mobile. */
function Modal({ title, onClose, error, onDismissError, busy = false, size = "max-w-2xl", backdropClose = false, children }) {
  const dialogRef = useRef(null);
  const bodyRef = useRef(null);
  const titleId = useId();
  const latest = useRef({ onClose, busy });
  useEffect(() => { latest.current = { onClose, busy }; });

  useEffect(() => {
    const previous = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    (bodyRef.current?.querySelector("input, select, textarea, button") ?? dialogRef.current)?.focus();
    function onKeyDown(event) {
      if (event.key === "Escape") { if (!latest.current.busy) latest.current.onClose(); return; }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const items = [...dialogRef.current.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0]; const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previous?.focus?.();
    };
  }, []);

  // Show validation/API errors at the top of the dialog where the person is looking.
  useEffect(() => { if (error) bodyRef.current?.scrollTo({ top: 0, behavior: "smooth" }); }, [error]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onMouseDown={(e) => { if (backdropClose && e.target === e.currentTarget && !busy) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        className={`flex max-h-[92vh] w-full ${size} flex-col rounded-t-card border border-charcoal/10 bg-ivory text-charcoal shadow-2xl outline-none sm:rounded-card`}>
        <div className="flex items-center justify-between gap-3 border-b border-charcoal/10 px-5 py-4">
          <h2 id={titleId} className="font-display text-lg font-semibold text-charcoal">{title}</h2>
          <button type="button" aria-label="Close dialog" disabled={busy} onClick={onClose}
            className="rounded px-2 py-1 text-lg leading-none text-charcoal/60 hover:text-charcoal">×</button>
        </div>
        <div ref={bodyRef} className="overflow-y-auto px-5 py-4">
          {error && (
            <div role="alert" className="mb-3 flex items-start justify-between gap-3 rounded-field bg-coral/10 p-3 text-sm text-coral">
              <span>{error}</span>
              {onDismissError && <button type="button" className="shrink-0 font-medium underline" onClick={onDismissError}>Dismiss</button>}
            </div>
          )}
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Two-step button: first click asks "Are you sure?", second click runs the action. */
function ConfirmButton({ children, confirmLabel = "Yes, continue", message, onConfirm, disabled, className = "btn-primary" }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return <button type="button" className={className} disabled={disabled} onClick={() => setAsking(true)}>{children}</button>;
  }
  return (
    <span className="flex flex-wrap items-center gap-2" role="group" aria-label="Confirm action">
      {message && <span className="text-xs text-charcoal/60">{message}</span>}
      <button type="button" autoFocus className="btn-primary py-1.5 text-sm" disabled={disabled}
        onClick={() => { setAsking(false); onConfirm(); }}>{confirmLabel}</button>
      <button type="button" className="text-sm text-charcoal/60" onClick={() => setAsking(false)}>Cancel</button>
    </span>
  );
}

/* ---------- page ---------- */
export default function LogisticsPage() {
  const { token, user } = useAuth();
  const { can } = usePermissions();
  const { pathname } = useLocation();
  const inventoryBranch = useInventoryBranch();
  const branchId = inventoryBranch.branchId ?? user?.branch?.id ?? user?.staff?.branch_id ?? null;
  const myBranchId = inventoryBranch.isFixed ? Number(inventoryBranch.branchId) : null;

  // null = unrestricted (shop owner); otherwise the location must be my branch
  const isMine = (type, id) => myBranchId === null || (type === "branch" && Number(id) === myBranchId);
  const canDispatchTransfer = (t) => isMine(t.source_type, t.source_id);
  const canReceiveTransfer = (t) => isMine(t.destination_type, t.destination_id);
  const canViewWarehouses = can("inventory.warehouses.view");
  const canViewTransfers = can("inventory.transfers.view");
  const canAccessTransfers = canViewTransfers || can("inventory.transfers.create");
  const canCreateTransfer = can("inventory.transfers.create")
    && can("branches.view") && can("products.view") && can("products.variants.view");
  const section = pathname.endsWith("/inventory/warehouses") ? "warehouses"
    : pathname.endsWith("/inventory/transfers") ? "transfers"
      : pathname.endsWith("/suppliers/purchases") ? "purchases" : "suppliers";

  const title = section === "warehouses" ? "Warehouses" : section === "transfers" ? "Stock transfers" : section === "purchases" ? "Purchases" : "Suppliers";
  const hasPagePermission = section === "warehouses" ? canViewWarehouses : section === "transfers" ? canAccessTransfers : section === "purchases" ? can("inventory.purchases.view") : can("suppliers.view");
  const featureEnabled = user?.inventory_logistics_enabled === true;

  const [warehouses, setWarehouses] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [destinationBranches, setDestinationBranches] = useState([]);
  const [rows, setRows] = useState([]);
  const [warehouseStocks, setWarehouseStocks] = useState([]);
  const [warehouseMovements, setWarehouseMovements] = useState([]);
  const [selectedWarehouse, setSelectedWarehouse] = useState("");
  const [editingWarehouseId, setEditingWarehouseId] = useState(null);
  const [editingSupplierId, setEditingSupplierId] = useState(null);
  const [warehouseForm, setWarehouseForm] = useState(emptyWarehouse);
  const [supplierForm, setSupplierForm] = useState(emptySupplier);
  const [purchase, setPurchase] = useState({ supplier_id: "", location: "" });
  const [purchaseLines, setPurchaseLines] = useState([emptyPurchaseLine]);
  const [transfer, setTransfer] = useState({ source: "", destination: "", note: "" });
  const [transferLines, setTransferLines] = useState([emptyTransferLine]);
  const [transferProducts, setTransferProducts] = useState([]);
  const [transferProductsLoading, setTransferProductsLoading] = useState(false);
  const [variantsByProduct, setVariantsByProduct] = useState({});
  const [listLoading, setListLoading] = useState(true);
  const [lookupsLoading, setLookupsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [adjust, setAdjust] = useState(emptyAdjust);
  const [adjustVariants, setAdjustVariants] = useState([]);
  const [selectedPurchase, setSelectedPurchase] = useState(null);
  const [returnForm, setReturnForm] = useState(emptyReturn);
  const [viewingPurchase, setViewingPurchase] = useState(null);
  const [modal, setModal] = useState(null); // "warehouse" | "supplier" | "adjust" | "purchase" | "transfer"
  const [queries, setQueries] = useState({});
  const [statusFilters, setStatusFilters] = useState({});

  const alertRef = useRef(null);

  const query = queries[section] ?? "";
  const statusFilter = statusFilters[section] ?? "all";
  const setQuery = (value) => setQueries((current) => ({ ...current, [section]: value }));
  const setStatusFilter = (value) => setStatusFilters((current) => ({ ...current, [section]: value }));

  const adjustTypes = [
    can("inventory.warehouses.edit") && ["adjustment", "Correction"],
    can("inventory.writeoffs.create") && ["write_off", "Write-off"],
  ].filter(Boolean);
  const adjustType = adjustTypes.some(([value]) => value === adjust.type) ? adjust.type : adjustTypes[0]?.[0];
  const selectedWarehouseRecord = warehouses.find((w) => String(w.id) === selectedWarehouse);
  const selectedIsActive = selectedWarehouseRecord?.is_active;
  const canAdjustWarehouse = adjustTypes.length > 0 && selectedIsActive && !user?.staff?.branch_id;
  const selectedAdjustStock = warehouseStocks.find((stock) => String(stock.product_id) === String(adjust.product_id));

  const branches = useMemo(
    () => (Array.isArray(inventoryBranch.branches)
      ? inventoryBranch.branches.filter((b) => b.is_active !== false && b.is_active !== 0)
      : []),
    [inventoryBranch.branches],
  );

  const activeWarehouses = warehouses.filter((w) => w.is_active);

  // From: branches in the user's scope + warehouses (also used by purchases)
  const locations = useMemo(() => [
    ...branches.map(toLocation("branch", "Branch")),
    ...activeWarehouses.map(toLocation("warehouse", "Warehouse")),
  ], [branches, warehouses]);

  // To: every branch + warehouses
  const destinationLocations = useMemo(() => [
    ...(destinationBranches.length ? destinationBranches : branches).map(toLocation("branch", "Branch")),
    ...activeWarehouses.map(toLocation("warehouse", "Warehouse")),
  ], [destinationBranches, branches, warehouses]);

  const purchaseTotal = purchaseLines.reduce((sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unit_cost) || 0), 0);

  /* ----- data loading ----- */
  // List data only: what the page shows behind the modals
  const loadList = useCallback(async (silent = false) => {
    if (!silent) setListLoading(true);
    setError("");
    try {
      const [wh, sup, list, br] = await Promise.all([
        section === "warehouses" || section === "purchases" || (section === "transfers" && canViewWarehouses)
          ? apiService.getWarehouses(token) : { warehouses: [] },
        section === "suppliers" ? apiService.getSuppliers(token) : [],
        section === "transfers" && canViewTransfers ? apiService.getStockTransfers(token)
          : section === "purchases" ? apiService.getPurchases(token) : [],
        section === "transfers" ? apiService.getBranches(token, { all: 1 }) : Promise.resolve(null),
      ]);
      setWarehouses(Array.isArray(wh?.warehouses) ? wh.warehouses : []);
      if (section === "suppliers") setSuppliers(listOf(sup));
      setRows(listOf(list));
      if (br) setDestinationBranches(listOf(br, "branches").filter((b) => b.is_active !== false && b.is_active !== 0));
    } catch (err) { setError(err.message || "Could not load inventory data."); }
    finally { setListLoading(false); }
  }, [token, section, canViewWarehouses, canViewTransfers]);

  // Form lookups: only when a purchase/transfer modal opens
  useEffect(() => {
    if (modal !== "purchase" && modal !== "transfer") return undefined;
    let active = true;
    setLookupsLoading(true);
    Promise.all([
      modal === "purchase" ? apiService.getSuppliers(token) : Promise.resolve([]),
      apiService.getProducts(token, { per_page: 100, branch_id: user?.role === "staff" ? branchId : undefined, raw_only: true, include_units: 1 }),
      modal === "transfer" ? apiService.getBranches(token, { all: 1 }) : Promise.resolve(null),
    ])
      .then(([sup, prod, br]) => {
        if (!active) return;
        if (modal === "purchase") setSuppliers(listOf(sup));
        setProducts(listOf(prod, "products").filter((p) => p.track_stock));
        if (br) setDestinationBranches(listOf(br, "branches").filter((b) => b.is_active !== false && b.is_active !== 0));
      })
      .catch((err) => { if (active) setError(err.message || "Could not load form data."); })
      .finally(() => { if (active) setLookupsLoading(false); });
    return () => { active = false; };
  }, [modal, token, branchId, user?.role]);

  useEffect(() => {
    if (!featureEnabled || !hasPagePermission) {
      setListLoading(false);
      return;
    }
    loadList();
  }, [loadList, featureEnabled, hasPagePermission]);

  useEffect(() => {
    if (section !== "warehouses" || !selectedWarehouse) return undefined;
    let active = true;
    Promise.all([apiService.getWarehouseStocks(token, selectedWarehouse), apiService.getWarehouseMovements(token, selectedWarehouse)])
      .then(([stockData, movementData]) => {
        if (active) {
          setWarehouseStocks(stockData?.stocks?.data ?? []);
          setWarehouseMovements(movementData?.data ?? []);
        }
      })
      .catch((err) => { if (active) setError(err.message || "Could not load warehouse stock."); });
    return () => { active = false; };
  }, [section, selectedWarehouse, token]);

  // Success messages fade on their own; errors stay until dismissed or replaced.
  useEffect(() => {
    if (!notice) return undefined;
    const timer = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  // Bring new feedback into view so it is never missed on long pages.
  useEffect(() => {
    if (error || notice) alertRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [error, notice]);

  /* ----- loaders for dependent dropdowns ----- */
  async function loadProductVariants(productId) {
    const product = products.find((item) => String(item.id) === String(productId));
    if (!product || product.stock_mode !== "from_variants") return;
    try {
      const data = await apiService.getVariants(token, product.id, user?.role === "staff" ? branchId : undefined);
      setVariantsByProduct((current) => ({ ...current, [product.id]: Array.isArray(data) ? data : data?.variants ?? [] }));
    } catch (err) { setError(err.message || "Could not load product variants."); }
  }

  async function loadTransferVariants(productId) {
    const product = transferProducts.find((item) => String(item.id) === String(productId));
    if (!product || product.stock_mode !== "from_variants") return;
    try {
      const source = transfer.source ? parseLocation(transfer.source) : null;
      if (!source) return;
      if (source.type === "warehouse") {
        setVariantsByProduct((current) => ({ ...current, [product.id]: product.variants ?? [] }));
        return;
      }
      const data = await apiService.getVariants(token, product.id, source.id);
      setVariantsByProduct((current) => ({ ...current, [product.id]: Array.isArray(data) ? data : data?.variants ?? [] }));
    } catch (err) { setError(err.message || "Could not load product variants."); }
  }

  async function loadTransferProducts(sourceValue) {
    setTransferProducts([]);
    setTransferLines([emptyTransferLine]);
    setVariantsByProduct({});
    if (!sourceValue) return;
    const source = parseLocation(sourceValue);
    setTransferProductsLoading(true);
    setError("");
    try {
      let availableProducts = [];
      if (source.type === "branch") {
        const data = await apiService.getProducts(token, { per_page: 100, branch_id: source.id, raw_only: true });
        const raw = listOf(data, "products");
        const stockOf = (item) => {
          for (const key of ["available_stock", "branch_stock", "current_stock", "stock"]) {
            const n = typeof item[key] === "number" && isFinite(item[key]) ? item[key] : Number(item[key]);
            if (!isNaN(n) && n > 0) return n;
          }
          return 0;
        };
        availableProducts = raw.map((item) => ({ ...item, available_stock: stockOf(item) })).filter((item) => item.available_stock > 0);
      } else {
        const data = await apiService.getWarehouseStocks(token, source.id);
        const catalog = new Map(products.map((item) => [String(item.id), item]));
        availableProducts = (data?.stocks?.data ?? []).filter((stock) => Number(stock.current_stock) > 0).map((stock) => {
          const catalogProduct = catalog.get(String(stock.product_id)) ?? {};
          return { ...catalogProduct, ...stock.product, base_unit: catalogProduct.base_unit, available_stock: stock.current_stock };
        });
      }
      setTransferProducts(availableProducts.filter((item) => item.track_stock && item.stock_mode !== "from_components"));
    } catch (err) {
      setError(err.message || "Could not load products with stock at the selected source.");
    } finally { setTransferProductsLoading(false); }
  }

  async function loadAdjustVariants(productId) {
    setAdjustVariants([]);
    if (!productId) return;
    try {
      const data = await apiService.getVariants(token, Number(productId));
      const list = Array.isArray(data) ? data : data?.variants ?? [];
      setAdjustVariants(list.filter((variant) => variant.status === "active"));
    } catch { setAdjustVariants([]); }
  }

  async function loadPurchaseDetail(purchaseId) {
    try {
      const data = await apiService.getPurchase(token, purchaseId);
      setViewingPurchase(data.purchase || data);
    } catch (err) {
      setError(err.message || "Could not load purchase details.");
    }
  }

  async function refreshWarehouse() {
    const [stockData, movementData] = await Promise.all([
      apiService.getWarehouseStocks(token, selectedWarehouse),
      apiService.getWarehouseMovements(token, selectedWarehouse),
    ]);
    setWarehouseStocks(stockData?.stocks?.data ?? []);
    setWarehouseMovements(movementData?.data ?? []);
  }

  function parseLocation(value) {
    const [type, id] = value.split(":");
    return { type, id: Number(id) };
  }

  function updateLine(setLines, lines, index, key, value, onProductChange = loadProductVariants) {
    setLines(lines.map((line, position) => position === index
      ? { ...line, [key]: value, ...(key === "product_id" ? { variant_id: "" } : {}) }
      : line));
    if (key === "product_id") onProductChange(value);
  }

  function lastPurchaseCost(product) {
    return product?.cost_price;
  }

  function changePurchaseUnit(index, product, productUnitId) {
    setPurchaseLines((lines) => lines.map((line, position) => position === index
      ? { ...line, product_unit_id: productUnitId, unit_cost: lastPurchaseCost(product) ?? "" }
      : line));
  }

  /** Runs an API action with shared saving/notice/error handling. Resolves true on success. */
  async function submit(action, successMessage) {
    setSaving(true); setError(""); setNotice("");
    try {
      await action();
      setNotice(successMessage);
      await loadList(true);
      return true;
    } catch (err) {
      setError(err.message || "The operation failed.");
      return false;
    } finally { setSaving(false); }
  }

  /* ----- warehouses & suppliers ----- */
  function startEditWarehouse(item) {
    setEditingWarehouseId(item.id);
    setWarehouseForm({ name: item.name, code: item.code || "", address: item.address || "", phone: item.phone || "" });
    openModal("warehouse");
  }

  function openModal(name) { setError(""); setNotice(""); setModal(name); }
  function closeModal() {
    setModal(null); setError("");
    setEditingWarehouseId(null); setEditingSupplierId(null);
    setWarehouseForm(emptyWarehouse); setSupplierForm(emptySupplier);
  }
  function closeReturn() { setSelectedPurchase(null); setReturnForm(emptyReturn); setError(""); }

  async function createWarehouse(event) {
    event.preventDefault();
    const ok = await submit(() => editingWarehouseId
      ? apiService.updateWarehouse(token, editingWarehouseId, warehouseForm)
      : apiService.createWarehouse(token, warehouseForm), editingWarehouseId ? "Warehouse updated." : "Warehouse created.");
    // Keep what the person typed if saving failed, so nothing is lost.
    if (ok) closeModal();
  }

  function startEditSupplier(supplier) {
    setEditingSupplierId(supplier.id);
    setSupplierForm({
      name: supplier.name, code: supplier.code || "", phone: supplier.phone || "", contact_person: supplier.contact_person || "",
      email: supplier.email || "", address: supplier.address || "", tax_id: supplier.tax_id || "",
    });
    openModal("supplier");
  }

  async function createSupplier(event) {
    event.preventDefault();
    const ok = await submit(() => editingSupplierId
      ? apiService.updateSupplier(token, editingSupplierId, supplierForm)
      : apiService.createSupplier(token, supplierForm), editingSupplierId ? "Supplier updated." : "Supplier added.");
    if (ok) closeModal();
  }

  /* ----- warehouse stock adjustments ----- */
  async function submitAdjustment(event) {
    event.preventDefault();
    const amount = Number(adjust.quantity);
    if (!adjust.product_id || !amount) return setError("Choose a product and enter a quantity.");
    if (adjustType === "write_off" && amount < 0) return setError("Enter the written-off quantity as a positive number.");
    if (adjustType === "write_off" && selectedAdjustStock && amount > Number(selectedAdjustStock.current_stock)) {
      return setError(`You can't write off more than the ${fmt(selectedAdjustStock.current_stock)} in stock.`);
    }
    if (adjustVariants.length > 0 && !adjust.variant_id) return setError("Choose a variant.");
    const ok = await submit(async () => {
      await apiService.adjustWarehouseStock(token, selectedWarehouse, {
        product_id: Number(adjust.product_id),
        variant_id: adjust.variant_id ? Number(adjust.variant_id) : null,
        type: adjustType,
        ...(adjustType === "write_off" ? { reason: adjust.reason } : {}),
        quantity: adjust.quantity.trim(),
        note: adjust.note.trim() || undefined,
      });
      await refreshWarehouse();
      setAdjust({ ...emptyAdjust, type: adjustType });
      setAdjustVariants([]);
    }, adjustType === "write_off" ? "Write-off recorded." : "Stock corrected.");
    if (ok) setModal(null);
  }

  /* ----- purchases ----- */
  async function createPurchase(event) {
    event.preventDefault();
    if (!purchase.location || !purchaseLines.length || purchaseLines.some((line) => !line.product_id || !line.quantity || line.unit_cost === "")) return setError("Choose a receiving location and complete every product line.");
    const location = parseLocation(purchase.location);
    const ok = await submit(() => apiService.createPurchase(token, {
      supplier_id: Number(purchase.supplier_id), location_type: location.type, location_id: location.id,
      items: purchaseLines.map((line) => {
        const product = products.find((item) => String(item.id) === line.product_id);
        return { product_id: Number(product.id), product_unit_id: Number(line.product_unit_id || defaultUnitId(product, "is_purchasable")), variant_id: line.variant_id ? Number(line.variant_id) : null, quantity: Number(line.quantity), unit_cost: Number(line.unit_cost) };
      }),
    }), "Purchase draft created. Receive it to add stock.");
    if (ok) {
      setPurchase({ supplier_id: "", location: "" });
      setPurchaseLines([emptyPurchaseLine]);
      setModal(null);
    }
  }

  async function submitReturn(event) {
    event.preventDefault();
    const items = returnForm.items.filter((i) => i.quantity && Number(i.quantity) > 0);
    if (!returnForm.reason.trim()) return setError("Add a reason for the return.");
    if (items.length === 0) return setError("Enter a quantity for at least one item.");
    const tooMany = items.find((i) => Number(i.quantity) > Number(selectedPurchase.items?.find((p) => p.id === i.purchase_item_id)?.quantity ?? Infinity));
    if (tooMany) return setError("You can't return more than was purchased.");
    const ok = await submit(() => apiService.createSupplierReturn(token, {
      purchase_id: selectedPurchase.id, reason: returnForm.reason, notes: returnForm.notes, items,
    }), "Return submitted for approval.");
    if (ok) { setSelectedPurchase(null); setReturnForm(emptyReturn); }
  }

  /* ----- transfers ----- */
  function stockLimit(line) {
    const product = transferProducts.find((item) => String(item.id) === line.product_id);
    if (!product) return null;
    if (product.stock_mode === "from_variants") {
      const variant = (variantsByProduct[product.id] ?? []).find((v) => String(v.id) === line.variant_id);
      const baseStock = variant ? finiteOrNull(variant.current_stock) : null;
      const factor = Number(productUnit(product, line.product_unit_id)?.conversion_factor ?? 1);
      return baseStock === null || factor <= 0 ? null : baseStock / factor;
    }
    const baseStock = finiteOrNull(product.available_stock);
    const factor = Number(productUnit(product, line.product_unit_id)?.conversion_factor ?? 1);
    return baseStock === null || factor <= 0 ? null : baseStock / factor;
  }

  async function createTransfer(event) {
    event.preventDefault();
    if (!transfer.source || !transfer.destination || !transferLines.length || transferLines.some((line) => !line.product_id || !line.quantity)) return setError("Choose source, destination, and complete every product line.");
    if (transfer.source === transfer.destination) return setError("Source and destination must be different locations.");
    for (const line of transferLines) {
      const product = transferProducts.find((item) => String(item.id) === line.product_id);
      if (product?.stock_mode === "from_variants" && !line.variant_id) return setError(`Choose a variant for ${product.name}.`);
      const limit = stockLimit(line);
      if (limit !== null && Number(line.quantity) > limit) return setError(`${product?.name}: only ${fmt(limit)} available at the source.`);
    }
    const source = parseLocation(transfer.source); const destination = parseLocation(transfer.destination);
    const ok = await submit(() => apiService.createStockTransfer(token, {
      source_type: source.type, source_id: source.id, destination_type: destination.type, destination_id: destination.id,
      note: transfer.note,
      items: transferLines.map((line) => {
        const product = transferProducts.find((item) => String(item.id) === line.product_id);
        return { product_id: Number(product.id), product_unit_id: Number(line.product_unit_id || defaultUnitId(product, "is_sellable")), variant_id: line.variant_id ? Number(line.variant_id) : null, quantity: Number(line.quantity) };
      }),
    }), "Transfer draft created. Dispatch it to move stock into transit.");
    if (ok) {
      setTransfer({ source: "", destination: "", note: "" });
      setTransferProducts([]);
      setTransferLines([emptyTransferLine]);
      setVariantsByProduct({});
      setModal(null);
    }
  }

  /* ----- early exits ----- */
  if (!featureEnabled) {
    return <div className="w-full"><section className="card p-6"><h1 className="font-display text-2xl font-semibold">{title}</h1><p className="mt-2 text-sm text-charcoal/60">Warehouses, purchases, and transfers require the Inventory and Branches modules on a plan with an active branch.</p></section></div>;
  }

  if (!hasPagePermission) {
    return (
      <div className="w-full"><section className="card p-6">
        <h1 className="font-display text-2xl font-semibold text-charcoal">{title}</h1>
        <p role="alert" className="mt-2 text-sm text-charcoal/60">You don't have permission to view this page. Ask an administrator to grant you access.</p>
      </section></div>
    );
  }

  /* ----- derived, filtered lists ----- */
  const visibleWarehouses = warehouses.filter((item) => matches(query, item.name, item.code));
  const visibleSuppliers = suppliers.filter((item) => matches(query, item.name, item.phone, item.email, item.contact_person));
  const visibleStocks = warehouseStocks.filter((stock) => matches(query, stock.product?.name, stock.product?.sku));
  const rowStatuses = [...new Set(rows.map((item) => item.status).filter(Boolean))];
  const visibleRows = rows.filter((item) => (statusFilter === "all" || item.status === statusFilter) && (section === "purchases"
    ? matches(query, `#${item.id}`, item.supplier?.name, item.status)
    : matches(query, `#${item.id}`, item.status, locationLabel(item.source_type, item.source_id, branches, warehouses), locationLabel(item.destination_type, item.destination_id, branches, warehouses))));
  const listIsFiltered = query.trim() !== "" || statusFilter !== "all";
  const anyModalOpen = Boolean(modal || selectedPurchase || viewingPurchase);
  const headerAction = listLoading ? null
    : section === "warehouses" && can("inventory.warehouses.create") ? <button type="button" className="btn-primary" onClick={() => openModal("warehouse")}>Add warehouse</button>
      : section === "suppliers" && can("suppliers.create") ? <button type="button" className="btn-primary" onClick={() => openModal("supplier")}>Add supplier</button>
        : section === "purchases" && can("inventory.purchases.create") ? <button type="button" className="btn-primary" onClick={() => openModal("purchase")}>New purchase</button>
          : section === "transfers" && canCreateTransfer ? <button type="button" className="btn-primary" onClick={() => openModal("transfer")}>New transfer</button>
            : null;

  return (
    <div className="w-full space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-olive">Inventory logistics</p>
        <h1 className="mt-1 font-display text-2xl font-semibold text-charcoal">{title}</h1>
        <p className="mt-1 text-sm text-charcoal/60">Shared products, stock balances by location, and auditable receiving and transfers.</p>
        </div>
        {headerAction}
      </header>

      <div ref={alertRef} className="sticky top-2 z-10 space-y-2 empty:hidden">
        {error && !anyModalOpen && (
          <div role="alert" className="flex items-start justify-between gap-3 rounded-field bg-coral/10 p-3 text-sm text-coral shadow-sm">
            <span>{error}</span>
            <button type="button" className="shrink-0 font-medium underline" onClick={() => setError("")}>Dismiss</button>
          </div>
        )}
        {notice && !anyModalOpen && (
          <div role="status" className="flex items-start justify-between gap-3 rounded-field bg-softlime/30 p-3 text-sm text-olive-dark shadow-sm">
            <span>{notice}</span>
            <button type="button" className="shrink-0 font-medium underline" onClick={() => setNotice("")}>Dismiss</button>
          </div>
        )}
      </div>

      {/* ================= MODALS (outside skeleton so they survive list refreshes) ================= */}
      {modal === "warehouse" && (can("inventory.warehouses.create") || (editingWarehouseId && can("inventory.warehouses.edit"))) && (
        <Modal title={editingWarehouseId ? "Edit warehouse" : "Add a warehouse"} onClose={closeModal} error={error} onDismissError={() => setError("")} busy={saving}>
            <form onSubmit={createWarehouse} className="grid gap-3 sm:grid-cols-2">
              <Field label="Name"><input className={fieldClass} placeholder="e.g. Main warehouse" required value={warehouseForm.name} onChange={(e) => setWarehouseForm({ ...warehouseForm, name: e.target.value })} /></Field>
              <Field label="Code" hint="Optional"><input className={fieldClass} placeholder="e.g. WH-01" value={warehouseForm.code} onChange={(e) => setWarehouseForm({ ...warehouseForm, code: e.target.value })} /></Field>
              <Field label="Address" hint="Optional"><input className={fieldClass} value={warehouseForm.address} onChange={(e) => setWarehouseForm({ ...warehouseForm, address: e.target.value })} /></Field>
              <Field label="Phone" hint="Optional"><input className={fieldClass} type="tel" value={warehouseForm.phone} onChange={(e) => setWarehouseForm({ ...warehouseForm, phone: e.target.value })} /></Field>
              <div className="flex justify-end gap-2 sm:col-span-2">
                <button type="button" className="btn-secondary" onClick={closeModal} disabled={saving}>Cancel</button>
                <button className="btn-primary" disabled={saving}>{saving ? "Saving…" : editingWarehouseId ? "Save warehouse" : "Add warehouse"}</button>
              </div>
            </form>
            </Modal>
      )}

      {selectedWarehouse && canAdjustWarehouse && modal === "adjust" && (
        <Modal title={`Adjust stock · ${selectedWarehouseRecord?.name ?? "Warehouse"}`} onClose={closeModal} error={error} onDismissError={() => setError("")} busy={saving}>
          <form onSubmit={submitAdjustment} className="grid gap-3 sm:grid-cols-2">
            {adjustTypes.length > 1 && (
              <div className="flex gap-2 sm:col-span-2" role="group" aria-label="Adjustment type">
                {adjustTypes.map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={adjustType === value} onClick={() => setAdjust({ ...adjust, type: value })}
                    className={adjustType === value ? "btn-primary py-1.5 text-sm" : "btn-secondary py-1.5 text-sm"}>{label}</button>
                ))}
              </div>
            )}
            <p className="text-xs text-charcoal/55 sm:col-span-2">
              {adjustType === "write_off" ? "Write-off: removes damaged, expired, lost or stolen stock." : "Correction: fix a counting mistake. Use a positive number to add and a negative number to remove."}
            </p>
            <Field label="Product" hint={selectedAdjustStock ? `Current balance: ${fmt(selectedAdjustStock.current_stock)}` : warehouseStocks.length === 0 ? "No stock recorded here yet." : undefined}>
              <select className={fieldClass} required value={adjust.product_id}
                onChange={(e) => { setAdjust({ ...adjust, product_id: e.target.value, variant_id: "" }); loadAdjustVariants(e.target.value); }}>
                <option value="">Choose product</option>
                {warehouseStocks.map((stock) => (
                  <option key={stock.product_id} value={stock.product_id}>
                    {stock.product?.name} · {fmt(stock.current_stock)} in stock
                  </option>
                ))}
              </select>
            </Field>
            {adjustVariants.length > 0 && (
              <Field label="Variant">
                <select className={fieldClass} required value={adjust.variant_id} onChange={(e) => setAdjust({ ...adjust, variant_id: e.target.value })}>
                  <option value="">Choose variant</option>
                  {adjustVariants.map((variant) => <option key={variant.id} value={variant.id}>{variant.display_label}</option>)}
                </select>
              </Field>
            )}
            {adjustType === "write_off" && (
              <Field label="Reason">
                <select className={fieldClass} value={adjust.reason} onChange={(e) => setAdjust({ ...adjust, reason: e.target.value })}>
                  <option value="damage">Damaged</option><option value="expired">Expired</option>
                  <option value="lost">Lost</option><option value="theft">Theft</option><option value="other">Other (note required)</option>
                </select>
              </Field>
            )}
            <Field label="Quantity" hint={adjustType === "write_off" ? "Positive number to write off" : "Positive to add, negative to remove"}>
              <input className={fieldClass} type="number" step="0.0001" required value={adjust.quantity} onChange={(e) => setAdjust({ ...adjust, quantity: e.target.value })} />
            </Field>
            <Field label="Note" hint={adjustType === "write_off" && adjust.reason === "other" ? "Required for \u201COther\u201D" : "Optional"} className="sm:col-span-2">
              <input className={fieldClass} value={adjust.note} onChange={(e) => setAdjust({ ...adjust, note: e.target.value })}
              required={adjustType === "write_off" && adjust.reason === "other"} />
            </Field>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button type="button" className="btn-secondary" onClick={closeModal} disabled={saving}>Cancel</button>
              <button className="btn-primary" disabled={saving}>{saving ? "Saving…" : adjustType === "write_off" ? "Write off" : "Adjust"}</button>
            </div>
          </form>
        </Modal>
      )}

      {modal === "supplier" && (can("suppliers.create") || (editingSupplierId && can("suppliers.edit"))) && (
        <Modal title={editingSupplierId ? "Edit supplier" : "Add a supplier"} onClose={closeModal} error={error} onDismissError={() => setError("")} busy={saving}>
          <form onSubmit={createSupplier} className="grid gap-3 sm:grid-cols-2">
            <Field label="Supplier name"><input className={fieldClass} required value={supplierForm.name} onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })} /></Field>
            <Field label="Contact phone" hint="Optional"><input className={fieldClass} type="tel" value={supplierForm.phone} onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })} /></Field>
            <Field label="Contact person" hint="Optional"><input className={fieldClass} value={supplierForm.contact_person} onChange={(e) => setSupplierForm({ ...supplierForm, contact_person: e.target.value })} /></Field>
            <Field label="Email" hint="Optional"><input className={fieldClass} type="email" value={supplierForm.email} onChange={(e) => setSupplierForm({ ...supplierForm, email: e.target.value })} /></Field>
            <Field label="Address" hint="Optional" className="sm:col-span-2"><input className={fieldClass} value={supplierForm.address} onChange={(e) => setSupplierForm({ ...supplierForm, address: e.target.value })} /></Field>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button type="button" className="btn-secondary" onClick={closeModal} disabled={saving}>Cancel</button>
              <button className="btn-primary" disabled={saving}>{saving ? "Saving…" : editingSupplierId ? "Save supplier" : "Add supplier"}</button>
            </div>
          </form>
        </Modal>
      )}

      {modal === "purchase" && can("inventory.purchases.create") && (
        <Modal title="New purchase" size="max-w-3xl" onClose={closeModal} error={error} onDismissError={() => setError("")} busy={saving}>
          <form onSubmit={createPurchase} className="grid gap-3 sm:grid-cols-2">
            <Field label="Supplier" hint={suppliers.length === 0 ? "Add a supplier first on the Suppliers page." : undefined}>
              <select className={fieldClass} required value={purchase.supplier_id} onChange={(e) => setPurchase({ ...purchase, supplier_id: e.target.value })} disabled={lookupsLoading}>
                <option value="">Choose supplier</option>{suppliers.filter((item) => item.is_active !== false).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </Field>
            <Field label="Receive into">
              <select className={fieldClass} required value={purchase.location} onChange={(e) => setPurchase({ ...purchase, location: e.target.value })}>
                <option value="">Choose location</option>{locations.map((item) => <option key={`${item.type}:${item.id}`} value={`${item.type}:${item.id}`}>{item.label}</option>)}
              </select>
            </Field>
            <div className="space-y-3 sm:col-span-2">
              {purchaseLines.map((line, index) => {
                const product = products.find((item) => String(item.id) === line.product_id);
                const lineTotal = (Number(line.quantity) || 0) * (Number(line.unit_cost) || 0);
                return (
                  <div key={`purchase-line-${index}`} className="grid gap-2 rounded-field border border-charcoal/10 p-3 sm:grid-cols-5">
                    <Field label={`Product ${purchaseLines.length > 1 ? index + 1 : ""}`.trim()}>
                      <select className={fieldClass} required value={line.product_id} onChange={(e) => {
                        const productId = e.target.value;
                        const selected = products.find((item) => String(item.id) === productId);
                        const productUnitId = defaultUnitId(selected, "is_purchasable");
                        setPurchaseLines((lines) => lines.map((row, position) => position === index ? { ...row, product_id: productId, product_unit_id: productUnitId, variant_id: "", unit_cost: lastPurchaseCost(selected) ?? "" } : row));
                        loadProductVariants(productId);
                      }} disabled={lookupsLoading}>
                        <option value="">Choose product</option>{products.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.sku || "no SKU"}</option>)}
                      </select>
                    </Field>
                    <Field label="Purchase unit">
                      <select className={fieldClass} required disabled={!product || !unitsOf(product, "is_purchasable").length} value={line.product_unit_id} onChange={(e) => changePurchaseUnit(index, product, e.target.value)}>
                        {product && !unitsOf(product, "is_purchasable").length && <option value="">No purchase units enabled</option>}
                        {unitsOf(product, "is_purchasable").map((unit) => <option key={unit.id} value={unit.id}>{unitText(unit)}{unit.is_base ? " · base" : ""}</option>)}
                      </select>
                      {product && !unitsOf(product, "is_purchasable").length && <span className="block text-xs text-coral">Enable purchasing for a unit in the product’s unit settings.</span>}
                      {product && productUnit(product, line.product_unit_id) && <span className="block text-xs text-charcoal/50">1 {unitText(productUnit(product, line.product_unit_id))} = {fmt(productUnit(product, line.product_unit_id).conversion_factor)} {unitText(product.base_unit)}</span>}
                    </Field>
                    {product?.stock_mode === "from_variants" && (
                      <Field label="Variant">
                        <select className={fieldClass} required value={line.variant_id} onChange={(e) => {
                          const variantId = e.target.value;
                          setPurchaseLines((lines) => lines.map((row, position) => position === index ? { ...row, variant_id: variantId, unit_cost: lastPurchaseCost(product) ?? "" } : row));
                        }}>
                          <option value="">Choose variant</option>{(variantsByProduct[product.id] ?? []).map((variant) => <option key={variant.id} value={variant.id}>{variant.display_label}</option>)}
                        </select>
                      </Field>
                    )}
                    <Field label={`Quantity · ${unitText(productUnit(product, line.product_unit_id))}`} hint={product?.base_unit?.unit ? `Stock converts to ${unitText(product.base_unit)} automatically` : undefined}>
                      <input className={fieldClass} type="number" min={product?.blueprint?.capabilities?.decimal_quantities === false ? "1" : "0.0001"} step={product?.blueprint?.capabilities?.decimal_quantities === false ? "1" : "0.0001"} required value={numericInputValue(line.quantity)} onChange={(e) => updateLine(setPurchaseLines, purchaseLines, index, "quantity", e.target.value)} />
                    </Field>
                    <Field label="Purchase cost price (MMK)" hint={lineTotal > 0 ? `Line total: ${fmt(lineTotal)} MMK` : undefined}>
                      <input className={fieldClass} type="number" min="0" step="0.01" required value={numericInputValue(line.unit_cost)} onChange={(e) => updateLine(setPurchaseLines, purchaseLines, index, "unit_cost", e.target.value)} />
                      <span className="block text-xs text-charcoal/50">
                      {lastPurchaseCost(product) != null
                          ? `Previous Cost price: ${fmt(lastPurchaseCost(product))} MMK.`
                          : "No Cost price is saved for this product yet."}
                        {" "}Receiving this purchase updates the product’s Cost price.
                      </span>
                    </Field>
                    {purchaseLines.length > 1 && <button type="button" className="self-end text-left text-sm text-coral" onClick={() => setPurchaseLines(purchaseLines.filter((_, i) => i !== index))}>Remove line</button>}
                  </div>
                );
              })}
              <button type="button" className="btn-secondary text-sm" onClick={() => setPurchaseLines([...purchaseLines, emptyPurchaseLine])}>Add product line</button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
              <span className="text-sm text-charcoal/70">Total: {fmt(purchaseTotal)} MMK</span>
              <div className="flex gap-2">
                <button type="button" className="btn-secondary" onClick={closeModal} disabled={saving}>Cancel</button>
                <button className="btn-primary" disabled={saving}>{saving ? "Saving…" : "Save as draft"}</button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {modal === "transfer" && canCreateTransfer && (
        <Modal title="New transfer" size="max-w-3xl" onClose={closeModal} error={error} onDismissError={() => setError("")} busy={saving}>
          <form onSubmit={createTransfer} className="grid gap-3 sm:grid-cols-2">
            <Field label="From">
              <select className={fieldClass} required value={transfer.source} onChange={(e) => { const source = e.target.value; setTransfer({ ...transfer, source, destination: transfer.destination === source ? "" : transfer.destination }); loadTransferProducts(source); }} disabled={lookupsLoading}>
                <option value="">Choose source location</option>{locations.map((item) => <option key={`s-${item.type}:${item.id}`} value={`${item.type}:${item.id}`}>{item.label}</option>)}
              </select>
            </Field>
            <Field label="To">
              <select className={fieldClass} required value={transfer.destination} onChange={(e) => setTransfer({ ...transfer, destination: e.target.value })}>
                <option value="">Choose destination location</option>
                {destinationLocations
                  .filter((item) => `${item.type}:${item.id}` !== transfer.source)
                  .map((item) => (
                    <option key={`d-${item.type}:${item.id}`} value={`${item.type}:${item.id}`}>{item.label}</option>
                  ))}
              </select>
            </Field>
            <Field label="Note" hint="Optional" className="sm:col-span-2"><input className={fieldClass} value={transfer.note} onChange={(e) => setTransfer({ ...transfer, note: e.target.value })} /></Field>
            {!transfer.source && <p className="text-sm text-charcoal/55 sm:col-span-2">Choose where the stock is coming from to see what's available to move.</p>}
            {transfer.source && !transferProductsLoading && transferProducts.length === 0 && <p className="text-sm text-charcoal/55 sm:col-span-2">No products with available stock were found at this source location. Try a different source.</p>}
            <div className="space-y-3 sm:col-span-2">
              {transferLines.map((line, index) => {
                const product = transferProducts.find((item) => String(item.id) === line.product_id);
                const limit = stockLimit(line);
                return (
                  <div key={`transfer-line-${index}`} className="grid gap-2 rounded-field border border-charcoal/10 p-3 sm:grid-cols-4">
                    <Field label={`Product ${transferLines.length > 1 ? index + 1 : ""}`.trim()}>
                      <select className={fieldClass} required disabled={!transfer.source || transferProductsLoading} value={line.product_id} onChange={(e) => {
                        const productId = e.target.value;
                        const selected = transferProducts.find((item) => String(item.id) === productId);
                        setTransferLines((lines) => lines.map((row, position) => position === index ? { ...row, product_id: productId, product_unit_id: defaultUnitId(selected, "is_sellable"), variant_id: "" } : row));
                        loadTransferVariants(productId);
                      }}>
                        <option value="">{transferProductsLoading ? "Loading source stock…" : "Choose product"}</option>{transferProducts.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.sku || "no SKU"} · {fmt(item.available_stock)} {unitText(item.base_unit)} in stock</option>)}
                      </select>
                    </Field>
                    <Field label="Transfer unit">
                      <select className={fieldClass} required disabled={!product} value={line.product_unit_id} onChange={(e) => updateLine(setTransferLines, transferLines, index, "product_unit_id", e.target.value)}>
                        {allUnitsOf(product).map((unit) => <option key={unit.id} value={unit.id}>{unitText(unit)}{unit.is_base ? " · base" : ""}</option>)}
                      </select>
                      {product && productUnit(product, line.product_unit_id) && <span className="block text-xs text-charcoal/50">1 {unitText(productUnit(product, line.product_unit_id))} = {fmt(productUnit(product, line.product_unit_id).conversion_factor)} {unitText(product.base_unit)}</span>}
                    </Field>
                    {product?.stock_mode === "from_variants" && (
                      <Field label="Variant">
                        <select className={fieldClass} required value={line.variant_id} onChange={(e) => updateLine(setTransferLines, transferLines, index, "variant_id", e.target.value)}>
                          <option value="">Choose in-stock variant</option>{(variantsByProduct[product.id] ?? []).filter((variant) => Number(variant.current_stock) > 0).map((variant) => <option key={variant.id} value={variant.id}>{variant.display_label} · {fmt(variant.current_stock)} in stock</option>)}
                        </select>
                      </Field>
                    )}
                    <Field label={`Quantity · ${unitText(productUnit(product, line.product_unit_id))}`} hint={[limit !== null ? `Max ${fmt(limit)}` : null].filter(Boolean).join(" · ") || undefined}>
                      <input className={fieldClass} type="number" min={product?.blueprint?.capabilities?.decimal_quantities === false ? "1" : "0.0001"} max={limit ?? undefined} step={product?.blueprint?.capabilities?.decimal_quantities === false ? "1" : "0.0001"} required value={numericInputValue(line.quantity)} onChange={(e) => updateLine(setTransferLines, transferLines, index, "quantity", e.target.value)} />
                    </Field>
                    {transferLines.length > 1 && <button type="button" className="self-end text-left text-sm text-coral" onClick={() => setTransferLines(transferLines.filter((_, i) => i !== index))}>Remove line</button>}
                  </div>
                );
              })}
              <button type="button" className="btn-secondary text-sm" disabled={!transfer.source} onClick={() => setTransferLines([...transferLines, emptyTransferLine])}>Add product line</button>
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button type="button" className="btn-secondary" onClick={closeModal} disabled={saving}>Cancel</button>
              <button className="btn-primary" disabled={saving}>{saving ? "Saving…" : "Create transfer draft"}</button>
            </div>
          </form>
        </Modal>
      )}

      {listLoading ? <Skeleton /> : <>
        {section === "warehouses" && <>
          {warehouses.length > 0 && <SearchBox value={query} onChange={setQuery} placeholder="Search warehouses by name or code" />}
          <div className="card divide-y divide-charcoal/10">
            {warehouses.length === 0 && (
              <EmptyState title="No warehouses yet" hint={can("inventory.warehouses.create") ? "Use “Add warehouse” to create your first one and start holding stock outside your branches." : "Ask an administrator to add one."} />
            )}
            {warehouses.length > 0 && visibleWarehouses.length === 0 && <EmptyState title="No warehouses match your search" hint="Try a different name or code." />}
            {visibleWarehouses.map((item) => {
              const isSelected = selectedWarehouse === String(item.id);
              return (
                <div key={item.id} className={`flex flex-wrap items-center justify-between gap-3 p-4 ${isSelected ? "bg-softlime/20" : ""}`}>
                  <button type="button" aria-pressed={isSelected} className="min-w-0 flex-1 text-left"
                    onClick={() => { setSelectedWarehouse(String(item.id)); setWarehouseStocks([]); setWarehouseMovements([]); setAdjust(emptyAdjust); setAdjustVariants([]); setQuery(""); }}>
                    <strong>{item.name}</strong>
                    <small className="ml-2 text-charcoal/50">{item.code || "No code"}</small>
                    <span className="ml-2 align-middle"><StatusBadge status={item.is_active ? "active" : "inactive"} /></span>
                    <p className="text-sm text-charcoal/55">{item.stocks_count ?? 0} stocked products{isSelected ? " · Viewing stock below" : " · Select to view stock"}</p>
                  </button>
                  <div className="flex flex-wrap items-center gap-3">
                    {can("inventory.warehouses.edit") && <button type="button" className="text-sm text-olive" onClick={() => startEditWarehouse(item)}>Edit</button>}
                    {can("inventory.warehouses.edit") && (item.is_active
                      ? <ConfirmButton className="text-sm text-charcoal/60" confirmLabel="Deactivate" disabled={saving}
                        message="It won't be available for new purchases or transfers."
                        onConfirm={() => submit(() => apiService.updateWarehouse(token, item.id, { is_active: false }), "Warehouse deactivated.")}>Deactivate</ConfirmButton>
                      : <button type="button" className="text-sm text-charcoal/60" disabled={saving}
                        onClick={() => submit(() => apiService.updateWarehouse(token, item.id, { is_active: true }), "Warehouse activated.")}>Activate</button>)}
                  </div>
                </div>
              );
            })}
          </div>

          {!selectedWarehouse && warehouses.length > 0 && <p className="text-sm text-charcoal/55">Select a warehouse above to see its stock and recent movements.</p>}

          {selectedWarehouse && <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold text-charcoal">{selectedWarehouseRecord?.name ?? "Warehouse"} stock</h2>
              {canAdjustWarehouse && <button type="button" className="btn-primary" onClick={() => openModal("adjust")}>Adjust stock</button>}
            </div>
            {adjustTypes.length > 0 && !selectedIsActive && <p className="card p-4 text-sm text-charcoal/60">This warehouse is inactive. Activate it to adjust stock.</p>}

            <section className="card p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold">Warehouse stock</h2>
                {warehouseStocks.length > 5 && <SearchBox value={query} onChange={setQuery} placeholder="Search by product or SKU" />}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead><tr className="text-charcoal/50"><th scope="col" className="p-2">Product</th><th scope="col" className="p-2">SKU</th><th scope="col" className="p-2 text-right">Balance</th></tr></thead>
                  <tbody>{visibleStocks.map((stock) => <tr key={stock.id} className="border-t border-charcoal/10"><td className="p-2">{stock.product?.name}</td><td className="p-2">{stock.product?.sku || "—"}</td><td className="p-2 text-right tabular-nums">{fmt(stock.current_stock)}</td></tr>)}</tbody>
                </table>
                {warehouseStocks.length === 0 && <p className="py-4 text-sm text-charcoal/50">No stock recorded in this warehouse yet. Receive a purchase or transfer here to add some.</p>}
                {warehouseStocks.length > 0 && visibleStocks.length === 0 && <p className="py-4 text-sm text-charcoal/50">No products match your search.</p>}
              </div>
            </section>

            <section className="card p-5">
              <h2 className="mb-3 font-semibold">Recent stock movements</h2>
              <div className="space-y-2">
                {warehouseMovements.map((movement) => (
                  <div key={movement.id} className="flex flex-wrap justify-between gap-2 border-t border-charcoal/10 py-2 text-sm">
                    <span>{movement.product?.name}{movement.variant?.display_label ? ` · ${movement.variant.display_label}` : ""} <span className="text-charcoal/50">· {movement.movement_type.replaceAll("_", " ")}{movement.reason ? ` (${movement.reason})` : ""}</span></span>
                    <span className="tabular-nums">{fmt(movement.base_quantity)} {movement.product?.base_unit?.unit?.symbol || movement.product?.base_unit?.unit?.name || "base units"}</span>
                  </div>
                ))}
                {warehouseMovements.length === 0 && <p className="text-sm text-charcoal/50">No warehouse stock movements yet.</p>}
              </div>
            </section>
          </>}
        </>}

        {/* ================= SUPPLIERS ================= */}
        {section === "suppliers" && <>
          {suppliers.length > 0 && <SearchBox value={query} onChange={setQuery} placeholder="Search suppliers by name, phone or email" />}
          <div className="card divide-y divide-charcoal/10">
            {suppliers.length === 0 && <EmptyState title="No suppliers yet" hint={can("suppliers.create") ? "Use “Add supplier” so you can record purchases from them." : "Ask an administrator to add one."} />}
            {suppliers.length > 0 && visibleSuppliers.length === 0 && <EmptyState title="No suppliers match your search" hint="Try a different name, phone or email." />}
            {visibleSuppliers.map((supplier) => (
              <div key={supplier.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <span>
                  <strong className="font-medium">{supplier.name}</strong>
                  <span className="ml-2 align-middle"><StatusBadge status={supplier.is_active ? "active" : "inactive"} /></span>
                  <p className="text-sm text-charcoal/50">{supplier.phone || supplier.email || "No contact saved"}</p>
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  {can("suppliers.edit") && <button type="button" className="text-sm text-olive" onClick={() => startEditSupplier(supplier)}>Edit</button>}
                  {can("suppliers.edit") && (supplier.is_active
                    ? <ConfirmButton className="text-sm text-charcoal/60" confirmLabel="Deactivate" disabled={saving}
                      message="They won't be selectable for new purchases."
                      onConfirm={() => submit(() => apiService.updateSupplier(token, supplier.id, { is_active: false }), "Supplier deactivated.")}>Deactivate</ConfirmButton>
                    : <button type="button" className="text-sm text-charcoal/60" disabled={saving}
                      onClick={() => submit(() => apiService.updateSupplier(token, supplier.id, { is_active: true }), "Supplier activated.")}>Activate</button>)}
                </div>
              </div>
            ))}
          </div>
        </>}

        {/* ================= PURCHASES ================= */}
        {section === "purchases" && <>
          {rows.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <SearchBox value={query} onChange={setQuery} placeholder="Search by number, supplier or status" />
              <FilterChips options={rowStatuses} value={statusFilter} onChange={setStatusFilter} />
            </div>
          )}
          <div className="space-y-3">
            {rows.length === 0 && <div className="card"><EmptyState title="No purchases recorded" hint={can("inventory.purchases.create") ? "Use \u201CNew purchase\u201D to create a draft. Stock is added when you receive it." : undefined} /></div>}
            {rows.length > 0 && visibleRows.length === 0 && listIsFiltered && (
              <div className="card"><EmptyState title="No purchases match your filters"><button type="button" className="btn-secondary text-sm" onClick={() => { setQuery(""); setStatusFilter("all"); }}>Clear filters</button></EmptyState></div>
            )}
            {visibleRows.map((item) => (
              <article key={item.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <strong>Purchase #{item.id}</strong> <StatusBadge status={item.status} />
                  <p className="text-sm text-charcoal/60">{item.supplier?.name} · {locationLabel(item.location_type, item.location_id, branches, warehouses)} · {item.items?.length ?? 0} line(s)</p>
                  <p className="text-xs text-charcoal/50 tabular-nums">{fmt(item.total_amount)} MMK</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="text-sm text-olive" onClick={() => loadPurchaseDetail(item.id)}>View</button>
                  {item.status === "draft" && can("inventory.purchases.edit") && (
                    <ConfirmButton confirmLabel="Receive stock" disabled={saving} message="This adds the stock to the location."
                      onConfirm={() => submit(() => apiService.receivePurchase(token, item.id), "Purchase received; location stock updated.")}>Receive stock</ConfirmButton>
                  )}
                  {item.status === "received" && can("suppliers.create") && (
                    <button className="btn-secondary" disabled={saving} onClick={() => { setSelectedPurchase(item); setReturnForm({ reason: "", notes: "", items: item.items?.map((i) => ({ purchase_item_id: i.id, quantity: "" })) ?? [] }); }}>Return</button>
                  )}
                </div>
              </article>
            ))}
          </div>

          {selectedPurchase && (
            <Modal title={`Return items from Purchase #${selectedPurchase.id}`} size="max-w-3xl" onClose={closeReturn} error={error} onDismissError={() => setError("")} busy={saving}>
            <form onSubmit={submitReturn} className="grid gap-3 sm:grid-cols-2">
              <Field label="Reason for return"><input className={fieldClass} required value={returnForm.reason} onChange={(e) => setReturnForm({ ...returnForm, reason: e.target.value })} /></Field>
              <Field label="Notes" hint="Optional"><input className={fieldClass} value={returnForm.notes} onChange={(e) => setReturnForm({ ...returnForm, notes: e.target.value })} /></Field>
              <div className="space-y-2 sm:col-span-2">
                <p className="text-xs text-charcoal/55">Enter a quantity only for the items you're returning. Leave the rest blank.</p>
                {returnForm.items.map((item, index) => {
                  const original = selectedPurchase.items?.find((i) => i.id === item.purchase_item_id);
                  return (
                    <div key={item.purchase_item_id ?? index} className="grid items-end gap-2 rounded-field border border-charcoal/10 p-3 sm:grid-cols-3">
                      <span className="text-sm text-charcoal/70">{original?.product?.name || "Unknown item"}<span className="block text-xs text-charcoal/50">Purchased: {fmt(original?.quantity)}</span></span>
                      <Field label="Quantity to return">
                        <input type="number" min="0.0001" max={original?.quantity} step="0.0001" className={fieldClass} value={item.quantity}
                          onChange={(e) => setReturnForm({ ...returnForm, items: returnForm.items.map((i, iidx) => iidx === index ? { ...i, quantity: e.target.value } : i) })} />
                      </Field>
                      <button type="button" className="text-left text-sm text-coral" onClick={() => setReturnForm({ ...returnForm, items: returnForm.items.filter((_, i) => i !== index) })}>Remove</button>
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-end gap-2 sm:col-span-2">
                <button type="button" className="btn-secondary" onClick={closeReturn} disabled={saving}>Cancel</button>
                <button className="btn-primary" disabled={saving || returnForm.items.filter((i) => Number(i.quantity) > 0).length === 0}>{saving ? "Submitting…" : "Submit return"}</button>
              </div>
            </form>
            </Modal>
          )}

          {viewingPurchase && (
            <Modal title={`Purchase #${viewingPurchase.id}`} size="max-w-3xl" backdropClose onClose={() => setViewingPurchase(null)}>
            <section>
              <div className="mb-4 flex items-start justify-between">
                <div>
                  <p><StatusBadge status={viewingPurchase.status} /></p>
                  <p className="text-sm text-charcoal/60">{viewingPurchase.supplier?.name} · {locationLabel(viewingPurchase.location_type, viewingPurchase.location_id, branches, warehouses)}</p>
                  <p className="text-xs text-charcoal/50 tabular-nums">{fmt(viewingPurchase.total_amount)} MMK</p>
                </div>
              </div>
              <div className="mb-4 text-sm">
                <p className="text-charcoal/50">Created by: {viewingPurchase.creator?.name || "—"}</p>
                {viewingPurchase.received_by && <p className="text-charcoal/50">Received by: {viewingPurchase.receiver?.name || "—"} · {viewingPurchase.received_at ? new Date(viewingPurchase.received_at).toLocaleString() : "—"}</p>}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead><tr className="text-charcoal/50"><th scope="col" className="p-2">Product</th><th scope="col" className="p-2">Variant</th><th scope="col" className="p-2 text-right">Quantity</th><th scope="col" className="p-2 text-right">Unit cost</th><th scope="col" className="p-2 text-right">Line total</th></tr></thead>
                  <tbody>{Array.isArray(viewingPurchase.items) ? viewingPurchase.items.map((item) => <tr key={item.id} className="border-t border-charcoal/10"><td className="p-2">{item.product?.name}</td><td className="p-2">{item.variant?.attributes || "—"}</td><td className="p-2 text-right tabular-nums">{fmt(item.quantity)}</td><td className="p-2 text-right tabular-nums">{fmt(item.unit_cost)}</td><td className="p-2 text-right tabular-nums">{fmt(item.line_total)}</td></tr>) : null}</tbody>
                </table>
              </div>
            </section>
            </Modal>
          )}
        </>}

        {/* ================= TRANSFERS ================= */}
        {section === "transfers" && <>
          {can("inventory.transfers.create") && !canCreateTransfer && <p className="card p-4 text-sm text-charcoal/60">To create transfers, you also need Branches View, Products View, and Product Variants View permissions.</p>}

          {canViewTransfers ? <>
            {rows.length > 0 && (
              <div className="flex flex-wrap items-center gap-3">
                <SearchBox value={query} onChange={setQuery} placeholder="Search by number, location or status" />
                <FilterChips options={rowStatuses} value={statusFilter} onChange={setStatusFilter} />
              </div>
            )}
            <div className="space-y-3">
              {rows.length === 0 && <div className="card"><EmptyState title="No transfers recorded" hint={canCreateTransfer ? "Use “New transfer” to move stock between locations." : undefined} /></div>}
              {rows.length > 0 && visibleRows.length === 0 && listIsFiltered && (
                <div className="card"><EmptyState title="No transfers match your filters"><button type="button" className="btn-secondary text-sm" onClick={() => { setQuery(""); setStatusFilter("all"); }}>Clear filters</button></EmptyState></div>
              )}
              {visibleRows.map((item) => (
                <article key={item.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <strong>Transfer #{item.id}</strong> <StatusBadge status={item.status} />
                    <p className="text-sm text-charcoal/60">{locationLabel(item.source_type, item.source_id, destinationBranches.length ? destinationBranches : branches, warehouses)} → {locationLabel(item.destination_type, item.destination_id, destinationBranches.length ? destinationBranches : branches, warehouses)}</p>
                    <p className="text-xs text-charcoal/50">{item.items?.map((line) => `${line.product?.name} × ${line.quantity} ${line.product_unit?.unit?.symbol || line.product_unit?.unit?.name || ""}`).join(", ")}</p>
                  </div>
                  <div className="flex gap-2">
                    {item.status === "draft" && can("inventory.transfers.edit") && canDispatchTransfer(item) && (
                      <ConfirmButton confirmLabel="Dispatch" disabled={saving} message="Stock leaves the source now."
                        onConfirm={() => submit(() => apiService.dispatchStockTransfer(token, item.id), "Dispatched. Stock is in transit.")}>Dispatch</ConfirmButton>
                    )}

                    {item.status === "in_transit" && can("inventory.transfers.edit") && (
                      canReceiveTransfer(item) ? (
                        <ConfirmButton confirmLabel="Receive" disabled={saving} message="Stock is added to the destination."
                          onConfirm={() => submit(() => apiService.receiveStockTransfer(token, item.id), "Received. Destination stock updated.")}>Receive</ConfirmButton>
                      ) : (
                        <span className="text-xs text-charcoal/50">
                          Waiting for {locationLabel(item.destination_type, item.destination_id, destinationBranches, warehouses)} to receive
                        </span>
                      )
                    )}
                  </div>
                </article>
              ))}
            </div>
          </> : <p className="card p-4 text-sm text-charcoal/60">Transfer history requires the Inventory Transfers View permission.</p>}
        </>}
      </>}
    </div>
  );
}
