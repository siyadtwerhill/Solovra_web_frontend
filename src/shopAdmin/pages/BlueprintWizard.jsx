import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Package, Plus, Settings, X, ShoppingCart, Pill, Cpu, Coffee, Shirt } from "lucide-react";
import apiService from "../../services/api";
import ShoppilotLoader from "../../components/ShoppilotLoader";
import { useAuth } from "../../contexts/AuthContext";
import { CAPABILITIES, PRICING_MODES, FIELD_TYPES, DEFAULT_CAPABILITIES, sectionLabel, fromApiField } from "../config/blueprintConfig";

// The API sends icon names as strings; map them to components here.
const ICONS = { Package, ShoppingCart, Pill, Cpu, Coffee, Shirt };

// Shown immediately and kept if the API call fails, so step 1 is never empty.
const FALLBACK_PRESETS = [
  { key: "generic",     name: "Generic",     description: "Simple products without variants or bundles",  icon: "Package" },
  { key: "fashion",     name: "Fashion",     description: "Clothing and accessories with size/color variants", icon: "Shirt" },
  { key: "grocery",     name: "Grocery",     description: "Food items with expiry dates and batch tracking",   icon: "ShoppingCart" },
  { key: "pharmacy",    name: "Pharmacy",    description: "Medicines with serial numbers and expiry tracking", icon: "Pill" },
  { key: "electronics", name: "Electronics", description: "Tech products with serial numbers and warranties",  icon: "Cpu" },
  { key: "cafe",        name: "Cafe",        description: "Food and beverages with decimal quantities",        icon: "Coffee" },
];
const BLANK = { key: "blank", name: "Blank", description: "Start from scratch with custom configuration", icon: "Package" };
const withBlank = (list) => (list.some((p) => p.key === "blank") ? list : [...list, BLANK]);

const INITIAL_UNIT_POLICY = {
  default_base_unit_id: null,
  allowed_unit_ids: [],
  price_per_unit: true,
  barcode_per_unit: false,
  buy_sell_different_units: true,
};

const INITIAL_PRICING_POLICY = {
  allowed_modes: ['fixed', 'negotiable', 'price_range', 'wholesale'],
  default_mode: 'fixed',
  min_margin_percent: 15,
  cost_required: true,
  block_below_margin: false,
  price_per_variant: false,
  pos_price_override: false,
};

