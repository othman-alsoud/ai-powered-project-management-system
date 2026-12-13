"use client";

import Link from "next/link";
import { MessagesSquare, Send, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { TeamRole } from "@/generated/prisma/client";
import { getFocusableElements, trapFocusOnKeyDown } from "@/components/ui/modal-dialog";
import { createTaskAction, updateTaskStatusAction } from "@/features/tasks/actions";
import type { TeamTaskProjectOption } from "@/features/tasks/server";
import { TASK_PRIORITY_VALUES, TASK_STATUS_LABELS, TASK_TITLE_MAX_LENGTH, TASK_DESCRIPTION_MAX_LENGTH } from "@/features/tasks/validation";
import { askAssistant, type AssistantAnswer, type ChatTurn, type AssistantDraftPayload } from "./actions";

export type AssistantMemberOption = { id: string; name: string | null; role: TeamRole };
type Options = { projects: TeamTaskProjectOption[]; members: AssistantMemberOption[] } | null;
type Proposal = Extract<AssistantAnswer, { type: "draft" | "status" }>;
type Entry = ChatTurn & { rows?: Extract<AssistantAnswer, { type: "matches" }>["rows"] };

const control = "min-h-11 min-w-11 rounded-lg border px-3 text-sm motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 dark:focus-visible:ring-teal-400";
const field = control + " w-full border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900";
const primary = control + " border-teal-700 bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50";
const secondary = control + " border-slate-300 bg-white hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800";

export function ConfirmationCard({ proposal, role, options, busy, onDraftChange, onConfirm, onCancel }: {
  proposal: Proposal; role: TeamRole; options: Options; busy: boolean;
  onDraftChange: (draft: AssistantDraftPayload) => void; onConfirm: (value: Proposal) => void; onCancel: () => void;
}) {
  const draft = proposal.type === "draft" ? proposal.draft : null;
  const cancel = <button type="button" disabled={busy} onClick={onCancel} className={secondary}>Cancel</button>;
  if (proposal.type === "status") return <div className="space-y-2">
    <p dir="auto">{proposal.title} → {TASK_STATUS_LABELS[proposal.status]}</p>
    <div className="flex gap-2"><button className={primary} disabled={busy} onClick={() => onConfirm(proposal)}>Update status</button>{cancel}</div>
  </div>;
  if (!draft || role === "MEMBER" || !options) return null;
  return <form className="grid gap-2 rounded-lg border border-slate-300 p-3 text-sm dark:border-slate-700"
    onSubmit={e => { e.preventDefault(); onConfirm({ type: "draft", draft }); }}>
    <label>Title<input dir="auto" className={field} required maxLength={TASK_TITLE_MAX_LENGTH} value={draft.title} onChange={e => onDraftChange({...draft,title:e.target.value})}/></label>
    <label>Project<select aria-label="Project" className={field} required value={draft.projectId} onChange={e => onDraftChange({...draft,projectId:e.target.value})}>
      <option value="">Select project</option>{options.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select></label>
    <label>Description<textarea dir="auto" className={field} maxLength={TASK_DESCRIPTION_MAX_LENGTH} value={draft.description} onChange={e => onDraftChange({...draft,description:e.target.value})}/></label>
    <div className="grid grid-cols-2 gap-2">
      <label>Priority<select className={field} value={draft.priority} onChange={e => onDraftChange({...draft,priority:e.target.value as typeof draft.priority})}>
        {TASK_PRIORITY_VALUES.map(p => <option key={p}>{p}</option>)}</select></label>
      <label>Due date<input type="date" className={field} value={draft.dueDate} onChange={e => onDraftChange({...draft,dueDate:e.target.value})}/></label>
    </div>
    <label>Assignee<select className={field} value={draft.assignedToId ?? ""} onChange={e => onDraftChange({...draft,assignedToId:e.target.value || null})}>
      <option value="">Unassigned</option>{options.members.map(m => <option key={m.id} value={m.id}>{m.name ?? "Unnamed member"} · {m.role}</option>)}
    </select></label>
    <div className="flex gap-2"><button className={primary} disabled={busy || !draft.title.trim() || !draft.projectId}>Create task</button>{cancel}</div>
  </form>;
}

export function WorkspaceAssistant({ teamId, name, role, options }: { teamId:string; name:string|null; role:TeamRole; options:Options }) {
  const [open,setOpen] = useState(false);
  const [entries,setEntries] = useState<Entry[]>([]);
  const [input,setInput] = useState("");
  const [busy,setBusy] = useState(false);
  const [proposal,setProposal] = useState<Proposal | null>(null);
  const [arabic,setArabic] = useState(false);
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
      if (event.key === "Escape") { event.preventDefault(); setOpen(false); }
      if (event.key === "Tab" && panel.current) trapFocusOnKeyDown(event,getFocusableElements(panel.current),document.activeElement,panel.current);
    }
    document.addEventListener("keydown",keydown,true);
    return () => { document.removeEventListener("keydown",keydown,true); trigger?.focus(); };
  }, [open]);
  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [entries,busy,open]);

  function reply(content:string, rows?: Entry["rows"]) {
    setEntries(old => [...old,{role:"assistant",content,rows}]);
  }
  async function send(text:string) {
    if (lock.current || !text.trim()) return;
    lock.current = true;
    setBusy(true); setInput(""); setProposal(null);
    const ar = /\p{Script=Arabic}/u.test(text);
    setArabic(ar);
    const history = entries.slice(-16).map(({role,content,rows}) => ({role,content:[content,...(rows??[]).map(r=>r.label)].join("\n").slice(0,1600)}));
    setEntries(old => [...old,{role:"user",content:text}]);
    try {
      const answer = await askAssistant(teamId,text,history);
      if (answer.type === "message") reply(answer.message);
      else if (answer.type === "matches") reply(answer.summary,answer.rows);
      else if (answer.type === "draft" && (!options?.projects.length || role === "MEMBER")) reply(ar?"إنشاء مهمة غير متاح هنا.":"Task creation is unavailable here.");
      else {
        const title = answer.type === "draft" ? answer.draft.title : answer.title;
        reply(ar ? `راجع التغيير المقترح للمهمة «${title}».` : `Review the proposed change for “${title}”.`);
        setProposal(answer);
      }
    } catch { reply(ar?"تعذر إرسال الطلب.":"Could not send your request."); }
    finally { lock.current=false; setBusy(false); }
  }
  async function confirm(value:Proposal) {
    if (lock.current || !proposal || (value.type === "draft" && role === "MEMBER")) return;
    lock.current=true; setBusy(true);
    try {
      const result = value.type === "draft"
        ? await createTaskAction(teamId,{...value.draft,dueDate:value.draft.dueDate || null})
        : await updateTaskStatusAction(teamId,{taskId:value.taskId,status:value.status});
      if (result.success) {
        setProposal(null);
        reply(value.type === "draft" ? (arabic?"تم إنشاء المهمة.":"Task created.") : (arabic?"تم تحديث حالة المهمة.":"Task status updated."));
      } else reply(result.error);
    } catch { setProposal(null); reply(arabic?"تحقق من لوحة المهام قبل إعادة المحاولة.":"Check the task board before retrying."); }
    finally { lock.current=false; setBusy(false); }
  }
  return <>
    <button ref={launcher} aria-haspopup="dialog" aria-expanded={open} aria-controls={open?dialogId:undefined}
      aria-label="Open workspace assistant" onClick={()=>setOpen(true)} className={primary+" fixed bottom-6 left-4 z-40 grid place-items-center shadow-md md:left-auto md:right-6"}>
      <MessagesSquare aria-hidden="true" size={20}/>
    </button>
    {open && <div className="fixed inset-0 z-50 bg-slate-950/40">
      <div ref={panel} id={dialogId} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Workspace assistant"
        className="absolute bottom-4 left-4 flex h-[min(36rem,calc(100dvh-2rem))] w-[min(26rem,calc(100vw-2rem))] flex-col rounded-lg border border-slate-300 bg-white shadow-md md:left-auto md:right-6 dark:border-slate-700 dark:bg-slate-900">
        <header className="flex items-center gap-3 border-b border-slate-200 p-3 dark:border-slate-700"><MessagesSquare className="text-teal-700 dark:text-teal-400" aria-hidden="true"/>
          <div className="min-w-0 flex-1"><h2 className="font-semibold">Workspace assistant</h2><p className="truncate text-xs">{name} · {role.toLowerCase()}</p></div>
          <button aria-label="Close chat" className={secondary} onClick={()=>setOpen(false)}><X size={16}/></button>
        </header>
        <div ref={transcript} className="min-h-0 flex-1 space-y-3 overflow-auto p-3 text-sm">
          {!entries.length && <div className="flex flex-wrap gap-2">{["Show my assigned tasks","Show overdue tasks"].map(t=><button key={t} className={secondary} onClick={()=>send(t)}>{t}</button>)}</div>}
          <div role="log" aria-label="Conversation" className="space-y-2">
            {entries.map((e,i)=><div key={i} className={e.role==="user"?"ml-auto w-fit max-w-[90%] rounded-lg bg-teal-700 px-3 py-2 text-white":"w-fit rounded-lg bg-slate-100 px-3 py-2 dark:bg-slate-800"}>
              <p dir="auto" className="whitespace-pre-wrap break-words"><span className="sr-only">{e.role}: </span>{e.content}</p>
              {e.rows?.map((r,j)=><Link key={j} href={r.href} dir="auto" className={control+" mt-1 flex items-center underline"}>{r.label}</Link>)}
            </div>)}
          </div>
          {proposal && <ConfirmationCard proposal={proposal} role={role} options={options} busy={busy} onDraftChange={draft=>setProposal({type:"draft",draft})} onConfirm={confirm} onCancel={()=>{setProposal(null);reply(arabic?"تم الإلغاء.":"Cancelled.");}}/>}
          {busy && <p role="status">{arabic?"جارٍ المعالجة…":"Working…"}</p>}
        </div>
        <form className="flex gap-2 border-t border-slate-200 p-3 dark:border-slate-700" onSubmit={e=>{e.preventDefault();void send(input);}}>
          <input ref={composer} aria-label="Message" className={field+" min-w-0 flex-1"} dir="auto" maxLength={1200} value={input} placeholder="Message the assistant…" onChange={e=>setInput(e.target.value)}/>
          <button aria-label="Send message" className={primary} disabled={busy || !input.trim()}><Send size={16}/></button>
        </form>
      </div>
    </div>}
  </>;
}
