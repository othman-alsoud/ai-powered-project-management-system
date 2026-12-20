export type Locale = "en" | "ar";
export const LANGUAGE_KEY = "polaris-language";

export function parseLocale(value: unknown): Locale {
  return value === "ar" ? "ar" : "en";
}

export const LANGUAGE_INIT_SCRIPT = `(function () {
  var ar = false;
  try { ar = localStorage.getItem("${LANGUAGE_KEY}") === "ar"; } catch {}
  var root = document.documentElement;
  root.lang = ar ? "ar" : "en";
  root.dir = ar ? "rtl" : "ltr";
})();`;
