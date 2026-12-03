import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { createPortal } from "react-dom";
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Layers,
  MoreVertical,
  Package,
  Pencil,
  Plus,
  QrCode,
  Search,
  X,
} from "lucide-react";
import apiService, { API_BASE_URL } from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import ShoppilotLoader from "../../components/ShoppilotLoader";
import PlanUsage from "../../components/PlanUsage";
import useInventoryBranch from "../hooks/useInventoryBranch";
import BranchStockSelector from "../components/BranchStockSelector";
import OfflineCatalogSync from "../../features/sales/OfflineCatalogSync";
import { getOfflineCatalog } from "../../features/sales/offlineModuleData";

/* ------------------------------------------------------------------ */
/* Config                                                              */
/* ------------------------------------------------------------------ */
function getRoutes(accountCode) {
  return {
    create: `/${accountCode}/v1/products/create`,
    detail: (id) => `/${accountCode}/v1/products/${id}`,
    bundle: (id) => `/${accountCode}/v1/products/${id}/bundles`,
    edit: (id) => `/${accountCode}/v1/products/${id}/edit`,
    variants: (id) => `/${accountCode}/v1/products/${id}/variants`,
    label: (id) => `/${accountCode}/v1/products/${id}/label`,
  };
}

// Laravel serves uploaded files from <origin>/storage/...
const STORAGE_BASE = `${API_BASE_URL.replace(/\/api\/?$/, "")}/storage/`;

// sort_by values are whitelisted server-side: created_at | name | current_stock
const SORT_OPTIONS = [
  { value: "newest", label: "Newest first", sort_by: "created_at", sort_dir: "desc" },
  { value: "name_asc", label: "Name (A–Z)", sort_by: "name", sort_dir: "asc" },
  { value: "name_desc", label: "Name (Z–A)", sort_by: "name", sort_dir: "desc" },
  { value: "stock_asc", label: "Stock: low to high", sort_by: "current_stock", sort_dir: "asc" },
  { value: "stock_desc", label: "Stock: high to low", sort_by: "current_stock", sort_dir: "desc" },
];

const STATUS_TABS = [
  { value: "", label: "All" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "archived", label: "Archived" },
];

/* ------------------------------------------------------------------ */
/* Normalizer — the only place that knows backend field names          */
/* ------------------------------------------------------------------ */
function normalizeProduct(p) {
  // Products with variants sell at variant prices (min–max across variants);
  // otherwise use the base unit's selling price.
  const hasVariantPrice =
    Number(p.variants_count ?? 0) > 0 && p.variants_min_selling_price != null;
  const basePrice = p.base_unit?.selling_price;
  const price = hasVariantPrice
    ? Number(p.variants_min_selling_price)
    : basePrice != null
    ? Number(basePrice)
    : null;
  const priceMax = hasVariantPrice ? Number(p.variants_max_selling_price) : price;

  return {
    id: p.id,
    name: p.name,
    sku: p.sku ?? "—",
    price,
    priceMax,
    // available_stock is derived from product_stocks and the requested branch scope.
    stock: Number(p.available_stock ?? 0),
    tracksStock: p.track_stock !== false,
    // base_unit is a product_units row → its `unit` holds name/symbol
    unit: p.base_unit?.unit?.symbol ?? p.base_unit?.unit?.name ?? "",
    image: p.image_url ?? (p.image_path ? STORAGE_BASE + p.image_path : null),
    status: p.status ?? "active",
    isBundle: p.product_type === "bundle",
    isVariant: p.product_type === "variant",
    allowsVariants: Boolean(p.blueprint?.capabilities?.variants),
  };
}

const formatMMK = (n) => `${Number(n).toLocaleString("en-US")} MMK`;
const formatPrice = (min, max) =>
  max != null && max > min
    ? `${Number(min).toLocaleString("en-US")}–${formatMMK(max)}`
    : formatMMK(min);
const formatStock = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 4 });

