import { env } from "cloudflare:workers";
import { requireApiUser } from "../_lib/auth";
import { ensureDatabase, writeAudit } from "../_lib/database";
import { cleanSkills, parseSkills, scoreCandidate } from "../_lib/scoring";
import { validateWorkspacePayload } from "../_lib/validation";

type JobRow = { id:number; title:string; department:string; location:string; employment_type:string; description:string; skills:string; min_experience:number; status:string; created_at:string };
type CandidateRow = { id:number; name:string; email:string; role:string; experience:number; skills:string; job_id:number|null; stage:string; score:number; created_at:string };
type ResumeRow = { id:number; candidate_id:number; candidate_name:string; file_name:string; mime_type:string; size:number; status:string; source:string; parsed_data:string; created_at:string };

function shapeJob(row: JobRow) { return { id:row.id,title:row.title,department:row.department,location:row.location,employmentType:row.employment_type,description:row.description,skills:parseSkills(row.skills),minExperience:row.min_experience,status:row.status,createdAt:row.created_at }; }
function shapeCandidate(row: CandidateRow) { return { id:row.id,name:row.name,email:row.email,role:row.role,experience:row.experience,skills:parseSkills(row.skills),jobId:row.job_id,stage:row.stage,score:row.score,createdAt:row.created_at }; }
function parseProfile(value:string){try{const parsed=JSON.parse(value) as unknown;return parsed&&typeof parsed==="object"?parsed:null}catch{return null}}
function pageNumber(value:string|null, fallback:number, max=100){ return Math.min(max,Math.max(1,Number(value)||fallback)); }

export async function GET(request: Request) {
  const identity = await requireApiUser(request,env.DB); if (identity.response) return identity.response;
  try {
    await ensureDatabase(env.DB);
    const params=new URL(request.url).searchParams;
    const pageSize=pageNumber(params.get("pageSize"),50);
    const jobPage=pageNumber(params.get("jobPage"),1,100000);
    const candidatePage=pageNumber(params.get("candidatePage"),1,100000);
    const query=(params.get("q")??"").trim().slice(0,100);
    const stage=(params.get("stage")??"").trim();
    const jobStatus=(params.get("jobStatus")??"").trim();
    const candidateWhere:string[]=[]; const candidateBinds:unknown[]=[];
    const jobWhere:string[]=[]; const jobBinds:unknown[]=[];
    if(query){const like=`%${query}%`;candidateWhere.push("(name LIKE ? OR email LIKE ? OR role LIKE ? OR skills LIKE ?)");candidateBinds.push(like,like,like,like);jobWhere.push("(title LIKE ? OR department LIKE ? OR location LIKE ? OR skills LIKE ?)");jobBinds.push(like,like,like,like)}
    if(stage){candidateWhere.push("stage = ?");candidateBinds.push(stage)}
    if(jobStatus){jobWhere.push("status = ?");jobBinds.push(jobStatus)}
    const candidateClause=candidateWhere.length?` WHERE ${candidateWhere.join(" AND ")}`:"";
    const jobClause=jobWhere.length?` WHERE ${jobWhere.join(" AND ")}`:"";
    const [jobsResult,candidatesResult,interviewsResult,resumesResult,jobCount,candidateCount]=await env.DB.batch([
      env.DB.prepare(`SELECT * FROM jobs${jobClause} ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?`).bind(...jobBinds,pageSize,(jobPage-1)*pageSize),
      env.DB.prepare(`SELECT * FROM candidates${candidateClause} ORDER BY score DESC,created_at DESC LIMIT ? OFFSET ?`).bind(...candidateBinds,pageSize,(candidatePage-1)*pageSize),
      env.DB.prepare("SELECT i.*,c.name AS candidate_name,c.role AS candidate_role FROM interviews i JOIN candidates c ON c.id=i.candidate_id ORDER BY i.scheduled_at ASC LIMIT 100"),
      env.DB.prepare("SELECT r.id,r.candidate_id,r.file_name,r.mime_type,r.size,r.status,r.source,r.parsed_data,r.created_at,c.name AS candidate_name FROM resumes r JOIN candidates c ON c.id=r.candidate_id ORDER BY r.created_at DESC LIMIT 100"),
      env.DB.prepare(`SELECT COUNT(*) AS count FROM jobs${jobClause}`).bind(...jobBinds),
      env.DB.prepare(`SELECT COUNT(*) AS count FROM candidates${candidateClause}`).bind(...candidateBinds),
    ]);
    const jobsTotal=Number((jobCount.results[0] as {count:number}|undefined)?.count??0);
    const candidatesTotal=Number((candidateCount.results[0] as {count:number}|undefined)?.count??0);
    const resumeRows=resumesResult.results as unknown as ResumeRow[];const profiles=new Map<number,unknown>();for(const resume of resumeRows)if(!profiles.has(resume.candidate_id))profiles.set(resume.candidate_id,parseProfile(resume.parsed_data));
    const candidates=(candidatesResult.results as unknown as CandidateRow[]).map(row=>({...shapeCandidate(row),resumeProfile:profiles.get(row.id)??null}));const resumes=resumeRows.map(({parsed_data:_,...resume})=>resume);
    return Response.json({user:{displayName:identity.user.displayName,email:identity.user.email},jobs:(jobsResult.results as unknown as JobRow[]).map(shapeJob),candidates,interviews:interviewsResult.results,resumes,pagination:{jobs:{page:jobPage,pageSize,total:jobsTotal,totalPages:Math.ceil(jobsTotal/pageSize)},candidates:{page:candidatePage,pageSize,total:candidatesTotal,totalPages:Math.ceil(candidatesTotal/pageSize)}}});
  } catch(error){return Response.json({error:error instanceof Error?error.message:"Unable to load workspace"},{status:500})}
}

