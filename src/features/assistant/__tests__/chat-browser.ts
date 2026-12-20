// Run npm run build and then npm run test:assistant:browser to use the compiled workspace CSS.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";
import { chromium, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function run() {
  const bundle = await build({
    stdin: {
      loader: "tsx",
      resolveDir: process.cwd(),
      contents: `
      import {createRoot} from "react-dom/client";
      import {LanguageProvider,LanguageToggle} from "./src/features/i18n/language";
      import {WorkspaceAssistant} from "./src/features/assistant/workspace-assistant";
      const role=location.search.includes("member")?"MEMBER":"MANAGER";
      createRoot(document.getElementById("root")).render(<LanguageProvider><LanguageToggle /><WorkspaceAssistant teamId="team" name="Tester" role={role}
        options={role==="MEMBER"?null:{projects:[{id:"p",name:"Store"}],members:[{id:"u",name:"Ali",role:"MEMBER"}]}}/></LanguageProvider>);
    `,
    },
    jsx: "automatic",
    bundle: true,
    write: false,
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "test-actions",
        setup(b) {
          b.onResolve({ filter: /^next\/link$/ }, () => ({ path: "link", namespace: "fixture-link" }));
          b.onLoad({ filter: /.*/, namespace: "fixture-link" }, () => ({
            loader: "jsx",
            resolveDir: process.cwd(),
            contents: "export default function Link(props){return <a {...props}/>;}",
          }));
          b.onResolve({ filter: /^@\/features\/assistant\/actions$/ }, () => ({
            path: "assistant",
            namespace: "fixture",
          }));
          b.onResolve({ filter: /^@\/features\/tasks\/actions$/ }, () => ({
            path: "tasks",
            namespace: "fixture",
          }));
          b.onResolve({ filter: /^@\/features\/projects\/actions$/ }, () => ({
            path: "projects",
            namespace: "fixture",
          }));
          b.onResolve({ filter: /^@\/features\/comments\/actions$/ }, () => ({
            path: "comments",
            namespace: "fixture",
          }));
          b.onLoad({ filter: /^assistant$/, namespace: "fixture" }, () => ({
            contents: `
        const project={name:"Store",description:"Shop",status:"ACTIVE",startDate:"",endDate:""};
        const task={title:"Review",projectId:"",assignedToId:null,priority:"MEDIUM",dueDate:"",description:""};
        export async function askAssistant(team,text) {
          switch(text){
            case "project":return {type:"project_draft",draft:project};
            case "rename":return {type:"project_update",draft:{...project,currentName:"Shop",projectId:"p"}};
            case "finish":return {type:"project_status",projectId:"p",name:"Store",status:"COMPLETED"};
            case "edit":return {type:"task_update",draft:{...task,projectId:"p",status:"TODO",currentTitle:"Old",taskId:"t"}};
            case "status":return {type:"status",taskId:"t",title:"Review",status:"DONE"};
            case "comment":return {type:"comment",comment:{taskId:"t",taskTitle:"Review",content:"Ready"}};
            default:return {type:"draft",draft:task};
          }
        }
      `,
          }));
          const record = `const record=name=>async(...args)=>{
        (window.calls??=[]).push({name,args});
        return {success:true,data:{id:"mock"}};
      };`;
          b.onLoad({ filter: /^tasks$/, namespace: "fixture" }, () => ({
            contents:
              record +
              `
        export const createTaskAction=record("createTask");
        export const updateTaskAction=record("updateTask");
        export const updateTaskStatusAction=record("taskStatus");
      `,
          }));
          b.onLoad({ filter: /^projects$/, namespace: "fixture" }, () => ({
            contents:
              record +
              `
        export const createProjectAction=record("createProject");
        export const updateProjectAction=record("updateProject");
        export const updateProjectStatusAction=record("projectStatus");
      `,
          }));
          b.onLoad({ filter: /^comments$/, namespace: "fixture" }, () => ({
            contents: record + 'export const createCommentAction=record("comment");',
          }));
        },
      },
    ],
  });
  const dir = ".next/static/chunks";
  const css = readdirSync(dir)
    .filter((n) => n.endsWith(".css"))
    .map((n) => readFileSync(join(dir, n), "utf8"))
    .join("\n");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (const member of [false, true]) {
      const context = await browser.newContext({ viewport: { width: member ? 390 : 1280, height: 800 } });
      const page = await context.newPage();
      page.on("pageerror", (error) => console.error(error.message));
      await page.route("http://assistant.test/**", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: '<!doctype html><html lang="en"><head><title>Workspace</title></head><body><main id="root"></main></body></html>',
        }),
      );
      await page.goto("http://assistant.test/" + (member ? "?member" : ""));
      await page.addStyleTag({ content: css });
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      const launcher = page.getByRole("button", { name: "Open workspace assistant" });
      await launcher.click();
      const composer = page.getByRole("textbox", { name: "Message", exact: true });
      await expect(composer).toBeFocused();
      await composer.fill("Create a task");
      await page.getByRole("button", { name: "Close chat" }).focus();
      await page.keyboard.press("Shift+Tab");
      await expect(page.getByRole("button", { name: "Send message" })).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button", { name: "Close chat" })).toBeFocused();
      await composer.press("Enter");
      const calls = () => page.evaluate(() => Reflect.get(window, "calls") ?? []);
      const expected: { name: string; args: unknown[] }[] = [];
      const request = async (text: string) => {
        await composer.fill(text);
        await composer.press("Enter");
      };
      const confirm = async (label: string, name: string, ...args: unknown[]) => {
        const button = page.getByRole("button", { name: label, exact: true });
        await expect(button).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(launcher).toBeFocused();
        await launcher.click();
        await expect(button).toBeVisible();
        const axe = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze();
        assert.deepEqual(
          axe.violations.map((v) => v.id),
          [],
        );
        assert.deepEqual(await calls(), expected);
        await button.click();
        await expect(button).toHaveCount(0);
        expected.push({ name, args });
        assert.deepEqual(await calls(), expected);
      };
      if (member) {
        await expect(page.getByText("Task creation is unavailable here.")).toBeVisible();
        await request("project");
        await expect(page.getByText("This change is unavailable here.")).toBeVisible();
        await expect(page.getByRole("button", { name: "Create project" })).toHaveCount(0);
        await expect(page.getByText("Task creation is unavailable here.")).toBeVisible();
        await expect(page.getByRole("button", { name: "Create task" })).toHaveCount(0);
      } else {
        await page.getByLabel("Title", { exact: true }).fill("Edited");
        await page.getByLabel("Project", { exact: true }).selectOption("p");
        await page.getByLabel("Description").fill("Review changes");
        await page.getByLabel("Priority").selectOption("HIGH");
        await page.getByLabel("Due date").fill("2026-12-20");
        await page.getByLabel("Assignee").selectOption("u");
        await page.keyboard.press("Escape");
        await expect(launcher).toBeFocused();
        await launcher.click();
        await expect(page.getByLabel("Title", { exact: true })).toHaveValue("Edited");
        await confirm("Create task", "createTask", "team", {
          title: "Edited",
          projectId: "p",
          description: "Review changes",
          priority: "HIGH",
          dueDate: "2026-12-20",
          assignedToId: "u",
        });
        await expect(page.getByText("Task created.", { exact: false })).toBeVisible();
        await request("project");
        await page.getByLabel("Name", { exact: true }).fill("Portal");
        await page.getByLabel("Start date").fill("2026-12-20");
        await page.getByLabel("End date").fill("2026-12-10");
        await expect(page.getByRole("button", { name: "Create project" })).toBeDisabled();
        await page.getByLabel("End date").fill("2027-01-15");
        const project = {
          teamId: "team",
          name: "Portal",
          description: "Shop",
          status: "ACTIVE",
          startDate: "2026-12-20",
          endDate: "2027-01-15",
        };
        await confirm("Create project", "createProject", project);
        await request("rename");
        await page.getByLabel("Name", { exact: true }).fill("New store");
        await confirm("Save project", "updateProject", {
          ...project,
          projectId: "p",
          name: "New store",
          startDate: "",
          endDate: "",
        });
        await request("finish");
        await confirm("Update project status", "projectStatus", {
          teamId: "team",
          projectId: "p",
          status: "COMPLETED",
        });
        await request("edit");
        await page.getByLabel("Status").selectOption("DONE");
        await page.getByLabel("Assignee").selectOption("u");
        await confirm("Save task", "updateTask", "team", {
          taskId: "t",
          title: "Review",
          description: "",
          projectId: "p",
          status: "DONE",
          priority: "MEDIUM",
          assignedToId: "u",
          dueDate: null,
        });
      }
      await request("status");
      await confirm("Update status", "taskStatus", "team", { taskId: "t", status: "DONE" });
      await request("comment");
      await page.getByLabel("Comment", { exact: true }).fill("Checked");
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: /Switch to Arabic/ }).click();
      await page.getByRole("button", { name: "فتح مساعد مساحة العمل" }).click();
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.getByRole("log").locator("p").first()).toHaveCSS("direction", "ltr");
      await expect(page.getByLabel("التعليق", { exact: true })).toHaveValue("Checked");
      await expect(page.getByRole("button", { name: "نشر التعليق" })).toBeVisible();
      const arabic = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      assert.deepEqual(arabic.violations, []);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: /التبديل إلى الإنجليزية/ }).click();
      await launcher.click();
      await confirm("Post comment", "comment", "team", { taskId: "t", content: "Checked" });
      await context.close();
    }
    console.log("PASS keyboard navigation, draft persistence, action contracts, member gating, Arabic/English switching, axe scan");
  } finally {
    await browser.close();
  }
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
