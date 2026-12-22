import type { Locale } from "@/features/i18n/locale";
import { translateMessage } from "@/features/i18n/messages";
import type { BadgeProps } from "@/components/ui/badge";
import type {
  ProjectStatus,
  TaskPriority,
  TaskStatus,
  TeamRole,
} from "@/generated/prisma/client";
import { DELETED_USER_DISPLAY_NAME } from "./constants";
import type { ActivityAction, ActivityLogItemDTO, ActivityTargetUserSummary } from "./types";

const ROLE_LABELS: Record<TeamRole, string> = {
  OWNER: "Owner",
  MANAGER: "Manager",
  MEMBER: "Member",
};

const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  PLANNING: "Planning",
  ACTIVE: "Active",
  ON_HOLD: "On Hold",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: "To Do",
  IN_PROGRESS: "In Progress",
  IN_REVIEW: "In Review",
  DONE: "Done",
};

const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
};

export const ACTIVITY_ACTION_LABELS: Record<ActivityAction, string> = {
  team_created: "Team created",
  member_added: "Member added",
  member_role_updated: "Member role updated",
  member_removed: "Member removed",
  ownership_transferred: "Ownership transferred",
  member_departed: "Member departed",
  project_created: "Project created",
  project_updated: "Project updated",
  project_deleted: "Project deleted",
  task_created: "Task created",
  task_updated: "Task updated",
  task_status_changed: "Task status changed",
  task_assigned: "Task assigned",
  task_reassigned: "Task reassigned",
  task_deleted: "Task deleted",
  comment_created: "Comment added",
  comment_updated: "Comment edited",
  comment_deleted: "Comment deleted",
};

export const ARABIC_ACTIVITY_ACTION_LABELS: Record<ActivityAction, string> = {
  team_created: "إنشاء فريق",
  member_added: "إضافة عضو",
  member_role_updated: "تغيير دور عضو",
  member_removed: "إزالة عضو",
  ownership_transferred: "نقل الملكية",
  member_departed: "مغادرة عضو",
  project_created: "إنشاء مشروع",
  project_updated: "تحديث مشروع",
  project_deleted: "حذف مشروع",
  task_created: "إنشاء مهمة",
  task_updated: "تحديث مهمة",
  task_status_changed: "تغيير حالة مهمة",
  task_assigned: "إسناد مهمة",
  task_reassigned: "إعادة إسناد مهمة",
  task_deleted: "حذف مهمة",
  comment_created: "إضافة تعليق",
  comment_updated: "تعديل تعليق",
  comment_deleted: "حذف تعليق",
};

const timestampOptions: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "UTC",
  timeZoneName: "short",
};
const timestamps = {
  en: new Intl.DateTimeFormat("en-US", timestampOptions),
  ar: new Intl.DateTimeFormat("ar", timestampOptions),
};

/**
 * Formats an activity timestamp strictly in UTC for deterministic SSR & hydration.
 */
export function formatUtcActivityTimestamp(
  value: string | Date | null | undefined,
  locale: Locale = "en",
): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return timestamps[locale].format(date);
}

export interface FormattedActivityEntry {
  summary: string;
  badgeLabel: string;
  badgeVariant: NonNullable<BadgeProps["variant"]>;
  detailNote?: string;
  projectHref: string | null;
  taskHref: string | null;
}

function formatChangedFieldsList(fields: string[] | undefined, locale: Locale): string | undefined {
  if (!fields?.length) return undefined;
  const labels: Record<string, string> = locale === "ar" ? {
    name: "الاسم", description: "الوصف", status: "الحالة",
    startDate: "تاريخ البدء", endDate: "تاريخ الانتهاء المستهدف",
    title: "العنوان", priority: "الأولوية", dueDate: "تاريخ الاستحقاق",
    assignedToId: "المكلّف", projectId: "المشروع",
  } : {
    name: "name", description: "description", status: "status",
    startDate: "start date", endDate: "target end date",
    title: "title", priority: "priority", dueDate: "due date",
    assignedToId: "assignee", projectId: "project",
  };
  return fields.map((field) => labels[field] ?? field).join(locale === "ar" ? "، " : ", ");
}