export async function POST(request: Request) {
  const identity=await requireApiUser(request,env.DB); if(identity.response)return identity.response;
  try{
    await ensureDatabase(env.DB); const body=await request.json() as Record<string,unknown>;
    const validation=validateWorkspacePayload(body);if(validation)return Response.json({error:validation},{status:400});
    const kind=String(body.kind);const now=new Date().toISOString();let entityId:number|undefined;
    if(kind==="job"){
      const result=await env.DB.prepare("INSERT INTO jobs (title,department,location,employment_type,description,skills,min_experience,status,created_at) VALUES (?,?,?,?,?,?,?,'Open',?)").bind(String(body.title).trim(),String(body.department).trim(),String(body.location).trim(),String(body.employmentType??"Full-time"),String(body.description??"").trim(),JSON.stringify(cleanSkills(body.skills)),Math.max(0,Number(body.minExperience)||0),now).run();entityId=Number(result.meta.last_row_id);
    }else if(kind==="candidate"){
      const skills=cleanSkills(body.skills);const experience=Math.max(0,Number(body.experience)||0);const jobId=body.jobId?Number(body.jobId):null;const job=jobId?await env.DB.prepare("SELECT * FROM jobs WHERE id=?").bind(jobId).first<JobRow>():null;const score=scoreCandidate(skills,experience,job??undefined);const result=await env.DB.prepare("INSERT INTO candidates (name,email,role,experience,skills,job_id,stage,score,created_at) VALUES (?,?,?,?,?,?,'New',?,?)").bind(String(body.name).trim(),String(body.email).trim(),String(body.role).trim(),experience,JSON.stringify(skills),jobId,score,now).run();entityId=Number(result.meta.last_row_id);await writeAudit(env.DB,{actor:identity.user.email,action:"create",entityType:kind,entityId});return Response.json({id:entityId,score},{status:201});
    }else if(kind==="interview"){
      const result=await env.DB.prepare("INSERT INTO interviews (candidate_id,scheduled_at,format,status,created_at) VALUES (?,?,?,'Scheduled',?)").bind(Number(body.candidateId),String(body.scheduledAt),String(body.format??"Video"),now).run();entityId=Number(result.meta.last_row_id);await env.DB.prepare("UPDATE candidates SET stage='Interview' WHERE id=?").bind(Number(body.candidateId)).run();
    }else{
      const count=await env.DB.prepare("SELECT COUNT(*) AS count FROM jobs").first<{count:number}>();if((count?.count??0)>0)return Response.json({error:"Sample data can only be added to an empty workspace."},{status:409});const job=await env.DB.prepare("INSERT INTO jobs (title,department,location,employment_type,description,skills,min_experience,status,created_at) VALUES ('Senior ML Engineer','Engineering','Bengaluru · Hybrid','Full-time','Build and deploy production machine learning systems.','[\"Python\",\"PyTorch\",\"AWS\"]',5,'Open',?)").bind(now).run();const jobId=Number(job.meta.last_row_id);await env.DB.batch([env.DB.prepare("INSERT INTO candidates (name,email,role,experience,skills,job_id,stage,score,created_at) VALUES ('Aarav Mehta','aarav@example.com','Senior ML Engineer',6,'[\"Python\",\"PyTorch\",\"AWS\"]',?,'Interview',99,?)").bind(jobId,now),env.DB.prepare("INSERT INTO candidates (name,email,role,experience,skills,job_id,stage,score,created_at) VALUES ('Sara Khan','sara@example.com','Machine Learning Engineer',5,'[\"Python\",\"TensorFlow\",\"MLOps\"]',?,'Screening',50,?)").bind(jobId,now)]);entityId=jobId;
    }
    await writeAudit(env.DB,{actor:identity.user.email,action:"create",entityType:kind,entityId});return Response.json({id:entityId,ok:true},{status:201});
  }catch(error){return Response.json({error:error instanceof Error?error.message:"Unable to save record"},{status:500})}
}

