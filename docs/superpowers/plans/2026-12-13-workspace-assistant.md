# Workspace AI Assistant (Google AI Studio / Gemini) Implementation Plan

> **For agentic workers (Codex / Superpowers):** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` (or `superpowers:subagent-driven-development`) to implement this plan task-by-task **only after explicit user approval** of the `docs/` scope update and baseline choice below. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a workspace-scoped AI assistant powered by Google AI Studio (`GEMINI_API_KEY`, default `gemini-3.1-flash-lite`) that answers strictly within the active team's projects/tasks, supports bilingual Arabic/English interaction, drafts rich task creation and status-change proposals with human confirmation, and enforces full RBAC, tenant isolation, and WCAG 2.1 AA accessibility.

**Architecture:** Use a zero-extra-AI-SDK Next.js Server Action pipeline (`src/features/assistant/`) calling Google AI Studio's OpenAI-compatible Chat Completions endpoint (`https://generativelanguage.googleapis.com/v1beta/openai/chat/completions`) via native `fetch` with strict `Zod` tool validation, direct Prisma queries (no Vector RAG), non-PII context hydration, and a `ModalDialog`-compatible accessible chat widget mounted in `TeamWorkspaceLayout`. All task creations and status mutations execute exclusively through existing `createTaskAction` and `updateTaskStatusAction` after explicit user confirmation.

**Tech Stack:** Next.js `16.4.6` (App Router), React `19.3.0`, TypeScript `^5`, Zod `^4.6.7`, Prisma `^7.10.1` (`@prisma/adapter-pg`), Better Auth `^1.7.25`, Tailwind CSS `4.3.3`, Vitest `3.2.7`, Playwright `1.65.1`.

**Authoritative Specs & Context:**
- [PROJECT_OVERVIEW.md](../../PROJECT_OVERVIEW.md)
- [REQUIREMENTS.md](../../REQUIREMENTS.md)
- [BUSINESS_RULES.md](../../BUSINESS_RULES.md)
- [ARCHITECTURE.md](../../ARCHITECTURE.md)
- [DESIGN_GUIDELINES.md](../../DESIGN_GUIDELINES.md)
- [DEVELOPMENT_ROADMAP.md](../../DEVELOPMENT_ROADMAP.md)
- [AGENTS.md](../../../AGENTS.md)

---

## Current Repository Baseline Note (Read First!)

