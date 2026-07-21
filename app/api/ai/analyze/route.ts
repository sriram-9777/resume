import { env } from "cloudflare:workers";
import { requireApiUser } from "../../_lib/auth";
import { enforceRateLimit, ensureDatabase, writeAudit } from "../../_lib/database";
import { parseSkills } from "../../_lib/scoring";
import { validateAnalyzePayload } from "../../_lib/validation";
import { generateGeminiContent } from "../../_lib/gemini";

type CandidateRow={id:number;name:string;role:string;experience:number;skills:string;job_id:number|null;score:number};
type JobRow={title:string;department:string;description:string;skills:string;min_experience:number};
type Analysis={summary:string;strengths:string[];risks:string[];recommendation:"Strong yes"|"Yes"|"Consider"|"No";recommendationReason:string;technicalQuestions:string[];behavioralQuestions:string[]};

export async function GET(request:Request){
  const identity=await requireApiUser(request,env.DB);if(identity.response)return identity.response;
  try{await ensureDatabase(env.DB);const id=Number(new URL(request.url).searchParams.get("candidateId"));if(!id)return Response.json({error:"candidateId is required"},{status:400});const row=await env.DB.prepare("SELECT result,model,created_at FROM ai_analyses WHERE candidate_id=? ORDER BY id DESC LIMIT 1").bind(id).first<{result:string;model:string;created_at:string}>();return Response.json({analysis:row?JSON.parse(row.result):null,model:row?.model??null,createdAt:row?.created_at??null})}catch(error){return Response.json({error:error instanceof Error?error.message:"Unable to load AI analysis"},{status:500})}
}

export async function POST(request:Request){
  const identity=await requireApiUser(request,env.DB);if(identity.response)return identity.response;
  try{
    await ensureDatabase(env.DB);const limited=await enforceRateLimit(env.DB,{actor:identity.user.email,scope:"ai-analyze",limit:30,windowSeconds:3600});if(limited)return limited;
    const body=await request.json() as Record<string,unknown>;const validation=validateAnalyzePayload(body);if(validation)return Response.json({error:validation},{status:400});const candidateId=Number(body.candidateId);
    const candidate=await env.DB.prepare("SELECT * FROM candidates WHERE id=?").bind(candidateId).first<CandidateRow>();if(!candidate)return Response.json({error:"Candidate not found"},{status:404});const job=candidate.job_id?await env.DB.prepare("SELECT * FROM jobs WHERE id=?").bind(candidate.job_id).first<JobRow>():null;const apiKey=(env as unknown as {GEMINI_API_KEY?:string}).GEMINI_API_KEY;if(!apiKey)return Response.json({error:"Gemini is not configured yet."},{status:503});
    const prompt=`You are a cautious hiring decision-support assistant. Analyze only the supplied job and candidate facts. Do not infer protected characteristics, personality, health, age, gender, race, religion, nationality, disability, or family status. Do not make the final hiring decision. Explain evidence gaps clearly.\n\nJOB:\n${JSON.stringify(job?{title:job.title,department:job.department,description:job.description,requiredSkills:parseSkills(job.skills),minimumExperience:job.min_experience}:null)}\n\nCANDIDATE:\n${JSON.stringify({name:candidate.name,currentRole:candidate.role,experienceYears:candidate.experience,skills:parseSkills(candidate.skills),deterministicMatchScore:candidate.score})}\n\nReturn a concise, evidence-based assessment for a human recruiter.`;
    const generation=await generateGeminiContent(apiKey,{contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{temperature:.2,responseMimeType:"application/json",responseSchema:{type:"OBJECT",required:["summary","strengths","risks","recommendation","recommendationReason","technicalQuestions","behavioralQuestions"],properties:{summary:{type:"STRING"},strengths:{type:"ARRAY",items:{type:"STRING"},minItems:2,maxItems:5},risks:{type:"ARRAY",items:{type:"STRING"},minItems:1,maxItems:4},recommendation:{type:"STRING",enum:["Strong yes","Yes","Consider","No"]},recommendationReason:{type:"STRING"},technicalQuestions:{type:"ARRAY",items:{type:"STRING"},minItems:3,maxItems:5},behavioralQuestions:{type:"ARRAY",items:{type:"STRING"},minItems:2,maxItems:4}}}}});
    if(!generation.ok)return Response.json({error:generation.error},{status:generation.status,headers:generation.retryAfter?{"Retry-After":generation.retryAfter}:undefined});const payload=generation.payload;const text=payload.candidates?.[0]?.content?.parts?.map(part=>part.text??"").join("")??"";if(!text)return Response.json({error:"Gemini returned an empty analysis."},{status:502});let analysis:Analysis;try{analysis=JSON.parse(text) as Analysis}catch{return Response.json({error:"Gemini returned an invalid structured response. Please try again."},{status:502})}const now=new Date().toISOString();const result=await env.DB.prepare("INSERT INTO ai_analyses (candidate_id,provider,model,result,created_at) VALUES (?,'gemini',?,?,?)").bind(candidateId,generation.model,JSON.stringify(analysis),now).run();await writeAudit(env.DB,{actor:identity.user.email,action:"analyze",entityType:"candidate",entityId:candidateId,metadata:{analysisId:result.meta.last_row_id,model:generation.model}});return Response.json({analysis,model:generation.model,createdAt:now});
  }catch(error){return Response.json({error:error instanceof Error?error.message:"AI analysis failed"},{status:500})}
}
