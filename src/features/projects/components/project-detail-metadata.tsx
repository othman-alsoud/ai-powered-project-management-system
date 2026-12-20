"use client";

import type { ReactNode } from "react";
import { useLanguage } from "@/features/i18n/language";
import { formatUtcDateLabel } from "../date-utils";

export function ProjectDate({ date }: { date: Date | null }) {
  const { locale, t } = useLanguage();
  return formatUtcDateLabel(date, locale) ?? t("Not set", "غير محدد");
}

export function ProjectSections({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  return (
    <nav
      aria-label={t("Project sections", "أقسام المشروع")}
      className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800"
    >
      {children}
    </nav>
  );
}
