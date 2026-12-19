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

- [ ] In `src/features/i18n/__tests__` test unsupported values, SSR defaults, Arabic labels, RTL and error messages. Run `npx vitest run src/features/i18n` and verify failure.
- [ ] Add `src/features/i18n/language.tsx`, pure locale utilities and message lookup. Export `useLanguage()` returning `{locale, isArabic, t(en, ar), message(text), setLocale}`, `<T en="..." ar="..." />`, `<LanguageToggle compact />` and `<LanguageProvider>`. A controlled `locale="ar"` allows server rendering either locale in tests. Set direction before paint in `src/app/layout.tsx`. Handle localStorage failure and storage events. Add RTL typography in `src/app/globals.css`.
- [ ] Rerun the tests and verify English SSR without a wrapper.

### Task 2 — Public, authentication and account

- [ ] Start with Arabic SSR assertions for the landing page, account and auth shells. Verify the missing translations.
- [ ] Localize `src/app/page.tsx`, `src/app/(auth)`, `src/app/(dashboard)/account`, `src/features/auth/components` and the theme controls. Provide language switches in headers. Keep field values and callback URLs unchanged.
- [ ] Run the focused Vitest suites and check the mobile headers.

### Task 3 — Teams, dashboard and collaboration

- [ ] Add Arabic rendering cases to the teams and dashboard tests. Verify failure.
- [ ] Localize `src/features/teams`, dashboard, activity and notifications UI and their corresponding team pages. Include onboarding, navigation, role labels, timeline copy, dialogs, times and accessible names. Place switches in the rail, drawer, expanded sidebar and onboarding.
- [ ] Run the focused Vitest suites and check menu and drawer behavior.

### Task 4 — Projects, tasks and comments

- [ ] Test Arabic labels alongside unchanged enum values and user content. Verify failure.
- [ ] Localize project, task and comment components and their route pages. Cover forms, filters, board, list, dates, status, priority, feedback, dialogs and destructive confirmations. Keep action inputs stable.
- [ ] Run the feature suites and verify the Kanban keyboard flow.

### Task 5 — Assistant and shared feedback

- [ ] Test Arabic assistant controls and proposal cards with English user data. Verify failure.
- [ ] Localize `src/features/assistant/workspace-assistant.tsx` and shared UI copy. Preserve the assistant's response language per message. Map known validation and server errors at the presentation boundary.
- [ ] Run assistant, shared components and language tests.

### Task 6 — Browser verification

- [ ] Exercise public and mocked workspace surfaces in `tests/a11y`. Verify Arabic and English changes, reloads, tabs, form preservation, titles, labels, RTL, mobile overflow, contrast and theme independence.
- [ ] Run `npx vitest run`, `npm run lint`, `npm run build`, then `npx playwright test` and `npm run test:assistant:browser`. Verify the six static routes, unchanged Prisma schema and scoped Git status.
