import assert from "node:assert/strict";
import test from "node:test";
import { cleanSkills, matchCandidateToJob, parseSkills, scoreCandidate } from "../app/api/_lib/scoring.ts";

test("normalizes skills without duplicates", () => {
  assert.deepEqual(cleanSkills("Python, SQL, Python,  AWS "), ["Python", "SQL", "AWS"]);
  assert.deepEqual(parseSkills('["TypeScript","React"]'), ["TypeScript", "React"]);
  assert.deepEqual(parseSkills("invalid"), []);
});

test("matches common skill aliases and reports missing requirements",()=>{
  const match=matchCandidateToJob(["React.js","Amazon Web Services","JavaScript"],2,{skills:'["React","AWS","TypeScript"]',min_experience:1});
  assert.deepEqual(match.matchedSkills,["React","AWS"]);
  assert.deepEqual(match.missingSkills,["TypeScript"]);
  assert.equal(match.experienceMeetsRequirement,true);
  assert.equal(match.score,75);
});

test("scores candidate skills and experience deterministically", () => {
  const job = { skills: '["Python","SQL"]', min_experience: 5 };
  assert.equal(scoreCandidate(["Python", "SQL"], 5, job), 99);
  assert.equal(scoreCandidate(["Python"], 2.5, job), 50);
  assert.equal(scoreCandidate([], 0, job), 1);
  assert.equal(scoreCandidate(["Anything"], 20), 50);
});