export default function BlueprintWizard() {
  const { token } = useAuth();
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = !!id;
  const [step, setStep] = useState(1);
  const [loadingBlueprint, setLoadingBlueprint] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [presets, setPresets] = useState(withBlank(FALLBACK_PRESETS));
  const [units, setUnits] = useState([]);

  const [selectedPreset, setSelectedPreset] = useState(null);
  const [blueprintName, setBlueprintName] = useState('');
  const [description, setDescription] = useState('');

  // Step 2: Capabilities
  const [capabilities, setCapabilities] = useState(DEFAULT_CAPABILITIES);

  // Step 2: Unit policy
  const [unitPolicy, setUnitPolicy] = useState(INITIAL_UNIT_POLICY);

  // Step 2: Pricing policy
  const [pricingPolicy, setPricingPolicy] = useState(INITIAL_PRICING_POLICY);

  // Step 3: Fields
  const [fields, setFields] = useState([]);
  const [choosingFieldSection, setChoosingFieldSection] = useState(false);
  const [showFieldConfig, setShowFieldConfig] = useState(false);
  const [systemFieldDefs, setSystemFieldDefs] = useState([]);
  const [systemFields, setSystemFields] = useState({});
  const [productsCount, setProductsCount] = useState(0);
  const [initialRequired, setInitialRequired] = useState(new Set());

  const sys = (k) => ({ hidden: !!systemFields[k]?.hidden, required: !!systemFields[k]?.required });
  const updateSystem = (k, patch) => setSystemFields((prev) => {
    const next = { ...sys(k), ...patch };
    if (next.hidden) next.required = false;
    return { ...prev, [k]: next };
  });

  useEffect(() => {
    setStep(1);
    setError(null);
    setShowFieldConfig(false);

    if (isEdit) {
      setLoadingBlueprint(true);
      return;
    }

    setLoadingBlueprint(false);
    setSelectedPreset(null);
    setBlueprintName("");
    setDescription("");
    setCapabilities(DEFAULT_CAPABILITIES);
    setUnitPolicy(INITIAL_UNIT_POLICY);
    setPricingPolicy(INITIAL_PRICING_POLICY);
    setFields([]);
    setSystemFields({});
    setProductsCount(0);
    setInitialRequired(new Set());
  }, [isEdit, id]);

  // Close field-settings popup on Escape
  useEffect(() => {
    if (!showFieldConfig) return;
    const onKey = (e) => e.key === "Escape" && setShowFieldConfig(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [showFieldConfig]);

  useEffect(() => {
    let active = true;
    Promise.all([apiService.getBlueprintPresets(token), apiService.getUnits(token)])
      .then(([p, u]) => {
        if (!active) return;
        if (p?.presets?.length) setPresets(withBlank(p.presets));
        if (p?.system_fields) setSystemFieldDefs(p.system_fields);
        const list = u.units || u.data || u;
        setUnits(list);
        // only default on create, and never clobber a loaded value
        if (!isEdit && list.length) {
          setUnitPolicy(prev => prev.default_base_unit_id ? prev : { ...prev, default_base_unit_id: list[0].id });
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [token, isEdit]);

  useEffect(() => {
    if (!isEdit) return;
    let active = true;
    setLoadingBlueprint(true);
    apiService.getBlueprint(token, id)
      .then((data) => {
        if (!active) return;
        const bp = data.blueprint || data;
        setBlueprintName(bp.name || "");
        setDescription(bp.description || "");
        setCapabilities({ ...DEFAULT_CAPABILITIES, ...(bp.capabilities || {}) });
        setUnitPolicy(u => ({ ...u, ...(bp.unit_policy || {}), allowed_unit_ids: bp.unit_policy?.allowed_unit_ids || [] }));
        setPricingPolicy(p => ({ ...p, ...(bp.pricing_policy || {}) }));
        const mapped = (bp.fields || []).map(fromApiField);
        setFields(withIds(mapped));
        setSystemFields(bp.system_fields || {});
        setProductsCount(bp.products_count ?? 0);
        setInitialRequired(new Set([
          ...mapped.filter(f => f.required && !f.hidden).map(f => `c:${f.key}`),
          ...Object.entries(bp.system_fields || {})
            .filter(([, v]) => v.required && !v.hidden).map(([k]) => `s:${k}`),
        ]));
      })
      .catch((err) => active && setError(err.message || "Failed to load blueprint"))
      .finally(() => active && setLoadingBlueprint(false));
    return () => { active = false; };
  }, [isEdit, id, token]);

  const choosePreset = (preset) => {
    setSelectedPreset(preset);
    setCapabilities(c => ({ ...c, ...(preset.capabilities || {}) }));
    setUnitPolicy(u => ({
      ...u,
      ...(preset.unit_policy || {}),
      default_base_unit_id: preset.unit_policy?.default_base_unit_id || (units.length > 0 ? units[0].id : null),
      allowed_unit_ids: preset.unit_policy?.allowed_unit_ids || [],
    }));
    setPricingPolicy(pr => ({ ...pr, ...(preset.pricing_policy || {}) }));
    setFields(withIds(preset.fields ?? []));
    if (!blueprintName) setBlueprintName(`${preset.name} retail`);
  };

  const handleNext = () => {
    // Validate before proceeding
    if (step === 1 && !isEdit && !selectedPreset) {
      setError('Please select a preset');
      return;
    }
    if (step === 2) {
      // Block variants + bundles
      if (capabilities.variants && capabilities.bundles) {
        setError('Variants and bundles cannot both be enabled');
        return;
      }
      if (capabilities.serial_numbers && capabilities.decimal_quantities) {
        setError('Serial numbers cannot be combined with decimal quantities');
        return;
      }
      // Validate pricing policy
      const allowedModes = pricingPolicy.allowed_modes || [];
      if (!allowedModes || allowedModes.length === 0) {
        setError('At least one pricing mode must be allowed');
        return;
      }
      // If default mode is not in allowed modes, add it automatically for editing
      if (!allowedModes.includes(pricingPolicy.default_mode)) {
        setPricingPolicy(prev => ({
          ...prev,
          allowed_modes: [...allowedModes, pricingPolicy.default_mode || 'fixed']
        }));
      }
    }
    setError(null);
    if (step < 3) setStep(step + 1);
  };

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
  };

  const handleCreate = async () => {
    setError(null);
    if (!blueprintName.trim()) {
      setError('Blueprint name is required');
      return;
    }

    // Check for duplicate field keys
    const keys = fields.map(f => f.key);
    if (new Set(keys).size !== keys.length) {
      setError("Field keys must be unique");
      return;
    }

    setSaving(true);
    try {
      const data = {
        name: blueprintName.trim(),
        preset_key: isEdit ? undefined : selectedPreset?.key,
        description: description.trim(),
        capabilities,
        pricing_policy: pricingPolicy,
        unit_policy: unitPolicy,
        fields,
        system_fields: systemFields,
      };

      if (isEdit) {
        await apiService.updateBlueprint(token, id, data);
      } else {
        await apiService.createBlueprint(token, data);
      }
      navigate('/v1/blueprints');
    } catch (err) {
      console.error('Failed to save blueprint:', err);
      setError(err.message || 'Failed to save blueprint');
      if (err.errors) {
        console.error('Validation errors:', err.errors);
      }
    } finally {
      setSaving(false);
    }
  };

  const slug = (s) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

  const withIds = (list) => list.map(f => ({ ...f, _id: f._id ?? crypto.randomUUID() }));

  const addField = (section) => {
    const label = "New field";
    const baseKey = slug(label) || label;
    let key = baseKey;
    let counter = 1;
    while (fields.some(f => f.key === key)) {
      key = `${baseKey}_${counter++}`;
    }
    setFields([...fields, {
      key, label, type: "text", section,
      sort_order: fields.length, required: false, show_in_list: false, show_in_pos: false,
      show_on_label: false, is_variant_axis: section === "variant_axes", is_filterable: false, is_searchable: false,
      hidden: false, _new: true, _id: crypto.randomUUID(),
    }]);
  };

  const updateField = (index, updates) => {
    setFields(fields.map((f, i) => i === index ? { ...f, ...updates } : f));
  };

  const removeField = (index) => {
    setFields(fields.filter((_, i) => i !== index));
  };

  if (loadingBlueprint) {
    return (
      <div className="flex min-h-[300px] items-center justify-center p-12">
        <ShoppilotLoader size={60} duration={1800} label="Loading blueprint..." />
      </div>
    );
  }

  if (step === 1) {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="mb-6">
          <h1 className="font-display text-2xl font-semibold text-charcoal">{isEdit ? "Edit" : "Create"} Blueprint</h1>
          <p className="text-sm text-charcoal/50 mt-1">Step 1 of 3: Choose a starting point</p>
        </div>

        {!isEdit && (
          <div className="grid gap-4 md:grid-cols-3 mb-6">
            {presets.map((preset) => {
              const Icon = ICONS[preset.icon] ?? Package;
              return (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => choosePreset(preset)}
                  className={`card p-6 text-left transition-all hover:scale-[1.02] ${
                    selectedPreset?.key === preset.key ? 'ring-2 ring-olive-dark' : ''
                  }`}
                >
                  <div className="w-12 h-12 bg-olive/10 rounded-full flex items-center justify-center mb-4">
                    <Icon size={24} className="text-olive-dark" />
                  </div>
                  <h3 className="font-display text-lg font-semibold text-charcoal mb-2">{preset.name}</h3>
                  <p className="text-sm text-charcoal/60">{preset.description}</p>
                </button>
              );
            })}
          </div>
        )}

        <div className="card space-y-4">
          <div>
            <label className="field-label">Blueprint name</label>
            <input
              type="text"
              className="field-input"
              value={blueprintName}
              onChange={(e) => setBlueprintName(e.target.value)}
              placeholder={selectedPreset ? `${selectedPreset.name} retail` : 'My blueprint'}
            />
          </div>

          <div>
            <label className="field-label">Description</label>
            <textarea
              className="field-input"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Fashion boutique with seasonal collections..."
            />
          </div>
        </div>

        <div className="flex justify-between mt-6">
          <button type="button" onClick={() => navigate('/v1/blueprints')} className="btn-secondary">
            Cancel
          </button>
          <button type="button" onClick={handleNext} disabled={(!isEdit && !selectedPreset) || !blueprintName.trim()} className="btn-primary">
            Next: Behavior and policies
            <ChevronRight size={16} className="ml-2" />
          </button>
        </div>
      </div>
    );
  }

  if (step === 2) {
    return (
      <div className="max-w-4xl mx-auto">
        <div className="mb-6">
          <h1 className="font-display text-2xl font-semibold text-charcoal">{isEdit ? "Edit" : "Create"} Blueprint</h1>
          <p className="text-sm text-charcoal/50 mt-1">Step 2 of 3: Configure behavior and policies</p>
        </div>

        <div className="space-y-6">
          {/* Capabilities */}
          <div className="card">
            <h2 className="font-display text-lg font-semibold text-charcoal mb-4">Capabilities</h2>
            <div className="space-y-3">
              {CAPABILITIES.map(({ key, label }) => (
                <label key={key} className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!capabilities[key]}
                    onChange={(e) => setCapabilities({ ...capabilities, [key]: e.target.checked })}
                    className="w-5 h-5 rounded border-charcoal/20 text-olive-dark focus:ring-olive-dark"
                  />
                  <span className="text-charcoal">{label}</span>
                </label>
              ))}
            </div>
            {capabilities.variants && capabilities.bundles && (
              <p className="text-sm text-coral mt-3">
                Variants and Bundles can't be combined on one product in v1.
              </p>
            )}
          </div>

          {/* Unit Policy */}
          <div className="card">
            <h2 className="font-display text-lg font-semibold text-charcoal mb-4">Unit policy</h2>
            <div className="space-y-4">
              <div>
                <label className="field-label">Default base unit</label>
                <select
                  className="field-input"
                  value={unitPolicy.default_base_unit_id ?? ""}
                  onChange={(e) => setUnitPolicy({ ...unitPolicy, default_base_unit_id: e.target.value ? Number(e.target.value) : null })}
                >
                  {units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="field-label">Allowed units</label>
                <div className="flex flex-wrap gap-2">
                  {units.map((u) => {
                    const on = (unitPolicy.allowed_unit_ids || []).includes(u.id);
                    return (
                      <button key={u.id} type="button"
                        onClick={() => setUnitPolicy({ ...unitPolicy,
                          allowed_unit_ids: on ? unitPolicy.allowed_unit_ids.filter(x => x !== u.id)
                                               : [...(unitPolicy.allowed_unit_ids || []), u.id] })}
                        className={`btn-secondary text-sm ${on ? "bg-olive-dark text-white" : ""}`}>
                        {u.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3">
                {Object.entries({
                  price_per_unit: 'Price per unit',
                  barcode_per_unit: 'Barcode per unit',
                  buy_sell_different_units: 'Buy and sell in different units',
                }).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!unitPolicy[key]}
                      onChange={(e) => setUnitPolicy({ ...unitPolicy, [key]: e.target.checked })}
                      className="w-5 h-5 rounded border-charcoal/20 text-olive-dark focus:ring-olive-dark"
                    />
                    <span className="text-charcoal">{label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Pricing Policy */}
          <div className="card">
            <h2 className="font-display text-lg font-semibold text-charcoal mb-4">Pricing policy</h2>
            <div className="space-y-4">
              <div>
                <label className="field-label">Allowed pricing modes</label>
                <div className="flex gap-2">
                  {PRICING_MODES.map((mode) => {
                    const on = (pricingPolicy.allowed_modes || []).includes(mode);
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          const currentModes = pricingPolicy.allowed_modes || [];
                          const modes = on
                            ? currentModes.filter(m => m !== mode)
                            : [...currentModes, mode];
                          setPricingPolicy({ ...pricingPolicy, allowed_modes: modes });
                        }}
                        className={`btn-secondary ${on ? "bg-olive-dark text-white" : ""}`}
                      >
                        {sectionLabel(mode)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="field-label">Default mode</label>
                  <select
                    className="field-input"
                    value={pricingPolicy.default_mode}
                    onChange={(e) => setPricingPolicy({ ...pricingPolicy, default_mode: e.target.value })}
                  >
                    {(pricingPolicy.allowed_modes || []).map(m => <option key={m} value={m}>{sectionLabel(m)}</option>)}
                  </select>
                </div>
                <div>
                  <label className="field-label">Min margin (%)</label>
                  <input
                    type="number"
                    className="field-input"
                    value={pricingPolicy.min_margin_percent ?? ""}
                    onChange={(e) => setPricingPolicy({ ...pricingPolicy, min_margin_percent: e.target.value === "" ? null : Number(e.target.value) })}
                  />
                </div>
              </div>

              <div className="space-y-3">
                {Object.entries({
                  cost_required: 'Cost price required',
                  block_below_margin: 'Block sales below min margin',
                  price_per_variant: 'Price per variant',
                }).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!pricingPolicy[key]}
                      onChange={(e) => setPricingPolicy({ ...pricingPolicy, [key]: e.target.checked })}
                      className="w-5 h-5 rounded border-charcoal/20 text-olive-dark focus:ring-olive-dark"
                    />
                    <span className="text-charcoal">{label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-between mt-6">
          <button type="button" onClick={handleBack} className="btn-secondary">
            <ChevronLeft size={16} className="mr-2" />
            Back
          </button>
          <button type="button" onClick={handleNext} className="btn-primary">
            Next: Fields and preview
            <ChevronRight size={16} className="ml-2" />
          </button>
        </div>
      </div>
    );
  }

  if (step === 3) {
    const sections = [...new Set(fields.map(f => f.section || "details"))];

    const newlyRequired = !isEdit || productsCount === 0 ? [] : [
      ...fields
        .filter(f => f.required && !f.hidden && !initialRequired.has(`c:${f.key}`))
        .map(f => f.label),
      ...systemFieldDefs
        .filter(d => d.key !== "name" && sys(d.key).required && !sys(d.key).hidden && !initialRequired.has(`s:${d.key}`))
        .map(d => d.label),
    ];

    return (
      <div className="max-w-6xl mx-auto">
        <div className="mb-6">
          <h1 className="font-display text-2xl font-semibold text-charcoal">{isEdit ? "Edit" : "Create"} Blueprint</h1>
          <p className="text-sm text-charcoal/50 mt-1">Step 3 of 3: Configure fields and preview</p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Fields Configuration */}
          <div className="card">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-charcoal">Fields</h2>
              <button
                type="button"
                onClick={() => setShowFieldConfig(true)}
                disabled={fields.length === 0 && systemFieldDefs.length === 0}
                className="btn-secondary flex items-center gap-2 text-sm disabled:opacity-50"
              >
                <Settings size={16} />
                Field settings
              </button>
            </div>
            <div className="space-y-4">
              {fields.length === 0 && <p className="text-sm text-charcoal/50">No custom fields configured</p>}
              {sections.map((sec) => (
                <div key={sec}>
                  <h3 className="text-sm font-medium text-charcoal/70 mb-2">{sectionLabel(sec).toUpperCase()}</h3>
                  <div className="space-y-2">
                    {fields.map((f, i) => (f.section || "details") !== sec ? null : (
                      <div key={f._id} className="p-3 bg-warmcream/50 rounded-field space-y-2">
                        <div className="flex gap-2">
                          <input className="field-input flex-1" value={f.label}
                            onChange={(e) => updateField(i, { label: e.target.value, ...(f._new ? { key: slug(e.target.value) || f.key } : {}) })} />
                          <select className="field-input w-36" value={f.type} onChange={(e) => updateField(i, { type: e.target.value })}>
                            {FIELD_TYPES.map(t => <option key={t}>{t}</option>)}
                          </select>
                          <button type="button" className="btn-secondary text-sm" onClick={() => removeField(i)}>Remove</button>
                        </div>
                        {["select", "multi_select"].includes(f.type) && (
                          <textarea
                            className="field-input w-full text-xs"
                            rows={3}
                            placeholder="One option per line"
                            value={(f.options || []).map(o => (typeof o === "string" ? o : o.label)).join("\n")}
                            onChange={(e) => updateField(i, {
                              options: e.target.value.split("\n").map(s => s.trim()).filter(Boolean).map(label => ({
                                value: slug(label) || label, label, active: true,
                              })),
                            })}
                          />
                        )}
                        <div className="flex flex-wrap gap-4 text-xs text-charcoal/70">
                          {[["required","Required"],["show_in_list","List"]].map(([k, l]) => (
                            <label key={k} className="flex items-center gap-1">
                              <input type="checkbox" checked={!!f[k]} onChange={(e) => updateField(i, { [k]: e.target.checked })} /> {l}
                            </label>
                          ))}
                          {capabilities.variants && (
                            <label className="flex items-center gap-1">
                              <input type="checkbox" checked={!!f.is_variant_axis}
                                onChange={(e) => updateField(i, { is_variant_axis: e.target.checked,
                                  section: e.target.checked ? "variant_axes" : "details" })} /> Variant axis
                            </label>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {choosingFieldSection ? (
                <div className="rounded-field border border-charcoal/10 p-3">
                  <p className="mb-2 text-sm font-medium text-charcoal">Add field to</p>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => { addField("details"); setChoosingFieldSection(false); }} className="btn-secondary flex-1 text-sm">Details</button>
                    <button type="button" disabled={!capabilities.variants} onClick={() => { addField("variant_axes"); setChoosingFieldSection(false); }} className="btn-secondary flex-1 text-sm disabled:cursor-not-allowed disabled:opacity-50">Variant axis</button>
                    <button type="button" onClick={() => setChoosingFieldSection(false)} aria-label="Cancel" className="btn-secondary px-3"><X size={16} /></button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setChoosingFieldSection(true)} className="btn-secondary text-sm w-full">
                  <Plus size={16} className="mr-2 inline" />
                  Add Custom Field
                </button>
              )}
            </div>
          </div>

          {/* Preview and Summary */}
          <div className="space-y-6">
            {/* Live Preview */}
            <div className="card">
              <h2 className="font-display text-lg font-semibold text-charcoal mb-4">Live preview</h2>
              <div className="p-4 bg-warmcream/30 rounded-field space-y-3">
                <div className="p-2 bg-white rounded-field">Name</div>
                {fields.filter(f => !f.is_variant_axis && !f.hidden).map(f => (
                  <div key={f._id} className="p-2 bg-white rounded-field">{f.label}{f.required && " *"}</div>
                ))}
                <div className="p-2 bg-white rounded-field">
                  Price: {(pricingPolicy.allowed_modes || []).map(sectionLabel).join(', ')}, {pricingPolicy.cost_required ? 'cost required' : 'cost optional'}
                </div>
                {capabilities.variants && (
                  <div className="p-2 bg-white rounded-field">
                    Variants: {fields.filter(f => f.is_variant_axis).map(f => f.label).join(' x ')}
                  </div>
                )}
              </div>
            </div>

            {/* Summary */}
            <div className="card">
              <h2 className="font-display text-lg font-semibold text-charcoal mb-4">Summary</h2>
              <div className="space-y-2 text-sm text-charcoal/70">
                <p>{blueprintName || 'Fashion retail'}, all branches</p>
                <p>{fields.length} fields, {fields.filter(f => f.is_variant_axis).length} variant axes</p>
                <p>Units: {(unitPolicy.allowed_unit_ids || []).map(id => units.find(u => u.id === id)?.name).filter(Boolean).join(', ')}</p>
                <p>Pricing: {(pricingPolicy.allowed_modes || []).map(sectionLabel).join(', ')}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-between mt-6">
          <button type="button" onClick={handleBack} className="btn-secondary">
            <ChevronLeft size={16} className="mr-2" />
            Back
          </button>
          <div className="flex flex-col items-end gap-2">
            {error && <p className="text-sm text-coral">{error}</p>}
            <button type="button" onClick={handleCreate} disabled={saving} className="btn-primary">
              {saving ? "Saving\u2026" : (isEdit ? "Save blueprint" : "Create blueprint")}
            </button>
          </div>
        </div>

        {showFieldConfig && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/40 p-4"
            onClick={() => setShowFieldConfig(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="field-settings-title"
              className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-card bg-ivory shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between border-b border-charcoal/10 p-5">
                <div>
                  <h2 id="field-settings-title" className="font-display text-lg font-semibold text-charcoal">
                    Field settings
                  </h2>
                  <p className="mt-1 text-xs text-charcoal/50">
                    Shown fields appear on the product form. Required fields must be filled in.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFieldConfig(false)}
                  className="rounded-lg p-1 text-charcoal/50 hover:bg-charcoal/5 hover:text-charcoal"
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              </div>

              {newlyRequired.length > 0 && (
                <div className="mx-5 mt-4 rounded-field border border-amber-300 bg-amber-100/60 px-4 py-3 text-xs text-charcoal">
                  <p className="font-medium">
                    {productsCount} existing product{productsCount === 1 ? "" : "s"} use this blueprint.
                  </p>
                  <p className="mt-1 text-charcoal/70">
                    Newly required: {newlyRequired.join(", ")}. Products with no value for these can't be saved
                    until someone fills them in. Nothing changes until a product is edited.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-end gap-8 px-5 pt-4 text-xs font-medium uppercase text-charcoal/50">
                <span className="w-11 text-center">Shown</span>
                <span className="w-16 text-center">Required</span>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto p-5 pt-2">
                {systemFieldDefs.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-sm font-medium text-charcoal/70">PRODUCT FIELDS</h3>
                    <div className="space-y-2">
                      {systemFieldDefs.map((d) => {
                        const s = sys(d.key);
                        const costLocked = d.key === 'cost_price' && pricingPolicy.cost_required && !s.hidden;
                        return (
                          <div key={d.key} className={`flex items-center justify-between rounded-field bg-warmcream/50 p-3 ${s.hidden ? "opacity-60" : ""}`}>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-charcoal">{d.label}</p>
                              <p className="text-xs text-charcoal/50">
                                {d.key === 'name' ? "Always shown and required"
                                  : costLocked ? "Required by pricing policy"
                                  : sectionLabel(d.section)}
                              </p>
                            </div>
                            <div className="flex items-center gap-8">
                              <div className="flex w-11 justify-center">
                                <button type="button" role="switch" aria-checked={!s.hidden} aria-label={`${d.label} shown`}
                                  disabled={!d.can_hide || costLocked}
                                  onClick={() => updateSystem(d.key, { hidden: !s.hidden })}
                                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-50 ${!s.hidden ? "bg-olive-dark" : "bg-charcoal/20"}`}>
                                  <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${!s.hidden ? "translate-x-5" : "translate-x-0.5"}`} />
                                </button>
                              </div>
                              <div className="flex w-16 justify-center">
                                <input type="checkbox" aria-label={`${d.label} required`}
                                  checked={d.key === 'name' || costLocked || s.required}
                                  disabled={!d.can_require || s.hidden || costLocked}
                                  onChange={(e) => updateSystem(d.key, { required: e.target.checked })}
                                  className="h-5 w-5 rounded border-charcoal/20 text-olive-dark focus:ring-olive-dark disabled:opacity-40" />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                {sections.map((sec) => (
                  <div key={sec}>
                    <h3 className="mb-2 text-sm font-medium text-charcoal/70">{sectionLabel(sec).toUpperCase()}</h3>
                    <div className="space-y-2">
                      {fields.map((f, i) => (f.section || "details") !== sec ? null : (
                        <div
                          key={f._id}
                          className={`flex items-center justify-between rounded-field bg-warmcream/50 p-3 ${f.hidden ? "opacity-60" : ""}`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-charcoal">{f.label}</p>
                            <p className="text-xs text-charcoal/50">
                              {f.type} &bull; {f.key}{f.is_variant_axis ? " \u2022 variant axis" : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-8">
                            <div className="flex w-11 justify-center">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={!f.hidden}
                                aria-label={`${f.label} shown`}
                                disabled={f.is_variant_axis}
                                title={f.is_variant_axis ? "Variant axes can't be hidden" : undefined}
                                onClick={() => updateField(i, { hidden: !f.hidden })}
                                className={`relative inline-flex h-6 w-11 items-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                  !f.hidden ? "bg-olive-dark" : "bg-charcoal/20"
                                }`}
                              >
                                <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                                  !f.hidden ? "translate-x-5" : "translate-x-0.5"
                                }`} />
                              </button>
                            </div>
                            <div className="flex w-16 justify-center">
                              <input
                                type="checkbox"
                                aria-label={`${f.label} required`}
                                checked={!!f.required}
                                disabled={!!f.hidden}
                                title={f.hidden ? "Hidden fields can't be required" : undefined}
                                onChange={(e) => updateField(i, { required: e.target.checked })}
                                className="h-5 w-5 rounded border-charcoal/20 text-olive-dark focus:ring-olive-dark disabled:opacity-40"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end border-t border-charcoal/10 p-4">
                <button type="button" onClick={() => setShowFieldConfig(false)} className="btn-primary">
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return null;
}
