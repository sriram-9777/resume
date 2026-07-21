"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";

export default function AuthForm({mode,audience="Recruiter"}:{mode:"login"|"register";audience?:"Recruiter"|"Candidate"}){
  const [error,setError]=useState("");
  const [saving,setSaving]=useState(false);
  const register=mode==="register";
  const candidate=audience==="Candidate";

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setSaving(true);setError("");const form=new FormData(event.currentTarget);
    try{const response=await fetch(`/api/auth/${mode}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:form.get("name"),email:form.get("email"),password:form.get("password"),accountType:audience})});const payload=await response.json() as {error?:string;user?:{accountType?:string}};if(!response.ok)throw new Error(payload.error??"The request could not be completed.");window.location.replace(payload.user?.accountType==="Candidate"?"/candidate":"/")}
    catch(reason){setError(reason instanceof Error?reason.message:"The request could not be completed.")}
    finally{setSaving(false)}
  }

  return <main className="auth-page">
    <section className="auth-brand"><Link className="auth-logo" href={candidate?"/candidate":"/"}><span>R</span>Recruit<b>AI</b></Link><div><p>{candidate?"YOUR CAREER, EXPLAINED":"RECRUITING, SIMPLIFIED"}</p><h1>{candidate?"Track every application and build a stronger résumé.":"Build stronger teams with evidence—not guesswork."}</h1><span>{candidate?"Apply to matching roles, understand skill gaps, prepare for interviews, and receive constructive feedback.":"Manage jobs, automatically create candidate profiles from résumés, and keep every hiring decision organized."}</span></div><small>Private résumé storage · Explainable matching · Human-led decisions</small></section>
    <section className="auth-panel"><div className="auth-card"><div className="auth-heading"><span className="auth-mini-logo">R</span><p>{register?(candidate?"CREATE CANDIDATE PROFILE":"START YOUR WORKSPACE"):"WELCOME BACK"}</p><h2>{register?`Create ${candidate?"candidate":"recruiter"} account`:`${candidate?"Candidate":"Recruiter"} sign in`}</h2><span>{register?"Use your email to create a secure account.":"Enter the email and password you registered with."}</span></div>{error&&<div className="auth-error" role="alert">{error}</div>}<form onSubmit={submit}>{register&&<label><span>Full name</span><input name="name" autoComplete="name" required minLength={2} placeholder="Your full name" /></label>}<label><span>{candidate?"Email":"Work email"}</span><input name="email" type="email" autoComplete="email" required placeholder="you@example.com" /></label><label><span>Password</span><input name="password" type="password" autoComplete={register?"new-password":"current-password"} required minLength={8} placeholder="At least 8 characters" /></label>{!register&&<Link className="forgot-link" href="/forgot-password">Forgot password?</Link>}{register&&<p className="password-help">Use at least 8 characters with a letter and number.</p>}<button className="auth-submit" disabled={saving}>{saving?(register?"Creating account…":"Signing in…"):(register?"Create account":"Sign in")}</button></form><p className="auth-switch">{register?"Already have an account?":"New to RecruitAI?"} <Link href={candidate?(register?"/candidate/login":"/candidate/register"):(register?"/login":"/register")}>{register?"Sign in":"Create an account"}</Link></p><p className="auth-switch"><Link href={candidate?"/login":"/candidate/login"}>{candidate?"Recruiter sign in":"Candidate sign in"}</Link></p><p className="auth-privacy">Your account and résumé data are stored securely. RecruitAI never uses protected characteristics for candidate scoring.</p></div></section>
  </main>
}
