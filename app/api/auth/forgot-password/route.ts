import { env } from "cloudflare:workers";
import { createPasswordReset, normalizeEmail } from "../../_lib/auth";
import { enforceRateLimit, ensureDatabase, writeAudit } from "../../_lib/database";
import { sendPasswordResetEmail } from "../../_lib/email";

type ForgotEnv={DB:D1Database;RESEND_API_KEY?:string;AUTH_EMAIL_FROM?:string;AUTH_APP_URL?:string};
const SUCCESS="If an account exists for that email, a password reset link has been sent.";

export async function POST(request:Request){
  try{const appEnv=env as unknown as ForgotEnv;await ensureDatabase(appEnv.DB);const url=new URL(request.url);const local=["localhost","127.0.0.1"].includes(url.hostname);if(!local&&(!appEnv.RESEND_API_KEY||!appEnv.AUTH_EMAIL_FROM))return Response.json({error:"Password reset email is not configured yet."},{status:503});const ip=request.headers.get("cf-connecting-ip")??request.headers.get("x-forwarded-for")?.split(",")[0]??"unknown";const limited=await enforceRateLimit(appEnv.DB,{actor:ip,scope:"forgot-password",limit:5,windowSeconds:3600});if(limited)return limited;const body=await request.json() as Record<string,unknown>;const email=normalizeEmail(body.email);if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return Response.json({error:"Enter a valid email address."},{status:400});const user=await appEnv.DB.prepare("SELECT id,email FROM users WHERE email=?").bind(email).first<{id:string;email:string}>();if(!user)return Response.json({ok:true,message:SUCCESS});const token=await createPasswordReset(appEnv.DB,user.id);const configuredOrigin=appEnv.AUTH_APP_URL?.trim();const origin=configuredOrigin&&/^https?:\/\//.test(configuredOrigin)?configuredOrigin.replace(/\/$/,""):url.origin;const resetUrl=`${origin}/reset-password?token=${encodeURIComponent(token)}`;if(!local)await sendPasswordResetEmail(appEnv,user.email,resetUrl);await writeAudit(appEnv.DB,{actor:user.email,action:"request_password_reset",entityType:"user",entityId:user.id});return Response.json({ok:true,message:SUCCESS,...(local?{debugResetUrl:resetUrl}:{})})}catch(error){return Response.json({error:error instanceof Error?error.message:"Unable to request a password reset."},{status:500})}
}
