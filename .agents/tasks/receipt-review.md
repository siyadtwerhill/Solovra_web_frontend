# Receipt preview and print pinned to light appearance in dark mode

The shopPilot receipt detail page (`ReceiptDetailPage` inside `src/shopAdmin/pages/ReceiptsPage.jsx`) renders a white "paper" element (`#receipt-print`) but draws all of its text and borders from theme CSS variables that flip to light-on-dark values in dark mode, which makes the on-screen receipt near-invisible and would print the same way. This change re-pins those variables back to their light `:root` values, scoped to `#receipt-print` only, so the on-screen preview and the printed page always read as light paper with dark ink while the rest of the app keeps following the active theme. The fix is a single CSS addition to `src/index.css` — no JSX, no theme logic, no backend. The Vite build (dist regenerated at 12:39) compiled the new rules cleanly, and the rules are present in the compiled bundle.

**Watch for:** Nothing blocking. The one thing worth knowing is that the workspace also holds unrelated in-flight work (a returns/refunds feature and the receipts-table backend migration) that is separate from this dark-mode change and is intentionally not reviewed here.

**Verdict**: APPROVED

## High-level view

The fix redeclares all eleven theme tokens plus `--shadow-soft` on `#receipt-print` with their `:root` (light) values, and sets `background-color: #fff`, `color: rgb(var(--color-charcoal))`, and `color-scheme: light` on that element. Because Tailwind maps every semantic utility to `rgb(var(--color-X) / <alpha-value>)`, pinning the variables on the receipt subtree makes `text-charcoal`, `text-charcoal/50|60|70`, `border-charcoal/10|5`, and `text-coral` all resolve to their light values inside the receipt regardless of the active theme.

Print is handled by an `@media print` block that re-shows `#receipt-print` and its descendants with `visibility: visible !important` — beating the global thermal-receipt rule that hides `body *` — forces `background-color: #fff !important` for white paper, and relies on the media-independent token pin to keep the ink dark. It composes cleanly with the pre-existing inline print-layout `<style>` in `ReceiptsPage.jsx`, which only sets position and size without `!important`.

Dark mode is untouched at the mechanism level: the `:root[data-theme="dark"]` and `prefers-color-scheme: dark` selectors remain in `index.css`, `useTheme.js` is unmodified, and CSS custom properties only cascade downward, so the pin cannot leak to the page header, the Print/Reprint buttons (which are siblings of `#receipt-print`), or any other page.

The dark-mode change is frontend CSS only; no backend or API file is part of it. The backend changes present in the workspace (the `create_receipts_tables` migration and a set of returns/refunds migrations and models) are concurrent separate work addressing other parts of the original request, not this change.

<details>
<summary>Issues (1)</summary>

1. **Unrelated in-flight work in the workspace** — A separate returns/refunds feature (evening edits to `App.jsx`, `api.js`, `OrdersPage.jsx`, `ReturnsPage.jsx` plus backend `Refund`/`Return` models, processors, and migrations) and the receipts-table backend migration exist alongside this change. They are not part of the dark-mode work and are out of scope here; no action is needed for this review, but a reviewer should not mistake those files for part of the receipt-lighting change.

</details>

<details><summary>Details</summary>

### Scoped light pin on `#receipt-print`

The added block re-declares the full token set on the receipt element with the `:root` (light) values:

```css
#receipt-print {
  --color-charcoal: 16 36 59;        /* Navy ink */
  --color-charcoal-soft: 30 52 79;
  --color-warmcream: 245 247 248;
  --color-ivory: 255 255 255;
  --color-olive: 21 150 107;
  --color-olive-dark: 8 115 79;
  --color-softlime: 221 243 233;
  --color-coral: 255 107 107;
  --color-mist: 200 235 219;
  --color-warn: 227 166 58;
  --color-info: 75 143 226;
  --shadow-soft: 0 8px 28px rgba(8, 115, 79, 0.10);
  background-color: #fff;
  color: rgb(var(--color-charcoal));
  color-scheme: light;
}
```

The receipt markup was checked directly and uses only these pinned tokens — `text-charcoal` at full and `/50|60|70` opacity, `border-charcoal/10` and `border-charcoal/5`, and `text-coral` for the discount line — plus literal `bg-white` (fixed Tailwind white, theme-independent) and `shadow-sm` (Tailwind's built-in shadow, not the theme `--shadow-soft`). There are no `dark:` variants anywhere in the source (none are configured in `tailwind.config.js`), and no hardcoded dark colors inside the receipt. The pin is complete: every theme-driven color in the receipt resolves to its light value even when `<html data-theme="dark">` or `prefers-color-scheme: dark` would otherwise darken `:root`.

### Print path: visibility, paper, and ink

The print block has to defeat two pre-existing rules. The global thermal-receipt section in the same file sets `@media print { body * { visibility: hidden !important } }`, and because `#receipt-print` is not `.receipt-print-area`, that rule would hide the receipt when printing. The new block re-shows it with matching force:

```css
@media print {
  #receipt-print,
  #receipt-print * {
    visibility: visible !important;
  }
  #receipt-print {
    background-color: #fff !important;
  }
}
```

The `!important` visibility is required: without it the global `body * { visibility: hidden !important }` would win over the component's own inline `<style>` (which sets `visibility: visible` without `!important`) and leave the receipt hidden on the print page. The inline block only contributes print *layout* — `position: absolute; left: 0; top: 0; width: 100%; margin: 0; padding: 20px; box-shadow: none; border: none` — so the new `background-color: #fff !important` and the inline layout rules apply together without conflict.

The token pin itself is media-independent, so during print it still overrides `prefers-color-scheme: dark` and keeps the ink dark on the forced-white paper. `color-scheme: light` on the receipt means any UA-rendered widget (e.g. a scrollbar if the paper overflows) renders light within that subtree.

### Unrelated concurrent changes in the workspace

The filesystem shows several files modified on 11/6 that are not part of the dark-mode change: an early-morning `2026_11_06_000001_create_receipts_tables.php` migration (the fix for the original "Table 'shop_helpr.receipts' doesn't exist" SQL error) and an evening returns/refunds feature touching `App.jsx`, `services/api.js`, `OrdersPage.jsx`, `ReturnsPage.jsx`, plus backend `Refund`/`ProductReturn`/`ReturnItem` models, `RefundProcessor`/`ReturnProcessor` services, and `create_returns_table` / `create_refunds_table` / `create_return_sequences_table` migrations. `useTheme.js` and the dark-mode selectors in `index.css` are not among them. The 12:39 dist build reflects the dark-mode `index.css` edit and predates the evening returns/refunds edits, so it is valid evidence for this change; the evening work is a separate feature whose own build verification is out of scope here.

</details>

<details><summary>File map</summary>

- `c:/Users/Lenovo/Desktop/ShpHelper/shopPilot/src/index.css` — Added a scoped `#receipt-print` block pinning all theme tokens to light `:root` values plus an `@media print` block forcing `visibility: visible !important` and `background-color: #fff !important`. No other lines changed in this file.

No JSX, theme hook, config, or backend file was modified as part of this change. Full source of the change is the `#receipt-print` section in `src/index.css` (verified present in the compiled `dist/assets/index-*.css`).

</details>
