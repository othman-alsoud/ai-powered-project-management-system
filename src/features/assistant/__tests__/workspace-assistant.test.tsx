import { createElement } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect,it,vi } from "vitest";
import { WorkspaceAssistant, ConfirmationCard } from "../workspace-assistant";
vi.mock("../actions",()=>({askAssistant:vi.fn()}));
vi.mock("@/features/tasks/actions",()=>({createTaskAction:vi.fn(),updateTaskStatusAction:vi.fn()}));
const draft={title:"Review",projectId:"",priority:"HIGH" as const,assignedToId:null,dueDate:"2026-12-20",description:"المراجعة"};
const options={projects:[{id:"p",name:"Web",status:"ACTIVE" as const}],members:[{id:"a",name:"Alice",role:"MEMBER" as const}]};
it("starts with a closed, accessible launcher",()=>{
 const html=render(createElement(WorkspaceAssistant,{teamId:"team",name:"Alice",role:"MEMBER",options:null}));
 for(const token of ['aria-expanded="false"','aria-haspopup="dialog"','min-h-11','min-w-11','motion-reduce:transition-none']) expect(html).toContain(token);
 expect(html).not.toMatch(/role="dialog"|role="log"|rounded-2xl|teal-600/);
});
it("provides all editable draft fields only to managers and owners",()=>{
 const props={proposal:{type:"draft" as const,draft},options,busy:false,onDraftChange:vi.fn(),onConfirm:vi.fn(),onCancel:vi.fn()};
 const html=render(createElement(ConfirmationCard,{...props,role:"MANAGER"}));
 for(const field of ["Title","Project","Priority","Due date","Assignee","Description","Create task"])expect(html).toContain(field);
 expect(render(createElement(ConfirmationCard,{...props,role:"MEMBER"}))).toBe("");
});
it("uses the shared focus helpers and directional messages",()=>{
 const src=readFileSync("src/features/assistant/workspace-assistant.tsx","utf8");
 for(const token of ["getFocusableElements(","trapFocusOnKeyDown(","Escape",'dir="auto"',"Show overdue tasks","Show my assigned tasks","rounded-lg"])expect(src).toContain(token);
 expect(src).not.toMatch(/teal-600|rounded-2xl/);
});
