import { useCallback, useEffect, useRef, useState } from "react";
import { Pencil, Trash2, Workflow, X } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";

const METHODS = [["cash", "Cash"], ["card", "Card"], ["mobile_wallet", "Mobile wallet"], ["bank_transfer", "Bank transfer"]];
const METHOD_LABEL = Object.fromEntries(METHODS);
const CUSTOMER_MODES = [
  ["hidden", "Not used", "The customer picker is hidden at the till."],
  ["optional", "Optional", "Cashiers can pick a customer or sell to a walk-in."],
  ["required", "Required", "A customer must be selected before the sale can complete."],
];
const CUSTOMER_LABEL = { hidden: "No customer", optional: "Customer optional", required: "Customer required" };

const blank = () => ({
  name: "", is_default: false, is_active: true,
  rules: { customer_mode: "optional", allow_discount: true, max_discount_percent: "",
    allowed_payment_methods: METHODS.map(([k]) => k), allow_partial: false, allow_credit: false, allow_alternate_units: false },
});

function Switch({ checked, onChange, label, hint, id }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-sm font-medium text-charcoal">{label}</span>
        {hint && <span className="block text-xs text-charcoal/55">{hint}</span>}
      </label>
      <button
        id={id} type="button" role="switch" aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-olive/40 ${checked ? "bg-olive-dark" : "bg-charcoal/25"}`}
      >
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${checked ? "left-[18px]" : "left-0.5"}`} />
      </button>
    </div>
  );
}

function Chip({ children, tone = "neutral" }) {
  const tones = {
    neutral: "bg-charcoal/5 text-charcoal/70",
    good: "bg-olive/10 text-olive-dark",
    warn: "bg-amber-500/10 text-amber-800",
  };
  return <span className={`rounded-full px-2.5 py-0.5 text-xs ${tones[tone]}`}>{children}</span>;
}

function FlowSummary({ rules }) {
  const methods = rules.allowed_payment_methods ?? [];
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      <Chip>{CUSTOMER_LABEL[rules.customer_mode] ?? rules.customer_mode}</Chip>
      <Chip>{rules.allow_discount ? (rules.max_discount_percent != null && rules.max_discount_percent !== "" ? `Discount up to ${rules.max_discount_percent}%` : "Discounts allowed") : "No discounts"}</Chip>
      <Chip tone={rules.allow_credit ? "good" : "neutral"}>{rules.allow_credit ? "Credit sales" : "No credit"}</Chip>
      <Chip tone={rules.allow_partial ? "good" : "neutral"}>{rules.allow_partial ? "Partial payment" : "Full payment"}</Chip>
      <Chip>{rules.allow_alternate_units ? "Alternate units allowed" : "Base unit only"}</Chip>
      <Chip>{methods.length === METHODS.length ? "All payment methods" : methods.map((m) => METHOD_LABEL[m] ?? m).join(", ") || "No payment methods"}</Chip>
    </div>
  );
}

