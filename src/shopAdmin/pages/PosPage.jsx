import { useState, useCallback, useMemo, useEffect, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Search, Minus, Plus, ScanLine, X, Wifi, WifiOff, CheckCircle2, AlertTriangle,
  Clock3, RotateCcw, Trash2, ShoppingCart, ChevronDown,
} from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import BarcodeScannerModal from "../components/BarcodeScannerModal";
import BranchStockSelector from "../components/BranchStockSelector";
import useInventoryBranch from "../hooks/useInventoryBranch";
import { offlineSaleQueue } from "../../features/sales/offlineSaleQueue";
import OfflineCatalogSync from "../../features/sales/OfflineCatalogSync";
import { getOfflineCatalog } from "../../features/sales/offlineModuleData";
import { formatMMK, tenderLabel } from "../../utils/currency";
import { useDialog } from "../../contexts/DialogContext";

function money(n) {
  return formatMMK(n);
}

const cartKey = (product, unit, variant) => `${product.id}-${unit.id}-${variant?.id ?? 0}`;
const unitLabel = (unit) => unit?.unit?.name ?? unit?.unit?.symbol ?? "Unit";
const cents = (n) => Math.round((Number(n) || 0) * 100);
const fmtQty = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 4 });

const DEFAULT_FLOW = {
  id: null, name: "Standard",
  rules: { customer_mode: "optional", allow_discount: true, max_discount_percent: null,
    allowed_payment_methods: ["cash", "card", "mobile_wallet", "bank_transfer"], allow_partial: false, allow_credit: false, allow_alternate_units: false },
};
const methodOf = (o) => (o.account ? (o.account.account_type === "mobile_wallet" ? "mobile_wallet" : "bank_transfer") : o.value);
const listOf = (r) => (Array.isArray(r) ? r : r?.data ?? r?.customers?.data ?? []);

// Round-up cash amounts a customer is likely to hand over (e.g. 12,500 -> 13,000 / 15,000 / 20,000).
function cashSuggestions(total) {
  if (total <= 0) return [];
  const out = new Set();
  [1000, 5000, 10000, 50000].forEach((step) => {
    const v = Math.ceil(total / step) * step;
    if (v > total) out.add(v);
  });
  return [...out].slice(0, 3);
}

function estimateOfflinePrice(product, unit, variant, quantity, requestedPrice, mayNegotiate) {
  const mode = product.pricing_mode ?? "fixed";
  const wholesale = (product.price_rules ?? product.priceRules ?? [])
    .filter((rule) => String(rule.unit_id) === String(unit.id) && Number(rule.min_quantity) <= Number(quantity))
    .sort((a, b) => Number(b.min_quantity) - Number(a.min_quantity))[0];
  const listed = variant?.selling_price ?? unit.selling_price ?? product.bundle?.bundle_price;
  const selected = mode === "negotiable" ? requestedPrice
    : mode === "price_range" ? (requestedPrice ?? listed)
    : mode === "wholesale" ? (wholesale?.price ?? (unit.is_base ? listed : null))
    : listed;
  if (mode === "negotiable" && (!mayNegotiate || requestedPrice == null)) return null;
  const cost = Number(variant?.purchase_price ?? unit.purchase_price ?? product.cost_price ?? 0);
  const marginType = product.min_margin_type ?? (product.min_margin_percent != null ? "percentage" : null);
  const marginValue = product.min_margin_value ?? product.min_margin_percent;
  const marginFloor = marginValue == null ? 0 : marginType === "amount"
    ? cost + Number(marginValue)
    : cost * (1 + Number(marginValue) / 100);
  const floor = Math.max(Number(product.min_price ?? 0), marginFloor);
  return selected != null && Number(selected) >= floor ? { price: selected, offline_estimate: true } : null;
}

function reservedStockBase(pendingSales, branchId, productId, variantId, product) {
  return pendingSales.filter((sale) => sale.status === "pending" && String(sale.branchId) === String(branchId))
    .flatMap((sale) => sale.payload.items)
    .filter((item) => String(item.product_id) === String(productId)
      && String(item.variant_id ?? "") === String(variantId ?? ""))
    .reduce((sum, item) => {
      const unit = (product.units ?? []).find((entry) => String(entry.id) === String(item.unit_id));
      return sum + Number(item.quantity) * Number(unit?.conversion_factor ?? 1);
    }, 0);
}

function availableStockBase(product, variant) {
  if (product.track_stock === false || product.allow_negative_stock) return Infinity;
  if (product.stock_mode === "from_variants") return Number(variant?.current_stock ?? 0);
  return Number(product.available_stock ?? product.stock_snapshot?.available_stock ?? 0);
}

function stockAfterQueuedSales(product, variant, pendingSales, branchId) {
  const balance = availableStockBase(product, variant);
  return Number.isFinite(balance)
    ? Math.max(0, balance - reservedStockBase(pendingSales, branchId, product.id, variant?.id, product))
    : Infinity;
}

function explainStockConflict(message, sale) {
  if (!/not enough stock/i.test(message)) return message;
  const snapshots = sale.stockSnapshot ?? [];
  const detail = snapshots.map((item) => `${item.name}: ${item.available} ${item.unit} when this sale was prepared`).join("; ");
  return `${message}${detail ? ` Device snapshot: ${detail} (${sale.stockSnapshotAt ? new Date(sale.stockSnapshotAt).toLocaleString() : "time not recorded"}).` : ""} The server's current stock is authoritative. Refresh the catalog and check the branch stock before retrying.`;
}

async function estimateFromSavedCatalog(owner, branchId, line, quantity, requestedPrice, mayNegotiate) {
  const snapshot = await getOfflineCatalog(owner, branchId);
  const saved = snapshot?.products?.find((product) => String(product.id) === String(line.product.id));
  if (!saved) return null;
  const product = { ...line.product, ...saved };
  const unit = (product.units ?? []).find((item) => String(item.id) === String(line.unit.id)) ?? product.base_unit ?? line.unit;
  const variant = line.variant
    ? (product.variants ?? []).find((item) => String(item.id) === String(line.variant.id)) ?? line.variant
    : null;
  return estimateOfflinePrice(product, unit, variant, quantity, requestedPrice, mayNegotiate);
}

