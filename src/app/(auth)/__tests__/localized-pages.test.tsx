import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/features/i18n/language";
import Home from "@/app/page";
import AuthLayout from "../layout";
import SignInPage from "../sign-in/page";
import SignUpPage from "../sign-up/page";
import ForgotPasswordPage from "../forgot-password/page";
import ResetPasswordPage from "../reset-password/page";
import VerifyEmailPage from "../verify-email/page";

const params = new URLSearchParams();
vi.mock("next/navigation", () => ({ useSearchParams: () => params }));

function arabic(page: React.ReactNode) {
  return renderToStaticMarkup(<LanguageProvider locale="ar">{page}</LanguageProvider>);
}

describe("Arabic public pages", () => {
  it("translates navigation, the example dashboard and the theme action while preserving routes and identifiers", () => {
    const home = arabic(<Home />);
    expect(home).toContain("التنقل الرئيسي");
    expect(home).toContain("تسجيل الدخول");
    expect(home).toContain("المشاريع النشطة");
    expect(home).toContain("TASK-102");
    expect(home).toContain('href="/sign-up"');
    expect(home).not.toContain("Core Platform Team");
    for (const page of [home, arabic(<AuthLayout>Form</AuthLayout>)]) {
      const header = page.split("</header>")[0];
      expect(header).toContain('aria-label="English — التبديل إلى الإنجليزية"');
      expect(header).toMatch(/aria-label="[^"]*النظام[^"]*فاتح[^"]*"/);
    }
  });

  it.each([
    [SignInPage, "نموذج تسجيل الدخول", "إظهار كلمة المرور", "password"],
    [SignUpPage, "نموذج إنشاء حساب", "الاسم الكامل", "name"],
    [ForgotPasswordPage, "نموذج استعادة كلمة المرور", "إرسال رابط الاستعادة", "email"],
  ] as const)("localizes %s without renaming form fields", (Page, form, label, field) => {
    const html = arabic(<Page />);
    expect(html).toContain(`aria-label="${form}"`);
    expect(html).toContain(label);
    expect(html).toContain(`name="${field}"`);
    expect(html).toMatch(/<input[^>]*type="email"[^>]*dir="ltr"/);
  });

  it("explains invalid recovery and verification links in Arabic", () => {
    expect(arabic(<ResetPasswordPage />)).toContain("رابط إعادة تعيين كلمة المرور غير صالح");
    expect(arabic(<VerifyEmailPage />)).toContain("رابط التحقق غير صالح");
  });

  it("keeps password entry left-to-right when the surrounding interface is Arabic", () => {
    for (const page of [<SignInPage key="in" />, <SignUpPage key="up" />]) {
      expect(arabic(page)).toMatch(/<input[^>]*type="password"[^>]*dir="ltr"/);
    }
  });

  it("renders the reset form and verification progress for links with tokens", () => {
    params.set("token", "test-token");
    try {
      const html = arabic(<ResetPasswordPage />);
      expect(html).toContain('aria-label="نموذج إعادة تعيين كلمة المرور"');
      expect(html).toContain('aria-label="إظهار كلمة المرور الجديدة"');
      expect(html).toContain('name="confirmPassword"');
      expect(html.match(/<input[^>]*type="password"[^>]*dir="ltr"/g)).toHaveLength(2);
      expect(arabic(<VerifyEmailPage />)).toContain("جارٍ التحقق من بريدك الإلكتروني");
    } finally {
      params.delete("token");
    }
  });
});