Commit `9aa1420` (`Checkpoint application before workspace assistant implementation`) is the latest commit, and the working tree currently contains an **uncommitted prototype**:
- `.env.example` (modified with `OPENAI_*`, `GROQ_*`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.1-flash-lite`)
- `src/app/(dashboard)/teams/[teamId]/layout.tsx` (mounts `<WorkspaceAssistant />`)
- `src/app/(dashboard)/teams/[teamId]/__tests__/dashboard-page.test.ts` (mocks `@/features/assistant/actions`)
- `src/features/tasks/components/task-form-dialog.tsx` (unused `defaultTitle` prop)
- `src/features/assistant/` (`actions.ts`, `intent.ts`, `workspace-assistant.tsx`, `actions.test.ts`, `intent.test.ts`, `workspace-assistant.test.tsx`)

Before modifying code, confirm with the user whether to:
1. **Upgrade in place** on top of the current uncommitted prototype (recommended — preserves existing tests and `.env.example` wiring while closing all gaps below), **OR**
2. **Reset to `9aa1420`** (`git checkout -- .` and remove untracked `src/features/assistant/`) and build cleanly from Task 1.

Known gaps in the uncommitted prototype that this plan fixes:
- `askAssistant` calls RSC-only `requireTeamMember(teamId)` (which invokes `redirect()`/`notFound()`) and skips `isValidUuid(teamId)` validation before hitting Prisma.
- `instructions` forces `"Reply in English."` and lacks explicit off-topic / non-workspace refusal guardrails.
- `prepare_task` only extracts `title` and `project`, omitting `description`, `priority`, `dueDate`, and `assignedToId` (and the UI draft card cannot edit those fields).
- Query tools lack overdue/priority/status filtering and workspace summary capability.
- `WorkspaceAssistant` lacks focus trapping (`trapFocusOnKeyDown`), uses `focus-visible:outline-teal-600` (fails WCAG 1.4.11 `3:1` contrast per Milestone 4.2), and uses `rounded-2xl` / `shadow-xl` contrary to `DESIGN_GUIDELINES.md §1`.
- `docs/` still states end-user AI is excluded from MVP (`AGENTS.md` Rule 2 requires explicit doc alignment).

---

## Global Constraints

- **Tenant Isolation (`BR-SCOPE-01`, `NFR-SEC-01`, `BR-CTX-01`):** Validate `isValidUuid(teamId)` before querying. Verify session via `getActionUser()` and active team membership via `getTeamById(teamId, user.id)`. Never trust `user.lastActiveTeamId` or model-supplied `teamId`/`userId` arguments. Every Prisma query filters `teamId`, `deletedAt: null`, `team: { deletedAt: null }`, and (for tasks) `project: { deletedAt: null }`.
- **RBAC (`BUSINESS_RULES.md §2`, `REQ-TASK-04`):** Only `OWNER` and `MANAGER` receive `prepare_task` in tool definitions and can create tasks or change any team task's status. `MEMBER` can query team tasks/projects and change status ONLY on tasks where `assignedToId === user.id`.
- **Strict Workspace Scope & No RAG:** No vector database or embeddings. All workspace facts come exclusively from live Prisma queries. System prompt must instruct the model to refuse non-workspace / general-knowledge questions concisely in the user's language and never claim a mutation occurred before user confirmation.
- **No PII to External LLM:** Never send user email addresses or raw secrets to Google AI Studio (send only display names, role, team name, project names, and UTC date).
- **Server-Only Secrets:** `GEMINI_API_KEY` and `GEMINI_MODEL` are read strictly on the server; never expose them in client bundles or `NEXT_PUBLIC_*` env vars.
- **Reuse Domain Actions:** Task creation executes strictly through `createTaskAction(teamId, input)` in `src/features/tasks/actions.ts`; status updates execute strictly through `updateTaskStatusAction(teamId, input)`.
- **Design & Accessibility (`DESIGN_GUIDELINES.md`, Milestone 4.2):** `rounded-lg` (`6px–8px`), `1px` borders, `teal-700`/`teal-400` contrast-safe rings/buttons (never `teal-600` on white or white text on `teal-600`), `motion-reduce:transition-none`, `min-h-11 min-w-11` (`44px`) touch targets, `Escape` close, focus trap via `getFocusableElements`/`trapFocusOnKeyDown` from `src/components/ui/modal-dialog.tsx`, and focus restoration to launcher button.
- **Strict TDD (`AGENTS.md` Rule 5):** Write the failing test first, run `npx vitest run <file>` to observe failure, implement minimal passing code, re-run `npx vitest run <file>`, then commit.

---

## Review Focus

1. **Invalid `teamId`, Unauthenticated Caller, or Removed Member in Server Action:** `askAssistant("not-a-uuid", ...)` or unauthenticated/non-member calls must return a safe `{ type: "message" }` response without throwing Prisma UUID syntax errors, calling `redirect()`/`notFound()`, or invoking `fetch`. -> *Pinned in Task 4 (`actions.test.ts`).*
2. **Out-of-Scope Prompt & Model Argument Injection:** Off-topic requests (e.g., general coding/trivia) are refused via scope guardrails without calling tools; unexpected tools (`delete_task`) or extra keys (`teamId`, `assignedToId`) in model JSON are rejected by `z.strictObject` in `intent.ts`. -> *Pinned in Task 3 (`intent.test.ts`).*
3. **Ambiguous Project / Member Names & Invalid `dueDate`:** If `prepare_task` matches 0 or 2+ active projects/members (or receives an invalid date), return `projectId: ""` / `assignedToId: null` / `dueDate: ""` rather than guessing, letting the confirmation UI require an explicit choice before calling `createTaskAction`. -> *Pinned in Task 4 (`actions.test.ts`).*
4. **Google AI Studio Free-Tier Failures (`429`, `401/403`, `5xx`, Timeout, Bad JSON):** Return localized/clear safe messages (e.g., rate-limit retry notice on `429`), never leaking `GEMINI_API_KEY`, upstream payloads, or stack traces. -> *Pinned in Task 2 (`provider.test.ts`) & Task 4 (`actions.test.ts`).*
5. **Keyboard Focus Trap & Role Gating in Assistant Dialog:** Opening moves focus inside dialog, `Tab`/`Shift+Tab` wraps inside via `trapFocusOnKeyDown`, `Escape` closes and restores focus to launcher, and `MEMBER` never sees task creation fields even if an answer is mocked. -> *Pinned in Task 5 (`workspace-assistant.test.tsx`).*

---

## Target File Structure

| File | Action | Responsibility |
| :--- | :--- | :--- |
| `docs/PROJECT_OVERVIEW.md`, `docs/REQUIREMENTS.md`, `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT_ROADMAP.md` | Modify | Authorize post-MVP Phase 5 Workspace AI Assistant scope, requirements (`REQ-AI-01..04`), and `src/features/assistant/` module boundary |
| `.env.example` | Verify / Keep | Document server-only `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.1-flash-lite`, plus optional `GROQ_*` / `OPENAI_*` |
| `src/features/assistant/provider.ts` | Create | Provider resolution (`GEMINI_API_KEY` precedence -> Google AI Studio OpenAI-compat endpoint) + `fetch` wrapper + response parsing |
| `src/features/assistant/intent.ts` | Create / Refactor | Tool JSON schemas + strict Zod argument validation (`parseAssistantToolCall`) |
| `src/features/assistant/prompts.ts` | Create | Workspace-only system prompt builder (`buildSystemInstructions`) supporting Arabic/English & no-PII grounding |
| `src/features/assistant/actions.ts` | Create / Refactor | `askAssistant` Server Action: action-safe auth/tenant checks, non-PII context hydration, read tool execution, draft resolution |
| `src/features/assistant/workspace-assistant.tsx` | Create / Refactor | Accessible chat dialog (`trapFocusOnKeyDown`, `DESIGN_GUIDELINES.md` tokens, editable task draft card, status confirmation card) |
| `src/app/(dashboard)/teams/[teamId]/layout.tsx` | Modify | Pass `{ projects, members }` (for `OWNER`/`MANAGER`) or `null` (for `MEMBER`) to `<WorkspaceAssistant />` |
| `src/features/tasks/components/task-form-dialog.tsx` | Modify (Cleanup) | Remove unused `defaultTitle` diff if unused, or keep only if explicitly wired |
| `src/features/assistant/__tests__/*.test.{ts,tsx}` | Create / Consolidate | Move/replace prototype root tests (`actions.test.ts`, `intent.test.ts`, `workspace-assistant.test.tsx`) into `__tests__/` to match `src/features/*/__tests__/` convention |

---

### Task 1: Documentation Alignment & Environment Template (`AGENTS.md` Gate)

**Files:**
- Modify: `docs/PROJECT_OVERVIEW.md`
- Modify: `docs/REQUIREMENTS.md`
- Modify: `docs/ARCHITECTURE.md`
- Modify: `docs/DEVELOPMENT_ROADMAP.md`
- Verify: `.env.example`

**Interfaces:**
- Produces documented requirements `REQ-AI-01` (Workspace Scope & Guardrails), `REQ-AI-02` (RBAC Parity), `REQ-AI-03` (Human Confirmation Before Mutation), `REQ-AI-04` (Google AI Studio Server-Only Integration).

- [ ] **Step 1: Confirm baseline with user (`upgrade in place` vs `reset to 9aa1420`)**
  Run `git status -s` and confirm whether to keep existing uncommitted diffs or reset first.

- [ ] **Step 2: Update `docs/PROJECT_OVERVIEW.md` and `docs/DEVELOPMENT_ROADMAP.md`**
  - In `docs/PROJECT_OVERVIEW.md`, keep MVP exclusions intact for historical Phase 1–4, and add a **Phase 5 (Post-MVP Extension): Workspace AI Assistant** note authorizing the assistant with Google AI Studio.
  - In `docs/DEVELOPMENT_ROADMAP.md`, add **Phase 5 — Milestone 5.1: Workspace AI Assistant** (`Active / Approved Extension`).

- [ ] **Step 3: Update `docs/REQUIREMENTS.md` and `docs/ARCHITECTURE.md`**
  - Add Section `8A` (`REQ-AI-01`..`REQ-AI-04`) to `docs/REQUIREMENTS.md` specifying strict team scope, non-PII LLM payload policy, RBAC parity, and confirmation before task creation/status update.
  - Add `src/features/assistant/` to the directory tree in `docs/ARCHITECTURE.md` §2 and note that it runs via Server Actions (`askAssistant`) reusing `src/features/tasks/actions.ts`.

- [ ] **Step 4: Verify `.env.example` includes Google AI Studio keys**
  Ensure `.env.example` contains:
  ```env
  GEMINI_API_KEY=
  GEMINI_MODEL=gemini-3.1-flash-lite
  ```
  (with optional `GROQ_API_KEY` / `OPENAI_API_KEY` comments).

- [ ] **Step 5: Verify & Commit**
  Run: `git diff docs/ .env.example`
  Expected: Clean documentation alignment with zero secret values.
  ```bash
  git add docs/ .env.example
  git commit -m "docs: approve phase 5 workspace assistant scope and gemini env template"
  ```

---

### Task 2: Google AI Studio Provider Client (`src/features/assistant/provider.ts`)

**Files:**
- Create: `src/features/assistant/provider.ts`
- Test: `src/features/assistant/__tests__/provider.test.ts`

**Interfaces:**
- Consumes: `process.env.GEMINI_API_KEY`, `process.env.GEMINI_MODEL`, optional `GROQ_*` / `OPENAI_*`.
- Produces:
  - `export type AssistantProviderConfig = { kind: "gemini" | "groq" | "openai"; apiKey: string; model: string; endpoint: string }`
  - `export type AssistantToolSpec = { name: string; description: string; properties: Record<string, unknown>; required: string[] }`
  - `export type ProviderOutput = { ok: true; kind: "tool_call"; name: string; argumentsJson: string } | { ok: true; kind: "text"; text: string } | { ok: false; errorCode: "UNCONFIGURED" | "RATE_LIMIT" | "UNAVAILABLE" }`
  - `export function resolveAssistantProvider(): AssistantProviderConfig | null`
  - `export async function callAssistantProvider(params: { config: AssistantProviderConfig; instructions: string; messages: Array<{ role: "user" | "assistant"; content: string }>; tools: AssistantToolSpec[] }): Promise<ProviderOutput>`

- [ ] **Step 1: Write failing tests in `src/features/assistant/__tests__/provider.test.ts`**
  Assert:
  1. `resolveAssistantProvider()` selects `"gemini"` with default model `"gemini-3.1-flash-lite"` and endpoint `"https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"` when `GEMINI_API_KEY` is set even if `GROQ_API_KEY` and `OPENAI_API_KEY` are also set.
  2. `resolveAssistantProvider()` respects a custom `GEMINI_MODEL` env override and returns `null` when no key/model is configured.
  3. `callAssistantProvider(...)` sends `Authorization: Bearer google-test-key`, `messages: [{ role: "system", content: instructions }, ...]`, and OpenAI-format `tools` (`type: "function"`) including `parameters: { type: "object", properties: {}, required: [] }` even for zero-arg tools.
  4. `callAssistantProvider(...)` parses `choices[0].message.tool_calls[0].function` into `{ ok: true, kind: "tool_call", name, argumentsJson }` and plain `choices[0].message.content` into `{ ok: true, kind: "text", text }`.
  5. HTTP `429` returns `{ ok: false, errorCode: "RATE_LIMIT" }`; `500` or rejected `fetch` returns `{ ok: false, errorCode: "UNAVAILABLE" }`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/features/assistant/__tests__/provider.test.ts`
  Expected: FAIL (`Cannot find module '../provider'`).

- [ ] **Step 3: Implement `src/features/assistant/provider.ts`**
  Keep `fetch` wrapped with `signal: AbortSignal.timeout(20000)` and `cache: "no-store"`. Support Gemini Chat Completions format cleanly (plus Groq/OpenAI Responses API format if fallback keys are present). Never log or rethrow `apiKey`.

- [ ] **Step 4: Run tests to verify pass**
  Run: `npx vitest run src/features/assistant/__tests__/provider.test.ts`
  Expected: PASS (5+ tests).

- [ ] **Step 5: Commit**
  ```bash
  git add src/features/assistant/provider.ts src/features/assistant/__tests__/provider.test.ts
  git commit -m "feat(assistant): add Google AI Studio provider client and tests"
  ```

---

### Task 3: Tool Schemas, Strict Intent Validation & Scope Guardrail Prompts

**Files:**
- Create (or replace prototype): `src/features/assistant/intent.ts`
- Create: `src/features/assistant/prompts.ts`
- Test: `src/features/assistant/__tests__/intent.test.ts`

**Interfaces:**
- Consumes: `TASK_STATUS_VALUES`, `TASK_PRIORITY_VALUES`, `TASK_DUE_FILTER_VALUES`, `TASK_TITLE_MAX_LENGTH`, `TASK_DESCRIPTION_MAX_LENGTH` from `@/features/tasks/validation`, `AssistantToolSpec` from `./provider`, `TeamRole` from `@/generated/prisma/client`.
- Produces:
  - `export type AssistantIntent = ...` (discriminated union for `my_tasks`, `list_tasks`, `project_status`, `workspace_summary`, `change_task_status`, `prepare_task`)
  - `export function getAssistantToolsForRole(role: TeamRole): AssistantToolSpec[]`
  - `export function parseAssistantToolCall(toolName: string, rawArgs: string): AssistantIntent`
  - `export function buildSystemInstructions(ctx: { userName: string | null; teamName: string; role: TeamRole; todayUtc: string; projectNames: string[]; memberNames: string[] }): string`

- [ ] **Step 1: Write failing tests in `src/features/assistant/__tests__/intent.test.ts`**
  Assert:
  1. `getAssistantToolsForRole("MEMBER")` omits `prepare_task` and includes `my_tasks`, `list_tasks`, `project_status`, `workspace_summary`, `change_task_status`.
  2. `getAssistantToolsForRole("MANAGER")` and `"OWNER"` include `prepare_task`.
  3. `parseAssistantToolCall("prepare_task", JSON.stringify({ title: "Fix checkout", project: "Store", description: "Check Stripe webhook", priority: "HIGH", dueDate: "2026-12-20", assignee: "Ahmad" }))` succeeds and normalizes optional/nullable fields.
  4. `parseAssistantToolCall` rejects unknown tools (`"delete_task"`), blank titles/names, invalid `dueDate` (`"next friday"` or `"2026-99-99"`), invalid `priority`, and injected keys (`{ name: "Login", teamId: "foreign" }` or `{ title: "X", assignedToId: "uuid" }`) via `z.strictObject`.
  5. `buildSystemInstructions(...)` includes strict workspace-only scope enforcement (refuse off-topic questions), bilingual reply instruction ("match the user's language: Arabic or English"), today's `todayUtc`, available `projectNames` / `memberNames` (no emails!), and never claim actions succeeded prior to user confirmation.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/features/assistant/__tests__/intent.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/features/assistant/intent.ts` and `src/features/assistant/prompts.ts`**
  - Use `z.strictObject` for every tool schema.
  - Validate `dueDate` strictly with `/^\d{4}-\d{2}-\d{2}$/` and `parseUtcDateInput` from `@/features/projects/date-utils` (or return `null` when empty string / omitted).
  - Keep `buildSystemInstructions` concise and clear so Gemini `gemini-3.1-flash-lite` adheres reliably without burning context tokens.

- [ ] **Step 4: Run tests to verify pass**
  Run: `npx vitest run src/features/assistant/__tests__/intent.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/features/assistant/intent.ts src/features/assistant/prompts.ts src/features/assistant/__tests__/intent.test.ts
  git commit -m "feat(assistant): add strict tool schemas and scope-guarded prompts"
  ```

---

### Task 4: Action-Safe Auth, Non-PII Context & `askAssistant` Server Action

**Files:**
- Create (or replace prototype): `src/features/assistant/actions.ts`
- Test: `src/features/assistant/__tests__/actions.test.ts`

**Interfaces:**
- Consumes: `getActionUser` (`@/features/auth/server`), `getTeamById` (`@/features/teams/server`), `isValidUuid`, `getUtcDueDateBoundaries`, `isTaskOverdue`, `TaskPriorityValue`, `TaskStatusValue` (`@/features/tasks/validation`), `resolveAssistantProvider` & `callAssistantProvider` (`./provider`), `getAssistantToolsForRole` & `parseAssistantToolCall` (`./intent`), `buildSystemInstructions` (`./prompts`), `prisma` (`@/lib/prisma`).
- Produces:
  - `export type ChatTurn = { role: "user" | "assistant"; content: string }`
  - `export type AssistantDraftPayload = { title: string; projectId: string; description: string; priority: TaskPriorityValue; dueDate: string; assignedToId: string | null }`
  - `export type AssistantAnswer = | { type: "message"; message: string } | { type: "matches"; summary: string; rows: Array<{ label: string; href: string }> } | { type: "draft"; draft: AssistantDraftPayload } | { type: "status"; taskId: string; title: string; status: TaskStatusValue }`
  - `export async function askAssistant(teamId: string, question: string, history?: ChatTurn[]): Promise<AssistantAnswer>`

- [ ] **Step 1: Write failing tests in `src/features/assistant/__tests__/actions.test.ts`**
  Assert:
  1. **Action-safe auth & UUID guard:** `isValidUuid("bad")` returns `{ type: "message", ... }` without calling Prisma or `fetch`; `getActionUser() -> null` returns sign-in message without calling `redirect()`; `getTeamById() -> null` returns unauthorized/unavailable message without calling `notFound()` or `fetch`.
  2. **No PII sent to Google AI Studio:** Mocked `teamMember.findMany` returns members with `name` (never pass `email` in system instructions or payload to `callAssistantProvider` / `fetch`).
  3. **Role gating (`MEMBER` vs `MANAGER`):** For `MEMBER`, `prepare_task` tool is omitted from provider call AND even if a mocked provider emits `prepare_task`, `askAssistant` returns a permission refusal message; `change_task_status` filters Prisma query with `assignedToId: user.id`.
  4. **Rich `prepare_task` draft resolution (`MANAGER`):**
     - Unique project name match + unique member name match + `"HIGH"` + `"2026-12-20"` -> returns `{ type: "draft", draft: { title, projectId: "proj-uuid", description, priority: "HIGH", dueDate: "2026-12-20", assignedToId: "member-uuid" } }`.
     - Ambiguous or unknown project name (2 matching projects) -> `projectId: ""` (never guesses).
     - Ambiguous or unknown assignee name -> `assignedToId: null` (never guesses).
  5. **Scoped read tools (`list_tasks`, `my_tasks`, `project_status`, `workspace_summary`):** Verify Prisma `where` includes `{ teamId, deletedAt: null, team: { deletedAt: null }, project: { deletedAt: null } }` and `list_tasks` with `due: "overdue"` uses `getUtcDueDateBoundaries("overdue")` (`status: { not: "DONE" }` / `lt: todayStart`).
  6. **Provider errors (`429`, `UNCONFIGURED`, malformed tool JSON):** Return clean `{ type: "message" }` responses without leaking keys or stack traces.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/features/assistant/__tests__/actions.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/features/assistant/actions.ts`**
  - Validate `teamId` with `isValidUuid`, authenticate via `getActionUser()`, authorize via `getTeamById(teamId, user.id)`.
  - Validate `question` (trimmed, 1..1200 chars) and `history` via Zod (`max(16)`, `content.max(1600)`).
  - Query active projects (`id, name`) and active members (`user.id, user.name, role`) scoped to `teamId`.
  - Pass only `project.name` and `member.name` (when non-null) to `buildSystemInstructions`.
  - Execute the matched `AssistantIntent` against Prisma and return structured `AssistantAnswer` variants.

- [ ] **Step 4: Run tests to verify pass**
  Run: `npx vitest run src/features/assistant/__tests__/actions.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/features/assistant/actions.ts src/features/assistant/__tests__/actions.test.ts
  git commit -m "feat(assistant): implement action-safe askAssistant with RBAC and rich drafts"
  ```

---

### Task 5: Accessible Workspace Assistant UI & Team Layout Integration

**Files:**
- Create (or replace prototype): `src/features/assistant/workspace-assistant.tsx`
- Modify: `src/app/(dashboard)/teams/[teamId]/layout.tsx`
- Modify (if needed): `src/app/(dashboard)/teams/[teamId]/__tests__/dashboard-page.test.ts`
- Modify (cleanup unused diff if present): `src/features/tasks/components/task-form-dialog.tsx`
- Test: `src/features/assistant/__tests__/workspace-assistant.test.tsx`

**Interfaces:**
- Consumes: `askAssistant`, `ChatTurn`, `AssistantDraftPayload` (`./actions`), `createTaskAction`, `updateTaskStatusAction` (`@/features/tasks/actions`), `TASK_PRIORITY_VALUES`, `TASK_PRIORITY_LABELS` (`@/features/tasks/validation`), `getFocusableElements`, `trapFocusOnKeyDown` (`@/components/ui/modal-dialog`), `Button` (`@/components/ui/button`), `getTaskFormOptions` (`@/features/tasks/server` in `layout.tsx`).
- Produces:
  - `export type AssistantMemberOption = { id: string; name: string | null; role: TeamRole }`
  - `export function WorkspaceAssistant(props: { teamId: string; options: { projects: TeamTaskProjectOption[]; members: AssistantMemberOption[] } | null; name: string | null; role: TeamRole })`

- [ ] **Step 1: Write failing tests in `src/features/assistant/__tests__/workspace-assistant.test.tsx`**
  Assert:
  1. Closed initial state: renders launcher button (`aria-expanded="false"`, `aria-haspopup="dialog"`, `min-h-11 min-w-11`) and does NOT render `role="dialog"` or `role="log"`.
  2. Accessible tokens & focus-ring compliance: no `teal-600` focus outline or `rounded-2xl` (uses `rounded-lg`, `teal-700`/`teal-400` contrast-safe styling, `motion-reduce:transition-none`).
  3. Dialog open + `Escape` + focus trap wiring: verify `trapFocusOnKeyDown` / `getFocusableElements` integration and `dir="auto"` on messages for Arabic/English support.
  4. Role-based UI & Draft card: when `role` is `"MANAGER"` and `options` has projects/members, a `draft` answer renders editable `title`, `projectId`, `priority`, `dueDate`, `assignedToId`, and `description` controls plus a `Create task` confirmation button calling `createTaskAction(teamId, ...)`; when `role` is `"MEMBER"` (`options={null}`), starter prompts show workspace read actions (`Show my assigned tasks`, `Show overdue tasks`) and never render task creation controls.

- [ ] **Step 2: Run test to verify it fails**
  Run: `npx vitest run src/features/assistant/__tests__/workspace-assistant.test.tsx`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/features/assistant/workspace-assistant.tsx` and wire `layout.tsx`**
  - In `TeamWorkspaceLayout` (`src/app/(dashboard)/teams/[teamId]/layout.tsx`), fetch `role === "MEMBER" ? null : getTaskFormOptions(teamId, { includeProjects: true })` in the existing `Promise.all(...)` and pass `{ projects: formOptions.projects, members: formOptions.members.map(({ id, name, role }) => ({ id, name, role })) }` (omitting `email` from client props) to `<WorkspaceAssistant key={`${teamId}:${user.id}:${role}`} ... />`.
  - Remove any leftover root-level prototype test files (`src/features/assistant/actions.test.ts`, `intent.test.ts`, `workspace-assistant.test.tsx`) once consolidated into `src/features/assistant/__tests__/`.
  - In `WorkspaceAssistant`:
    - Trap `Tab`/`Shift+Tab` inside the open dialog panel using `getFocusableElements` and `trapFocusOnKeyDown`; move focus into composer on open and restore to `launcher.current` via `requestAnimationFrame` / effect on close.
    - Keep `lock = useRef(false)` against duplicate submissions.
    - Render editable fields for `proposal.type === "draft"` (`title`, `projectId`, `priority`, `dueDate`, `assignedToId`, `description`) and submit via `createTaskAction(teamId, ...)`.
    - Clean up unused `defaultTitle` edit in `src/features/tasks/components/task-form-dialog.tsx` (if not wired) so diffs remain minimal.
    - Keep `vi.mock("@/features/assistant/actions", ...)` in `src/app/(dashboard)/teams/[teamId]/__tests__/dashboard-page.test.ts` if layout/dashboard test imports transitive client components.

- [ ] **Step 4: Run component and dashboard tests**
  Run: `npx vitest run src/features/assistant/__tests__/workspace-assistant.test.tsx src/app/\(dashboard\)/teams/\[teamId\]/__tests__/dashboard-page.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/features/assistant/workspace-assistant.tsx src/features/assistant/__tests__/workspace-assistant.test.tsx src/app/\(dashboard\)/teams/\[teamId\]/layout.tsx src/app/\(dashboard\)/teams/\[teamId\]/__tests__/dashboard-page.test.ts
  git commit -m "feat(assistant): build accessible workspace assistant UI with editable task drafts"
  ```

---

### Task 6: Full Automated Verification & Live Google AI Studio Smoke Test

**Files:**
- Verify all touched files + existing test suite (`vitest`, `eslint`, `next build`, Playwright accessibility check if runnable).

- [ ] **Step 1: Run the entire Vitest suite**
  Run: `npx vitest run`
  Expected: All test suites PASS with 0 failures or skipped assertions.

- [ ] **Step 2: Run ESLint (including `jsx-a11y`) and TypeScript/Next.js production build**
  Run: `npm run lint && npm run build`
  Expected: 0 ESLint errors, 0 TypeScript errors, clean Next.js build.

- [ ] **Step 3: Live manual smoke test with Google AI Studio key**
  1. Set `GEMINI_API_KEY="<your-google-ai-studio-key>"` and `GEMINI_MODEL="gemini-3.1-flash-lite"` in `.env.local` (never commit `.env.local`).
  2. Start dev server (`npm run dev`), sign in as an `OWNER` or `MANAGER`, open a team workspace, and verify:
     - **Arabic task creation:** *"أنشئ مهمة عاجلة لمراجعة بوابة الدفع في مشروع [اسم المشروع] ليوم 2026-12-20"* -> shows editable draft card -> clicking **Create task** creates the task, logs `ActivityLog`, and dispatches `Notification` if assigned.
     - **Out-of-scope refusal:** *"اكتب لي كود بايثون لحساب المضروب"* -> politely refuses and stays strictly in workspace scope without calling tools.
     - **MEMBER RBAC test:** Sign in as `MEMBER` -> ask to create a task -> refused with role notice; ask to list assigned tasks or update an assigned task's status -> works only on own assigned tasks.

- [ ] **Step 4: Final clean-tree & commit check**
  Run: `git status`
  Expected: No untracked temp files or leaked secrets; all changes committed cleanly.
