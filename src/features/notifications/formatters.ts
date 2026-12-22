import type { Locale } from "@/features/i18n/locale";
import { translateMessage } from "@/features/i18n/messages";
import {
  DELETED_PROJECT_NOTIFICATION_MESSAGE,
  DELETED_TASK_NOTIFICATION_MESSAGE,
  REVOKED_TEAM_NOTIFICATION_MESSAGE,
} from "./constants";
import type { NotificationItemDTO } from "./types";

const relativeTime = new Intl.RelativeTimeFormat("ar", { numeric: "always" });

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
 * Formats unread badge counts according to DESIGN_GUIDELINES.md §16.3:
 * hidden for <= 0, exact digits for 1..9, "9+" for 10+.
 */
export function formatUnreadBadgeCount(count: number): string | null {
  if (!Number.isFinite(count) || count <= 0) {
    return null;
  }
  return count >= 10 ? "9+" : String(Math.floor(count));
}

/**
 * Deterministic UTC timestamp formatter for SSR & initial hydration parity.
 */
export function formatNotificationTimestampUtc(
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

/**
 * Client-side relative timestamp formatter (call only after mount / with explicit nowMs
 * so SSR and client hydration never diverge).
 */
export function formatNotificationRelativeTime(
  value: string | Date | null | undefined,
  nowMs: number,
  locale: Locale = "en",
): string {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  const targetMs = date.getTime();
  if (Number.isNaN(targetMs)) {
    return "—";
  }

  const diffSeconds = Math.floor((nowMs - targetMs) / 1000);
  if (diffSeconds < 0) {
    return formatNotificationTimestampUtc(date, locale);
  }
  if (diffSeconds < 60) {
    return locale === "ar" ? "الآن" : "Just now";
  }

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) {
    return locale === "ar" ? relativeTime.format(-diffMinutes, "minute") : `${diffMinutes}m ago`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return locale === "ar" ? relativeTime.format(-diffHours, "hour") : `${diffHours}h ago`;
  }

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) {
    return locale === "ar" ? relativeTime.format(-diffDays, "day") : `${diffDays}d ago`;
  }

  return formatNotificationTimestampUtc(date, locale);
}

export function unavailableNotificationMessage(reason: string, locale: Locale) {
  if (locale === "en") return reason;
  switch (reason) {
    case REVOKED_TEAM_NOTIFICATION_MESSAGE:
      return "لم يعد بإمكانك الوصول إلى مساحة العمل التي أرسلت هذا الإشعار.";
    case DELETED_PROJECT_NOTIFICATION_MESSAGE:
      return "لم يعد المشروع المشار إليه متاحًا.";
    case DELETED_TASK_NOTIFICATION_MESSAGE:
      return "لم تعد المهمة المشار إليها متاحة.";
    default:
      return "لم يعد هذا العنصر متاحًا.";
  }
}

// The writer stores rendered English sentences. Match only its complete templates,
// so words inside quoted user titles are never mistaken for statuses or UI labels.
export function notificationCopy(item: NotificationItemDTO, locale: Locale) {
  const { title, message } = item;
  if (locale === "en") return { title, message };
  if (!item.isAccessible) {
    return { title: "إشعار غير متاح", message: unavailableNotificationMessage(message, locale) };
  }
  const quote = (text: string) => `«\u2068${text}\u2069»`;
  switch (item.type) {
    case "task_assigned": {
      const match = /^You were assigned to "([\s\S]*)"\.$/.exec(message);
      return {
        title: "إسناد مهمة",
        message: match ? `أُسندت إليك المهمة ${quote(match[1])}.` : message,
      };
    }
    case "task_status_changed": {
      const match = /^"([\s\S]*)" moved from (To Do|In Progress|In Review|Done) to (To Do|In Progress|In Review|Done)\.$/.exec(message);
      return {
        title: "تغيّرت حالة المهمة",
        message: match
          ? `تغيّرت حالة المهمة ${quote(match[1])} من ${translateMessage(match[2], locale)} إلى ${translateMessage(match[3], locale)}.`
          : message,
      };
    }
    case "project_completed":
    case "project_cancelled": {
      const match = /^Project "([\s\S]*)" was marked as (Completed|Cancelled)\.$/.exec(message);
      return {
        title: item.type === "project_completed" ? "اكتمل المشروع" : "أُلغي المشروع",
        message: match
          ? `تغيّرت حالة المشروع ${quote(match[1])} إلى ${translateMessage(match[2], locale)}.`
          : message,
      };
    }
    default:
      return { title, message };
  }
}
