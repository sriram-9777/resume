import { env } from "cloudflare:workers";
import { getSessionUser } from "../../_lib/auth";

export async function GET(request:Request){try{const user=await getSessionUser(request,env.DB);return user?Response.json({user}):Response.json({error:"Authentication required."},{status:401})}catch{return Response.json({error:"Unable to read the session."},{status:500})}}
