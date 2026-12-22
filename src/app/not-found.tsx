import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { LanguageToggle, T } from "@/features/i18n/language";
import { ThemeCycleButton } from "@/features/theme/components/theme-toggle";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-2 sm:px-8 dark:border-slate-800 dark:bg-slate-900">
        <Logo />
        <LanguageToggle className="ms-auto" />
        <ThemeCycleButton />
      </header>
      <main id="main-content" className="mx-auto flex max-w-lg flex-1 flex-col items-center justify-center gap-4 px-5 py-12 text-center">
        <h1 id="not-found-heading" className="text-2xl font-semibold sm:text-3xl">
          <T en="Page not found" ar="الصفحة غير موجودة" />
        </h1>
        <p className="text-slate-600 dark:text-slate-300">
          <T en="Check the link or choose a workspace to continue." ar="تحقّق من الرابط أو اختر مساحة عمل للمتابعة." />
        </p>
        <Link href="/teams" className="inline-flex min-h-11 items-center rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 dark:bg-teal-400 dark:text-slate-950 dark:hover:bg-teal-300 dark:focus-visible:outline-teal-400">
          <T en="Back to workspaces" ar="العودة إلى مساحات العمل" />
        </Link>
      </main>
    </div>
  );
}
