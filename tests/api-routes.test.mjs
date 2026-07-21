import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { validateAnalyzePayload, validateApplicationTransition, validatePdfBytes, validateResumeFile, validateWorkspacePayload } from "../app/api/_lib/validation.ts";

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

test("application status follows the canonical lifecycle",()=>{
  assert.equal(validateApplicationTransition("Applied","Under Review"),null);
  assert.equal(validateApplicationTransition("Interview Scheduled","Selected"),null);
  assert.equal(validateApplicationTransition("AI Analysis","Rejected"),null);
  assert.match(validateApplicationTransition("Applied","Selected")??"",/Under Review/);
  assert.match(validateApplicationTransition("Selected","Rejected")??"",/final/);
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
  const files = ["workspace/route.ts", "ai/analyze/route.ts", "ai/recruiter-assistant/route.ts", "auth/token/route.ts", "resumes/route.ts", "candidates/details/route.ts", "analytics/route.ts", "candidate/profile/route.ts", "candidate/jobs/route.ts", "candidate/dashboard/route.ts", "candidate/apply/route.ts", "candidate/assistant/route.ts", "candidate/notifications/route.ts", "candidate/resume-improve/route.ts"];
  for (const file of files) {
    const source = await readFile(new URL(`../app/api/${file}`, import.meta.url), "utf8");
    for (const match of source.matchAll(/export async function (GET|POST|PATCH|DELETE)/g)) {
      const start = match.index ?? 0;
      assert.match(source.slice(start, start + 350), /require(?:Api|Recruiter|Candidate)User\(request/, `${file} ${match[1]} must authenticate`);
    }
  }
});

test("PDF content validation rejects disguised and active-content files", () => {
  assert.equal(validatePdfBytes(new TextEncoder().encode("%PDF-1.7 safe").buffer), null);
  assert.match(validatePdfBytes(new TextEncoder().encode("not a pdf").buffer) ?? "", /valid PDF/i);
  assert.match(validatePdfBytes(new TextEncoder().encode("%PDF-1.7 /JavaScript").buffer) ?? "", /not allowed/i);
});
