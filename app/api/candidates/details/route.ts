import { env } from "cloudflare:workers";
import { requireRecruiterUser } from "../../_lib/auth";
import { ensureDatabase, syncLegacyCandidate, writeAudit } from "../../_lib/database";

async function authorizedApplication(candidateId:number,workspaceId:string){
  const candidate=await env.DB.prepare("SELECT id FROM candidates WHERE id=? AND workspace_id=?").bind(candidateId,workspaceId).first();if(!candidate)return null;
  return syncLegacyCandidate(env.DB,{workspaceId,candidateId});
}

export async function GET(request:Request){
  const identity=await requireRecruiterUser(request,env.DB);if(identity.response)return identity.response;
  try{await ensureDatabase(env.DB);const candidateId=Number(new URL(request.url).searchParams.get("candidateId"));if(!candidateId)return Response.json({error:"candidateId is required."},{status:400});const application=await authorizedApplication(candidateId,identity.user.workspaceId);if(!application)return Response.json({error:"Candidate not found."},{status:404});const [notes,history]=await env.DB.batch([env.DB.prepare("SELECT n.id,n.body,n.created_at,n.updated_at,u.name AS author_name FROM candidate_notes n JOIN users u ON u.id=n.author_user_id WHERE n.application_id=? AND n.workspace_id=? ORDER BY n.created_at DESC").bind(application.applicationId,identity.user.workspaceId),env.DB.prepare("SELECT from_status,to_status,reason,created_at FROM application_status_history WHERE application_id=? AND workspace_id=? ORDER BY created_at DESC").bind(application.applicationId,identity.user.workspaceId)]);return Response.json({applicationId:application.applicationId,notes:notes.results,statusHistory:history.results})}catch{return Response.json({error:"Unable to load candidate details."},{status:500})}
}

export async function POST(request:Request){
  const identity=await requireRecruiterUser(request,env.DB);if(identity.response)return identity.response;
  try{await ensureDatabase(env.DB);const body=await request.json() as Record<string,unknown>;const candidateId=Number(body.candidateId);const note=String(body.note??"").trim();if(!candidateId||note.length<1||note.length>2000)return Response.json({error:"Candidate and a note of 1–2000 characters are required."},{status:400});const application=await authorizedApplication(candidateId,identity.user.workspaceId);if(!application)return Response.json({error:"Candidate not found."},{status:404});const now=new Date().toISOString();const result=await env.DB.prepare("INSERT INTO candidate_notes (workspace_id,application_id,author_user_id,body,created_at,updated_at) VALUES (?,?,?,?,?,?)").bind(identity.user.workspaceId,application.applicationId,identity.user.id,note,now,now).run();await writeAudit(env.DB,{actor:identity.user.email,workspaceId:identity.user.workspaceId,action:"create_note",entityType:"application",entityId:application.applicationId,metadata:{noteId:result.meta.last_row_id}});return Response.json({id:Number(result.meta.last_row_id),createdAt:now},{status:201})}catch{return Response.json({error:"Unable to save candidate note."},{status:500})}
}

export async function DELETE(request:Request){
  const identity=await requireRecruiterUser(request,env.DB);if(identity.response)return identity.response;
  try{await ensureDatabase(env.DB);const noteId=Number(new URL(request.url).searchParams.get("noteId"));if(!noteId)return Response.json({error:"noteId is required."},{status:400});const result=await env.DB.prepare("DELETE FROM candidate_notes WHERE id=? AND workspace_id=?").bind(noteId,identity.user.workspaceId).run();if(!result.meta.changes)return Response.json({error:"Note not found."},{status:404});await writeAudit(env.DB,{actor:identity.user.email,workspaceId:identity.user.workspaceId,action:"delete_note",entityType:"candidate_note",entityId:noteId});return Response.json({ok:true})}catch{return Response.json({error:"Unable to delete candidate note."},{status:500})}
}
