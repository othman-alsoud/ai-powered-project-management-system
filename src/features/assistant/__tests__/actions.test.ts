import { beforeEach, expect, it, vi } from "vitest";
import { askAssistant } from "../actions";
const m=vi.hoisted(()=>({auth:vi.fn(),team:vi.fn(),config:vi.fn(),call:vi.fn(),projects:vi.fn(),members:vi.fn(),tasks:vi.fn(),count:vi.fn()}));
vi.mock("@/features/auth/server",()=>({getActionUser:m.auth}));
vi.mock("@/features/teams/server",()=>({getTeamById:m.team}));
vi.mock("../provider",()=>({resolveAssistantProvider:m.config,callAssistantProvider:m.call}));
vi.mock("@/lib/prisma",()=>({prisma:{project:{findMany:m.projects},teamMember:{findMany:m.members},task:{findMany:m.tasks,count:m.count}}}));
const id="12345678-1234-4234-8234-123456789abc";
const scope={teamId:id,deletedAt:null,team:{deletedAt:null},project:{deletedAt:null}};
const project={name:"Store",id:"p"},member={user:{id:"a",name:"Ahmad",email:"hidden@example.org"}};
const emit=(name:string,data:unknown)=>m.call.mockResolvedValue({ok:true,kind:"tool_call",name,argumentsJson:JSON.stringify(data)});
beforeEach(()=>{vi.resetAllMocks(); m.config.mockReturnValue({kind:"gemini"});m.auth.mockResolvedValue({id:"actor",name:"Sam",email:"actor@example.org"});
 m.team.mockResolvedValue({team:{name:"Team"},membership:{role:"MANAGER"}});m.projects.mockResolvedValue([project]);m.members.mockResolvedValue([member]);m.tasks.mockResolvedValue([]);m.count.mockResolvedValue(3);});
it("rejects invalid UUID, anonymous and removed callers before data or provider access",async()=>{
 expect((await askAssistant("bad","test")).type).toBe("message");expect(m.auth).not.toHaveBeenCalled();
 m.auth.mockResolvedValueOnce(null);expect((await askAssistant(id,"test")).type).toBe("message");expect(m.team).not.toHaveBeenCalled();
 m.team.mockResolvedValueOnce(null);expect((await askAssistant(id,"test")).type).toBe("message");
 expect(m.team).toHaveBeenCalledWith(id,"actor");expect(m.projects).not.toHaveBeenCalled();expect(m.call).not.toHaveBeenCalled();
});
it("resolves editable rich fields and sanitizes model context and messages",async()=>{
 emit("prepare_task",{title:"Pay",project:"Store",assignee:"Ahmad",dueDate:"2026-12-20",priority:"HIGH",description:"Review"});
 expect(await askAssistant(id,"contact hidden@example.org")).toEqual({type:"draft",draft:{title:"Pay",projectId:"p",assignedToId:"a",dueDate:"2026-12-20",priority:"HIGH",description:"Review"}});
 expect(JSON.stringify(m.call.mock.calls)).not.toContain("@example.org");
});
it.each([true,false])("does not guess missing or duplicate names (%s)",async duplicates=>{
 m.projects.mockResolvedValue(duplicates?[project,project]:[]);m.members.mockResolvedValue(duplicates?[member,member]:[]);
 emit("prepare_task",{title:"Pay",project:"Store",assignee:"Ahmad",dueDate:"2026-99-99"});
 expect(await askAssistant(id,"create")).toMatchObject({type:"draft",draft:{projectId:"",assignedToId:null,dueDate:""}});
});
it("checks role again after model selection and restricts member status changes",async()=>{
 m.team.mockResolvedValue({team:{name:"Team"},membership:{role:"MEMBER"}});
 emit("prepare_task",{title:"No"});expect((await askAssistant(id,"Create")).type).toBe("message");
 expect(m.call.mock.calls[0][0].tools.map((t:{name:string})=>t.name)).not.toContain("prepare_task");
 emit("change_task_status",{name:"Login",status:"DONE"});await askAssistant(id,"Move Login");
 expect(m.tasks.mock.lastCall?.[0].where).toMatchObject({...scope,assignedToId:"actor"});
});
it("scopes filtered lists, own tasks, summaries and projects",async()=>{
 emit("list_tasks",{due:"overdue",priority:"HIGH"});await askAssistant(id,"overdue");
 expect(m.tasks.mock.lastCall?.[0].where).toMatchObject({...scope,priority:"HIGH",status:{not:"DONE"},dueDate:{lt:expect.any(Date)}});
 emit("my_tasks",{});await askAssistant(id,"mine");expect(m.tasks.mock.lastCall?.[0].where).toMatchObject({...scope,assignedToId:"actor"});
 emit("project_status",{name:"Store"});await askAssistant(id,"Store status");expect(m.projects.mock.lastCall?.[0].where).toMatchObject({teamId:id,deletedAt:null,team:{deletedAt:null}});
 emit("workspace_summary",{});await askAssistant(id,"summary");expect(m.count.mock.calls[0][0].where).toMatchObject(scope);
});
it("rejects invalid history and sanitizes configuration, rate limit and parse failures",async()=>{
 expect((await askAssistant(id," ")).type).toBe("message");
 await askAssistant(id,"hi",Array(17).fill({role:"user",content:"x"}));expect(m.call).not.toHaveBeenCalled();
 m.config.mockReturnValueOnce(null);expect((await askAssistant(id,"hi")).type).toBe("message");
 m.call.mockResolvedValueOnce({ok:false,errorCode:"RATE_LIMIT"});expect(await askAssistant(id,"hello")).toMatchObject({type:"message",message:expect.stringMatching(/limit/i)});
 m.call.mockResolvedValueOnce({ok:true,kind:"tool_call",name:"delete_task",argumentsJson:"secret-malformed"});
 expect(JSON.stringify(await askAssistant(id,"hello"))).not.toContain("secret-malformed");
});
