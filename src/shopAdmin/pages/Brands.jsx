import { useCallback, useEffect, useRef, useState } from "react";
import { Building2, MoreVertical, Pencil, Plus, Trash2, X } from "lucide-react";
import apiService, { API_BASE_URL } from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import ShoppilotLoader from "../../components/ShoppilotLoader";
import { useDialog } from "../../contexts/DialogContext";

const STORAGE_BASE = `${API_BASE_URL.replace(/\/api\/?$/, "")}/storage/`;
const MAX_LOGO_BYTES = 2 * 1024 * 1024;

function logoUrl(brand) {
  return brand?.logo_url ?? (brand?.logo_path ? STORAGE_BASE + brand.logo_path : null);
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

export default function BrandsPage() {
  const { token } = useAuth();
  const { confirm } = useDialog();
  const { can } = usePermissions();

  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await apiService.getBrands(token);
      setBrands(data.brands ?? []);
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

  async function handleDelete(brand) {
    if (!await confirm(`Delete "${brand.name}"? Products using it may be affected.`, { title: "Delete brand", danger: true, confirmLabel: "Delete brand" })) return;
    try {
      await apiService.deleteBrand(token, brand.id);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Brands</h1>
          <p className="mt-1 text-sm text-charcoal/60">{brands.length} brands</p>
        </div>
        {can("products.create") && (
          <button
            onClick={() => {
              setEditing(null);
              setDrawerOpen(true);
            }}
            className="btn-primary flex items-center gap-2"
          >
            <Plus size={18} /> Add Brand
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
              <th className="px-5 py-3 font-medium">Logo</th>
              <th className="px-5 py-3 font-medium">Brand Name</th>
              <th className="px-5 py-3 font-medium">Products</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-charcoal/5">
            {loading && (
              <tr>
                <td colSpan={5} className="px-5 py-6 text-center">
                  <div className="flex flex-col items-center justify-center transition-opacity duration-300">
                    <ShoppilotLoader size={60} duration={1800} label="Loading brands..." />
                  </div>
                </td>
              </tr>
            )}
            {!loading && brands.length === 0 && (
              <tr>
                <td colSpan={5} className="px-5 py-14 text-center">
                  <Building2 size={32} className="mx-auto text-charcoal/30" />
                  <p className="mt-3 font-semibold text-charcoal">No brands yet</p>
                  <p className="mt-1 text-sm text-charcoal/60">Add a brand to start tagging your products.</p>
                </td>
              </tr>
            )}
            {brands.map((brand) => (
              <tr key={brand.id} className="hover:bg-warmcream/60">
                <td className="px-5 py-3">
                  <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg border border-charcoal/10 bg-warmcream">
                    {logoUrl(brand) ? (
                      <img src={logoUrl(brand)} alt={brand.name} className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-sm font-semibold text-charcoal/50">
                        {brand.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-5 py-3 font-medium text-charcoal">{brand.name}</td>
                <td className="px-5 py-3 text-charcoal/70">{brand.products_count ?? 0}</td>
                <td className="px-5 py-3">
                  <span className={(brand.status ?? "active") === "active" ? "badge-active" : "badge-inactive"}>
                    {(brand.status ?? "active") === "active" ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="px-5 py-3 text-right">
                  <RowMenu
                    item={brand}
                    canEdit={can("products.edit")}
                    canDelete={can("products.delete")}
                    onEdit={(b) => {
                      setEditing(b);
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
        <BrandDrawer
          brand={editing}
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

function BrandDrawer({ brand, onClose, onSaved }) {
  const { token } = useAuth();
  const isEdit = !!brand;

  const [name, setName] = useState(brand?.name || "");
  const [status, setStatus] = useState(brand?.status || "active");
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    return () => {
      if (logoPreview) URL.revokeObjectURL(logoPreview);
    };
  }, [logoPreview]);

  function handleFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("Please choose an image file.");
    if (file.size > MAX_LOGO_BYTES) return setError("Logo must be 2 MB or smaller.");
    setError(null);
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
  }

  const shownLogo = logoPreview ?? logoUrl(brand);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("name", name.trim());
      fd.append("status", status);
      if (logoFile) fd.append("logo", logoFile);
      if (isEdit) {
        await apiService.updateBrand(token, brand.id, fd);
      } else {
        await apiService.createBrand(token, fd);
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
            {isEdit ? "Edit Brand" : "Add Brand"}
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
            <label className="field-label">Logo</label>
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-charcoal/10 bg-warmcream">
                {shownLogo ? (
                  <img src={shownLogo} alt="" className="h-full w-full object-cover" />
                ) : (
                  <Building2 size={22} className="text-charcoal/30" />
                )}
              </div>
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
              <button type="button" onClick={() => fileInputRef.current?.click()} className="btn-secondary py-2">
                {shownLogo ? "Change Logo" : "Upload Logo"}
              </button>
            </div>
          </div>

          <div>
            <label className="field-label">Brand name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={255}
              className="field-input"
            />
          </div>

          <div>
            <label className="field-label">Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="field-input cursor-pointer">
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-charcoal/60">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Saving…" : isEdit ? "Save Changes" : "Add Brand"}
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}