export async function PATCH(request:Request){
  const identity=await requireApiUser(request,env.DB);if(identity.response)return identity.response;
  try{await ensureDatabase(env.DB);const body=await request.json() as Record<string,unknown>;const id=Number(body.id);if(!id)return Response.json({error:"A valid id is required."},{status:400});if(body.kind==="candidate-stage"){const stage=String(body.stage??"");if(!["New","Review","Screening","Interview","Offer","Hired","Rejected"].includes(stage))return Response.json({error:"Invalid stage."},{status:400});await env.DB.prepare("UPDATE candidates SET stage=? WHERE id=?").bind(stage,id).run();await writeAudit(env.DB,{actor:identity.user.email,action:"update_stage",entityType:"candidate",entityId:id,metadata:{stage}});return Response.json({ok:true})}if(body.kind==="job-status"){const status=String(body.status??"");if(!["Open","Paused","Closed"].includes(status))return Response.json({error:"Invalid status."},{status:400});await env.DB.prepare("UPDATE jobs SET status=? WHERE id=?").bind(status,id).run();await writeAudit(env.DB,{actor:identity.user.email,action:"update_status",entityType:"job",entityId:id,metadata:{status}});return Response.json({ok:true})}return Response.json({error:"Unknown update."},{status:400})}catch(error){return Response.json({error:error instanceof Error?error.message:"Unable to update record"},{status:500})}
}

export async function DELETE(request:Request){
  const identity=await requireApiUser(request,env.DB);if(identity.response)return identity.response;
  try{await ensureDatabase(env.DB);const url=new URL(request.url);const kind=url.searchParams.get("kind");const id=Number(url.searchParams.get("id"));if(!id||!["job","candidate","interview"].includes(kind??""))return Response.json({error:"Invalid delete request."},{status:400});const table=kind==="job"?"jobs":kind==="candidate"?"candidates":"interviews";await env.DB.prepare(`DELETE FROM ${table} WHERE id=?`).bind(id).run();await writeAudit(env.DB,{actor:identity.user.email,action:"delete",entityType:kind!,entityId:id});return Response.json({ok:true})}catch(error){return Response.json({error:error instanceof Error?error.message:"Unable to delete record"},{status:500})}
}
