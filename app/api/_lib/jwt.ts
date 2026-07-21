import type { AppUser } from "./auth";

const encoder=new TextEncoder();
function base64Url(bytes:Uint8Array){let value="";for(const byte of bytes)value+=String.fromCharCode(byte);return btoa(value).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"")}
function jsonPart(value:unknown){return base64Url(encoder.encode(JSON.stringify(value)))}
async function signingKey(secret:string){return crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign","verify"])}

export async function createAccessToken(user:AppUser,secret:string,now=Math.floor(Date.now()/1000)){
  if(secret.length<32)throw new Error("JWT_SECRET must contain at least 32 characters.");
  const header=jsonPart({alg:"HS256",typ:"JWT"});
  const payload=jsonPart({sub:user.id,name:user.displayName,email:user.email,accountType:user.accountType,workspaceId:user.workspaceId,role:user.workspaceRole,iss:"recruitai",aud:"recruitai-api",iat:now,exp:now+15*60,jti:crypto.randomUUID()});
  const input=`${header}.${payload}`;const signature=new Uint8Array(await crypto.subtle.sign("HMAC",await signingKey(secret),encoder.encode(input)));
  return `${input}.${base64Url(signature)}`;
}
