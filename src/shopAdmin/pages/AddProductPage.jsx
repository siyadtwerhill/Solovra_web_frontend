import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useLocation } from "react-router-dom";
import {
  Camera, Package, Trash2, Plus, DollarSign, Handshake, ArrowLeftRight, Layers3, AlertTriangle,
} from "lucide-react";
import apiService from "../../services/api";
import ShoppilotLoader from "../../components/ShoppilotLoader";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import FieldRenderer, { cleanCustomFields, isEmptyValue } from "../components/FieldRenderer";
import { useDialog } from "../../contexts/DialogContext";

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALL_MODES = ["fixed", "negotiable", "price_range", "wholesale"];
const MODES = {
  fixed:       { label: "Fixed price",        desc: "Same price for everyone",    icon: DollarSign },
  negotiable:  { label: "Negotiable",         desc: "Allow customer negotiation", icon: Handshake },
  price_range: { label: "Price range",        desc: "Minimum to maximum price",   icon: ArrowLeftRight },
  wholesale:   { label: "Tiered / wholesale", desc: "Price by quantity",          icon: Layers3 },
};
const EMPTY = {
  name:"", categoryId:"", brandId:"", branchId:"", productBranchId:"", description:"", notes:"", unitId:"",
  cost:"", selling:"", minPrice:"", minMarginType:"percentage", minMarginValue:"", minStock:"", stock:"",
};

const toList = (res, key) => {
  const d = res?.[key] ?? res?.data ?? res;
  return Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : [];
};
const mmk = (n) => `${Math.round(Number(n)).toLocaleString("en-US")} MMK`;

