import { z } from "zod";

export type AssistantProviderConfig = { kind: "gemini" | "openai" | "groq"; endpoint: string; apiKey: string; model: string };
export type AssistantToolSpec = { name: string; description: string; properties: Record<string, unknown>; required: string[] };
export type ProviderOutput =
  | { ok: true; kind: "tool_call"; name: string; argumentsJson: string }
  | { ok: true; kind: "text"; text: string }
  | { ok: false; errorCode: "UNCONFIGURED" | "RATE_LIMIT" | "UNAVAILABLE" };
export function resolveAssistantProvider(): AssistantProviderConfig | null {
  const google = process.env.GEMINI_API_KEY?.trim();
  if (google) return { kind: "gemini", endpoint: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", apiKey: google, model: process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite" };
  const groq = process.env.GROQ_API_KEY?.trim();
  if (groq) return { kind: "groq", endpoint: "https://api.groq.com/openai/v1/responses", apiKey: groq, model: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b" };
  const apiKey = process.env.OPENAI_API_KEY?.trim(), model = process.env.OPENAI_MODEL?.trim();
  return apiKey && model ? { kind: "openai", apiKey, model, endpoint: "https://api.openai.com/v1/responses" } : null;
}

const fn = z.object({name:z.string(), arguments:z.string()});
const geminiResponse = z.object({choices:z.array(z.object({message:z.object({
  content:z.string().nullish(), tool_calls:z.array(z.object({function:fn})).optional(),
})}))});
const responseItems = z.object({output:z.array(z.object({type:z.string(),name:z.string().optional(),arguments:z.string().optional(),
  content:z.array(z.object({type:z.string(),text:z.string().optional()})).optional()}))});

export async function callAssistantProvider({config,instructions,messages,tools}: {
  config: AssistantProviderConfig | null; instructions:string;
  messages:{role:"user"|"assistant";content:string}[]; tools:AssistantToolSpec[];
}): Promise<ProviderOutput> {
  if (!config) return {ok:false,errorCode:"UNCONFIGURED"};
  const definitions = tools.map(({name,description,properties,required}) => ({name,description,parameters:{type:"object",properties,required}}));
  const payload = config.kind === "gemini" ? {
    model:config.model, messages:[{role:"system",content:instructions},...messages], max_tokens:1000,
    tools:definitions.map(definition => ({type:"function",function:definition})),
  } : {
    model:config.model, instructions, input:messages, max_output_tokens:1000, parallel_tool_calls:false,
    ...(config.kind === "openai" ? {store:false} : {}), tools:definitions.map(definition=>({type:"function",...definition})),
  };
  try {
    const response = await fetch(config.endpoint,{method:"POST",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000),
      headers:{Authorization:`Bearer ${config.apiKey}`,"Content-Type":"application/json"},body:JSON.stringify(payload)});
    if (!response.ok) return {ok:false,errorCode:response.status===429?"RATE_LIMIT":"UNAVAILABLE"};
    const data:unknown = await response.json();
    if (config.kind === "gemini") {
      const reply = geminiResponse.parse(data).choices[0]?.message;
      const call = reply?.tool_calls?.[0]?.function;
      if (call) return {ok:true,kind:"tool_call",name:call.name,argumentsJson:call.arguments};
      if (reply?.content?.trim()) return {ok:true,kind:"text",text:reply.content};
    } else {
      const items = responseItems.parse(data).output;
      const call = items.find(i=>i.type==="function_call");
      if (call?.name && call.arguments) return {ok:true,kind:"tool_call",name:call.name,argumentsJson:call.arguments};
      const text = items.find(i=>i.type==="message")?.content?.find(c=>c.type==="output_text")?.text;
      if (text) return {ok:true,kind:"text",text};
    }
  } catch { /* Provider payloads and transport errors can contain private data. */ }
  return {ok:false,errorCode:"UNAVAILABLE"};
}
