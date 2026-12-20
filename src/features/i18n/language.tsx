"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { Languages } from "lucide-react";
import { LANGUAGE_KEY, parseLocale, type Locale } from "./locale";
import { translateMessage } from "./messages";

const LanguageContext = createContext<Locale>("en");
const subscribers = new Set<() => void>();
let current: Locale = "en";

function apply(locale: Locale) {
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  if (current === locale) return;
  current = locale;
  subscribers.forEach((notify) => notify());
}

function sync(event?: StorageEvent) {
  if (event && event.key !== null && event.key !== LANGUAGE_KEY) return;
  try {
    if (event?.storageArea && event.storageArea !== window.localStorage) return;
    apply(parseLocale(window.localStorage.getItem(LANGUAGE_KEY)));
  } catch {
    apply(current);
  }
}

function subscribe(notify: () => void) {
  subscribers.add(notify);
  if (subscribers.size === 1) {
    window.addEventListener("storage", sync);
    sync();
  }
  return () => {
    subscribers.delete(notify);
    if (!subscribers.size) window.removeEventListener("storage", sync);
  };
}

function setLocale(locale: Locale) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LANGUAGE_KEY, locale);
  } catch {
    // Switching remains available in this tab with browser storage disabled.
  }
  apply(locale);
}

const serverLocale = (): Locale => "en";
const snapshot = () => current;

export function LanguageProvider({ children, locale }: { children: ReactNode; locale?: Locale }) {
  const saved = useSyncExternalStore(subscribe, snapshot, serverLocale);
  return <LanguageContext.Provider value={locale ?? saved}>{children}</LanguageContext.Provider>;
}

function language(locale: Locale) {
  const isArabic = locale === "ar";
  return {
    locale,
    isArabic,
    setLocale,
    t: (en: string, ar: string) => (isArabic ? ar : en),
    message: (text: string) => translateMessage(text, locale),
  };
}

const languages = { en: language("en"), ar: language("ar") };

export function useLanguage() {
  return languages[useContext(LanguageContext)];
}

export function T({ en, ar }: { en: string; ar: string }) {
  return useLanguage().t(en, ar);
}

export function LanguageToggle({
  compact = false,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  const { t, isArabic } = useLanguage();
  const next = isArabic ? "en" : "ar";
  const target = t("العربية", "English");
  const label = t("Switch to Arabic", "التبديل إلى الإنجليزية");
  return (
    <button
      type="button"
      aria-label={`${target} — ${label}`}
      title={label}
      onClick={() => setLocale(next)}
      className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 motion-reduce:transition-none md:min-h-9 md:min-w-9 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 dark:focus-visible:ring-teal-400 dark:focus-visible:ring-offset-slate-900 ${className}`}
    >
      <Languages className="size-4" aria-hidden="true" />
      <span lang={next} dir={isArabic ? "ltr" : "rtl"} className={compact ? "sr-only" : undefined}>
        {target}
      </span>
    </button>
  );
}
