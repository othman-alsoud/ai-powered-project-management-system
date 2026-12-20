"use client";

import { useLanguage } from "@/features/i18n/language";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import {
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";

type VerifyState =
  | { phase: "no-token" }
  | { phase: "verifying" }
  | { phase: "success" }
  | { phase: "error"; reason: "invalid" | "unexpected" };

function VerifyEmailContent() {
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [state, setState] = useState<VerifyState>(() =>
    token ? { phase: "verifying" } : { phase: "no-token" }
  );

  const hasExecutedRef = useRef(false);

  useEffect(() => {
    if (!token) return;
    if (hasExecutedRef.current) return;
    hasExecutedRef.current = true;

    async function verify() {
      try {
        const response = await authClient.verifyEmail({
          query: { token: token as string },
        });

        const { error } = response as {
          error?: { code?: string; message?: string } | null;
        };

        if (error) {
          setState({
            phase: "error",
            reason: "invalid",
          });
          return;
        }

        setState({ phase: "success" });
      } catch {
        setState({
          phase: "error",
          reason: "unexpected",
        });
      }
    }

    verify();
  }, [token]);

  return (
    <main
      id="main-content"
      className="flex w-full items-center justify-center py-6 sm:py-10"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 min-[375px]:p-8 sm:p-10 shadow-lg shadow-slate-900/5">
        <div className="absolute top-0 inset-x-0 h-1 bg-linear-to-r from-teal-500 via-teal-600 to-emerald-500 rounded-t-2xl" />

        {state.phase === "verifying" && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col items-center text-center"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 border border-teal-200 dark:border-teal-800 shadow-xs">
              <Loader2 className="h-7 w-7 animate-spin" strokeWidth={2.2} aria-hidden="true" />
            </div>
            <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {t("Verifying your email", "جارٍ التحقق من بريدك الإلكتروني")}
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {t("Please wait while we confirm your email credentials with the authorization server...", "يرجى الانتظار ريثما نتحقق من عنوان بريدك الإلكتروني…")}
            </p>
          </div>
        )}

        {state.phase === "success" && (
          <div
            role="status"
            aria-live="polite"
            className="text-center"
          >
            <div
              aria-hidden="true"
              className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 shadow-xs"
            >
              <CheckCircle2 className="h-7 w-7" strokeWidth={2.2} aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {t("Email verified!", "تم التحقق من بريدك الإلكتروني")}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {t("Your email address has been successfully verified. You can now access your team workspace.", "تم التحقق من عنوان بريدك الإلكتروني بنجاح. يمكنك الآن الوصول إلى مساحة عمل فريقك.")}
            </p>
            <Link
              href="/sign-in"
              className="mt-6 inline-flex min-h-11 md:min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-teal-700 hover:bg-teal-800 active:bg-teal-900 text-white font-medium shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-teal-400 focus-visible:ring-offset-2"
            >
              <span>{t("Continue to Sign In", "المتابعة إلى تسجيل الدخول")}</span>
              <ArrowRight className="rtl:rotate-180 h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        )}

        {(state.phase === "no-token" || state.phase === "error") && (
          <div
            role="alert"
            className="text-center"
          >
            <div
              aria-hidden="true"
              className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 shadow-xs"
            >
              <AlertTriangle className="h-7 w-7" strokeWidth={2.2} aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {t("Verification link invalid", "رابط التحقق غير صالح")}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {state.phase === "no-token"
                ? t("No verification token was provided in the link.", "لا يحتوي الرابط على رمز التحقق.")
                : state.reason === "invalid"
                  ? t("This verification link is invalid, has expired, or has already been used.", "رابط التحقق غير صالح أو منتهي الصلاحية أو سبق استخدامه.")
                  : t("An unexpected error occurred during verification. Please try again.", "حدث خطأ غير متوقع أثناء التحقق. حاول مرة أخرى.")}
            </p>
            <p className="mt-4 text-xs text-slate-600 dark:text-slate-400">
              {t("Need a new link? You can request one by attempting to sign in with your email.", "تحتاج إلى رابط جديد؟ حاول تسجيل الدخول ببريدك الإلكتروني لطلب رابط آخر.")}
            </p>
            <Link
              href="/sign-in"
              className="mt-6 inline-flex min-h-11 md:min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-700 dark:text-slate-200 font-medium shadow-2xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-teal-400 focus-visible:ring-offset-2"
            >
              <span>{t("Return to Sign In", "العودة إلى تسجيل الدخول")}</span>
              <ArrowRight className="rtl:rotate-180 h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}

export default function VerifyEmailPage() {
  const { t } = useLanguage();
  return (
    <Suspense
      fallback={
        <main
          id="main-content"
          className="flex w-full items-center justify-center py-16"
        >
          <div role="status" className="flex items-center justify-center">
            <div
              className="h-6 w-6 animate-spin rounded-full border-2 border-teal-700 border-t-transparent"
              aria-hidden="true"
            />
            <span className="sr-only">{t("Verifying email…", "جارٍ التحقق من البريد الإلكتروني…")}</span>
          </div>
        </main>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
