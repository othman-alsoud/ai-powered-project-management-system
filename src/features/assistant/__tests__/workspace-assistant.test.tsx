import { LanguageProvider } from "@/features/i18n/language";
import { createElement } from "react";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { WorkspaceAssistant, ConfirmationCard } from "../workspace-assistant";
vi.mock("../actions", () => ({ askAssistant: vi.fn() }));
vi.mock("@/features/tasks/actions", () => ({
  createTaskAction: vi.fn(),
  updateTaskAction: vi.fn(),
  updateTaskStatusAction: vi.fn(),
}));
const draft = {
  title: "Review",
  projectId: "",
  priority: "HIGH" as const,
  assignedToId: null,
  dueDate: "2026-12-20",
  description: "المراجعة",
};
const options = {
  projects: [{ id: "p", name: "Web", status: "ACTIVE" as const }],
  members: [{ id: "a", name: "Alice", role: "MEMBER" as const }],
};
it("renders Arabic controls and keeps underlying values and user content unchanged", () => {
  const manager = { role: "MANAGER" as const, options };
  const html = render(
    <LanguageProvider locale="ar">
      <WorkspaceAssistant teamId="team" name="Alice" {...manager} />
      <ConfirmationCard
        proposal={{ type: "draft", draft }}
        {...manager}
        busy={false}
        onChange={vi.fn()}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    </LanguageProvider>,
  );
  for (const label of [
    "فتح مساعد مساحة العمل",
    "العنوان",
    "المشروع",
    "الأولوية",
    "تاريخ الاستحقاق",
    "إنشاء مهمة",
    "إلغاء",
  ])
    expect(html).toContain(label);
  expect(html).toContain('value="HIGH" selected="">عالية');
  expect(html).toContain('value="Review"');
  expect(html).toContain("Alice");
  expect(html).toContain("المراجعة");
});

it("starts with a closed, accessible launcher", () => {
  const html = render(
    createElement(WorkspaceAssistant, { teamId: "team", name: "Alice", role: "MEMBER", options: null }),
  );
  for (const token of [
    'aria-expanded="false"',
    'aria-haspopup="dialog"',
    "min-h-11",
    "min-w-11",
    "motion-reduce:transition-none",
  ])
    expect(html).toContain(token);
  expect(html).not.toMatch(/role="dialog"|role="log"|rounded-2xl|teal-600/);
});
it("provides all editable draft fields only to managers and owners", () => {
  const props = {
    proposal: { type: "draft" as const, draft },
    options,
    busy: false,
    onChange: vi.fn(),
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
  };
  const html = render(createElement(ConfirmationCard, { ...props, role: "MANAGER" }));
  for (const field of ["Title", "Project", "Priority", "Due date", "Assignee", "Description", "Create task"])
    expect(html).toContain(field);
  expect(render(createElement(ConfirmationCard, { ...props, role: "MEMBER" }))).toBe("");
});
it("uses the shared focus helpers and directional messages", () => {
  const src = readFileSync("src/features/assistant/workspace-assistant.tsx", "utf8");
  for (const token of [
    "getFocusableElements(",
    "trapFocusOnKeyDown(",
    "Escape",
    'dir="auto"',
    "Show overdue tasks",
    "Show my assigned tasks",
    "rounded-lg",
  ])
    expect(src).toContain(token);
  expect(src).not.toMatch(/teal-600|rounded-2xl/);
});
vi.mock("@/features/projects/actions", () => ({
  createProjectAction: vi.fn(),
  updateProjectAction: vi.fn(),
  updateProjectStatusAction: vi.fn(),
}));
vi.mock("@/features/comments/actions", () => ({ createCommentAction: vi.fn() }));
const project = {
  name: "Web",
  description: "Shop",
  status: "ACTIVE",
  startDate: "2026-01-01",
  endDate: "2026-12-31",
} as const;
const projectFields = ["Name", "Description", "Status", "Start date", "End date"];
const managementCases = [
  [{ type: "project_draft", draft: project }, [...projectFields, "Create project"]],
  [
    { type: "project_update", draft: { ...project, projectId: "p", currentName: "Old" } },
    [...projectFields, "Save project"],
  ],
  [
    { type: "project_status", projectId: "p", name: "Web", status: "COMPLETED" },
    ["Web", "COMPLETED", "notif", "Update project status"],
  ],
  [
    { type: "project_status", projectId: "p", name: "Web", status: "CANCELLED" },
    ["Web", "CANCELLED", "notif", "Update project status"],
  ],
  [
    { type: "task_update", draft: { ...draft, taskId: "t", currentTitle: "Old", status: "TODO" } },
    ["Title", "Project", "Description", "Status", "Priority", "Due date", "Assignee", "Save task"],
  ],
] as const;
const callbacks = { busy: false, onChange: vi.fn(), onConfirm: vi.fn(), onCancel: vi.fn() };
for (const [proposal, fields] of managementCases) {
  it("restricts " + proposal.type + " to owners and managers", () => {
    for (const role of ["OWNER", "MANAGER", "MEMBER"] as const) {
      const html = render(createElement(ConfirmationCard, { ...callbacks, proposal, role, options }));
      if (role === "MEMBER") expect(html).toBe("");
      else for (const field of fields) expect(html).toContain(field);
    }
  });
}
it.each(["MEMBER", "MANAGER", "OWNER"] as const)(
  "allows editable comments without management options for %s",
  (role) => {
    const proposal = {
      type: "comment" as const,
      comment: { taskId: "t", taskTitle: "Login", content: "Ready" },
    };
    const html = render(createElement(ConfirmationCard, { ...callbacks, proposal, role, options: null }));
    for (const field of ["Login", "Comment", "textarea", "Ready", "Post comment"])
      expect(html).toContain(field);
  },
);
