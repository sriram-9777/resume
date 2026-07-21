import assert from "node:assert/strict";

const base=(process.env.RECRUITAI_BASE_URL??"http://127.0.0.1:3000").replace(/\/$/,"");
const suffix=crypto.randomUUID().slice(0,8);let recruiterCookie="";let candidateCookie="";
async function request(path,{cookie,expected=200,...init}={}){const headers=new Headers(init.headers);if(cookie)headers.set("Cookie",cookie);if(init.body&&typeof init.body==="string")headers.set("Content-Type","application/json");const response=await fetch(`${base}${path}`,{...init,headers,redirect:"manual"});const text=await response.text();let payload;try{payload=JSON.parse(text)}catch{payload=text}assert.equal(response.status,expected,`${init.method??"GET"} ${path}: ${response.status} ${text}`);return {response,payload,cookie:response.headers.get("set-cookie")?.split(";",1)[0]??""}}

const live=await request("/api/health/live");assert.equal(live.payload.status,"ok");assert.equal(live.response.headers.get("x-content-type-options"),"nosniff");
await request("/api/workspace",{expected:401});

const recruiterEmail=`release-recruiter-${suffix}@example.com`;const recruiter=await request("/api/auth/register",{method:"POST",body:JSON.stringify({name:"Release Recruiter",email:recruiterEmail,password:"Release1234",accountType:"Recruiter"}),expected:201});recruiterCookie=recruiter.cookie;assert.ok(recruiterCookie);
const job=await request("/api/workspace",{method:"POST",cookie:recruiterCookie,body:JSON.stringify({kind:"job",title:`Release Engineer ${suffix}`,department:"Engineering",location:"Remote",employmentType:"Full-time",description:"Build and operate reliable services.",skills:["TypeScript","SQL"],minExperience:1}),expected:201});assert.ok(job.payload.id);
const workspace=await request("/api/workspace?page=1&pageSize=10",{cookie:recruiterCookie});assert.ok(workspace.payload.jobs.some(item=>item.id===job.payload.id));

const candidateEmail=`release-candidate-${suffix}@example.com`;const candidate=await request("/api/auth/register",{method:"POST",body:JSON.stringify({name:"Release Candidate",email:candidateEmail,password:"Release1234",accountType:"Candidate"}),expected:201});candidateCookie=candidate.cookie;assert.ok(candidateCookie);
await request("/api/workspace",{cookie:candidateCookie,expected:403});
const jobs=await request(`/api/candidate/jobs?q=${encodeURIComponent(suffix)}`,{cookie:candidateCookie});assert.ok(jobs.payload.jobs.some(item=>item.id===job.payload.id));
await request("/api/candidate/profile",{method:"PATCH",cookie:candidateCookie,body:JSON.stringify({headline:"Software Engineer",phone:"",location:"Remote",summary:"Builds reliable services.",skills:["TypeScript","SQL"],education:[],experience:[],certifications:[],projects:[]})});
const dashboard=await request("/api/candidate/dashboard",{cookie:candidateCookie});assert.ok(Array.isArray(dashboard.payload.applications));

const forgot=await request("/api/auth/forgot-password",{method:"POST",body:JSON.stringify({email:candidateEmail})});assert.ok(forgot.payload.debugResetUrl,"Local reset URL was not returned");const resetToken=new URL(forgot.payload.debugResetUrl).searchParams.get("token");assert.ok(resetToken);
await request("/api/auth/reset-password",{method:"POST",body:JSON.stringify({token:resetToken,password:"Release5678"})});
const login=await request("/api/auth/login",{method:"POST",body:JSON.stringify({email:candidateEmail,password:"Release5678",accountType:"Candidate"})});assert.ok(login.cookie);

await request(`/api/workspace?kind=job&id=${job.payload.id}`,{method:"DELETE",cookie:recruiterCookie});
console.log(JSON.stringify({status:"passed",checks:["health","security headers","anonymous protection","recruiter registration","job creation","workspace read","candidate registration","role isolation","job discovery","profile","dashboard","forgot/reset password","login","cleanup"]}));
