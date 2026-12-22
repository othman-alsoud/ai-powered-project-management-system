export const THEME_MODES = ["light", "dark", "system"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export const THEME_STORAGE_KEY = "polaris-theme";
export const DARK_MEDIA_QUERY = "(prefers-color-scheme: dark)";

export function parseThemeMode(value: unknown): ThemeMode {
  return value === "light" || value === "dark" ? value : "system";
}

export function resolveIsDark(mode: ThemeMode, systemPrefersDark: boolean): boolean {
  return mode === "dark" || (mode === "system" && systemPrefersDark);
}

export function nextThemeMode(mode: ThemeMode): ThemeMode {
  return THEME_MODES[(THEME_MODES.indexOf(mode) + 1) % THEME_MODES.length];
}

// Runs before React and before the first paint. Only build-time constants are interpolated.
export const THEME_INIT_SCRIPT = `(function () {
  var mode;
  try { mode = localStorage.getItem("${THEME_STORAGE_KEY}"); } catch {}
  var dark = mode === "dark" || (mode !== "light" &&
    typeof matchMedia === "function" && matchMedia("${DARK_MEDIA_QUERY}").matches);
  var root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
})();`;
