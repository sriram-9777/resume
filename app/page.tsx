"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type Job = { id:number; title:string; department:string; location:string; employmentType:string; description:string; skills:string[]; minExperience:number; status:string; createdAt:string };
type Candidate = { id:number; name:string; email:string; role:string; experience:number; skills:string[]; jobId:number|null; stage:string; score:number; createdAt:string };
type Interview = { id:number; candidate_id:number; candidate_name:string; candidate_role:string; scheduled_at:string; format:string; status:string };
type ResumeRecord = { id:number; candidate_id:number; candidate_name:string; file_name:string; mime_type:string; size:number; status:string; source:string; created_at:string };
type WorkspaceData = { user?:{displayName:string;email:string}; jobs:Job[]; candidates:Candidate[]; interviews:Interview[]; resumes:ResumeRecord[]; pagination?:{jobs:{page:number;pageSize:number;total:number;totalPages:number};candidates:{page:number;pageSize:number;total:number;totalPages:number}} };
type AiAnalysis = { summary:string; strengths:string[]; risks:string[]; recommendation:"Strong yes"|"Yes"|"Consider"|"No"; recommendationReason:string; technicalQuestions:string[]; behavioralQuestions:string[] };
type Modal = "job" | "candidate" | "resume" | "interview" | null;

const nav = [["⌂","Overview"],["▣","Jobs"],["♙","Candidates"],["⇧","Resume inbox"],["✦","AI workspace"],["◫","Interviews"],["↗","Analytics"]];
const stages = ["New","Review","Screening","Interview","Offer","Hired","Rejected"];

