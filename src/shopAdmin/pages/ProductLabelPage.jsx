import { useEffect, useRef, useState } from "react";
import { useParams, Link, useLocation } from "react-router-dom";
import JsBarcode from "jsbarcode";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import ShoppilotLoader from "../../components/ShoppilotLoader";

export default function ProductLabelPage() {
  const { id } = useParams();
  const { token } = useAuth();
  const { pathname } = useLocation();
  const accountCode = pathname.split('/')[1];
  const [label, setLabel] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copies, setCopies] = useState(10);
  const [settings, setSettings] = useState({ sku: true, barcode: true, price: true, logo: true });
  const barcodeRef = useRef(null);
  const printBarcodeRefs = useRef([]);

  useEffect(() => {
    apiService.getProductLabel(token, id).then(setLabel).finally(() => setLoading(false));
  }, [token, id]);

  useEffect(() => {
    if (!settings.barcode || !barcodeRef.current) return;
    if (label?.barcode) {
      JsBarcode(barcodeRef.current, label.barcode, { format: "CODE128", height: 40, fontSize: 12, margin: 0 });
    }
  }, [label, settings.barcode]);

  function handlePrint() {
    // Render one barcode per copy into the hidden print sheet, then trigger the browser print dialog.
    setTimeout(() => {
      printBarcodeRefs.current.forEach((el) => {
        if (el && label?.barcode) {
          JsBarcode(el, label.barcode, { format: "CODE128", height: 36, fontSize: 10, margin: 0 });
        }
      });
      window.print();
    }, 50);
  }

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <ShoppilotLoader size={60} duration={1800} label="Loading label..." />
      </div>
    );
  }

  if (!label) {
    return <div className="text-sm text-coral">Label data unavailable.</div>;
  }

  return (
    <div>
      <nav className="text-sm text-charcoal/60 print:hidden">
        <Link to={`/${accountCode}/v1/products/${id}`} className="hover:text-charcoal">Products</Link>
        <span className="mx-2 text-charcoal/30">/</span>
        <span className="text-charcoal">Product Labels</span>
      </nav>

      <div className="mt-4 flex items-center justify-between print:hidden">
        <h1 className="font-display text-2xl font-semibold text-charcoal">Product Labels</h1>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-sm text-charcoal/60">Copies</label>
            <input
              type="number" min={1} max={200} className="field-input w-20 py-1.5"
              value={copies}
              onChange={(e) => setCopies(Math.max(1, Number(e.target.value)))}
            />
          </div>
          <button type="button" className="btn-primary" onClick={handlePrint}>Print</button>
        </div>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-[1fr_320px] print:hidden">
        {/* Preview */}
        <div className="card flex items-center justify-center hover:shadow-none">
          <div className="w-72 rounded-field border border-charcoal/10 bg-ivory p-5 text-center">
            {settings.logo && <div className="font-display text-lg font-semibold text-charcoal">ShopPilot</div>}
            <div className="mt-2 text-sm text-charcoal">{label.name}</div>
            {settings.price && <div className="mt-1 text-xl font-semibold text-charcoal">{money(label.price)}</div>}
            {settings.barcode && (
              <div className="mt-3">
                {label.barcode ? <svg ref={barcodeRef} /> : <p className="text-xs text-charcoal/50">No barcode assigned</p>}
              </div>
            )}
            {settings.sku && <div className="mt-1 text-xs text-charcoal/50">{label.sku}</div>}
          </div>
        </div>

        {/* Settings */}
        <div className="card hover:shadow-none">
          <h3 className="font-display text-lg font-semibold text-charcoal">Label Settings</h3>
          <div className="mt-3 space-y-3">
            {[
              ["sku", "Show SKU"],
              ["barcode", "Show Barcode"],
              ["price", "Show Price"],
              ["logo", "Show Logo"],
            ].map(([key, labelText]) => (
              <div key={key} className="flex items-center justify-between">
                <span className="text-sm text-charcoal">{labelText}</span>
                <Toggle checked={settings[key]} onChange={(v) => setSettings((s) => ({ ...s, [key]: v }))} />
              </div>
            ))}
          </div>

          <div className="mt-5">
            <label className="field-label">Template</label>
            <select className="field-input">
              <option>Standard Label</option>
            </select>
            <p className="mt-1 text-xs text-charcoal/50">Only one template is available right now.</p>
          </div>
        </div>
      </div>

      {/* Hidden printable sheet: one label tile per copy, laid out in a grid for sheet printing */}
      <div className="hidden print:grid print:grid-cols-3 print:gap-4">
        {Array.from({ length: copies }).map((_, i) => (
          <div key={i} className="break-inside-avoid border border-black p-3 text-center">
            {settings.logo && <div className="text-sm font-bold">ShopPilot</div>}
            <div className="text-xs">{label.name}</div>
            {settings.price && <div className="text-base font-bold">{money(label.price)}</div>}
            {settings.barcode && (label.barcode
              ? <svg ref={(el) => (printBarcodeRefs.current[i] = el)} />
              : <div className="text-[10px]">No barcode assigned</div>)}
            {settings.sku && <div className="text-[10px]">{label.sku}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

function money(n) {
  return n == null ? "—" : `${Number(n).toLocaleString("en-US")} MMK`;
}

function Toggle({ checked, onChange }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`h-6 w-11 rounded-full transition ${checked ? "bg-olive" : "bg-charcoal/15"}`}
    >
      <span className={`block h-5 w-5 translate-x-0.5 rounded-full bg-ivory transition ${checked ? "translate-x-5" : ""}`} />
    </button>
  );
}
