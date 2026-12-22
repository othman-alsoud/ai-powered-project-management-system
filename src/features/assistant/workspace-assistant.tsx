"use client";

import Link from "next/link";
import { useLanguage } from "@/features/i18n/language";
import { translateMessage } from "@/features/i18n/messages";
import { MessagesSquare, Send, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { TeamRole } from "@/generated/prisma/client";
import { getFocusableElements, trapFocusOnKeyDown } from "@/components/ui/modal-dialog";
import { createCommentAction } from "@/features/comments/actions";
import { COMMENT_MAX_LENGTH } from "@/features/comments/validation";
import {
  createProjectAction,
  updateProjectAction,
  updateProjectStatusAction,
} from "@/features/projects/actions";
import { PROJECT_STATUSES } from "@/features/projects/validation";
import { createTaskAction, updateTaskAction, updateTaskStatusAction } from "@/features/tasks/actions";
import type { TeamTaskProjectOption } from "@/features/tasks/server";
import {
  TASK_STATUS_VALUES,
  type TaskStatusValue,
  TASK_PRIORITY_VALUES,
  TASK_STATUS_LABELS,
  TASK_TITLE_MAX_LENGTH,
  TASK_DESCRIPTION_MAX_LENGTH,
} from "@/features/tasks/validation";
import {
  askAssistant,
  type AssistantAnswer,
  type ChatTurn,
  type AssistantDraftPayload,
  type AssistantProjectDraftPayload,
} from "@/features/assistant/actions";

export type AssistantMemberOption = { id: string; name: string | null; role: TeamRole };
type Options = { projects: TeamTaskProjectOption[]; members: AssistantMemberOption[] } | null;
type Proposal = Exclude<AssistantAnswer, { type: "message" | "matches" }>;
type Entry = ChatTurn & { rows?: Extract<AssistantAnswer, { type: "matches" }>["rows"] };

const control =
  "min-h-11 min-w-11 rounded-lg border px-3 text-sm motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-teal-400";
const field = control + " w-full border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900";
const primary = control + " border-teal-700 bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50";
const secondary =
  control +
  " border-slate-300 bg-white hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800";

type CardProps = {
  proposal: Proposal;
  role: TeamRole;
  options: Options;
  busy: boolean;
  onChange: (value: Proposal) => void;
  onConfirm: (value: Proposal) => void;
  onCancel: () => void;
};
type FormProps<T extends Proposal["type"]> = {
  proposal: Extract<Proposal, { type: T }>;
  onChange: CardProps["onChange"];
};

function canReview(role: TeamRole, proposal: Proposal) {
  return role !== "MEMBER" || proposal.type === "comment" || proposal.type === "status";
}

function TerminalNotice({ status }: { status: string }) {
  const { t } = useLanguage();
  return status === "COMPLETED" || status === "CANCELLED" ? (
    <p>
      {t("Changing to this status may notify team members.", "قد يتلقى أعضاء الفريق إشعاراً بتغيير الحالة.")}
    </p>
  ) : null;
}

function ProjectConfirmationForm({ proposal, onChange }: FormProps<"project_draft" | "project_update">) {
  const { t, message } = useLanguage();
  const { draft } = proposal;
  function edit(fields: Partial<AssistantProjectDraftPayload>) {
    if (proposal.type === "project_update")
      onChange({ ...proposal, draft: { ...proposal.draft, ...fields } });
    else onChange({ ...proposal, draft: { ...proposal.draft, ...fields } });
  }
  return (
    <>
      {proposal.type === "project_update" && <p dir="auto">{proposal.draft.currentName}</p>}
      <label>
        {t("Name", "الاسم")}
        <input
          dir="auto"
          className={field}
          required
          maxLength={100}
          value={draft.name}
          onChange={(e) => edit({ name: e.target.value })}
        />
      </label>
      <label>
        {t("Description", "الوصف")}
        <textarea
          dir="auto"
          className={field}
          maxLength={1000}
          value={draft.description}
          onChange={(e) => edit({ description: e.target.value })}
        />
      </label>
      <label>
        {t("Status", "الحالة")}
        <select
          className={field}
          value={draft.status}
          onChange={(e) => edit({ status: e.target.value as typeof draft.status })}
        >
          {PROJECT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {message(status)}
            </option>
          ))}
        </select>
      </label>
      {proposal.type === "project_update" && <TerminalNotice status={draft.status} />}
      <label>
        {t("Start date", "تاريخ البدء")}
        <input
          className={field}
          type="date"
          value={draft.startDate}
          onChange={(e) => edit({ startDate: e.target.value })}
        />
      </label>
      <label>
        {t("End date", "تاريخ الانتهاء")}
        <input
          className={field}
          type="date"
          min={draft.startDate || undefined}
          value={draft.endDate}
          onChange={(e) => edit({ endDate: e.target.value })}
        />
      </label>
      {draft.startDate && draft.endDate && draft.endDate < draft.startDate && (
        <p role="alert">{message("End date cannot be earlier than start date.")}</p>
      )}
    </>
  );
}

