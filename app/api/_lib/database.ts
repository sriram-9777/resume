export type DatabaseEnv = { DB: D1Database };

const migrationByDatabase = new WeakMap<object, Promise<void>>();

async function addColumnIfMissing(db:D1Database, table:string, column:string, definition:string){
  const info=await db.prepare(`PRAGMA table_info(${table})`).all<{name:string}>();
  if(!info.results.some(item=>item.name===column))await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run();
}

export async function ensureDatabase(db: D1Database): Promise<void> {
  const existing=migrationByDatabase.get(db as unknown as object);if(existing)return existing;
  const migration=(async()=>{await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS jobs (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, department TEXT NOT NULL, location TEXT NOT NULL, employment_type TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', skills TEXT NOT NULL DEFAULT '[]', min_experience INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'Open', created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS candidates (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, email TEXT NOT NULL, role TEXT NOT NULL, experience INTEGER NOT NULL DEFAULT 0, skills TEXT NOT NULL DEFAULT '[]', job_id INTEGER REFERENCES jobs(id) ON DELETE SET NULL, stage TEXT NOT NULL DEFAULT 'New', score INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS interviews (id INTEGER PRIMARY KEY AUTOINCREMENT, candidate_id INTEGER NOT NULL REFERENCES candidates(id) ON DELETE CASCADE, scheduled_at TEXT NOT NULL, format TEXT NOT NULL DEFAULT 'Video', status TEXT NOT NULL DEFAULT 'Scheduled', created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS ai_analyses (id INTEGER PRIMARY KEY AUTOINCREMENT, candidate_id INTEGER NOT NULL REFERENCES candidates(id) ON DELETE CASCADE, provider TEXT NOT NULL DEFAULT 'gemini', model TEXT NOT NULL, result TEXT NOT NULL, created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS resumes (id INTEGER PRIMARY KEY AUTOINCREMENT, candidate_id INTEGER NOT NULL REFERENCES candidates(id) ON DELETE CASCADE, storage_key TEXT NOT NULL UNIQUE, file_name TEXT NOT NULL, mime_type TEXT NOT NULL, size INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'Parsed', source TEXT NOT NULL DEFAULT 'Direct upload', parsed_data TEXT NOT NULL, uploaded_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS audit_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT NOT NULL, action TEXT NOT NULL, entity_type TEXT NOT NULL, entity_id TEXT, metadata TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS rate_limits (key TEXT PRIMARY KEY NOT NULL, actor TEXT NOT NULL, scope TEXT NOT NULL, bucket INTEGER NOT NULL, count INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, password_salt TEXT NOT NULL, created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS auth_sessions (token_hash TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at TEXT NOT NULL, created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS password_resets (token_hash TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at TEXT NOT NULL, used_at TEXT, created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS candidate_portal_profiles (user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE, headline TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '', skills TEXT NOT NULL DEFAULT '[]', education TEXT NOT NULL DEFAULT '[]', experience TEXT NOT NULL DEFAULT '[]', certifications TEXT NOT NULL DEFAULT '[]', projects TEXT NOT NULL DEFAULT '[]', profile_completion INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS workspaces (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS workspace_members (workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, role TEXT NOT NULL DEFAULT 'Owner', status TEXT NOT NULL DEFAULT 'Active', created_at TEXT NOT NULL, PRIMARY KEY(workspace_id,user_id))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS candidate_profiles (id INTEGER PRIMARY KEY AUTOINCREMENT, workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, user_id TEXT REFERENCES users(id) ON DELETE SET NULL, legacy_candidate_id INTEGER UNIQUE, name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '', headline TEXT NOT NULL DEFAULT '', summary TEXT NOT NULL DEFAULT '', experience_months INTEGER NOT NULL DEFAULT 0, skills TEXT NOT NULL DEFAULT '[]', education TEXT NOT NULL DEFAULT '[]', certifications TEXT NOT NULL DEFAULT '[]', projects TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS applications (id INTEGER PRIMARY KEY AUTOINCREMENT, workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, candidate_profile_id INTEGER NOT NULL REFERENCES candidate_profiles(id) ON DELETE CASCADE, job_id INTEGER REFERENCES jobs(id) ON DELETE SET NULL, legacy_candidate_id INTEGER UNIQUE REFERENCES candidates(id) ON DELETE CASCADE, status TEXT NOT NULL DEFAULT 'Applied', score INTEGER NOT NULL DEFAULT 0, source TEXT NOT NULL DEFAULT 'Recruiter', applied_at TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS application_status_history (id INTEGER PRIMARY KEY AUTOINCREMENT, workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE, from_status TEXT, to_status TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', changed_by TEXT REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS candidate_notes (id INTEGER PRIMARY KEY AUTOINCREMENT, workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE, author_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, body TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS workspace_data_migrations (workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE, migration_key TEXT NOT NULL, completed_at TEXT NOT NULL, PRIMARY KEY(workspace_id,migration_key))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS resume_improvements (id INTEGER PRIMARY KEY AUTOINCREMENT, candidate_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE, provider TEXT NOT NULL DEFAULT 'gemini', model TEXT NOT NULL, result TEXT NOT NULL, improved_resume_text TEXT NOT NULL, created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS ai_conversations (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, workspace_id TEXT REFERENCES workspaces(id) ON DELETE CASCADE, audience TEXT NOT NULL, message TEXT NOT NULL, response TEXT NOT NULL, model TEXT NOT NULL, created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, application_id INTEGER REFERENCES applications(id) ON DELETE CASCADE, type TEXT NOT NULL, title TEXT NOT NULL, message TEXT NOT NULL, email_status TEXT NOT NULL DEFAULT 'Not configured', read_at TEXT, created_at TEXT NOT NULL)`),
    db.prepare("CREATE INDEX IF NOT EXISTS candidates_job_idx ON candidates(job_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS candidates_stage_idx ON candidates(stage)"),
    db.prepare("CREATE INDEX IF NOT EXISTS interviews_candidate_idx ON interviews(candidate_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS ai_analyses_candidate_idx ON ai_analyses(candidate_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS resumes_candidate_idx ON resumes(candidate_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS resumes_uploaded_by_idx ON resumes(uploaded_by)"),
    db.prepare("CREATE INDEX IF NOT EXISTS audit_logs_actor_idx ON audit_logs(actor)"),
    db.prepare("CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx ON audit_logs(created_at)"),
    db.prepare("CREATE INDEX IF NOT EXISTS rate_limits_actor_scope_idx ON rate_limits(actor, scope)"),
    db.prepare("CREATE INDEX IF NOT EXISTS auth_sessions_user_idx ON auth_sessions(user_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS auth_sessions_expires_idx ON auth_sessions(expires_at)"),
    db.prepare("CREATE INDEX IF NOT EXISTS password_resets_user_idx ON password_resets(user_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS password_resets_expires_idx ON password_resets(expires_at)"),
    db.prepare("CREATE INDEX IF NOT EXISTS workspace_members_user_idx ON workspace_members(user_id,status)"),
  ]);
  for(const table of ["jobs","candidates","interviews","ai_analyses","resumes","audit_logs"])await addColumnIfMissing(db,table,"workspace_id","TEXT REFERENCES workspaces(id) ON DELETE CASCADE");
  await addColumnIfMissing(db,"interviews","application_id","INTEGER REFERENCES applications(id) ON DELETE CASCADE");
  await addColumnIfMissing(db,"ai_analyses","application_id","INTEGER REFERENCES applications(id) ON DELETE CASCADE");
  await addColumnIfMissing(db,"resumes","candidate_profile_id","INTEGER REFERENCES candidate_profiles(id) ON DELETE CASCADE");
  await addColumnIfMissing(db,"resumes","application_id","INTEGER REFERENCES applications(id) ON DELETE CASCADE");
  await addColumnIfMissing(db,"users","account_type","TEXT NOT NULL DEFAULT 'Recruiter'");
  await addColumnIfMissing(db,"applications","candidate_user_id","TEXT REFERENCES users(id) ON DELETE SET NULL");
  await addColumnIfMissing(db,"applications","rejection_reasons","TEXT NOT NULL DEFAULT '[]'");
  await addColumnIfMissing(db,"applications","rejection_feedback","TEXT");
  await addColumnIfMissing(db,"applications","feedback_generated_at","TEXT");
  await db.batch([
    db.prepare("CREATE INDEX IF NOT EXISTS jobs_workspace_created_idx ON jobs(workspace_id,created_at DESC)"),
    db.prepare("CREATE INDEX IF NOT EXISTS candidates_workspace_score_idx ON candidates(workspace_id,score DESC,created_at DESC)"),
    db.prepare("CREATE INDEX IF NOT EXISTS candidates_workspace_stage_idx ON candidates(workspace_id,stage)"),
    db.prepare("CREATE INDEX IF NOT EXISTS interviews_workspace_scheduled_idx ON interviews(workspace_id,scheduled_at)"),
    db.prepare("CREATE INDEX IF NOT EXISTS ai_analyses_workspace_candidate_idx ON ai_analyses(workspace_id,candidate_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS resumes_workspace_candidate_idx ON resumes(workspace_id,candidate_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS audit_logs_workspace_created_idx ON audit_logs(workspace_id,created_at DESC)"),
    db.prepare("CREATE INDEX IF NOT EXISTS candidate_profiles_workspace_email_idx ON candidate_profiles(workspace_id,email)"),
    db.prepare("CREATE INDEX IF NOT EXISTS applications_workspace_status_idx ON applications(workspace_id,status,updated_at DESC)"),
    db.prepare("CREATE INDEX IF NOT EXISTS applications_workspace_job_idx ON applications(workspace_id,job_id,score DESC)"),
    db.prepare("CREATE INDEX IF NOT EXISTS application_status_history_application_idx ON application_status_history(application_id,created_at)"),
    db.prepare("CREATE INDEX IF NOT EXISTS candidate_notes_application_idx ON candidate_notes(application_id,created_at DESC)"),
    db.prepare("CREATE INDEX IF NOT EXISTS applications_candidate_user_idx ON applications(candidate_user_id,updated_at DESC)"),
    db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS applications_candidate_job_unique ON applications(workspace_id,candidate_user_id,job_id) WHERE candidate_user_id IS NOT NULL"),
    db.prepare("CREATE INDEX IF NOT EXISTS resume_improvements_candidate_idx ON resume_improvements(candidate_user_id,created_at DESC)"),
    db.prepare("CREATE INDEX IF NOT EXISTS ai_conversations_user_idx ON ai_conversations(user_id,audience,created_at DESC)"),
    db.prepare("CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications(user_id,read_at,created_at DESC)"),
  ]);})();
  migrationByDatabase.set(db as unknown as object,migration);try{await migration}catch(error){migrationByDatabase.delete(db as unknown as object);throw error}
}

export async function syncLegacyCandidate(db:D1Database,options:{workspaceId:string;candidateId:number;source?:string}){
  const candidate=await db.prepare("SELECT id,name,email,role,experience,skills,job_id,stage,score,created_at FROM candidates WHERE id=? AND workspace_id=?").bind(options.candidateId,options.workspaceId).first<{id:number;name:string;email:string;role:string;experience:number;skills:string;job_id:number|null;stage:string;score:number;created_at:string}>();
  if(!candidate)return null;const now=new Date().toISOString();
  await db.prepare(`INSERT INTO candidate_profiles (workspace_id,legacy_candidate_id,name,email,headline,experience_months,skills,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(legacy_candidate_id) DO UPDATE SET name=excluded.name,email=excluded.email,headline=excluded.headline,experience_months=excluded.experience_months,skills=excluded.skills,updated_at=excluded.updated_at`).bind(options.workspaceId,candidate.id,candidate.name,candidate.email,candidate.role,Math.max(0,Math.round(candidate.experience*12)),candidate.skills,candidate.created_at,now).run();
  const profile=await db.prepare("SELECT id FROM candidate_profiles WHERE legacy_candidate_id=? AND workspace_id=?").bind(candidate.id,options.workspaceId).first<{id:number}>();if(!profile)return null;
  await db.prepare(`INSERT INTO applications (workspace_id,candidate_profile_id,job_id,legacy_candidate_id,status,score,source,applied_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(legacy_candidate_id) DO UPDATE SET candidate_profile_id=excluded.candidate_profile_id,job_id=excluded.job_id,status=excluded.status,score=excluded.score,updated_at=excluded.updated_at`).bind(options.workspaceId,profile.id,candidate.job_id,candidate.id,candidate.stage,candidate.score,options.source??"Recruiter",candidate.created_at,now).run();
  const application=await db.prepare("SELECT id FROM applications WHERE legacy_candidate_id=? AND workspace_id=?").bind(candidate.id,options.workspaceId).first<{id:number}>();
  if(application)await db.prepare("INSERT INTO application_status_history (workspace_id,application_id,from_status,to_status,reason,changed_by,created_at) SELECT ?,?,NULL,?,'Initial migration',NULL,? WHERE NOT EXISTS (SELECT 1 FROM application_status_history WHERE application_id=?)").bind(options.workspaceId,application.id,candidate.stage,candidate.created_at,application.id).run();
  return application?{profileId:profile.id,applicationId:application.id}:null;
}

export async function recordApplicationTransition(db:D1Database,options:{workspaceId:string;candidateId:number;toStatus:string;changedBy:string;reason?:string}){
  let application=await db.prepare("SELECT id,status FROM applications WHERE legacy_candidate_id=? AND workspace_id=?").bind(options.candidateId,options.workspaceId).first<{id:number;status:string}>();if(!application){const synced=await syncLegacyCandidate(db,{workspaceId:options.workspaceId,candidateId:options.candidateId});if(!synced)return false;application=await db.prepare("SELECT id,status FROM applications WHERE id=? AND workspace_id=?").bind(synced.applicationId,options.workspaceId).first<{id:number;status:string}>()}if(!application||application.status===options.toStatus)return true;const now=new Date().toISOString();
  await db.batch([db.prepare("UPDATE applications SET status=?,updated_at=? WHERE id=? AND workspace_id=?").bind(options.toStatus,now,application.id,options.workspaceId),db.prepare("INSERT INTO application_status_history (workspace_id,application_id,from_status,to_status,reason,changed_by,created_at) VALUES (?,?,?,?,?,?,?)").bind(options.workspaceId,application.id,application.status,options.toStatus,options.reason??"",options.changedBy,now)]);return true;
}

const backfilledWorkspaces=new Set<string>();
export async function ensureWorkspaceApplicationBackfill(db:D1Database,workspaceId:string){
  if(backfilledWorkspaces.has(workspaceId))return;const key="applications-v1";const complete=await db.prepare("SELECT 1 AS ok FROM workspace_data_migrations WHERE workspace_id=? AND migration_key=?").bind(workspaceId,key).first();
  if(!complete){const rows=await db.prepare("SELECT id FROM candidates WHERE workspace_id=? ORDER BY id").bind(workspaceId).all<{id:number}>();for(const row of rows.results)await syncLegacyCandidate(db,{workspaceId,candidateId:row.id,source:"Legacy migration"});await db.prepare("INSERT OR IGNORE INTO workspace_data_migrations (workspace_id,migration_key,completed_at) VALUES (?,?,?)").bind(workspaceId,key,new Date().toISOString()).run()}
  backfilledWorkspaces.add(workspaceId);
}

const canonicalStatusWorkspaces=new Set<string>();
export async function ensureCanonicalStatuses(db:D1Database,workspaceId:string){if(canonicalStatusWorkspaces.has(workspaceId))return;const key="canonical-status-v2";const complete=await db.prepare("SELECT 1 AS ok FROM workspace_data_migrations WHERE workspace_id=? AND migration_key=?").bind(workspaceId,key).first();if(!complete){const mapping="CASE stage WHEN 'New' THEN 'Applied' WHEN 'Review' THEN 'Under Review' WHEN 'Screening' THEN 'AI Analysis' WHEN 'Interview' THEN 'Interview Scheduled' WHEN 'Offer' THEN 'Shortlisted' WHEN 'Hired' THEN 'Selected' ELSE stage END";const appMapping="CASE status WHEN 'New' THEN 'Applied' WHEN 'Review' THEN 'Under Review' WHEN 'Screening' THEN 'AI Analysis' WHEN 'Interview' THEN 'Interview Scheduled' WHEN 'Offer' THEN 'Shortlisted' WHEN 'Hired' THEN 'Selected' ELSE status END";await db.batch([db.prepare(`UPDATE candidates SET stage=${mapping} WHERE workspace_id=?`).bind(workspaceId),db.prepare(`UPDATE applications SET status=${appMapping} WHERE workspace_id=?`).bind(workspaceId),db.prepare("INSERT OR IGNORE INTO workspace_data_migrations (workspace_id,migration_key,completed_at) VALUES (?,?,?)").bind(workspaceId,key,new Date().toISOString())])}canonicalStatusWorkspaces.add(workspaceId)}

export async function writeAudit(db: D1Database, entry: { actor: string; workspaceId?:string|null; action: string; entityType: string; entityId?: string | number | null; metadata?: unknown }): Promise<void> {
  await db.prepare("INSERT INTO audit_logs (actor, workspace_id, action, entity_type, entity_id, metadata, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(entry.actor,entry.workspaceId??null, entry.action, entry.entityType, entry.entityId == null ? null : String(entry.entityId), JSON.stringify(entry.metadata ?? {}), new Date().toISOString()).run();
}

export async function enforceRateLimit(db: D1Database, options: { actor: string; scope: string; limit: number; windowSeconds: number }): Promise<Response | null> {
  const now = Date.now();
  const bucket = Math.floor(now / (options.windowSeconds * 1000));
  const key = `${options.actor}:${options.scope}:${bucket}`;
  await db.prepare("DELETE FROM rate_limits WHERE scope=? AND bucket<?").bind(options.scope,bucket-2).run();
  const result = await db.prepare(`INSERT INTO rate_limits (key, actor, scope, bucket, count, created_at) VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = count + 1 RETURNING count`)
    .bind(key, options.actor, options.scope, bucket, new Date(now).toISOString()).first<{ count: number }>();
  if ((result?.count ?? 1) <= options.limit) return null;
  const retryAfter = Math.max(1, Math.ceil(((bucket + 1) * options.windowSeconds * 1000 - now) / 1000));
  return Response.json({ error: "Too many requests. Please try again later." }, { status: 429, headers: { "Retry-After": String(retryAfter) } });
}
