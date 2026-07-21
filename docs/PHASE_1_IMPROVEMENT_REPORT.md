# RecruitAI Phase 1 — Project Review and Improvement Report

Date: 21 July 2026  
Scope: read-only review of the existing recruiter application. No completed feature was rebuilt or changed during this phase.

## Executive decision

The existing recruiter workflows are functional and the application builds successfully, but it is **not production-ready yet**. The main release blocker is tenant isolation: every signed-in recruiter currently shares the same jobs, candidates, interviews, résumé profiles, and AI-analysis records. Authentication is present, but ownership and role authorization are not enforced at the data-row level.

Phase 2 should begin only after the Phase 1 exit criteria in this report are completed. The correct first implementation is to secure and migrate the existing behavior, not rebuild it.

### Verification snapshot

| Check | Result | Evidence |
|---|---:|---|
| Production build | Pass | `npm run build` |
| Existing automated tests | 17 pass | Node test suite |
| ESLint | Fail | 5 errors and 1 warning |
| Anonymous API access | Pass | Workspace, résumé, AI, and session endpoints returned `401` |
| API integration tests | Missing | Current API tests are helper/static-source checks |
| End-to-end tests | Missing | No browser E2E framework or flows |
| Security headers | Missing | No CSP, frame protection, MIME-sniffing protection, or referrer policy observed |
| Mobile login | Needs work | Marketing panel pushes the sign-in form below the first 390 × 844 viewport |

## Prioritized findings

### P0 — production blockers

| ID | Finding | Impact | Evidence | Required correction |
|---|---|---|---|---|
| P0-01 | No workspace/organization ownership model | One recruiter can read or mutate another recruiter's data | `app/api/workspace/route.ts:35`, `:57`, `:71`, `:76` | Add organizations/workspaces, memberships, roles, and `workspace_id` ownership to every business record; derive scope only from the authenticated session |
| P0-02 | Candidate résumé profiles leak across recruiters | Parsed résumé PII is loaded globally and attached to candidates | `app/api/workspace/route.ts:36-42` | Scope résumé queries through authorized applications/workspaces; return only the fields each screen needs |
| P0-03 | AI analysis lacks entity authorization | An authenticated recruiter can request analysis for an arbitrary candidate ID | `app/api/ai/analyze/route.ts:15`, `:23` | Resolve the candidate through an authorized workspace/application query before reading or running AI |
| P0-04 | Candidate and application are one record | A person can have only one job and one status; Phase 3 multi-job applications cannot be correct | `candidates.job_id`, `candidates.stage` in `app/lib/database.ts` | Separate candidate identity/profile, application, application résumé, and status history |
| P0-05 | File and database writes are not atomic | Failed DB writes can leave R2 files orphaned; deletion removes metadata but not the object | `app/api/resumes/route.ts`, candidate delete cascade | Add upload state/checksum, compensating cleanup, transactional metadata writes, and authorized object deletion |

### P1 — required before Phase 2 feature expansion

| ID | Finding | Impact | Required correction |
|---|---|---|---|
| P1-01 | Schema creation runs during requests | Repeated DDL increases latency and creates migration risk | Replace `ensureDatabase()` request-time DDL with one versioned migration path |
| P1-02 | Schema is defined in multiple places | `database.ts`, Drizzle schema, and migrations can drift | Make migrations and one typed schema the source of truth |
| P1-03 | Workspace endpoint is a kitchen-sink API | High coupling, oversized responses, difficult authorization/testing | Split jobs, applications, candidates, interviews, analytics, and notes into resource routes/services |
| P1-04 | Pagination/filtering exists partially but UI is client-side | Search, counts, filters, sorting, and analytics become inaccurate after the first page | Use server-side query parameters, metadata, indexed sorting, and URL-backed filter state |
| P1-05 | Résumé processing is synchronous | Upload requests hold the full PDF/base64 in memory and wait for AI retries | Store safely, enqueue parsing/analysis, expose processing status, and update UI asynchronously |
| P1-06 | Runtime validation is incomplete | AI/provider or database data can violate TypeScript casts at runtime | Add request/response schemas and validate Gemini structured output before persistence |
| P1-07 | CSRF and security headers are absent | Browser sessions lack defense in depth | Add trusted-origin/CSRF checks and CSP, `frame-ancestors`, `nosniff`, referrer, and permissions policies |
| P1-08 | API errors expose raw exception messages | Internal/provider details may reach users | Log structured internal errors and return stable public error codes/messages |
| P1-09 | PDF checks trust filename and MIME type | Renamed, malformed, encrypted, oversized-content, or malicious files can enter processing | Verify magic bytes and parser limits; add malware scanning/quarantine and page/token limits |
| P1-10 | Password-reset consumption is not fully atomic | Concurrent use may race between token consumption and password update | Consume token and update password in a single conditional transaction |
| P1-11 | Lint is failing | Quality gate can regress despite a passing build | Fix current 5 errors/1 warning and enforce lint, typecheck, test, and build in CI |
| P1-12 | Tests do not exercise real route behavior | Authentication, D1/R2 failure paths, and tenant isolation are unverified | Add route integration tests with test bindings plus browser E2E tests |

