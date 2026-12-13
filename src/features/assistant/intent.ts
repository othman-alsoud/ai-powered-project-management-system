import { z } from "zod";
import type { TeamRole } from "@/generated/prisma/client";
import { parseUtcDateInput } from "@/features/projects/date-utils";
import { TASK_PRIORITY_VALUES, TASK_STATUS_VALUES, TASK_DUE_FILTER_VALUES, TASK_TITLE_MAX_LENGTH, TASK_DESCRIPTION_MAX_LENGTH } from "@/features/tasks/validation";
import type { AssistantToolSpec } from "./provider";

const name = z.string().trim().min(1).max(200);
const priority = z.enum(TASK_PRIORITY_VALUES);
const status = z.enum(TASK_STATUS_VALUES);
const filters = { name:name.optional(), priority:priority.optional(), status:status.optional(), due:z.enum(TASK_DUE_FILTER_VALUES).optional(), project:name.optional() };
const schemas = {
  my_tasks:z.strictObject(filters),
  list_tasks:z.strictObject(filters),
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
  my_tasks:"List the signed-in user's assigned tasks, optionally filtered.",
  list_tasks:"Find live team tasks by title, project, due window, priority or status.",
  project_status:"Find active project records by name and report status.",
  workspace_summary:"Get current counts of active projects, tasks and overdue tasks.",
  change_task_status:"Prepare a status change for an exact task title and optional exact project name.",
  prepare_task:"Prepare a task draft. Use display names for project and assignee and YYYY-MM-DD for dueDate. Omit unspecified fields.",
};
export function getAssistantToolsForRole(role:TeamRole): AssistantToolSpec[] {
  return (Object.keys(schemas) as Array<keyof typeof schemas>).filter(k=>k!=="prepare_task" || role!=="MEMBER").map(name=>{
    const {properties,required}=z.toJSONSchema(schemas[name],{io:"input"});
    return {name,description:descriptions[name],properties:properties??{},required:required??[]};
  });
}
export function parseAssistantToolCall(toolName:string,rawArgs:string) {
  const args:unknown=JSON.parse(rawArgs);
  switch(toolName) {
    case "my_tasks": case "list_tasks": return {kind:toolName,...schemas[toolName].parse(args)} as const;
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
