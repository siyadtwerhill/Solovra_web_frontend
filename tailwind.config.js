/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      // Token names are unchanged so existing components keep working.
      // Only the values (in index.css) changed, and they now switch for dark mode.
      colors: {
        charcoal: {
          DEFAULT: "rgb(var(--color-charcoal) / <alpha-value>)",
          soft: "rgb(var(--color-charcoal-soft) / <alpha-value>)",
        },
        warmcream: "rgb(var(--color-warmcream) / <alpha-value>)",
        ivory: "rgb(var(--color-ivory) / <alpha-value>)",
        olive: {
          DEFAULT: "rgb(var(--color-olive) / <alpha-value>)",
          dark: "rgb(var(--color-olive-dark) / <alpha-value>)",
        },
        softlime: "rgb(var(--color-softlime) / <alpha-value>)",
        coral: "rgb(var(--color-coral) / <alpha-value>)",
        // New in this theme
        mist: "rgb(var(--color-mist) / <alpha-value>)",
        warn: "rgb(var(--color-warn) / <alpha-value>)",
        info: "rgb(var(--color-info) / <alpha-value>)",
      },
      fontFamily: {
        display: ["Plus Jakarta Sans", "Noto Sans Myanmar", "ui-sans-serif", "system-ui", "sans-serif"],
        body: ["Plus Jakarta Sans", "Noto Sans Myanmar", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      borderRadius: {
        card: "1.5rem",
        field: "0.875rem",
      },
      boxShadow: {
        soft: "var(--shadow-soft)",
      },
    },
  },
  plugins: [],
}