### P2 — quality, maintainability, and scale

| ID | Finding | Impact | Required correction |
|---|---|---|---|
| P2-01 | Dashboard and stylesheet are monolithic | `app/page.tsx` and `app/globals.css` are difficult to test and change safely | Extract feature modules, components, hooks, styles/tokens, and route-level screens |
| P2-02 | Accessibility gaps | Clickable table rows are not keyboard-focusable; dialogs lack focus management; alerts/toasts are not announced | Use semantic links/buttons, focus traps/return, Escape handling, `aria-live`, and automated/manual WCAG testing |
| P2-03 | Typography is frequently 7–10 px | Reduced readability and likely WCAG zoom/contrast problems | Establish accessible type tokens, normally 12 px minimum for secondary UI and 14–16 px for body/control text |
| P2-04 | Mobile tables require horizontal scrolling | Candidate workflows are hard to use on small screens | Add responsive cards/priority columns and keep actions reachable |
| P2-05 | Login mobile hierarchy is reversed | The form is below the fold on a common phone viewport | Collapse the brand panel and show login/register action first on mobile |
| P2-06 | Dashboard refreshes all workspace data after mutations | Extra reads, visual churn, and poor scale | Use scoped cache/query invalidation or optimistic updates |
| P2-07 | Analytics are calculated from a limited client page | Dashboard metrics can be factually wrong | Add aggregate analytics queries scoped by workspace and date range |
| P2-08 | Audit records are too shallow | Limited incident/compliance value | Record workspace, actor ID, action, target, outcome, request ID, IP metadata, and safe before/after fields |
| P2-09 | No operational endpoints or telemetry | Failures and latency cannot be managed in production | Add liveness/readiness, structured logs, traces, metrics, AI cost/latency, queue depth, and alerts |
| P2-10 | Current hosting and Phase 16 targets conflict | Current Cloudflare D1/R2/Workers implementation is not directly deployable as Vercel + Railway + Neon | Decide the target now and introduce repository/storage/queue adapters before expanding the data model |

## Goal

Preserve the working recruiter product while establishing a secure, testable, multi-tenant foundation for the candidate portal, application tracking, AI feedback, analytics, and production deployment.

Phase 1 is complete as a review when this report is accepted. Phase 1 remediation is complete only when the exit criteria below pass.

## Requirements

- Do not rebuild recruiter registration, login, forgot password, dashboard, jobs, résumé upload/parsing, AI analysis, scoring, skill matching, missing skills, summaries, or interview-question generation.
- Protect every business query by authenticated workspace membership and permission.
- Model a candidate separately from each job application and résumé submission.
- Preserve auditability of application status and AI decisions.
- Make all external inputs—HTTP, files, AI output, and database JSON—runtime validated.
- Establish measurable test, security, performance, and accessibility baselines before adding Phase 2 features.

## Architecture

### Current architecture

- Next/Vinext React application with UI and route handlers in one codebase.
- Cloudflare Worker runtime with D1 for relational data and R2 for private résumés.
- Gemini called synchronously from résumé and analysis endpoints.
- Session-cookie authentication with PBKDF2 password hashing.
- A single workspace API returns and mutates several unrelated domains.

