import { Suspense } from "react";
import { LANGUAGE_INIT_SCRIPT } from "@/features/i18n/locale";
import { LanguageProvider, T } from "@/features/i18n/language";
import { LocalizedTitle } from "@/features/i18n/localized-title";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { THEME_INIT_SCRIPT } from "@/features/theme/theme";
import { ThemeSync } from "@/features/theme/theme-store";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    template: "%s | Polaris",
    default: "Polaris — Precision AI Project Management",
  },
  description:
    "A calm, high-density project workspace combining Swiss precision structure with Nordic ergonomic design for ambitious engineering teams.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      dir="ltr"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script id="theme-init" dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script id="language-init" dangerouslySetInnerHTML={{ __html: LANGUAGE_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-[--color-bg-canvas] text-[--color-text-primary] selection:bg-[--color-accent-primary]/20 selection:text-[--color-accent-primary]">
        <LanguageProvider>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:start-4 focus:z-[100] focus:rounded-lg focus:bg-teal-700 focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-teal-700"
          >
            <T en="Skip to main content" ar="تخطَّ إلى المحتوى الرئيسي" />
          </a>
          <ThemeSync />
          <Suspense fallback={null}>
            <LocalizedTitle />
          </Suspense>
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
