import { env } from "cloudflare:workers";
import { requireCandidateUser } from "../../_lib/auth";
import { ensureDatabase } from "../../_lib/database";

export async function PATCH(request:Request){const identity=await requireCandidateUser(request,env.DB);if(identity.response)return identity.response;try{await ensureDatabase(env.DB);const body=await request.json() as Record<string,unknown>;const id=Number(body.id);const now=new Date().toISOString();const result=id?await env.DB.prepare("UPDATE notifications SET read_at=? WHERE id=? AND user_id=?").bind(now,id,identity.user.id).run():await env.DB.prepare("UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL").bind(now,identity.user.id).run();return Response.json({ok:true,updated:result.meta.changes})}catch{return Response.json({error:"Unable to update notifications."},{status:500})}}