export default function Home() {
  const [data,setData] = useState<WorkspaceData>({jobs:[],candidates:[],interviews:[],resumes:[]});
  const [active,setActive] = useState("Overview");
  const [modal,setModal] = useState<Modal>(null);
  const [selected,setSelected] = useState<Candidate|null>(null);
  const [analysis,setAnalysis] = useState<AiAnalysis|null>(null);
  const [aiLoading,setAiLoading] = useState(false);
  const [interviewCandidate,setInterviewCandidate] = useState<Candidate|null>(null);
  const [query,setQuery] = useState("");
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState("");
  const [toast,setToast] = useState("");
  const [menuOpen,setMenuOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/workspace?pageSize=50",{cache:"no-store"});
      const payload = await response.json() as WorkspaceData & {error?:string};
      if (response.status===401) { window.location.replace("/login"); return; }
      if (!response.ok) throw new Error(payload.error ?? "Unable to load the workspace");
      setData(payload);
      setError("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to load the workspace"); }
    finally { setLoading(false); }
  },[]);

  useEffect(() => { void load(); },[load]);
  useEffect(()=>{
    setAnalysis(null);
    if(!selected) return;
    void fetch(`/api/ai/analyze?candidateId=${selected.id}`,{cache:"no-store"}).then(async response=>{
      const payload=await response.json() as {analysis?:AiAnalysis};
      if(response.ok&&payload.analysis) setAnalysis(payload.analysis);
    }).catch(()=>undefined);
  },[selected]);

  const notify = (message:string) => { setToast(message); window.setTimeout(()=>setToast(""),2600); };
  const jobById = useMemo(()=>new Map(data.jobs.map(job=>[job.id,job])),[data.jobs]);
  const filteredCandidates = useMemo(()=>data.candidates.filter(candidate=>`${candidate.name} ${candidate.role} ${candidate.email} ${candidate.skills.join(" ")}`.toLowerCase().includes(query.toLowerCase())),[data.candidates,query]);
  const filteredJobs = useMemo(()=>data.jobs.filter(job=>`${job.title} ${job.department} ${job.location} ${job.skills.join(" ")}`.toLowerCase().includes(query.toLowerCase())),[data.jobs,query]);

  async function mutate(url:string,options:RequestInit,success:string) {
    setSaving(true); setError("");
    try {
      const response = await fetch(url,{...options,headers:{"Content-Type":"application/json",...(options.headers??{})}});
      const payload = await response.json() as {error?:string};
      if (!response.ok) throw new Error(payload.error ?? "The action could not be completed");
      await load(); setModal(null); notify(success); return true;
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The action could not be completed"); return false; }
    finally { setSaving(false); }
  }

  async function submitJob(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    await mutate("/api/workspace",{method:"POST",body:JSON.stringify({kind:"job",title:form.get("title"),department:form.get("department"),location:form.get("location"),employmentType:form.get("employmentType"),minExperience:form.get("minExperience"),skills:form.get("skills"),description:form.get("description")})},"Job created successfully");
  }

  async function submitCandidate(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    await mutate("/api/workspace",{method:"POST",body:JSON.stringify({kind:"candidate",name:form.get("name"),email:form.get("email"),role:form.get("role"),experience:form.get("experience"),skills:form.get("skills"),jobId:form.get("jobId")})},"Candidate added and scored");
  }

  async function submitResume(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form=new FormData(event.currentTarget); setSaving(true); setError("");
    try{
      const response=await fetch("/api/resumes",{method:"POST",body:form});
      const payload=await response.json() as {candidate?:{name?:string;score?:number};error?:string};
      if(!response.ok)throw new Error(payload.error??"Unable to process résumé");
      await load();setModal(null);setActive("Candidates");notify(`${payload.candidate?.name??"Candidate"} added with a ${payload.candidate?.score??0}% match`);
    }catch(reason){setError(reason instanceof Error?reason.message:"Unable to process résumé")}
    finally{setSaving(false)}
  }

  async function submitInterview(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    const ok = await mutate("/api/workspace",{method:"POST",body:JSON.stringify({kind:"interview",candidateId:interviewCandidate?.id,scheduledAt:form.get("scheduledAt"),format:form.get("format")})},"Interview scheduled");
    if (ok) setInterviewCandidate(null);
  }

  async function updateCandidate(id:number,stage:string) { await mutate("/api/workspace",{method:"PATCH",body:JSON.stringify({kind:"candidate-stage",id,stage})},`Candidate moved to ${stage}`); }
  async function updateJob(id:number,status:string) { await mutate("/api/workspace",{method:"PATCH",body:JSON.stringify({kind:"job-status",id,status})},`Job marked ${status}`); }
  async function remove(kind:"job"|"candidate"|"interview",id:number,label:string) {
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return;
    await mutate(`/api/workspace?kind=${kind}&id=${id}`,{method:"DELETE"},`${label} deleted`);
  }
  async function seed() { await mutate("/api/workspace",{method:"POST",body:JSON.stringify({kind:"seed"})},"Sample workspace added"); }
  async function signOut(){await fetch("/api/auth/logout",{method:"POST"});window.location.replace("/login")}

  const openInterview = (candidate:Candidate) => { setInterviewCandidate(candidate); setModal("interview"); setSelected(null); };
  const runAiAnalysis = async (candidate:Candidate) => {
    setAiLoading(true); setError("");
    try {
      const response=await fetch("/api/ai/analyze",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({candidateId:candidate.id})});
      const payload=await response.json() as {analysis?:AiAnalysis;error?:string};
      if(!response.ok||!payload.analysis) throw new Error(payload.error??"Gemini analysis failed");
      setAnalysis(payload.analysis); notify("Gemini analysis completed");
    } catch(reason){setError(reason instanceof Error?reason.message:"Gemini analysis failed")}
    finally{setAiLoading(false)}
  };

  return <main className="app-shell">
    <aside className={`sidebar ${menuOpen?"sidebar-open":""}`}>
      <div className="brand"><span className="brand-mark">R</span><span>Recruit<span>AI</span></span></div>
      <nav aria-label="Primary navigation"><p className="nav-label">Workspace</p>{nav.map(([icon,label])=><button key={label} className={active===label?"nav-item active":"nav-item"} onClick={()=>{setActive(label);setMenuOpen(false)}}><span className="nav-icon">{icon}</span>{label}{label==="Candidates"&&<small>{data.candidates.length}</small>}</button>)}</nav>
      <div className="usage-card"><div className="usage-title"><span>Workspace health</span><strong>Live</strong></div><div className="progress"><span style={{width:"100%"}} /></div><p>{data.jobs.length} jobs · {data.candidates.length} candidates</p><button onClick={()=>setActive("Analytics")}>View analytics <span>→</span></button></div>
      <div className="profile"><div className="avatar avatar-user">{initials(data.user?.displayName??"Recruiter")}</div><div><strong>{data.user?.displayName??"Recruiter"}</strong><span>{data.user?.email??"Private workspace"}</span></div><button onClick={()=>void signOut()}>Sign out</button></div>
    </aside>

    <section className="workspace">
      <header className="topbar"><button className="menu-button" onClick={()=>setMenuOpen(!menuOpen)} aria-label="Toggle navigation">☰</button><label className="search"><span>⌕</span><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search jobs, candidates or skills…" /></label><div className="top-actions"><button className="help-button" onClick={()=>notify("Use the sidebar to manage every hiring workflow")}>? <span>Help</span></button><button className="primary-button" onClick={()=>setModal("job")}>＋ Create job</button></div></header>
      <div className="content">
        {error&&<div className="error-banner"><span>!</span><p>{error}</p><button onClick={()=>{setError("");void load()}}>Retry</button></div>}
        {loading?<Loading />:<>
          {active==="Overview"&&<Overview data={data} setActive={setActive} openJob={()=>setModal("job")} openCandidate={()=>setModal("resume")} seed={seed} saving={saving} />}
          {active==="Jobs"&&<Jobs jobs={filteredJobs} candidateCount={id=>data.candidates.filter(c=>c.jobId===id).length} openJob={()=>setModal("job")} updateJob={updateJob} remove={remove} />}
          {active==="Candidates"&&<Candidates candidates={filteredCandidates} jobs={jobById} openCandidate={()=>setModal("resume")} select={setSelected} updateCandidate={updateCandidate} />}
          {active==="Resume inbox"&&<ResumeInbox resumes={data.resumes} jobs={data.jobs} upload={()=>setModal("resume")} manual={()=>setModal("candidate")} />}
          {active==="AI workspace"&&<AIWorkspace candidates={filteredCandidates} jobs={jobById} select={setSelected} />}
          {active==="Interviews"&&<Interviews interviews={data.interviews} candidates={data.candidates} schedule={openInterview} remove={remove} />}
          {active==="Analytics"&&<Analytics data={data} />}
        </>}
      </div>
    </section>

    {modal==="job"&&<JobModal close={()=>setModal(null)} submit={submitJob} saving={saving} />}
    {modal==="candidate"&&<CandidateModal jobs={data.jobs.filter(j=>j.status==="Open")} close={()=>setModal(null)} submit={submitCandidate} saving={saving} />}
    {modal==="resume"&&<ResumeModal jobs={data.jobs.filter(j=>j.status==="Open")} close={()=>setModal(null)} submit={submitResume} saving={saving} />}
    {modal==="interview"&&interviewCandidate&&<InterviewModal candidate={interviewCandidate} close={()=>{setModal(null);setInterviewCandidate(null)}} submit={submitInterview} saving={saving} />}
    {selected&&<CandidateDrawer candidate={selected} job={selected.jobId?jobById.get(selected.jobId):undefined} analysis={analysis} aiLoading={aiLoading} analyze={()=>void runAiAnalysis(selected)} close={()=>setSelected(null)} update={updateCandidate} interview={()=>openInterview(selected)} remove={()=>{void remove("candidate",selected.id,selected.name);setSelected(null)}} />}
    {menuOpen&&<button className="scrim" aria-label="Close navigation" onClick={()=>setMenuOpen(false)} />}
    {toast&&<div className="toast"><span>✓</span>{toast}</div>}
  </main>;
}

