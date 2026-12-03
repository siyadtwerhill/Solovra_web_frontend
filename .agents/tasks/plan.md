# Implementation Plan — Force the receipt to always render in LIGHT mode

Goal: The shopPilot receipt detail/preview (`ReceiptDetailPage`, the `#receipt-print`
paper) and its printed page must always look like light paper with dark ink, even when
the app is in dark mode. The rest of the app must keep respecting dark mode normally.
Backend (`ShopHelper/`) is untouched.

---

## Dark-mode mechanism found (grounded in code read)

- **Theming is CSS-variable-based**, defined in
  `c:/Users/Lenovo/Desktop/ShpHelper/shopPilot/src/index.css`:
  - Light token values live on `:root` as RGB triplets, e.g.
    `--color-charcoal: 16 36 59;` (Navy ink), `--color-ivory: 255 255 255;`,
    `--color-olive: 21 150 107;`, `--color-coral: 255 107 107;`, `--shadow-soft: ...`.
  - Dark values swap in via two selectors in the same file:
    - `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ...dark vars... } }`
      — OS-driven dark, unless `<html data-theme="light">` forces light.
    - `:root[data-theme="dark"] { ...dark vars... }` — manual force dark.
    In dark mode `--color-charcoal` becomes `230 242 236` (near-white) and
    `--color-ivory` becomes `14 29 24` (dark surface).
- **Tailwind maps every semantic utility to a CSS variable** in
  `c:/Users/Lenovo/Desktop/ShpHelper/shopPilot/tailwind.config.js`, e.g.
  `charcoal: "rgb(var(--color-charcoal) / <alpha-value>)"`, plus `warmcream`, `ivory`,
  `olive`, `olive-dark`, `softlime`, `coral`, `mist`, `warn`, `info`. So `text-charcoal`,
  `text-charcoal/50`, `bg-ivory`, `border-charcoal/10`, `text-coral`, etc. all resolve
  through `var(--color-*)` and flip automatically with the theme. **No Tailwind `dark:`
  variant strategy is configured** (`darkMode` key absent) and none is used in source.
- **Light vs dark is toggled by the `<html data-theme>` attribute** (or OS
  `prefers-color-scheme` when the attribute is absent):
  - `c:/Users/Lenovo/Desktop/ShpHelper/shopPilot/src/hooks/useTheme.js` — `useTheme()`
    persists `"light"|"dark"|"system"` in `localStorage` key `sp-theme`; for light/dark
    it does `document.documentElement.dataset.theme = theme`, for `system` it
    `removeAttribute("data-theme")` (follows OS). Exposes `isDark` and `toggle`.
  - `ThemeToggle` (Sun/Moon) using `useTheme().toggle()` is rendered in
    `c:/Users/Lenovo/Desktop/ShpHelper/shopPilot/src/components/Header.jsx` and
    `c:/Users/Lenovo/Desktop/ShpHelper/shopPilot/src/components/AuthLayout.jsx`.
- **App entry** `c:/Users/Lenovo/Desktop/ShpHelper/shopPilot/src/main.jsx` imports
  `./index.css` (the only global CSS). PostCSS = tailwindcss + autoprefixer
  (`postcss.config.js`). Build = Vite (`npm run build`).

## Why the receipt breaks in dark mode

`ReceiptsPage.jsx` → internal `ReceiptDetailPage` renders the paper as:

```jsx
<div className="rounded-card border border-charcoal/10 bg-white p-8 shadow-sm" id="receipt-print">
```

- `bg-white` is literal Tailwind white (`rgb(255 255 255)`) — stays white in dark mode. Good.
- But **every text and border inside uses theme-driven tokens**: `text-charcoal`,
  `text-charcoal/50|60|70`, `border-charcoal/10`, `border-charcoal/5`, and `text-coral`
  (discount). In dark mode `--color-charcoal` = `230 242 236` (near-white), so dark ink on
  the white paper becomes near-white-on-white (invisible) and borders go faint near-white.
- The page header (`Receipt Details` title + Print/Reprint buttons) is a **sibling** of
  `#receipt-print`, not inside it — it is app chrome and should keep following the theme.

## Chosen approach (decision recorded)

Pin all theme CSS variables back to their **light `:root` values INSIDE `#receipt-print`
only**. Because Tailwind utilities resolve `rgb(var(--color-X) / <alpha-value>)`,
re-declaring the variables on `#receipt-print` overrides the inherited dark `:root` values
for that subtree only — so `text-charcoal`, `text-charcoal/50`, `border-charcoal/10`,
`text-coral`, etc. all resolve to their light values inside the receipt, while the rest of
the app (outside `#receipt-print`) keeps following `:root[data-theme="dark"]` /
`prefers-color-scheme`.

Why this over alternatives: it is the minimal, lowest-risk change (one CSS file, **no JSX
change**), it is robust to future utility classes added inside the receipt, and it matches
the codebase's existing variable-driven theming model. Editing each utility class one by
one, or disabling dark mode app-wide, are both rejected.

