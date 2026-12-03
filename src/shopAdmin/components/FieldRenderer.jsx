/**
 * FieldRenderer — renders a single custom field from a blueprint form section.
 *
 * Props:
 *   field   — { key, label, type, options:[{value,label}], required }
 *   value   — current value (any)
 *   onChange(newValue) — callback
 */

/**
 * Returns true when a field value is considered empty.
 * Used by AddProductPage for required-field validation.
 */
export function isEmptyValue(field, v) {
  if (v === undefined || v === null || v === '') return true;
  if (Array.isArray(v)) return v.length === 0;
  if (field.type === 'number_unit') return !v || v.value === undefined || v.value === '';
  return false;
}

/**
 * Strips empty fields before submitting.
 * In edit mode ({ nulls: true }) sends null so cleared fields are actually cleared.
 */
export function cleanCustomFields(sections, values, { nulls = false } = {}) {
  const out = {};
  sections.forEach((s) =>
    s.fields.forEach((f) => {
      const v = values[f.key];
      if (!isEmptyValue(f, v)) {
        out[f.key] = v;
      } else if (nulls) {
        out[f.key] = null;
      }
    })
  );
  return out;
}

export default function FieldRenderer({ field, value, onChange }) {
  const id = `f-${field.key}`;
  const options = field.options ?? [];
  const star = field.required ? <span className="text-coral"> *</span> : null;

  // ── Boolean / Checkbox ────────────────────────────────────────────────────
  if (field.type === 'boolean' || field.type === 'checkbox') {
    return (
      <label htmlFor={id} className="flex items-center gap-2 text-sm text-charcoal">
        <input
          id={id}
          type="checkbox"
          checked={!!value}
          onChange={(e) => onChange(e.target.checked)}
          className="h-4 w-4 rounded border-charcoal/20 text-olive focus:ring-olive"
        />
        {field.label}{star}
      </label>
    );
  }

  // ── Shared label wrapper for all other types ─────────────────────────────
  let input;

  switch (field.type) {
    case 'number':
    case 'decimal':
      input = (
        <input
          id={id}
          type="number"
          step="any"
          className="field-input"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      );
      break;

    case 'date':
      input = (
        <input
          id={id}
          type="date"
          className="field-input"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      );
      break;

    case 'textarea':
      input = (
        <textarea
          id={id}
          className="field-input resize-y"
          rows={3}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      );
      break;

    case 'select': {
      // Keep a saved value that was later removed from the option list visible.
      const extra =
        value && !options.some((o) => o.value === value)
          ? [{ value, label: value }]
          : [];
      input = (
        <select
          id={id}
          className="field-input"
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">Select {field.label}</option>
          {[...options, ...extra].map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
      break;
    }

    case 'multi_select': {
      const picked = Array.isArray(value) ? value : [];
      const extra = picked
        .filter((v) => !options.some((o) => o.value === v))
        .map((v) => ({ value: v, label: v }));
      input = (
        <div className="flex flex-wrap gap-2">
          {[...options, ...extra].map((o) => (
            <label
              key={o.value}
              className="inline-flex items-center gap-1.5 rounded-field border border-charcoal/10 px-2.5 py-1 text-sm cursor-pointer"
            >
              <input
                type="checkbox"
                checked={picked.includes(o.value)}
                onChange={() =>
                  onChange(
                    picked.includes(o.value)
                      ? picked.filter((v) => v !== o.value)
                      : [...picked, o.value]
                  )
                }
                className="h-4 w-4 rounded border-charcoal/20 text-olive"
              />
              {o.label}
            </label>
          ))}
          {options.length === 0 && extra.length === 0 && (
            <span className="text-sm text-charcoal/50">No options defined.</span>
          )}
        </div>
      );
      break;
    }

    case 'number_unit': {
      const v =
        value && typeof value === 'object' ? value : { value: '', unit: '' };
      input = (
        <div className="flex gap-2">
          <input
            id={id}
            type="number"
            step="any"
            className="field-input"
            value={v.value ?? ''}
            onChange={(e) => onChange({ ...v, value: e.target.value })}
          />
          <input
            className="field-input w-24"
            placeholder="unit"
            aria-label={`${field.label} unit`}
            maxLength={20}
            value={v.unit ?? ''}
            onChange={(e) => onChange({ ...v, unit: e.target.value })}
          />
        </div>
      );
      break;
    }

    case 'json':
      input = (
        <textarea
          id={id}
          className="field-input resize-y font-mono text-xs"
          rows={3}
          value={typeof value === 'object' ? JSON.stringify(value, null, 2) : (value ?? '')}
          onChange={(e) => {
            try {
              const parsed = JSON.parse(e.target.value);
              onChange(parsed);
            } catch {
              onChange(e.target.value);
            }
          }}
        />
      );
      break;

    default:
      // text and any unknown type
      input = (
        <input
          id={id}
          className="field-input"
          maxLength={255}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }

  return (
    <div>
      <label htmlFor={id} className="field-label">
        {field.label}{star}
      </label>
      {input}
    </div>
  );
}
