import { runInNewContext } from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { nextThemeMode, parseThemeMode, resolveIsDark, THEME_INIT_SCRIPT, THEME_STORAGE_KEY } from "../theme";
import { useTheme } from "../theme-store";

it("recognizes only the three preferences and cycles in display order", () => {
  expect(THEME_STORAGE_KEY).toBe("polaris-theme");
  expect(["light", "dark", "system"].map(parseThemeMode)).toEqual(["light", "dark", "system"]);
  for (const raw of ["auto", "Dark", null, undefined, 0, {}]) expect(parseThemeMode(raw)).toBe("system");
  expect(nextThemeMode("system")).toBe("light");
  expect(nextThemeMode("light")).toBe("dark");
  expect(nextThemeMode("dark")).toBe("system");
});

it.each([
  ["light", true, false], ["dark", false, true], ["system", true, true], ["system", false, false],
] as const)("resolves %s with OS dark=%s", (mode, os, dark) => {
  expect(resolveIsDark(mode, os)).toBe(dark);
});

it.each([
  ["light", true, "light"], ["dark", false, "dark"], [null, true, "dark"],
  ["system", false, "light"], ["invalid", true, "dark"], ["blocked", true, "dark"],
] as const)("applies %s before paint with OS dark=%s", (preference, os, expected) => {
  const classes = new Set(["font", ...(expected === "light" ? ["dark"] : [])]);
  const root = {
    classList: { toggle(name: string, enabled: boolean) { if (enabled) classes.add(name); else classes.delete(name); } },
    style: { colorScheme: "" },
  };
  runInNewContext(THEME_INIT_SCRIPT, {
    document: { documentElement: root },
    localStorage: { getItem(key: string) {
      if (preference === "blocked") throw new Error("Storage disabled");
      return key === "polaris-theme" ? preference : null;
    }},
    matchMedia: (query: string) => ({ matches: query === "(prefers-color-scheme: dark)" && os }),
  });
  expect(classes.has("font")).toBe(true);
  expect(classes.has("dark")).toBe(expected === "dark");
  expect(root.style.colorScheme).toBe(expected);
});

it("has a deterministic server snapshot without browser APIs or a provider", () => {
  function Consumer() {
    const { mode, resolvedTheme, mounted } = useTheme();
    return [mode, resolvedTheme, mounted].join("/");
  }
  expect(renderToStaticMarkup(createElement(Consumer))).toBe("system/light/false");
});
