import { ensureCanonicalStatuses, ensureDatabase, ensureWorkspaceApplicationBackfill } from "./database.ts";

const COOKIE_NAME="recruitai_session";
const SESSION_SECONDS=60*60*24*7;
const PASSWORD_ITERATIONS=210_000;

export type AppUser={id:string;displayName:string;email:string;workspaceId:string|null;workspaceRole:string|null;accountType:"Recruiter"|"Candidate"};
export type RecruiterUser=AppUser&{workspaceId:string;workspaceRole:string;accountType:"Recruiter"};
export type CandidateUser=AppUser&{accountType:"Candidate"};
export type ApiIdentity={user:AppUser;response?:never}|{user?:never;response:Response};
export type RecruiterIdentity={user:RecruiterUser;response?:never}|{user?:never;response:Response};
export type CandidateIdentity={user:CandidateUser;response?:never}|{user?:never;response:Response};

function bytesToBase64(bytes:Uint8Array){let value="";for(const byte of bytes)value+=String.fromCharCode(byte);return btoa(value)}
function base64ToBytes(value:string){return Uint8Array.from(atob(value),character=>character.charCodeAt(0))}
export async function hashToken(value:string){const data=new TextEncoder().encode(value);return bytesToBase64(new Uint8Array(await crypto.subtle.digest("SHA-256",data)))}
function randomToken(size=32){const bytes=new Uint8Array(size);crypto.getRandomValues(bytes);return bytesToBase64(bytes).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"")}
function readCookie(request:Request,name:string){const cookie=request.headers.get("cookie")??"";for(const part of cookie.split(";")){const [key,...rest]=part.trim().split("=");if(key===name)return decodeURIComponent(rest.join("="))}return null}
function readSessionToken(request:Request){const cookie=readCookie(request,COOKIE_NAME);if(cookie)return cookie;const match=/^Bearer\s+([^\s]+)$/i.exec(request.headers.get("authorization")??"");return match?.[1]??null}
function sessionCookie(request:Request,token:string,maxAge:number){const secure=new URL(request.url).protocol==="https:"?"; Secure":"";return `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`}

export function normalizeEmail(value:unknown){return String(value??"").trim().toLowerCase()}
export function validatePassword(password:string){return password.length>=8&&/[A-Za-z]/.test(password)&&/[0-9]/.test(password)?null:"Password must contain at least 8 characters, including a letter and number."}
export function validateRegistration(body:Record<string,unknown>):string|null{
  const name=String(body.name??"").trim();const email=normalizeEmail(body.email);const password=String(body.password??"");
  if(name.length<2)return "Enter your full name.";
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return "Enter a valid email address.";
  if(validatePassword(password))return validatePassword(password);
  return null;
}

