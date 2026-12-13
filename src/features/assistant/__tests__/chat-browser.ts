// Run npm run build and then npm run test:assistant:browser to use the compiled workspace CSS.
import assert from "node:assert/strict";
import {readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";
import {build} from "esbuild";
import {chromium,expect} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function run() {
  const bundle = await build({
    stdin:{loader:"tsx",resolveDir:process.cwd(),contents:`
      import {createRoot} from "react-dom/client";
      import {WorkspaceAssistant} from "./src/features/assistant/workspace-assistant";
      const role=location.search.includes("member")?"MEMBER":"MANAGER";
      createRoot(document.getElementById("root")).render(<WorkspaceAssistant teamId="team" name="Tester" role={role}
        options={role==="MEMBER"?null:{projects:[{id:"p",name:"Store"}],members:[{id:"u",name:"Ali",role:"MEMBER"}]}}/>);
    `},
    jsx:"automatic",bundle:true,write:false,define:{"process.env.NODE_ENV":'"production"'},
    plugins:[{name:"test-actions",setup(b) {
      b.onResolve({filter:/^next\/link$/},()=>({path:"link",namespace:"fixture-link"}));
      b.onLoad({filter:/.*/,namespace:"fixture-link"},()=>({loader:"jsx",resolveDir:process.cwd(),contents:"export default function Link(props){return <a {...props}/>;}"}));
      b.onResolve({filter:/actions$/},()=>({path:"actions",namespace:"fixture"}));
      b.onLoad({filter:/.*/,namespace:"fixture"},()=>({contents:`
        export const askAssistant=async()=>({type:"draft",draft:{title:"Review",projectId:"",assignedToId:null,priority:"MEDIUM",dueDate:"",description:""}});
        export const createTaskAction=async(team,draft)=>{window.saved={team,draft};return {success:true,data:{id:"t"}}};
        export const updateTaskStatusAction=async()=>{throw Error("unexpected status update")};
      `}));
    }}],
  });
  const dir=".next/static/chunks";
  const css=readdirSync(dir).filter(n=>n.endsWith(".css")).map(n=>readFileSync(join(dir,n),"utf8")).join("\n");
  const browser=await chromium.launch({channel:"chrome"});
  try {
    for(const member of [false,true]) {
      const context=await browser.newContext({viewport:{width:member?390:1280,height:800}});
      const page=await context.newPage();
      page.on("pageerror",error=>console.error(error.message));
      await page.route("http://assistant.test/**",route=>route.fulfill({contentType:"text/html",body:'<!doctype html><html lang="en"><head><title>Workspace</title></head><body><main id="root"></main></body></html>'}));
      await page.goto("http://assistant.test/"+(member?"?member":""));
      await page.addStyleTag({content:css});
      await page.addScriptTag({content:bundle.outputFiles[0].text});
      const launcher=page.getByRole("button",{name:"Open workspace assistant"});
      await launcher.click();
      const composer=page.getByRole("textbox",{name:"Message",exact:true});
      await expect(composer).toBeFocused();
      await composer.fill("Create a task");
      await page.getByRole("button",{name:"Close chat"}).focus();
      await page.keyboard.press("Shift+Tab");
      await expect(page.getByRole("button",{name:"Send message"})).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("button",{name:"Close chat"})).toBeFocused();
      await composer.press("Enter");
      if(member) {
        await expect(page.getByText("Task creation is unavailable here.")).toBeVisible();
        await expect(page.getByRole("button",{name:"Create task"})).toHaveCount(0);
      } else {
        await page.getByLabel("Title",{exact:true}).fill("Edited");
        await page.getByLabel("Project",{exact:true}).selectOption("p");
        await page.getByLabel("Description").fill("Review changes");
        await page.getByLabel("Priority").selectOption("HIGH");
        await page.getByLabel("Due date").fill("2026-12-20");
        await page.getByLabel("Assignee").selectOption("u");
        await page.keyboard.press("Escape");
        await expect(launcher).toBeFocused(); await launcher.click();
        await expect(page.getByLabel("Title",{exact:true})).toHaveValue("Edited");
        const axe=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
        assert.deepEqual(axe.violations.map(v=>v.id),[]);
        await page.getByRole("button",{name:"Create task",exact:true}).click();
        await expect(page.getByText("Task created.",{exact:false})).toBeVisible();
        assert.deepEqual(await page.evaluate(()=>Reflect.get(window,"saved")),{
          team:"team",draft:{title:"Edited",projectId:"p",description:"Review changes",priority:"HIGH",dueDate:"2026-12-20",assignedToId:"u"}
        });
      }
      await context.close();
    }
    console.log("PASS keyboard navigation, draft editing and submission, member gating, axe scan");
  } finally {await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
