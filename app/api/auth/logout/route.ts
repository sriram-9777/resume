import { env } from "cloudflare:workers";
import { clearSession, getSessionUser } from "../../_lib/auth";
import { writeAudit } from "../../_lib/database";

export async function POST(request:Request){try{const user=await getSessionUser(request,env.DB);const cookie=await clearSession(request,env.DB);if(user)await writeAudit(env.DB,{actor:user.email,action:"logout",entityType:"user",entityId:user.id});return new Response(null,{status:204,headers:{"Set-Cookie":cookie}})}catch{return new Response(null,{status:204})}}
