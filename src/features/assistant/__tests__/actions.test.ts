import { beforeEach, expect, it, vi } from "vitest";
import { askAssistant } from "../actions";
const m = vi.hoisted(() => ({
  comments: vi.fn(),
  activity: vi.fn(),
  auth: vi.fn(),
  team: vi.fn(),
  config: vi.fn(),
  call: vi.fn(),
  projects: vi.fn(),
  members: vi.fn(),
  tasks: vi.fn(),
  count: vi.fn(),
}));
vi.mock("@/features/auth/server", () => ({ getActionUser: m.auth }));
vi.mock("@/features/teams/server", () => ({ getTeamById: m.team }));
vi.mock("@/features/comments/server", () => ({ queryActiveTaskComments: m.comments }));
vi.mock("@/features/activity/server", () => ({ queryTeamActivityFeed: m.activity }));
vi.mock("@/features/activity/formatters", () => ({
  formatActivityEntry: (_item: unknown, locale: string) => ({
    summary: locale === "ar" ? "أنشأ مهمة Login" : `updated private@example.org /teams/${id}/projects/${id}`,
  }),
}));
vi.mock("../provider", () => ({ resolveAssistantProvider: m.config, callAssistantProvider: m.call }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    project: { findMany: m.projects },
    teamMember: { findMany: m.members },
    task: { findMany: m.tasks, count: m.count },
  },
}));
const id = "12345678-1234-4234-8234-123456789abc";
const scope = { teamId: id, deletedAt: null, team: { deletedAt: null }, project: { deletedAt: null } };
const project = { name: "Store", id: "p" },
  member = { user: { id: "a", name: "Ahmad", email: "hidden@example.org" } };
const emit = (name: string, data: unknown) =>
  m.call.mockResolvedValue({ ok: true, kind: "tool_call", name, argumentsJson: JSON.stringify(data) });
