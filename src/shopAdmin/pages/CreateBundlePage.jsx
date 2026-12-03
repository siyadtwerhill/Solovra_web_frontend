import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { AlertTriangle, Layers3 } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import BundleBuilder from "../components/BundleBuilder";
import { itemsError, money, serializeItems, totals } from "../components/bundleUtils";
import { useDialog } from "../../contexts/DialogContext";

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

function SummaryRow({ label, children, strong = false }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-2 ${strong ? "font-semibold" : ""}`}>
      <dt className="text-sm text-charcoal/60">{label}</dt>
      <dd className="text-right text-sm tabular-nums text-charcoal">{children}</dd>
    </div>
  );
}

export default function CreateBundlePage() {
  const { token }  = useAuth();
  const { confirm } = useDialog();
  const { can }    = usePermissions();
  const navigate   = useNavigate();
  const { pathname } = useLocation();
  const accountCode = pathname.split("/")[1];

  const [name,       setName]       = useState("");
  const [price,      setPrice]      = useState("");
  const [items,      setItems]      = useState([]);
  const [blueprints, setBlueprints] = useState([]);
  const [blueprintId, setBlueprintId] = useState("");
  const [unitId,     setUnitId]     = useState(null);
  const [ready,      setReady]      = useState(false);
  const [loadError,  setLoadError]  = useState(null);
  const [saving,     setSaving]     = useState(false);
  const [error,      setError]      = useState(null);
  const [fieldErr,   setFieldErr]   = useState(null); // { key, message }
  const [dirty,      setDirty]      = useState(false);
  const dirtyRef = useRef(false);
  const saveRef  = useRef(null);

  const markDirty = () => { dirtyRef.current = true; setDirty(true); };
  const clearErr = (key) => setFieldErr((e) => (e?.key === key ? null : e));
  const fe = (key) => (fieldErr?.key === key ? fieldErr.message : null);

  const loadLookups = useCallback(() => {
    setReady(false);
    setLoadError(null);
    Promise.all([apiService.getBlueprints(token), apiService.getUnits(token)])
      .then(([b, u]) => {
        const list = (b.blueprints ?? []).filter(
          (x) => x.status === "active" && x.capabilities?.bundles
        );
        setBlueprints(list);
        setBlueprintId(
          String((list.find((x) => x.is_default) ?? list[0])?.id ?? "")
        );
        const units = u.units ?? u;
        setUnitId(units.find((x) => String(x.symbol).toUpperCase() === "DZ" || String(x.name).toLowerCase() === "dozen")?.id ?? null);
      })
      .catch((e) => setLoadError(e.message))
      .finally(() => setReady(true));
  }, [token]);

  useEffect(() => {
    // Lookups load asynchronously; state updates follow the API responses.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadLookups();
  }, [loadLookups]);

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

  const blueprint = blueprints.find((b) => String(b.id) === blueprintId);
  const decimals  = !!blueprint?.capabilities?.decimal_quantities;
  const t         = useMemo(() => totals(items, price), [items, price]);
  const priceNum  = price === "" ? null : Number(price);
  const profit    = t.complete && priceNum != null ? priceNum - t.cost : null;
  const marginPct = profit != null && priceNum > 0 ? (profit / priceNum) * 100 : null;

  function validate() {
    const bad = (key, message) => ({ key, message });
    if (!name.trim()) return bad("name", "Bundle name is required.");
    if (price === "" || Number(price) < 0) return bad("price", "Selling price is required.");
    const problem = itemsError(items, decimals);
    if (problem) return bad("items", problem);
    if (!unitId) return bad("unit", "The DZ (Dozen) unit is unavailable. Add a Dozen unit under Inventory > Units first.");
    return null;
  }

  function focusField(key) {
    requestAnimationFrame(() => {
      const el = document.getElementById(`field-${key}`);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus?.({ preventScroll: true });
    });
  }

  async function save() {
    if (saving) return;
    setError(null);
    const problem = validate();
    if (problem) { setFieldErr(problem); focusField(problem.key); return; }
    setFieldErr(null);

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("name", name.trim());
      fd.append("product_type", "bundle");
      fd.append("blueprint_id", blueprintId);
      fd.append("selling_price", price);
      fd.append("bundle_price", price);
      fd.append("unit_id", unitId);
      fd.append("bundle_items", JSON.stringify(serializeItems(items)));
      const res = await apiService.createBundleProduct(token, fd);
      dirtyRef.current = false;
      navigate(`/${accountCode}/v1/products/${res.product.id}/bundles`);
    } catch (err) {
      setError(err.message);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSaving(false);
    }
  }
  saveRef.current = save;

  async function cancel() {
    if (dirtyRef.current && !await confirm("Discard this bundle?", { title: "Discard bundle", danger: true, confirmLabel: "Discard" })) return;
    dirtyRef.current = false;
    navigate(`/${accountCode}/v1/bundles`);
  }

  if (!ready) {
    return (
      <div className="mx-auto max-w-5xl" aria-busy="true">
        <div className="h-8 w-48 animate-pulse rounded bg-charcoal/10" />
        <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="card h-64 animate-pulse hover:shadow-none" />
          <div className="card h-48 animate-pulse hover:shadow-none" />
        </div>
      </div>
    );
  }

  if (!can("products.bundles.create")) {
    return (
      <div className="card text-sm text-charcoal/70 hover:shadow-none">
        You don't have permission to create bundles.
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-5xl">
        <h1 className="font-display text-2xl font-semibold text-charcoal">Create bundle</h1>
        <div role="alert" className="mt-4 flex items-center justify-between gap-4 rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          <span>Couldn't load the data needed to create a bundle: {loadError}</span>
          <button type="button" className="shrink-0 font-semibold underline" onClick={loadLookups}>Try again</button>
        </div>
      </div>
    );
  }

  if (blueprints.length === 0) {
    return (
      <div className="mx-auto max-w-5xl">
        <h1 className="font-display text-2xl font-semibold text-charcoal">Create bundle</h1>
        <div className="card mt-4 text-sm text-charcoal/70 hover:shadow-none">
          None of your product types allow bundles yet. Turn on "Bundles" in a product type first.
        </div>
      </div>
    );
  }

  const bannerMessage = error || fieldErr?.message;

  return (
    <div className="mx-auto max-w-5xl pb-10">
      {/* Sticky action bar */}
      <div className="sticky top-0 z-20 -mx-1 flex flex-wrap items-center justify-between gap-3 border-b border-charcoal/10 bg-ivory/90 px-1 py-3 backdrop-blur">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-charcoal">
            <Layers3 size={24} className="text-olive-dark" /> Create bundle
          </h1>
          {dirty && <p className="text-xs text-warn-ink">Unsaved changes</p>}
        </div>
        <div className="flex gap-3">
          <button type="button" className="btn-secondary" onClick={cancel} disabled={saving}>Cancel</button>
          <button type="button" className="btn-primary" onClick={save} disabled={saving} title="Ctrl/⌘ + S">
            {saving ? "Creating…" : "Create bundle"}
          </button>
        </div>
      </div>

      {bannerMessage && (
        <div role="alert" className="mt-4 rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">{bannerMessage}</div>
      )}
      {!unitId && !bannerMessage && (
        <div role="note" className="mt-4 flex items-start gap-2 rounded-field bg-warn/10 px-4 py-3 text-sm text-warn-ink">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>Bundles are stored in Dozen units, and your shop doesn't have one yet. Add a Dozen (DZ) unit under Inventory &gt; Units before saving.</span>
        </div>
      )}

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          <section className="card hover:shadow-none">
            <h2 className="font-display text-lg font-semibold text-charcoal">Bundle details</h2>
            <div className="mt-4 space-y-4">
              <Field id="field-name" label="Bundle name" required error={fe("name")}>
                <input id="field-name" className="field-input" autoFocus value={name}
                  aria-invalid={!!fe("name") || undefined} aria-describedby={fe("name") ? "field-name-error" : undefined}
                  onChange={(e) => { markDirty(); clearErr("name"); setName(e.target.value); }}
                  placeholder="e.g., Soft Drink Package" />
              </Field>

              {blueprints.length > 1 && (
                <Field id="field-blueprint" label="Product type" hint="Decides which options apply to this bundle.">
                  <select id="field-blueprint" className="field-input" value={blueprintId}
                    onChange={(e) => { markDirty(); setBlueprintId(e.target.value); }}>
                    {blueprints.map((b) => <option key={b.id} value={b.id}>{b.name}{b.is_default ? " (Default)" : ""}</option>)}
                  </select>
                </Field>
              )}

              <Field id="field-price" label="Selling price" required error={fe("price")} className="max-w-xs"
                hint="What the customer pays for the whole bundle.">
                <div className="relative">
                  <input id="field-price" type="number" inputMode="decimal" min="0" className="field-input pr-14" value={price}
                    aria-invalid={!!fe("price") || undefined} aria-describedby={fe("price") ? "field-price-error" : undefined}
                    onChange={(e) => { markDirty(); clearErr("price"); setPrice(e.target.value); }} />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-charcoal/45">MMK</span>
                </div>
                {t.complete && items.length > 0 && (
                  <button type="button" className="mt-1 text-xs font-medium text-olive-dark hover:underline"
                    onClick={() => { markDirty(); clearErr("price"); setPrice(String(t.normal)); }}>
                    Use normal total ({money(t.normal)})
                  </button>
                )}
              </Field>
            </div>
          </section>

          <section id="field-items" tabIndex={-1} className="card scroll-mt-24 outline-none hover:shadow-none">
            <h2 className="font-display text-lg font-semibold text-charcoal">Products in this bundle</h2>
            <p className="mt-1 text-sm text-charcoal/60">Search for each product and set how many of it go into one bundle.</p>
            {fe("items") && <p role="alert" className="mt-2 text-sm text-coral">{fe("items")}</p>}
            <div className="mt-4" onClickCapture={markDirty} onChangeCapture={() => { markDirty(); clearErr("items"); }}>
              <BundleBuilder items={items} setItems={(next) => { markDirty(); clearErr("items"); setItems(next); }} decimals={decimals} />
            </div>
          </section>
        </div>

        {/* Live pricing summary */}
        <aside aria-label="Bundle pricing summary" className="card hover:shadow-none lg:sticky lg:top-24">
          <h2 className="font-display text-lg font-semibold text-charcoal">Pricing summary</h2>
          {items.length === 0 ? (
            <p className="mt-2 text-sm text-charcoal/55">Add products to see the normal total, customer savings and your margin.</p>
          ) : (
            <>
              <dl className="mt-2 divide-y divide-charcoal/10" aria-live="polite">
                <SummaryRow label="Products">{items.length}</SummaryRow>
                <SummaryRow label="Normal total">{t.complete ? money(t.normal) : "—"}</SummaryRow>
                <SummaryRow label="Bundle price">{priceNum == null ? "—" : money(priceNum)}</SummaryRow>
                <SummaryRow label="Customer saves">
                  <span className={t.complete && t.savings < 0 ? "text-coral" : "text-olive-dark"}>{t.complete ? money(t.savings) : "—"}</span>
                </SummaryRow>
                <SummaryRow label="Cost of components">{t.complete ? money(t.cost) : "Some costs are missing"}</SummaryRow>
                <SummaryRow label="Your profit" strong>
                  {profit == null ? "—" : (
                    <span className={profit < 0 ? "text-coral" : "text-olive-dark"}>
                      {money(profit)}{marginPct != null ? ` (${marginPct.toFixed(1)}%)` : ""}
                    </span>
                  )}
                </SummaryRow>
              </dl>
              {!t.complete && (
                <p className="mt-2 text-xs text-charcoal/55">Totals appear once every product in the bundle has a price and a cost.</p>
              )}
              {t.complete && t.savings < 0 && (
                <p className="mt-3 flex items-start gap-2 rounded-field bg-warn/10 px-3 py-2 text-xs text-warn-ink">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" />This bundle costs more than buying the products separately.
                </p>
              )}
              {t.belowCost && (
                <p className="mt-3 flex items-start gap-2 rounded-field bg-coral/10 px-3 py-2 text-xs text-coral">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" />This price is below the cost of the components — you'd lose money on each sale.
                </p>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