function PageHeader({eyebrow,title,description,action}:{eyebrow:string;title:string;description:string;action?:React.ReactNode}) { return <div className="welcome-row"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p></div>{action}</div>; }
function Loading(){return <div className="loading-state"><i/><h2>Loading your hiring workspace</h2><p>Syncing jobs, candidates and interviews…</p></div>}

function Overview({data,setActive,openJob,openCandidate,seed,saving}:{data:WorkspaceData;setActive:(v:string)=>void;openJob:()=>void;openCandidate:()=>void;seed:()=>void;saving:boolean}) {
  const openJobs=data.jobs.filter(j=>j.status==="Open").length; const highMatches=data.candidates.filter(c=>c.score>=80).length; const upcoming=data.interviews.filter(i=>new Date(i.scheduled_at)>=new Date()).length;
  return <><PageHeader eyebrow="LIVE WORKSPACE" title="Good morning 👋" description="Your hiring pipeline updates automatically as your team works." action={<div className="live"><i/> Database connected</div>}/>
    {!data.jobs.length&&!data.candidates.length&&<section className="onboarding"><div><span className="ai-orb">✦</span><h2>Build your first hiring pipeline</h2><p>Create a job, add candidates and RecruitAI will calculate their match scores automatically.</p></div><div className="onboarding-actions"><button className="primary-button" onClick={openJob}>＋ Create first job</button><button onClick={seed} disabled={saving}>Use sample workspace</button></div></section>}
    <section className="metrics"><Metric icon="▣" tone="purple" label="Open positions" value={String(openJobs)} action={()=>setActive("Jobs")}/><Metric icon="♙" tone="blue" label="Total candidates" value={String(data.candidates.length)} action={()=>setActive("Candidates")}/><Metric icon="✦" tone="orange" label="High AI matches" value={String(highMatches)} action={()=>setActive("AI workspace")}/><Metric icon="◫" tone="green" label="Upcoming interviews" value={String(upcoming)} action={()=>setActive("Interviews")}/></section>
    <section className="grid-main"><Pipeline candidates={data.candidates}/><div className="panel quick-panel"><div className="panel-header"><div><h2>Quick actions</h2><p>Keep your pipeline moving</p></div></div><div className="quick-actions"><button onClick={openJob}><span className="purple">▣</span><div><strong>Create a job</strong><small>Define role and required skills</small></div>›</button><button onClick={openCandidate} disabled={!data.jobs.length}><span className="blue">♙</span><div><strong>Add a candidate</strong><small>{data.jobs.length?"Assign and calculate AI match":"Create a job first"}</small></div>›</button><button onClick={()=>setActive("Interviews")}><span className="green">◫</span><div><strong>Schedule interview</strong><small>Plan the next conversation</small></div>›</button></div></div></section>
    <CandidateTable candidates={data.candidates.slice(0,5)} jobs={new Map(data.jobs.map(j=>[j.id,j]))} onSelect={()=>setActive("Candidates")} compact/>
  </>;
}

