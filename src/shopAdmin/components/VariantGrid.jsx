import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';

const norm = (v) => String(v ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Chip-input for one variant axis (e.g. Color: Black, White).
 * Press Enter or comma to add; also accepts paste with commas.
 */
export function ValueChips({ axis, values, onChange }) {
  const [draft, setDraft] = useState('');
  const listId = `opts-${axis.key}`;

  function add(raw) {
    const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    const next = [...values];
    parts.forEach((p) => {
      if (!next.some((v) => norm(v) === norm(p))) next.push(p);
    });
    onChange(next);
    setDraft('');
  }

  return (
    <div>
      <label className="field-label">
        {axis.label}
        {axis.required && <span className="text-coral"> *</span>}
      </label>
      <div className="flex flex-wrap gap-1.5 rounded-field border border-charcoal/10 p-2">
        {values.map((v) => (
          <span
            key={v}
            className="badge-neutral inline-flex items-center gap-1"
          >
            {v}
            <button
              type="button"
              aria-label={`Remove ${v}`}
              onClick={() => onChange(values.filter((x) => x !== v))}
            >
              <X size={12} />
            </button>
          </span>
        ))}
        <input
          list={listId}
          className="min-w-[8rem] flex-1 bg-transparent text-sm outline-none"
          placeholder={`Add ${axis.label.toLowerCase()}…`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add(draft);
            }
          }}
          onBlur={() => add(draft)}
        />
        <datalist id={listId}>
          {axis.options.map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      </div>
    </div>
  );
}

/**
 * Variant grid: builds every combination of axis values, lets the user set
 * a price and opening stock per-row or for all at once, and reports the
 * resulting rows + any missing required axes to the parent via onChange.
 *
 * Props:
 *   axes            — [{ key, label, required, options, strict }]
 *   perVariantPrice — boolean from pricing_policy
 *   decimals        — boolean from capabilities
 *   onChange(rows, missingAxes) — called whenever the data changes
 */
export default function VariantGrid({ axes, perVariantPrice, decimals, onChange }) {
  const [picked, setPicked] = useState({});    // { [axisKey]: string[] }
  const [allPrice, setAllPrice] = useState('');
  const [allStock, setAllStock] = useState('');
  const [over, setOver] = useState({});        // { [comboKey]: { price?, stock? } }

  // All combinations from the picked values.
  const combos = useMemo(() => {
    const active = axes
      .map((a) => ({ a, vals: picked[a.key] ?? [] }))
      .filter((x) => x.vals.length);
    if (!active.length) return [];
    let rows = [{}];
    for (const { a, vals } of active) {
      rows = rows.flatMap((r) => vals.map((v) => ({ ...r, [a.key]: v })));
    }
    return rows.map((attrs) => ({
      attrs,
      key: axes.map((a) => norm(attrs[a.key])).join('|'),
    }));
  }, [axes, picked]);

  // Required axes that still have no value chosen.
  const missing = useMemo(
    () => axes.filter((a) => a.required && !(picked[a.key]?.length)),
    [axes, picked]
  );

  // The serialised rows the parent will include in the submit payload.
  const rows = useMemo(
    () =>
      combos.map((c) => {
        const o = over[c.key] ?? {};
        const price = o.price ?? allPrice;
        const stock = o.stock ?? allStock;
        return {
          attributes: c.attrs,
          ...(perVariantPrice && price !== '' ? { selling_price: Number(price) } : {}),
          ...(stock !== '' ? { opening_stock: Number(stock) } : {}),
        };
      }),
    [combos, over, allPrice, allStock, perVariantPrice]
  );

  // Notify parent on every change.
  useEffect(() => {
    onChange(rows, missing);
  }, [rows, missing]); // eslint-disable-line react-hooks/exhaustive-deps

  function clearOverride(field) {
    setOver((o) =>
      Object.fromEntries(
        Object.entries(o).map(([k, v]) => [k, { ...v, [field]: undefined }])
      )
    );
  }

  const step = decimals ? '0.0001' : '1';

  return (
    <div>
      {/* Axis value pickers */}
      <div className="grid gap-4 md:grid-cols-2">
        {axes.map((a) => (
          <ValueChips
            key={a.key}
            axis={a}
            values={picked[a.key] ?? []}
            onChange={(vals) => setPicked((p) => ({ ...p, [a.key]: vals }))}
          />
        ))}
      </div>

      {combos.length > 0 && (
        <div className="mt-4">
          {/* Apply-to-all inputs */}
          <div className="flex flex-wrap items-end gap-3">
            {perVariantPrice && (
              <div>
                <label className="field-label text-xs">Price for all</label>
                <input
                  type="number"
                  min="0"
                  className="field-input w-32 py-1.5"
                  value={allPrice}
                  onChange={(e) => {
                    setAllPrice(e.target.value);
                    clearOverride('price');
                  }}
                />
              </div>
            )}
            <div>
              <label className="field-label text-xs">Opening stock for all</label>
              <input
                type="number"
                min="0"
                step={step}
                className="field-input w-32 py-1.5"
                value={allStock}
                onChange={(e) => {
                  setAllStock(e.target.value);
                  clearOverride('stock');
                }}
              />
            </div>
          </div>

          {/* Per-combo table */}
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[420px] text-left text-sm">
              <thead>
                <tr className="border-b border-charcoal/10 text-charcoal/50">
                  <th className="py-2 pr-3 font-medium">Variant</th>
                  {perVariantPrice && (
                    <th className="py-2 pr-3 font-medium">Price</th>
                  )}
                  <th className="py-2 font-medium">Opening stock</th>
                </tr>
              </thead>
              <tbody>
                {combos.map((c) => {
                  const o = over[c.key] ?? {};
                  const set = (field, value) =>
                    setOver((m) => ({
                      ...m,
                      [c.key]: { ...m[c.key], [field]: value },
                    }));
                  return (
                    <tr key={c.key} className="border-b border-charcoal/5">
                      <td className="py-2 pr-3 font-medium text-charcoal">
                        {Object.values(c.attrs).join(' / ')}
                      </td>
                      {perVariantPrice && (
                        <td className="py-2 pr-3">
                          <input
                            type="number"
                            min="0"
                            className="field-input w-28 py-1"
                            value={o.price ?? allPrice}
                            onChange={(e) => set('price', e.target.value)}
                          />
                        </td>
                      )}
                      <td className="py-2">
                        <input
                          type="number"
                          min="0"
                          step={step}
                          className="field-input w-28 py-1"
                          value={o.stock ?? allStock}
                          onChange={(e) => set('stock', e.target.value)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-charcoal/50">
            {combos.length} variant{combos.length > 1 ? 's' : ''} will be created.
          </p>
        </div>
      )}
    </div>
  );
}
