"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useLanguage } from "./language";

const titles: Record<string, [string, string]> = {
  "/sign-in": ["Sign in", "تسجيل الدخول"],
  "/sign-up": ["Create an account", "إنشاء حساب"],
  "/reset-password": ["Reset password", "تعيين كلمة مرور جديدة"],
  "/forgot-password": ["Forgot password", "استعادة كلمة المرور"],
  "/verify-email": ["Verify email", "تأكيد البريد الإلكتروني"],
  "/account": ["Account settings", "إعدادات الحساب"],
  "/teams": ["Workspaces", "مساحات العمل"],
  projects: ["Projects", "المشاريع"],
  tasks: ["Tasks", "المهام"],
  settings: ["Team settings", "إعدادات الفريق"],
  activity: ["Activity", "النشاط"],
};

export function LocalizedTitle() {
  const path = usePathname();
  const { t } = useLanguage();
  useEffect(() => {
    const section = path.split("/")[3];
    const title = titles[path] ?? (path.startsWith("/teams/") && Object.hasOwn(titles, section)
      ? titles[section]
      : undefined);
    const missing = document.getElementById("not-found-heading");
    if (missing) {
      document.title = `${missing.textContent} | Polaris`;
    } else if (path === "/") {
      document.title = t(
        "Polaris — Precision AI Project Management",
        "بولاريس — إدارة المشاريع بالذكاء الاصطناعي",
      );
    } else if (path.startsWith("/teams/") || title) {
      const label = title ? t(...title) : t("Dashboard", "لوحة التحكم");
      document.title = `${label} | Polaris`;
    }
  }, [path, t]);
  return null;
}