function Metric({icon,tone,label,value,action}:{icon:string;tone:string;label:string;value:string;action:()=>void}){return <button className="metric-card metric-button" onClick={action}><div className={`metric-icon ${tone}`}>{icon}</div><div><p>{label}</p><strong>{value}</strong><span>View details</span></div><b>↗</b></button>}
function Pipeline({candidates}:{candidates:Candidate[]}) { const counts=stages.slice(0,6).map(stage=>candidates.filter(c=>c.stage===stage).length); const max=Math.max(1,...counts); return <div className="panel pipeline-panel"><div className="panel-header"><div><h2>Hiring pipeline</h2><p>Current candidate distribution</p></div></div><div className="pipeline-visual"><div className="funnel-labels">{stages.slice(0,5).map((stage,i)=><div key={stage}><span>{stage}</span><strong>{counts[i]}</strong></div>)}</div><div className="funnel-bars">{counts.slice(0,5).map((count,i)=><i key={i} style={{width:`${Math.max(8,count/max*100)}%`}} />)}</div><div className="conversion"><span>Active candidates</span><strong>{candidates.filter(c=>c.stage!=="Rejected"&&c.stage!=="Hired").length}</strong><em>{candidates.filter(c=>c.stage==="Hired").length} hired</em></div></div></div>}

function Jobs({jobs,candidateCount,openJob,updateJob,remove}:{jobs:Job[];candidateCount:(id:number)=>number;openJob:()=>void;updateJob:(id:number,status:string)=>void;remove:(k:"job",id:number,l:string)=>void}) { return <><PageHeader eyebrow="ROLE MANAGEMENT" title="Jobs" description="Create roles, track applicants and control hiring status." action={<button className="primary-button page-action" onClick={openJob}>＋ Create job</button>}/>{!jobs.length?<Empty icon="▣" title="No jobs found" text="Create a role to start building your candidate pipeline." action={openJob} label="Create job"/>:<div className="job-grid">{jobs.map(job=><article className="job-card" key={job.id}><div className="job-card-top"><div className="job-icon">{job.title.slice(0,1)}</div><div><span className={`status-dot ${job.status.toLowerCase()}`}>{job.status}</span><h2>{job.title}</h2><p>{job.department} · {job.location}</p></div></div><p className="job-description">{job.description||"No description added."}</p><div className="skill-list">{job.skills.map(skill=><span key={skill}>{skill}</span>)}</div><div className="job-stats"><div><strong>{candidateCount(job.id)}</strong><span>Candidates</span></div><div><strong>{job.minExperience}+</strong><span>Years</span></div><div><strong>{job.employmentType}</strong><span>Type</span></div></div><div className="card-actions"><select value={job.status} onChange={e=>void updateJob(job.id,e.target.value)} aria-label={`Status for ${job.title}`}><option>Open</option><option>Paused</option><option>Closed</option></select><button className="danger-link" onClick={()=>void remove("job",job.id,job.title)}>Delete</button></div></article>)}</div>}</>}

function Candidates({candidates,jobs,openCandidate,select,updateCandidate}:{candidates:Candidate[];jobs:Map<number,Job>;openCandidate:()=>void;select:(c:Candidate)=>void;updateCandidate:(id:number,stage:string)=>void}) { return <><PageHeader eyebrow="TALENT PIPELINE" title="Candidates" description="Candidate profiles are created automatically from uploaded résumés." action={<button className="primary-button page-action" onClick={openCandidate}>⇧ Upload résumé</button>}/>{!candidates.length?<Empty icon="♙" title="No candidates found" text="Upload a PDF résumé to extract candidate details and calculate their job match." action={openCandidate} label="Upload résumé"/>:<CandidateTable candidates={candidates} jobs={jobs} onSelect={select} update={updateCandidate}/>}</>}

