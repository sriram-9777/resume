import { env } from "cloudflare:workers";

const MODEL = "gemini-2.5-flash";

type CandidateRow = { id:number; name:string; role:string; experience:number; skills:string; job_id:number|null; score:number };
type JobRow = { title:string; department:string; description:string; skills:string; min_experience:number };
type Analysis = {
  summary:string;
  strengths:string[];
  risks:string[];
  recommendation:"Strong yes"|"Yes"|"Consider"|"No";
  recommendationReason:string;
  technicalQuestions:string[];
  behavioralQuestions:string[];
};

async function ensureTable() {
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS ai_analyses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      candidate_id INTEGER NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
      provider TEXT NOT NULL DEFAULT 'gemini',
      model TEXT NOT NULL,
      result TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS ai_analyses_candidate_idx ON ai_analyses(candidate_id)"),
  ]);
}

function parseList(value:string){try{return JSON.parse(value) as string[]}catch{return []}}

export async function GET(request:Request) {
  try {
    await ensureTable();
    const id=Number(new URL(request.url).searchParams.get("candidateId"));
    if(!id) return Response.json({error:"candidateId is required"},{status:400});
    const row=await env.DB.prepare("SELECT result, model, created_at FROM ai_analyses WHERE candidate_id = ? ORDER BY id DESC LIMIT 1").bind(id).first<{result:string;model:string;created_at:string}>();
    return Response.json({analysis:row?JSON.parse(row.result):null,model:row?.model??null,createdAt:row?.created_at??null});
  } catch(error){return Response.json({error:error instanceof Error?error.message:"Unable to load AI analysis"},{status:500})}
}

export async function POST(request:Request) {
  try {
    await ensureTable();
    const body=await request.json() as {candidateId?:number};
    const candidateId=Number(body.candidateId);
    if(!candidateId) return Response.json({error:"candidateId is required"},{status:400});
    const candidate=await env.DB.prepare("SELECT * FROM candidates WHERE id = ?").bind(candidateId).first<CandidateRow>();
    if(!candidate) return Response.json({error:"Candidate not found"},{status:404});
    const job=candidate.job_id?await env.DB.prepare("SELECT * FROM jobs WHERE id = ?").bind(candidate.job_id).first<JobRow>():null;
    const apiKey=(env as unknown as {GEMINI_API_KEY?:string}).GEMINI_API_KEY;
    if(!apiKey) return Response.json({error:"Gemini is not configured yet."},{status:503});

    const prompt=`You are a cautious hiring decision-support assistant. Analyze only the supplied job and candidate facts. Do not infer protected characteristics, personality, health, age, gender, race, religion, nationality, disability, or family status. Do not make the final hiring decision. Explain evidence gaps clearly.\n\nJOB:\n${JSON.stringify(job?{title:job.title,department:job.department,description:job.description,requiredSkills:parseList(job.skills),minimumExperience:job.min_experience}:null)}\n\nCANDIDATE:\n${JSON.stringify({name:candidate.name,currentRole:candidate.role,experienceYears:candidate.experience,skills:parseList(candidate.skills),deterministicMatchScore:candidate.score})}\n\nReturn a concise, evidence-based assessment for a human recruiter.`;
    const response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,{
      method:"POST",
      headers:{"Content-Type":"application/json","x-goog-api-key":apiKey},
      body:JSON.stringify({contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{temperature:0.2,responseMimeType:"application/json",responseSchema:{type:"OBJECT",required:["summary","strengths","risks","recommendation","recommendationReason","technicalQuestions","behavioralQuestions"],properties:{summary:{type:"STRING"},strengths:{type:"ARRAY",items:{type:"STRING"},minItems:2,maxItems:5},risks:{type:"ARRAY",items:{type:"STRING"},minItems:1,maxItems:4},recommendation:{type:"STRING",enum:["Strong yes","Yes","Consider","No"]},recommendationReason:{type:"STRING"},technicalQuestions:{type:"ARRAY",items:{type:"STRING"},minItems:3,maxItems:5},behavioralQuestions:{type:"ARRAY",items:{type:"STRING"},minItems:2,maxItems:4}}}}}),
    });
    const payload=await response.json() as {candidates?:Array<{content?:{parts?:Array<{text?:string}>}}> ;error?:{message?:string}};
    if(!response.ok) return Response.json({error:payload.error?.message??"Gemini could not complete the analysis."},{status:502});
    const text=payload.candidates?.[0]?.content?.parts?.map(part=>part.text??"").join("")??"";
    if(!text) return Response.json({error:"Gemini returned an empty analysis."},{status:502});
    let analysis:Analysis;
    try{analysis=JSON.parse(text) as Analysis}catch{return Response.json({error:"Gemini returned an invalid structured response. Please try again."},{status:502})}
    const now=new Date().toISOString();
    await env.DB.prepare("INSERT INTO ai_analyses (candidate_id, provider, model, result, created_at) VALUES (?, 'gemini', ?, ?, ?)").bind(candidateId,MODEL,JSON.stringify(analysis),now).run();
    return Response.json({analysis,model:MODEL,createdAt:now});
  } catch(error){return Response.json({error:error instanceof Error?error.message:"AI analysis failed"},{status:500})}
}
