import { env } from "cloudflare:workers";

type JobRow = {
  id: number; title: string; department: string; location: string;
  employment_type: string; description: string; skills: string;
  min_experience: number; status: string; created_at: string;
};

type CandidateRow = {
  id: number; name: string; email: string; role: string; experience: number;
  skills: string; job_id: number | null; stage: string; score: number; created_at: string;
};

async function ensureSchema() {
  const db = env.DB;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      department TEXT NOT NULL,
      location TEXT NOT NULL,
      employment_type TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      skills TEXT NOT NULL DEFAULT '[]',
      min_experience INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Open',
      created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS candidates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      role TEXT NOT NULL,
      experience INTEGER NOT NULL DEFAULT 0,
      skills TEXT NOT NULL DEFAULT '[]',
      job_id INTEGER REFERENCES jobs(id) ON DELETE SET NULL,
      stage TEXT NOT NULL DEFAULT 'New',
      score INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS interviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      candidate_id INTEGER NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
      scheduled_at TEXT NOT NULL,
      format TEXT NOT NULL DEFAULT 'Video',
      status TEXT NOT NULL DEFAULT 'Scheduled',
      created_at TEXT NOT NULL
    )`),
    db.prepare("CREATE INDEX IF NOT EXISTS candidates_job_idx ON candidates(job_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS candidates_stage_idx ON candidates(stage)"),
    db.prepare("CREATE INDEX IF NOT EXISTS interviews_candidate_idx ON interviews(candidate_id)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS resumes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      candidate_id INTEGER NOT NULL REFERENCES candidates(id) ON DELETE CASCADE,
      storage_key TEXT NOT NULL UNIQUE,
      file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Parsed',
      source TEXT NOT NULL DEFAULT 'Direct upload',
      parsed_data TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`),
    db.prepare("CREATE INDEX IF NOT EXISTS resumes_candidate_idx ON resumes(candidate_id)"),
  ]);
}

function parseSkills(value: string): string[] {
  try { return JSON.parse(value) as string[]; } catch { return []; }
}

function cleanSkills(value: unknown): string[] {
  const source = Array.isArray(value) ? value : String(value ?? "").split(",");
  return [...new Set(source.map((item) => String(item).trim()).filter(Boolean))].slice(0, 20);
}

function scoreCandidate(candidateSkills: string[], experience: number, job?: JobRow) {
  if (!job) return 50;
  const required = parseSkills(job.skills).map((skill) => skill.toLowerCase());
  const owned = candidateSkills.map((skill) => skill.toLowerCase());
  const skillScore = required.length ? required.filter((skill) => owned.includes(skill)).length / required.length : 0.7;
  const experienceScore = job.min_experience ? Math.min(experience / job.min_experience, 1) : 1;
  return Math.max(1, Math.min(99, Math.round(skillScore * 75 + experienceScore * 25)));
}

function shapeJob(row: JobRow) {
  return { id: row.id, title: row.title, department: row.department, location: row.location, employmentType: row.employment_type, description: row.description, skills: parseSkills(row.skills), minExperience: row.min_experience, status: row.status, createdAt: row.created_at };
}

function shapeCandidate(row: CandidateRow) {
  return { id: row.id, name: row.name, email: row.email, role: row.role, experience: row.experience, skills: parseSkills(row.skills), jobId: row.job_id, stage: row.stage, score: row.score, createdAt: row.created_at };
}

