"use client";

import { FormEvent, useState } from "react";

export default function AuthForm({mode}:{mode:"login"|"register"}){
  const [error,setError]=useState("");
  const [saving,setSaving]=useState(false);
  const register=mode==="register";

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setSaving(true);setError("");const form=new FormData(event.currentTarget);
    try{const response=await fetch(`/api/auth/${mode}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:form.get("name"),email:form.get("email"),password:form.get("password")})});const payload=await response.json() as {error?:string};if(!response.ok)throw new Error(payload.error??"The request could not be completed.");window.location.replace("/")}
    catch(reason){setError(reason instanceof Error?reason.message:"The request could not be completed.")}
    finally{setSaving(false)}
  }

  return <main className="auth-page">
    <section className="auth-brand"><a className="auth-logo" href="/"><span>R</span>Recruit<b>AI</b></a><div><p>RECRUITING, SIMPLIFIED</p><h1>Build stronger teams with evidence—not guesswork.</h1><span>Manage jobs, automatically create candidate profiles from résumés, and keep every hiring decision organized.</span></div><small>Private résumé storage · Explainable matching · Human-led decisions</small></section>
    <section className="auth-panel"><div className="auth-card"><div className="auth-heading"><span className="auth-mini-logo">R</span><p>{register?"START YOUR WORKSPACE":"WELCOME BACK"}</p><h2>{register?"Create recruiter account":"Sign in to RecruitAI"}</h2><span>{register?"Use your work email to create a secure account.":"Enter the email and password you registered with."}</span></div>{error&&<div className="auth-error">{error}</div>}<form onSubmit={submit}>{register&&<label><span>Full name</span><input name="name" autoComplete="name" required minLength={2} placeholder="Your full name" /></label>}<label><span>Work email</span><input name="email" type="email" autoComplete="email" required placeholder="you@company.com" /></label><label><span>Password</span><input name="password" type="password" autoComplete={register?"new-password":"current-password"} required minLength={8} placeholder="At least 8 characters" /></label>{!register&&<a className="forgot-link" href="/forgot-password">Forgot password?</a>}{register&&<p className="password-help">Use at least 8 characters with a letter and number.</p>}<button className="auth-submit" disabled={saving}>{saving?(register?"Creating account…":"Signing in…"):(register?"Create account":"Sign in")}</button></form><p className="auth-switch">{register?"Already have an account?":"New to RecruitAI?"} <a href={register?"/login":"/register"}>{register?"Sign in":"Create an account"}</a></p><p className="auth-privacy">Your account and résumé data are stored securely. RecruitAI never uses protected characteristics for candidate scoring.</p></div></section>
  </main>
}
