import { env } from "cloudflare:workers";
import { requireCandidateUser } from "../../_lib/auth";
import { enforceRateLimit, ensureDatabase, syncLegacyCandidate, writeAudit } from "../../_lib/database";
import { processResumePdf, type ProcessingJob } from "../../_lib/resume-processing";
import { validateResumeFile } from "../../_lib/validation";

type CandidateEnv={DB:D1Database;RESUMES:R2Bucket;GEMINI_API_KEY?:string};
type JobRow=ProcessingJob&{workspace_id:string;status:string};
function safeFileName(value:string){return value.replace(/[\r\n"]/g,"")}

export async function POST(request:Request){
  const appEnv=env as unknown as CandidateEnv;const identity=await requireCandidateUser(request,appEnv.DB);if(identity.response)return identity.response;let storedKey:string|null=null;
  try{
    await ensureDatabase(appEnv.DB);const limited=await enforceRateLimit(appEnv.DB,{actor:identity.user.email,scope:"candidate-apply",limit:20,windowSeconds:3600});if(limited)return limited;
    const form=await request.formData();const value=form.get("resume");const file=value instanceof File?value:null;const jobId=Number(form.get("jobId"));const validation=validateResumeFile(file,jobId);if(validation)return Response.json({error:validation.message},{status:validation.status});
    const job=await appEnv.DB.prepare("SELECT id,title,department,description,skills,min_experience,workspace_id,status FROM jobs WHERE id=? AND status='Open'").bind(jobId).first<JobRow>();if(!job)return Response.json({error:"The selected open job could not be found."},{status:404});
    const duplicate=await appEnv.DB.prepare("SELECT id FROM applications WHERE workspace_id=? AND job_id=? AND candidate_user_id=?").bind(job.workspace_id,jobId,identity.user.id).first();if(duplicate)return Response.json({error:"You have already applied to this job."},{status:409});if(!appEnv.GEMINI_API_KEY)return Response.json({error:"AI résumé processing is temporarily unavailable."},{status:503});
    const processed=await processResumePdf(file!,job,appEnv.GEMINI_API_KEY);if(!processed.ok)return Response.json({error:processed.error},{status:processed.status,headers:processed.retryAfter?{"Retry-After":processed.retryAfter}:undefined});
    const now=new Date().toISOString();const storageKey=`candidate-resumes/${identity.user.id}/${now.slice(0,10)}/${crypto.randomUUID()}.pdf`;await appEnv.RESUMES.put(storageKey,processed.bytes,{httpMetadata:{contentType:"application/pdf",contentDisposition:`attachment; filename="${safeFileName(file!.name)}"`},customMetadata:{originalName:file!.name,uploadedBy:identity.user.email,candidateUserId:identity.user.id}});storedKey=storageKey;
    const candidateResult=await appEnv.DB.prepare("INSERT INTO candidates (name,email,role,experience,skills,job_id,stage,score,created_at,workspace_id) VALUES (?,?,?,?,?,?,'Applied',?,?,?)").bind(processed.extracted.name?.trim()||identity.user.displayName,processed.extracted.email?.trim()||identity.user.email,processed.extracted.currentRole?.trim()||job.title,processed.experience,JSON.stringify(processed.skills),jobId,processed.score,now,job.workspace_id).run();const candidateId=Number(candidateResult.meta.last_row_id);
    const linked=await syncLegacyCandidate(appEnv.DB,{workspaceId:job.workspace_id,candidateId,source:"Candidate portal"});if(!linked)throw new Error("Application could not be created.");
    await appEnv.DB.batch([
      appEnv.DB.prepare("UPDATE candidate_profiles SET user_id=?,phone=?,location=?,headline=?,summary=?,experience_months=?,skills=?,education=?,certifications=?,projects=?,updated_at=? WHERE id=? AND workspace_id=?").bind(identity.user.id,processed.extracted.phone??"",processed.extracted.location??"",processed.extracted.headline??processed.extracted.currentRole??"",processed.extracted.summary??"",Math.round(processed.experience*12),JSON.stringify(processed.skills),JSON.stringify(processed.extracted.education??[]),JSON.stringify(processed.extracted.certifications??[]),JSON.stringify(processed.extracted.projects??[]),now,linked.profileId,job.workspace_id),
      appEnv.DB.prepare("UPDATE applications SET candidate_user_id=?,status='Applied',source='Candidate portal',updated_at=? WHERE id=? AND workspace_id=?").bind(identity.user.id,now,linked.applicationId,job.workspace_id),
    ]);
    const resume=await appEnv.DB.prepare("INSERT INTO resumes (candidate_id,storage_key,file_name,mime_type,size,status,source,parsed_data,uploaded_by,created_at,workspace_id,candidate_profile_id,application_id) VALUES (?,?,?,?,?,'Parsed','Candidate portal',?,?,?,?,?,?)").bind(candidateId,storageKey,file!.name,"application/pdf",file!.size,JSON.stringify(processed.profile),identity.user.email,now,job.workspace_id,linked.profileId,linked.applicationId).run();
    await writeAudit(appEnv.DB,{actor:identity.user.email,workspaceId:job.workspace_id,action:"submit_application",entityType:"application",entityId:linked.applicationId,metadata:{candidateId,jobId,resumeId:resume.meta.last_row_id,score:processed.score,model:processed.model,durationMs:processed.durationMs,attempts:processed.attempts,usage:processed.usage}});return Response.json({applicationId:linked.applicationId,status:"Applied",score:processed.score},{status:201});
  }catch{if(storedKey)try{await appEnv.RESUMES.delete(storedKey)}catch{}return Response.json({error:"Unable to submit the application."},{status:500})}
}
