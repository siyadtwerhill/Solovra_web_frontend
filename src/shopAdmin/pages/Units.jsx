import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, MoreVertical, Pencil, Plus, Ruler, Trash2, X } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";
import ShoppilotLoader from "../../components/ShoppilotLoader";
import { useDialog } from "../../contexts/DialogContext";

const TYPES = [
  { value: "weight", label: "Weight" },
  { value: "volume", label: "Volume" },
  { value: "length", label: "Length" },
  { value: "quantity", label: "Quantity" },
  { value: "packaging", label: "Packaging" },
];
const TYPE_LABEL = Object.fromEntries(TYPES.map((t) => [t.value, t.label]));

function useClickOutside(ref, handler) {
  useEffect(() => {
    const listener = (e) => {
      if (ref.current && !ref.current.contains(e.target)) handler();
    };
    document.addEventListener("mousedown", listener);
    return () => document.removeEventListener("mousedown", listener);
  }, [ref, handler]);
}

function UnitMenu({ unit, canEdit, canDelete, onEdit, onDelete }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useClickOutside(ref, useCallback(() => setOpen(false), []));
  if (!canEdit && !canDelete) return null;

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        aria-label={`Actions for ${unit.name}`}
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
                onEdit(unit);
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
                onDelete(unit);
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

export default function UnitsPage() {
  const { confirm } = useDialog();
  const { token } = useAuth();
  const { can } = usePermissions();

  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeType, setActiveType] = useState("all");

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const data = await apiService.getUnits(token);
      const list = Array.isArray(data) ? data : (data.units ?? data.data ?? []);
      setUnits(Array.isArray(list) ? list : []);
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

  async function handleDelete(unit) {
    if (!await confirm(`Delete "${unit.name}"? This can't be undone.`, { title: "Delete unit", danger: true, confirmLabel: "Delete unit" })) return;
    try {
      await apiService.deleteUnit(token, unit.id);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  const groups = useMemo(() => {
    const byType = {};
    for (const u of units) {
      if (activeType !== "all" && u.type !== activeType) continue;
      (byType[u.type] ??= []).push(u);
    }
    return TYPES.filter((t) => byType[t.value]?.length).map((t) => ({
      type: t.value,
      label: t.label,
      units: [...byType[t.value]].sort((a, b) => a.name.localeCompare(b.name)),
    }));
  }, [units, activeType]);

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-charcoal">Units</h1>
          <p className="mt-1 text-sm text-charcoal/60">{units.length} units</p>
        </div>
        {can("products.units.create") && (
          <button
            onClick={() => {
              setEditingUnit(null);
              setDrawerOpen(true);
            }}
            className="btn-primary flex items-center gap-2"
          >
            <Plus size={18} /> Add Unit
          </button>
        )}
      </div>

      {error && (
        <div className="mt-4 rounded-field border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {error}
        </div>
      )}

      {/* Type tabs */}
      <div className="mt-5 inline-flex flex-wrap gap-1 rounded-field border border-charcoal/10 bg-ivory p-1">
        {[{ value: "all", label: "All" }, ...TYPES].map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setActiveType(t.value)}
            className={`rounded-field px-4 py-1.5 text-sm font-medium transition ${
              activeType === t.value ? "bg-olive text-ivory" : "text-charcoal/60 hover:bg-warmcream"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="mt-10 flex justify-center">
          <ShoppilotLoader size={60} duration={1800} label="Loading units..." />
        </div>
      )}

      {!loading && groups.length === 0 && (
        <div className="mt-10 rounded-card border border-charcoal/10 bg-ivory py-14 text-center">
          <Ruler size={32} className="mx-auto text-charcoal/30" />
          <p className="mt-3 font-semibold text-charcoal">No units here yet</p>
          <p className="mt-1 text-sm text-charcoal/60">
            {activeType === "all" ? "Add a custom unit to get started." : "Try a different tab."}
          </p>
        </div>
      )}

      {!loading && groups.length > 0 && (
        <div className="mt-6 space-y-6">
          {groups.map((group) => (
            <section key={group.type} className="overflow-hidden rounded-card border border-charcoal/10 bg-ivory">
              <h2 className="border-b border-charcoal/10 px-5 py-3 font-display text-base font-semibold text-charcoal">
                {group.label} Units
              </h2>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-charcoal/10 text-xs uppercase tracking-wide text-charcoal/40">
                    <th className="px-5 py-3 font-medium">Unit Name</th>
                    <th className="px-5 py-3 font-medium">Symbol</th>
                    <th className="px-5 py-3 font-medium">Type</th>
                    <th className="px-5 py-3 font-medium">Base Unit</th>
                    <th className="w-12 px-5 py-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-charcoal/5">
                  {group.units.map((u) => (
                    <tr key={u.id} className="hover:bg-warmcream/60">
                      <td className="px-5 py-3 font-medium text-charcoal">{u.name}</td>
                      <td className="px-5 py-3 text-charcoal/70">{u.symbol}</td>
                      <td className="px-5 py-3 text-charcoal/70">{TYPE_LABEL[u.type] ?? u.type}</td>
                      <td className="px-5 py-3">
                        {u.is_system ? (
                          <Check size={16} className="text-olive" strokeWidth={3} />
                        ) : (
                          <span className="text-charcoal/30">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {!u.is_system && (
                          <UnitMenu
                            unit={u}
                            canEdit={can("products.units.edit")}
                            canDelete={can("products.units.delete")}
                            onEdit={(unit) => {
                              setEditingUnit(unit);
                              setDrawerOpen(true);
                            }}
                            onDelete={handleDelete}
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </div>
      )}

      {drawerOpen && (
        <UnitDrawer
          unit={editingUnit}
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

function UnitDrawer({ unit, onClose, onSaved }) {
  const { token } = useAuth();
  const isEdit = !!unit;

  const [name, setName] = useState(unit?.name || "");
  const [symbol, setSymbol] = useState(unit?.symbol || "");
  const [type, setType] = useState(unit?.type || "quantity");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = { name: name.trim(), symbol: symbol.trim(), type };
      if (isEdit) {
        await apiService.updateUnit(token, unit.id, payload);
      } else {
        await apiService.createUnit(token, payload);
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
            {isEdit ? "Edit Unit" : "Add Unit"}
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
            <label className="field-label">Unit name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={50}
              placeholder="e.g. Kilogram"
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Symbol</label>
            <input
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              required
              maxLength={10}
              placeholder="e.g. kg"
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Type</label>
            <select value={type} onChange={(e) => setType(e.target.value)} className="field-input cursor-pointer">
              {TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-charcoal/60">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Saving…" : isEdit ? "Save Changes" : "Add Unit"}
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}
