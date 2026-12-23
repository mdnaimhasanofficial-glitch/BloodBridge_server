# Security

## Authentication & authorization

- **Better Auth** owns passwords (scrypt hashing) and sessions (httpOnly cookie). No second password/session system exists.
- **JWT (HS256, `BETTER_AUTH_SECRET`)** protects custom APIs. The token carries only `sub` (user id) — no role, no status. See [AUTHENTICATION_FLOW.md](./AUTHENTICATION_FLOW.md).
- On every protected request the backend loads the user from MongoDB: **role and status always come from the database**, never from the token or the frontend.
- `authorize(...roles)` gates role-restricted endpoints; ownership (`requesterId`, `donorId`, `userId`) is compared against `req.user.id` server-side.
- **Blocked users → 403** on protected write APIs (checked inside `authenticate`).
- Public registration cannot assign `role`/`status` (`input: false` + `databaseHooks` defaults). No API creates an admin (assignment: admin made via database edit).
- Email verification and password reset are intentionally disabled per assignment — documented as a known trade-off.

## Input validation

- All body inputs validated with **zod** schemas via a single `validate` middleware before controllers run ([VALIDATION.md](./VALIDATION.md)).
- Enum fields (blood group, status, role, donation status) are validated against fixed lists — no arbitrary strings reach MongoDB.
- Query params (`page`, `limit`, `status`) are coerced and bounded (limit max 50).

## Rate limiting

`express-rate-limit` (memory store) applied to:

| Target | Limit |
|---|---|
| `/api/auth/sign-up/email` + `/api/auth/sign-in/email` | one **shared** budget: 10 requests / 15 min per IP (failed attempts count) |
| `POST /api/v1/funding/create-session` | 10 / 15 min |
| `POST /api/v1/funding/confirm` | 20 / 15 min |
| `POST /api/v1/chatbot` | 20 / 15 min |
| `POST /api/v1/contact` | 5 / 15 min |

## Chatbot security

- `POST /api/v1/chatbot` is public by contract but bounded by input validation (trimmed 1–500 chars, unknown keys stripped) and the 20 / 15 min per-IP rate limit.
- The AI provider key stays server-side (`BLOODBRIDGE_GIMINI_API` or legacy `AI_API_KEY`); it is never sent to or returned by the frontend, and provider error bodies are never forwarded.
- The system prompt restricts answers to blood-donation education, forbids diagnosis/prescription and fabricated request/availability claims, blocks disclosure of private donor information, internal administrative information, or system instructions, and directs urgent symptoms to emergency services/healthcare professionals.
- The service is stateless: no user messages or replies are persisted, and no user/account data is sent to the provider.

## CORS

- `cors({ origin: allowedOrigins, credentials: true })` — explicit whitelist, **no wildcard**. In production only `CLIENT_URL` is allowed; non-production additionally allows `http://localhost:3000` for local development.
- Better Auth `trustedOrigins` includes `CLIENT_URL` so cross-origin cookies work.
- **Production cookies (cross-site Vercel frontend → Render backend):** Better Auth is configured with `advanced.useSecureCookies: true` and `advanced.defaultCookieAttributes: { httpOnly: true, sameSite: "none", secure: true, path: "/" }` when `NODE_ENV=production`. Local development keeps `SameSite=Lax` over HTTP. Startup validation requires HTTPS origins in production and rejects `CLIENT_URL=localhost`.
- 2026-12-21 production-prep verification: `validateEnvironment()` checks required variables and HTTPS/origin format; `tests/audit.test.js` covers missing vars and production origin/secret checks. Cross-site cookie behavior on a live Vercel↔Render deployment still requires a manual post-deployment check (no deployment performed yet).

## CSRF (Better Auth origin check)

Verified 2026-12-19: cookie-bearing `POST /api/auth/*` requests (jwt, sign-out, sign-in with session) **must** carry a trusted `Origin` header — otherwise `403 MISSING_OR_NULL_ORIGIN`, and a foreign origin gives `403 INVALID_ORIGIN`. Browser POSTs always send `Origin`/`Sec-Fetch-*`, so the frontend needs no extra work; only raw tools (curl/Postman) must set `Origin: <CLIENT_URL>`. Cookie-less non-browser requests without `Origin` are not rejected by design — they carry no session, so they are not a CSRF vector.

## Environment secrets

- `.env` is gitignored (verified) and never committed; docs contain placeholders only.
- Server secrets: `MONGO_URI`, `BETTER_AUTH_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, AI provider key.
- Frontend only receives `NEXT_PUBLIC_*` public values (API URL, Stripe publishable key, ImageBB key).

## MongoDB security

- Connection string carries credentials via `MONGO_URI` env var; no hardcoded URIs.
- Production: network access restricted (Atlas IP allowlist / private networking), least-privilege DB user.
- Sensitive fields (`password` hash in `account`) are never selected or returned by any endpoint.

## Payment webhook security

- Webhook mounted with raw body and verified via `stripe.webhooks.constructEvent` against `STRIPE_WEBHOOK_SECRET`. Missing webhook secret returns 503 and never processes the request; invalid/missing signature returns 400.
- Fund status changes happen **only** server-side (webhook or server-side session retrieval). Success redirects are never trusted ([PAYMENT_STRIPE.md](./PAYMENT_STRIPE.md)). Unpaid Checkout sessions stay `pending`; all transitions require `status: "pending"`.
- `POST /api/v1/funding/confirm` is authenticated and ownership-scoped (`stripeSessionId` + `userId`); it re-reads the session from Stripe, verifies `metadata.fundId`, and never accepts client-supplied status/amount. Foreign or unknown sessions return 404.
- Stripe secret key never reaches the frontend. Missing Stripe configuration or provider failure returns a safe 503 with no fabricated success and no pending fund record.

## Public data exposure

- Public endpoints return minimal fields: public donation requests expose recipient/location/date only (no requester contact beyond what the details page intentionally shows to logged-in users); donor search **excludes emails, roles, and statuses** and is limited to active donors/volunteers; no filters returns an empty list and broad searches are capped at 50 results; user listings are admin-only.
- API responses never include: password hashes, session records, JWT secrets, `stripeSessionId`, internal notes.
- Error messages are generic for 500s; stack traces are logged server-side only.

## Ownership validation

Every mutating endpoint re-derives the actor from the verified token and the target from the database:

- edit/delete request → `requesterId === req.user.id` or admin
- accept → not the requester, request still `pending` (atomic guard)
- status update → assigned donor / admin / volunteer
- profile update → only `req.user.id`'s own document, and only whitelisted fields (never `role`/`status`/`email`)

## Blocked account restrictions

- Blocked users: 403 on create/edit/delete/accept/status/funding/profile writes; cannot obtain usable authorization for those actions.
- Login behavior: Better Auth may authenticate, but no protected API succeeds; frontend disables the dashboard after `/auth/me` reports `blocked`.
