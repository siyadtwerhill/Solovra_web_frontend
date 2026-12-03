import { useEffect, useState } from "react";
import { Plus, Pencil, Trash2, X } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import ModalPortal from "../../components/ModalPortal"; 
import { useDialog } from "../../contexts/DialogContext";

const emptyForm = { name: "", slug: "", icon: "", description: "" };

export default function ModulesPage() {
  const { token } = useAuth();
  const { confirm } = useDialog();
  const [modules, setModules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  async function loadModules() {
    setLoading(true);
    try {
      const data = await apiService.getModules(token);
      setModules(data.modules);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadModules();
  }, []);

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setFormOpen(true);
  }

  function openEdit(module) {
    setEditingId(module.id);
    setForm({
      name: module.name,
      slug: module.slug,
      icon: module.icon || "",
      description: module.description || "",
    });
    setFormOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editingId) {
        await apiService.updateModule(token, editingId, form);
      } else {
        await apiService.createModule(token, form);
      }
      setFormOpen(false);
      await loadModules();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(module) {
    if (!await confirm(`Delete "${module.name}"? This also removes its features and permissions.`, { title: "Delete module", danger: true, confirmLabel: "Delete module" })) return;
    try {
      await apiService.deleteModule(token, module.id);
      await loadModules();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Modules</h1>
          <p className="mt-1 text-sm text-charcoal/60">Feature groups plans are built from.</p>
        </div>
        <button className="btn-primary" onClick={openCreate}>
          <Plus size={16} className="mr-1.5" />
          New module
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
              <th className="px-5 py-3 font-medium">Slug</th>
              <th className="px-5 py-3 font-medium">Features</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-5 py-6 text-center text-charcoal/40">Loading…</td></tr>
            ) : modules.length === 0 ? (
              <tr><td colSpan={5} className="px-5 py-6 text-center text-charcoal/40">No modules yet.</td></tr>
            ) : (
              modules.map((module) => (
                <tr key={module.id} className="border-b border-charcoal/5 last:border-0">
                  <td className="px-5 py-3 font-medium text-charcoal">{module.name}</td>
                  <td className="px-5 py-3 text-charcoal/60">{module.slug}</td>
                  <td className="px-5 py-3 text-charcoal/60">{module.features_count}</td>
                  <td className="px-5 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${module.is_active ? "bg-softlime/40 text-olive-dark" : "bg-charcoal/10 text-charcoal/50"}`}>
                      {module.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button className="mr-3 text-charcoal/50 hover:text-olive" onClick={() => openEdit(module)}>
                      <Pencil size={16} />
                    </button>
                    <button className="text-charcoal/50 hover:text-coral" onClick={() => handleDelete(module)}>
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
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/40 px-4">
            <div className="surface-card w-full max-w-md p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-charcoal">
                  {editingId ? "Edit module" : "New module"}
              </h2>
              <button onClick={() => setFormOpen(false)} className="text-charcoal/40 hover:text-charcoal">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="field-label">Name</label>
                <input className="field-input" required value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div>
                <label className="field-label">Slug</label>
                <input className="field-input" required value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  placeholder="e.g. advanced_reports" />
              </div>
              <div>
                <label className="field-label">Icon (optional)</label>
                <input className="field-input" value={form.icon}
                  onChange={(e) => setForm({ ...form, icon: e.target.value })} />
              </div>
              <div>
                <label className="field-label">Description (optional)</label>
                <textarea className="field-input" rows={3} value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" className="btn-secondary" onClick={() => setFormOpen(false)}>
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? "Saving…" : "Save"}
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
