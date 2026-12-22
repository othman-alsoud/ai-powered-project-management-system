import { z } from "zod";
import type { TeamRole } from "@/generated/prisma/client";
import { parseUtcDateInput } from "@/features/projects/date-utils";
import { TASK_PRIORITY_VALUES, TASK_STATUS_VALUES, TASK_DUE_FILTER_VALUES, TASK_TITLE_MAX_LENGTH, TASK_DESCRIPTION_MAX_LENGTH } from "@/features/tasks/validation";
import type { AssistantToolSpec } from "./provider";

import { projectStatusSchema } from "@/features/projects/validation";
import { COMMENT_MAX_LENGTH } from "@/features/comments/validation";

const name = z.string().trim().min(1).max(200);
const priority = z.enum(TASK_PRIORITY_VALUES);
const status = z.enum(TASK_STATUS_VALUES);
const filters = { name:name.optional(), priority:priority.optional(), status:status.optional(), due:z.enum(TASK_DUE_FILTER_VALUES).optional(), project:name.optional() };
const date = z.string().trim().refine(value => parseUtcDateInput(value) !== undefined);
const projectName = name.max(100);
const projectFields = {
  status: projectStatusSchema.optional(),
  description: z.string().trim().max(1000).nullish(),
  startDate: date.nullish(), endDate: date.nullish(),
};
function validateOptionalDateRange({startDate, endDate}: {startDate?: string|null; endDate?: string|null}) {
  return !startDate || !endDate || endDate >= startDate;
}
const target = {taskTitle: name, project: projectName.optional()};
const managementTools = new Set(["prepare_project","prepare_project_update","change_project_status","prepare_task","prepare_task_update"]);
const schemas = {
  prepare_project: z.strictObject({name: projectName, ...projectFields}).refine(validateOptionalDateRange, {path:["endDate"]}),
  prepare_project_update: z.strictObject({projectName, name: projectName.optional(), ...projectFields}).refine(validateOptionalDateRange, {path:["endDate"]}),
  change_project_status: z.strictObject({name:projectName,status:projectStatusSchema}),
  prepare_task_update: z.strictObject({
    ...target, title:name.max(TASK_TITLE_MAX_LENGTH).optional(), targetProject:projectName.optional(),
    description:z.string().trim().max(TASK_DESCRIPTION_MAX_LENGTH).nullish(),
    priority:priority.optional(), status:status.optional(), dueDate:date.nullish(),
    assignee:z.string().trim().max(200).nullish(),
  }),
  prepare_comment:z.strictObject({...target,content:z.string().trim().min(1).max(COMMENT_MAX_LENGTH)}),
  task_comments:z.strictObject(target),
  recent_activity:z.strictObject({project:projectName.optional()}),
  my_tasks:z.strictObject(filters),
  list_tasks:z.strictObject({...filters,assignee:name.optional()}),
  project_status:z.strictObject({name}),
  workspace_summary:z.strictObject({}),
  change_task_status:z.strictObject({name,status,project:name.optional()}),
  prepare_task:z.strictObject({
    title:z.string().trim().min(1).max(TASK_TITLE_MAX_LENGTH),
    project:name.nullish(), assignee:name.nullish(), description:z.string().trim().max(TASK_DESCRIPTION_MAX_LENGTH).nullish(),
    priority:priority.nullish(), dueDate:z.string().trim().refine(v=>parseUtcDateInput(v)!==undefined).nullish(),
  }),
};
const descriptions: Record<keyof typeof schemas,string> = {
  prepare_project:"Propose a new project with optional description, status and UTC dates.",
  prepare_project_update:"Edit a project by current projectName. Supply only requested changes. Null clears optional fields.",
  change_project_status:"Propose a lifecycle status for a project by its exact name.",
  prepare_task_update:"Edit or reassign a task by exact taskTitle and current project. Use targetProject for moves. Omit unchanged fields and set assignee to unassigned to clear.",
  prepare_comment:"Draft a comment on a uniquely named task.",
  task_comments:"Summarize the latest comments on a task.",
  recent_activity:"Summarize recent team activity, optionally filtered by project.",
  my_tasks:"List the signed-in user's assigned tasks, optionally filtered.",
  list_tasks:"Find live team tasks by title, project, due window, priority, status or assignee (display name or unassigned).",
  project_status:"Find active project records by name and report status.",
  workspace_summary:"Get current counts of active projects, tasks and overdue tasks.",
  change_task_status:"Prepare a status change for an exact task title and optional exact project name.",
  prepare_task:"Prepare a task draft. Use display names for project and assignee and YYYY-MM-DD for dueDate. Omit unspecified fields.",
};
export function getAssistantToolsForRole(role:TeamRole): AssistantToolSpec[] {
  return (Object.keys(schemas) as Array<keyof typeof schemas>).filter(k=>!managementTools.has(k) || role!=="MEMBER").map(name=>{
    const {properties,required}=z.toJSONSchema(schemas[name],{io:"input"});
    return {name,description:descriptions[name],properties:properties??{},required:required??[]};
  });
}
export function parseAssistantToolCall(toolName:string,rawArgs:string) {
  const args:unknown=JSON.parse(rawArgs);
  switch(toolName) {
    case "prepare_project": {
      const d=schemas.prepare_project.parse(args);
      return {kind:toolName,name:d.name,status:d.status??"PLANNING",description:d.description??"",startDate:d.startDate??"",endDate:d.endDate??""} as const;
    }
    case "prepare_project_update": return {kind:toolName,...schemas.prepare_project_update.parse(args)} as const;
    case "change_project_status": return {kind:toolName,...schemas.change_project_status.parse(args)} as const;
    case "prepare_task_update": return {kind:toolName,...schemas.prepare_task_update.parse(args)} as const;
    case "prepare_comment": return {kind:toolName,...schemas.prepare_comment.parse(args)} as const;
    case "task_comments": return {kind:toolName,...schemas.task_comments.parse(args)} as const;
    case "recent_activity": return {kind:toolName,...schemas.recent_activity.parse(args)} as const;
    case "my_tasks": return {kind:toolName,...schemas.my_tasks.parse(args)} as const;
    case "list_tasks": return {kind:toolName,...schemas.list_tasks.parse(args)} as const;
    case "project_status": return {kind:toolName,...schemas.project_status.parse(args)} as const;
    case "workspace_summary": return {kind:toolName,...schemas.workspace_summary.parse(args)} as const;
    case "change_task_status": return {kind:toolName,...schemas.change_task_status.parse(args)} as const;
    case "prepare_task": {
      const d=schemas.prepare_task.parse(args);
      return {kind:toolName,...d,priority:d.priority??"MEDIUM",dueDate:d.dueDate??"",description:d.description??""} as const;
    }
    default: throw new Error("Unknown workspace tool");
  }
}
export type AssistantIntent = ReturnType<typeof parseAssistantToolCall>;
