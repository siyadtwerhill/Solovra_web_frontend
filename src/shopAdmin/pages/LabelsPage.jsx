import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Printer, Search, Plus } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";

export default function LabelsPage() {
  const { token } = useAuth();
  const { pathname } = useLocation();
  const accountCode = pathname.split('/')[1];
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedProducts, setSelectedProducts] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [copies, setCopies] = useState(1);
  const [showPrintPreview, setShowPrintPreview] = useState(false);

  useEffect(() => {
    loadProducts();
  }, [token]);

  async function loadProducts() {
    setLoading(true);
    const data = await apiService.getProducts(token, { per_page: 100, raw_only: true });
    setProducts(data.products?.data ?? data.data ?? data);
    setLoading(false);
  }

  function toggleProduct(id) {
    const newSelected = new Set(selectedProducts);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedProducts(newSelected);
  }

  function selectAll() {
    if (selectedProducts.size === products.length) {
      setSelectedProducts(new Set());
    } else {
      setSelectedProducts(new Set(products.map((p) => p.id)));
    }
  }

  async function handlePrint() {
    if (selectedProducts.size === 0) return;
    // In a real implementation, this would open a print dialog with all selected products
    // For now, we'll navigate to individual label pages
    setShowPrintPreview(true);
  }

  const filteredProducts = products.filter((p) =>
    p.name?.toLowerCase().includes(search.toLowerCase()) ||
    p.sku?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-semibold text-charcoal">Product Labels</h1>
        <button
          type="button"
          className="btn-primary"
          onClick={handlePrint}
          disabled={selectedProducts.size === 0}
        >
          <Printer size={16} /> Print Labels ({selectedProducts.size})
        </button>
      </div>

      <div className="card mt-4 hover:shadow-none">
        <div className="flex items-center gap-4">
          <div className="relative flex-1">
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-charcoal/40" />
            <input
              className="field-input pl-11"
              placeholder="Search products..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-sm text-charcoal/60">Copies</label>
            <input
              type="number"
              min={1}
              max={100}
              className="field-input w-20 py-1.5"
              value={copies}
              onChange={(e) => setCopies(Math.max(1, Number(e.target.value)))}
            />
          </div>
        </div>
      </div>

      <div className="card mt-4 hover:shadow-none">
        <div className="flex items-center justify-between border-b border-charcoal/10 pb-3">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={selectedProducts.size === filteredProducts.length && filteredProducts.length > 0}
              onChange={selectAll}
              className="h-4 w-4 rounded border-charcoal/20 text-olive focus:ring-olive"
            />
            <span className="text-sm font-medium text-charcoal">
              {selectedProducts.size} of {filteredProducts.length} selected
            </span>
          </label>
        </div>

        {loading ? (
          <div className="py-12 text-center text-charcoal/50">Loading products...</div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-12 text-center text-charcoal/50">No products found.</div>
        ) : (
          <div className="mt-3 grid gap-3">
            {filteredProducts.map((product) => (
              <div
                key={product.id}
                className={`flex items-center gap-4 rounded-field border p-3 transition ${
                  selectedProducts.has(product.id)
                    ? "border-olive bg-olive/5"
                    : "border-charcoal/10 hover:border-charcoal/20"
                }`}
              >
                <input
                  type="checkbox"
                  checked={selectedProducts.has(product.id)}
                  onChange={() => toggleProduct(product.id)}
                  className="h-4 w-4 rounded border-charcoal/20 text-olive focus:ring-olive"
                />
                <div className="h-12 w-12 overflow-hidden rounded-field bg-charcoal/5">
                  {product.image_path ? (
                    <img src={product.image_path} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-charcoal/30">
                      <Plus size={20} />
                    </div>
                  )}
                </div>
                <div className="flex-1">
                  <div className="font-medium text-charcoal">{product.name}</div>
                  <div className="text-sm text-charcoal/50">SKU: {product.sku || "—"}</div>
                </div>
                <div className="text-right">
                  <div className="font-medium text-charcoal">
                    {product.base_unit?.selling_price
                      ? `${Number(product.base_unit.selling_price).toLocaleString()} MMK`
                      : "—"}
                  </div>
                  <div className="text-sm text-charcoal/50">{product.category?.name || "—"}</div>
                </div>
                <Link
                  to={`/${accountCode}/v1/products/${product.id}/label`}
                  className="btn-secondary text-sm"
                >
                  View Label
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>

      {showPrintPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal/50">
          <div className="card max-w-md p-6">
            <h3 className="font-display text-lg font-semibold text-charcoal">Print Labels</h3>
            <p className="mt-2 text-sm text-charcoal/70">
              You selected {selectedProducts.size} product(s) with {copies} copy/copies each.
            </p>
            <p className="mt-1 text-sm text-charcoal/50">
              Total labels: {selectedProducts.size * copies}
            </p>
            <div className="mt-4 flex justify-end gap-3">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowPrintPreview(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  // Navigate to first product's label page as a simple implementation
                  const firstId = Array.from(selectedProducts)[0];
                  window.open(`/${accountCode}/v1/products/${firstId}/label`, "_blank");
                  setShowPrintPreview(false);
                }}
              >
                Print First
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
