# Arabic and English interface implementation plan

> Use Superpowers subagent-driven development for independent UI areas and TDD for each task.

**Goal** — Let people use Polaris in Arabic or English, including forms, labels, accessible names, feedback and the workspace assistant.

**Architecture** — Keep existing routes, server-rendered pages and server authorization. A small React client boundary owns the language and updates the document language and direction. Persist only the selected language in browser storage. Translate product copy explicitly at render time and preserve user text. Use logical layout properties and bidirectional isolation for mixed content.

**Tech stack** — Next.js App Router, React, TypeScript, Tailwind CSS 4, native Intl, Vitest, Playwright and axe.

**Spec** — `docs/REQUIREMENTS.md` §9, `docs/DESIGN_GUIDELINES.md` §§18 and 20, `docs/DEVELOPMENT_ROADMAP.md` milestone 5.4.

## Global constraints

- Keep English as the initial language for compatibility. Use Arabic with `lang="ar"` and `dir="rtl"`, English with `lang="en"` and `dir="ltr"`. Prefer natural, concise Arabic. Use `polaris-language` independently of `polaris-theme`.
- Preserve routes, filters, IDs, form values, role checks, date-only values, static rendering and all existing tests. Never translate names, passwords, emails, titles entered by users, descriptions or chat messages. No external translation service or database writes.
- In each task write a failing test, observe failure, implement, rerun the focused tests and review the scoped diff. Commit each verified area.

## Review focus

Check blocked storage, switching while editing, Arabic mixed with Latin identifiers, narrow headers and drawers, live tab sync, both themes and keyboard focus. Preserve exact English contracts.

### Task 1 — Shared language state

- [x] In `src/features/i18n/__tests__` test unsupported values, SSR defaults, Arabic labels, RTL and error messages. Run `npx vitest run src/features/i18n` and verify failure.
- [x] Add `src/features/i18n/language.tsx`, pure locale utilities and message lookup. Export `useLanguage()` returning `{locale, isArabic, t(en, ar), message(text), setLocale}`, `<T en="..." ar="..." />`, `<LanguageToggle compact />` and `<LanguageProvider>`. A controlled `locale="ar"` allows server rendering either locale in tests. Set direction before paint in `src/app/layout.tsx`. Handle localStorage failure and storage events. Add RTL typography in `src/app/globals.css`.
- [x] Rerun the tests and verify English SSR without a wrapper.

### Task 2 — Public, authentication and account

- [x] Start with Arabic SSR assertions for the landing page, account and auth shells. Verify the missing translations.
- [x] Localize `src/app/page.tsx`, `src/app/(auth)`, `src/app/(dashboard)/account`, `src/features/auth/components` and the theme controls. Provide language switches in headers. Keep field values and callback URLs unchanged.
- [x] Run the focused Vitest suites and check the mobile headers.

### Task 3 — Teams, dashboard and collaboration

- [x] Add Arabic rendering cases to the teams and dashboard tests. Verify failure.
- [x] Localize `src/features/teams`, dashboard, activity and notifications UI and their corresponding team pages. Include onboarding, navigation, role labels, timeline copy, dialogs, times and accessible names. Place switches in the rail, drawer, expanded sidebar and onboarding.
- [x] Run the focused Vitest suites and check menu and drawer behavior.

### Task 4 — Projects, tasks and comments

- [x] Test Arabic labels alongside unchanged enum values and user content. Verify failure.
- [x] Localize project, task and comment components and their route pages. Cover forms, filters, board, list, dates, status, priority, feedback, dialogs and destructive confirmations. Keep action inputs stable.
- [x] Run the feature suites and verify the Kanban keyboard flow.

### Task 5 — Assistant and shared feedback

- [x] Test Arabic assistant controls and proposal cards with English user data. Verify failure.
- [x] Localize `src/features/assistant/workspace-assistant.tsx` and shared UI copy. Preserve the assistant's response language per message. Map known validation and server errors at the presentation boundary.
- [x] Run assistant, shared components and language tests.

### Task 6 — Browser verification

- [x] Exercise public and mocked workspace surfaces in `tests/a11y`. Verify Arabic and English changes, reloads, tabs, form preservation, titles, labels, RTL, mobile overflow, contrast and theme independence.
- [x] Run `npx vitest run`, `npm run lint`, `npm run build`, then `npx playwright test` and `npm run test:assistant:browser`. Verify the six static routes, unchanged Prisma schema and scoped Git status.

## Verification record

All six tasks were verified on the implementation branch. The public pages use English as the static fallback. The browser applies the saved direction before paint and renders translated copy after hydration. The language selection stays on this browser. The site preserves user content, and the assistant answers in the language of each prompt.

- Vitest passed 647 tests across 69 files. ESLint exited successfully.
- The production build kept `/`, `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password` and `/verify-email` static.
- Playwright passed 118 tests in Chrome, including narrow Arabic layouts, both color schemes, keyboard navigation, in-place language changes, stored and blocked preferences, tab synchronization and the localized missing-page view. The tested axe scans reported zero WCAG 2.1 A/AA violations.
- The assistant browser test passed with mocked actions, including mixed text directions and an editable draft that survived a language change.
- Workspace checks used fixtures. No production records, database schema or environment configuration were changed.