### Recommended target boundaries

```text
UI routes and feature components
        ↓
Versioned HTTP controllers + runtime schemas
        ↓
Application services (authorization, workflows, transactions)
        ↓
Repositories / storage / queue / mail / AI interfaces
        ↓
PostgreSQL or D1 | R2/object storage | queue | Gemini | email
```

The authorization rule belongs in the service/repository boundary, not only in pages or buttons. Every repository method should require a workspace context. A client-supplied workspace ID must never be trusted without membership verification.

For browser authentication, the current opaque server-side session cookie is preferable to blindly replacing it with a long-lived JWT. If JWT is later required, use short-lived, audience-scoped tokens for APIs/services while retaining secure rotation/revocation and HttpOnly browser storage.

## Folder Structure Changes

Proposed incremental structure; move code without changing working behavior first:

```text
app/
  (auth)/login, register, forgot-password, reset-password
  (recruiter)/dashboard, jobs, candidates, interviews, analytics
  api/v1/jobs
  api/v1/applications
  api/v1/candidates
  api/v1/interviews
  api/v1/analytics
  api/v1/resumes
  api/v1/ai/analyses
src/
  features/auth, jobs, candidates, applications, interviews, analytics
  server/auth, authorization, services, repositories, validation
  server/ai, storage, queue, mail, observability
  components/ui
  styles/tokens
db/
  schema
  migrations
tests/
  unit, integration, contract, e2e, accessibility, performance, security
```

Remove or archive stale starter `examples/d1` code after confirming it is not used. Avoid another global utility folder; organize reusable code by business boundary.

## Database Changes

### Required Phase 1 foundation

| Table | Purpose / important fields |
|---|---|
| `workspaces` | tenant/organization identity, plan, timestamps |
| `workspace_members` | `workspace_id`, `user_id`, role, status; unique membership |
| `candidate_profiles` | candidate identity and profile, not job-specific status |
| `applications` | `workspace_id`, candidate, job, source, current status, timestamps |
| `application_status_history` | append-only status transitions, actor, reason, timestamp |
| `resumes` | owner/candidate, object key, checksum, type, size, scan/parse state |
| `application_resumes` | the résumé version selected for one application |
| `candidate_notes` | workspace/application, author, note, visibility, timestamps |
| `ai_runs` | application, model/version, prompt version, state, latency, cost, output |
| `audit_logs` | workspace, actor, action, entity, outcome, request ID, timestamp |

Additional corrections:

- Store experience as integer months, not an integer field described as fractional years.
- Add foreign keys and indexes beginning with `workspace_id` for every tenant query.
- Add unique and idempotency constraints for application and upload workflows.
- Replace free-form status text with constrained enums/checks and validated transition rules.
- Keep raw AI JSON for traceability but extract searchable skills/scores into typed columns/tables.
- Add retention policies for expired sessions, reset tokens, rate limits, audit data, AI payloads, and private résumés.
- Run migrations during deployment, never from `getSessionUser()` or every request.

Existing global records require a one-time migration to a clearly identified default workspace. Do not assign them by guessing from candidate email; require a deterministic owner mapping and verify counts before enabling tenant enforcement.

## Backend Changes

- Add `requireWorkspacePermission(permission)` returning actor and verified workspace context.
- Scope every select/update/delete by both entity ID and workspace ID; return `404` for inaccessible records to avoid enumeration.
- Move route logic into services; controllers should parse, authorize, call a service, and map stable errors.
- Use transactions for candidate/application/status/audit writes.
- Add idempotency keys and checksums for résumé submission and AI jobs.
- Change résumé processing to `uploaded → scanning → parsing → analyzing → ready/failed` background states.
- Delete or quarantine the corresponding object when metadata creation fails; clean R2 objects only after an authorized durable delete workflow.
- Add global-IP and account-based auth throttles, cleanup/TTL, and abuse metrics.
- Make password-reset consumption conditional and transactional.
- Add structured logs with request IDs; never return raw exception/provider messages.

