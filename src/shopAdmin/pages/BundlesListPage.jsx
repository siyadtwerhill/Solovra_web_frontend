import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Plus } from "lucide-react";
import apiService from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { usePermissions } from "../../hooks/usePermissions";

export default function BundlesListPage() {
  const { token } = useAuth();
  const { can } = usePermissions();
  const { pathname } = useLocation();
  const accountCode = pathname.split('/')[1];
  const [bundles, setBundles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [canCreateBundle, setCanCreateBundle] = useState(false);

  useEffect(() => {
    apiService.getBundles(token).then(setBundles).finally(() => setLoading(false));
    apiService.getBlueprints(token).then((data) => {
      const blueprints = data?.blueprints ?? data?.data ?? [];
      setCanCreateBundle(blueprints.some((x) => x.status === "active" && x.capabilities?.bundles));
    }).catch(() => {});
  }, [token]);

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-semibold text-charcoal">Product Bundles</h1>
        {canCreateBundle && can("products.bundles.create") && can("products.view") && <Link to={`/${accountCode}/v1/bundles/create`} className="btn-primary">
          <Plus size={16} /> Create bundle
        </Link>}
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {!loading && bundles.map((b) => (
          <div key={b.id} className="card hover:shadow-none">
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded-field bg-charcoal/5">
                {b.product?.image_url && <img src={b.product.image_url} alt="" className="h-full w-full object-cover" />}
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-semibold text-charcoal">{b.product?.name}</h3>
                  <span className={b.product?.status === "active" ? "badge-active" : "badge-inactive"}>
                    {b.product?.status === "active" ? "Active" : "Inactive"}
                  </span>
                </div>
                <ul className="mt-1.5 space-y-0.5 text-sm text-charcoal/70">
                  {(b.items ?? []).map((item) => (
                    <li key={item.id}>
                      {Number(item.quantity)} × {item.component?.name}
                      {item.variant ? ` (${item.variant.display_label})` : ""} ({item.unit?.unit?.symbol ?? ""})
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-charcoal/10 pt-3">
              <div>
                <div className="text-xs text-charcoal/50">Bundle Price</div>
                <div className="font-semibold text-charcoal">{money(b.bundle_price)}</div>
              </div>
              <div>
                <div className="text-xs text-charcoal/50">Can be made</div>
                <div className="font-semibold text-charcoal">{Number(b.available_stock ?? 0).toLocaleString()}</div>
              </div>
              <Link to={`/${accountCode}/v1/products/${b.product?.id}/bundles`} className="btn-secondary">
                Edit
              </Link>
            </div>
          </div>
        ))}
        {!loading && bundles.length === 0 && (
          <div className="card py-10 text-center text-charcoal/50 hover:shadow-none md:col-span-2">No bundles yet.</div>
        )}
      </div>
    </div>
  );
}

function money(n) {
  return n == null ? "—" : `${Number(n).toLocaleString("en-US")} MMK`;
}
