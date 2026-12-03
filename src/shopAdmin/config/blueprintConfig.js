import { Layers, Package, Tag, Settings } from "lucide-react";

export const CAPABILITIES = [
  { key: "variants",           label: "Allow variants",     icon: Layers },
  { key: "bundles",            label: "Allow bundles",      icon: Package },
  { key: "batch_expiry",       label: "Batch & Expiry",     icon: Tag },
  { key: "decimal_quantities", label: "Decimal Quantities", icon: Settings },
];

export const PRICING_MODES = ["fixed", "negotiable", "price_range", "wholesale"];

export const FIELD_TYPES = ["text", "textarea", "number", "decimal", "select", "multi_select", "checkbox", "date", "boolean", "json"];

export const DEFAULT_CAPABILITIES = Object.fromEntries(CAPABILITIES.map(c => [c.key, false]));

export const sectionLabel = (k) => k.split("_").map(w => w[0].toUpperCase() + w.slice(1)).join(" ");

// API row ({..., field_definition:{key,label,type,options}}) → flat wizard field
export const fromApiField = (bf) => ({
  key: bf.field_definition?.key ?? bf.key,
  label: bf.field_definition?.label ?? bf.label,
  type: bf.field_definition?.type ?? bf.type ?? "text",
  options: bf.field_definition?.options ?? bf.options ?? null,
  section: bf.section ?? "details",
  sort_order: bf.sort_order ?? 0,
  required: !!bf.required,
  show_in_list: !!bf.show_in_list,
  show_in_pos: !!bf.show_in_pos,
  show_on_label: !!bf.show_on_label,
  is_variant_axis: !!bf.is_variant_axis,
  is_filterable: !!bf.is_filterable,
  is_searchable: !!bf.is_searchable,
  hidden: !!bf.hidden,
});
