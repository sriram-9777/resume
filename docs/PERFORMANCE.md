# Performance and scalability

## Measurement contract

Run `npm run perf:smoke` against a running server. It reports p50, p95, and maximum latency for the login page and liveness endpoint. Record the output before and after every optimization; do not claim gains without comparable data.

Run `npm run test:load` for the default 10-concurrent liveness load and `npm run test:stress` for the 50-concurrent stress profile. Override duration, concurrency, and p95 budget with `LOAD_DURATION_MS`, `LOAD_CONCURRENCY`, and `LOAD_MAX_P95_MS`. Run these against a production-like preview, not the local sandbox network.

## Implemented

- Server-side candidate pagination, filters, search, and sorting prevent unbounded workspace payloads.
- Composite indexes cover workspace candidate score/stage, applications by job/status/user, notifications, conversations, notes, and audit history.
- Schema initialization is cached once per Worker isolate rather than repeated per handler.
- Candidate dashboard/profile/job requests are independent and loaded concurrently in the UI.
- Resume files stream to R2 and are capped at 5 MB; database rows store parsed JSON rather than PDF blobs.
- Every response emits `Server-Timing` and request IDs. Private APIs emit `Cache-Control: private, no-store`.
- Rate limits and idempotent candidate/job application constraints bound abusive or duplicate work.

## Scale-out path

The current D1 rate limiter is authoritative and requires no Redis. If the API is moved to Railway, replace it with an Upstash atomic increment adapter. Move Gemini parsing to a durable queue only when asynchronous submission UX is introduced; the current flow deliberately returns the score with the application. Use direct signed object-storage uploads if the file limit is increased.

## Initial service objectives

- Authenticated read API p95 below 500 ms, excluding cold start.
- Resume application p95 below 30 seconds because it includes AI inference.
- Error rate below 1%; availability target 99.9% after production telemetry establishes a baseline.
