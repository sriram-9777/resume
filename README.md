# RecruitAI

RecruitAI is a multi-tenant hiring workspace with recruiter and candidate portals, job applications, resume parsing, evidence-based matching, application tracking, AI feedback, resume improvement, career/recruiter assistants, notifications, and analytics.

## Local development

Requirements: Node.js 22.13 or newer.

```bash
npm ci
copy .env.example .env.local
npm run dev
```

Open `http://localhost:3000/login` for recruiters or `http://localhost:3000/candidate/login` for candidates. Configure a server-only Gemini key for AI features. Password reset email is optional locally; when Resend is not configured, the local development response exposes a reset URL for testing.

## Verification

```bash
npm run lint
npm test
npm run perf:smoke
```

## Architecture

- vinext/React application deployed as a Cloudflare Worker
- D1 relational data with numbered Drizzle SQL migrations
- private R2 resume storage
- opaque HttpOnly browser sessions plus optional 15-minute JWT bearer sessions
- Gemini resume analysis with deterministic validation/fallback behavior
- Resend email notifications when configured

See [deployment](docs/DEPLOYMENT.md), [performance](docs/PERFORMANCE.md), [Phase 1 review](docs/PHASE_1_IMPROVEMENT_REPORT.md), and the [production readiness checklist](docs/PRODUCTION_READINESS.md).

## Security

Do not commit `.env.local`, OAuth client JSON, resumes, or credentials. All business APIs enforce account role and workspace/candidate ownership. Uploaded PDFs are size/type/signature checked; candidate PDFs also reject active-content markers. If an API key has been pasted into chat or a screenshot, rotate it before production.