function Section({ id, title, hint, error, children }) {
  return (
    <section id={id} tabIndex={-1} className="card mt-5 scroll-mt-24 outline-none hover:shadow-none">
      <h2 className="font-display text-lg font-semibold text-charcoal">{title}</h2>
      {hint && <p className="mt-1 text-sm text-charcoal/60">{hint}</p>}
      {error && <p role="alert" className="mt-2 text-sm text-coral">{error}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

// Label + control + hint/error, with the label properly tied to the control.
function Field({ id, label, required, hint, error, className = "", children }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="field-label">{label}{required && <span className="text-coral"> *</span>}</label>
      {children}
      {error
        ? <p id={`${id}-error`} className="mt-1 text-xs text-coral">{error}</p>
        : hint && <p className="mt-1 text-xs text-charcoal/50">{hint}</p>}
    </div>
  );
}

function MoneyInput({ id, invalid, className = "", ...props }) {
  return (
    <div className={`relative ${className}`}>
      <input id={id} type="number" inputMode="decimal" min="0" aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-error` : undefined} className="field-input pr-14" {...props} />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-charcoal/45">MMK</span>
    </div>
  );
}

export default function AddProductPage() {
  const { token, role, user } = useAuth();
  const { confirm } = useDialog();
  const { can, isBranchHead } = usePermissions();
  const navigate        = useNavigate();
  const { id }          = useParams();
  const { pathname }    = useLocation();
  const accountCode     = pathname.split("/")[1];
  const isEdit          = !!id;
  const isStaff         = role === "staff" || isBranchHead;
  const fileRef         = useRef(null);
  const dirtyRef        = useRef(false);
  const saveRef         = useRef(null);

  const [categories,   setCategories]   = useState([]);
  const [brands,       setBrands]       = useState([]);
  const [units,        setUnits]        = useState([]);
  const [branches,     setBranches]     = useState([]);
  const [branchModeEnabled, setBranchModeEnabled] = useState(false);
  const [blueprints,   setBlueprints]   = useState([]);
  const [lookupsReady, setLookupsReady] = useState(false);
  const [blueprintId,  setBlueprintId]  = useState("");
  const [form,         setForm]         = useState(null);
  const [typeLoading,  setTypeLoading]  = useState(false);
  const [original,     setOriginal]     = useState(null);
  const [f,            setF]            = useState(EMPTY);
  const [fieldErr,     setFieldErr]     = useState(null); // { key, message }
  const [dirty,        setDirty]        = useState(false);
  const clearErr = (key) => setFieldErr((e) => (e?.key === key ? null : e));
  const markDirty = () => { dirtyRef.current = true; setDirty(true); };
  const set = (k, v) => { setF((s) => ({ ...s, [k]: v })); clearErr(k); };
  const [pricingMode,  setPricingMode]  = useState("fixed");
  const [tiers,        setTiers]        = useState([]);
  const [deletedTierIds, setDeletedTierIds] = useState([]);
  const [wholesaleUnitId, setWholesaleUnitId] = useState(null);
  const [custom,       setCustom]       = useState({});
  const [image,        setImage]        = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [removeImage,  setRemoveImage]  = useState(false);
  const [loading, setLoading] = useState(isEdit);
  const [saving,  setSaving]  = useState(false);
  const [error,   setError]   = useState(null);
  const [stockDirty, setStockDirty] = useState(false);

  const isBundleEdit = isEdit && original?.product_type === "bundle";
  const kind = isEdit ? original?.product_type ?? "neutral" : "neutral";
  const ownsStock = isEdit ? original?.stock_mode === "own" : true;

  useEffect(() => {
    let active = true;
    const requests = [
      ["categories", apiService.getCategories(token)],
      ["brands", apiService.getBrands(token)],
      ["units", apiService.getUnits(token)],
      ...(!isStaff ? [["branches", apiService.getBranches(token)]] : []),
      ...(!isEdit ? [["blueprints", apiService.getBlueprints(token)]] : []),
    ];
    Promise.allSettled(requests.map(([, request]) => request)).then((results) => {
      if (!active) return;
      const data = Object.fromEntries(requests.map(([key], i) => [key, results[i]]));
      const value = (key) => data[key]?.status === "fulfilled" ? data[key].value : null;
      setCategories(toList(value("categories"), "categories"));
      setBrands(toList(value("brands"), "brands"));
      setUnits(toList(value("units"), "units"));
      const availableBranches = (value("branches")?.branches ?? value("branches") ?? []).filter((branch) => branch.is_active !== false && branch.is_active !== 0);
      setBranches(availableBranches);
      setBranchModeEnabled(Boolean(value("branches")?.branch_mode_enabled));
      if (availableBranches.length === 1) setF((current) => current.branchId ? current : { ...current, branchId: String(availableBranches[0].id) });
      const activeBlueprints = toList(value("blueprints"), "blueprints").filter((x) => x.status === "active");
      setBlueprints(activeBlueprints);
      if (!isEdit) setBlueprintId(String((activeBlueprints.find((x) => x.is_default) ?? activeBlueprints[0])?.id ?? ""));
      const failed = results.find((r) => r.status === "rejected");
      if (failed) setError(failed.reason?.message ?? "Some page data failed to load.");
      setLookupsReady(true);
    });
    return () => { active = false; };
  }, [token, isEdit, isStaff]);

  useEffect(() => {
    if (!blueprintId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTypeLoading(false);
      return;
    }
    let active = true;
    setTypeLoading(true);
    apiService.getBlueprintForm(token, blueprintId)
      .then((data) => {
        if (!active) return;
        setForm(data);
        if (!isEdit) {
          const pol = data.pricing_policy ?? {};
          const allowed = pol.allowed_modes?.length ? pol.allowed_modes : ALL_MODES;
          setPricingMode(allowed.includes(pol.default_mode) ? pol.default_mode : allowed[0]);
          setCustom({});
          setF((s) => ({ ...s, unitId: "" }));
        }
      })
      .catch((e) => { if (active) setError(e.message); })
      .finally(() => { if (active) setTypeLoading(false); });
    return () => { active = false; };
  }, [token, blueprintId, isEdit]);

  useEffect(() => {
    if (isEdit || !units.length || f.unitId) return;
    const wantId = form?.unit_policy?.default_base_unit_id;
    const want = String(form?.unit_policy?.default_base_unit ?? "").toLowerCase();
    const pick = units.find((u) => wantId != null && u.id === wantId)
      ?? units.find((u) => want && (String(u.name).toLowerCase() === want || String(u.symbol).toLowerCase() === want))
      ?? units.find((u) => u.is_system && u.type === "quantity") ?? units[0];
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (pick) set("unitId", String(pick.id));
  }, [units, form, isEdit]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isEdit) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    apiService.getProduct(token, id)
      .then(({ product: p }) => {
        if (p.product_type === "bundle") {
          navigate(`/${accountCode}/v1/products/${id}/bundles`, { replace: true });
          return;
        }
        const base = p.base_unit ?? (p.units ?? []).find((u) => u.is_base) ?? p.units?.[0] ?? null;
        setWholesaleUnitId(base?.id ?? null);
        setOriginal(p);
        setBlueprintId(p.blueprint_id ? String(p.blueprint_id) : "");
        setPricingMode(p.pricing_mode || "fixed");
        setCustom(p.custom_fields ?? {});
        setImagePreview(p.image_url ?? null);
        setF({
          name: p.name ?? "", categoryId: p.category_id ? String(p.category_id) : "",
          brandId: p.brand_id ? String(p.brand_id) : "", branchId: "",
          productBranchId: p.branch_id ? String(p.branch_id) : "",
          description: p.description ?? "", notes: p.internal_notes ?? "",
          unitId: base?.unit_id != null ? String(base.unit_id) : "", cost: p.cost_price ?? "",
          selling: base?.selling_price ?? "", minPrice: p.min_price ?? "",
          minMarginType: p.min_margin_type ?? "percentage",
          minMarginValue: p.min_margin_value ?? p.min_margin_percent ?? "", minStock: p.min_stock ?? "",
          stock: "",
        });
        setStockDirty(false);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [token, id, isEdit, navigate, accountCode]);

  const assignedStockBranchId = isStaff ? (user?.branch?.id ?? user?.staff?.branch_id ?? null) : (f.branchId || null);

  useEffect(() => {
    if (!isStaff && branches.length === 1 && !f.branchId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setF((current) => current.branchId ? current : { ...current, branchId: String(branches[0].id) });
    }
  }, [isStaff, branches, f.branchId]);

  useEffect(() => {
    if (!isEdit || !assignedStockBranchId || !ownsStock) return;
    let active = true;
    apiService.getProduct(token, id, { branch_id: assignedStockBranchId })
      .then(({ product }) => {
        if (!active) return;
        const balance = String(Number(product.available_stock ?? 0));
        setOriginal((current) => current ? { ...current, branch_stock: balance } : current);
        if (!stockDirty) setF((current) => ({ ...current, stock: balance }));
      })
      .catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [token, id, isEdit, assignedStockBranchId, ownsStock, stockDirty]);

  useEffect(() => {
    if (!isEdit || pricingMode !== "wholesale") return;
    apiService.getPriceRules(token, id)
      .then((rows) => setTiers(rows.map((row) => ({ ...row, min_quantity: String(row.min_quantity ?? ""), price: String(row.price ?? "") }))))
      .catch((e) => setError(e.message));
  }, [token, id, isEdit, pricingMode]);

  // Warn before closing the tab with unsaved edits; Ctrl/Cmd+S saves.
  useEffect(() => {
    const beforeUnload = (e) => { if (dirtyRef.current) { e.preventDefault(); e.returnValue = ""; } };
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveRef.current?.(); }
    };
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const caps       = form?.capabilities   ?? {};
  const policy     = useMemo(() => form?.pricing_policy ?? {}, [form]);
  const decimals   = !!caps.decimal_quantities;
  const sections   = form?.sections ?? [];

  const sf   = (k) => form?.system_fields?.[k] ?? {};
  const hide = (k) => !!sf(k).hidden;
  const req  = (k) => !hide(k) && (k === "name" || !!sf(k).required);
  const fe   = (key) => (fieldErr?.key === key ? fieldErr.message : null);

  const costRequired = (!!policy.cost_required || req("cost_price")) && !isBundleEdit;
  const modes = useMemo(() => {
    const allowed = policy.allowed_modes?.length ? policy.allowed_modes : ALL_MODES;
    return isEdit && original?.pricing_mode && !allowed.includes(original.pricing_mode)
      ? [...allowed, original.pricing_mode] : allowed;
  }, [policy, isEdit, original]);

  const unitOptions = useMemo(() => {
    const ids = form?.unit_policy?.allowed_unit_ids ?? [];
    const names = (form?.unit_policy?.allowed_units ?? []).map((s) => String(s).toLowerCase());
    const match = units.filter((u) => ids.includes(u.id)
      || names.includes(String(u.name).toLowerCase()) || names.includes(String(u.symbol).toLowerCase()));
    const list = match.length ? match : units;
    const current = units.find((u) => String(u.id) === f.unitId);
    return current && !list.includes(current) ? [...list, current] : list;
  }, [units, form, f.unitId]);

  // Live pricing feedback so the owner sees the effect of cost / price / margin while typing.
  const costNum = f.cost !== "" ? Number(f.cost) : null;
  const sellNum = f.selling !== "" ? Number(f.selling) : null;
  const profit = costNum != null && sellNum != null ? sellNum - costNum : null;
  const marginPct = profit != null && sellNum > 0 ? (profit / sellNum) * 100 : null;
  const lowestAllowed = costNum != null && f.minMarginValue !== "" && !Number.isNaN(Number(f.minMarginValue))
    ? (f.minMarginType === "percentage" ? costNum * (1 + Number(f.minMarginValue) / 100) : costNum + Number(f.minMarginValue))
    : null;
  const belowCost = profit != null && profit < 0;
  const belowFloor = !belowCost && lowestAllowed != null && sellNum != null && sellNum < lowestAllowed;

  function handleFile(e) {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("Please choose an image file.");
    if (file.size > MAX_IMAGE_BYTES) return setError("Image must be 2 MB or smaller.");
    if (imagePreview?.startsWith("blob:")) URL.revokeObjectURL(imagePreview);
    setError(null); clearErr("image"); markDirty();
    setImage(file); setRemoveImage(false); setImagePreview(URL.createObjectURL(file));
  }

  const updateTier = (i, fld, v) => { clearErr("tiers"); setTiers((t) => t.map((row, idx) => (idx === i ? { ...row, [fld]: v } : row))); };
  const addTier = () => { markDirty(); setTiers((rows) => [...rows, { min_quantity: !isEdit && rows.length === 0 ? 1 : "", price: "" }]); };
  const removeTier = (i) => {
    markDirty();
    const tier = tiers[i];
    if (tier?.id) setDeletedTierIds((ids) => [...ids, tier.id]);
    setTiers((rows) => rows.filter((_, idx) => idx !== i));
  };

  // Returns { key, message } for the first problem, or null.
  function validate() {
    const bad = (key, message) => ({ key, message });
    if (!f.name.trim()) return bad("name", "Product name is required.");
    if (isBundleEdit) return null;
    if (f.selling === "" || Number(f.selling) < 0) return bad("selling", "Selling price is required.");
    if (!f.unitId) return bad("unitId", "No units are set up for your shop yet. Add one under Inventory > Units first.");
    if (costRequired && f.cost === "") return bad("cost", "Cost price is required for this product type.");
    if (f.minMarginValue !== "" && f.cost === "" && (original?.cost_price === null || original?.cost_price === undefined)) return bad("cost", "Enter a cost price to calculate the minimum selling price.");
    if (req("category_id") && !f.categoryId) return bad("categoryId", "Category is required.");
    if (req("brand_id") && !f.brandId) return bad("brandId", "Brand is required.");
    if (req("description") && !f.description.trim()) return bad("description", "Description is required.");
    if (req("internal_notes") && !f.notes.trim()) return bad("notes", "Internal notes are required.");
    if (req("image") && !image && !imagePreview) return bad("image", "An image is required.");
    if (req("min_stock") && f.minStock === "") return bad("minStock", "Low-stock level is required.");
    const whole = (v) => v === "" || Number.isInteger(Number(v));
    if (!decimals && ownsStock && !whole(f.stock)) return bad("stock", "This product type only allows whole quantities.");
    if (!decimals && !whole(f.minStock)) return bad("minStock", "Low-stock level must be a whole number.");
    if (pricingMode === "wholesale") {
      if (!tiers.length) return bad("tiers", "Add at least one wholesale quantity and price tier.");
      if (tiers.some((t) => !t.min_quantity || Number(t.min_quantity) <= 0 || t.price === "" || Number(t.price) < 0))
        return bad("tiers", "Each wholesale tier needs a quantity greater than zero and a price.");
      if (!decimals && tiers.some((t) => !whole(t.min_quantity)))
        return bad("tiers", "Wholesale quantities must be whole numbers for this product type.");
      if (new Set(tiers.map((t) => Number(t.min_quantity))).size !== tiers.length)
        return bad("tiers", "Wholesale quantities must be unique.");
    }
    for (const s of sections) for (const fld of s.fields) {
      if (fld.required && isEmptyValue(fld, custom[fld.key])) return bad(`section-${s.key}`, `${fld.label} is required.`);
    }
    return null;
  }

  function focusField(key) {
    requestAnimationFrame(() => {
      const el = document.getElementById(key.startsWith("section-") ? key : `field-${key}`);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus?.({ preventScroll: true });
    });
  }

  async function save() {
    if (saving || loading || typeLoading || !lookupsReady) return;
    setError(null);
    const problem = validate();
    if (problem) { setFieldErr(problem); focusField(problem.key); return; }
    setFieldErr(null);
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("name", f.name.trim());
      if (!hide("category_id") && (f.categoryId || isEdit)) fd.append("category_id", f.categoryId);
      if (!hide("brand_id") && (f.brandId || isEdit))    fd.append("brand_id", f.brandId);
      if (!hide("description"))    fd.append("description", f.description);
      if (!hide("internal_notes")) fd.append("internal_notes", f.notes);
      if (!hide("image") && image) fd.append("image", image);
      if (!hide("image") && isEdit && removeImage) fd.append("remove_image", "1");
      if (!hide("min_stock") && f.minStock !== "") fd.append("min_stock", f.minStock);
      if (!isBundleEdit) {
        fd.append("pricing_mode", pricingMode);
        fd.append("selling_price", f.selling);
        fd.append("unit_id", f.unitId);
        if (!hide("cost_price") && f.cost !== "")      fd.append("cost_price", f.cost);
        fd.append("min_margin_type", f.minMarginValue === "" ? "" : f.minMarginType);
        fd.append("min_margin_value", f.minMarginValue);
        if (pricingMode === "price_range" && !hide("min_price") && f.minPrice !== "") fd.append("min_price", f.minPrice);
      }
      const cf = cleanCustomFields(sections, custom, { nulls: isEdit });
      if (Object.keys(cf).length) fd.append("custom_fields", JSON.stringify(cf));
      if (isEdit) {
        if (!isStaff && branchModeEnabled) fd.append("branch_id", f.productBranchId || "");
        if (ownsStock && stockDirty) {
          if (!assignedStockBranchId) throw new Error("Select a stock branch before changing its balance.");
          fd.append("current_stock", f.stock === "" ? "0" : f.stock);
          fd.append("stock_branch_id", String(assignedStockBranchId));
        }
        await apiService.updateProduct(token, id, fd);
        if (pricingMode === "wholesale") {
          await Promise.all([
            ...deletedTierIds.map((tierId) => apiService.deletePriceRule(token, id, tierId)),
            ...tiers.map((tier) => {
              const data = { min_quantity: tier.min_quantity, price: tier.price };
              return tier.id
                ? apiService.updatePriceRule(token, id, tier.id, data)
                : apiService.addPriceRule(token, id, { ...data, unit_id: wholesaleUnitId });
            }),
          ]);
        }
        dirtyRef.current = false;
        navigate(`/${accountCode}/v1/products/${id}`);
        return;
      }
      fd.append("product_type", "neutral");
      if (blueprintId) fd.append("blueprint_id", blueprintId);
      if (!isStaff && branchModeEnabled && f.productBranchId) fd.append("branch_id", f.productBranchId);
      if (assignedStockBranchId) fd.append("stock_branch_id", String(assignedStockBranchId));
      if (ownsStock && f.stock !== "") fd.append("opening_stock", f.stock);
      if (pricingMode === "wholesale") {
        tiers.forEach((t, i) => {
          fd.append(`wholesale_tiers[${i}][min_quantity]`, t.min_quantity);
          fd.append(`wholesale_tiers[${i}][price]`, t.price);
        });
      }
      const res = await apiService.createProduct(token, fd);
      dirtyRef.current = false;
      navigate(`/${accountCode}/v1/products/${res.product.id}`);
    } catch (e) {
      setError(e.message);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSaving(false);
    }
  }
  saveRef.current = save;

  async function cancel() {
    if (dirtyRef.current && !await confirm("Discard your changes?", { title: "Discard changes", danger: true, confirmLabel: "Discard" })) return;
    dirtyRef.current = false;
    navigate(isEdit ? `/${accountCode}/v1/products/${id}` : `/${accountCode}/v1/products`);
  }

  if (!can(isEdit ? "products.edit" : "products.create")) {
    return (
      <div className="card mx-auto max-w-4xl text-sm text-charcoal/70 hover:shadow-none">
        You don't have permission to {isEdit ? "edit" : "add"} products.
      </div>
    );
  }

  const showPricing = !isBundleEdit;
  const ready = !loading && lookupsReady && !typeLoading;
  const showMinStock = kind !== "bundle" && !hide("min_stock");
  const showInventory = showPricing && (ownsStock || showMinStock || (!isStaff && branchModeEnabled));
  const bannerMessage = error || fieldErr?.message;

  return (
    <div className="mx-auto max-w-4xl pb-10">
      {/* Sticky action bar */}
      <div className="sticky top-0 z-20 -mx-1 flex flex-wrap items-center justify-between gap-3 border-b border-charcoal/10 bg-ivory/90 px-1 py-3 backdrop-blur">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">{isEdit ? "Edit product" : "Add product"}</h1>
          {dirty && <p className="text-xs text-amber-800">Unsaved changes</p>}
        </div>
        <div className="flex gap-3">
          <button type="button" className="btn-secondary" onClick={cancel} disabled={saving}>Cancel</button>
          <button type="button" className="btn-primary" onClick={save} disabled={saving || loading || typeLoading || !lookupsReady} title="Ctrl/⌘ + S">
            {saving ? "Saving…" : isEdit ? "Save changes" : "Create product"}
          </button>
        </div>
      </div>

      {bannerMessage && (
        <div role="alert" className="mt-4 rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">{bannerMessage}</div>
      )}
      {lookupsReady && !isEdit && blueprints.length === 0 && (
        <div className="mt-4 rounded-field border border-charcoal/10 bg-warmcream px-4 py-3 text-sm text-charcoal">
          This shop has no active product type yet. Create one under Blueprints first.
        </div>
      )}
      {!ready && (
        <div className="flex min-h-[55vh] items-center justify-center">
          <ShoppilotLoader size={72} duration={1800} label={isEdit ? "Loading product form…" : "Loading product types and form…"} />
        </div>
      )}

      {ready && (
        <div onChangeCapture={markDirty}>
          {/* Basics */}
          <Section title="Basic information">
            <div className={`grid gap-6 ${hide("image") ? "" : "md:grid-cols-[10rem_1fr]"}`}>
              {!hide("image") && (
                <div>
                  <div className="flex aspect-square items-center justify-center overflow-hidden rounded-field border border-charcoal/10 bg-warmcream">
                    {imagePreview
                      ? <img src={imagePreview} alt="Product preview" className="h-full w-full object-cover" />
                      : <Package size={32} className="text-charcoal/30" />}
                  </div>
                  <input ref={fileRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
                  <button id="field-image" type="button" onClick={() => fileRef.current?.click()} className="btn-secondary mt-2 w-full py-1.5 text-sm">
                    <Camera size={14} /> {imagePreview ? "Change" : "Add image"}{req("image") && <span className="text-coral"> *</span>}
                  </button>
                  {fe("image")
                    ? <p className="mt-1 text-xs text-coral">{fe("image")}</p>
                    : <p className="mt-1 text-center text-xs text-charcoal/45">Image file, up to 2 MB</p>}
                  {imagePreview && !req("image") && (
                    <button type="button" className="mt-1.5 flex w-full items-center justify-center gap-1.5 text-xs text-charcoal/50 hover:text-coral"
                      onClick={() => { markDirty(); setImage(null); setImagePreview(null); setRemoveImage(true); }}>
                      <Trash2 size={12} /> Remove
                    </button>
                  )}
                </div>
              )}
              <div className="space-y-4">
                <Field id="field-name" label="Product name" required error={fe("name")}>
                  <input id="field-name" className="field-input" value={f.name} autoFocus={!isEdit}
                    aria-invalid={!!fe("name") || undefined} aria-describedby={fe("name") ? "field-name-error" : undefined}
                    onChange={(e) => set("name", e.target.value)} />
                </Field>
                {!isEdit && blueprints.length > 1 && (
                  <Field id="field-blueprint" label="Product type" hint="Changes which fields this form asks for.">
                    <select id="field-blueprint" className="field-input" value={blueprintId} onChange={(e) => setBlueprintId(e.target.value)}>
                      {blueprints.map((b) => <option key={b.id} value={b.id}>{b.name}{b.is_default ? " (Default)" : ""}</option>)}
                    </select>
                  </Field>
                )}
                {isEdit && original?.blueprint && (
                  <p className="text-sm text-charcoal/60">Product type: <span className="font-medium text-charcoal">{original.blueprint.name}</span></p>
                )}
                {(!hide("category_id") || !hide("brand_id")) && (
                  <div className="grid gap-4 md:grid-cols-2">
                    {!hide("category_id") && (
                      <Field id="field-categoryId" label="Category" required={req("category_id")} error={fe("categoryId")}>
                        <select id="field-categoryId" className="field-input" value={f.categoryId} aria-invalid={!!fe("categoryId") || undefined} onChange={(e) => set("categoryId", e.target.value)}>
                          <option value="">{req("category_id") ? "Select a category" : "No category"}</option>
                          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </Field>
                    )}
                    {!hide("brand_id") && (
                      <Field id="field-brandId" label="Brand" required={req("brand_id")} error={fe("brandId")}>
                        <select id="field-brandId" className="field-input" value={f.brandId} aria-invalid={!!fe("brandId") || undefined} onChange={(e) => set("brandId", e.target.value)}>
                          <option value="">{req("brand_id") ? "Select a brand" : "No brand"}</option>
                          {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </select>
                      </Field>
                    )}
                  </div>
                )}
                {!hide("description") && (
                  <Field id="field-description" label="Description" required={req("description")} error={fe("description")}>
                    <textarea id="field-description" className="field-input resize-y" rows={3} value={f.description}
                      aria-invalid={!!fe("description") || undefined} onChange={(e) => set("description", e.target.value)} />
                  </Field>
                )}
              </div>
            </div>
          </Section>

          {isEdit && original?.product_type === "variant" && (
            <Section title="Variants">
              <p className="text-sm text-charcoal/70">Variants are managed on their own page.{" "}
                <Link className="font-semibold text-olive-dark" to={`/${accountCode}/v1/products/${id}/variants`}>Manage variants</Link>
              </p>
            </Section>
          )}
          {isEdit && original?.product_type === "bundle" && (
            <Section title="Bundle">
              <p className="text-sm text-charcoal/70">Components and the bundle price are edited on the bundle page.{" "}
                <Link className="font-semibold text-olive-dark" to={`/${accountCode}/v1/products/${id}/bundles`}>Manage bundle</Link>
              </p>
            </Section>
          )}

          {/* Pricing */}
          {showPricing && (
            <Section title="Pricing">
              {modes.length > 1 && (
                <div className="mb-5">
                  <p className="field-label">How is this product priced?</p>
                  <div role="radiogroup" aria-label="Selling price type" className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-4">
                    {modes.map((m) => {
                      const meta = MODES[m] ?? { label: m, desc: "", icon: DollarSign };
                      const Icon = meta.icon;
                      const on = pricingMode === m;
                      return (
                        <button key={m} type="button" role="radio" aria-checked={on}
                          onClick={() => { markDirty(); setPricingMode(m); }}
                          className={`rounded-field border p-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-olive/40 ${on ? "border-olive bg-softlime/15" : "border-charcoal/10 hover:border-charcoal/20"}`}>
                          <Icon size={18} className={on ? "text-olive-dark" : "text-charcoal/40"} />
                          <p className={`mt-2 text-sm font-semibold ${on ? "text-olive-dark" : "text-charcoal"}`}>{meta.label}</p>
                          <p className="mt-0.5 text-xs text-charcoal/50">{meta.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-3">
                {!hide("cost_price") && (
                  <Field id="field-cost" label="Cost price" required={costRequired} error={fe("cost")} hint="What you pay per unit (purchase or average cost)">
                    <MoneyInput id="field-cost" invalid={!!fe("cost")} value={f.cost} onChange={(e) => set("cost", e.target.value)} />
                  </Field>
                )}
                <Field id="field-selling" label="Selling price" required error={fe("selling")}>
                  <MoneyInput id="field-selling" invalid={!!fe("selling")} value={f.selling} onChange={(e) => set("selling", e.target.value)} />
                </Field>
                <Field id="field-unitId" label="Sold per" error={fe("unitId")}
                  hint={isEdit ? "The unit can't change once stock has moved." : "Other units (box, dozen) can be added later."}>
                  <select id="field-unitId" className="field-input cursor-pointer" value={f.unitId} onChange={(e) => set("unitId", e.target.value)}>
                    {unitOptions.map((u) => <option key={u.id} value={String(u.id)}>{u.name} ({u.symbol})</option>)}
                  </select>
                </Field>
              </div>

              {profit != null && (
                <p aria-live="polite" className={`mt-3 flex items-start gap-2 rounded-field px-3 py-2 text-sm ${belowCost ? "bg-coral/10 text-coral" : belowFloor ? "bg-amber-500/10 text-amber-900" : "bg-softlime/25 text-olive-dark"}`}>
                  {(belowCost || belowFloor) && <AlertTriangle size={16} className="mt-0.5 shrink-0" />}
                  <span>
                    {belowCost
                      ? `Selling below cost: you'd lose ${mmk(Math.abs(profit))} on each unit.`
                      : belowFloor
                        ? `Below your minimum margin — the lowest allowed price is ${mmk(lowestAllowed)}.`
                        : `Profit ${mmk(profit)} per unit${marginPct != null ? ` (${marginPct.toFixed(1)}% margin)` : ""}.`}
                  </span>
                </p>
              )}

              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <Field id="field-minMarginType" label="Minimum margin"
                  hint={lowestAllowed != null
                    ? `Lowest allowed selling price: ${mmk(lowestAllowed)}.`
                    : f.minMarginType === "percentage"
                      ? "Minimum selling price is cost plus this percentage."
                      : "Minimum selling price is cost plus this amount per sale unit."}>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-2">
                    <select id="field-minMarginType" className="field-input" value={f.minMarginType} onChange={(e) => set("minMarginType", e.target.value)}>
                      <option value="percentage">Percentage</option>
                      <option value="amount">Fixed amount (MMK)</option>
                    </select>
                    <input id="field-minMarginValue" aria-label="Minimum margin value" type="number" min="0" max={f.minMarginType === "percentage" ? "99.99" : undefined}
                      step={f.minMarginType === "percentage" ? "0.01" : "1"} className="field-input"
                      placeholder={f.minMarginType === "percentage" && policy.min_margin_percent != null ? String(policy.min_margin_percent) : "0"}
                      value={f.minMarginValue} onChange={(e) => set("minMarginValue", e.target.value)} />
                  </div>
                </Field>
                {pricingMode === "price_range" && !hide("min_price") && (
                  <Field id="field-minPrice" label="Minimum allowed price" hint="Cashiers can't sell below this.">
                    <MoneyInput id="field-minPrice" value={f.minPrice} onChange={(e) => set("minPrice", e.target.value)} />
                  </Field>
                )}
              </div>

              {pricingMode === "wholesale" && (
                <div id="field-tiers" tabIndex={-1} className="mt-6 outline-none">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="field-label mb-0">Wholesale tiers</p>
                      <p className="mt-1 text-xs text-charcoal/50">
                        {isEdit ? "Set the price for each minimum quantity." : "Set the price that applies when a customer buys this quantity or more."}
                      </p>
                    </div>
                    <button type="button" className="btn-secondary py-1.5 text-sm" onClick={addTier}><Plus size={14} /> Add tier</button>
                  </div>
                  {fe("tiers") && <p role="alert" className="mt-2 text-sm text-coral">{fe("tiers")}</p>}
                  <div className="mt-2 space-y-2">
                    {tiers.map((t, i) => (
                      <div key={t.id ?? `new-${i}`} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                        <div>
                          <label htmlFor={`tier-qty-${i}`} className="field-label text-xs">Minimum quantity</label>
                          <input id={`tier-qty-${i}`} type="number" min="0" step={decimals ? "0.0001" : "1"} className="field-input py-1.5" value={t.min_quantity} onChange={(e) => updateTier(i, "min_quantity", e.target.value)} />
                        </div>
                        <div>
                          <label htmlFor={`tier-price-${i}`} className="field-label text-xs">Price (MMK)</label>
                          <input id={`tier-price-${i}`} type="number" min="0" step="0.01" className="field-input py-1.5" value={t.price} onChange={(e) => updateTier(i, "price", e.target.value)} />
                        </div>
                        <button type="button" aria-label={`Remove tier ${i + 1}`} className="mb-2 text-coral" onClick={() => removeTier(i)}><Trash2 size={16} /></button>
                      </div>
                    ))}
                    {tiers.length === 0 && <p className="text-sm text-charcoal/50">No tiers yet. Add one to continue.</p>}
                  </div>
                </div>
              )}
            </Section>
          )}

          {/* Inventory */}
          {showInventory && (
            <Section title="Inventory">
              <div className="grid gap-4 md:grid-cols-2">
                {!isStaff && branchModeEnabled && (
                  <Field id="field-productBranchId" label="Product visibility"
                    hint="Shared products can have separate stock at each branch. Choose a branch only for a branch-specific product.">
                    <select id="field-productBranchId" className="field-input" value={f.productBranchId} onChange={(e) => set("productBranchId", e.target.value)}>
                      <option value="">Shared across branches</option>
                      {branches.map((branch) => <option key={branch.id} value={branch.id}>Only {branch.name}</option>)}
                    </select>
                  </Field>
                )}
                {ownsStock && (
                  <Field id="field-stock" label={isEdit ? "Branch stock" : "Opening stock"} error={fe("stock")}
                    hint={`${!decimals ? "Whole numbers only. " : ""}${!assignedStockBranchId ? "Select a stock branch first. " : ""}${isEdit ? "Changing this value records an adjustment for the selected branch." : "Initial inventory for this branch. Product details stay shared across the shop."}`}>
                    {!isStaff && branchModeEnabled && branches.length > 0 && (
                      <select aria-label="Stock branch" className="field-input mb-2" value={f.branchId}
                        onChange={(e) => { setStockDirty(false); setF((current) => ({ ...current, branchId: e.target.value, stock: "" })); }}>
                        <option value="">Select a stock branch</option>
                        {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                      </select>
                    )}
                    {isStaff && <p className="mb-2 text-sm text-charcoal/60">Assigned branch: {user?.branch?.name ?? "your branch"}</p>}
                    <input id="field-stock" type="number" min="0" step={decimals ? "0.0001" : "1"} className="field-input" value={f.stock}
                      disabled={!assignedStockBranchId} aria-invalid={!!fe("stock") || undefined}
                      onChange={(e) => { setStockDirty(true); set("stock", e.target.value); }} />
                  </Field>
                )}
                {showMinStock && (
                  <Field id="field-minStock" label="Low-stock level" required={req("min_stock")} error={fe("minStock")}
                    hint={`${!decimals ? "Whole numbers only. " : ""}Show a low-stock warning at or below this quantity.`}>
                    <input id="field-minStock" type="number" min="0" step={decimals ? "0.0001" : "1"} className="field-input" value={f.minStock}
                      aria-invalid={!!fe("minStock") || undefined} onChange={(e) => set("minStock", e.target.value)} />
                  </Field>
                )}
              </div>
            </Section>
          )}

          {/* Blueprint-defined custom sections */}
          {sections.map((s) => (
            <Section key={s.key} id={`section-${s.key}`} title={s.label} error={fe(`section-${s.key}`)}>
              <div className="grid gap-4 md:grid-cols-2">
                {s.fields.map((fld) => (
                  <FieldRenderer key={fld.key} field={fld} value={custom[fld.key]}
                    onChange={(v) => { clearErr(`section-${s.key}`); markDirty(); setCustom((c) => ({ ...c, [fld.key]: v })); }} />
                ))}
              </div>
            </Section>
          ))}

          {!hide("internal_notes") && (
            <Section title="Internal notes" hint="Only your team sees these.">
              <Field id="field-notes" label="Notes" required={req("internal_notes")} error={fe("notes")}>
                <textarea id="field-notes" className="field-input resize-y" rows={3} value={f.notes}
                  aria-invalid={!!fe("notes") || undefined} onChange={(e) => set("notes", e.target.value)} />
              </Field>
            </Section>
          )}
        </div>
      )}
    </div>
  );
}
