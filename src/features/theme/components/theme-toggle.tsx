"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { nextThemeMode, THEME_MODES } from "../theme";
import { useTheme } from "../theme-store";

const choices = {
  light: { label: "Light", icon: Sun },
  dark: { label: "Dark", icon: Moon },
  system: { label: "System", icon: Monitor },
};

const focus = "focus-visible:relative focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-teal-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 motion-reduce:transition-none";

type ThemeControlProps = { className?: string };

export function ThemeSegmentedControl({ className = "" }: ThemeControlProps) {
  const { mode, setTheme } = useTheme();
  return (
    <div
      role="group"
      aria-label="Theme preference"
      className={`flex gap-1 rounded-lg border border-slate-300 bg-slate-100 p-1 dark:border-slate-600 dark:bg-slate-950 ${className}`}
    >
      {THEME_MODES.map((choice) => {
        const { label, icon: Icon } = choices[choice];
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
            {label}
          </button>
        );
      })}
    </div>
  );
}

export function ThemeCycleButton({ className = "" }: ThemeControlProps) {
  const { mode, cycleTheme } = useTheme();
  const { label, icon: Icon } = choices[mode];
  const hint = `Theme is ${label}. Switch to ${choices[nextThemeMode(mode)].label}`;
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