beforeEach(() => {
  vi.resetAllMocks();
  m.config.mockReturnValue({ kind: "gemini" });
  m.auth.mockResolvedValue({ id: "actor", name: "Sam", email: "actor@example.org" });
  m.team.mockResolvedValue({ team: { name: "Team" }, membership: { role: "MANAGER" } });
  m.projects.mockResolvedValue([project]);
  m.members.mockResolvedValue([member]);
  m.tasks.mockResolvedValue([]);
  m.count.mockResolvedValue(3);
});
it("rejects invalid UUID, anonymous and removed callers before data or provider access", async () => {
  expect((await askAssistant("bad", "test")).type).toBe("message");
  expect(m.auth).not.toHaveBeenCalled();
  m.auth.mockResolvedValueOnce(null);
  expect((await askAssistant(id, "test")).type).toBe("message");
  expect(m.team).not.toHaveBeenCalled();
  m.team.mockResolvedValueOnce(null);
  expect((await askAssistant(id, "test")).type).toBe("message");
  expect(m.team).toHaveBeenCalledWith(id, "actor");
  expect(m.projects).not.toHaveBeenCalled();
  expect(m.call).not.toHaveBeenCalled();
});
it("resolves editable rich fields and sanitizes model context and messages", async () => {
  emit("prepare_task", {
    title: "Pay",
    project: "Store",
    assignee: "Ahmad",
    dueDate: "2026-12-20",
    priority: "HIGH",
    description: "Review",
  });
  expect(await askAssistant(id, "contact hidden@example.org")).toEqual({
    type: "draft",
    draft: {
      title: "Pay",
      projectId: "p",
      assignedToId: "a",
      dueDate: "2026-12-20",
      priority: "HIGH",
      description: "Review",
    },
  });
  expect(JSON.stringify(m.call.mock.calls)).not.toContain("@example.org");
});
it.each([true, false])("does not guess missing or duplicate names (%s)", async (duplicates) => {
  m.projects.mockResolvedValue(duplicates ? [project, project] : []);
  m.members.mockResolvedValue(duplicates ? [member, member] : []);
  emit("prepare_task", { title: "Pay", project: "Store", assignee: "Ahmad", dueDate: "2026-99-99" });
  expect(await askAssistant(id, "create")).toMatchObject({
    type: "draft",
    draft: { projectId: "", assignedToId: null, dueDate: "" },
  });
});
it("checks role again after model selection and restricts member status changes", async () => {
  m.team.mockResolvedValue({ team: { name: "Team" }, membership: { role: "MEMBER" } });
  emit("prepare_task", { title: "No" });
  expect((await askAssistant(id, "Create")).type).toBe("message");
  expect(m.call.mock.calls[0][0].tools.map((t: { name: string }) => t.name)).not.toContain("prepare_task");
  emit("change_task_status", { name: "Login", status: "DONE" });
  await askAssistant(id, "Move Login");
  expect(m.tasks.mock.lastCall?.[0].where).toMatchObject({ ...scope, assignedToId: "actor" });
});
it("scopes filtered lists, own tasks, summaries and projects", async () => {
  emit("list_tasks", { due: "overdue", priority: "HIGH" });
  await askAssistant(id, "overdue");
  expect(m.tasks.mock.lastCall?.[0].where).toMatchObject({
    ...scope,
    priority: "HIGH",
    status: { not: "DONE" },
    dueDate: { lt: expect.any(Date) },
  });
  emit("my_tasks", {});
  await askAssistant(id, "mine");
  expect(m.tasks.mock.lastCall?.[0].where).toMatchObject({ ...scope, assignedToId: "actor" });
  emit("project_status", { name: "Store" });
  await askAssistant(id, "Store status");
  expect(m.projects.mock.lastCall?.[0].where).toMatchObject({
    teamId: id,
    deletedAt: null,
    team: { deletedAt: null },
  });
  emit("workspace_summary", {});
  await askAssistant(id, "summary");
  expect(m.count.mock.calls[0][0].where).toMatchObject(scope);
});
it("rejects invalid history and sanitizes configuration, rate limit and parse failures", async () => {
  expect((await askAssistant(id, " ")).type).toBe("message");
  await askAssistant(id, "hi", Array(17).fill({ role: "user", content: "x" }));
  expect(m.call).not.toHaveBeenCalled();
  m.config.mockReturnValueOnce(null);
  expect((await askAssistant(id, "hi")).type).toBe("message");
  m.call.mockResolvedValueOnce({ ok: false, errorCode: "RATE_LIMIT" });
  expect(await askAssistant(id, "hello")).toMatchObject({
    type: "message",
    message: expect.stringMatching(/limit/i),
  });
  m.call.mockResolvedValueOnce({
    ok: true,
    kind: "tool_call",
    name: "delete_task",
    argumentsJson: "secret-malformed",
  });
  expect(JSON.stringify(await askAssistant(id, "hello"))).not.toContain("secret-malformed");
});

