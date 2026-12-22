import {expect,it} from "vitest";
import {getAssistantToolsForRole,parseAssistantToolCall as parse} from "../intent";
import {buildSystemInstructions} from "../prompts";
it("limits creation to managers and owners",()=>{
  expect(getAssistantToolsForRole("MEMBER").map(t=>t.name).sort()).toEqual(["change_task_status","list_tasks","my_tasks","prepare_comment","project_status","recent_activity","task_comments","workspace_summary"]);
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

it("publishes exactly the permitted expansion tools",()=>{
 for(const role of ["MANAGER","OWNER"] as const){
  const tools=getAssistantToolsForRole(role);
  expect(tools).toHaveLength(13);
  expect(tools.map(t=>t.name)).toEqual(expect.arrayContaining(["prepare_project","prepare_project_update","change_project_status","prepare_task_update","prepare_task"]));
  expect(tools.some(t=>t.name.includes("delete"))).toBe(false);
 }
});
it("validates project dates, filters and targets",()=>{
 expect(parse("prepare_project",'{"name":"Mobile App","status":"ACTIVE","startDate":"2026-12-20","endDate":"2027-01-15"}')).toMatchObject({description:"",status:"ACTIVE"});
 expect(parse("prepare_project",'{"name":"Store"}')).toMatchObject({status:"PLANNING",startDate:"",endDate:""});
 expect(parse("list_tasks",'{"assignee":"unassigned"}')).toMatchObject({assignee:"unassigned"});
 expect(parse("prepare_task_update",'{"taskTitle":"Login","assignee":null}')).toMatchObject({assignee:null});
 expect(parse("prepare_comment",'{"taskTitle":"Login","content":"OK"}')).toMatchObject({content:"OK"});
 for(const [tool,args] of [
  ["prepare_project",{name:"X",startDate:"2026-12-20",endDate:"2026-12-01"}],
  ["prepare_project_update",{projectName:"X",startDate:"2026-02-30"}],
  ["prepare_project_update",{projectName:"X",teamId:"foreign"}],
  ["change_project_status",{name:"",status:"ACTIVE"}],
  ["change_project_status",{name:"X",status:"INVALID"}],
  ["prepare_task_update",{taskTitle:"X",assignedToId:"foreign"}],
  ["prepare_comment",{taskTitle:"X",content:"ok",taskId:"foreign"}],
 ] as const) expect(()=>parse(tool,JSON.stringify(args))).toThrow();
 const instructions=buildSystemInstructions({userName:null,role:"MEMBER",teamName:"Test",todayUtc:"2026-12-17",projectNames:[],memberNames:[]});
 expect(instructions).toMatch(/owners and managers only/i);
 expect(instructions).toMatch(/deletion.*UI only/i);
});