// categories/brands come back as { categories: [...] } / { brands: [...] }
function toList(res, key) {
  const d = res?.[key] ?? res?.data ?? res;
  if (Array.isArray(d)) return d;
  return Array.isArray(d?.data) ? d.data : [];
}

/* ------------------------------------------------------------------ */
/* Small hooks                                                         */
/* ------------------------------------------------------------------ */
function useDebounced(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */
function FilterSelect({ value, onChange, children, label }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="field-input w-auto min-w-[9rem] cursor-pointer py-2"
    >
      {children}
    </select>
  );
}

function ProductThumb({ src, alt, size = 12 }) {
  const [failed, setFailed] = useState(false);
  const box = size === 12 ? "h-12 w-12" : "h-14 w-14";
  if (!src || failed) {
    return (
      <div className={`flex ${box} shrink-0 items-center justify-center rounded-lg bg-charcoal/5 text-charcoal/40`}>
        <Package size={20} />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${box} shrink-0 rounded-lg border border-charcoal/10 object-cover`}
    />
  );
}

function StatusBadge({ status }) {
  if (status === "active") return <span className="badge-active">Active</span>;
  if (status === "inactive") return <span className="badge-inactive">Inactive</span>;
  return <span className="badge-neutral capitalize">{status}</span>;
}

function StockCell({ product }) {
  if (!product.tracksStock) return <span className="text-charcoal/40">Not tracked</span>;
  if (product.stock <= 0) return <span className="font-medium text-coral">Out of stock</span>;
  return <span>{formatStock(product.stock)} {product.unit}</span>;
}

function StatusToggle({ product, busy, onToggle }) {
  const on = product.status === "active";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={`${on ? "Deactivate" : "Activate"} ${product.name}`}
      disabled={busy}
      onClick={() => onToggle(product)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-olive/40 disabled:opacity-50 ${on ? "bg-olive-dark" : "bg-charcoal/25"}`}
    >
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${on ? "left-[18px]" : "left-0.5"}`} />
    </button>
  );
}

function RowMenu({ product, can, onArchive, onRestore }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const btnRef = useRef(null);
  const menuRef = useRef(null);
  const { pathname } = useLocation();
  const accountCode = pathname.split("/")[1];
  const ROUTES = getRoutes(accountCode);

  const close = useCallback(() => setOpen(false), []);

  // Keep the portalled menu pinned to its button while the page scrolls or resizes.
  useEffect(() => {
    if (!open) return;

    function updatePosition() {
      const btn = btnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const menuWidth = 176; // matches w-44 below
      const menuHeight = menuRef.current?.offsetHeight ?? 160;
      const openUpward = window.innerHeight - rect.bottom < menuHeight + 12;

      setCoords({
        top: openUpward ? rect.top - menuHeight - 4 : rect.bottom + 4,
        left: Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8)),
      });
    }

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  // Outside click and Escape close the menu; Escape returns focus to the trigger.
  useEffect(() => {
    if (!open) return;
    function handleClick(e) {
      if (btnRef.current?.contains(e.target)) return;
      if (menuRef.current?.contains(e.target)) return;
      close();
    }
    function handleKey(e) {
      if (e.key === "Escape") { close(); btnRef.current?.focus(); }
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open, close]);

  const itemClass =
    "flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-charcoal hover:bg-warmcream";

  const canEdit = can("products.edit");
  const canDelete = can("products.delete");
  const archived = product.status === "archived";

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={`Actions for ${product.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="rounded-lg p-2 text-charcoal/50 transition hover:bg-charcoal/5 hover:text-charcoal focus:outline-none focus-visible:ring-2 focus-visible:ring-olive/40"
      >
        <MoreVertical size={18} />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ position: "fixed", top: coords.top, left: coords.left, width: 176 }}
            className="z-50 overflow-hidden rounded-field border border-charcoal/10 bg-ivory py-1 shadow-lg"
          >
            {archived ? (
              canEdit && <button role="menuitem" type="button" onClick={() => { close(); onRestore(product); }} className={itemClass}>Restore product</button>
            ) : can("products.view") && (
              <Link role="menuitem" to={product.isBundle ? ROUTES.bundle(product.id) : ROUTES.detail(product.id)} className={itemClass} onClick={close}>
                <Package size={15} className="text-charcoal/60" /> View details
              </Link>
            )}
            {!archived && (product.isBundle
              ? can("products.bundles.edit") && can("products.bundles.view")
              : canEdit) && (
              <Link role="menuitem" to={product.isBundle ? ROUTES.bundle(product.id) : ROUTES.edit(product.id)} className={itemClass} onClick={close}>
                <Pencil size={15} className="text-charcoal/60" /> {product.isBundle ? "Edit bundle" : "Edit product"}
              </Link>
            )}
            {!archived && can("products.variants.view") && product.allowsVariants && !product.isBundle && (
              <Link role="menuitem" to={ROUTES.variants(product.id)} className={itemClass} onClick={close}>
                <Layers size={15} className="text-charcoal/60" /> Manage variants
              </Link>
            )}
            {!archived && (
              <Link role="menuitem" to={ROUTES.label(product.id)} className={itemClass} onClick={close}>
                <QrCode size={15} className="text-charcoal/60" /> Print label
              </Link>
            )}
            {!archived && canDelete && (
              <button
                role="menuitem"
                type="button"
                onClick={() => { close(); onArchive(product); }}
                className={`${itemClass} text-coral hover:bg-coral/5`}
              >
                <Archive size={15} /> Archive
              </button>
            )}
          </div>,
          document.body
        )}
    </>
  );
}

