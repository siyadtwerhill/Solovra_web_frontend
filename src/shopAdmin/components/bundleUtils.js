const toNum = (value) => (value === "" || value == null ? null : Number(value));

export const money = (value) => value == null ? "—" : `${Math.round(Number(value)).toLocaleString("en-US")} MMK`;

export function toItem(product, variants, saved = {}) {
  const units = (product.units ?? []).map((unit) => ({
    id: unit.id,
    label: unit.unit?.symbol || unit.unit?.name || "unit",
    factor: Number(unit.conversion_factor ?? 1),
    price: toNum(unit.selling_price),
    cost: toNum(unit.purchase_price),
    isBase: !!unit.is_base,
  }));
  const base = units.find((unit) => unit.isBase) ?? units[0];
  return {
    component: { id: product.id, name: product.name, cost: toNum(product.cost_price), stock: toNum(product.available_stock) ?? 0 },
    units,
    variants: product.stock_mode === "from_variants" ? variants ?? [] : null,
    unitId: saved.unitId ?? base?.id ?? "",
    variantId: saved.variantId ?? "",
    quantity: saved.quantity ?? 1,
  };
}

export const unitOf = (item) => item.units.find((unit) => unit.id === Number(item.unitId));
const variantOf = (item) => item.variants?.find((variant) => variant.id === Number(item.variantId));
export const stockOf = (item) => Number(item.variants ? variantOf(item)?.current_stock ?? 0 : item.component.stock ?? 0);

export function linePrice(item) {
  const unit = unitOf(item);
  if (!unit) return null;
  const variant = variantOf(item);
  return variant && variant.selling_price != null ? Number(variant.selling_price) * unit.factor : unit.price;
}

function lineCost(item) {
  const unit = unitOf(item);
  if (!unit) return null;
  const variant = variantOf(item);
  if (variant && variant.purchase_price != null) return Number(variant.purchase_price) * unit.factor;
  if (unit.cost != null) return unit.cost;
  return item.component.cost != null ? item.component.cost * unit.factor : null;
}

export function totals(items, bundlePrice) {
  let normal = 0;
  let cost = 0;
  let complete = items.length > 0;
  for (const item of items) {
    const quantity = Number(item.quantity) || 0;
    const price = linePrice(item);
    const itemCost = lineCost(item);
    if (price == null) complete = false;
    else normal += price * quantity;
    if (itemCost == null) complete = false;
    else cost += itemCost * quantity;
  }
  const price = Number(bundlePrice) || 0;
  return { normal, cost, complete, savings: normal - price, belowCost: complete && price < cost };
}

export function itemsError(items, decimals) {
  if (items.length === 0) return "Add at least one product to the bundle.";
  for (const item of items) {
    if (item.variants && !item.variantId) return `Choose a variant of "${item.component.name}".`;
    const quantity = Number(item.quantity);
    if (!(quantity > 0)) return `Enter a quantity for "${item.component.name}".`;
    if (!decimals && !Number.isInteger(quantity)) return "This product type only allows whole quantities.";
    if (!unitOf(item)) return `Choose a valid unit for "${item.component.name}".`;
  }
  return null;
}

export const serializeItems = (items) => items.map((item) => ({
  component_product_id: item.component.id,
  component_variant_id: item.variantId ? Number(item.variantId) : null,
  unit_id: Number(item.unitId),
  quantity: Number(item.quantity),
}));
