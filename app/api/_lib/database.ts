export type DatabaseEnv = { DB: D1Database };

export async function ensureDatabase(db: D1Database): Promise<void> {
  await db.batch([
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
  ]);
}

export async function writeAudit(db: D1Database, entry: { actor: string; action: string; entityType: string; entityId?: string | number | null; metadata?: unknown }): Promise<void> {
  await db.prepare("INSERT INTO audit_logs (actor, action, entity_type, entity_id, metadata, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(entry.actor, entry.action, entry.entityType, entry.entityId == null ? null : String(entry.entityId), JSON.stringify(entry.metadata ?? {}), new Date().toISOString()).run();
}

export async function enforceRateLimit(db: D1Database, options: { actor: string; scope: string; limit: number; windowSeconds: number }): Promise<Response | null> {
  const now = Date.now();
  const bucket = Math.floor(now / (options.windowSeconds * 1000));
  const key = `${options.actor}:${options.scope}:${bucket}`;
  const result = await db.prepare(`INSERT INTO rate_limits (key, actor, scope, bucket, count, created_at) VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = count + 1 RETURNING count`)
    .bind(key, options.actor, options.scope, bucket, new Date(now).toISOString()).first<{ count: number }>();
  if ((result?.count ?? 1) <= options.limit) return null;
  const retryAfter = Math.max(1, Math.ceil(((bucket + 1) * options.windowSeconds * 1000 - now) / 1000));
  return Response.json({ error: "Too many requests. Please try again later." }, { status: 429, headers: { "Retry-After": String(retryAfter) } });
}