export default function SalesFlowsPage() {
  const { token } = useAuth();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);       // null = closed; object = editing (id present) or new
  const [pageError, setPageError] = useState(null);
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [toast, setToast] = useState("");
  const nameRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const r = await apiService.getSalesWorkflows(token);
      setList(Array.isArray(r) ? r : r?.data ?? []);
      setPageError(null);
    } catch (e) {
      setPageError(e.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  // Esc closes whichever dialog is open; focus the name field when the editor opens.
  useEffect(() => {
    if (!form && !deleting) return;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (deleting && !deleteBusy) setDeleting(null);
      else if (form && !saving) setForm(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [form, deleting, saving, deleteBusy]);

  const isOpen = Boolean(form);
  useEffect(() => { if (isOpen) nameRef.current?.focus(); }, [isOpen]);

  const openForm = (next) => { setFormError(null); setForm(next); };
  const setRule = (patch) => setForm((f) => ({ ...f, rules: { ...f.rules, ...patch } }));
  const toggleMethod = (k) => setRule({
    allowed_payment_methods: form.rules.allowed_payment_methods.includes(k)
      ? form.rules.allowed_payment_methods.filter((m) => m !== k)
      : [...form.rules.allowed_payment_methods, k],
  });

  // Client-side checks, shown as you type so Save isn't a mystery.
  const rules = form?.rules;
  const discountValue = rules?.max_discount_percent;
  const discountInvalid = rules?.allow_discount && discountValue !== "" && (Number(discountValue) < 0 || Number(discountValue) > 100 || Number.isNaN(Number(discountValue)));
  const noMethods = rules ? rules.allowed_payment_methods.length === 0 : false;
  const needsCustomerWarning = rules && rules.customer_mode === "hidden" && (rules.allow_partial || rules.allow_credit);
  const blockReason = !form ? null
    : !form.name.trim() ? "Give the flow a name."
    : noMethods ? "Allow at least one payment method."
    : discountInvalid ? "Max discount must be between 0 and 100."
    : null;

  async function save() {
    if (blockReason) return;
    setSaving(true); setFormError(null);
    const body = {
      name: form.name.trim(), is_default: form.is_default, is_active: form.is_active,
      rules: { ...form.rules, max_discount_percent: !form.rules.allow_discount || form.rules.max_discount_percent === "" ? null : Number(form.rules.max_discount_percent) },
    };
    try {
      if (form.id) await apiService.updateSalesWorkflow(token, form.id, body);
      else await apiService.createSalesWorkflow(token, body);
      setToast(form.id ? `“${body.name}” updated` : `“${body.name}” created`);
      setForm(null);
      load();
    } catch (e) {
      setFormError(Object.values(e.errors ?? {})[0]?.[0] ?? e.message);
    } finally { setSaving(false); }
  }

  async function confirmDelete() {
    const flow = deleting;
    setDeleteBusy(true);
    try {
      await apiService.deleteSalesWorkflow(token, flow.id);
      setToast(`“${flow.name}” deleted`);
      setDeleting(null);
      load();
    } catch (e) {
      setPageError(e.message);
      setDeleting(null);
    } finally { setDeleteBusy(false); }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Sales flows</h1>
          <p className="mt-1 max-w-xl text-sm text-charcoal/60">
            A flow sets the rules at the till: whether a customer is needed, how much discount is allowed, and which payments are accepted.
            Cashiers pick a flow when more than one is active.
          </p>
        </div>
        <button type="button" className="btn-primary" onClick={() => openForm(blank())}>New flow</button>
      </div>

      {pageError && (
        <div role="alert" className="flex items-center justify-between gap-4 rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          <span>{pageError}</span>
          <span className="flex shrink-0 gap-3">
            <button type="button" className="font-semibold underline" onClick={() => { setLoading(true); load(); }}>Try again</button>
            <button type="button" aria-label="Dismiss error" className="opacity-70 hover:opacity-100" onClick={() => setPageError(null)}><X size={16} /></button>
          </span>
        </div>
      )}

      {loading && (
        <div className="space-y-3" aria-busy="true">
          {[0, 1].map((i) => (
            <div key={i} className="card animate-pulse hover:shadow-none">
              <div className="h-4 w-40 rounded bg-charcoal/10" />
              <div className="mt-3 flex gap-2"><div className="h-5 w-24 rounded-full bg-charcoal/5" /><div className="h-5 w-28 rounded-full bg-charcoal/5" /></div>
            </div>
          ))}
        </div>
      )}

      {!loading && list.length === 0 && (
        <div className="card flex flex-col items-center gap-2 py-10 text-center hover:shadow-none">
          <Workflow size={28} className="text-charcoal/30" />
          <p className="font-medium text-charcoal/70">No custom flows yet</p>
          <p className="text-sm text-charcoal/55">Every sale uses the built-in Standard flow. Create one for cases like wholesale or credit customers.</p>
          <button type="button" className="btn-primary mt-2" onClick={() => openForm(blank())}>Create your first flow</button>
        </div>
      )}

      {list.map((w) => (
        <div key={w.id} className={`card flex flex-wrap items-start justify-between gap-3 hover:shadow-none ${w.is_active ? "" : "opacity-70"}`}>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-charcoal">{w.name}</span>
              {w.is_default && <Chip tone="good">Default</Chip>}
              {!w.is_active && <Chip tone="warn">Inactive</Chip>}
            </div>
            <FlowSummary rules={w.rules} />
          </div>
          <div className="flex shrink-0 gap-1 text-sm">
            <button type="button" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-olive-dark hover:bg-olive/10"
              onClick={() => openForm({ ...w, rules: { ...w.rules, max_discount_percent: w.rules.max_discount_percent ?? "" } })}>
              <Pencil size={14} />Edit
            </button>
            <button type="button" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-coral hover:bg-coral/10" onClick={() => setDeleting(w)}>
              <Trash2 size={14} />Delete
            </button>
          </div>
        </div>
      ))}

      {/* Editor */}
      {form && (
        <>
          <div className="fixed inset-0 z-30 bg-charcoal/40" onClick={saving ? undefined : () => setForm(null)} />
          <div role="dialog" aria-modal="true" aria-labelledby="flow-title"
            className="fixed inset-x-0 bottom-0 z-40 mx-auto flex max-h-[92vh] w-full max-w-lg flex-col rounded-t-2xl border border-charcoal/10 bg-ivory shadow-2xl sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-card">
            <div className="flex items-center justify-between border-b border-charcoal/10 px-5 py-4">
              <h2 id="flow-title" className="font-display text-lg font-semibold text-charcoal">{form.id ? "Edit flow" : "New flow"}</h2>
              <button type="button" aria-label="Close" className="text-charcoal/50 hover:text-charcoal" onClick={() => setForm(null)} disabled={saving}><X size={20} /></button>
            </div>

            <div className="space-y-5 overflow-y-auto px-5 py-4">
              <div>
                <label htmlFor="flow-name" className="block text-sm font-medium text-charcoal">Flow name</label>
                <input id="flow-name" ref={nameRef} className="field-input mt-1" placeholder="e.g. Wholesale"
                  value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                  onKeyDown={(e) => { if (e.key === "Enter") save(); }} />
              </div>

              <fieldset>
                <legend className="text-sm font-medium text-charcoal">Customer</legend>
                <div className="mt-2 grid gap-2">
                  {CUSTOMER_MODES.map(([value, label, hint]) => (
                    <label key={value} className={`flex cursor-pointer items-start gap-3 rounded-field border px-3 py-2.5 ${rules.customer_mode === value ? "border-olive bg-softlime/20" : "border-charcoal/10 hover:bg-warmcream"}`}>
                      <input type="radio" name="customer_mode" className="mt-1" checked={rules.customer_mode === value} onChange={() => setRule({ customer_mode: value })} />
                      <span><span className="block text-sm font-medium text-charcoal">{label}</span><span className="block text-xs text-charcoal/55">{hint}</span></span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div>
                <p className="text-sm font-medium text-charcoal">Discounts</p>
                <div className="divide-y divide-charcoal/10">
                  <Switch id="allow-discount" label="Allow discounts" checked={rules.allow_discount} onChange={(v) => setRule({ allow_discount: v })} />
                </div>
                {rules.allow_discount && (
                  <div className="mt-1">
                    <label htmlFor="max-discount" className="block text-xs text-charcoal/60">Maximum discount (%) — leave blank for no limit</label>
                    <input id="max-discount" type="number" min="0" max="100" className="field-input mt-1 w-40" placeholder="No limit"
                      aria-invalid={discountInvalid} value={rules.max_discount_percent} onChange={(e) => setRule({ max_discount_percent: e.target.value })} />
                    {discountInvalid && <p className="mt-1 text-xs text-coral">Enter a number from 0 to 100.</p>}
                  </div>
                )}
              </div>

              <div className="mt-4">
                <p className="text-sm font-medium text-charcoal">Product units</p>
                <div className="divide-y divide-charcoal/10">
                  <Switch id="allow-alternate-units" label="Allow alternate sale units" hint="Cashiers can sell a box, pack, or other configured unit. Stock is deducted using its base-unit conversion." checked={rules.allow_alternate_units ?? false} onChange={(v) => setRule({ allow_alternate_units: v })} />
                </div>
              </div>

              <fieldset>
                <legend className="text-sm font-medium text-charcoal">Accepted payment methods</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {METHODS.map(([k, label]) => {
                    const on = rules.allowed_payment_methods.includes(k);
                    return (
                      <label key={k} className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${on ? "border-olive bg-softlime/30 text-olive-dark" : "border-charcoal/15 text-charcoal/70 hover:bg-warmcream"}`}>
                        <input type="checkbox" className="sr-only" checked={on} onChange={() => toggleMethod(k)} />
                        {on ? "✓ " : ""}{label}
                      </label>
                    );
                  })}
                </div>
                {noMethods && <p className="mt-2 text-xs text-coral">Choose at least one, or cashiers won't be able to take payment.</p>}
              </fieldset>

              <div>
                <p className="text-sm font-medium text-charcoal">Payment terms</p>
                <div className="divide-y divide-charcoal/10">
                  <Switch id="allow-partial" label="Allow partial payment" hint="The customer pays part now and the rest stays on their account." checked={rules.allow_partial} onChange={(v) => setRule({ allow_partial: v })} />
                  <Switch id="allow-credit" label="Allow credit sales" hint="The sale can go on the customer's account, optionally with a deposit now." checked={rules.allow_credit} onChange={(v) => setRule({ allow_credit: v })} />
                </div>
                {needsCustomerWarning && (
                  <p className="mt-2 rounded-field bg-amber-500/10 px-3 py-2 text-xs text-amber-900">
                    Partial and credit payments need a customer on the sale, but this flow hides the customer picker. Set Customer to Optional or Required.
                  </p>
                )}
              </div>

              <div>
                <p className="text-sm font-medium text-charcoal">Availability</p>
                <div className="divide-y divide-charcoal/10">
                  <Switch id="is-default" label="Default flow" hint="Selected automatically when the POS opens." checked={form.is_default} onChange={(v) => setForm({ ...form, is_default: v })} />
                  <Switch id="is-active" label="Active" hint="Inactive flows can't be chosen at the till." checked={form.is_active} onChange={(v) => setForm({ ...form, is_active: v })} />
                </div>
              </div>
            </div>

            <div className="border-t border-charcoal/10 px-5 py-4">
              {formError && <p role="alert" className="mb-3 text-sm text-coral">{formError}</p>}
              <div className="flex items-center justify-end gap-3">
                {blockReason && !saving && <span className="mr-auto text-xs text-charcoal/55">{blockReason}</span>}
                <button type="button" className="btn-secondary" onClick={() => setForm(null)} disabled={saving}>Cancel</button>
                <button type="button" className="btn-primary" disabled={saving || Boolean(blockReason)} onClick={save}>
                  {saving ? "Saving…" : form.id ? "Save changes" : "Create flow"}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Delete confirmation */}
      {deleting && (
        <>
          <div className="fixed inset-0 z-50 bg-charcoal/40" onClick={deleteBusy ? undefined : () => setDeleting(null)} />
          <div role="alertdialog" aria-modal="true" aria-labelledby="delete-title"
            className="fixed left-1/2 top-1/2 z-[60] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-card border border-charcoal/10 bg-ivory p-6 shadow-2xl">
            <h2 id="delete-title" className="font-display text-lg font-semibold text-charcoal">Delete this flow?</h2>
            <p className="mt-2 text-sm text-charcoal/70">
              <span className="font-semibold text-charcoal">{deleting.name}</span> will no longer be available at the till. Past sales keep the flow they were recorded with.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" className="btn-secondary" onClick={() => setDeleting(null)} disabled={deleteBusy}>Keep flow</button>
              <button type="button" className="btn-danger" onClick={confirmDelete} disabled={deleteBusy} autoFocus>{deleteBusy ? "Deleting…" : "Delete flow"}</button>
            </div>
          </div>
        </>
      )}

      {toast && (
        <div role="status" className="fixed bottom-6 right-6 z-[70] rounded-field bg-charcoal px-4 py-3 text-sm font-medium text-ivory shadow-lg">{toast}</div>
      )}
    </div>
  );
}