function CandidateTable({candidates,jobs,onSelect,update,compact=false}:{candidates:Candidate[];jobs:Map<number,Job>;onSelect:(c:Candidate)=>void;update?:(id:number,stage:string)=>void;compact?:boolean}) { return <section className="panel candidates-panel"><div className="panel-header"><div><h2>{compact?"Top AI-matched candidates":"Candidate directory"}</h2><p>Ranked by required skills and experience</p></div></div><div className="table-wrap"><table><thead><tr><th>Candidate</th><th>Applied role</th><th>Top skills</th><th>AI match</th><th>Stage</th><th/></tr></thead><tbody>{candidates.map(candidate=><tr key={candidate.id} onClick={()=>onSelect(candidate)}><td><div className="candidate-name"><div className="avatar violet">{initials(candidate.name)}</div><div><strong>{candidate.name}</strong><span>{candidate.experience} years · {candidate.email}</span></div></div></td><td>{candidate.jobId?jobs.get(candidate.jobId)?.title??candidate.role:candidate.role}</td><td><div className="skill-list">{candidate.skills.slice(0,3).map(skill=><span key={skill}>{skill}</span>)}</div></td><td><div className="score"><span><i style={{width:`${candidate.score}%`}}/></span><strong>{candidate.score}%</strong></div></td><td onClick={e=>e.stopPropagation()}>{update?<select className={`stage-select ${candidate.stage.toLowerCase()}`} value={candidate.stage} onChange={e=>void update(candidate.id,e.target.value)} aria-label={`Stage for ${candidate.name}`}>{stages.map(stage=><option key={stage}>{stage}</option>)}</select>:<span className={`stage ${candidate.stage.toLowerCase()}`}>{candidate.stage}</span>}</td><td><button aria-label={`Open ${candidate.name}`}>›</button></td></tr>)}</tbody></table></div></section>}

function ResumeInbox({resumes,jobs,upload,manual}:{resumes:ResumeRecord[];jobs:Job[];upload:()=>void;manual:()=>void}) { return <><PageHeader eyebrow="AUTOMATED INTAKE" title="Resume inbox" description="Upload a résumé once; RecruitAI extracts the profile and adds the candidate automatically." action={<button className="primary-button page-action" onClick={upload} disabled={!jobs.some(job=>job.status==="Open")}>⇧ Upload PDF résumé</button>}/><section className="intake-grid"><div className="panel upload-explainer"><span className="upload-icon">⇧</span><h2>Résumé → candidate profile</h2><p>Gemini reads the PDF, extracts contact details, role, experience, education and skills, then calculates a match against the selected job.</p><ol><li><b>1</b>Select an open job</li><li><b>2</b>Upload a private PDF résumé</li><li><b>3</b>Review the created candidate</li></ol><button className="primary-button" onClick={upload} disabled={!jobs.some(job=>job.status==="Open")}>{jobs.some(job=>job.status==="Open")?"Upload résumé":"Create an open job first"}</button><button className="manual-link" onClick={manual}>Add candidate manually instead</button></div><div className="panel portal-panel"><div className="portal-heading"><span>↻</span><div><h2>Job portal imports</h2><p>Automatically receive applicants from external platforms.</p></div><b>ACCESS REQUIRED</b></div><div className="portal-list"><div><span>in</span><div><strong>LinkedIn Jobs</strong><small>Requires approved partner/API access</small></div><button disabled>Connect</button></div><div><span>IN</span><div><strong>Indeed</strong><small>Requires employer integration credentials</small></div><button disabled>Connect</button></div><div><span>API</span><div><strong>Custom career portal</strong><small>Future webhook endpoint for your own website</small></div><button disabled>Configure</button></div></div><p className="portal-note">No external portal data is being fetched currently. RecruitAI will only enable a connector after you provide authorized API or webhook access.</p></div></section>{resumes.length>0&&<section className="panel resume-history"><div className="panel-header"><div><h2>Processed résumés</h2><p>Secure files and their extracted candidate records</p></div></div><div className="resume-list">{resumes.map(resume=><div key={resume.id}><span className="pdf-icon">PDF</span><div><strong>{resume.file_name}</strong><small>{resume.candidate_name} · {formatBytes(resume.size)} · {resume.source}</small></div><span className="status-dot open">{resume.status}</span><a href={`/api/resumes?id=${resume.id}`} download>Download</a></div>)}</div></section>}</>}

function AIWorkspace({candidates,jobs,select}:{candidates:Candidate[];jobs:Map<number,Job>;select:(c:Candidate)=>void}) { return <><PageHeader eyebrow="EXPLAINABLE MATCHING" title="AI workspace" description="Understand every match score and identify your strongest candidates."/>{!candidates.length?<Empty icon="✦" title="Nothing to analyze yet" text="Add candidates to generate skill and experience match scores."/>:<div className="match-grid-cards">{candidates.map(candidate=>{const job=candidate.jobId?jobs.get(candidate.jobId):undefined;const required=job?.skills??[];const matched=required.filter(skill=>candidate.skills.some(s=>s.toLowerCase()===skill.toLowerCase()));return <button className="match-card" key={candidate.id} onClick={()=>select(candidate)}><div className="match-score-ring" style={{"--score":`${candidate.score*3.6}deg`} as React.CSSProperties}><span>{candidate.score}%</span></div><div><p>✦ AI MATCH</p><h2>{candidate.name}</h2><span>{job?.title??candidate.role}</span><div className="match-evidence"><small>{matched.length}/{required.length||candidate.skills.length} required skills</small><small>{candidate.experience} years experience</small></div></div><b>View analysis →</b></button>})}</div>}</>}

