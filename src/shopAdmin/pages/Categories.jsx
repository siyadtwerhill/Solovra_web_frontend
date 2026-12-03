import { useCallback, useEffect, useRef, useState } from "react";
import { FolderTree, MoreVertical, Pencil, Plus, Tag, Trash2, X } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import ShoppilotLoader from "../../components/ShoppilotLoader";
import { useDialog } from "../../contexts/DialogContext";

const DOT_COLORS = ["#F97316", "#EAB308", "#22C55E", "#06B6D4", "#6366F1", "#EC4899", "#F43F5E", "#84CC16"];
function colorFor(name) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return DOT_COLORS[hash % DOT_COLORS.length];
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

function RowMenu({ item, canEdit, canDelete, onEdit, onDelete }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useClickOutside(ref, useCallback(() => setOpen(false), []));
  if (!canEdit && !canDelete) return null;

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        aria-label="Actions"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="rounded-lg p-1.5 text-charcoal/50 transition hover:bg-charcoal/5 hover:text-charcoal"
      >
        <MoreVertical size={18} />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-20 mt-1 w-36 overflow-hidden rounded-field border border-charcoal/10 bg-ivory py-1 shadow-lg"
        >
          {canEdit && (
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                setOpen(false);
                onEdit(item);
              }}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-charcoal hover:bg-warmcream"
            >
              <Pencil size={14} className="text-charcoal/60" /> Edit
            </button>
          )}
          {canDelete && (
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                setOpen(false);
                onDelete(item);
              }}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm text-coral hover:bg-coral/5"
            >
              <Trash2 size={14} /> Delete
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function CategoriesPage() {
  const { token } = useAuth();
  const { confirm } = useDialog();
  const { can } = usePermissions();

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await apiService.getCategories(token);
      setCategories(data.categories ?? []);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleDelete(category) {
    if (!await confirm(`Delete "${category.name}"? Products in this category will need reassigning.`, { title: "Delete category", danger: true, confirmLabel: "Delete category" })) return;
    try {
      await apiService.deleteCategory(token, category.id);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Categories</h1>
          <p className="mt-1 text-sm text-charcoal/60">{categories.length} categories</p>
        </div>
        {can("products.create") && (
          <button
            onClick={() => {
              setEditing(null);
              setDrawerOpen(true);
            }}
            className="btn-primary flex items-center gap-2"
          >
            <Plus size={18} /> Add Category
          </button>
        )}
      </div>

      {error && (
        <div className="mt-4 rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {error}
        </div>
      )}

      <div className="mt-6 overflow-hidden rounded-card border border-charcoal/10 bg-ivory">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-charcoal/10 text-xs uppercase tracking-wide text-charcoal/40">
              <th className="px-5 py-3 font-medium">Category Name</th>
              <th className="px-5 py-3 font-medium">Products</th>
              <th className="px-5 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-charcoal/5">
            {loading && (
              <tr>
                <td colSpan={3} className="px-5 py-6 text-center">
                  <div className="flex flex-col items-center justify-center transition-opacity duration-300">
                    <ShoppilotLoader size={60} duration={1800} label="Loading categories..." />
                  </div>
                </td>
              </tr>
            )}
            {!loading && categories.length === 0 && (
              <tr>
                <td colSpan={3} className="px-5 py-14 text-center">
                  <FolderTree size={32} className="mx-auto text-charcoal/30" />
                  <p className="mt-3 font-semibold text-charcoal">No categories yet</p>
                  <p className="mt-1 text-sm text-charcoal/60">
                    Add a category to start organizing your products.
                  </p>
                </td>
              </tr>
            )}
            {categories.map((cat) => (
              <tr key={cat.id} className="hover:bg-warmcream/60">
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: `${colorFor(cat.name)}20`, color: colorFor(cat.name) }}
                    >
                      <Tag size={15} />
                    </span>
                    <span className="font-medium text-charcoal">{cat.name}</span>
                  </div>
                </td>
                <td className="px-5 py-3.5 text-charcoal/70">{cat.products_count ?? 0}</td>
                <td className="px-5 py-3.5 text-right">
                  <RowMenu
                    item={cat}
                    canEdit={can("products.edit")}
                    canDelete={can("products.delete")}
                    onEdit={(c) => {
                      setEditing(c);
                      setDrawerOpen(true);
                    }}
                    onDelete={handleDelete}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {drawerOpen && (
        <CategoryDrawer
          category={editing}
          categories={categories}
          onClose={() => setDrawerOpen(false)}
          onSaved={() => {
            setDrawerOpen(false);
            load();
          }}
        />
      )}
    </div>
  );
}

function CategoryDrawer({ category, categories, onClose, onSaved }) {
  const { token } = useAuth();
  const isEdit = !!category;

  const [name, setName] = useState(category?.name || "");
  const [parentId, setParentId] = useState(category?.parent_id || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const parentOptions = categories.filter((c) => c.id !== category?.id);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = { name: name.trim(), parent_id: parentId || null };
      if (isEdit) {
        await apiService.updateCategory(token, category.id, payload);
      } else {
        await apiService.createCategory(token, payload);
      }
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-30 bg-charcoal/40" onClick={onClose} />
      <aside className="fixed right-0 top-0 z-40 flex h-full w-full max-w-md flex-col bg-ivory shadow-2xl">
        <div className="flex items-center justify-between border-b border-charcoal/10 px-6 py-5">
          <h2 className="font-display text-lg font-semibold text-charcoal">
            {isEdit ? "Edit Category" : "Add Category"}
          </h2>
          <button onClick={onClose} className="text-charcoal/50 hover:text-charcoal">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={submit} className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
          {error && (
            <div className="rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
              {error}
            </div>
          )}

          <div>
            <label className="field-label">Category name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={255}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Parent category</label>
            <select
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="field-input cursor-pointer"
            >
              <option value="">No parent</option>
              {parentOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-charcoal/60">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Saving…" : isEdit ? "Save Changes" : "Add Category"}
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}
