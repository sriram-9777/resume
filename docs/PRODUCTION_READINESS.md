# RecruitAI production-readiness checklist

Date: 21 July 2026

## Release gates

| Area | Result | Evidence / remaining action |
|---|---|---|
| Recruiter authentication | Pass | Registration, login, forgot/reset password, HttpOnly sessions, sign-out |
| Candidate authentication | Pass | Separate account type, registration/login, reset flow |
| Authorization | Pass | Every business API authenticates; workspace ownership and candidate ownership are enforced; Viewer mutations are denied |
| API validation | Pass | Runtime payload and Gemini-output validation, origin checks, bounded inputs |
| Database | Pass | Tenant model, applications/status history, notes, notifications, AI conversations, audit logs, composite indexes |
| AI and resume parsing | Pass | Retry/fallback models, complete profile extraction, dated employment calculation, evidence-based job score |
| Candidate portal | Pass | Profile, job discovery, per-job resume/application, dashboard, timeline, feedback, resume lab, AI coach |
| Recruiter portal | Pass | Jobs, candidates, search/filter/sort/pagination, notes/status, AI assistant, analytics |
| Notifications | Conditional | In-app works; email requires production Resend credentials; SMS is intentionally future scope |
| Security | Pass with operational action | CSP/headers, CSRF-origin defense, PBKDF2, rate limits, private files, 15-minute JWT; rotate exposed keys and set production secrets |
| Dependency security | Pass | Official npm advisory audit reports no high or critical vulnerabilities; patched transitive versions are locked with compatible overrides |
| Performance | Pass for architecture | Bounded queries/indexes/timing implemented; run production load baseline after deployment |
| Monitoring | Pass for platform | Structured logs, request IDs, Server-Timing, audit logs, live/ready health endpoints |
| Automated tests | Pass | 28 unit/API/security/accessibility tests, migration/artifact preflight, lint and production build pass |
| Browser E2E | Runner implemented, execution blocked locally | `scripts/e2e-smoke.mjs` covers health, auth, roles, jobs, profile, dashboard and password reset; the sandbox preview did not expose its socket, so execute it against a reachable preview before promotion |
| Accessibility/cross-browser | Pending preview execution | Semantic labels and responsive CSS are present; verify keyboard, 200% zoom, Chrome/Edge/Firefox/Safari in a reachable preview |
| Deployment | Prepared, not promoted | CI and runbook added; provider/domain credentials and DNS are external prerequisites |
| Mobile responsiveness | Code complete, manual gate pending | Responsive recruiter/candidate/login layouts require final preview device sweep |
| SEO landing page | Not applicable to authenticated app | Add a public marketing route before SEO launch |

## Critical acceptance journeys

1. Recruiter registers, creates a job, uploads a resume, receives a score, adds notes, and advances status.
2. Candidate registers, completes profile, finds an open job, uploads a job-specific PDF, applies once, and sees analysis/timeline.
3. Recruiter rejects with at least one reason; candidate receives notification and constructive feedback.
4. Candidate generates/downloads an improved ATS resume and asks the career assistant a contextual question.
5. Recruiter asks for a top-candidate comparison and views analytics.
6. Cross-workspace recruiter access, recruiter-to-candidate APIs, candidate-to-recruiter APIs, active PDFs, oversized files, repeated AI calls, and cross-site mutations are rejected.

## Load, stress, and rollback gate

Run `npm run test:load`, `npm run test:stress`, authenticated read traffic at expected peak, and a resume-processing workload below the Gemini quota. Reject the release if p95 read latency exceeds 500 ms (excluding cold starts), error rate exceeds 1%, duplicate applications appear, or R2/DB compensation fails. Back up D1, retain the previous Worker version, and roll back the application artifact first; all current migrations are additive.

## External actions required before production

- Rotate the Gemini key previously shared in conversation and install only the replacement as a server secret.
- Configure Resend sender/domain, production `AUTH_APP_URL`, and a random `JWT_SECRET`.
- Configure the production D1/R2 bindings, custom domain, DNS, HTTPS, alert destination, and GitHub deployment secrets.
- Run the browser, accessibility, cross-browser, load, stress, and recovery gates against the production-like preview.
