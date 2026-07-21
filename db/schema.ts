import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  passwordSalt: text("password_salt").notNull(),
  createdAt: text("created_at").notNull(),
  accountType: text("account_type").notNull().default("Recruiter"),
});

export const candidatePortalProfiles = sqliteTable("candidate_portal_profiles", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  headline: text("headline").notNull().default(""),
  phone: text("phone").notNull().default(""),
  location: text("location").notNull().default(""),
  summary: text("summary").notNull().default(""),
  skills: text("skills").notNull().default("[]"),
  education: text("education").notNull().default("[]"),
  experience: text("experience").notNull().default("[]"),
  certifications: text("certifications").notNull().default("[]"),
  projects: text("projects").notNull().default("[]"),
  profileCompletion: integer("profile_completion").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const workspaces = sqliteTable("workspaces", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdBy: text("created_by").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdAt: text("created_at").notNull(),
});

export const workspaceMembers = sqliteTable("workspace_members", {
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: text("role").notNull().default("Owner"),
  status: text("status").notNull().default("Active"),
  createdAt: text("created_at").notNull(),
}, (table) => [primaryKey({ columns: [table.workspaceId, table.userId] })]);

export const candidateProfiles = sqliteTable("candidate_profiles", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  legacyCandidateId: integer("legacy_candidate_id").unique(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull().default(""),
  location: text("location").notNull().default(""),
  headline: text("headline").notNull().default(""),
  summary: text("summary").notNull().default(""),
  experienceMonths: integer("experience_months").notNull().default(0),
  skills: text("skills").notNull().default("[]"),
  education: text("education").notNull().default("[]"),
  certifications: text("certifications").notNull().default("[]"),
  projects: text("projects").notNull().default("[]"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const jobs = sqliteTable("jobs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  department: text("department").notNull(),
  location: text("location").notNull(),
  employmentType: text("employment_type").notNull(),
  description: text("description").notNull().default(""),
  skills: text("skills").notNull().default("[]"),
  minExperience: integer("min_experience").notNull().default(0),
  status: text("status").notNull().default("Open"),
  createdAt: text("created_at").notNull(),
  workspaceId: text("workspace_id").references(() => workspaces.id, { onDelete: "cascade" }),
});

export const candidates = sqliteTable("candidates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  email: text("email").notNull(),
  role: text("role").notNull(),
  experience: integer("experience").notNull().default(0),
  skills: text("skills").notNull().default("[]"),
  jobId: integer("job_id").references(() => jobs.id, { onDelete: "set null" }),
  stage: text("stage").notNull().default("New"),
  score: integer("score").notNull().default(0),
  createdAt: text("created_at").notNull(),
  workspaceId: text("workspace_id").references(() => workspaces.id, { onDelete: "cascade" }),
});

export const applications = sqliteTable("applications", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  candidateProfileId: integer("candidate_profile_id").notNull().references(() => candidateProfiles.id, { onDelete: "cascade" }),
  jobId: integer("job_id").references(() => jobs.id, { onDelete: "set null" }),
  legacyCandidateId: integer("legacy_candidate_id").unique().references(() => candidates.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("Applied"),
  score: integer("score").notNull().default(0),
  source: text("source").notNull().default("Recruiter"),
  appliedAt: text("applied_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  candidateUserId: text("candidate_user_id").references(() => users.id, { onDelete: "set null" }),
  rejectionReasons: text("rejection_reasons").notNull().default("[]"),
  rejectionFeedback: text("rejection_feedback"),
  feedbackGeneratedAt: text("feedback_generated_at"),
});

export const applicationStatusHistory = sqliteTable("application_status_history", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  applicationId: integer("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
  fromStatus: text("from_status"),
  toStatus: text("to_status").notNull(),
  reason: text("reason").notNull().default(""),
  changedBy: text("changed_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: text("created_at").notNull(),
});

export const candidateNotes = sqliteTable("candidate_notes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceId: text("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  applicationId: integer("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
  authorUserId: text("author_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const resumeImprovements = sqliteTable("resume_improvements", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  candidateUserId: text("candidate_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  applicationId: integer("application_id").notNull().references(() => applications.id, { onDelete: "cascade" }),
  provider: text("provider").notNull().default("gemini"),
  model: text("model").notNull(),
  result: text("result").notNull(),
  improvedResumeText: text("improved_resume_text").notNull(),
  createdAt: text("created_at").notNull(),
});

export const aiConversations = sqliteTable("ai_conversations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  workspaceId: text("workspace_id").references(() => workspaces.id, { onDelete: "cascade" }),
  audience: text("audience").notNull(),
  message: text("message").notNull(),
  response: text("response").notNull(),
  model: text("model").notNull(),
  createdAt: text("created_at").notNull(),
});

export const notifications = sqliteTable("notifications", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  applicationId: integer("application_id").references(() => applications.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  title: text("title").notNull(),
  message: text("message").notNull(),
  emailStatus: text("email_status").notNull().default("Not configured"),
  readAt: text("read_at"),
  createdAt: text("created_at").notNull(),
});

export const interviews = sqliteTable("interviews", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  candidateId: integer("candidate_id").notNull().references(() => candidates.id, { onDelete: "cascade" }),
  scheduledAt: text("scheduled_at").notNull(),
  format: text("format").notNull().default("Video"),
  status: text("status").notNull().default("Scheduled"),
  createdAt: text("created_at").notNull(),
  workspaceId: text("workspace_id").references(() => workspaces.id, { onDelete: "cascade" }),
  applicationId: integer("application_id").references(() => applications.id, { onDelete: "cascade" }),
});

export const aiAnalyses = sqliteTable("ai_analyses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  candidateId: integer("candidate_id").notNull().references(() => candidates.id, { onDelete: "cascade" }),
  provider: text("provider").notNull().default("gemini"),
  model: text("model").notNull(),
  result: text("result").notNull(),
  createdAt: text("created_at").notNull(),
  workspaceId: text("workspace_id").references(() => workspaces.id, { onDelete: "cascade" }),
  applicationId: integer("application_id").references(() => applications.id, { onDelete: "cascade" }),
});

export const resumes = sqliteTable("resumes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  candidateId: integer("candidate_id").notNull().references(() => candidates.id, { onDelete: "cascade" }),
  storageKey: text("storage_key").notNull().unique(),
  fileName: text("file_name").notNull(),
  mimeType: text("mime_type").notNull(),
  size: integer("size").notNull(),
  status: text("status").notNull().default("Parsed"),
  source: text("source").notNull().default("Direct upload"),
  parsedData: text("parsed_data").notNull(),
  uploadedBy: text("uploaded_by").notNull().default(""),
  createdAt: text("created_at").notNull(),
  workspaceId: text("workspace_id").references(() => workspaces.id, { onDelete: "cascade" }),
  candidateProfileId: integer("candidate_profile_id").references(() => candidateProfiles.id, { onDelete: "cascade" }),
  applicationId: integer("application_id").references(() => applications.id, { onDelete: "cascade" }),
});

export const auditLogs = sqliteTable("audit_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id"),
  metadata: text("metadata").notNull().default("{}"),
  createdAt: text("created_at").notNull(),
  workspaceId: text("workspace_id").references(() => workspaces.id, { onDelete: "cascade" }),
});

export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  actor: text("actor").notNull(),
  scope: text("scope").notNull(),
  bucket: integer("bucket").notNull(),
  count: integer("count").notNull().default(1),
  createdAt: text("created_at").notNull(),
});

export const authSessions = sqliteTable("auth_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: text("expires_at").notNull(),
  createdAt: text("created_at").notNull(),
});

export const passwordResets = sqliteTable("password_resets", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: text("expires_at").notNull(),
  usedAt: text("used_at"),
  createdAt: text("created_at").notNull(),
});
