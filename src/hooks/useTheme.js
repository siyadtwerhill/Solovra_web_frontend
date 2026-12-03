import { useCallback, useEffect, useState } from "react";

// Put this at src/hooks/useTheme.js.
// theme: "light" | "dark" | "system" (system = follow the OS)
const KEY = "sp-theme";

const systemPrefersDark = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-color-scheme: dark)").matches;

export function useTheme() {
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem(KEY) || "system";
    } catch {
      return "system";
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") {
      root.removeAttribute("data-theme");
    } else {
      root.dataset.theme = theme;
    }
    try {
      if (theme === "system") localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, theme);
    } catch {
      /* storage unavailable, theme still applies for this session */
    }
  }, [theme]);

  const isDark = theme === "dark" || (theme === "system" && systemPrefersDark());
  const toggle = useCallback(() => setTheme(isDark ? "light" : "dark"), [isDark]);

  return { theme, isDark, setTheme, toggle };
}