export async function GET() {
  try {
    await ensureSchema();
    const [jobsResult, candidatesResult, interviewsResult, resumesResult] = await env.DB.batch([
      env.DB.prepare("SELECT * FROM jobs ORDER BY created_at DESC, id DESC"),
      env.DB.prepare("SELECT * FROM candidates ORDER BY score DESC, created_at DESC"),
      env.DB.prepare("SELECT i.*, c.name AS candidate_name, c.role AS candidate_role FROM interviews i JOIN candidates c ON c.id = i.candidate_id ORDER BY i.scheduled_at ASC"),
      env.DB.prepare("SELECT r.id, r.candidate_id, r.file_name, r.mime_type, r.size, r.status, r.source, r.created_at, c.name AS candidate_name FROM resumes r JOIN candidates c ON c.id = r.candidate_id ORDER BY r.created_at DESC"),
    ]);
    return Response.json({
      jobs: (jobsResult.results as unknown as JobRow[]).map(shapeJob),
      candidates: (candidatesResult.results as unknown as CandidateRow[]).map(shapeCandidate),
      interviews: interviewsResult.results,
      resumes: resumesResult.results,
    });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Unable to load workspace" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureSchema();
    const body = await request.json() as Record<string, unknown>;
    const kind = String(body.kind ?? "");
    const now = new Date().toISOString();

    if (kind === "job") {
      const title = String(body.title ?? "").trim();
      const department = String(body.department ?? "").trim();
      const location = String(body.location ?? "").trim();
      if (!title || !department || !location) return Response.json({ error: "Title, department and location are required." }, { status: 400 });
      const result = await env.DB.prepare("INSERT INTO jobs (title, department, location, employment_type, description, skills, min_experience, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'Open', ?)")
        .bind(title, department, location, String(body.employmentType ?? "Full-time"), String(body.description ?? "").trim(), JSON.stringify(cleanSkills(body.skills)), Math.max(0, Number(body.minExperience) || 0), now).run();
      return Response.json({ id: result.meta.last_row_id }, { status: 201 });
    }

    if (kind === "candidate") {
      const name = String(body.name ?? "").trim();
      const email = String(body.email ?? "").trim();
      const role = String(body.role ?? "").trim();
      if (!name || !email || !role) return Response.json({ error: "Name, email and role are required." }, { status: 400 });
      const skills = cleanSkills(body.skills);
      const experience = Math.max(0, Number(body.experience) || 0);
      const jobId = body.jobId ? Number(body.jobId) : null;
      const jobResult = jobId ? await env.DB.prepare("SELECT * FROM jobs WHERE id = ?").bind(jobId).first<JobRow>() : null;
      const score = scoreCandidate(skills, experience, jobResult ?? undefined);
      const result = await env.DB.prepare("INSERT INTO candidates (name, email, role, experience, skills, job_id, stage, score, created_at) VALUES (?, ?, ?, ?, ?, ?, 'New', ?, ?)")
        .bind(name, email, role, experience, JSON.stringify(skills), jobId, score, now).run();
      return Response.json({ id: result.meta.last_row_id, score }, { status: 201 });
    }

    if (kind === "interview") {
      const candidateId = Number(body.candidateId);
      const scheduledAt = String(body.scheduledAt ?? "");
      if (!candidateId || !scheduledAt) return Response.json({ error: "Candidate and date are required." }, { status: 400 });
      const statements = [
        env.DB.prepare("INSERT INTO interviews (candidate_id, scheduled_at, format, status, created_at) VALUES (?, ?, ?, 'Scheduled', ?)").bind(candidateId, scheduledAt, String(body.format ?? "Video"), now),
        env.DB.prepare("UPDATE candidates SET stage = 'Interview' WHERE id = ?").bind(candidateId),
      ];
      await env.DB.batch(statements);
      return Response.json({ ok: true }, { status: 201 });
    }

    if (kind === "seed") {
      const count = await env.DB.prepare("SELECT COUNT(*) AS count FROM jobs").first<{ count: number }>();
      if ((count?.count ?? 0) > 0) return Response.json({ error: "Sample data can only be added to an empty workspace." }, { status: 409 });
      const job = await env.DB.prepare("INSERT INTO jobs (title, department, location, employment_type, description, skills, min_experience, status, created_at) VALUES ('Senior ML Engineer', 'Engineering', 'Bengaluru · Hybrid', 'Full-time', 'Build and deploy production machine learning systems.', '[\"Python\",\"PyTorch\",\"AWS\"]', 5, 'Open', ?)").bind(now).run();
      const jobId = Number(job.meta.last_row_id);
      await env.DB.batch([
        env.DB.prepare("INSERT INTO candidates (name,email,role,experience,skills,job_id,stage,score,created_at) VALUES ('Aarav Mehta','aarav@example.com','Senior ML Engineer',6,'[\"Python\",\"PyTorch\",\"AWS\"]',?,'Interview',99,?)").bind(jobId, now),
        env.DB.prepare("INSERT INTO candidates (name,email,role,experience,skills,job_id,stage,score,created_at) VALUES ('Sara Khan','sara@example.com','Machine Learning Engineer',5,'[\"Python\",\"TensorFlow\",\"MLOps\"]',?,'Screening',50,?)").bind(jobId, now),
      ]);
      return Response.json({ ok: true }, { status: 201 });
    }

    return Response.json({ error: "Unknown record type." }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Unable to save record" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    await ensureSchema();
    const body = await request.json() as Record<string, unknown>;
    if (body.kind === "candidate-stage") {
      const allowed = ["New", "Review", "Screening", "Interview", "Offer", "Hired", "Rejected"];
      const stage = String(body.stage ?? "");
      if (!allowed.includes(stage)) return Response.json({ error: "Invalid stage." }, { status: 400 });
      await env.DB.prepare("UPDATE candidates SET stage = ? WHERE id = ?").bind(stage, Number(body.id)).run();
      return Response.json({ ok: true });
    }
    if (body.kind === "job-status") {
      const status = String(body.status ?? "");
      if (!["Open", "Paused", "Closed"].includes(status)) return Response.json({ error: "Invalid status." }, { status: 400 });
      await env.DB.prepare("UPDATE jobs SET status = ? WHERE id = ?").bind(status, Number(body.id)).run();
      return Response.json({ ok: true });
    }
    return Response.json({ error: "Unknown update." }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Unable to update record" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    await ensureSchema();
    const url = new URL(request.url);
    const kind = url.searchParams.get("kind");
    const id = Number(url.searchParams.get("id"));
    if (!id || !["job", "candidate", "interview"].includes(kind ?? "")) return Response.json({ error: "Invalid delete request." }, { status: 400 });
    const table = kind === "job" ? "jobs" : kind === "candidate" ? "candidates" : "interviews";
    await env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id).run();
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Unable to delete record" }, { status: 500 });
  }
}
