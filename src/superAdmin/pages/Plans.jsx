import { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, X } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import ModalPortal from "../../components/ModalPortal";
import { useDialog } from "../../contexts/DialogContext";

const emptyForm = {
  name: "", slug: "", description: "", price_monthly: "",
  max_staff: "", max_branches: "", max_products: "", scope: "all", shop_owner_id: "", subscription_months: "1",
  is_active: true, module_ids: [],
};

export default function PlansPage() {
  const { token } = useAuth();
  const { confirm } = useDialog();
  const [plans, setPlans] = useState([]);
  const [allModules, setAllModules] = useState([]);
  const [allShops, setAllShops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  async function loadPlans() {
    setLoading(true);
    try {
      const data = await apiService.getPlans(token);
      setPlans(data.plans);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPlans();
  }, []);

  function toggleModule(id) {
    setForm((f) => ({
      ...f,
      module_ids: f.module_ids.includes(id)
        ? f.module_ids.filter((m) => m !== id)
        : [...f.module_ids, id],
    }));
  }

  async function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setFormOpen(true);
    setError(null);
    try {
      const [modulesData, shopsData] = await Promise.all([
        allModules.length ? Promise.resolve({ modules: allModules }) : apiService.getModules(token),
        apiService.getAdminShops(token, { per_page: 100 }),
      ]);
      setAllModules(modulesData.modules);
      setAllShops(shopsData.shops?.data ?? shopsData.shops ?? []);
    } catch (err) {
      setError(err.message);
    }
  }

  async function openEdit(plan) {
    setEditingId(plan.id);
    setFormOpen(true);
    try {
      const [data, shopsData] = await Promise.all([
        apiService.getPlan(token, plan.id),
        apiService.getAdminShops(token, { per_page: 100 }),
      ]);
      setAllModules(data.modules);
      const shops = shopsData.shops?.data ?? shopsData.shops ?? [];
      if (data.plan.specific_shop && !shops.some((shop) => shop.id === data.plan.specific_shop.id)) {
        shops.unshift(data.plan.specific_shop);
      }
      setAllShops(shops);
      setForm({
        name: data.plan.name,
        slug: data.plan.slug,
        description: data.plan.description || "",
        price_monthly: data.plan.price_monthly,
        max_staff: data.plan.max_staff ?? "",
        max_branches: data.plan.max_branches ?? "",
        max_products: data.plan.max_products ?? "",
        scope: data.plan.scope ?? "all",
        shop_owner_id: data.plan.shop_owner_id ?? "",
        is_active: !!data.plan.is_active,
        module_ids: data.plan.modules.map((m) => m.id),
      });
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...form,
        price_monthly: Number(form.price_monthly) || 0,
        max_staff: form.max_staff === "" ? null : Number(form.max_staff),
        max_branches: form.max_branches === "" ? null : Number(form.max_branches),
        max_products: form.max_products === "" ? null : Number(form.max_products),
        shop_owner_id: form.scope === "specific" ? Number(form.shop_owner_id) : null,
        subscription_months: form.scope === "specific" ? Number(form.subscription_months) : null,
      };
      if (editingId) {
        await apiService.updatePlan(token, editingId, payload);
      } else {
        await apiService.createPlan(token, payload);
      }
      setFormOpen(false);
      await loadPlans();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(plan) {
    if (!await confirm(`Delete the "${plan.name}" plan?`, { title: "Delete plan", danger: true, confirmLabel: "Delete plan" })) return;
    try {
      await apiService.deletePlan(token, plan.id);
      await loadPlans();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Plans</h1>
          <p className="mt-1 text-sm text-charcoal/60">Pricing tiers and the modules each one unlocks.</p>
        </div>
        <button className="btn-primary" onClick={openCreate}>
          <Plus size={16} className="mr-1.5" />
          New plan
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {error}
        </div>
      )}

      <div className="surface-card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-charcoal/10 text-left text-charcoal/50">
              <th className="px-5 py-3 font-medium">Name</th>
              <th className="px-5 py-3 font-medium">Price</th>
              <th className="px-5 py-3 font-medium">Availability</th>
              <th className="px-5 py-3 font-medium">Limits</th>
              <th className="px-5 py-3 font-medium">Modules</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-5 py-6 text-center text-charcoal/40">Loading…</td></tr>
            ) : plans.length === 0 ? (
              <tr><td colSpan={7} className="px-5 py-6 text-center text-charcoal/40">No plans yet.</td></tr>
            ) : (
              plans.map((plan) => (
                <tr key={plan.id} className="border-b border-charcoal/5 last:border-0">
                  <td className="px-5 py-3 font-medium text-charcoal">{plan.name}</td>
                  <td className="px-5 py-3 text-charcoal/60">
                    {plan.price_monthly ? `${plan.price_monthly.toLocaleString()} MMK` : "Free"}
                  </td>
                  <td className="px-5 py-3 text-charcoal/60">
                    {plan.scope === "specific" ? `Specific: ${plan.specific_shop?.shop_name ?? "Shop"}` : "All shops"}
                  </td>
                  <td className="px-5 py-3 text-charcoal/60">
                    Products: {plan.max_products ?? "Unlimited"}<br />
                    Employees: {plan.max_staff ?? "Unlimited"}<br />
                    Branches: {plan.max_branches ?? "Unlimited"}
                  </td>
                  <td className="px-5 py-3 text-charcoal/60">{plan.modules_count}</td>
                  <td className="px-5 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${plan.is_active ? "bg-softlime/40 text-olive-dark" : "bg-charcoal/10 text-charcoal/50"}`}>
                      {plan.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button className="mr-3 text-charcoal/50 hover:text-olive" onClick={() => openEdit(plan)}>
                      <Pencil size={16} />
                    </button>
                    <button className="text-charcoal/50 hover:text-coral" onClick={() => handleDelete(plan)}>
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {formOpen && (
        <ModalPortal>
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-charcoal/40 px-4 py-8">
          <div className="surface-card max-h-[calc(100vh-4rem)] w-full max-w-lg overflow-y-auto p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-charcoal">
                {editingId ? "Edit plan" : "New plan"}
              </h2>
              <button onClick={() => setFormOpen(false)} className="text-charcoal/40 hover:text-charcoal">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="field-label">Name</label>
                  <input className="field-input" required value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div>
                  <label className="field-label">Slug</label>
                  <input className="field-input" required value={form.slug}
                    onChange={(e) => setForm({ ...form, slug: e.target.value })} />
                </div>
              </div>

              <div>
                <label className="field-label">Description (optional)</label>
                <textarea className="field-input" rows={2} value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>

              <div>
                <label className="field-label">Plan availability</label>
                <select className="field-input" value={form.scope} disabled={!!editingId}
                  onChange={(e) => setForm({ ...form, scope: e.target.value, shop_owner_id: "" })}>
                  <option value="all">All shops</option>
                  <option value="specific">Specific shop (assign directly)</option>
                </select>
                {editingId && <p className="mt-1 text-xs text-charcoal/50">Create a new plan to change its audience.</p>}
              </div>

              {form.scope === "specific" && (
                <>
                  <div>
                    <label className="field-label">Assign to shop</label>
                    <select className="field-input" required value={form.shop_owner_id} disabled={!!editingId}
                      onChange={(e) => setForm({ ...form, shop_owner_id: e.target.value })}>
                      <option value="">Choose a shop</option>
                      {allShops.map((shop) => (
                        <option key={shop.id} value={shop.id}>{shop.shop_name}</option>
                      ))}
                    </select>
                    <p className="mt-1 text-xs text-charcoal/50">This plan is assigned immediately and does not require payment approval.</p>
                  </div>
                  {!editingId && (
                    <div>
                      <label className="field-label">Subscription duration (months)</label>
                      <input type="number" min="1" max="120" required className="field-input"
                        value={form.subscription_months}
                        onChange={(e) => setForm({ ...form, subscription_months: e.target.value })} />
                      <p className="mt-1 text-xs text-charcoal/50">The shop subscription expires after this many months.</p>
                    </div>
                  )}
                </>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="field-label">{form.scope === "specific" ? "Price (MMK)" : "Price / month (MMK)"}</label>
                  <input type="number" min="0" className="field-input" required value={form.price_monthly}
                    onChange={(e) => setForm({ ...form, price_monthly: e.target.value })} />
                </div>
                <div>
                  <label className="field-label">Max employees</label>
                  <input type="number" min="1" placeholder="Unlimited" className="field-input" value={form.max_staff}
                    onChange={(e) => setForm({ ...form, max_staff: e.target.value })} />
                </div>
                <div>
                  <label className="field-label">Max branches</label>
                  <input type="number" min="1" placeholder="Unlimited" className="field-input" value={form.max_branches}
                    onChange={(e) => setForm({ ...form, max_branches: e.target.value })} />
                </div>
                <div>
                  <label className="field-label">Max products</label>
                  <input type="number" min="1" placeholder="Unlimited" className="field-input" value={form.max_products}
                    onChange={(e) => setForm({ ...form, max_products: e.target.value })} />
                </div>
              </div>
              <p className="-mt-2 text-xs text-charcoal/50">Leave a limit empty for unlimited.</p>

              <div>
                <label className="field-label">Modules included</label>
                <div className="grid grid-cols-2 gap-2 rounded-field border border-charcoal/10 p-3">
                  {allModules.map((module) => (
                    <label key={module.id} className="flex items-center gap-2 text-sm text-charcoal/80">
                      <input
                        type="checkbox"
                        checked={form.module_ids.includes(module.id)}
                        onChange={() => toggleModule(module.id)}
                        className="h-4 w-4 rounded border-charcoal/20 text-olive focus:ring-2 focus:ring-olive/30"
                      />
                      {module.name}
                    </label>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-charcoal/80">
                <input
                  type="checkbox" checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  className="h-4 w-4 rounded border-charcoal/20 text-olive focus:ring-2 focus:ring-olive/30"
                />
                Active
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" className="btn-secondary" onClick={() => setFormOpen(false)}>
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? "Saving…" : form.scope === "specific" && !editingId ? "Create & assign" : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}
    </div>
  );
}
