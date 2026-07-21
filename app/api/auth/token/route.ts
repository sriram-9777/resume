import { env } from "cloudflare:workers";
import { hashToken, requireApiUser } from "../../_lib/auth";
import { createAccessToken } from "../../_lib/jwt";
import { enforceRateLimit } from "../../_lib/database";

type TokenEnv={DB:D1Database;JWT_SECRET?:string};

export async function POST(request:Request){
  const appEnv=env as unknown as TokenEnv;const identity=await requireApiUser(request,appEnv.DB);if(identity.response)return identity.response;
  const limited=await enforceRateLimit(appEnv.DB,{actor:identity.user.id,scope:"auth-token",limit:20,windowSeconds:3600});if(limited)return limited;
  if(!appEnv.JWT_SECRET)return Response.json({error:"Integration tokens are not configured."},{status:503});
  try{const token=await createAccessToken(identity.user,appEnv.JWT_SECRET);const now=new Date();await appEnv.DB.prepare("DELETE FROM auth_sessions WHERE expires_at<=?").bind(now.toISOString()).run();await appEnv.DB.prepare("INSERT INTO auth_sessions (token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)").bind(await hashToken(token),identity.user.id,new Date(now.getTime()+15*60*1000).toISOString(),now.toISOString()).run();return Response.json({accessToken:token,tokenType:"Bearer",expiresIn:900},{headers:{"Cache-Control":"no-store"}})}catch(error){console.error("Token issue failed",error);return Response.json({error:"Integration tokens are not configured securely."},{status:503})}
}