it.each([
  ["unassigned", null],
  ["ahmad", "a"],
])("filters tasks for %s", async (assignee, expected) => {
  emit("list_tasks", { assignee });
  await askAssistant(id, "list");
  expect(m.tasks.mock.lastCall?.[0].where).toMatchObject({ ...scope, assignedToId: expected });
});
it("clarifies missing or duplicate members without listing tasks", async () => {
  for (const users of [[], [member, member]]) {
    m.members.mockResolvedValue(users);
    emit("list_tasks", { assignee: "Ahmad" });
    expect(await askAssistant(id, "filter")).toMatchObject({
      type: "message",
      message: expect.stringMatching(/member/i),
    });
  }
  expect(m.tasks).not.toHaveBeenCalled();
});
it.each(["task_comments", "recent_activity"])(
  "redacts %s and makes only one synthesis attempt",
  async (name) => {
    m.tasks.mockResolvedValue([{ id: "t", title: "Login" }]);
    m.comments.mockResolvedValue({
      comments: [
        {
          author: { name: "user@example.org" },
          content: `updated private@example.org /teams/${id}/projects/${id}`,
        },
      ],
    });
    m.activity.mockResolvedValue({ items: [{ actor: { name: "user@example.org" } }] });
    m.call
      .mockResolvedValueOnce({
        ok: true,
        kind: "tool_call",
        name,
        argumentsJson: JSON.stringify(
          name === "recent_activity" ? { project: "store" } : { taskTitle: "Login" },
        ),
      })
      .mockResolvedValueOnce({ ok: false, errorCode: "RATE_LIMIT" });
    const answer = await askAssistant(id, "summary");
    expect(m.call).toHaveBeenCalledTimes(2);
    expect(m.call.mock.calls[1][0].tools).toEqual([]);
    expect(JSON.stringify([answer, m.call.mock.calls[1]])).not.toContain("@example.org");
    expect(JSON.stringify([answer, m.call.mock.calls[1]])).not.toContain(id);
    expect(answer).toMatchObject({ type: "message", message: expect.stringContaining("updated") });
    if (name === "recent_activity")
      expect(m.activity).toHaveBeenCalledWith(id, { projectId: "p", limit: 10 });
    else expect(m.comments).toHaveBeenCalledWith(id, "t");
  },
);
it("returns a synthesized comment read and drafts a member comment only for a unique task", async () => {
  m.team.mockResolvedValue({ team: { name: "Team" }, membership: { role: "MEMBER" } });
  const task = { id: "t", title: "Login" };
  m.tasks.mockResolvedValue([task]);
  m.comments.mockResolvedValue({ comments: [{ author: { name: "Ali" }, content: "Done" }] });
  m.call
    .mockResolvedValueOnce({
      ok: true,
      kind: "tool_call",
      name: "task_comments",
      argumentsJson: '{"taskTitle":"Login"}',
    })
    .mockResolvedValueOnce({ ok: true, kind: "text", text: "Reviewed" });
  expect(await askAssistant(id, "summarize")).toEqual({ type: "message", message: "Reviewed" });
  emit("prepare_comment", { taskTitle: "Login", content: "Ready" });
  expect(await askAssistant(id, "comment")).toEqual({
    type: "comment",
    comment: { taskId: "t", taskTitle: "Login", content: "Ready" },
  });
  expect(m.tasks.mock.lastCall?.[0].where).toMatchObject(scope);
  m.tasks.mockResolvedValue([task, task]);
  expect((await askAssistant(id, "comment")).type).toBe("message");
});

const savedProject = {
  ...project,
  description: "Shop",
  status: "ACTIVE",
  startDate: new Date("2026-10-10"),
  endDate: new Date("2026-12-12"),
};
it.each(["prepare_project", "prepare_project_update", "change_project_status", "prepare_task_update"])(
  "refuses forced %s for MEMBER before parsing",
  async (name) => {
    m.team.mockResolvedValue({ team: { name: "Team" }, membership: { role: "MEMBER" } });
    emit(name, {});
    expect(await askAssistant(id, "change")).toMatchObject({
      type: "message",
      message: expect.stringMatching(/owner/i),
    });
    expect(await askAssistant(id, "تعديل")).toMatchObject({
      type: "message",
      message: expect.stringContaining("المالك"),
    });
    expect(m.tasks).not.toHaveBeenCalled();
  },
);
it.each(["OWNER", "MANAGER"])("prepares projects for %s and rejects invalid dates", async (role) => {
  m.team.mockResolvedValue({ team: { name: "Team" }, membership: { role } });
  emit("prepare_project", { name: "New" });
  expect(await askAssistant(id, "create")).toEqual({
    type: "project_draft",
    draft: { name: "New", description: "", status: "PLANNING", startDate: "", endDate: "" },
  });
  for (const endDate of ["2026-02-30", "2026-01-01"]) {
    emit("prepare_project", { name: "New", startDate: "2026-02-10", endDate });
    expect(await askAssistant(id, "create")).toMatchObject({
      type: "message",
      message: expect.stringMatching(/date/i),
    });
  }
});
it("merges persisted project fields, checks the resulting dates and drafts status changes", async () => {
  m.projects.mockResolvedValue([savedProject]);
  emit("prepare_project_update", { projectName: "store", name: "Shop" });
  expect(await askAssistant(id, "edit")).toEqual({
    type: "project_update",
    draft: {
      projectId: "p",
      currentName: "Store",
      name: "Shop",
      description: "Shop",
      status: "ACTIVE",
      startDate: "2026-10-10",
      endDate: "2026-12-12",
    },
  });
  expect(m.projects.mock.lastCall?.[0].where).toMatchObject({ teamId: id, deletedAt: null });
  emit("prepare_project_update", { projectName: "Store", startDate: "2027-01-01" });
  expect(await askAssistant(id, "edit")).toMatchObject({
    type: "message",
    message: expect.stringMatching(/date/i),
  });
  emit("change_project_status", { name: "store", status: "COMPLETED" });
  expect(await askAssistant(id, "finish")).toEqual({
    type: "project_status",
    projectId: "p",
    name: "Store",
    status: "COMPLETED",
  });
  for (const matches of [[], [project, project]]) {
    m.projects.mockResolvedValue(matches);
    expect((await askAssistant(id, "finish")).type).toBe("message");
    emit("prepare_project_update", { projectName: "Store", name: "Shop" });
    expect((await askAssistant(id, "edit")).type).toBe("message");
    emit("change_project_status", { name: "store", status: "COMPLETED" });
  }
});
it("preserves omitted task fields, moves, reassigns and explicitly clears assignees", async () => {
  const task = {
    id: "t",
    title: "Login",
    projectId: "old",
    priority: "LOW",
    status: "TODO",
    assignedToId: "b",
    description: "Details",
    dueDate: new Date("2026-11-10"),
  };
  m.tasks.mockResolvedValue([task]);
  emit("prepare_task_update", { taskTitle: "Login", priority: "HIGH" });
  expect(await askAssistant(id, "edit")).toEqual({
    type: "task_update",
    draft: {
      taskId: "t",
      currentTitle: "Login",
      title: "Login",
      projectId: "old",
      priority: "HIGH",
      status: "TODO",
      assignedToId: "b",
      description: "Details",
      dueDate: "2026-11-10",
    },
  });
  expect(m.tasks.mock.lastCall?.[0].where).toMatchObject(scope);
  for (const assignee of ["unassigned", "", "Ahmad"]) {
    emit("prepare_task_update", { taskTitle: "Login", targetProject: "store", assignee, dueDate: null });
    expect(await askAssistant(id, "edit")).toMatchObject({
      type: "task_update",
      draft: { projectId: "p", assignedToId: assignee === "Ahmad" ? "a" : null, dueDate: "" },
    });
  }
  for (const change of [{ targetProject: "unknown" }, { assignee: "unknown" }]) {
    emit("prepare_task_update", { taskTitle: "Login", ...change });
    expect((await askAssistant(id, "edit")).type).toBe("message");
  }
  m.tasks.mockResolvedValue([task, task]);
  emit("prepare_task_update", { taskTitle: "Login", title: "New" });
  expect((await askAssistant(id, "edit")).type).toBe("message");
});

