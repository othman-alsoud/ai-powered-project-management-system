import {expect,it} from "vitest";
import {getAssistantToolsForRole,parseAssistantToolCall as parse} from "../intent";
import {buildSystemInstructions} from "../prompts";
it("limits creation to managers and owners",()=>{
  expect(getAssistantToolsForRole("MEMBER").map(t=>t.name).sort()).toEqual(["change_task_status","list_tasks","my_tasks","project_status","workspace_summary"]);
  for(const role of ["OWNER","MANAGER"] as const) expect(getAssistantToolsForRole(role).map(t=>t.name)).toContain("prepare_task");
});
it("accepts a complete draft",()=>{
  const data={title:"Fix checkout",project:"Store",description:"Review flow",priority:"HIGH",dueDate:"2026-12-20",assignee:"Ahmad"};
  expect(parse("prepare_task",JSON.stringify(data))).toMatchObject(data);
  expect(parse("prepare_task",'{"title":"Review","dueDate":null}')).toMatchObject({priority:"MEDIUM",dueDate:""});
});
it.each([["delete_task",{}],["prepare_task",{title:" "}],["project_status",{name:""}],
  ...["next friday","2026-99-99","2026-02-30"].map((d):[string, Record<string, string>]=>["prepare_task",{title:"T",dueDate:d}]),
  ["prepare_task",{title:"T",priority:"urgent"}],["prepare_task",{title:"T",assignedToId:"foreign"}],
  ["project_status",{name:"Login",teamId:"foreign"}],["my_tasks",{userId:"foreign"}]
])("rejects invalid calls %s %j",(name,data)=>expect(()=>parse(String(name),JSON.stringify(data))).toThrow());
it("limits context to safe names and grounds workspace replies",()=>{
 const prompt=buildSystemInstructions({userName:"Alice",teamName:"Team",role:"MEMBER",todayUtc:"2026-12-13",projectNames:["Store"],memberNames:["Ahmad","hidden@example.org"]});
 for(const fragment of ["Arabic or English","off-topic","confirmation","2026-12-13","Store","Ahmad","live"]) expect(prompt).toContain(fragment);
 expect(prompt).not.toContain("hidden@example.org");
});
it("removes labeled credentials and secret URLs from outbound text",async()=>{
 const {publicText}=await import("../prompts");
 const sanitized=publicText("GEMINI_API_KEY=private-123 password=hidden postgres://user:dbpass@host/db");
 for(const secret of ["private-123","hidden","dbpass"]) expect(sanitized).not.toContain(secret);
});
