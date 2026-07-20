"use client";

import { useMemo, useState } from "react";

type Candidate = {
  initials: string;
  name: string;
  role: string;
  experience: string;
  score: number;
  skills: string[];
  stage: string;
  color: string;
};

const candidates: Candidate[] = [
  { initials: "AM", name: "Aarav Mehta", role: "Senior ML Engineer", experience: "6 yrs", score: 94, skills: ["Python", "PyTorch", "AWS"], stage: "Interview", color: "violet" },
  { initials: "SK", name: "Sara Khan", role: "Machine Learning Engineer", experience: "5 yrs", score: 89, skills: ["Python", "TensorFlow", "MLOps"], stage: "Screening", color: "blue" },
  { initials: "JN", name: "Jacob Nair", role: "AI Platform Engineer", experience: "7 yrs", score: 86, skills: ["Python", "Kubernetes", "GCP"], stage: "Review", color: "orange" },
  { initials: "PM", name: "Priya Menon", role: "Applied AI Engineer", experience: "4 yrs", score: 82, skills: ["Python", "LLMs", "FastAPI"], stage: "Review", color: "green" },
  { initials: "RL", name: "Rohan Lal", role: "Data Scientist", experience: "5 yrs", score: 78, skills: ["Python", "SQL", "NLP"], stage: "New", color: "pink" },
];

const nav = [
  ["⌂", "Overview"], ["▣", "Jobs"], ["♙", "Candidates"], ["✦", "AI workspace"], ["◫", "Interviews"], ["↗", "Analytics"],
];

export default function Home() {
  const [active, setActive] = useState("Overview");
  const [selected, setSelected] = useState<Candidate | null>(null);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  const filtered = useMemo(() => candidates.filter((candidate) =>
    `${candidate.name} ${candidate.role} ${candidate.skills.join(" ")}`.toLowerCase().includes(query.toLowerCase())), [query]);

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  }

  return (
    <main className="app-shell">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand"><span className="brand-mark">R</span><span>Recruit<span>AI</span></span></div>
        <nav aria-label="Primary navigation">
          <p className="nav-label">Workspace</p>
          {nav.map(([icon, label]) => (
            <button key={label} className={active === label ? "nav-item active" : "nav-item"} onClick={() => { setActive(label); setMenuOpen(false); }}>
              <span className="nav-icon">{icon}</span>{label}{label === "Candidates" && <small>128</small>}
            </button>
          ))}
          <p className="nav-label nav-spacer">Manage</p>
          <button className="nav-item"><span className="nav-icon">◎</span>Team</button>
          <button className="nav-item"><span className="nav-icon">⚙</span>Settings</button>
        </nav>
        <div className="usage-card">
          <div className="usage-title"><span>AI credits</span><strong>72%</strong></div>
          <div className="progress"><span style={{ width: "72%" }} /></div>
          <p>1,440 of 2,000 resumes analyzed</p>
          <button onClick={() => notify("Upgrade options are ready to review")}>Upgrade plan <span>→</span></button>
        </div>
        <div className="profile"><div className="avatar avatar-user">RM</div><div><strong>Ram Kumar</strong><span>Admin · Acme Labs</span></div><button aria-label="Open profile menu">⋮</button></div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <button className="menu-button" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle navigation">☰</button>
          <label className="search"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search candidates, jobs or skills…" /><kbd>⌘ K</kbd></label>
          <div className="top-actions"><button className="icon-button" aria-label="Notifications">♢<i /></button><button className="help-button">? <span>Help</span></button><button className="primary-button" onClick={() => notify("New job workflow opened")}>＋ Create job</button></div>
        </header>

        <div className="content">
          <div className="welcome-row"><div><p className="eyebrow">MONDAY, 20 JULY</p><h1>Good morning, Ram <span>👋</span></h1><p>Here’s what’s happening with your hiring pipeline today.</p></div><div className="live"><i /> AI systems operational</div></div>

          <section className="metrics" aria-label="Hiring metrics">
            <Metric icon="▣" tone="purple" label="Open positions" value="12" trend="+2 this month" />
            <Metric icon="♙" tone="blue" label="Total candidates" value="1,284" trend="+18.2%" />
            <Metric icon="✦" tone="orange" label="AI matches" value="286" trend="+32 today" />
            <Metric icon="◫" tone="green" label="Interviews" value="24" trend="8 this week" />
          </section>

          <section className="grid-main">
            <div className="panel pipeline-panel">
              <div className="panel-header"><div><h2>Hiring pipeline</h2><p>Candidate movement across all open roles</p></div><select aria-label="Pipeline period"><option>Last 30 days</option><option>Last 90 days</option></select></div>
              <div className="pipeline-visual">
                <div className="funnel-labels">
                  <div><span>Applied</span><strong>1,284</strong></div><div><span>AI shortlisted</span><strong>286</strong></div><div><span>Screening</span><strong>124</strong></div><div><span>Interview</span><strong>48</strong></div><div><span>Offer</span><strong>12</strong></div>
                </div>
                <div className="funnel-bars"><i style={{ width: "100%" }} /><i style={{ width: "74%" }} /><i style={{ width: "54%" }} /><i style={{ width: "35%" }} /><i style={{ width: "18%" }} /></div>
                <div className="conversion"><span>Overall conversion</span><strong>0.9%</strong><em>↑ 0.3%</em></div>
              </div>
            </div>

            <div className="panel activity-panel">
              <div className="panel-header"><div><h2>Recent activity</h2><p>Updates from your team</p></div><button>View all</button></div>
              <div className="activity-list">
                <Activity icon="✓" tone="green" title="Candidate moved to Interview" text="Aarav Mehta · Senior ML Engineer" time="8 min" />
                <Activity icon="✦" tone="purple" title="AI analysis completed" text="32 resumes ranked for Product Designer" time="24 min" />
                <Activity icon="＋" tone="blue" title="New candidate added" text="Sara Khan · ML Engineer" time="1 hr" />
                <Activity icon="◫" tone="orange" title="Interview scheduled" text="Jacob Nair · Tomorrow at 11:00 AM" time="2 hr" />
              </div>
            </div>
          </section>

          <section className="panel candidates-panel">
            <div className="panel-header candidates-heading"><div><h2>Top AI-matched candidates</h2><p>Ranked by skills, experience and role fit</p></div><div><button className="filter-button">☷ Filter</button><button className="text-button" onClick={() => setActive("Candidates")}>View all candidates →</button></div></div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Candidate</th><th>Experience</th><th>Top skills</th><th>AI match</th><th>Stage</th><th /></tr></thead>
                <tbody>{filtered.map((candidate) => <CandidateRow key={candidate.name} candidate={candidate} onSelect={() => setSelected(candidate)} />)}</tbody>
              </table>
              {!filtered.length && <div className="empty-state">No candidates match “{query}”. Try another name or skill.</div>}
            </div>
          </section>
        </div>
      </section>

      {selected && <CandidateDrawer candidate={selected} onClose={() => setSelected(null)} onGenerate={() => notify(`Interview kit generated for ${selected.name}`)} />}
      {menuOpen && <button className="scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
      {toast && <div className="toast"><span>✓</span>{toast}</div>}
    </main>
  );
}

