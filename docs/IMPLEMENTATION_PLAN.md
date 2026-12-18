# Implementation Plan

Small ordered steps. Each step is one commit-sized unit. **No coding starts until Phase 2 documentation is approved.**

## Phase 3 — Backend foundation (after approval)

| Step | Work | Depends on |
|---|---|---|
| 3.1 | Install new deps only: `better-auth` (bundles the MongoDB adapter — `@better-auth/mongodb-adapter` no longer exists as a package), `zod`, `stripe`, `express-rate-limit` (keep `jsonwebtoken` for JWT sign+verify; `bcryptjs` removed with custom auth) | approval |
| 3.2 | `src/config/better-auth.js`: email/password plugin, MongoDB adapter on same DB, `additionalFields` (bloodGroup, district, upazila; `role`/`status` as `input:false`), `databaseHooks` defaults (`donor`/`active`), JWT plugin (1h), `trustedOrigins`, disabled verification | 3.1 |
| 3.3 | `app.js`: mount `/api/auth` handler **before** `express.json`, CORS with `CLIENT_URL` + credentials, rate limiter, `express.raw` webhook route before json parser, health route | 3.2 |
| 3.4 | Rewrite `src/modules/auth/*`: mongoose `User` model (`"user"` collection, strip old custom Session model), `/auth/me`, remove bcrypt/register/login services | 3.2 |
| 3.5 | `authenticate` (verify HS256 with `BETTER_AUTH_SECRET`, DB load, blocked→403) + `authorize(...roles)` + global error middleware | 3.4 |
| 3.6 | `validate` middleware (zod) + shared enums | 3.1 |
| 3.7 | Smoke: register/login/me via curl; commit foundation | 3.5, 3.6 |

## Phase 4 — Modules (one commit each, docs updated when stable)

| Order | Module | Notes | Depends on |
|---|---|---|---|
| 1 | **users** | profile update, donor search, admin list/block/role | Phase 3 |
| 2 | **donations** | CRUD + atomic accept + status transitions + mine/all/public lists | Phase 3 |
| 3 | **funding** | checkout session, raw-body webhook, idempotent status, list | Phase 3 |
| 4 | **contact** | create (public) + admin list | Phase 3 |
| 5 | **chatbot** | AI provider call + system prompt + disclaimer + rate limit | Phase 3 |
| 6 | **dashboard** | stats aggregation (users, succeeded funds, requests) | donations + funding |

Order rationale: users first (profile/search used everywhere), donations next (core feature), funding after (independent but benefits from settled patterns).

## Phase 5 — Completion

- Run test suites ([TESTING.md](./TESTING.md)); fix failures.
- Verify role matrix endpoint-by-endpoint (curl matrix).
- Verify status transitions incl. concurrent accept.
- Stripe test-mode end-to-end where credentials permit (else: signed-webhook simulation + report as not-run).
- Security sweep: no secrets, no sensitive fields in responses, CORS/404 JSON.
- Update `API_ENDPOINTS.md` if any drift; root README + DEPLOYMENT finalization.

## Phase 6 — Frontend handoff (then stop backend work)

Produce `docs/FRONTEND_HANDOFF.md`: base URLs, endpoint list, request/response examples, auth integration (authClient + getToken + Bearer), role matrix, env vars, error handling, payment flow, known limitations. Frontend lives in `BloodBridge_Client` (JavaScript, Next.js App Router) — separate repo, separate commits (≥20).
