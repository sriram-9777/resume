export type ScoringJob = { skills: string; min_experience: number };

const SKILL_ALIASES:Record<string,string>={
  "amazon web services":"aws",aws:"aws",
  "google cloud platform":"gcp",gcp:"gcp",
  "microsoft azure":"azure",azure:"azure",
  javascript:"javascript",js:"javascript",
  typescript:"typescript",ts:"typescript",
  "react js":"react",reactjs:"react",react:"react",
  "node js":"node",nodejs:"node",node:"node",
  "next js":"nextjs",nextjs:"nextjs",
  "machine learning":"machinelearning",ml:"machinelearning",
  "artificial intelligence":"ai",ai:"ai",
  "natural language processing":"nlp",nlp:"nlp",
  postgresql:"postgres",postgres:"postgres",
  "sql server":"mssql",mssql:"mssql",
  "continuous integration continuous delivery":"cicd",cicd:"cicd",
};

export function canonicalSkill(value:string):string{
  const cleaned=value.toLowerCase().replace(/&/g," and ").replace(/[._/+\-]+/g," ").replace(/[^a-z0-9# ]/g,"").replace(/\s+/g," ").trim();
  return SKILL_ALIASES[cleaned]??cleaned.replace(/\s/g,"");
}

export function parseSkills(value: string): string[] {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function cleanSkills(value: unknown, limit = 20): string[] {
  const source = Array.isArray(value) ? value : String(value ?? "").split(",");
  const seen=new Set<string>();const result:string[]=[];
  for(const item of source){const label=String(item).trim();const key=canonicalSkill(label);if(label&&key&&!seen.has(key)){seen.add(key);result.push(label)}if(result.length>=limit)break}
  return result;
}

export function matchCandidateToJob(candidateSkills:string[],experience:number,job?:ScoringJob){
  const required=parseSkills(job?.skills??"[]");
  const owned=new Map(candidateSkills.map(skill=>[canonicalSkill(skill),skill]));
  const matchedSkills=required.filter(skill=>owned.has(canonicalSkill(skill)));
  const missingSkills=required.filter(skill=>!owned.has(canonicalSkill(skill)));
  const skillScore=required.length?matchedSkills.length/required.length:.7;
  const minimum=Math.max(0,job?.min_experience??0);
  const experienceScore=minimum?Math.min(Math.max(experience,0)/minimum,1):1;
  const score=Math.max(1,Math.min(99,Math.round(skillScore*75+experienceScore*25)));
  return {score,matchedSkills,missingSkills,skillPercent:Math.round(skillScore*100),experiencePercent:Math.round(experienceScore*100),requiredExperience:minimum,experienceMeetsRequirement:experience>=minimum};
}

export function scoreCandidate(candidateSkills: string[], experience: number, job?: ScoringJob): number {
  if (!job) return 50;
  return matchCandidateToJob(candidateSkills,experience,job).score;
}
