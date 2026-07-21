import { env } from "cloudflare:workers";
import { ensureDatabase } from "../../_lib/database";

type HealthEnv={DB:D1Database;RESUMES:R2Bucket;GEMINI_API_KEY?:string};
export async function GET(){const appEnv=env as unknown as HealthEnv;try{await ensureDatabase(appEnv.DB);await appEnv.DB.prepare("SELECT 1 AS ok").first();return Response.json({status:"ready",checks:{database:"ok",objectStorage:appEnv.RESUMES?"configured":"missing",ai:appEnv.GEMINI_API_KEY?"configured":"missing"},timestamp:new Date().toISOString()},{headers:{"Cache-Control":"no-store"}})}catch(error){console.error("Readiness check failed",error);return Response.json({status:"not_ready",checks:{database:"failed"},timestamp:new Date().toISOString()},{status:503,headers:{"Cache-Control":"no-store"}})}}