function Interviews({interviews,candidates,schedule,remove}:{interviews:Interview[];candidates:Candidate[];schedule:(c:Candidate)=>void;remove:(k:"interview",id:number,l:string)=>void}) { return <><PageHeader eyebrow="INTERVIEW OPERATIONS" title="Interviews" description="Schedule conversations and prepare structured interview kits." action={<button className="primary-button page-action" disabled={!candidates.length} onClick={()=>candidates[0]&&schedule(candidates[0])}>＋ Schedule interview</button>}/>{!interviews.length?<Empty icon="◫" title="No interviews scheduled" text="Select any candidate and schedule the next conversation." action={candidates[0]?()=>schedule(candidates[0]):undefined} label="Schedule interview"/>:<div className="interview-list">{interviews.map(interview=><article className="interview-card" key={interview.id}><div className="calendar-date"><strong>{new Date(interview.scheduled_at).getDate()}</strong><span>{new Date(interview.scheduled_at).toLocaleDateString(undefined,{month:"short"})}</span></div><div><span className="status-dot open">{interview.status}</span><h2>{interview.candidate_name}</h2><p>{interview.candidate_role}</p></div><div className="interview-time"><strong>{new Date(interview.scheduled_at).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}</strong><span>{interview.format} interview</span></div><button className="danger-link" onClick={()=>void remove("interview",interview.id,`${interview.candidate_name}'s interview`)}>Cancel</button></article>)}</div>}</>}

function Analytics({data}:{data:WorkspaceData}) { const average=data.candidates.length?Math.round(data.candidates.reduce((sum,c)=>sum+c.score,0)/data.candidates.length):0; return <><PageHeader eyebrow="HIRING INTELLIGENCE" title="Analytics" description="Live insights calculated from your current workspace data."/><section className="metrics"><MetricStatic tone="purple" label="Total applicants" value={data.candidates.length}/><MetricStatic tone="blue" label="Average match" value={`${average}%`}/><MetricStatic tone="orange" label="Interview rate" value={`${data.candidates.length?Math.round(data.candidates.filter(c=>["Interview","Offer","Hired"].includes(c.stage)).length/data.candidates.length*100):0}%`}/><MetricStatic tone="green" label="Hires" value={data.candidates.filter(c=>c.stage==="Hired").length}/></section><section className="analytics-grid"><div className="panel analytics-card"><div className="panel-header"><div><h2>Stage distribution</h2><p>Candidates by hiring stage</p></div></div><div className="bar-chart">{stages.map(stage=>{const count=data.candidates.filter(c=>c.stage===stage).length;const max=Math.max(1,...stages.map(s=>data.candidates.filter(c=>c.stage===s).length));return <div key={stage}><span>{stage}</span><i><b style={{width:`${count/max*100}%`}}/></i><strong>{count}</strong></div>})}</div></div><div className="panel analytics-card"><div className="panel-header"><div><h2>Most needed skills</h2><p>Requirements across open jobs</p></div></div><div className="skill-cloud">{skillFrequency(data.jobs).map(([skill,count])=><span key={skill} style={{fontSize:`${11+Math.min(count,4)*2}px`}}>{skill}<small>{count}</small></span>)}{!data.jobs.length&&<p className="muted">Add jobs to see skill demand.</p>}</div></div></section></>}
function MetricStatic({tone,label,value}:{tone:string;label:string;value:string|number}){return <article className="metric-card"><div className={`metric-icon ${tone}`}>↗</div><div><p>{label}</p><strong>{value}</strong><span>Live workspace data</span></div></article>}

