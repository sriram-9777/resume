import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("application shell declares language, reduced motion, live errors, and accessible dialogs",async()=>{
  const [layout,styles,recruiter,candidate,auth]=await Promise.all(["layout.tsx","globals.css","page.tsx","candidate/candidate-portal.tsx","auth-form.tsx"].map(file=>readFile(new URL(`../app/${file}`,import.meta.url),"utf8")));
  assert.match(layout,/<html lang="en">/);
  assert.match(styles,/prefers-reduced-motion\s*:\s*reduce/);
  assert.match(recruiter,/aria-modal="true"/);
  assert.match(recruiter,/useDialogFocus/);
  assert.match(recruiter,/event\.key==="Escape"/);
  assert.match(candidate,/aria-live="polite"/);
  assert.match(auth,/role="alert"/);
});

test("file inputs and primary navigation have accessible names",async()=>{
  const [recruiter,candidate]=await Promise.all(["page.tsx","candidate/candidate-portal.tsx"].map(file=>readFile(new URL(`../app/${file}`,import.meta.url),"utf8")));
  assert.match(recruiter,/aria-label="Primary navigation"/);
  assert.match(recruiter,/accept="application\/pdf,.pdf"/);
  assert.match(candidate,/aria-label="Candidate portal"/);
  assert.match(candidate,/Tailored PDF résumé/);
});