## Frontend Changes

- Retain current visual identity but split the dashboard by feature and route.
- Put filters, sorting, pagination, and selected tab in the URL so views are shareable and restorable.
- Fetch only the data required by the current screen; use a query cache and scoped invalidation.
- Add loading skeletons, empty states, actionable error recovery, and long-running AI progress.
- Make candidate rows semantic links or buttons; do not rely on `onClick` on `<tr>`.
- Implement dialog/drawer initial focus, focus trap, Escape close, background inertness, and focus return.
- Add `role="alert"` or live regions for errors/toasts and preserve messages long enough to read.
- Raise small text sizes and verify contrast, 200% zoom, keyboard navigation, and screen-reader names.
- On phones, show the auth form first and replace wide data tables with compact candidate cards.

## AI Changes

- Keep the existing AI features, but version every prompt, schema, model, and scoring policy.
- Validate Gemini output at runtime; reject, retry, or safely degrade invalid structured responses.
- Treat résumé and job-description content as untrusted data with explicit delimiters and prompt-injection instructions.
- Separate deterministic match calculations from AI narrative so scores are reproducible and testable.
- Persist evidence behind matched/missing skills, experience calculations, recommendation, and generated questions.
- Record model latency, token usage/cost, retry count, failure category, and human override.
- Queue analysis and implement deduplication by application, résumé checksum, job version, prompt version, and model version.
- Never use protected characteristics in ranking, and provide a review/appeal path for AI-assisted decisions.

## APIs

Recommended resource contracts:

| Method and route | Responsibility |
|---|---|
| `GET/POST /api/v1/jobs` | workspace-scoped list/create with cursor pagination |
| `GET/PATCH /api/v1/jobs/:id` | authorized job detail/update |
| `GET/POST /api/v1/applications` | filtered applications and idempotent submission |
| `GET /api/v1/applications/:id` | application, selected résumé, status timeline, AI summary |
| `POST /api/v1/applications/:id/status-transitions` | validated append-only transition |
| `GET/POST /api/v1/applications/:id/notes` | authorized candidate notes |
| `POST /api/v1/resumes/uploads` | create controlled upload; return upload/job state |
| `GET /api/v1/processing-jobs/:id` | polling/SSE state for parse/AI work |
| `POST /api/v1/applications/:id/analyses` | enqueue deduplicated analysis |
| `GET /api/v1/analytics/recruiter` | server-calculated aggregates by range/filter |
| `GET /api/health/live` and `/ready` | runtime and dependency health |

All list APIs need a documented maximum page size, stable sort plus cursor, filter allowlist, and total/has-next metadata. Publish an OpenAPI contract and generate shared response types where practical.

## UI Screens

### Reviewed

- Recruiter login/register/forgot/reset: polished desktop presentation and good input labels/autocomplete; mobile action priority and live error announcements need improvement.
- Dashboard: useful overview but figures are derived from a limited client data set and therefore cannot be trusted at scale.
- Job management: basic create/status/delete flows exist; destructive confirmation, richer validation, and route-backed navigation are needed.
- Candidate directory/detail: strong information density; keyboard accessibility, responsive layout, server filtering/pagination, notes, and status history are missing.
- Résumé/AI workflow: functional but needs asynchronous progress, retry details, provenance, evidence, and failure recovery.
- Interviews/analytics: presentationally useful; analytics require server aggregates and interviews need authorization/status lifecycle hardening.

### Phase 1 UI acceptance baseline

- Desktop: 1440 × 900 and 1024 × 768.
- Mobile: 390 × 844 and 360 × 800 with the primary action visible without unnecessary scrolling.
- Keyboard-only completion of auth, job, candidate, upload, analysis, and interview flows.
- Screen-reader announcement of validation, error, success, processing, and status changes.
- No horizontal page overflow at 320 px; tables may transform rather than only scroll.

## Testing Plan

### Current coverage assessment

The 17 passing tests cover password helpers, experience parsing, scoring, Gemini retry behavior, résumé normalization, and static checks that routes contain an auth call. They do not execute the route handlers against D1/R2 bindings or prove tenant isolation.

