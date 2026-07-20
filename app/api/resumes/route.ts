import { env } from "cloudflare:workers";

const MODEL="gemini-2.5-flash";
const MAX_FILE_SIZE=5*1024*1024;

type JobRow={id:number;title:string;department:string;description:string;skills:string;min_experience:number};
type ResumeExtraction={name:string;email:string;phone:string;currentRole:string;summary:string;skills:string[];experienceYears:number;education:string[]};
type ResumeEnv={DB:D1Database;RESUMES:R2Bucket;GEMINI_API_KEY?:string};

function toBase64(buffer:ArrayBuffer){const bytes=new Uint8Array(buffer);let binary="";const size=0x8000;for(let i=0;i<bytes.length;i+=size)binary+=String.fromCharCode(...bytes.subarray(i,Math.min(i+size,bytes.length)));return btoa(binary)}
function parseSkills(value:string){try{return JSON.parse(value) as string[]}catch{return []}}
function cleanStrings(value:unknown){return Array.isArray(value)?[...new Set(value.map(item=>String(item).trim()).filter(Boolean))].slice(0,30):[]}
function scoreCandidate(candidateSkills:string[],experience:number,job:JobRow){const required=parseSkills(job.skills).map(skill=>skill.toLowerCase());const owned=candidateSkills.map(skill=>skill.toLowerCase());const skills=required.length?required.filter(skill=>owned.includes(skill)).length/required.length:.7;const exp=job.min_experience?Math.min(experience/job.min_experience,1):1;return Math.max(1,Math.min(99,Math.round(skills*75+exp*25)))}

async function ensureTable(appEnv:ResumeEnv){await appEnv.DB.batch([appEnv.DB.prepare(`CREATE TABLE IF NOT EXISTS resumes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  candidate_id INTEGER NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
  storage_key TEXT NOT NULL UNIQUE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'Parsed',
  source TEXT NOT NULL DEFAULT 'Direct upload',
  parsed_data TEXT NOT NULL,
  created_at TEXT NOT NULL
)`),appEnv.DB.prepare("CREATE INDEX IF NOT EXISTS resumes_candidate_idx ON resumes(candidate_id)")])}

export async function POST(request:Request){
  try{
    const appEnv=env as unknown as ResumeEnv;await ensureTable(appEnv);
    const form=await request.formData();const file=form.get("resume");const jobId=Number(form.get("jobId"));
    if(!(file instanceof File))return Response.json({error:"Choose a PDF résumé."},{status:400});
    if(file.type!=="application/pdf"&&!file.name.toLowerCase().endsWith(".pdf"))return Response.json({error:"Only PDF résumés are supported in this release."},{status:415});
    if(file.size<=0||file.size>MAX_FILE_SIZE)return Response.json({error:"Résumé must be between 1 byte and 5 MB."},{status:413});
    if(!jobId)return Response.json({error:"Select the job this candidate is applying for."},{status:400});
    const job=await appEnv.DB.prepare("SELECT * FROM jobs WHERE id = ? AND status = 'Open'").bind(jobId).first<JobRow>();
    if(!job)return Response.json({error:"The selected open job could not be found."},{status:404});
    if(!appEnv.GEMINI_API_KEY)return Response.json({error:"Gemini résumé parsing is not configured."},{status:503});
    const bytes=await file.arrayBuffer();
    const prompt=`Extract only facts explicitly present in this résumé. Do not infer protected traits or fabricate missing details. Return concise structured candidate information suitable for recruiter verification. The candidate is applying for ${job.title} in ${job.department}.`;
    const aiResponse=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":appEnv.GEMINI_API_KEY},body:JSON.stringify({contents:[{role:"user",parts:[{text:prompt},{inlineData:{mimeType:"application/pdf",data:toBase64(bytes)}}]}],generationConfig:{temperature:.1,responseMimeType:"application/json",responseSchema:{type:"OBJECT",required:["name","email","phone","currentRole","summary","skills","experienceYears","education"],properties:{name:{type:"STRING"},email:{type:"STRING"},phone:{type:"STRING"},currentRole:{type:"STRING"},summary:{type:"STRING"},skills:{type:"ARRAY",items:{type:"STRING"}},experienceYears:{type:"NUMBER"},education:{type:"ARRAY",items:{type:"STRING"}}}}}})});
    const payload=await aiResponse.json() as {candidates?:Array<{content?:{parts?:Array<{text?:string}>}}> ;error?:{message?:string}};
    if(!aiResponse.ok)return Response.json({error:payload.error?.message??"Gemini could not parse this résumé."},{status:502});
    const text=payload.candidates?.[0]?.content?.parts?.map(part=>part.text??"").join("")??"";let extracted:ResumeExtraction;
    try{extracted=JSON.parse(text) as ResumeExtraction}catch{return Response.json({error:"Gemini returned an invalid résumé extraction. Please try again."},{status:502})}
    const skills=cleanStrings(extracted.skills);const experience=Math.max(0,Math.round(Number(extracted.experienceYears)||0));const score=scoreCandidate(skills,experience,job);const now=new Date().toISOString();const storageKey=`resumes/${now.slice(0,10)}/${crypto.randomUUID()}.pdf`;
    await appEnv.RESUMES.put(storageKey,bytes,{httpMetadata:{contentType:"application/pdf",contentDisposition:`attachment; filename="${file.name.replace(/[\r\n\"]/g,"")}"`},customMetadata:{originalName:file.name}});
    const candidateResult=await appEnv.DB.prepare("INSERT INTO candidates (name,email,role,experience,skills,job_id,stage,score,created_at) VALUES (?,?,?,?,?,?,'New',?,?)").bind(extracted.name?.trim()||file.name.replace(/\.pdf$/i,""),extracted.email?.trim()||"Not provided",extracted.currentRole?.trim()||job.title,experience,JSON.stringify(skills),jobId,score,now).run();
    const candidateId=Number(candidateResult.meta.last_row_id);
    await appEnv.DB.prepare("INSERT INTO resumes (candidate_id,storage_key,file_name,mime_type,size,status,source,parsed_data,created_at) VALUES (?,?,?,?,?,'Parsed','Direct upload',?,?)").bind(candidateId,storageKey,file.name,"application/pdf",file.size,JSON.stringify({...extracted,skills,experienceYears:experience}),now).run();
    return Response.json({candidate:{id:candidateId,name:extracted.name,email:extracted.email,role:extracted.currentRole,skills,experience,score,jobId},summary:extracted.summary,education:cleanStrings(extracted.education)},{status:201});
  }catch(error){return Response.json({error:error instanceof Error?error.message:"Unable to process résumé"},{status:500})}
}

export async function GET(request:Request){
  try{const appEnv=env as unknown as ResumeEnv;await ensureTable(appEnv);const id=Number(new URL(request.url).searchParams.get("id"));if(!id)return Response.json({error:"Resume id is required."},{status:400});const record=await appEnv.DB.prepare("SELECT storage_key,file_name,mime_type FROM resumes WHERE id = ?").bind(id).first<{storage_key:string;file_name:string;mime_type:string}>();if(!record)return Response.json({error:"Résumé not found."},{status:404});const object=await appEnv.RESUMES.get(record.storage_key);if(!object)return Response.json({error:"Résumé file is unavailable."},{status:404});return new Response(object.body,{headers:{"Content-Type":record.mime_type,"Content-Disposition":`attachment; filename="${record.file_name.replace(/[\r\n\"]/g,"")}"`,"Cache-Control":"private, no-store"}})}catch(error){return Response.json({error:error instanceof Error?error.message:"Unable to download résumé"},{status:500})}
}
