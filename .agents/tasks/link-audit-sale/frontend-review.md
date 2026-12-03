# Audit-to-order link and cash register section in order detail

The change wires together the cash audit log and the orders view. Clicking "Order #N" in the audit log navigates to the orders page and pre-filters the search to that order ID. The order detail modal gains a "Cash register" section showing which register(s) processed the cash, the transaction type, and the signed amount in MMK. When the sale's payment method is not cash, each transaction row also labels the amount as "cash portion".

**Watch for:**
- **Confirmed** — four files outside the stated scope (`App.jsx`, `ShopAdminSidebar.jsx`, `StaffSidebar.jsx`, `RolesPermissionsPage.jsx`) were modified on the same day. The task asked that only `CashAuditLogPage.jsx` and `OrdersPage.jsx` be touched in `shopPilot/src`.
- **Confirmed** — the Returns link inside the detail modal uses a bare `href="/v1/sales/returns/${ret.id}"` instead of React Router `<Link>`, losing the account-code prefix and causing a full page reload.
- **Confirmed** — the search pre-filter seeded from `highlightSaleId` is never cleared from `location.state`, so a back-navigation followed by a forward-navigation will re-apply the same filter rather than showing the full list.

**Verdict**: NEEDS_CHANGES

---

## High-level view

`CashAuditLogPage` renders a React Router `<Link>` with `state={{ highlightSaleId: r.sale_id }}` pointing to the orders route — not a query param — and adds `Order #` and `r.sale_id ?? ""` as a column in the CSV export. Both match the task spec exactly.

`OrdersPage` seeds the `search` state from `location.state?.highlightSaleId` at mount, coercing the value to string so the existing `sale.id.toString().includes(search)` filter works immediately. The filter is client-side only — it runs against whatever the initial `getSales()` call returns — so if the target order is on a later page of a large dataset it won't appear. Whether `getSales()` returns all orders or a paginated first page is a pre-existing concern, but navigating here with an ID and seeing no result would be confusing.

The cash register section reads `selectedSale.cash_register_transactions` (snake_case, matching Laravel's JSON serialization) and renders transaction type, register name, and signed amount. The "cash portion" label fires when `selectedSale.payment_method !== "cash"`, which covers split-payment and card-with-cash-change scenarios correctly.

The constraint that `ReceiptsPage.jsx` and `index.css` were not touched is confirmed — their last-modified timestamps predate this change. However, `App.jsx`, `ShopAdminSidebar.jsx`, `StaffSidebar.jsx`, and `RolesPermissionsPage.jsx` all carry today's timestamps, meaning four files outside the stated scope changed alongside the two target files.

---

<details>
<summary>Issues (4)</summary>

1. **Out-of-scope file changes** — `App.jsx`, `ShopAdminSidebar.jsx`, `StaffSidebar.jsx`, and `RolesPermissionsPage.jsx` were all modified on the same day as the target files. The task constraint says only `CashAuditLogPage.jsx` and `OrdersPage.jsx` should be touched in `shopPilot/src`. Confirm whether those changes are intentional (prior-session work bundled in the same save) or unintended mutations; if intentional they should be explicitly listed in the change scope.

2. **Bare `href` in Returns link** — The detail modal's Returns section uses `<a href={`/v1/sales/returns/${ret.id}`}>` instead of React Router `<Link to={...}>`. This omits the account-code prefix (`/{accountCode}/v1/...`), so clicking the link navigates to the wrong URL and triggers a full page reload. Replace with `<Link to={`/${accountCode}/v1/sales/returns/${ret.id}`}>` using the same `accountCode` already derived from `pathname` at the top of the component.

3. **`highlightSaleId` state persists across navigation** — `location.state` is never cleared after the initial render, so if the user navigates away and returns (e.g. via the browser back button), the search box will still be pre-filled with the original sale ID. Clear the state after seeding: either replace it with `window.history.replaceState({}, '')` in a `useEffect`, or accept it as a minor UX quirk and document it.

4. **Client-side filter may not reach the target order** — The search seed is applied to whatever the initial `getSales()` call returns. If the API paginates results and the target order is not in the first page, the pre-filled search will show "No orders found" with no indication that the order exists further back. Either pass `sale_id` as a server-side filter param when `highlightSaleId` is present, or note the limitation in the UI.

</details>

<details>
<summary>Details</summary>

## `highlightSaleId` → `search` seed and its scope limit

`location.state` remains set for the lifetime of that history entry. A `useEffect(() => { window.history.replaceState({}, ''); }, [])` on mount would clear it. Without that, navigating away and back re-applies the filter silently.

The filter is client-side: it runs against whatever `getSales()` returned on initial load. If the API returns a paginated first page and the referenced order is on page 3, the pre-fill shows "No orders found" with no indication the order exists. The `loadSales` call passes no `sale_id` param even when `search` is set, so there is no server-side escape hatch.

## Cash register section: "cash portion" label edge case

The "cash portion" label fires when `selectedSale.payment_method !== "cash"`:

```jsx
{selectedSale.payment_method !== "cash" && (
  <div className="text-xs text-charcoal/50 text-right">cash portion</div>
)}
```

This includes `null`, so a sale whose `payment_method` was never set will show "cash portion" on every transaction row. Whether `null` is a valid payment-method state for a sale that has cash register entries is a backend concern, but it's worth confirming the API never returns `null` here before shipping.

## Out-of-scope file changes (confirmed)

The four additional files modified today contain changes that relate to the broader session (audit-log sidebar entry, `staffPermissionsForPath` for `cash_registers.audit`, frontend route for `CashAuditLogPage`, and `RolesPermissionsPage` permission display). These appear to be companion changes from earlier in the same session that are prerequisite for the audit log page to even appear. They are not bugs, but they fall outside the stated change scope and should be explicitly acknowledged.

</details>

---

<details>
<summary>File map</summary>

| File | What changed |
|------|-------------|
| `src/shopAdmin/pages/CashAuditLogPage.jsx` | Added `<Link>` with `state={{ highlightSaleId }}` to each audit row; added `Order #` column and `sale_id` value to CSV export |
| `src/shopAdmin/pages/OrdersPage.jsx` | Seeded `search` state from `location.state?.highlightSaleId`; added cash register transactions section to detail modal |
| `src/App.jsx` | Added `cash-registers/audit-log` route and `staffPermissionsForPath` entry for `cash_registers.audit` _(out-of-scope per task constraint)_ |
| `src/shopAdmin/components/ShopAdminSidebar.jsx` | Added "Audit Log" child to the Cash Registers nav group _(out-of-scope per task constraint)_ |
| `src/staff/components/StaffSidebar.jsx` | Added "Audit Log" entry to Cash Registers group in both staff and branch-head nav trees _(out-of-scope per task constraint)_ |
| `src/shopAdmin/pages/RolesPermissionsPage.jsx` | Modified (exact changes not reviewed — out-of-scope per task constraint) |

> Full diff: `git diff` against base in `C:\Users\Lenovo\Desktop\ShpHelper\ShopHelper` (note: `shopPilot` has no git repo; last-modified timestamps used to identify changed files).

</details>