### Required remediation suite

1. Unit: authorization policy, status transitions, experience months, scoring evidence, runtime schemas, error mapping, idempotency.
2. Database/integration: migrations up/down or forward-only verification, constraints, repository workspace scoping, transactions, concurrency, R2 compensation.
3. API: happy path and validation/authentication/authorization/rate-limit/provider-failure cases for every route.
4. Security: cross-workspace IDOR tests, CSRF, upload polyglots/malformed/encrypted PDFs, XSS payloads, SQL injection probes, session/reset replay.
5. E2E: recruiter registration/login/reset, job creation, résumé upload, analysis, status update, interview, logout, and mobile variants.
6. Accessibility: automated axe plus keyboard and screen-reader manual checklist.
7. Performance: baseline p50/p95/p99 API latency, upload/parse duration, dashboard query count/size, memory, AI cost, and concurrent load.
8. Regression: seed data isolation, score calculations, existing résumé parsing, missing skills, summary, and interview questions.

CI must run install with lockfile, lint, typecheck, unit/integration tests, build, migration validation, and E2E smoke tests. Production deployment must stop on any failure.

## Performance Improvements

Measure first; retain a before/after report for every optimization.

- Stop selecting all jobs/candidates/interviews/resume JSON on each workspace refresh.
- Add workspace-prefixed indexes driven by real query plans.
- Replace `%query%` scans and JSON-text skill search with PostgreSQL full-text/trigram or an appropriate indexed search path.
- Compute analytics in aggregate queries over the full authorized population.
- Queue résumé parsing and AI analysis; stream large uploads directly to object storage where the chosen platform permits.
- Avoid base64 expansion in the request path and enforce page/token budgets before AI submission.
- Cache read-heavy job/analytics data with explicit tenant keys and safe invalidation; add Redis only after measurements justify it.
- Remove global `force-dynamic` from routes that can be static/cached.
- Set performance budgets for JS bundle, LCP, INP, API p95, parse time, queue wait, and memory.

## Security Improvements

1. Tenant ownership and role permissions on every entity and object are the highest priority.
2. Add deny-by-default permission policies and cross-tenant tests.
3. Add trusted-origin/CSRF protection to cookie-authenticated mutation routes.
4. Add CSP and other secure headers centrally; keep same-origin CORS by default and use an explicit production allowlist if frontend/backend split.
5. Validate all HTTP input and AI output at runtime and redact errors.
6. Validate and scan files; use opaque object keys, least-privilege access, signed downloads, and retention/deletion workflows.
7. Strengthen rate limiting with IP and account dimensions, expiry, monitoring, and a shared production store if needed.
8. Rotate any secrets ever shared in chat or logs; keep secrets only in platform secret managers and document rotation.
9. Add secure session management: `__Host-` cookie where possible, logout-all/devices, rotation, idle/absolute expiry, and revocation visibility.
10. Expand audit records and alert on abnormal auth, download, deletion, and AI-spend activity.

Positive controls already present and worth preserving: parameterized database queries, PBKDF2 with per-user salt and timing-safe comparison, opaque hashed session tokens, HttpOnly/SameSite cookies, enumeration-safe forgot-password responses, URL sanitization, and anonymous API rejection.

## Deployment Impact

The repository currently targets Cloudflare Workers/Sites with D1 and R2, while Phase 16 specifies Vercel, Railway, Neon PostgreSQL, and Upstash. That is a re-platform, not a configuration-only deployment.

Before Phase 2, choose one of these paths:

- Continue Cloudflare now and revise Phase 16 accordingly; or
- Preserve the current UI/workflows while moving persistence, storage, queue, and runtime access behind adapters, then migrate schema/data to Neon before candidate-portal data grows.

If the Phase 16 target is mandatory, the second path is recommended. Introduce PostgreSQL-compatible migrations and repository abstractions during Phase 1 remediation. CI/CD must include migration compatibility, backup/restore rehearsal, health checks, progressive rollout, and rollback that does not attempt unsafe down-migrations.

## Interview Questions

These are decisions the product owner/technical owner should answer before remediation is closed:

