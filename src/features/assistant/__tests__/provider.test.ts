import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { resolveAssistantProvider, callAssistantProvider } from "../provider";
const fetchMock = vi.fn();
beforeEach(() => {
  for (const key of ["OPENAI_API_KEY","OPENAI_MODEL","GROQ_API_KEY","GEMINI_MODEL"]) vi.stubEnv(key, "");
  vi.stubEnv("GEMINI_API_KEY","google-test-key");
  vi.stubGlobal("fetch",fetchMock.mockReset());
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
const call = () => callAssistantProvider({config:resolveAssistantProvider()!, instructions:"scope", messages:[{role:"user",content:"summary"}],tools:[{name:"workspace_summary",description:"Count records",properties:{},required:[]}]});
it("selects Gemini first and allows model overrides",()=>{
  vi.stubEnv("GROQ_API_KEY","other"); vi.stubEnv("OPENAI_API_KEY","other");
  expect(resolveAssistantProvider()).toMatchObject({kind:"gemini",model:"gemini-3.1-flash-lite",endpoint:"https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"});
  vi.stubEnv("GEMINI_MODEL","custom"); expect(resolveAssistantProvider()?.model).toBe("custom");
});
it("handles missing keys",()=>{vi.stubEnv("GEMINI_API_KEY",""); expect(resolveAssistantProvider()).toBeNull();});
it("sends complete zero-argument schemas and parses a tool call",async()=>{
  fetchMock.mockResolvedValue(Response.json({choices:[{message:{tool_calls:[{function:{name:"workspace_summary",arguments:"{}"}}]}}]}));
  expect(await call()).toEqual({ok:true,kind:"tool_call",name:"workspace_summary",argumentsJson:"{}"});
  const init=fetchMock.mock.calls[0][1]; expect(init.headers.Authorization).toBe("Bearer google-test-key");
  expect(JSON.parse(init.body)).toMatchObject({messages:[{role:"system",content:"scope"},{role:"user",content:"summary"}],tools:[{type:"function",function:{parameters:{type:"object",properties:{},required:[]}}}]});
});
it("returns text",async()=>{fetchMock.mockResolvedValue(Response.json({choices:[{message:{content:"Which project?"}}]}));expect(await call()).toEqual({ok:true,kind:"text",text:"Which project?"});});
it.each([401,403,429,500])("sanitizes HTTP %s",async status=>{fetchMock.mockResolvedValue(new Response("private details",{status}));expect(await call()).toEqual({ok:false,errorCode:status===429?"RATE_LIMIT":"UNAVAILABLE"});});
it("sanitizes invalid JSON and transport errors",async()=>{fetchMock.mockResolvedValueOnce(new Response("{")).mockRejectedValueOnce(new Error("secret")); for(let i=0;i<2;i++) expect(await call()).toEqual({ok:false,errorCode:"UNAVAILABLE"});});
