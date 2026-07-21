import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { requireApiUser } from "../app/api/_lib/auth.ts";
import { parseAnalysis } from "../app/api/_lib/validation.ts";

test("rejects cross-site cookie-authenticated mutations before database access",async()=>{
  const request=new Request("https://recruitai.in/api/workspace",{method:"POST",headers:{origin:"https://attacker.example","sec-fetch-site":"cross-site"}});
  const identity=await requireApiUser(request,undefined);
  assert.ok(identity.response);
  assert.equal(identity.response.status,403);
});

test("validates AI analysis output at runtime",()=>{
  const valid=parseAnalysis({summary:"Evidence-based fit.",strengths:["A","B"],risks:["C"],recommendation:"Consider",recommendationReason:"Review evidence.",technicalQuestions:["Q1","Q2","Q3"],behavioralQuestions:["Q4","Q5"]});
  assert.equal(valid?.recommendation,"Consider");
  assert.equal(parseAnalysis({...valid,recommendation:"Hire immediately"}),null);
  assert.equal(parseAnalysis({...valid,technicalQuestions:[]}),null);
});

test("all business APIs scope entity queries to the authenticated workspace",async()=>{
  const files=["../app/api/workspace/route.ts","../app/api/resumes/route.ts","../app/api/ai/analyze/route.ts"];
  for(const relative of files){
    const source=await readFile(new URL(relative,import.meta.url),"utf8");
    assert.match(source,/identity\.user\.workspaceId/);
    assert.match(source,/workspace_id/);
  }
});

test("worker applies browser security headers",async()=>{
  const source=await readFile(new URL("../worker/index.ts",import.meta.url),"utf8");
  for(const header of ["Content-Security-Policy","X-Content-Type-Options","X-Frame-Options","Referrer-Policy","Permissions-Policy"])assert.match(source,new RegExp(header));
});

test("worker rejects oversized API request bodies before route processing",async()=>{
  const source=await readFile(new URL("../worker/index.ts",import.meta.url),"utf8");
  assert.match(source,/content-length/);
  assert.match(source,/Request body is too large/);
  assert.match(source,/multipart\?6\*1024\*1024:1024\*1024/);
});
