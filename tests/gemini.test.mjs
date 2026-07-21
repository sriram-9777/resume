import assert from "node:assert/strict";
import test from "node:test";
import { generateGeminiContent } from "../app/api/_lib/gemini.ts";

const okPayload={candidates:[{content:{parts:[{text:"{}"}]}}]};
const response=(status,payload)=>new Response(JSON.stringify(payload),{status,headers:{"Content-Type":"application/json"}});

test("retries a temporary Gemini capacity error",async()=>{
  const calls=[];
  const replies=[response(503,{error:{message:"High demand"}}),response(200,okPayload)];
  const result=await generateGeminiContent("key",{contents:[]},{models:["primary"],fetchFn:async url=>{calls.push(String(url));return replies.shift()},sleep:async()=>{}});
  assert.equal(result.ok,true);
  assert.equal(calls.length,2);
  assert.equal(result.ok&&result.model,"primary");
});

test("falls back to the lightweight supported model after capacity retries",async()=>{
  const calls=[];
  const replies=[response(503,{}),response(503,{}),response(200,okPayload)];
  const result=await generateGeminiContent("key",{contents:[]},{fetchFn:async url=>{calls.push(String(url));return replies.shift()},sleep:async()=>{}});
  assert.equal(result.ok,true);
  assert.match(calls.at(-1),/gemini-2\.5-flash-lite/);
  assert.equal(result.ok&&result.model,"gemini-2.5-flash-lite");
});

test("does not retry permanent Gemini request errors",async()=>{
  let calls=0;
  const result=await generateGeminiContent("key",{contents:[]},{fetchFn:async()=>{calls++;return response(400,{error:{message:"Bad request"}})},sleep:async()=>{}});
  assert.equal(result.ok,false);
  assert.equal(calls,1);
  assert.equal(!result.ok&&result.status,400);
  assert.equal(!result.ok&&result.error,"Bad request");
});

test("returns a clear retryable error after all models are unavailable",async()=>{
  const result=await generateGeminiContent("key",{contents:[]},{fetchFn:async()=>response(503,{}),sleep:async()=>{}});
  assert.equal(result.ok,false);
  assert.equal(!result.ok&&result.status,503);
  assert.equal(!result.ok&&result.retryAfter,"10");
});