1. Is each recruiter an independent workspace, or can multiple recruiters belong to one company with Admin/Recruiter/Viewer roles?
2. Which recruiter/workspace owns the existing global jobs, candidates, and résumés during migration?
3. Can the same candidate identity apply to multiple workspaces, and which profile fields are private to the candidate versus copied per application?
4. Which application status transitions require recruiter action, candidate visibility, reasons, or approval?
5. What are the retention and deletion rules for résumés, AI outputs, audit events, rejected candidates, and accounts?
6. Is Vercel + Railway + Neon + Upstash mandatory, or may the current Cloudflare architecture remain the production target?
7. What upload volume, concurrent recruiter count, AI budget, latency target, and availability target should performance tests enforce?
8. Which jurisdictions and hiring-compliance obligations apply to AI-assisted scoring and feedback?

## Common Mistakes

- Treating authentication as authorization or checking permissions only in the UI.
- Adding `workspace_id` columns without backfilling, composite indexes, and cross-tenant tests.
- Accepting a workspace ID from the browser and using it without verifying membership.
- Continuing to store candidate status on the person rather than on each application.
- Replacing secure server sessions with long-lived browser JWTs only to satisfy a checklist.
- Adding Redis before measuring bottlenecks or forgetting tenant-safe cache keys.
- Calling an AI response valid because it matches a TypeScript cast.
- Retrying résumé submission without idempotency and creating duplicate applications or AI charges.
- Deleting database rows without deleting/quarantining object storage, or deleting objects before a durable DB decision.
- Reporting analytics from a paginated client array as company-wide truth.
- Relying only on automated accessibility scans without keyboard and screen-reader testing.
- Performing the Cloudflare-to-Neon re-platform after the candidate portal has multiplied data and migration complexity.

## Future Improvements

After the Phase 1 gates pass, continue in the exact requested order:

1. Phase 2 recruiter module improvements on the secured application model.
2. Phase 3 candidate portal and multi-résumé application flow.
3. Phase 4 candidate dashboard.
4. Phase 5 append-only application tracking.
5. Phase 6 explainable rejection feedback with recruiter-controlled reason taxonomy.
6. Phases 7–11 AI assistance, notifications, and analytics using queued, observable workflows.
7. Phases 12–17 security hardening, measured performance, complete testing, monitoring, deployment, and production gates.

Do not start Phase 3 until the candidate/application/resume separation is complete; otherwise the multi-job design will require another migration.

## Phase 1 remediation order

1. Decide tenant model and production platform; map ownership of existing records.
2. Introduce versioned migrations, new workspace/application schema, and verified backfill.
3. Enforce authorization in repositories/services and add cross-tenant integration tests.
4. Split APIs and add runtime validation, stable errors, CSRF, headers, and secure file handling.
5. Make résumé/AI work asynchronous and observable with idempotency and cleanup.
6. Connect server pagination/filtering/analytics and refactor the UI for accessibility/mobile behavior.
7. Add CI gates, E2E/security/performance baselines, health checks, and operational telemetry.

## Phase 1 exit criteria

Phase 1 fixes are complete only when all of the following are true:

- Every business table and object is workspace-owned or intentionally global.
- Cross-workspace read/write/download/analyze/delete tests pass.
- Candidate, application, résumé selection, and status history are separate and migrated.
- Schema migrations run outside request handling and schema definitions no longer drift.
- All API inputs and AI outputs are runtime validated; public errors are redacted.
- CSRF/origin controls, secure headers, file validation/scanning, and robust rate limits pass tests.
- Résumé upload/processing has idempotency, durable states, failure recovery, and object cleanup.
- Server-side search/filter/sort/pagination and full-population analytics are correct.
- ESLint, typecheck, build, unit, integration, API, E2E smoke, accessibility, security, and baseline performance checks pass in CI.
- Keyboard/mobile critical flows pass manual acceptance and no 7–10 px essential text remains.
- Health checks, structured logs, request IDs, audit logs, and core alerts are operational.
- The production platform decision and migration/rollback strategy are documented and tested.

Until these criteria are complete, Phase 2 remains intentionally paused.
