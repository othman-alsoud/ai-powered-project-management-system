import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { LanguageProvider } from "@/features/i18n/language";
import NotFound from "../not-found";

it.each([
  ["ar", "الصفحة غير موجودة", "العودة إلى مساحات العمل", "English"],
  ["en", "Page not found", "Back to workspaces", "العربية"],
] as const)("provides a safe way back from missing routes in %s", (locale, title, back, switchTo) => {
  const page = renderToStaticMarkup(<LanguageProvider locale={locale}><NotFound /></LanguageProvider>);
  expect(page).toContain('id="main-content"');
  expect(page).toContain(title);
  expect(page).toContain('href="/teams"');
  expect(page).toContain(back);
  expect(page).toContain(switchTo);
});