function ModalShell({title,subtitle,close,children}:{title:string;subtitle:string;close:()=>void;children:React.ReactNode}) { return <div className="modal-layer" role="dialog" aria-modal="true" aria-label={title}><button className="modal-scrim" onClick={close} aria-label="Close dialog"/><section className="modal-card"><header><div><p>RECRUITAI WORKFLOW</p><h2>{title}</h2><span>{subtitle}</span></div><button onClick={close} aria-label="Close">×</button></header>{children}</section></div>}
function JobModal({close,submit,saving}:{close:()=>void;submit:(e:FormEvent<HTMLFormElement>)=>void;saving:boolean}) { return <ModalShell title="Create a new job" subtitle="Define the role and RecruitAI will use it for candidate matching." close={close}><form onSubmit={submit} className="form-grid"><Field label="Job title" name="title" placeholder="Senior ML Engineer" required/><Field label="Department" name="department" placeholder="Engineering" required/><Field label="Location" name="location" placeholder="Bengaluru · Hybrid" required/><SelectField label="Employment type" name="employmentType" options={["Full-time","Part-time","Contract","Internship"]}/><Field label="Minimum experience" name="minExperience" type="number" placeholder="3" min="0"/><Field label="Required skills" name="skills" placeholder="Python, PyTorch, AWS" wide required/><TextArea label="Job description" name="description" placeholder="Describe the role, responsibilities and outcomes…"/><FormActions close={close} saving={saving} label="Create job"/></form></ModalShell>}
function ResumeModal({jobs,close,submit,saving}:{jobs:Job[];close:()=>void;submit:(e:FormEvent<HTMLFormElement>)=>void;saving:boolean}) { return <ModalShell title="Upload candidate résumé" subtitle="The PDF is stored privately and parsed into a candidate profile." close={close}><form onSubmit={submit} className="form-grid resume-form"><label className="field wide"><span>Applying for</span><select name="jobId" required defaultValue=""><option value="" disabled>Select an open job</option>{jobs.map(job=><option key={job.id} value={job.id}>{job.title}</option>)}</select></label><label className="file-drop wide"><input name="resume" type="file" accept="application/pdf,.pdf" required/><span>⇧</span><strong>Choose a PDF résumé</strong><small>Maximum 5 MB · stored privately</small></label><div className="privacy-note wide"><span>▣</span><p><strong>Privacy notice</strong>The résumé is sent to Google Gemini for extraction and stored in RecruitAI’s private file storage. Upload only files you are authorized to process.</p></div><FormActions close={close} saving={saving} label={saving?"Parsing résumé…":"Upload and create candidate"}/></form></ModalShell>}
function CandidateModal({jobs,close,submit,saving}:{jobs:Job[];close:()=>void;submit:(e:FormEvent<HTMLFormElement>)=>void;saving:boolean}) { return <ModalShell title="Add a candidate" subtitle="Assign a role to calculate an explainable match score." close={close}><form onSubmit={submit} className="form-grid"><Field label="Full name" name="name" placeholder="Aarav Mehta" required/><Field label="Email" name="email" type="email" placeholder="aarav@example.com" required/><Field label="Current role" name="role" placeholder="Machine Learning Engineer" required/><Field label="Experience (years)" name="experience" type="number" placeholder="5" min="0" required/><label className="field wide"><span>Apply to job</span><select name="jobId" required defaultValue=""><option value="" disabled>Select an open role</option>{jobs.map(job=><option key={job.id} value={job.id}>{job.title}</option>)}</select></label><Field label="Candidate skills" name="skills" placeholder="Python, TensorFlow, MLOps" wide required/><FormActions close={close} saving={saving} label="Add and score candidate"/></form></ModalShell>}
function InterviewModal({candidate,close,submit,saving}:{candidate:Candidate;close:()=>void;submit:(e:FormEvent<HTMLFormElement>)=>void;saving:boolean}) { return <ModalShell title={`Interview ${candidate.name}`} subtitle="Choose a date and conversation format." close={close}><form onSubmit={submit} className="form-grid"><Field label="Date and time" name="scheduledAt" type="datetime-local" required wide/><SelectField label="Interview format" name="format" options={["Video","Phone","On-site"]} wide/><FormActions close={close} saving={saving} label="Schedule interview"/></form></ModalShell>}
function Field(props:{label:string;name:string;placeholder?:string;type?:string;required?:boolean;wide?:boolean;min?:string}) { return <label className={`field ${props.wide?"wide":""}`}><span>{props.label}</span><input name={props.name} placeholder={props.placeholder} type={props.type??"text"} required={props.required} min={props.min}/></label>}
function TextArea(props:{label:string;name:string;placeholder:string}) { return <label className="field wide"><span>{props.label}</span><textarea name={props.name} placeholder={props.placeholder}/></label>}
function SelectField({label,name,options,wide=false}:{label:string;name:string;options:string[];wide?:boolean}) { return <label className={`field ${wide?"wide":""}`}><span>{label}</span><select name={name}>{options.map(option=><option key={option}>{option}</option>)}</select></label>}
function FormActions({close,saving,label}:{close:()=>void;saving:boolean;label:string}) { return <div className="form-actions wide"><button type="button" onClick={close}>Cancel</button><button className="primary-button" disabled={saving}>{saving?"Saving…":label}</button></div>}

