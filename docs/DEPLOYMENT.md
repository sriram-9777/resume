# Deployment and operations

## Supported target

This codebase is a vinext/Cloudflare Worker application using D1 and R2 bindings declared in `.openai/hosting.json`. It is production-deployable as one edge application. The originally proposed Vercel + Railway + Neon + Upstash topology is a re-platforming target, not a safe configuration-only switch: the data and object-storage adapters must be replaced before using it.

## Required environment

- `GEMINI_API_KEY`: server-only Google AI Studio key.
- `JWT_SECRET`: random secret of at least 32 characters.
- `RESEND_API_KEY`, `AUTH_EMAIL_FROM`, `AUTH_APP_URL`: password reset and notification email.
- `DB`: D1 binding.
- `RESUMES`: private R2 binding.

Never commit `.env`, `.dev.vars`, downloaded OAuth secrets, or API keys. Rotate any credential pasted into chat before production.

## Release

1. Run `npm ci`, `npm run lint`, `npm run release:preflight`, `npm test`, `npm run release:artifact`, and the browser acceptance flows.
2. Back up D1 and apply numbered migrations in order.
3. Deploy a preview and verify `/api/health/live` and `/api/health/ready`.
4. Promote the exact tested artifact, configure `recruitai.in`, HTTPS, and the Google OAuth production redirect if Google login is enabled later.
5. Monitor request error rate and latency. Roll back the Worker deployment if health checks or critical journeys fail; database changes are additive so the prior application remains compatible.

## CI/CD

`.github/workflows/ci.yml` blocks changes that fail lint, build/tests, or the high-severity dependency audit. Deployment secrets and the production promotion step must be configured by the repository/domain owner. Keep production promotion manual until backups and alerting have been exercised.

## Re-platforming to Vercel/Railway/Neon/Upstash

Create interfaces for SQL, object storage, sessions, and rate limiting; implement PostgreSQL/S3-compatible/Upstash adapters; move the API to Railway; point the Vercel frontend only at an allowlisted HTTPS API origin; migrate and reconcile D1/R2 data; then switch DNS. Do not deploy the current Cloudflare-specific server bundle to Railway.
