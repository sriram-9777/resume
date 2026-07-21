import assert from "node:assert/strict";
import test from "node:test";
import { buildSkillEvidence, normalizeResumeExtraction } from "../app/api/_lib/resume-profile.ts";

test("keeps employment, projects, education, links and project technologies",()=>{
  const profile=normalizeResumeExtraction({
    name:"P. Sri Ramachandra Chowdary",
    skills:["Java","Python"],
    employmentHistory:[{company:"VJ Software Solutions",title:"Software Developer",startDate:"2025-05",endDate:"Present",skills:["REST API Integration"]}],
    projects:[{name:"AI Chatbot",description:"Web and mobile chatbot",skills:["NLP","Gemini API"],highlights:["Added speech-to-text"],links:[]}],
    education:[{institution:"Vishnu Institute of Technology",degree:"B.Tech",field:"Information Technology",endDate:"2025"}],
    links:[{label:"GitHub",url:"https://github.com/sriram-9777"}],
  });
  assert.equal(profile.employmentHistory[0].company,"VJ Software Solutions");
  assert.equal(profile.projects[0].name,"AI Chatbot");
  assert.equal(profile.education[0].degree,"B.Tech");
  assert.equal(profile.links[0].label,"GitHub");
  assert.deepEqual(profile.skills,["Java","Python","REST API Integration","NLP","Gemini API"]);
  assert.deepEqual(buildSkillEvidence(profile,["NLP"]),[{skill:"NLP",sources:["Project: AI Chatbot"]}]);
});