function CandidateDrawer({candidate,job,analysis,aiLoading,analyze,close,update,interview,remove}:{candidate:Candidate;job?:Job;analysis:AiAnalysis|null;aiLoading:boolean;analyze:()=>void;close:()=>void;update:(id:number,stage:string)=>void;interview:()=>void;remove:()=>void}) { const required=job?.skills??[];const matched=required.filter(skill=>candidate.skills.some(s=>s.toLowerCase()===skill.toLowerCase()));const fallbackQuestions=generateQuestions(candidate,job);const questions=analysis?[...analysis.technicalQuestions,...analysis.behavioralQuestions]:fallbackQuestions;return <div className="drawer-layer" role="dialog" aria-modal="true"><button className="drawer-scrim" onClick={close} aria-label="Close candidate"/><aside className="drawer"><div className="drawer-top"><button className="close" onClick={close}>×</button><span className="ai-badge">✦ EXPLAINABLE AI BRIEF</span><div className="avatar drawer-avatar violet">{initials(candidate.name)}</div><h2>{candidate.name}</h2><p>{candidate.role} · {candidate.experience} years</p><div className="large-score"><strong>{candidate.score}%</strong><span>job match</span></div></div><div className="drawer-body"><h3>Application</h3><p>{job?`${job.title} · ${job.department}`:"General talent pool"}</p><div className="match-grid"><div><span>Required skills</span><strong>{matched.length}/{required.length||candidate.skills.length}</strong></div><div><span>Experience</span><strong>{candidate.experience}y</strong></div><div><span>Stage</span><strong>{candidate.stage}</strong></div></div><h3>Skills</h3><div className="strengths">{candidate.skills.map(skill=><span key={skill}>{matched.includes(skill)?"✓":"·"} {skill}</span>)}</div>{analysis?<section className="gemini-analysis"><div className="gemini-heading"><span>✦ GEMINI ASSESSMENT</span><strong className={`recommendation ${analysis.recommendation.toLowerCase().replace(" ","-")}`}>{analysis.recommendation}</strong></div><p>{analysis.summary}</p><h3>Evidence-based strengths</h3><ul className="analysis-list strengths-list">{analysis.strengths.map(item=><li key={item}>{item}</li>)}</ul><h3>Risks and evidence gaps</h3><ul className="analysis-list risks-list">{analysis.risks.map(item=><li key={item}>{item}</li>)}</ul><div className="recommendation-reason"><strong>Recommendation rationale</strong><p>{analysis.recommendationReason}</p></div></section>:<button className="gemini-button" onClick={analyze} disabled={aiLoading}><span>✦</span><div><strong>{aiLoading?"Analyzing candidate…":"Run Gemini analysis"}</strong><small>Generate strengths, risks and recommendation</small></div>→</button>}<h3>Generated interview questions</h3><ol className="question-list">{questions.map(question=><li key={question}>{question}</li>)}</ol><p className="ai-disclaimer">AI output supports recruiter review and must not be used as the sole hiring decision.</p><label className="field"><span>Move candidate</span><select value={candidate.stage} onChange={e=>void update(candidate.id,e.target.value)}>{stages.map(stage=><option key={stage}>{stage}</option>)}</select></label><button className="danger-link drawer-delete" onClick={remove}>Delete candidate</button></div><div className="drawer-actions"><button onClick={close}>Close</button><button className="primary-button" onClick={interview}>◫ Schedule interview</button></div></aside></div>}
function Empty({icon,title,text,action,label}:{icon:string;title:string;text:string;action?:()=>void;label?:string}) { return <section className="empty-panel"><span>{icon}</span><h2>{title}</h2><p>{text}</p>{action&&<button className="primary-button" onClick={action}>＋ {label}</button>}</section>}

function initials(name:string){return name.split(" ").map(part=>part[0]).join("").slice(0,2).toUpperCase()}
function generateQuestions(candidate:Candidate,job?:Job){const skill=candidate.skills[0]??"your core technical skill";const second=candidate.skills[1]??"production delivery";return [`Describe a challenging ${skill} project you owned end-to-end.`,`How did you measure the production impact of your work with ${second}?`,job?`How would you approach the first 90 days as our ${job.title}?`:`What type of role and team environment helps you perform at your best?`,`Tell us about a technical trade-off you made and what you learned.`]}
function skillFrequency(jobs:Job[]){const counts=new Map<string,number>();jobs.filter(j=>j.status==="Open").flatMap(j=>j.skills).forEach(skill=>counts.set(skill,(counts.get(skill)??0)+1));return [...counts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,15)}
function formatBytes(bytes:number){if(bytes<1024)return `${bytes} B`;if(bytes<1024*1024)return `${Math.round(bytes/1024)} KB`;return `${(bytes/1024/1024).toFixed(1)} MB`}
