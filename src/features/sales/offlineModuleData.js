import { offlineSaleQueue } from "./offlineSaleQueue";

const root = (owner, branchId) => `pos:${owner}:offline:${branchId || "all"}`;

export async function syncOfflineCatalog(api, token, owner, branchId) {
  const base = root(owner, branchId);
  const products = [];
  let page = 1;
  while (true) {
    const response = await api.getProducts(token, { page, per_page: 100, branch_id: branchId });
    const pager = response?.products;
    if (!pager || !Array.isArray(pager.data)) throw new Error("The server returned an incomplete product catalog.");
    const rows = pager.data;
    const lastPage = Number(pager.last_page ?? 1);
    for (let offset = 0; offset < rows.length; offset += 8) {
      const batch = rows.slice(offset, offset + 8);
      const detailed = await Promise.all(batch.map(async (row) => {
        const detailResponse = await api.getProduct(token, row.id, { branch_id: branchId });
        const product = detailResponse?.product ?? detailResponse;
        let variants = [];
        if (product.stock_mode === "from_variants") {
          variants = await api.getVariants(token, product.id, branchId);
        }
        const activeVariants = (variants?.data ?? variants ?? []).filter((item) => item.status === "active");
        return {
          ...row,
          ...product,
          variants: activeVariants,
          stock_snapshot: {
            branch_id: branchId || null,
            captured_at: new Date().toISOString(),
            available_stock: product.available_stock ?? row.available_stock ?? null,
            variants: activeVariants.map((variant) => ({ id: variant.id, available_stock: variant.current_stock ?? "0.0000" })),
          },
        };
      }));
      products.push(...detailed);
    }
    if (page >= lastPage || rows.length === 0) break;
    page += 1;
  }

  const snapshot = { id: `${base}:catalog`, owner, branchId: branchId || null, savedAt: new Date().toISOString(), products };
  await offlineSaleQueue.putCache(snapshot);
  return snapshot;
}

export async function getOfflineCatalog(owner, branchId) {
  return (await offlineSaleQueue.getCache(`${root(owner, branchId)}:catalog`)) ?? null;
}

export const offlineDataKey = (owner, branchId, type, id = "list") =>
  `${root(owner, branchId)}:${type}:${id}`;
