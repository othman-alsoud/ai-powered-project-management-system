import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");
const layout = readFileSync("src/app/layout.tsx", "utf8");

it("binds dark utilities and native controls to the same root class", () => {
  expect(css).toMatch(/@import "tailwindcss";\s*@custom-variant dark \(&:where\(\.dark, \.dark \*\)\);/);
  expect(css).toMatch(/:root\s*\{[^}]*color-scheme:\s*light;/);
  expect(css).toMatch(/\.dark\s*\{[^}]*color-scheme:\s*dark;/);
});

it("keeps explicit light tokens on a dark OS", () => {
  expect(css).not.toMatch(/@media\s*\(\s*prefers-color-scheme:\s*dark\s*\)/);
});

it("initializes the theme in the head without request-specific data", () => {
  expect(layout).toMatch(/<html\s+[^>]*suppressHydrationWarning/);
  expect(layout).toMatch(/<head>\s*<script id="theme-init" dangerouslySetInnerHTML=\{\{\s*__html: THEME_INIT_SCRIPT\s*\}\}\s*\/>\s*<script id="language-init" dangerouslySetInnerHTML=\{\{\s*__html: LANGUAGE_INIT_SCRIPT\s*\}\}\s*\/>\s*<\/head>/);
  expect(layout).not.toMatch(/\b(?:cookies|headers)\s*\(/);
  expect(layout).toContain("<ThemeSync");
});