function ConfirmArchiveModal({ product, busy, onCancel, onConfirm }) {
  useEffect(() => {
    if (!product) return;
    const onKey = (e) => { if (e.key === "Escape" && !busy) onCancel(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [product, busy, onCancel]);

  if (!product) return null;
  return (
    <>
      <div className="fixed inset-0 z-30 bg-charcoal/40" onClick={busy ? undefined : onCancel} />
      <div
        className="fixed left-1/2 top-1/2 z-40 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-card border border-charcoal/10 bg-ivory p-6 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="archive-title"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="archive-title" className="font-display text-lg font-semibold text-charcoal">
            Archive this product?
          </h2>
          <button type="button" onClick={onCancel} aria-label="Close" className="text-charcoal/50 hover:text-charcoal">
            <X size={18} />
          </button>
        </div>
        <p className="mt-2 text-sm text-charcoal/70">
          <span className="font-semibold text-charcoal">{product.name}</span> will be hidden from
          your catalog and the POS. Sales history stays intact. You can restore it from the Archived tab.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" className="btn-secondary" onClick={onCancel} disabled={busy}>
            Keep product
          </button>
          <button type="button" className="btn-danger" onClick={onConfirm} disabled={busy} autoFocus>
            {busy ? "Archiving…" : "Archive product"}
          </button>
        </div>
      </div>
    </>
  );
}

function FilterChip({ children, onRemove, label }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-charcoal/10 bg-warmcream px-3 py-1 text-xs text-charcoal">
      {children}
      <button type="button" aria-label={`Remove filter: ${label}`} onClick={onRemove} className="text-charcoal/50 hover:text-charcoal">
        <X size={12} />
      </button>
    </span>
  );
}

/* 1 … 4 5 6 … 20 style window */
function pageWindow(current, last) {
  if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1);
  const keep = new Set([1, last, current - 1, current, current + 1]);
  const sorted = [...keep].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
  const out = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push("…");
    out.push(n);
  });
  return out;
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
export default function ProductsPage() {
  const { token, user } = useAuth();
  const { can, isBranchHead } = usePermissions();
  const inventoryBranch = useInventoryBranch();
  const { branchId } = inventoryBranch;
  const { pathname } = useLocation();
  const accountCode = pathname.split("/")[1];
  const ROUTES = getRoutes(accountCode);
  const [searchParams, setSearchParams] = useSearchParams();

  // data
  const [products, setProducts] = useState([]);
  const [quota, setQuota] = useState(null);
  const [meta, setMeta] = useState({ page: 1, lastPage: 1, total: 0, from: 0, to: 0 });
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [canCreateBundle, setCanCreateBundle] = useState(false);

  // ui state
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null); // { message, action?: { label, run } }
  const [archiving, setArchiving] = useState(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [statusBusyId, setStatusBusyId] = useState(null);
  const [offlineMode, setOfflineMode] = useState(false);

  // filters — initialised from the URL so Back from a product keeps your place
  const [search, setSearch] = useState(() => searchParams.get("q") ?? "");
  const [categoryId, setCategoryId] = useState(() => searchParams.get("category") ?? "");
  const [brandId, setBrandId] = useState(() => searchParams.get("brand") ?? "");
  const [status, setStatus] = useState(() => searchParams.get("status") ?? "");
  const [sort, setSort] = useState(() => searchParams.get("sort") ?? "newest");
  const [page, setPage] = useState(() => Math.max(1, Number(searchParams.get("page")) || 1));

  const debouncedSearch = useDebounced(search);
  const requestId = useRef(0);
  const searchRef = useRef(null);
  const offlineOwner = `${accountCode || "shop"}:${user?.id || "unknown"}`;

  // Changing any filter returns to page 1.
  const withReset = (setter) => (value) => { setter(value); setPage(1); };
  const changeSearch = withReset(setSearch);
  const changeCategory = withReset(setCategoryId);
  const changeBrand = withReset(setBrandId);
  const changeStatus = withReset(setStatus);
  const changeSort = withReset(setSort);

  // mirror filters into the URL (replace, so Back doesn't step through every keystroke)
  useEffect(() => {
    const next = new URLSearchParams();
    if (debouncedSearch) next.set("q", debouncedSearch);
    if (categoryId) next.set("category", categoryId);
    if (brandId) next.set("brand", brandId);
    if (status) next.set("status", status);
    if (sort !== "newest") next.set("sort", sort);
    if (page > 1) next.set("page", String(page));
    setSearchParams(next, { replace: true });
  }, [debouncedSearch, categoryId, brandId, status, sort, page, setSearchParams]);

  // "/" jumps to search
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "SELECT" && tag !== "TEXTAREA") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // filter dropdown data (once)
  useEffect(() => {
    if (!token) return;
    let active = true;
    Promise.all([apiService.getCategories(token), apiService.getBrands(token), apiService.getBlueprints(token)])
      .then(([c, b, bp]) => {
        if (!active) return;
        setCategories(toList(c, "categories"));
        setBrands(toList(b, "brands"));
        setCanCreateBundle(toList(bp, "blueprints").some((x) => x.status === "active" && x.capabilities?.bundles));
      })
      .catch(() => {
        /* dropdowns stay empty; the list still works */
      });
    return () => {
      active = false;
    };
  }, [token]);

  // product list
  const load = useCallback(async () => {
    if (!token) return;
    const myRequest = ++requestId.current;
    setLoading(true);
    const sortDef = SORT_OPTIONS.find((s) => s.value === sort) ?? SORT_OPTIONS[0];
    try {
      const data = await apiService.getProducts(token, {
        page,
        search: debouncedSearch,
        category_id: categoryId,
        brand_id: brandId,
        status,
        sort_by: sortDef.sort_by,
        sort_dir: sortDef.sort_dir,
        branch_id: branchId,
      });
      if (myRequest !== requestId.current) return; // a newer request superseded this one

      const paged = data.products; // { data, current_page, last_page, total, from, to }
      setQuota(data.quota ?? null);
      const rows = (paged.data ?? []).map(normalizeProduct);
      setProducts(rows);
      setOfflineMode(false);
      setMeta({
        page: paged.current_page ?? 1,
        lastPage: paged.last_page ?? 1,
        total: paged.total ?? rows.length,
        from: paged.from ?? 0,
        to: paged.to ?? 0,
      });
      setError(null);
    } catch (err) {
      if (myRequest !== requestId.current) return;
      if (!err.status) {
        try {
          const snapshot = await getOfflineCatalog(offlineOwner, branchId);
          if (myRequest !== requestId.current) return;
          if (!snapshot) throw new Error("No offline catalog is saved for this branch.", { cause: err });
          const term = debouncedSearch.trim().toLowerCase();
          let all = snapshot.products.filter((item) => (!status || item.status === status)
            && (!categoryId || String(item.category_id) === String(categoryId))
            && (!brandId || String(item.brand_id) === String(brandId))
            && (!term || [item.name, item.sku, ...(item.barcodes ?? []).map((b) => b.barcode)].filter(Boolean).some((v) => String(v).toLowerCase().includes(term))));
          all = [...all].sort((a, b) => {
            const av = sortDef.sort_by === "name" ? a.name : sortDef.sort_by === "current_stock" ? Number(a.available_stock || 0) : a.id;
            const bv = sortDef.sort_by === "name" ? b.name : sortDef.sort_by === "current_stock" ? Number(b.available_stock || 0) : b.id;
            const compared = typeof av === "string" ? av.localeCompare(bv) : av - bv;
            return sortDef.sort_dir === "asc" ? compared : -compared;
          });
          const perPage = 20;
          const start = (page - 1) * perPage;
          const rows = all.slice(start, start + perPage).map(normalizeProduct);
          setProducts(rows);
          setQuota(null);
          setMeta({ page, lastPage: Math.max(1, Math.ceil(all.length / perPage)), total: all.length, from: all.length ? start + 1 : 0, to: Math.min(start + rows.length, all.length) });
          setOfflineMode(true);
          setError(`Showing the offline catalog saved ${new Date(snapshot.savedAt).toLocaleString()}.`);
          return;
        } catch (cacheError) {
          setProducts([]);
          setMeta({ page: 1, lastPage: 1, total: 0, from: 0, to: 0 });
          setOfflineMode(true);
          setError(cacheError.message || "No offline catalog is saved for this branch.");
          return;
        }
      }
      setError(err.message);
    } finally {
      if (myRequest === requestId.current) setLoading(false);
    }
  }, [token, page, debouncedSearch, categoryId, brandId, status, sort, branchId, offlineOwner]);

  useEffect(() => {
    // Initial list load is asynchronous; state updates follow the API response.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // toast auto-dismiss (longer when there's an action to take)
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.action ? 6000 : 3000);
    return () => clearTimeout(t);
  }, [toast]);

  async function restoreProduct(product) {
    if (!navigator.onLine) { setError("Reconnect before restoring a product."); return; }
    try {
      await apiService.restoreProduct(token, product.id);
      await load();
      setToast({ message: `${product.name} restored` });
    } catch (err) {
      setError(err.message);
    }
  }

  async function confirmArchive() {
    if (!archiving) return;
    const product = archiving;
    if (!navigator.onLine) { setError("Reconnect before archiving a product."); setArchiving(null); return; }
    setArchiveBusy(true);
    try {
      await apiService.deleteProduct(token, product.id);
      setToast({ message: `${product.name} archived`, action: { label: "Undo", run: () => restoreProduct(product) } });
      setArchiving(null);
      // step back a page if we just removed the last row on this one
      if (products.length === 1 && page > 1) setPage((p) => p - 1);
      else load();
    } catch (err) {
      setError(err.message);
      setArchiving(null);
    } finally {
      setArchiveBusy(false);
    }
  }

  async function toggleProductStatus(product) {
    if (!navigator.onLine) { setError("Reconnect before changing product status."); return; }
    setStatusBusyId(product.id);
    const next = product.status === "active" ? "inactive" : "active";
    try {
      const form = new FormData();
      form.append("status", next);
      await apiService.updateProduct(token, product.id, form);
      await load();
      setToast({ message: `${product.name} is now ${next}` });
    } catch (err) {
      setError(err.message);
    } finally {
      setStatusBusyId(null);
    }
  }

  const hasFilters = useMemo(
    () => Boolean(search || categoryId || brandId || status),
    [search, categoryId, brandId, status]
  );
  const categoryName = categories.find((c) => String(c.id) === String(categoryId))?.name;
  const brandName = brands.find((b) => String(b.id) === String(brandId))?.name;

  function clearFilters() {
    setSearch("");
    setCategoryId("");
    setBrandId("");
    setStatus("");
    setPage(1);
  }

  const initialLoad = loading && products.length === 0;
  const stockScope = branchId ? `${inventoryBranch.branchName || "Selected branch"} stock` : "Combined stock across branches";

  return (
    <div>
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Products</h1>
          <p className="mt-1 text-sm text-charcoal/60">
            {meta.total} product{meta.total === 1 ? "" : "s"} · {stockScope}
          </p>
          {!isBranchHead && <PlanUsage label="Plan limit" used={quota?.used} limit={quota?.limit} />}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <OfflineCatalogSync owner={offlineOwner} branchId={branchId} />
          {canCreateBundle && can("products.bundles.create") && (
            <Link to={`/${accountCode}/v1/bundles/create`} className="btn-secondary flex items-center gap-2">
              <Plus size={18} /> Create bundle
            </Link>
          )}
          {can("products.create") && (
            <Link to={ROUTES.create} className="btn-primary flex items-center gap-2">
              <Plus size={18} /> Add product
            </Link>
          )}
        </div>
      </div>

      {/* Notices */}
      {offlineMode && (
        <p role="status" className="mt-4 rounded-field bg-amber-500/10 px-4 py-2 text-sm text-amber-800">
          {error ? `${error} ` : ""}This view is read-only until you reconnect — adding, editing, archiving and stock changes need a connection.
        </p>
      )}
      {error && !offlineMode && (
        <div role="alert" className="mt-4 flex items-center justify-between gap-4 rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          <span>{error}</span>
          <span className="flex shrink-0 items-center gap-3">
            <button type="button" onClick={load} className="font-semibold underline-offset-2 hover:underline">Try again</button>
            <button type="button" aria-label="Dismiss error" onClick={() => setError(null)} className="opacity-70 hover:opacity-100"><X size={16} /></button>
          </span>
        </div>
      )}

      {/* Search + status tabs */}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[16rem] flex-1">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-charcoal/40" />
          <input
            ref={searchRef}
            type="text"
            value={search}
            onChange={(e) => changeSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") changeSearch(""); }}
            placeholder="Search by name, SKU or barcode  ( / )"
            aria-label="Search products"
            className="field-input pl-11 pr-10"
          />
          {search && (
            <button type="button" aria-label="Clear search" onClick={() => { changeSearch(""); searchRef.current?.focus(); }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-charcoal/40 hover:text-charcoal">
              <X size={16} />
            </button>
          )}
        </div>

        <div role="tablist" aria-label="Filter by status" className="inline-flex rounded-field border border-charcoal/10 bg-ivory p-1">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value || "all"}
              type="button"
              role="tab"
              aria-selected={status === tab.value}
              onClick={() => changeStatus(tab.value)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                status === tab.value ? "bg-olive-dark text-ivory" : "text-charcoal/70 hover:bg-warmcream"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <BranchStockSelector inventoryBranch={inventoryBranch} allowAll label="Stock" />
        <FilterSelect label="Filter by category" value={categoryId} onChange={changeCategory}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </FilterSelect>
        <FilterSelect label="Filter by brand" value={brandId} onChange={changeBrand}>
          <option value="">All brands</option>
          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </FilterSelect>
        <FilterSelect label="Sort products" value={sort} onChange={changeSort}>
          {SORT_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </FilterSelect>
      </div>

      {hasFilters && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-charcoal/55">Filtered by</span>
          {search && <FilterChip label="search" onRemove={() => changeSearch("")}>“{search}”</FilterChip>}
          {categoryId && <FilterChip label="category" onRemove={() => changeCategory("")}>{categoryName ?? "Category"}</FilterChip>}
          {brandId && <FilterChip label="brand" onRemove={() => changeBrand("")}>{brandName ?? "Brand"}</FilterChip>}
          {status && <FilterChip label="status" onRemove={() => changeStatus("")}>{STATUS_TABS.find((t) => t.value === status)?.label}</FilterChip>}
          <button type="button" onClick={clearFilters} className="text-sm font-semibold text-olive-dark underline-offset-2 hover:underline">
            Clear all
          </button>
        </div>
      )}

      {/* Results */}
      <div className="mt-4 overflow-hidden rounded-card border border-charcoal/10 bg-ivory" aria-busy={loading}>
        {initialLoad && (
          <div className="flex flex-col items-center justify-center px-5 py-10">
            <ShoppilotLoader size={60} duration={1800} label="Loading products..." />
          </div>
        )}

        {!loading && products.length === 0 && (
          <div className="px-5 py-14 text-center">
            <Package size={32} className="mx-auto text-charcoal/30" />
            <p className="mt-3 font-semibold text-charcoal">
              {hasFilters ? "No products match these filters" : "No products yet"}
            </p>
            <p className="mt-1 text-sm text-charcoal/60">
              {hasFilters ? "Try a different search, or clear the filters." : "Add your first product to start selling."}
            </p>
            {hasFilters ? (
              <button type="button" className="btn-secondary mx-auto mt-4" onClick={clearFilters}>Clear filters</button>
            ) : can("products.create") && (
              <Link to={ROUTES.create} className="btn-primary mx-auto mt-4 inline-block">Add product</Link>
            )}
          </div>
        )}

        {products.length > 0 && (
          <div className={`transition-opacity ${loading ? "opacity-50" : ""}`}>
            {/* Desktop / tablet table */}
            <div className="hidden overflow-x-auto scrollbar-hide md:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-charcoal/10 text-charcoal/60">
                    <th className="w-20 px-5 py-3.5 font-semibold"><span className="sr-only">Image</span></th>
                    <th className="px-5 py-3.5 font-semibold">Name</th>
                    <th className="px-5 py-3.5 font-semibold">SKU</th>
                    <th className="px-5 py-3.5 font-semibold">Price</th>
                    <th className="px-5 py-3.5 font-semibold">{branchId ? `${inventoryBranch.branchName || "Branch"} stock` : "Combined stock"}</th>
                    <th className="px-5 py-3.5 font-semibold">Status</th>
                    <th className="w-12 px-5 py-3.5"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal/5">
                  {products.map((p) => (
                    <tr key={p.id} className="hover:bg-warmcream/60">
                      <td className="px-5 py-3"><ProductThumb src={p.image} alt="" /></td>
                      <td className="px-5 py-3">
                        {p.isVariant || p.status === "archived" ? (
                          <span className="font-medium text-charcoal">{p.name}</span>
                        ) : (
                          <Link to={p.isBundle ? ROUTES.bundle(p.id) : ROUTES.detail(p.id)} className="font-medium text-charcoal hover:text-olive-dark">
                            {p.name}
                          </Link>
                        )}
                        {p.isVariant && <span className="badge-neutral ml-2 align-middle">Variant</span>}
                        {p.isBundle && <span className="badge-neutral ml-2 align-middle">Bundle</span>}
                      </td>
                      <td className="px-5 py-3 text-charcoal/70">{p.sku}</td>
                      <td className="whitespace-nowrap px-5 py-3 tabular-nums text-charcoal">
                        {p.price == null ? <span className="text-charcoal/40">—</span> : formatPrice(p.price, p.priceMax)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 tabular-nums text-charcoal/80"><StockCell product={p} /></td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <StatusBadge status={p.status} />
                          {p.status !== "archived" && can("products.edit") && (
                            <StatusToggle product={p} busy={statusBusyId === p.id} onToggle={toggleProductStatus} />
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <RowMenu product={p} can={can} onArchive={setArchiving} onRestore={restoreProduct} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <ul className="divide-y divide-charcoal/10 md:hidden">
              {products.map((p) => (
                <li key={p.id} className="flex items-start gap-3 px-4 py-3">
                  <ProductThumb src={p.image} alt="" size={14} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2">
                      {p.isVariant || p.status === "archived" ? (
                        <span className="font-medium text-charcoal">{p.name}</span>
                      ) : (
                        <Link to={p.isBundle ? ROUTES.bundle(p.id) : ROUTES.detail(p.id)} className="font-medium text-charcoal hover:text-olive-dark">
                          {p.name}
                        </Link>
                      )}
                      {p.isVariant && <span className="badge-neutral">Variant</span>}
                      {p.isBundle && <span className="badge-neutral">Bundle</span>}
                    </div>
                    <p className="text-xs text-charcoal/55">SKU {p.sku}</p>
                    <p className="mt-1 text-sm tabular-nums text-charcoal">
                      {p.price == null ? <span className="text-charcoal/40">No price</span> : formatPrice(p.price, p.priceMax)}
                    </p>
                    <p className="text-sm tabular-nums text-charcoal/70"><StockCell product={p} /></p>
                    <div className="mt-2 flex items-center gap-2">
                      <StatusBadge status={p.status} />
                      {p.status !== "archived" && can("products.edit") && (
                        <StatusToggle product={p} busy={statusBusyId === p.id} onToggle={toggleProductStatus} />
                      )}
                    </div>
                  </div>
                  <RowMenu product={p} can={can} onArchive={setArchiving} onRestore={restoreProduct} />
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Footer / pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-charcoal/10 px-5 py-3.5">
          <p className="text-sm text-charcoal/60">
            {meta.total > 0 ? `Showing ${meta.from}–${meta.to} of ${meta.total}` : "No products to show"}
          </p>

          {meta.lastPage > 1 && (
            <nav aria-label="Pagination" className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous page"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-lg border border-charcoal/10 p-1.5 text-charcoal transition hover:bg-warmcream disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={18} />
              </button>

              {pageWindow(meta.page, meta.lastPage).map((n, i) =>
                n === "…" ? (
                  <span key={`gap-${i}`} className="px-1 text-charcoal/40">…</span>
                ) : (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setPage(n)}
                    aria-current={n === meta.page ? "page" : undefined}
                    className={`h-8 min-w-[2rem] rounded-lg px-2 text-sm font-semibold transition ${
                      n === meta.page ? "bg-olive-dark text-ivory" : "border border-charcoal/10 text-charcoal hover:bg-warmcream"
                    }`}
                  >
                    {n}
                  </button>
                )
              )}

              <button
                type="button"
                aria-label="Next page"
                disabled={page >= meta.lastPage || loading}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-charcoal/10 p-1.5 text-charcoal transition hover:bg-warmcream disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight size={18} />
              </button>
            </nav>
          )}
        </div>
      </div>

      <ConfirmArchiveModal
        product={archiving}
        busy={archiveBusy}
        onCancel={() => setArchiving(null)}
        onConfirm={confirmArchive}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-4 rounded-field bg-charcoal px-4 py-3 text-sm font-medium text-ivory shadow-lg"
        >
          <span>{toast.message}</span>
          {toast.action && (
            <button type="button" className="font-semibold underline underline-offset-2"
              onClick={() => { const run = toast.action.run; setToast(null); run(); }}>
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}