export async function hashPassword(password:string,salt=randomToken(18)){const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveBits"]);const bits=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:base64ToBytes(salt.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(salt.length/4)*4,"=")),iterations:PASSWORD_ITERATIONS},key,256);return {salt,hash:bytesToBase64(new Uint8Array(bits))}}
export async function verifyPassword(password:string,salt:string,expected:string){const actual=(await hashPassword(password,salt)).hash;const left=new TextEncoder().encode(actual);const right=new TextEncoder().encode(expected);if(left.length!==right.length)return false;let mismatch=0;for(let index=0;index<left.length;index++)mismatch|=left[index]^right[index];return mismatch===0}

export async function createSession(request:Request,db:D1Database,userId:string){const token=randomToken();const tokenHash=await hashToken(token);const now=new Date();const expires=new Date(now.getTime()+SESSION_SECONDS*1000);await db.prepare("INSERT INTO auth_sessions (token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)").bind(tokenHash,userId,expires.toISOString(),now.toISOString()).run();return sessionCookie(request,token,SESSION_SECONDS)}
export async function clearSession(request:Request,db:D1Database){const token=readCookie(request,COOKIE_NAME);if(token)await db.prepare("DELETE FROM auth_sessions WHERE token_hash=?").bind(await hashToken(token)).run();return sessionCookie(request,"",0)}
export async function createPasswordReset(db:D1Database,userId:string){const token=randomToken();const now=new Date();const expires=new Date(now.getTime()+30*60*1000);await db.batch([db.prepare("DELETE FROM password_resets WHERE user_id=? OR expires_at<=?").bind(userId,now.toISOString()),db.prepare("INSERT INTO password_resets (token_hash,user_id,expires_at,used_at,created_at) VALUES (?,?,?,NULL,?)").bind(await hashToken(token),userId,expires.toISOString(),now.toISOString())]);return token}

export async function createPersonalWorkspace(db:D1Database,user:{id:string;name:string;email:string;createdAt:string}){
  const workspaceId=crypto.randomUUID();
  await db.batch([
    db.prepare("INSERT INTO workspaces (id,name,created_by,created_at) VALUES (?,?,?,?)").bind(workspaceId,`${user.name}'s workspace`,user.id,user.createdAt),
    db.prepare("INSERT INTO workspace_members (workspace_id,user_id,role,status,created_at) VALUES (?,?,'Owner','Active',?)").bind(workspaceId,user.id,user.createdAt),
  ]);
  return workspaceId;
}

async function ensureUserWorkspace(db:D1Database,user:{id:string;name:string;email:string;created_at:string}){
  const membership=await db.prepare("SELECT workspace_id,role FROM workspace_members WHERE user_id=? AND status='Active' ORDER BY created_at LIMIT 1").bind(user.id).first<{workspace_id:string;role:string}>();
  if(membership){await ensureWorkspaceApplicationBackfill(db,membership.workspace_id);await ensureCanonicalStatuses(db,membership.workspace_id);return membership}
  const workspaceId=await createPersonalWorkspace(db,{id:user.id,name:user.name,email:user.email,createdAt:user.created_at});
  const first=await db.prepare("SELECT id FROM users ORDER BY created_at,id LIMIT 1").first<{id:string}>();
  if(first?.id===user.id){
    await db.batch(["jobs","candidates","interviews","ai_analyses","resumes","audit_logs"].map(table=>db.prepare(`UPDATE ${table} SET workspace_id=? WHERE workspace_id IS NULL`).bind(workspaceId)));
  }
  await ensureWorkspaceApplicationBackfill(db,workspaceId);
  await ensureCanonicalStatuses(db,workspaceId);
  return {workspace_id:workspaceId,role:"Owner"};
}

export async function getSessionUser(request:Request,db:D1Database):Promise<AppUser|null>{await ensureDatabase(db);const token=readSessionToken(request);if(!token)return null;const tokenHash=await hashToken(token);const row=await db.prepare("SELECT u.id,u.name,u.email,u.created_at,u.account_type,s.expires_at FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?").bind(tokenHash).first<{id:string;name:string;email:string;created_at:string;account_type:string;expires_at:string}>();if(!row||new Date(row.expires_at)<=new Date()){if(row)await db.prepare("DELETE FROM auth_sessions WHERE token_hash=?").bind(tokenHash).run();return null}if(row.account_type==="Candidate")return {id:row.id,displayName:row.name,email:row.email,workspaceId:null,workspaceRole:null,accountType:"Candidate"};const membership=await ensureUserWorkspace(db,row);return {id:row.id,displayName:row.name,email:row.email,workspaceId:membership.workspace_id,workspaceRole:membership.role,accountType:"Recruiter"}}
function mutationOriginIsTrusted(request:Request){if(["GET","HEAD","OPTIONS"].includes(request.method))return true;const site=request.headers.get("sec-fetch-site");if(site==="cross-site")return false;const origin=request.headers.get("origin");return !origin||origin===new URL(request.url).origin}
export async function requireApiUser(request:Request,db:D1Database):Promise<ApiIdentity>{if(!mutationOriginIsTrusted(request))return {response:Response.json({error:"Request origin is not allowed."},{status:403})};const user=await getSessionUser(request,db);return user?{user}:{response:Response.json({error:"Authentication required."},{status:401})}}
export async function requireRecruiterUser(request:Request,db:D1Database):Promise<RecruiterIdentity>{const identity=await requireApiUser(request,db);if(identity.response)return identity;if(identity.user.accountType!=="Recruiter"||!identity.user.workspaceId)return {response:Response.json({error:"Recruiter access is required."},{status:403})};if(!["GET","HEAD","OPTIONS"].includes(request.method)&&identity.user.workspaceRole==="Viewer")return {response:Response.json({error:"Your workspace role is read-only."},{status:403})};return {user:identity.user as RecruiterUser}}
export async function requireCandidateUser(request:Request,db:D1Database):Promise<CandidateIdentity>{const identity=await requireApiUser(request,db);if(identity.response)return identity;if(identity.user.accountType!=="Candidate")return {response:Response.json({error:"Candidate access is required."},{status:403})};return {user:identity.user as CandidateUser}}
