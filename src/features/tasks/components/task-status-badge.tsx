"use client";

import { useLanguage } from "@/features/i18n/language";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import {
  TASK_STATUS_LABELS,
  type TaskStatusValue,
} from "../validation";

type BadgeVariant = NonNullable<BadgeProps["variant"]>;

const STATUS_VARIANT_MAP: Record<TaskStatusValue, BadgeVariant> = {
  TODO: "slate",
  IN_PROGRESS: "blue",
  IN_REVIEW: "purple",
  DONE: "emerald",
};

interface TaskStatusBadgeProps {
  status: TaskStatusValue;
  size?: "sm" | "md";
  className?: string;
}

export function TaskStatusBadge({
  status,
  size = "sm",
  className,
}: TaskStatusBadgeProps) {
  const { message } = useLanguage();
  return (
    <Badge
      variant={STATUS_VARIANT_MAP[status]}
      size={size}
      dot
      className={className}
    >
      {message(TASK_STATUS_LABELS[status])}
    </Badge>
  );
}