function Metric({ icon, tone, label, value, trend }: { icon: string; tone: string; label: string; value: string; trend: string }) {
  return <article className="metric-card"><div className={`metric-icon ${tone}`}>{icon}</div><div><p>{label}</p><strong>{value}</strong><span className={tone === "orange" ? "neutral" : "positive"}>{tone !== "orange" && "↑ "}{trend}</span></div><button aria-label={`View ${label}`}>↗</button></article>;
}

function Activity({ icon, tone, title, text, time }: { icon: string; tone: string; title: string; text: string; time: string }) {
  return <div className="activity"><div className={`activity-icon ${tone}`}>{icon}</div><div><strong>{title}</strong><span>{text}</span></div><time>{time}</time></div>;
}

function CandidateRow({ candidate, onSelect }: { candidate: Candidate; onSelect: () => void }) {
  return <tr onClick={onSelect} tabIndex={0} onKeyDown={(event) => event.key === "Enter" && onSelect()}><td><div className="candidate-name"><div className={`avatar ${candidate.color}`}>{candidate.initials}</div><div><strong>{candidate.name}</strong><span>{candidate.role}</span></div></div></td><td>{candidate.experience}</td><td><div className="skill-list">{candidate.skills.map((skill) => <span key={skill}>{skill}</span>)}</div></td><td><div className="score"><span><i style={{ width: `${candidate.score}%` }} /></span><strong>{candidate.score}%</strong></div></td><td><span className={`stage ${candidate.stage.toLowerCase()}`}>{candidate.stage}</span></td><td><button aria-label={`Open ${candidate.name}`}>›</button></td></tr>;
}

function CandidateDrawer({ candidate, onClose, onGenerate }: { candidate: Candidate; onClose: () => void; onGenerate: () => void }) {
  return <div className="drawer-layer" role="dialog" aria-modal="true" aria-label={`${candidate.name} candidate profile`}><button className="drawer-scrim" onClick={onClose} aria-label="Close candidate profile" /><aside className="drawer"><div className="drawer-top"><button className="close" onClick={onClose} aria-label="Close">×</button><span className="ai-badge">✦ AI CANDIDATE BRIEF</span><div className={`avatar drawer-avatar ${candidate.color}`}>{candidate.initials}</div><h2>{candidate.name}</h2><p>{candidate.role} · {candidate.experience} experience</p><div className="large-score"><strong>{candidate.score}%</strong><span>overall match</span></div></div><div className="drawer-body"><h3>Why this candidate stands out</h3><p>Strong production ML background with direct experience shipping scalable model infrastructure. Their recent work aligns closely with the role’s ownership and deployment requirements.</p><div className="match-grid"><div><span>Skills match</span><strong>96%</strong></div><div><span>Experience</span><strong>91%</strong></div><div><span>Role fit</span><strong>94%</strong></div></div><h3>Verified strengths</h3><div className="strengths">{candidate.skills.map((skill) => <span key={skill}>✓ {skill}</span>)}<span>✓ Model deployment</span><span>✓ Team leadership</span></div><div className="insight"><span>✦</span><p><strong>AI insight</strong>Ask about their approach to model drift monitoring—their resume mentions production ownership but lacks specific metrics.</p></div></div><div className="drawer-actions"><button>Download report</button><button className="primary-button" onClick={onGenerate}>✦ Generate interview kit</button></div></aside></div>;
}