it("uses the request language for status labels and retains project and task names", async () => {
  m.projects.mockResolvedValue([{ ...project, status: "ACTIVE" }]);
  emit("project_status", { name: "Store" });
  expect(await askAssistant(id, "ما حالة مشروع Store؟")).toMatchObject({
    type: "matches",
    rows: [{ label: "Store · نشط" }],
  });
  m.tasks.mockResolvedValue([{ title: "Done", status: "IN_PROGRESS", project }]);
  emit("list_tasks", {});
  expect(await askAssistant(id, "اعرض المهام")).toMatchObject({
    type: "matches",
    rows: [{ label: "Done · Store · قيد التنفيذ" }],
  });
  expect(await askAssistant(id, "List tasks")).toMatchObject({
    type: "matches",
    rows: [{ label: "Done · Store · In Progress" }],
  });
});

it.each(["task_comments", "recent_activity"])("preserves Arabic %s fallback and original user text", async (name) => {
  m.tasks.mockResolvedValue([{ id: "t", title: "Login" }]);
  m.comments.mockResolvedValue({
    comments: [{ author: { name: "Deleted User", id: null }, content: "Keep this text" }],
  });
  m.activity.mockResolvedValue({ items: [{ actor: { name: "Deleted User", isDeleted: true } }] });
  m.call.mockResolvedValueOnce({
    ok: true, kind: "tool_call", name,
    argumentsJson: JSON.stringify(name === "recent_activity" ? {} : { taskTitle: "Login" }),
  }).mockResolvedValueOnce({ ok: false, errorCode: "RATE_LIMIT" });
  const result = await askAssistant(id, "اعرض آخر التحديثات");
  expect(result).toEqual({
    type: "message",
    message: name === "recent_activity" ? "• مستخدم محذوف أنشأ مهمة Login" : "• مستخدم محذوف: Keep this text",
  });
  expect(m.call.mock.calls[1][0].messages[0].content).toContain("مستخدم محذوف");
});