function TaskConfirmationForm({
  proposal,
  options,
  onChange,
}: FormProps<"draft" | "task_update"> & { options: NonNullable<Options> }) {
  const { t, message } = useLanguage();
  const { draft } = proposal;
  function edit(fields: Partial<AssistantDraftPayload>) {
    if (proposal.type === "task_update") onChange({ ...proposal, draft: { ...proposal.draft, ...fields } });
    else onChange({ ...proposal, draft: { ...proposal.draft, ...fields } });
  }
  return (
    <>
      {proposal.type === "task_update" && <p dir="auto">{proposal.draft.currentTitle}</p>}
      <label>
        {t("Title", "العنوان")}
        <input
          dir="auto"
          className={field}
          required
          maxLength={TASK_TITLE_MAX_LENGTH}
          value={draft.title}
          onChange={(e) => edit({ title: e.target.value })}
        />
      </label>
      <label>
        {t("Project", "المشروع")}
        <select
          aria-label={t("Project", "المشروع")}
          className={field}
          required
          value={draft.projectId}
          onChange={(e) => edit({ projectId: e.target.value })}
        >
          <option value="">{t("Select project", "اختر مشروعاً")}</option>
          {options.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("Description", "الوصف")}
        <textarea
          dir="auto"
          className={field}
          maxLength={TASK_DESCRIPTION_MAX_LENGTH}
          value={draft.description}
          onChange={(e) => edit({ description: e.target.value })}
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label>
          {t("Priority", "الأولوية")}
          <select
            className={field}
            value={draft.priority}
            onChange={(e) => edit({ priority: e.target.value as typeof draft.priority })}
          >
            {TASK_PRIORITY_VALUES.map((p) => (
              <option key={p} value={p}>
                {message(p)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Due date", "تاريخ الاستحقاق")}
          <input
            type="date"
            className={field}
            value={draft.dueDate}
            onChange={(e) => edit({ dueDate: e.target.value })}
          />
        </label>
      </div>
      <label>
        {t("Assignee", "المسؤول")}
        <select
          className={field}
          value={draft.assignedToId ?? ""}
          onChange={(e) => edit({ assignedToId: e.target.value || null })}
        >
          <option value="">{t("Unassigned", "غير مسندة")}</option>
          {options.members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name ?? t("Unnamed member", "عضو بلا اسم")} · {message(m.role)}
            </option>
          ))}
        </select>
      </label>

      {proposal.type === "task_update" && (
        <label>
          {t("Status", "الحالة")}
          <select
            className={field}
            value={proposal.draft.status}
            onChange={(e) =>
              onChange({
                ...proposal,
                draft: { ...proposal.draft, status: e.target.value as TaskStatusValue },
              })
            }
          >
            {TASK_STATUS_VALUES.map((status) => (
              <option key={status} value={status}>
                {message(TASK_STATUS_LABELS[status])}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}

function CommentConfirmationForm({ proposal, onChange }: FormProps<"comment">) {
  const { t } = useLanguage();
  const { comment } = proposal;
  return (
    <>
      <p dir="auto">{comment.taskTitle}</p>
      <label>
        {t("Comment", "التعليق")}
        <textarea
          aria-label={t("Comment", "التعليق")}
          className={field}
          dir="auto"
          required
          rows={4}
          maxLength={COMMENT_MAX_LENGTH}
          value={comment.content}
          onChange={(e) => onChange({ ...proposal, comment: { ...comment, content: e.target.value } })}
        />
      </label>
    </>
  );
}

const arabicButtons = {
  draft: "إنشاء مهمة",
  task_update: "حفظ المهمة",
  status: "تحديث الحالة",
  project_draft: "إنشاء مشروع",
  project_update: "حفظ المشروع",
  project_status: "تحديث حالة المشروع",
  comment: "نشر التعليق",
} as const;

const labels = {
  draft: ["Create task", "Task created.", "تم إنشاء المهمة."],
  task_update: ["Save task", "Task updated.", "تم تحديث المهمة."],
  status: ["Update status", "Task status updated.", "تم تحديث حالة المهمة."],
  project_draft: ["Create project", "Project created.", "تم إنشاء المشروع."],
  project_update: ["Save project", "Project updated.", "تم تحديث المشروع."],
  project_status: ["Update project status", "Project status updated.", "تم تحديث حالة المشروع."],
  comment: ["Post comment", "Comment posted.", "تم نشر التعليق."],
} as const;

export function ConfirmationCard({
  proposal,
  role,
  options,
  busy,
  onChange,
  onConfirm,
  onCancel,
}: CardProps) {
  const { t, message } = useLanguage();
  if (!canReview(role, proposal)) return null;
  let fields;
  let valid = true;
  switch (proposal.type) {
    case "draft":
    case "task_update":
      if (!options) return null;
      valid = !!proposal.draft.title.trim() && !!proposal.draft.projectId;
      fields = <TaskConfirmationForm proposal={proposal} options={options} onChange={onChange} />;
      break;
    case "project_draft":
    case "project_update": {
      const { name, startDate, endDate } = proposal.draft;
      valid = !!name.trim() && (!startDate || !endDate || endDate >= startDate);
      fields = <ProjectConfirmationForm proposal={proposal} onChange={onChange} />;
      break;
    }
    case "comment":
      valid = !!proposal.comment.content.trim();
      fields = <CommentConfirmationForm proposal={proposal} onChange={onChange} />;
      break;
    case "status":
      fields = (
        <p dir="auto">
          {proposal.title} → {message(TASK_STATUS_LABELS[proposal.status])}
        </p>
      );
      break;
    case "project_status":
      fields = (
        <>
          <p dir="auto">
            {proposal.name} → {message(proposal.status)}
          </p>
          <TerminalNotice status={proposal.status} />
        </>
      );
      break;
  }
  return (
    <form
      className="rounded-lg border border-slate-300 p-3 text-sm dark:border-slate-700"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && !busy) onConfirm(proposal);
      }}
    >
      <fieldset disabled={busy} className="grid min-w-0 gap-2">
        {fields}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className={primary} disabled={!valid}>
            {t(labels[proposal.type][0], arabicButtons[proposal.type])}
          </button>
          <button type="button" onClick={onCancel} className={secondary}>
            {t("Cancel", "إلغاء")}
          </button>
        </div>
      </fieldset>
    </form>
  );
}

function proposalTarget(value: Proposal) {
  switch (value.type) {
    case "draft":
      return value.draft.title;
    case "task_update":
      return value.draft.currentTitle;
    case "status":
      return value.title;
    case "project_draft":
      return value.draft.name;
    case "project_update":
      return value.draft.currentName;
    case "project_status":
      return value.name;
    case "comment":
      return value.comment.taskTitle;
  }
}

function executeProposal(teamId: string, value: Proposal) {
  switch (value.type) {
    case "draft":
      return createTaskAction(teamId, { ...value.draft, dueDate: value.draft.dueDate || null });
    case "task_update": {
      const { taskId, title, projectId, description, status, priority, dueDate, assignedToId } = value.draft;
      return updateTaskAction(teamId, {
        taskId,
        title,
        projectId,
        description,
        status,
        priority,
        dueDate: dueDate || null,
        assignedToId,
      });
    }
    case "status":
      return updateTaskStatusAction(teamId, { taskId: value.taskId, status: value.status });
    case "project_draft":
      return createProjectAction({ teamId, ...value.draft });
    case "project_update": {
      const { projectId, name, description, status, startDate, endDate } = value.draft;
      return updateProjectAction({ teamId, projectId, name, description, status, startDate, endDate });
    }
    case "project_status":
      return updateProjectStatusAction({ teamId, projectId: value.projectId, status: value.status });
    case "comment":
      return createCommentAction(teamId, { taskId: value.comment.taskId, content: value.comment.content });
  }
}

export function WorkspaceAssistant({
  teamId,
  name,
  role,
  options,
}: {
  teamId: string;
  name: string | null;
  role: TeamRole;
  options: Options;
}) {
  const { isArabic, t, message } = useLanguage();
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [arabic, setArabic] = useState(false);
  const lock = useRef(false);
  const launcher = useRef<HTMLButtonElement>(null);
  const composer = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const dialogId = useId();
  useEffect(() => {
    if (!open) return;
    composer.current?.focus();
    const trigger = launcher.current;
    function keydown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
      if (event.key === "Tab" && panel.current)
        trapFocusOnKeyDown(event, getFocusableElements(panel.current), document.activeElement, panel.current);
    }
    document.addEventListener("keydown", keydown, true);
    return () => {
      document.removeEventListener("keydown", keydown, true);
      trigger?.focus();
    };
  }, [open]);
  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [entries, busy, open]);

  function reply(content: string, rows?: Entry["rows"]) {
    setEntries((old) => [...old, { role: "assistant", content, rows }]);
  }
  async function send(text: string) {
    if (lock.current || !text.trim()) return;
    lock.current = true;
    setBusy(true);
    setInput("");
    setProposal(null);
    const ar = /\p{Script=Arabic}/u.test(text);
    setArabic(ar);
    const history = entries.slice(-16).map(({ role, content, rows }) => ({
      role,
      content: [content, ...(rows ?? []).map((r) => r.label)].join("\n").slice(0, 1600),
    }));
    setEntries((old) => [...old, { role: "user", content: text }]);
    try {
      const answer = await askAssistant(teamId, text, history);
      if (answer.type === "message") reply(answer.message);
      else if (answer.type === "matches") reply(answer.summary, answer.rows);
      else if (answer.type === "draft" && (!options?.projects.length || role === "MEMBER"))
        reply(ar ? "إنشاء مهمة غير متاح هنا." : "Task creation is unavailable here.");
      else if (!canReview(role, answer) || (answer.type === "task_update" && !options?.projects.length))
        reply(ar ? "هذا التغيير غير متاح هنا." : "This change is unavailable here.");
      else {
        const title = proposalTarget(answer);
        reply(ar ? `راجع التغيير المقترح على «${title}».` : `Review the proposed change for “${title}”.`);
        setProposal(answer);
      }
    } catch {
      reply(ar ? "تعذر إرسال الطلب." : "Could not send your request.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function confirm(value: Proposal) {
    if (lock.current || !proposal || !canReview(role, value)) return;
    lock.current = true;
    setBusy(true);
    try {
      const result = await executeProposal(teamId, value);
      if (result.success) {
        setProposal(null);
        reply(labels[value.type][arabic ? 2 : 1]);
      } else reply(translateMessage(result.error, arabic ? "ar" : "en"));
    } catch {
      setProposal(null);
      reply(arabic ? "تحقق من مساحة العمل قبل إعادة المحاولة." : "Check the workspace before retrying.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <button
        ref={launcher}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        aria-label={t("Open workspace assistant", "فتح مساعد مساحة العمل")}
        onClick={() => setOpen(true)}
        className={
          primary + " fixed bottom-6 start-4 z-40 grid place-items-center shadow-md md:start-auto md:end-6"
        }
      >
        <MessagesSquare aria-hidden="true" size={20} />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 bg-slate-950/40">
          <div
            ref={panel}
            id={dialogId}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={t("Workspace assistant", "مساعد مساحة العمل")}
            className="absolute bottom-4 start-4 flex h-[min(36rem,calc(100dvh-2rem))] w-[min(26rem,calc(100vw-2rem))] flex-col rounded-lg border border-slate-300 bg-white shadow-md md:start-auto md:end-6 dark:border-slate-700 dark:bg-slate-900"
          >
            <header className="flex items-center gap-3 border-b border-slate-200 p-3 dark:border-slate-700">
              <MessagesSquare className="text-teal-700 dark:text-teal-400" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">{t("Workspace assistant", "مساعد مساحة العمل")}</h2>
                <p className="truncate text-xs">
                  <bdi>{name}</bdi> · {isArabic ? message(role) : role.toLowerCase()}
                </p>
              </div>
              <button
                aria-label={t("Close chat", "إغلاق المحادثة")}
                className={secondary}
                onClick={() => setOpen(false)}
              >
                <X size={16} />
              </button>
            </header>
            <div ref={transcript} className="min-h-0 flex-1 space-y-3 overflow-auto p-3 text-sm">
              {!entries.length && (
                <div className="flex flex-wrap gap-2">
                  {[
                    t("Show my assigned tasks", "اعرض المهام المسندة إليّ"),
                    t("Show overdue tasks", "اعرض المهام المتأخرة"),
                  ].map((prompt) => (
                    <button key={prompt} className={secondary} onClick={() => send(prompt)}>
                      {prompt}
                    </button>
                  ))}
                </div>
              )}
              <div role="log" aria-label={t("Conversation", "المحادثة")} className="space-y-2">
                {entries.map((e, i) => (
                  <div
                    key={i}
                    className={
                      e.role === "user"
                        ? "ms-auto w-fit max-w-[90%] rounded-lg bg-teal-700 px-3 py-2 text-white"
                        : "w-fit rounded-lg bg-slate-100 px-3 py-2 dark:bg-slate-800"
                    }
                  >
                    <p dir="auto" className="whitespace-pre-wrap break-words">
                      <span dir="auto" className="sr-only">
                        {e.role === "user" ? t("user", "أنت") : t("assistant", "المساعد")}:{" "}
                      </span>
                      {e.content}
                    </p>
                    {e.rows?.map((r, j) => (
                      <Link
                        key={j}
                        href={r.href}
                        dir="auto"
                        className={control + " mt-1 flex items-center underline"}
                      >
                        {r.label}
                      </Link>
                    ))}
                  </div>
                ))}
              </div>
              {proposal && (
                <ConfirmationCard
                  proposal={proposal}
                  role={role}
                  options={options}
                  busy={busy}
                  onChange={setProposal}
                  onConfirm={confirm}
                  onCancel={() => {
                    setProposal(null);
                    reply(arabic ? "تم الإلغاء." : "Cancelled.");
                  }}
                />
              )}
              {busy && <p role="status">{t("Working…", "جارٍ المعالجة…")}</p>}
            </div>
            <form
              className="flex gap-2 border-t border-slate-200 p-3 dark:border-slate-700"
              onSubmit={(e) => {
                e.preventDefault();
                void send(input);
              }}
            >
              <input
                ref={composer}
                aria-label={t("Message", "الرسالة")}
                className={field + " min-w-0 flex-1"}
                dir="auto"
                maxLength={1200}
                value={input}
                placeholder={t("Message the assistant…", "اكتب رسالة للمساعد…")}
                onChange={(e) => setInput(e.target.value)}
              />
              <button
                aria-label={t("Send message", "إرسال الرسالة")}
                className={primary}
                disabled={busy || !input.trim()}
              >
                <Send size={16} className="rtl:-scale-x-100" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
