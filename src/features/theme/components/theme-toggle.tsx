"use client";

import { useLanguage } from "@/features/i18n/language";
import { Monitor, Moon, Sun } from "lucide-react";
import { nextThemeMode, THEME_MODES } from "../theme";
import { useTheme } from "../theme-store";

const choices = {
  light: { label: "Light", ar: "فاتح", icon: Sun },
  dark: { label: "Dark", ar: "داكن", icon: Moon },
  system: { label: "System", ar: "النظام", icon: Monitor },
};

const focus = "focus-visible:relative focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-teal-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 motion-reduce:transition-none";

type ThemeControlProps = { className?: string };

export function ThemeSegmentedControl({ className = "" }: ThemeControlProps) {
  const { t } = useLanguage();
  const { mode, setTheme } = useTheme();
  return (
    <div
      role="group"
      aria-label={t("Theme preference", "تفضيلات المظهر")}
      className={`flex gap-1 rounded-lg border border-slate-300 bg-slate-100 p-1 dark:border-slate-600 dark:bg-slate-950 ${className}`}
    >
      {THEME_MODES.map((choice) => {
        const { label, ar, icon: Icon } = choices[choice];
        return (
          <button
            key={choice}
            type="button"
            aria-pressed={mode === choice}
            onClick={() => setTheme(choice)}
            className={`inline-flex min-h-[44px] md:min-h-8 min-w-[44px] grow cursor-pointer items-center justify-center gap-1 rounded-md px-1 text-xs font-medium transition-colors ${focus} ${
              mode === choice
                ? "bg-teal-700 text-white shadow-sm dark:bg-teal-400 dark:text-slate-950"
                : "text-slate-700 hover:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {t(label, ar)}
          </button>
        );
      })}
    </div>
  );
}

export function ThemeCycleButton({ className = "" }: ThemeControlProps) {
  const { t } = useLanguage();
  const { mode, cycleTheme } = useTheme();
  const { label, ar, icon: Icon } = choices[mode];
  const next = choices[nextThemeMode(mode)];
  const hint = t(
    `Theme is ${label}. Switch to ${next.label}`,
    `المظهر الحالي ${ar}. التبديل إلى ${next.ar}`
  );
  return (
    <button
      type="button"
      aria-label={hint}
      title={hint}
      onClick={cycleTheme}
      className={`inline-flex min-h-[44px] min-w-[44px] md:min-h-9 md:min-w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 ${focus} ${className}`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}