/**
 * Converts a sanitized ActivityLogItemDTO into deterministic human-readable text,
 * badge styling, and safe navigation links (never linking to deleted entities).
 */
export function formatActivityEntry(
  item: ActivityLogItemDTO,
  locale: Locale = "en",
): FormattedActivityEntry {
  const { action, details, project, task, teamId } = item;
  const t = (en: string, ar: string) => locale === "ar" ? ar : en;
  const isolate = (text: string) => locale === "ar" ? `\u2068${text}\u2069` : text;
  const userLabel = (user?: ActivityTargetUserSummary | null) =>
    !user?.name.trim() || user.isDeleted
      ? t(DELETED_USER_DISPLAY_NAME, "مستخدم محذوف")
      : isolate(user.name);
  const formatRoleLabel = (role?: TeamRole) =>
    translateMessage(ROLE_LABELS[role ?? "MEMBER"], locale);
  const formatProjectStatusLabel = (status?: ProjectStatus) =>
    status ? translateMessage(PROJECT_STATUS_LABELS[status], locale) : t("Unknown", "غير معروفة");
  const formatTaskStatusLabel = (status?: TaskStatus) =>
    status ? translateMessage(TASK_STATUS_LABELS[status], locale) : t("Unknown", "غير معروفة");

  const activeProjectHref =
    project && !project.isDeleted
      ? `/teams/${teamId}/projects/${project.id}`
      : null;

  // Task references link to the active parent project detail page (Decision #4)
  // rather than unverified search queries or deleted task entities.
  const activeTaskHref =
    task && !task.isDeleted && activeProjectHref ? activeProjectHref : null;

  const projectName = isolate(details.projectName ?? project?.label ?? t("project", "مشروع"));
  const taskTitle = isolate(details.taskTitle ?? task?.label ?? t("task", "مهمة"));

  switch (action) {
    case "team_created":
      return {
        summary: t(`created team "${details.teamName ?? "Workspace"}"`, `أنشأ فريق «${isolate(details.teamName ?? "مساحة العمل")}»`),
        badgeLabel: t("Workspace", "مساحة العمل"),
        badgeVariant: "teal",
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };

    case "member_added": {
      const targetName = userLabel(details.targetUser);
      return {
        summary: t(`added ${targetName} as ${formatRoleLabel(details.role)}`, `أضاف ${targetName} بدور ${formatRoleLabel(details.role)}`),
        badgeLabel: t("Member", "عضو"),
        badgeVariant: "teal",
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };
    }

    case "member_role_updated": {
      const targetName = userLabel(details.targetUser);
      return {
        summary: t(`changed ${targetName}'s role from ${formatRoleLabel(details.previousRole)} to ${formatRoleLabel(details.newRole)}`, `غيّر دور ${targetName} من ${formatRoleLabel(details.previousRole)} إلى ${formatRoleLabel(details.newRole)}`),
        badgeLabel: t("Role", "دور"),
        badgeVariant: "purple",
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };
    }

    case "member_removed": {
      const targetName = userLabel(details.targetUser);
      return {
        summary: t(`removed ${targetName} from the team`, `أزال ${targetName} من الفريق`),
        badgeLabel: t("Member", "عضو"),
        badgeVariant: "rose",
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };
    }

    case "ownership_transferred": {
      const nextOwner = userLabel(details.newOwner);
      return {
        summary: t(`transferred team ownership to ${nextOwner}`, `نقل ملكية الفريق إلى ${nextOwner}`),
        badgeLabel: t("Ownership", "الملكية"),
        badgeVariant: "amber",
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };
    }

    case "member_departed":
      return {
        summary: t("left the team (account deleted)", "غادر الفريق بعد حذف حسابه"),
        badgeLabel: t("Departure", "مغادرة"),
        badgeVariant: "slate",
        detailNote: details.previousRole
          ? t(`Previous role: ${formatRoleLabel(details.previousRole)}`, `الدور السابق: ${formatRoleLabel(details.previousRole)}`)
          : undefined,
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };

    case "project_created":
      return {
        summary: t(`created project "${projectName}"`, `أنشأ المشروع «${projectName}»`),
        badgeLabel: t("Project", "مشروع"),
        badgeVariant: "blue",
        detailNote: details.projectStatus
          ? t(`Status: ${formatProjectStatusLabel(details.projectStatus)}`, `الحالة: ${formatProjectStatusLabel(details.projectStatus)}`)
          : undefined,
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };

    case "project_updated": {
      if (details.previousProjectStatus && details.newProjectStatus) {
        const extraFields = details.changedFields?.filter((f) => f !== "status");
        const formattedExtras = formatChangedFieldsList(extraFields, locale);
        return {
          summary: t(`changed project "${projectName}" status from ${formatProjectStatusLabel(details.previousProjectStatus)} to ${formatProjectStatusLabel(details.newProjectStatus)}`, `غيّر حالة المشروع «${projectName}» من ${formatProjectStatusLabel(details.previousProjectStatus)} إلى ${formatProjectStatusLabel(details.newProjectStatus)}`),
          badgeLabel: t("Project", "مشروع"),
          badgeVariant: "blue",
          detailNote: formattedExtras ? t(`Also updated: ${formattedExtras}`, `حدّث أيضًا: ${formattedExtras}`) : undefined,
          projectHref: activeProjectHref,
          taskHref: activeTaskHref,
        };
      }

      const fieldsNote = formatChangedFieldsList(details.changedFields, locale);
      return {
        summary: t(`updated project "${projectName}"`, `حدّث المشروع «${projectName}»`),
        badgeLabel: t("Project", "مشروع"),
        badgeVariant: "blue",
        detailNote: fieldsNote ? t(`Updated: ${fieldsNote}`, `الحقول المحدّثة: ${fieldsNote}`) : undefined,
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };
    }

    case "project_deleted":
      return {
        summary: t(`deleted project "${projectName}"`, `حذف المشروع «${projectName}»`),
        badgeLabel: t("Project", "مشروع"),
        badgeVariant: "rose",
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };

    case "task_created": {
      const notes: string[] = [];
      if (details.taskPriority) {
        notes.push(t(`Priority: ${translateMessage(TASK_PRIORITY_LABELS[details.taskPriority], locale)}`, `الأولوية: ${translateMessage(TASK_PRIORITY_LABELS[details.taskPriority], locale)}`));
      }
      if (details.assignee) {
        notes.push(t(`Assigned to ${userLabel(details.assignee)}`, `أُسندت إلى ${userLabel(details.assignee)}`));
      }
      return {
        summary: t(`created task "${taskTitle}"`, `أنشأ المهمة «${taskTitle}»`),
        badgeLabel: t("Task", "مهمة"),
        badgeVariant: "emerald",
        detailNote: notes.length > 0 ? notes.join(" · ") : undefined,
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };
    }

    case "task_updated": {
      const notes: string[] = [];
      const fieldsNote = formatChangedFieldsList(details.changedFields, locale);
      if (fieldsNote) notes.push(t(`Updated: ${fieldsNote}`, `الحقول المحدّثة: ${fieldsNote}`));
      if (details.previousTaskStatus && details.newTaskStatus) {
        notes.push(
          t(`Status: ${formatTaskStatusLabel(details.previousTaskStatus)} → ${formatTaskStatusLabel(details.newTaskStatus)}`, `الحالة: ${formatTaskStatusLabel(details.previousTaskStatus)} ← ${formatTaskStatusLabel(details.newTaskStatus)}`),
        );
      }
      if (details.newAssignee === null && details.previousAssignee) {
        notes.push(t(`Unassigned from ${userLabel(details.previousAssignee)}`, `ألغى الإسناد إلى ${userLabel(details.previousAssignee)}`));
      } else if (details.newAssignee) {
        notes.push(t(`Assigned to ${userLabel(details.newAssignee)}`, `أُسندت إلى ${userLabel(details.newAssignee)}`));
      }
      return {
        summary: t(`updated task "${taskTitle}"`, `حدّث المهمة «${taskTitle}»`),
        badgeLabel: t("Task", "مهمة"),
        badgeVariant: "slate",
        detailNote: notes.length > 0 ? notes.join(" · ") : undefined,
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };
    }

    case "task_status_changed":
      return {
        summary: t(`moved task "${taskTitle}" from ${formatTaskStatusLabel(details.previousTaskStatus)} to ${formatTaskStatusLabel(details.newTaskStatus)}`, `غيّر حالة المهمة «${taskTitle}» من ${formatTaskStatusLabel(details.previousTaskStatus)} إلى ${formatTaskStatusLabel(details.newTaskStatus)}`),
        badgeLabel: t("Status", "الحالة"),
        badgeVariant: details.newTaskStatus === "DONE" ? "emerald" : "blue",
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };

    case "task_assigned": {
      const assigneeName = userLabel(details.assignee);
      return {
        summary: t(`assigned task "${taskTitle}" to ${assigneeName}`, `أسند المهمة «${taskTitle}» إلى ${assigneeName}`),
        badgeLabel: t("Assigned", "إسناد"),
        badgeVariant: "teal",
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };
    }

    case "task_reassigned": {
      const prevName = userLabel(details.previousAssignee);
      const nextName = userLabel(details.newAssignee);
      return {
        summary: t(`reassigned task "${taskTitle}" from ${prevName} to ${nextName}`, `نقل إسناد المهمة «${taskTitle}» من ${prevName} إلى ${nextName}`),
        badgeLabel: t("Reassigned", "إعادة إسناد"),
        badgeVariant: "amber",
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };
    }

    case "task_deleted":
      return {
        summary: t(`deleted task "${taskTitle}"`, `حذف المهمة «${taskTitle}»`),
        badgeLabel: t("Task", "مهمة"),
        badgeVariant: "rose",
        detailNote: details.previousAssignee
          ? t(`Previous assignee: ${userLabel(details.previousAssignee)}`, `المكلّف السابق: ${userLabel(details.previousAssignee)}`)
          : undefined,
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };

    case "comment_created":
      return {
        summary: t(`commented on task "${taskTitle}"`, `علّق على المهمة «${taskTitle}»`),
        badgeLabel: t("Comment", "تعليق"),
        badgeVariant: "purple",
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };

    case "comment_updated":
      return {
        summary: t(`edited a comment on task "${taskTitle}"`, `عدّل تعليقًا على المهمة «${taskTitle}»`),
        badgeLabel: t("Comment", "تعليق"),
        badgeVariant: "slate",
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };

    case "comment_deleted": {
      const isModeration =
        details.isSelfDelete === false &&
        (details.deletedByRole === "OWNER" || details.deletedByRole === "MANAGER");
      return {
        summary: t(`deleted a comment on task "${taskTitle}"`, `حذف تعليقًا من المهمة «${taskTitle}»`),
        badgeLabel: t("Comment", "تعليق"),
        badgeVariant: "rose",
        detailNote: isModeration
          ? t(`Moderated by ${formatRoleLabel(details.deletedByRole)}`, `حذف التعليق بصفته ${formatRoleLabel(details.deletedByRole)}`)
          : undefined,
        projectHref: activeProjectHref,
        taskHref: activeTaskHref,
      };
    }
  }
}
