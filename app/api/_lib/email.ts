type EmailEnv={RESEND_API_KEY?:string;AUTH_EMAIL_FROM?:string};

function escapeHtml(value:string){return value.replace(/[&<>"']/g,character=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[character]!))}

export async function sendPasswordResetEmail(appEnv:EmailEnv,to:string,resetUrl:string){
  if(!appEnv.RESEND_API_KEY||!appEnv.AUTH_EMAIL_FROM)throw new Error("Password reset email is not configured.");
  const safeUrl=escapeHtml(resetUrl);
  const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:`Bearer ${appEnv.RESEND_API_KEY}`,"Content-Type":"application/json","User-Agent":"RecruitAI/1.0","Idempotency-Key":crypto.randomUUID()},body:JSON.stringify({from:appEnv.AUTH_EMAIL_FROM,to:[to],subject:"Reset your RecruitAI password",html:`<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#242735"><h1 style="font-size:24px">Reset your password</h1><p>We received a request to reset your RecruitAI password. This link expires in 30 minutes.</p><p style="margin:28px 0"><a href="${safeUrl}" style="background:#6848dd;color:white;padding:13px 20px;border-radius:8px;text-decoration:none;font-weight:700">Choose a new password</a></p><p style="font-size:13px;color:#747989">If you did not request this, you can safely ignore this email.</p></div>`,text:`Reset your RecruitAI password using this link (expires in 30 minutes): ${resetUrl}`})});
  if(!response.ok){const payload=await response.json().catch(()=>null) as {message?:string}|null;throw new Error(payload?.message??"The reset email could not be sent.")}
}