A subtlety the fix also resolves: `src/index.css` already contains a global thermal-receipt
print rule `@media print { body * { visibility: hidden !important; } .receipt-print-area,
.receipt-print-area * { visibility: visible !important; } ... }`. Because `#receipt-print`
is **not** `.receipt-print-area`, that `!important` hidden would otherwise hide the receipt
when printing. The print block below re-shows `#receipt-print` with `!important`.

---

- [ ] 1. Add the scoped "always-light" receipt CSS block to `src/index.css`
      (token pin for the on-screen preview + `@media print` rules for the printed page).
      Add a new, clearly-commented section OUTSIDE any `@layer` block (raw CSS rules in
      `index.css` are never purged — same as the existing `.receipt-paper` /
      `.loading-overlay` rules). A good spot is right after the existing thermal-receipt
      `.receipt-print-area` / `.receipt-paper` block. Add exactly:

      ```css
      /* ============ Receipt: always light (paper look) ============
         The on-screen receipt preview and the printed page must always look like
         light paper with dark ink, even when the app is in dark mode. We re-pin the
         theme tokens to their LIGHT (:root) values INSIDE #receipt-print only, so the
         rest of the app keeps following the theme (OS dark or data-theme="dark").
         Tailwind utilities resolve rgb(var(--color-X) / <alpha-value>), so pinning the
         variables here makes text-charcoal, border-charcoal/10, text-coral, etc. all
         resolve to their light values within the receipt. */
      #receipt-print {
        --color-charcoal: 16 36 59;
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

      @media print {
        /* The global thermal-receipt print rule sets
           `body * { visibility: hidden !important }`, which would hide #receipt-print
           (it is not .receipt-print-area). Re-show it with !important so only the
           receipt prints. */
        #receipt-print,
        #receipt-print * {
          visibility: visible !important;
        }
        /* Force white paper; the token pin above keeps the ink dark. The token pin is
           media-independent, so it still overrides prefers-color-scheme: dark during
           print. */
        #receipt-print {
          background-color: #fff !important;
        }
      }
      ```

      Do NOT touch `ReceiptsPage.jsx`. The existing inline `<style>` there (which sets
      `#receipt-print { position: absolute; ... }` for print layout) stays — it is
      complementary; the `!important` visibility added above supersedes its non-important
      `visibility: visible`.
      Files: `c:/Users/Lenovo/Desktop/ShpHelper/shopPilot/src/index.css`
      Verify: from `c:/Users/Lenovo/Desktop/ShpHelper/shopPilot` run
      `npm run build` and confirm it compiles with NO errors (Vite build). Then reason
      over the DOM + CSS: in `ReceiptsPage.jsx` the receipt paper is `<div id="receipt-print"
      className="... bg-white ...">`; every text/border inside uses `text-charcoal`(+/-opacity),
      `border-charcoal/10|5`, `text-coral` — all of which resolve via `var(--color-*)`.
      The new `#receipt-print { --color-charcoal: 16 36 59; ... }` pins those vars to the
      light `:root` values for that subtree only, so even when `<html data-theme="dark">`
      or `prefers-color-scheme: dark` darkens `:root`, the receipt reads the pinned light
      values → white paper, Navy ink, normal borders. Outside `#receipt-print`, `:root`
      still governs, so the header/buttons and all other pages keep following dark mode.
      For print: `@media print { #receipt-print, #receipt-print * { visibility: visible
      !important } }` beats the global `body * { visibility: hidden !important }`, and
      `background-color: #fff !important` forces white paper while the (media-independent)
      token pin keeps text dark — so the printed receipt is also light.

- [ ] 2. (If a browser is available) Visually confirm in dev mode.
      Run `npm run dev` from `c:/Users/Lenovo/Desktop/ShpHelper/shopPilot`, open the app,
      toggle dark mode ON (Sun/Moon button in the header), and navigate to a receipt
      detail (`/:accountCode/v1/sales/receipts/:id`). Confirm: the surrounding app UI is
      dark, but the `#receipt-print` paper is white/ivory with dark Navy text and normal
      borders. Then trigger the browser's print preview (Print button → `window.print()`)
      and confirm the printed page is white paper with dark text. If a browser check is
      not feasible in this environment, skip — the build pass plus the DOM/CSS reasoning
      in step 1 is sufficient verification.
      Files: (none — verification only)
      Verify: visual confirmation as described; otherwise rely on step 1's build + reasoning.

---

## Summary of the change

- **Files changed (absolute paths):** only
  `c:/Users/Lenovo/Desktop/ShpHelper/shopPilot/src/index.css` (add one scoped CSS section).
- **No JSX changes.** `ReceiptsPage.jsx` and `useTheme.js` are untouched.
- **No backend changes.** `ShopHelper/` is untouched.
- **Rest of app keeps dark mode** — the pin is scoped to `#receipt-print` only; `:root`
  theme tokens everywhere else remain driven by `data-theme` / `prefers-color-scheme`.
- **Build verification command:**
  `cd c:/Users/Lenovo/Desktop/ShpHelper/shopPilot && npm run build`
  (node_modules already present, so `npm install` is NOT required.)
- **No test framework** is configured in `package.json` (scripts: dev, build, lint,
  preview only), so there are no unit tests to run; verification is the production build
  plus DOM/CSS reasoning (and an optional browser check).
