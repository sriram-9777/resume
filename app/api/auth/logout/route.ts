import { env } from "cloudflare:workers";
import { clearSession, requireApiUser } from "../../_lib/auth";
import { writeAudit } from "../../_lib/database";

export async function POST(request:Request){try{const identity=await requireApiUser(request,env.DB);if(identity.response?.status===403)return identity.response;const cookie=await clearSession(request,env.DB);if(identity.user)await writeAudit(env.DB,{actor:identity.user.email,action:"logout",entityType:"user",entityId:identity.user.id});return new Response(null,{status:204,headers:{"Set-Cookie":cookie}})}catch{return new Response(null,{status:204})}}
