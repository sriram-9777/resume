import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { validateAnalyzePayload, validateResumeFile, validateWorkspacePayload } from "../app/api/_lib/validation.ts";

test("workspace API accepts valid records and rejects incomplete records", () => {
  assert.equal(validateWorkspacePayload({ kind:"job",title:"Engineer",department:"Product",location:"Remote" }), null);
  assert.match(validateWorkspacePayload({ kind:"job",title:"" }) ?? "", /required/i);
  assert.equal(validateWorkspacePayload({ kind:"candidate",name:"Sam",email:"sam@example.com",role:"Engineer" }), null);
  assert.match(validateWorkspacePayload({ kind:"unknown" }) ?? "", /unknown/i);
});

test("AI analysis API accepts candidate ids and rejects invalid payloads", () => {
  assert.equal(validateAnalyzePayload({ candidateId:12 }), null);
  assert.match(validateAnalyzePayload({ candidateId:0 }) ?? "", /required/i);
});

test("résumé API accepts a PDF and rejects unsupported or missing files", () => {
  const pdf = new File([new Uint8Array([37,80,68,70])], "candidate.pdf", { type:"application/pdf" });
  const text = new File(["hello"], "candidate.txt", { type:"text/plain" });
  assert.equal(validateResumeFile(pdf, 3), null);
  assert.equal(validateResumeFile(null, 3)?.status, 400);
  assert.equal(validateResumeFile(text, 3)?.status, 415);
  assert.equal(validateResumeFile(pdf, 0)?.status, 400);
});

test("all application API handlers enforce server-side identity", async () => {
  const files = ["workspace/route.ts", "ai/analyze/route.ts", "resumes/route.ts"];
  for (const file of files) {
    const source = await readFile(new URL(`../app/api/${file}`, import.meta.url), "utf8");
    for (const match of source.matchAll(/export async function (GET|POST|PATCH|DELETE)/g)) {
      const start = match.index ?? 0;
      assert.match(source.slice(start, start + 350), /requireApiUser\(request/, `${file} ${match[1]} must authenticate`);
    }
  }
});