export default function PosPage() {
  const { token, user } = useAuth();
  const { confirm } = useDialog();
  const navigate = useNavigate();
  const { accountCode } = useParams();
  const { isBranchHead, can } = usePermissions();
  const inventoryBranch = useInventoryBranch();
  const { branchId } = inventoryBranch;
  const previousBranchId = useRef(branchId);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [cart, setCart] = useState([]); // [{ product, variant, unit, quantity, unitPrice }]
  const [discount, setDiscount] = useState(0);
  const [payments, setPayments] = useState([{ method: "cash", amount: "" }]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [profileId, setProfileId] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [customer, setCustomer] = useState(null);
  const [payLater, setPayLater] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [apiUnavailable, setApiUnavailable] = useState(false);
  const [pendingSales, setPendingSales] = useState([]);
  const [syncingSales, setSyncingSales] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const [catalogSavedAt, setCatalogSavedAt] = useState(null);
  const [catalogProductCount, setCatalogProductCount] = useState(0);
  const [error, setError] = useState(null);
  const [showScanner, setShowScanner] = useState(false);
  const [picking, setPicking] = useState(null); // { product, variants }
  const [unitPicking, setUnitPicking] = useState(null); // { product, variant }
  const [sheetOpen, setSheetOpen] = useState(false); // mobile checkout sheet
  const searchTimer = useRef(null);
  const searchRef = useRef(null);
  const searchBoxRef = useRef(null);
  const syncing = useRef(false);
  const queueOwner = `${accountCode || "shop"}:${user?.id || "unknown"}`;

  useEffect(() => {
    if (!branchId) return;
    getOfflineCatalog(queueOwner, branchId).then((snapshot) => {
      setCatalogSavedAt(snapshot?.savedAt ?? null);
      setCatalogProductCount(snapshot?.products?.length ?? 0);
    }).catch(() => {});
  }, [queueOwner, branchId]);

  const refreshPendingSales = useCallback(async () => {
    const all = await offlineSaleQueue.list();
    setPendingSales(all.filter((sale) => sale.owner === queueOwner).sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
  }, [queueOwner]);

  const syncPendingSales = useCallback(async () => {
    if (!navigator.onLine || !token || syncing.current) return;
    syncing.current = true;
    setSyncingSales(true);
    try {
      const all = await offlineSaleQueue.list();
      const queued = all.filter((sale) => sale.owner === queueOwner && sale.status === "pending");
      for (const sale of queued) {
        try {
          const result = await apiService.completeSale(token, sale.payload);
          setApiUnavailable(false);
          await offlineSaleQueue.remove(sale.id);
          setRecoveryMessage(`Recovered queued sale${result?.receipt?.receipt_number ? ` ${result.receipt.receipt_number}` : ` #${result?.id ?? ""}`}.`);
        } catch (syncError) {
          if (syncError.status && syncError.status >= 400 && syncError.status < 500) {
            sale.status = "needs_attention";
            sale.error = explainStockConflict(syncError.message, sale);
            await offlineSaleQueue.put(sale);
          } else if (syncError.status >= 500) {
            setApiUnavailable(false);
            setRecoveryMessage(`The sales server responded with error ${syncError.status}. Saved sales remain on this device; check the server logs and retry.`);
            break;
          } else {
            setApiUnavailable(true);
            setRecoveryMessage("The POS service is still unavailable. Saved sales remain on this device.");
            break;
          }
        }
      }
      await refreshPendingSales();
    } catch {
      setRecoveryMessage("Could not read the saved sale queue on this device.");
    } finally {
      syncing.current = false;
      setSyncingSales(false);
    }
  }, [queueOwner, refreshPendingSales, token]);

  useEffect(() => {
    const updateNetwork = () => setOnline(navigator.onLine);
    window.addEventListener("online", updateNetwork);
    window.addEventListener("offline", updateNetwork);
    refreshPendingSales().then(() => syncPendingSales());
    return () => {
      window.removeEventListener("online", updateNetwork);
      window.removeEventListener("offline", updateNetwork);
    };
  }, [refreshPendingSales, syncPendingSales]);

  useEffect(() => {
    if (online) syncPendingSales();
  }, [online, syncPendingSales]);

  useEffect(() => {
    if (previousBranchId.current !== branchId && previousBranchId.current !== null) {
      clearTimeout(searchTimer.current);
      setCart([]);
      setPayments([{ method: "cash", amount: "" }]);
      setQuery("");
      setResults([]);
      setError("Cart cleared because the stock branch changed.");
    }
    previousBranchId.current = branchId;
  }, [branchId]);

  // Press "/" anywhere to jump to the search box; click outside closes the result list.
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "SELECT" && tag !== "TEXTAREA") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    const onDown = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) setSearchOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, []);

  useEffect(() => {
    const cacheKey = `pos:${queueOwner}:bank-accounts`;
    apiService.getBankAccounts(token).then(async (r) => {
      const accounts = Array.isArray(r) ? r : r?.data ?? [];
      setBankAccounts(accounts);
      await offlineSaleQueue.putCache({ id: cacheKey, value: accounts });
    }).catch(async () => {
      const cached = await offlineSaleQueue.getCache(cacheKey).catch(() => null);
      if (cached) setBankAccounts(cached.value);
    });
  }, [token, queueOwner]);

  useEffect(() => {
    if (!branchId) return;
    const cacheKey = `pos:${queueOwner}:workflows:${branchId}`;
    apiService.getPosWorkflows(token, branchId).then((r) => {
      const list = listOf(r);
      setProfiles(list);
      setProfileId((cur) => (list.some((p) => p.id === cur) ? cur : (list.find((p) => p.is_default) ?? list[0])?.id ?? null));
      offlineSaleQueue.putCache({ id: cacheKey, value: list }).catch(() => {});
    }).catch(async () => {
      const cached = await offlineSaleQueue.getCache(cacheKey).catch(() => null);
      if (!cached) return;
      setProfiles(cached.value);
      setProfileId((cur) => (cached.value.some((p) => p.id === cur) ? cur : (cached.value.find((p) => p.is_default) ?? cached.value[0])?.id ?? null));
    });
  }, [token, branchId, queueOwner]);

  const workflow = useMemo(() => profiles.find((p) => p.id === profileId) ?? profiles[0] ?? DEFAULT_FLOW, [profiles, profileId]);
  const rules = workflow.rules;

  useEffect(() => {
    if (rules.customer_mode === "hidden") return;
    const cacheKey = `pos:${queueOwner}:customers`;
    apiService.getCustomers(token, { per_page: 200, status: "active" }).then((r) => {
      const list = listOf(r);
      setCustomers(list);
      offlineSaleQueue.putCache({ id: cacheKey, value: list }).catch(() => {});
    }).catch(async () => {
      const cached = await offlineSaleQueue.getCache(cacheKey).catch(() => null);
      if (cached) setCustomers(cached.value);
    });
  }, [token, rules.customer_mode, queueOwner]);

  // Cash, each account usable at this branch, then Card. Generic bank/wallet only if no accounts exist.
  const payOptions = useMemo(() => {
    const accounts = bankAccounts.filter((a) => a.is_active && (!a.branch_id || !branchId || String(a.branch_id) === String(branchId)));
    return [
      { value: "cash", label: "Cash" },
      ...accounts.map((a) => ({ value: `a:${a.id}`, label: `${a.bank_name} · ${a.number_masked}`, account: a })),
      ...(accounts.length ? [] : [{ value: "bank_transfer", label: tenderLabel("bank_transfer") }, { value: "mobile_wallet", label: tenderLabel("mobile_wallet") }]),
      { value: "card", label: "Card" },
    ].filter((o) => rules.allowed_payment_methods.includes(methodOf(o)));
  }, [bankAccounts, branchId, rules.allowed_payment_methods]);

  const optionKey = payOptions.map((o) => o.value).join("|");
  useEffect(() => {
    setPayLater(false);
    setPayments([{ method: payOptions[0]?.value ?? "cash", amount: "" }]);
    if (!rules.allow_discount) setDiscount(0);
    if (rules.customer_mode === "hidden") setCustomer(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workflow, optionKey]);

  const resetSale = useCallback(() => {
    setCart([]);
    setDiscount(0);
    setCustomer(null);
    setPayLater(false);
    setPayments([{ method: "cash", amount: "" }]);
    setSheetOpen(false);
  }, []);

  // ── cart helpers ─────────────────────────────────────────────────────────
  const quoteLine = useCallback(async (line, lineQuantity, requestedPrice, pricingQuantity = lineQuantity) => {
    if (line.product.pricing_mode === "negotiable" && !requestedPrice) return;
    const applyToLine = (patch) => {
      const key = cartKey(line.product, line.unit, line.variant);
      setCart((current) => current.map((item) => (
        cartKey(item.product, item.unit, item.variant) === key
          && item.quantity === lineQuantity
          && item.requestedPrice === requestedPrice
          ? { ...item, ...patch } : item
      )));
    };
    try {
      const quoteKey = `pos:${queueOwner}:quote:${branchId}:${line.product.id}:${line.unit.id}:${line.variant?.id ?? 0}:${pricingQuantity}:${requestedPrice ?? ""}`;
      const quoteRequest = {
        product_id: line.product.id,
        unit_id: line.unit.id,
        variant_id: line.variant?.id ?? null,
        quantity: pricingQuantity,
        requested_price: requestedPrice || null,
        branch_id: branchId,
      };
      let quote;
      if (!navigator.onLine) {
        quote = (await offlineSaleQueue.getCache(quoteKey))?.value;
        if (!quote) quote = await estimateFromSavedCatalog(queueOwner, branchId, line, pricingQuantity, requestedPrice, can("negotiate-price"));
        if (!quote) throw new Error("No saved price is available. Reconnect to quote this item.");
      } else {
        quote = await apiService.quotePrice(token, quoteRequest);
        setApiUnavailable(false);
        await offlineSaleQueue.putCache({ id: quoteKey, value: quote });
      }
      applyToLine({ unitPrice: Number(quote.price), quote, quoteError: null });
      setError(null);
    } catch (e) {
      if (!e.status && navigator.onLine) {
        try {
          const fallback = await estimateFromSavedCatalog(queueOwner, branchId, line, pricingQuantity, requestedPrice, can("negotiate-price"));
          if (fallback) {
            setApiUnavailable(true);
            applyToLine({ unitPrice: Number(fallback.price), quote: fallback, quoteError: null });
            setError("Pricing service is unreachable. Using the saved price estimate; the server must confirm the sale when reconnected.");
            return;
          }
        } catch { /* report the original API failure below */ }
      }
      if (!e.status && navigator.onLine) setApiUnavailable(true);
      applyToLine({ quoteError: e.message });
      setError(e.message);
    }
  }, [token, branchId, queueOwner, can]);

  const addToCart = useCallback((product, variant = null, selectedUnit = null) => {
    const unit = selectedUnit ?? product.base_unit ?? product.units?.find((u) => u.is_base);
    if (!unit) { setError(`"${product.name}" has no base unit set up.`); return; }

    const key = cartKey(product, unit, variant);
    const existing = cart.find((line) => cartKey(line.product, line.unit, line.variant) === key);
    const quantity = existing ? existing.quantity + 1 : 1;
    const stockLimit = stockAfterQueuedSales(product, variant, pendingSales, branchId);
    const requestedBase = quantity * Number(unit.conversion_factor ?? 1);
    if (requestedBase > stockLimit) {
      setError(`Only ${fmtQty(Math.max(0, stockLimit))} ${unit.unit?.name ?? "unit(s)"} of "${product.name}" remain in branch stock after pending offline sales. Refresh the catalog or reduce the quantity.`);
      return;
    }
    const requestedPrice = existing?.requestedPrice
      ?? (product.pricing_mode === "price_range" ? String(variant?.selling_price ?? unit.selling_price ?? 0) : null);
    const line = { product, variant, unit, quantity, requestedPrice, unitPrice: null };
    setCart((current) => existing
      ? current.map((item) => cartKey(item.product, item.unit, item.variant) === key ? line : item)
      : [...current, line]);
    const pricingQuantity = cart
      .filter((item) => item.product.id === product.id && item.unit.id === unit.id)
      .reduce((sum, item) => sum + (cartKey(item.product, item.unit, item.variant) === key ? quantity : item.quantity), existing ? 0 : quantity);
    quoteLine(line, quantity, requestedPrice || null, pricingQuantity);
    setQuery("");
    setResults([]);
    setPicking(null);
    setUnitPicking(null);
    searchRef.current?.focus(); // ready for the next scan
  }, [cart, quoteLine, pendingSales, branchId]);

  const beginAddToCart = useCallback((product, variant = null) => {
    const units = (product.units ?? []).filter((unit) => unit.is_sellable !== false && (rules.allow_alternate_units || unit.is_base));
    if (rules.allow_alternate_units && units.length > 1) {
      setUnitPicking({ product, variant });
      return;
    }
    addToCart(product, variant);
  }, [addToCart, rules.allow_alternate_units]);

  // ── product / variant selection ───────────────────────────────────────────
  const choose = useCallback(async (product, variantId = null) => {
    setQuery(""); setResults([]); setError(null);

    if (product.stock_mode !== "from_variants") {
      beginAddToCart(product);
      return;
    }

    try {
      const cacheKey = `pos:${queueOwner}:variants:${branchId}:${product.id}`;
      let all;
      if (!navigator.onLine) {
        all = product.variants?.length ? product.variants : ((await offlineSaleQueue.getCache(cacheKey))?.value ?? []);
      } else {
        all = (await apiService.getVariants(token, product.id, branchId)).filter((v) => v.status === "active");
        setApiUnavailable(false);
        await offlineSaleQueue.putCache({ id: cacheKey, value: all });
      }
      const hit = variantId ? all.find((v) => v.id === variantId) : null;
      if (hit) { beginAddToCart(product, hit); return; }
      if (all.length === 0) { setError(`"${product.name}" has no active variants.`); return; }
      setPicking({ product, variants: all });
    } catch (e) {
      if (!e.status && navigator.onLine) {
        setApiUnavailable(true);
        try {
          const snapshot = await getOfflineCatalog(queueOwner, branchId);
          const saved = snapshot?.products?.find((item) => String(item.id) === String(product.id));
          const variants = (saved?.variants ?? []).filter((variant) => variant.status === "active");
          if (variantId) {
            const hit = variants.find((variant) => String(variant.id) === String(variantId));
            if (hit) { beginAddToCart({ ...product, ...saved }, hit); setError("Variant lookup is unavailable. Using saved catalog data; confirm the sale online."); return; }
          } else if (variants.length) {
            setPicking({ product: { ...product, ...saved }, variants });
            setError("Variant service is unreachable. Showing saved variants; stock may have changed.");
            return;
          }
        } catch { /* report the original API failure below */ }
      }
      setError(!e.status ? "Couldn't reach the product service. Check the API connection and saved offline catalog." : e.message);
    }
  }, [beginAddToCart, token, branchId, queueOwner]);

  // ── search ────────────────────────────────────────────────────────────────
  const searchSaved = useCallback(async (term) => {
    try {
      const snapshot = await getOfflineCatalog(queueOwner, branchId);
      const normalized = term.trim().toLowerCase();
      const matches = (snapshot?.products ?? []).filter((product) => product.status === "active" && product.is_sellable !== false &&
        [product.name, product.sku, ...(product.barcodes ?? []).map((barcode) => barcode.barcode)]
          .filter(Boolean).some((value) => String(value).toLowerCase().includes(normalized))
      ).slice(0, 8);
      setResults(matches);
      setActiveIndex(0);
      setCatalogSavedAt(snapshot?.savedAt ?? null);
      if (!snapshot) setError("No saved catalog is available for this branch. Use “Prepare POS for offline” while connected.");
    } catch {
      setError("Saved catalog is unavailable on this device.");
    } finally {
      setSearching(false);
    }
  }, [queueOwner, branchId]);

  function search(term) {
    setQuery(term);
    setSearchOpen(true);
    clearTimeout(searchTimer.current);
    if (!term) { setResults([]); setSearching(false); return; }
    if (!branchId) {
      setResults([]);
      setError("Select a stock branch before searching products.");
      return;
    }
    setSearching(true);
    if (!navigator.onLine) { searchSaved(term); return; }
    searchTimer.current = setTimeout(async () => {
      try {
        const data = await apiService.getProducts(token, { search: term, per_page: 8, branch_id: branchId, raw_only: true, include_units: 1 });
        setApiUnavailable(false);
        const products = data.products?.data ?? data.data ?? [];
        setResults(products);
        setActiveIndex(0);
        setSearching(false);
        await offlineSaleQueue.putCache({ id: `pos:${queueOwner}:catalog:${branchId}:${term.trim().toLowerCase()}`, value: products });
      } catch (e) {
        if (!e.status) {
          setApiUnavailable(true);
          searchSaved(term);
        } else {
          setSearching(false);
          setError(e.message);
        }
      }
    }, 250);
  }

  // ── barcode scanner ───────────────────────────────────────────────────────
  const handleBarcodeScan = useCallback(
    async (barcode) => {
      setError(null);
      try {
        if (!branchId) { setError("Select a stock branch before scanning a product."); return; }
        const data = await apiService.lookupBarcode(token, barcode, branchId);
        if (data.found && data.product) {
          choose(data.product, data.variant_id ?? null);
        } else {
          setError(`Product not found for barcode: ${barcode}`);
        }
      } catch (err) {
        if (!err.status) {
          try {
            const snapshot = await getOfflineCatalog(queueOwner, branchId);
            const products = snapshot?.products ?? [];
            const product = products.find((item) => item.barcodes?.some((entry) => entry.barcode === barcode)
              || item.variants?.some((variant) => variant.barcodes?.some((entry) => entry.barcode === barcode)));
            const variant = product?.variants?.find((item) => item.barcodes?.some((entry) => entry.barcode === barcode));
            if (product) choose(product, variant?.id ?? null);
            else setError(`No saved product matches barcode ${barcode}. Reconnect to look it up.`);
          } catch {
            setError("Saved catalog is unavailable on this device.");
          }
        } else setError("Failed to look up barcode: " + err.message);
      }
    },
    [token, branchId, choose, queueOwner]
  );

  // Keyboard: ↑ ↓ move, Enter adds the highlighted product (or looks up a typed/scanned barcode), Esc closes.
  function onSearchKeyDown(e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      clearTimeout(searchTimer.current);
      if (results[activeIndex]) choose(results[activeIndex]);
      else if (query.trim()) { handleBarcodeScan(query.trim()); setQuery(""); setSearching(false); }
    } else if (e.key === "Escape") {
      setSearchOpen(false);
      setQuery("");
      setResults([]);
    }
  }

  // ── cart mutations ────────────────────────────────────────────────────────
  function pricingQuantityFor(line, quantity) {
    const key = cartKey(line.product, line.unit, line.variant);
    return cart
      .filter((item) => item.product.id === line.product.id && item.unit.id === line.unit.id)
      .reduce((sum, item) => sum + (cartKey(item.product, item.unit, item.variant) === key ? quantity : item.quantity), 0);
  }

  function changeQty(line, delta) {
    const quantity = line.quantity + delta;
    const key = cartKey(line.product, line.unit, line.variant);
    if (quantity > 0 && delta > 0) {
      const stockLimit = stockAfterQueuedSales(line.product, line.variant, pendingSales, branchId);
      if (quantity * Number(line.unit.conversion_factor ?? 1) > stockLimit) {
        setError(`Only ${fmtQty(Math.max(0, stockLimit))} ${line.unit.unit?.name ?? "unit(s)"} remain in branch stock after pending offline sales.`);
        return;
      }
    }
    setCart((c) =>
      quantity <= 0
        ? c.filter((item) => cartKey(item.product, item.unit, item.variant) !== key)
        : c.map((item) => cartKey(item.product, item.unit, item.variant) === key ? { ...item, quantity, unitPrice: null, quote: null, quoteError: null } : item)
    );
    if (quantity > 0) quoteLine(line, quantity, line.requestedPrice || null, pricingQuantityFor(line, quantity));
  }

  function setQtyDirect(line, raw) {
    const next = Math.floor(Number(raw));
    if (!Number.isFinite(next) || next < 1 || next === line.quantity) return;
    changeQty(line, next - line.quantity);
  }

  function changeRequestedPrice(line, value) {
    const key = cartKey(line.product, line.unit, line.variant);
    setCart((current) => current.map((item) => cartKey(item.product, item.unit, item.variant) === key
      ? { ...item, requestedPrice: value, unitPrice: null, quote: null, quoteError: null }
      : item));
    if (value !== "") quoteLine(line, line.quantity, value, pricingQuantityFor(line, line.quantity));
  }

  function changeLineUnit(line, unitId) {
    const options = (line.product.units ?? []).filter((unit) => unit.is_sellable !== false && (rules.allow_alternate_units || unit.is_base));
    const nextUnit = options.find((unit) => String(unit.id) === String(unitId));
    if (!nextUnit || String(nextUnit.id) === String(line.unit.id)) return;
    const stockLimit = stockAfterQueuedSales(line.product, line.variant, pendingSales, branchId);
    if (line.product.track_stock !== false && !line.product.allow_negative_stock && line.quantity * Number(nextUnit.conversion_factor ?? 1) > stockLimit) {
      setError(`There is not enough stock to sell ${line.quantity} ${unitLabel(nextUnit)} of "${line.product.name}".`);
      return;
    }
    const oldKey = cartKey(line.product, line.unit, line.variant);
    const nextKey = cartKey(line.product, nextUnit, line.variant);
    const existing = cart.find((item) => cartKey(item.product, item.unit, item.variant) === nextKey);
    const mergedQuantity = line.quantity + (existing?.quantity ?? 0);
    if (line.product.track_stock !== false && !line.product.allow_negative_stock && mergedQuantity * Number(nextUnit.conversion_factor ?? 1) > stockLimit) {
      setError(`Combining these lines would exceed available stock for "${line.product.name}".`);
      return;
    }
    const nextLine = { ...line, unit: nextUnit, quantity: mergedQuantity, unitPrice: null, quote: null, quoteError: null };
    setCart((current) => {
      if (existing) return current.filter((item) => cartKey(item.product, item.unit, item.variant) !== oldKey && cartKey(item.product, item.unit, item.variant) !== nextKey).concat(nextLine);
      return current.map((item) => cartKey(item.product, item.unit, item.variant) === oldKey ? nextLine : item);
    });
    const pricingQuantity = cart.filter((item) => item.product.id === line.product.id && String(item.unit.id) === String(nextUnit.id))
      .reduce((sum, item) => sum + item.quantity, line.quantity);
    quoteLine(nextLine, mergedQuantity, line.requestedPrice || null, pricingQuantity);
  }

  // ── totals ────────────────────────────────────────────────────────────────
  const subtotal = useMemo(
    () => cart.reduce((sum, l) => sum + l.quantity * (l.unitPrice ?? 0), 0),
    [cart]
  );
  const itemCount = useMemo(() => cart.reduce((sum, l) => sum + l.quantity, 0), [cart]);
  const total = Math.max(0, subtotal - Number(discount || 0));
  const offlineSelling = !online || apiUnavailable;

  // ── payments ──────────────────────────────────────────────────────────────
  const isSingle = payments.length === 1;
  const totalCents = cents(total);
  // One row with a blank amount means "exact payment".
  const effCents = (p) => (isSingle && p.amount === "" && !payLater ? totalCents : cents(p.amount));
  const paidCents = payments.reduce((sum, p) => sum + effCents(p), 0);
  const cashCents = payments.filter((p) => p.method === "cash").reduce((sum, p) => sum + effCents(p), 0);
  const remainingCents = Math.max(0, totalCents - paidCents);
  const changeCents = Math.max(0, paidCents - totalCents);
  const catalogIsStale = catalogSavedAt && Date.now() - new Date(catalogSavedAt).getTime() > 24 * 60 * 60 * 1000;
  const needsAttentionCount = pendingSales.filter((sale) => sale.status === "needs_attention").length;
  const shortfallOk = remainingCents > 0 && !!customer &&
    (paidCents > 0 ? (rules.allow_partial || rules.allow_credit) : rules.allow_credit);
  const customerOk = rules.customer_mode !== "required" || !!customer;
  const paymentsValid =
    totalCents > 0 &&
    (remainingCents === 0 || shortfallOk) &&
    changeCents <= cashCents &&               // change can only come out of cash
    (payLater || payments.every((p) => effCents(p) > 0));

  // Tell the cashier exactly why the button is disabled.
  const blockReason = (() => {
    if (cart.length === 0) return "Add a product to start a sale.";
    if (!branchId || !inventoryBranch.valid) return "Choose a valid stock branch.";
    if (cart.some((l) => l.product.pricing_mode === "negotiable" && !can("negotiate-price"))) return "A negotiable item needs the negotiate-price permission.";
    if (cart.some((l) => l.unitPrice == null)) return "Waiting for item prices.";
    if (!customerOk) return "Select a customer to continue.";
    if (remainingCents > 0 && !shortfallOk) return `Payment is short by ${money(remainingCents / 100)}.`;
    if (changeCents > cashCents) return "Change can only be given from cash.";
    if (!paymentsValid) return "Enter an amount for each payment.";
    return null;
  })();

  async function retrySavedSale(sale) {
    await offlineSaleQueue.put({ ...sale, status: "pending", error: null });
    await refreshPendingSales();
    syncPendingSales();
  }

  const updatePayment = (i, patch) =>
    setPayments((rows) => rows.map((row, idx) => (idx === i ? { ...row, ...patch } : row)));

  function changeMethod(i, method) {
    // A single non-cash payment is always the exact total.
    updatePayment(i, { method, ...(isSingle && method !== "cash" && !payLater ? { amount: "" } : {}) });
  }

  function addPayment() {
    setPayments((rows) => {
      const used = new Set(rows.map((row) => row.method));
      const next = payOptions.find((m) => !used.has(m.value));
      return next ? [...rows, { method: next.value, amount: "" }] : rows;
    });
  }

  function removePayment(i) {
    setPayments((rows) => {
      const next = rows.filter((_, idx) => idx !== i);
      return next.length === 1 ? [{ ...next[0], amount: "" }] : next;  // back to simple mode
    });
  }

  function fillRest(i) {
    updatePayment(i, { amount: String((effCents(payments[i]) + remainingCents) / 100) });
  }

  // ── complete sale ─────────────────────────────────────────────────────────
  async function completeSale() {
    if (cart.length === 0) return;
    if (!branchId) { setError("Select a stock branch before completing a sale."); return; }
    setSubmitting(true);
    setError(null);
    const payload = {
      idempotency_key: crypto.randomUUID(),
      items: cart.map((l) => ({
        product_id: l.product.id,
        unit_id: l.unit.id,
        variant_id: l.variant?.id ?? null,
        quantity: l.quantity,
        requested_price: l.requestedPrice || null,
      })),
      discount_amount: discount || 0,
      workflow_id: workflow.id,
      customer_id: customer?.id ?? null,
      payments: payments.map((p) => {
        const opt = payOptions.find((o) => o.value === p.method);
        const isAccount = p.method.startsWith("a:");
        return {
          method: isAccount ? (opt?.account?.account_type === "mobile_wallet" ? "mobile_wallet" : "bank_transfer")
            : p.method,
          bank_account_id: isAccount ? Number(p.method.slice(2)) : null,
          amount: effCents(p) / 100,
        };
      }).filter((p) => p.amount > 0),
      branch_id: branchId,
    };
    const stockSnapshot = cart.map((line) => ({
      productId: line.product.id,
      name: line.product.name,
      available: Number.isFinite(availableStockBase(line.product, line.variant))
        ? fmtQty(availableStockBase(line.product, line.variant))
        : "untracked",
      unit: line.unit.unit?.name ?? "base units",
      variantId: line.variant?.id ?? null,
    }));
    const record = (status, extra = {}) => ({
      id: payload.idempotency_key,
      owner: queueOwner,
      branchId,
      createdAt: new Date().toISOString(),
      status,
      estimatedTotal: total,
      cashTendered: cashCents / 100,
      stockSnapshotAt: catalogSavedAt,
      stockSnapshot,
      payload,
      ...extra,
    });
    try {
      await offlineSaleQueue.put(record("pending"));
      if (!navigator.onLine) throw new TypeError("Device is offline");
      // A previous search or quote may have failed while the server was down.
      // Always retry the actual sale request instead of trusting a stale UI flag.
      setApiUnavailable(false);
      const result = await apiService.completeSale(token, payload);
      setApiUnavailable(false);
      await offlineSaleQueue.remove(payload.idempotency_key);
      resetSale();
      if (result?.receipt?.id) navigate(`/${accountCode}/v1/sales/receipts/${result.receipt.id}`);
    } catch (err) {
      if (err.status && err.status >= 400 && err.status < 500) {
        const stockError = explainStockConflict(err.message, { stockSnapshotAt: catalogSavedAt, stockSnapshot });
        await offlineSaleQueue.put(record("needs_attention", { error: stockError }));
        await refreshPendingSales();
        setError(stockError);
      } else {
        try {
          if (err.status >= 500) {
            setApiUnavailable(false);
            setRecoveryMessage(`The sales server responded with error ${err.status}. The sale is saved on this device; check the server logs and retry.`);
          } else if (navigator.onLine) {
            setApiUnavailable(true);
          }
          await refreshPendingSales();
          if (!(err.status >= 500)) setRecoveryMessage("Sale saved on this device and will retry when the connection returns. It is not confirmed yet.");
          resetSale();
          setError(null);
        } catch {
          setError("Could not reach the server and this device could not save the sale. Keep the POS open and do not submit it again until the connection is restored.");
        }
      }
    } finally {
      setSubmitting(false);
    }
  }

  // ── render ────────────────────────────────────────────────────────────────
  const statusTone = offlineSelling
    ? "border-amber-500/30 bg-amber-500/10 text-amber-900"
    : "border-emerald-500/20 bg-emerald-500/5 text-charcoal";
  const noBranch = inventoryBranch.needsSelection || !inventoryBranch.valid;
  const canSell = can("sales.pos.create");

  return (
    <div className="space-y-3 pb-24 md:pb-0">
      {/* ── Status strip: one line, details only when something needs attention ── */}
      <section role={offlineSelling ? "alert" : "status"} className={`rounded-card border px-4 py-3 ${statusTone}`}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 items-center gap-3">
            {!online ? <WifiOff size={18} /> : apiUnavailable ? <AlertTriangle size={18} /> : <Wifi size={18} className="text-emerald-700" />}
            <div className="min-w-0">
              <p className="text-sm font-semibold">
                {!online ? "Offline — sales are saved on this device"
                  : apiUnavailable ? "Can't reach the sales server — saved prices are estimates"
                  : "Connected"}
              </p>
              <p className="flex flex-wrap items-center gap-x-3 text-xs text-charcoal/60">
                <span className="inline-flex items-center gap-1">
                  {catalogSavedAt ? <CheckCircle2 size={13} className="text-emerald-700" /> : <AlertTriangle size={13} className="text-amber-700" />}
                  {catalogSavedAt ? `${catalogProductCount} products saved for offline` : "Offline catalog not prepared"}
                </span>
                {catalogSavedAt && <span className="inline-flex items-center gap-1"><Clock3 size={13} />Synced {new Date(catalogSavedAt).toLocaleString()}</span>}
                {catalogIsStale && <span className="font-medium text-amber-800">Over 24 hours old — refresh before relying on stock or prices.</span>}
              </p>
            </div>
          </div>
          <OfflineCatalogSync owner={queueOwner} branchId={branchId}
            hasSnapshot={Boolean(catalogSavedAt)}
            onSynced={(snapshot) => { setCatalogSavedAt(snapshot.savedAt); setCatalogProductCount(snapshot.products.length); }} />
        </div>
      </section>

      {recoveryMessage && (
        <p role="status" className="flex items-start justify-between gap-3 rounded-field bg-softlime/30 p-3 text-sm text-olive-dark">
          <span>{recoveryMessage}</span>
          <button type="button" aria-label="Dismiss message" className="shrink-0 text-olive-dark/60 hover:text-olive-dark" onClick={() => setRecoveryMessage("")}><X size={16} /></button>
        </p>
      )}

      {/* ── Sync queue: collapsed unless a sale needs attention ── */}
      {pendingSales.length > 0 && (
        <details className="card group" open={needsAttentionCount > 0}>
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-semibold text-charcoal">
              <ChevronDown size={16} className="transition group-open:rotate-180" />
              {pendingSales.length} sale{pendingSales.length === 1 ? "" : "s"} waiting to sync
              {needsAttentionCount > 0 && <span className="rounded-full bg-coral/10 px-2 py-0.5 text-xs font-medium text-coral">{needsAttentionCount} need{needsAttentionCount === 1 ? "s" : ""} attention</span>}
            </span>
            {online && (
              <button type="button" className="btn-secondary inline-flex items-center gap-2 px-3 py-1.5 text-sm" disabled={syncingSales}
                onClick={(e) => { e.preventDefault(); syncPendingSales(); }}>
                <RotateCcw size={15} className={syncingSales ? "animate-spin" : ""} />{syncingSales ? "Syncing…" : "Sync now"}
              </button>
            )}
          </summary>
          <p className="mt-2 text-xs text-charcoal/55">These sales are not confirmed until the server accepts them.</p>
          <div className="mt-2 divide-y divide-charcoal/10">
            {pendingSales.map((sale) => (
              <div key={sale.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-charcoal">{new Date(sale.createdAt).toLocaleString()} · {sale.payload.items.length} line(s) · about {money(sale.estimatedTotal)}</p>
                  <p className={sale.status === "needs_attention" ? "font-medium text-coral" : "text-amber-800"}>
                    {sale.status === "needs_attention" ? sale.error : "Waiting for server confirmation"}
                  </p>
                </div>
                {online && sale.status === "needs_attention" && (
                  <button type="button" className="btn-secondary px-3 py-1.5 text-sm" onClick={() => retrySavedSale(sale)}>Retry</button>
                )}
              </div>
            ))}
          </div>
        </details>
      )}

      <div className="grid gap-6 md:grid-cols-[1fr_340px]">
        {/* ── Left: branch, search, cart ── */}
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <BranchStockSelector inventoryBranch={inventoryBranch} label="Selling from" />
            {isBranchHead && <span className="text-xs text-charcoal/55">Product details are shared; stock belongs to this branch.</span>}
          </div>
          {inventoryBranch.needsSelection && <p className="mb-3 text-sm text-coral">Choose a branch to start selling.</p>}
          {!inventoryBranch.valid && <p className="mb-3 text-sm text-coral">Your assigned branch is unavailable. Ask the shop owner to review your assignment.</p>}

          {/* Search */}
          <div className="relative" ref={searchBoxRef}>
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-charcoal/40" />
            <input
              ref={searchRef}
              autoFocus
              role="combobox"
              aria-expanded={searchOpen && results.length > 0}
              aria-controls="pos-results"
              aria-label="Search or scan a product"
              className="field-input pl-11 pr-20"
              placeholder="Scan a barcode or search by name or SKU"
              value={query}
              onChange={(e) => search(e.target.value)}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={onSearchKeyDown}
              disabled={inventoryBranch.loading || !branchId || !inventoryBranch.valid}
            />
            <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-2">
              {query && (
                <button type="button" aria-label="Clear search" className="text-charcoal/40 hover:text-charcoal"
                  onClick={() => { setQuery(""); setResults([]); searchRef.current?.focus(); }}>
                  <X size={16} />
                </button>
              )}
              <button type="button" aria-label="Scan with camera" onClick={() => setShowScanner(true)}
                disabled={!branchId || !inventoryBranch.valid}
                className="text-charcoal/40 transition hover:text-charcoal disabled:opacity-40">
                <ScanLine size={18} />
              </button>
            </div>

            {searchOpen && query && (
              <div id="pos-results" role="listbox"
                className="absolute z-20 mt-1 w-full overflow-hidden rounded-field border border-charcoal/10 bg-ivory shadow-lg">
                {results.map((p, i) => {
                  const stock = Number(p.available_stock ?? 0);
                  return (
                    <button key={p.id} type="button" role="option" aria-selected={i === activeIndex}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm ${i === activeIndex ? "bg-warmcream" : ""} hover:bg-warmcream`}
                      onMouseEnter={() => setActiveIndex(i)}
                      onClick={() => choose(p)}>
                      <span className="min-w-0 truncate font-medium text-charcoal">
                        {p.name}
                        {rules.allow_alternate_units && (p.units ?? []).filter((unit) => unit.is_sellable !== false).length > 1 && (
                          <span className="block truncate text-xs font-normal text-charcoal/50">Choose base unit or another sale unit</span>
                        )}
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-charcoal/70">{money(p.bundle?.bundle_price ?? p.base_unit?.selling_price)}</span>
                        {p.track_stock !== false && (
                          <span className={`block text-xs ${stock > 0 ? "text-charcoal/45" : "text-coral"}`}>
                            {stock > 0 ? `${offlineSelling ? "Saved stock" : "In stock"}: ${fmtQty(stock)}` : "Out of stock"}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
                {searching && results.length === 0 && <p className="px-4 py-3 text-sm text-charcoal/55">Searching…</p>}
                {!searching && results.length === 0 && (
                  <p className="px-4 py-3 text-sm text-charcoal/60">
                    No match. Press Enter to look it up as a barcode{offlineSelling ? ", or check that the offline catalog is current" : ""}.
                  </p>
                )}
                {results.length > 0 && (
                  <p className="border-t border-charcoal/10 px-4 py-1.5 text-xs text-charcoal/50">
                    ↑ ↓ to move · Enter to add · Esc to close{offlineSelling ? " · Results come from the saved catalog and may be out of date" : ""}
                  </p>
                )}
              </div>
            )}
          </div>

          {error && (
            <p role="alert" className="mt-3 flex items-start justify-between gap-3 rounded-field bg-coral/10 px-3 py-2 text-sm text-coral">
              <span>{error}</span>
              <button type="button" aria-label="Dismiss error" className="shrink-0 opacity-70 hover:opacity-100" onClick={() => setError(null)}><X size={16} /></button>
            </p>
          )}

          {/* Cart */}
          <div className="mt-4 flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-charcoal">
              Cart{cart.length > 0 && <span className="ml-2 text-sm font-normal text-charcoal/55">{itemCount} item{itemCount === 1 ? "" : "s"}</span>}
            </h3>
            {cart.length > 0 && (
              <button type="button" className="inline-flex items-center gap-1 text-sm text-charcoal/55 hover:text-coral"
                onClick={async () => { if (await confirm("Remove all items from this sale?", { title: "Clear cart", danger: true, confirmLabel: "Clear cart" })) resetSale(); }}>
                <Trash2 size={14} />Clear cart
              </button>
            )}
          </div>

          <div className="mt-2 space-y-2">
            {cart.map((line) => {
              const key = cartKey(line.product, line.unit, line.variant);
              const left = stockAfterQueuedSales(line.product, line.variant, pendingSales, branchId);
              const lowStock = Number.isFinite(left) && left * 1 <= line.quantity * Number(line.unit.conversion_factor ?? 1) + 2;
              const unitOptions = (line.product.units ?? []).filter((unit) => unit.is_sellable !== false && (rules.allow_alternate_units || unit.is_base));
              return (
                <div key={key} className="card space-y-2 p-3 hover:shadow-none">
                  <div className="flex items-start gap-3">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-field bg-charcoal/5">
                      {line.product.image_url && <img src={line.product.image_url} alt="" className="h-full w-full object-cover" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-charcoal">
                        {line.product.name}
                        {line.variant && <span className="ml-1 text-sm font-normal text-charcoal/60">· {line.variant.display_label}</span>}
                      </div>
                      {unitOptions.length > 1 && (
                        <label className="mt-1 block max-w-48 text-xs text-charcoal/55">
                          Sell as
                          <select aria-label={`Sale unit for ${line.product.name}`} className="field-input mt-1 py-1 text-sm" value={line.unit.id} onChange={(e) => changeLineUnit(line, e.target.value)}>
                            {unitOptions.map((unit) => <option key={unit.id} value={unit.id}>{unitLabel(unit)}</option>)}
                          </select>
                        </label>
                      )}
                      {Number(line.unit.conversion_factor ?? 1) !== 1 && (
                        <p className="text-xs text-charcoal/50">1 {unitLabel(line.unit)} = {fmtQty(line.unit.conversion_factor)} {unitLabel(line.product.base_unit ?? line.product.units?.find((unit) => unit.is_base))}</p>
                      )}
                      <div className="text-sm text-charcoal/55">
                        {line.quoteError && line.unitPrice == null
                          ? <span className="text-coral">{line.quoteError}</span>
                          : line.unitPrice == null
                            ? (line.product.pricing_mode === "negotiable" && !line.requestedPrice ? "Enter the agreed price" : "Calculating price…")
                            : `${money(line.unitPrice)} each`}
                      </div>
                      {line.quote?.offline_estimate && (
                        <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-800">
                          <AlertTriangle size={12} />Estimate — the server rechecks price and stock
                        </p>
                      )}
                      {line.product.track_stock !== false && !line.product.allow_negative_stock && (
                        <p className={`mt-1 text-xs ${lowStock ? "font-medium text-amber-800" : "text-charcoal/45"}`}>
                          {fmtQty(left / Number(line.unit.conversion_factor ?? 1))} {unitLabel(line.unit)} in branch stock{lowStock ? " — running low" : ""}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <div className="font-semibold text-charcoal">{line.unitPrice == null ? "—" : money(line.quantity * line.unitPrice)}</div>
                      <div className="flex items-center gap-1 rounded-full border border-charcoal/10 px-1.5 py-0.5">
                        <button type="button" aria-label={`Decrease ${line.product.name}`} onClick={() => changeQty(line, -1)}
                          className="rounded-full p-1.5 text-charcoal/60 hover:bg-charcoal/5 hover:text-charcoal">
                          <Minus size={14} />
                        </button>
                        <input
                          key={line.quantity}
                          aria-label={`Quantity for ${line.product.name}`}
                          type="number" min="1" inputMode="numeric"
                          className="w-10 bg-transparent text-center text-sm outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                          defaultValue={line.quantity}
                          onBlur={(e) => setQtyDirect(line, e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                        />
                        <button type="button" aria-label={`Increase ${line.product.name}`} onClick={() => changeQty(line, 1)}
                          className="rounded-full p-1.5 text-charcoal/60 hover:bg-charcoal/5 hover:text-charcoal">
                          <Plus size={14} />
                        </button>
                      </div>
                      <button type="button" className="text-xs text-charcoal/45 hover:text-coral" onClick={() => changeQty(line, -line.quantity)}>Remove</button>
                    </div>
                  </div>

                  {(line.product.pricing_mode === "negotiable" && can("negotiate-price")) || line.product.pricing_mode === "price_range" ? (
                    <label className="block text-xs text-charcoal/60">
                      {line.product.pricing_mode === "negotiable" ? "Agreed unit price" : "Sale unit price"}
                      <input type="number" min="0" step="0.01" className="field-input mt-1 py-1"
                        value={line.requestedPrice ?? ""} onChange={(e) => changeRequestedPrice(line, e.target.value)} />
                    </label>
                  ) : null}
                  {line.product.pricing_mode === "negotiable" && !can("negotiate-price") && (
                    <p className="text-xs text-coral">You need permission to negotiate prices. Remove this item or ask a manager.</p>
                  )}
                  {line.product.pricing_mode === "wholesale" && (
                    <p className="text-xs text-charcoal/50">
                      {line.quote?.tier_min_quantity != null
                        ? `Tier at ${Number(line.quote.tier_min_quantity)}+ applies to ${Number(line.quote.quantity)} total units.`
                        : "Regular price applies until the first quantity tier."}
                    </p>
                  )}
                </div>
              );
            })}
            {cart.length === 0 && (
              <div className="card flex flex-col items-center gap-2 py-12 text-center text-charcoal/55 hover:shadow-none">
                <ShoppingCart size={28} className="text-charcoal/30" />
                <p className="font-medium text-charcoal/70">No items yet</p>
                <p className="text-sm">Scan a barcode or search above. Press <kbd className="rounded border border-charcoal/15 px-1.5 text-xs">/</kbd> to jump to search.</p>
              </div>
            )}
          </div>
        </div>

        {/* ── Right: checkout (sticky on desktop, bottom sheet on mobile) ── */}
        {sheetOpen && <button type="button" aria-label="Close checkout" className="fixed inset-0 z-30 bg-charcoal/40 md:hidden" onClick={() => setSheetOpen(false)} />}
        <aside
          aria-label="Checkout"
          className={`card ${sheetOpen
            ? "fixed inset-x-0 bottom-0 z-40 max-h-[88vh] overflow-y-auto rounded-b-none rounded-t-2xl shadow-2xl"
            : "hidden"} md:sticky md:top-4 md:block md:h-fit md:max-h-[calc(100vh-2rem)] md:overflow-y-auto md:rounded-card md:shadow-none`}
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-charcoal">Checkout</h3>
            <button type="button" aria-label="Close checkout" className="text-charcoal/50 hover:text-charcoal md:hidden" onClick={() => setSheetOpen(false)}><X size={20} /></button>
          </div>

          {(profiles.length > 1 || rules.customer_mode !== "hidden") && (
            <div className="mt-3 grid gap-2">
              {profiles.length > 1 && (
                <select aria-label="Sales flow" className="field-input w-full" value={profileId ?? ""}
                  onChange={(e) => setProfileId(e.target.value === "" ? null : Number(e.target.value))}>
                  {profiles.map((p) => <option key={p.id ?? "std"} value={p.id ?? ""}>{p.name}</option>)}
                </select>
              )}
              {rules.customer_mode !== "hidden" && (
                <select aria-label="Customer" className="field-input w-full" value={customer?.id ?? ""}
                  onChange={(e) => setCustomer(customers.find((c) => String(c.id) === e.target.value) ?? null)}>
                  <option value="">{rules.customer_mode === "required" ? "Select customer…" : "Walk-in customer"}</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              )}
            </div>
          )}

          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-charcoal/60">{offlineSelling ? "Estimated subtotal" : "Subtotal"}</dt>
              <dd className="text-charcoal">{money(subtotal)}</dd>
            </div>
            {rules.allow_discount && (
              <div className="flex items-center justify-between">
                <dt className="text-charcoal/60"><label htmlFor="pos-discount">Discount (MMK)</label></dt>
                <dd>
                  <input id="pos-discount" type="number" min={0} className="field-input w-28 py-1 text-right"
                    value={discount === 0 ? "" : discount} placeholder="0"
                    onChange={(e) => setDiscount(Number(e.target.value))} />
                </dd>
              </div>
            )}
            <div className="flex items-baseline justify-between border-t border-charcoal/10 pt-3">
              <dt className="font-semibold text-charcoal">{offlineSelling ? "Estimated total" : "Total"}</dt>
              <dd className="text-2xl font-semibold text-charcoal">{money(total)}</dd>
            </div>
          </dl>

          <div className="mt-4 border-t border-charcoal/10 pt-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-charcoal">Payment</span>
              {payments.length < payOptions.length && (
                <button type="button" className="text-sm font-medium text-olive hover:text-olive-dark" onClick={addPayment}>+ Split payment</button>
              )}
            </div>

            {rules.allow_credit && customer && (
              <label className="mt-2 flex items-center gap-2 text-sm text-charcoal/70">
                <input type="checkbox" checked={payLater}
                  onChange={(e) => {
                    setPayLater(e.target.checked);
                    if (e.target.checked) setPayments([{ method: payOptions[0]?.value ?? "cash", amount: "" }]);
                  }} />
                Customer pays later (credit)
              </label>
            )}
            {payLater && (
              <p className="mt-2 text-sm text-charcoal/70">
                Enter what the customer pays now, or leave it blank to put everything on their account.
              </p>
            )}

            <div className="mt-2 space-y-2">
              {payments.map((p, i) => (
                <div key={i} className="flex items-center gap-2">
                  <select aria-label="Payment method" className="field-input min-w-0 flex-1" value={p.method}
                    onChange={(e) => changeMethod(i, e.target.value)}>
                    {payOptions.filter((m) => m.value === p.method || !payments.some((o) => o.method === m.value)).map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                  {(!isSingle || p.method === "cash" || rules.allow_partial || payLater) && (
                    <input aria-label={`${p.method} amount`} type="number" min="0" step="1" inputMode="numeric"
                      className="field-input w-28 text-right"
                      placeholder={isSingle && !payLater ? String(total) : "0"}
                      value={p.amount}
                      onChange={(e) => updatePayment(i, { amount: e.target.value })} />
                  )}
                  {!isSingle && (
                    <button type="button" aria-label="Remove payment" className="text-charcoal/40 hover:text-coral" onClick={() => removePayment(i)}>
                      <X size={16} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Quick cash amounts */}
            {isSingle && !payLater && payments[0].method === "cash" && total > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button"
                  className={`rounded-full border px-3 py-1 text-xs ${payments[0].amount === "" ? "border-olive bg-softlime/40 text-olive-dark" : "border-charcoal/15 text-charcoal/70 hover:bg-warmcream"}`}
                  onClick={() => updatePayment(0, { amount: "" })}>
                  Exact
                </button>
                {cashSuggestions(total).map((v) => (
                  <button key={v} type="button"
                    className={`rounded-full border px-3 py-1 text-xs ${String(payments[0].amount) === String(v) ? "border-olive bg-softlime/40 text-olive-dark" : "border-charcoal/15 text-charcoal/70 hover:bg-warmcream"}`}
                    onClick={() => updatePayment(0, { amount: String(v) })}>
                    {v.toLocaleString("en-US")}
                  </button>
                ))}
              </div>
            )}

            {!isSingle && (
              <dl className="mt-3 space-y-1 text-sm">
                <div className="flex justify-between">
                  <dt className="text-charcoal/60">Paid</dt>
                  <dd className="text-charcoal">{money(paidCents / 100)}</dd>
                </div>
                {remainingCents > 0 && (
                  <div className="flex items-center justify-between text-coral">
                    <dt>Remaining</dt>
                    <dd className="flex items-center gap-2">
                      {money(remainingCents / 100)}
                      <button type="button" className="text-xs font-medium text-olive underline" onClick={() => fillRest(payments.length - 1)}>Fill last row</button>
                    </dd>
                  </div>
                )}
              </dl>
            )}

            {changeCents > 0 && (
              <p className={`mt-3 rounded-field px-3 py-2 text-sm font-medium ${changeCents <= cashCents ? "bg-softlime/30 text-olive-dark" : "bg-coral/10 text-coral"}`}>
                {changeCents <= cashCents
                  ? `Change due: ${money(changeCents / 100)}`
                  : "Change can only be given from cash. Reduce the card or wallet amount."}
              </p>
            )}
            {remainingCents > 0 && shortfallOk && (
              <p className="mt-2 text-sm text-charcoal">On the customer's account: {money(remainingCents / 100)}</p>
            )}
          </div>

          {offlineSelling && (
            <p className="mt-3 rounded-field border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-900">
              This sale will be queued with its payment details. Stock counts come from the last sync, and the server checks stock and price when it syncs.
            </p>
          )}

          {canSell ? (
            <>
              <button type="button" className="btn-primary mt-4 w-full" onClick={completeSale} disabled={submitting || Boolean(blockReason)}>
                {submitting ? "Saving sale…" : offlineSelling ? `Queue sale · ${money(total)}` : `Complete sale · ${money(total)}`}
              </button>
              {blockReason && cart.length > 0 && <p className="mt-2 text-center text-xs text-charcoal/55">{blockReason}</p>}
            </>
          ) : (
            <p className="mt-4 text-sm text-charcoal/60">You can view POS, but completing sales requires the POS create permission.</p>
          )}
        </aside>
      </div>

      {/* Mobile bottom bar */}
      {!sheetOpen && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-charcoal/10 bg-ivory/95 px-4 py-3 backdrop-blur md:hidden">
          <button type="button" className="btn-primary flex w-full items-center justify-between" disabled={cart.length === 0} onClick={() => setSheetOpen(true)}>
            <span className="inline-flex items-center gap-2"><ShoppingCart size={16} />{itemCount} item{itemCount === 1 ? "" : "s"}</span>
            <span>Checkout · {money(total)}</span>
          </button>
        </div>
      )}

      <BarcodeScannerModal isOpen={showScanner} onClose={() => setShowScanner(false)} onScan={handleBarcodeScan} />

      {/* Choose the sale unit before adding the product to the cart. */}
      {unitPicking && (
        <div role="dialog" aria-modal="true" aria-label={`Choose a sale unit for ${unitPicking.product.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4"
          onKeyDown={(e) => { if (e.key === "Escape") setUnitPicking(null); }}
          onClick={(e) => { if (e.target === e.currentTarget) setUnitPicking(null); }}>
          <div className="card w-full max-w-md p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-charcoal">Choose sale unit</h3>
              <button type="button" aria-label="Close" className="text-charcoal/50 hover:text-charcoal" onClick={() => setUnitPicking(null)}><X size={20} /></button>
            </div>
            <p className="mt-1 text-sm text-charcoal/60">{unitPicking.product.name}{unitPicking.variant ? ` · ${unitPicking.variant.display_label}` : ""}</p>
            <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
              {(unitPicking.product.units ?? []).filter((unit) => unit.is_sellable !== false).map((unit) => (
                <button key={unit.id} type="button"
                  className="flex w-full items-center justify-between rounded-field border border-charcoal/10 px-4 py-3 text-left text-sm hover:bg-warmcream"
                  onClick={() => addToCart(unitPicking.product, unitPicking.variant, unit)}>
                  <span>
                    <span className="block font-medium text-charcoal">{unitLabel(unit)}{unit.is_base ? " · base unit" : ""}</span>
                    {Number(unit.conversion_factor ?? 1) !== 1 && <span className="mt-0.5 block text-xs text-charcoal/50">1 {unitLabel(unit)} = {fmtQty(unit.conversion_factor)} {unitLabel(unitPicking.product.base_unit ?? unitPicking.product.units?.find((item) => item.is_base))}</span>}
                  </span>
                  <span className="font-medium text-charcoal">{money(unit.selling_price ?? 0)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Variant picker */}
      {picking && (
        <div role="dialog" aria-modal="true" aria-label={`Choose a variant of ${picking.product.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50 p-4"
          onKeyDown={(e) => { if (e.key === "Escape") setPicking(null); }}
          onClick={(e) => { if (e.target === e.currentTarget) setPicking(null); }}>
          <div className="card w-full max-w-md p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-charcoal">{picking.product.name}</h3>
              <button type="button" aria-label="Close" className="text-charcoal/50 hover:text-charcoal" onClick={() => setPicking(null)}><X size={20} /></button>
            </div>
            <p className="mt-1 text-sm text-charcoal/60">Choose a variant to add{offlineSelling ? ". Stock is from the last saved snapshot." : "."}</p>
            <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
              {picking.variants.map((v) => {
                const remainingStock = stockAfterQueuedSales(picking.product, v, pendingSales, branchId);
                const out = remainingStock <= 0;
                return (
                  <button key={v.id} type="button" disabled={out}
                    className="flex w-full items-center justify-between rounded-field border border-charcoal/10 px-4 py-3 text-left text-sm hover:bg-warmcream disabled:opacity-40"
                    onClick={() => { setPicking(null); beginAddToCart(picking.product, v); }}>
                    <span className="font-medium">{v.display_label}</span>
                    <span className="text-charcoal/50">
                      {out ? "Out of stock" : `${fmtQty(remainingStock)} available${offlineSelling ? " (saved)" : ""}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
