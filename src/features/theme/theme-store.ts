"use client";

import { useSyncExternalStore } from "react";
import {
  DARK_MEDIA_QUERY,
  THEME_STORAGE_KEY,
  nextThemeMode,
  parseThemeMode,
  resolveIsDark,
  type ThemeMode,
} from "./theme";

type ThemeSnapshot = {
  mode: ThemeMode;
  resolvedTheme: "light" | "dark";
  mounted: boolean;
};

const serverSnapshot: ThemeSnapshot = { mode: "system", resolvedTheme: "light", mounted: false };
let snapshot = serverSnapshot;
const listeners = new Set<() => void>();
let media: MediaQueryList | undefined;

function apply(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  const dark = resolveIsDark(mode, media?.matches ?? false);
  const resolvedTheme = dark ? "dark" : "light";
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.style.colorScheme = resolvedTheme;
  if (snapshot.mounted && snapshot.mode === mode && snapshot.resolvedTheme === resolvedTheme) return;
  snapshot = { mode, resolvedTheme, mounted: true };
  listeners.forEach((notify) => notify());
}

function onSystemChange() {
  if (snapshot.mode === "system") apply("system");
}

function onStorage(event: StorageEvent) {
  if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
  try {
    if (event.storageArea && event.storageArea !== window.localStorage) return;
    // Another tab's queued event can predate a local selection. Read the latest value.
    apply(parseThemeMode(window.localStorage.getItem(THEME_STORAGE_KEY)));
  } catch {
    // Access may have been revoked since subscription. Keep this tab's choice.
  }
}

function subscribe(notify: () => void) {
  if (typeof window === "undefined") return () => {};
  listeners.add(notify);
  if (listeners.size === 1) {
    media = window.matchMedia?.(DARK_MEDIA_QUERY);
    media?.addEventListener("change", onSystemChange);
    window.addEventListener("storage", onStorage);
    let mode = snapshot.mode;
    try {
      mode = parseThemeMode(window.localStorage.getItem(THEME_STORAGE_KEY));
    } catch {
      // Keep the in-memory preference when storage is disabled.
    }
    apply(mode);
  }
  return () => {
    listeners.delete(notify);
    if (!listeners.size) {
      window.removeEventListener("storage", onStorage);
      media?.removeEventListener("change", onSystemChange);
      media = undefined;
    }
  };
}

function setTheme(mode: ThemeMode) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // A blocked or full storage area should still allow switching in this tab.
  }
  apply(mode);
}

function cycleTheme() {
  setTheme(nextThemeMode(snapshot.mode));
}

export function useTheme() {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => serverSnapshot);
  return { ...state, setTheme, cycleTheme };
}

// Keep system and cross-tab changes live even on routes without a visible control.
export function ThemeSync() {
  useTheme();
  return null;
}
