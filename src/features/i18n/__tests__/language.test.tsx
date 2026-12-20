import { Button } from "@/components/ui/button";
import { runInNewContext } from "node:vm";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { LanguageProvider, LanguageToggle, T, useLanguage } from "../language";
import { LANGUAGE_INIT_SCRIPT, LANGUAGE_KEY, parseLocale } from "../locale";

it("uses English for missing or corrupt preferences", () => {
  expect(LANGUAGE_KEY).toBe("polaris-language");
  expect(parseLocale("ar")).toBe("ar");
  for (const stored of [null, "en", "other", undefined, 123]) expect(parseLocale(stored)).toBe("en");
});

it.each([
  ["ar", "ar", "rtl"],
  ["en", "en", "ltr"],
  ["blocked", "en", "ltr"],
  ["unknown", "en", "ltr"],
])("selects document direction before hydration for %s", (value, lang, dir) => {
  const root = { lang: "", dir: "" };
  runInNewContext(LANGUAGE_INIT_SCRIPT, {
    localStorage: {
      getItem(key: string) {
        if (value === "blocked") throw new Error("Blocked");
        return key === "polaris-language" ? value : null;
      },
    },
    document: { documentElement: root },
  });
  expect(root).toEqual({ lang, dir });
});

it("provides a safe default and a keyboard-accessible switch showing the other language", () => {
  const html = renderToStaticMarkup(
    <>
      <T en="Tasks" ar="المهام" />
      <LanguageToggle />
    </>,
  );
  expect(html).toContain("Tasks");
  expect(html).toContain("العربية");
  expect(html).toContain('type="button"');
  expect(html).toContain('lang="ar"');
  expect(html).toContain('aria-label="العربية — Switch to Arabic"');
});

it("localizes interface text without changing user content", () => {
  function Sample() {
    const { locale, isArabic, t } = useLanguage();
    return (
      <div lang={locale} dir={isArabic ? "rtl" : "ltr"}>
        {t("Tasks", "المهام")}
        <bdi>Tasks</bdi>
        <LanguageToggle />
      </div>
    );
  }
  const html = renderToStaticMarkup(
    <LanguageProvider locale="ar">
      <Sample />
    </LanguageProvider>,
  );
  expect(html).toContain('lang="ar" dir="rtl"');
  expect(html).toContain("المهام<bdi>Tasks</bdi>");
  expect(html).toContain("English");
  expect(html).toContain('aria-label="English — التبديل إلى الإنجليزية"');
});

it("localizes fallback progress text on busy buttons", () => {
  const html = renderToStaticMarkup(
    <LanguageProvider locale="ar"><Button isLoading><span>Save</span></Button></LanguageProvider>,
  );
  expect(html).toContain("جارٍ التحميل");
  expect(html).not.toContain("Loading...");
});
