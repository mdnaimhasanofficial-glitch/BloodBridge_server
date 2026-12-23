# Testing

Goal: verify business rules and security where they actually live — the backend. Tooling kept minimal: **Node's built-in `node:test` + `supertest`** against an in-process `app` (no heavy framework, beginner-readable). Tests run against a **separate test database** (never production data).

> Status: **T-Auth, profile (T-User-4), T-Search (T-Search-1), T-Don, donor-dashboard (T-Dash-Home), admin/volunteer dashboard (T-Admin + T-Volunteer), contact, chatbot, funding (T-Pay), public homepage stats and production env-validation suites implemented and passing (168 tests, `npm test`)** — plus integration workflows verified end-to-end against the running frontend (auth: register -> login -> JWT -> `/me` -> refresh -> logout; profile: view -> edit -> save -> refresh -> email locked -> cross-user guard; search: initial empty state -> blood group/district/upazila search -> results -> filter reset -> empty state -> error retry -> refresh resets; donations: create -> persist -> details -> edit -> accept -> status transitions -> 401/403/409 -> public list; dashboard: login -> dashboard fetch -> profile summary -> empty state -> create -> refetch -> session refresh -> persistence -> 401/cross-donor isolation; public website: home -> search -> public requests -> `?group=` prefilter -> contact -> chatbot -> 401 on private details -> 404). Funding's live Stripe test-key checkout-session creation was also verified against Stripe test mode (pending fund stored, Checkout URL returned, test session expired and cleaned up); signed webhook flows are covered with Stripe-generated test signatures. A real test-card payment E2E requires `STRIPE_WEBHOOK_SECRET` and is reported as not run when that secret is absent. Any test not run will be explicitly reported as not run. Chatbot UI/backend integration and real Google Gemini provider replies (English, Bangla, prompt-injection refusal, validation, loading/error/retry states, and consecutive-message history) were verified live against the running app; provider failure/timeout paths are covered with mocked `fetch` in `tests/chatbot.test.js`.

## Test suites

### T-Auth — Authentication & authorization

| ID | Case | Expect |
|---|---|---|
| T-Auth-1 | Register new user with full fields | 200 (Better Auth sign-up responds 200, not 201); role=`donor`, status=`active` |
| T-Auth-1b | Sign-up body containing `role:"admin"` | role still `donor` (input rejected) |
| T-Auth-1c | Duplicate email | 422 (Better Auth's own format, `USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`) — sign-up is a Better Auth endpoint, not our envelope |
| T-Auth-2 | Access protected API without/with bad JWT | 401 |
| T-Auth-3 | Volunteer calls admin-only endpoint (`GET /users`) | 403 |
| T-Auth-4 | Non-admin calls `PATCH /users/:id/role` | 403; admin succeeds |
| T-Auth-5 | Unauthenticated `GET /donations/:id` | 401 |
| T-Auth-6 | Blocked user: `POST /donations`, `POST /funding/create-session` | 403 |

### T-Don — Donation business rules

| ID | Case | Expect |
|---|---|---|
| T-Don-1 | Create request as active user | 201, status=`pending`, donorId=null; body-supplied `status` ignored |
| T-Don-2 | Accept own request / accept twice (sequential) | 403 / second → 409, exactly one donor assigned |
| T-Don-2b | Two concurrent accepts (Promise.all) | exactly one 200, other 409 (atomic guard) |
| T-Don-3 | `pending → done` direct; `done → canceled` | 409 both |
| T-Don-4 | Owner edits own pending request | 200; edit while inprogress → 409/403 (per Q4) |
| T-Don-5 | Non-owner (non-admin) deletes request | 403; owner deletes → 200 |
| T-Don-6 | `GET /donations/mine?limit=3` | ≤3 items, own only, newest first |
| T-Don-7 | Pagination math: `page=2&limit=10&status=pending` | correct slice + `meta.total` |
| T-Don-8 | Admin `GET /donations/all` sees everyone's | all requesters present |
| T-Don-9 | Volunteer edits/deletes someone else's request | 403; volunteer updates status inprogress→done | 200 |
| T-Don-10 | `GET /donations/public` | only `pending`, no donor/phone leakage |

> **Implemented:** all T-Don rows run in `tests/donations.test.js` — create 201 (server-forced `pending`, body-supplied `status`/`requester*`/`donorId` stripped) · missing/invalid fields → 400 with `errors[].path` (enum, location, date/time ranges, impossible calendar dates such as `2026-02-31`, message length) · missing/expired JWT → 401, blocked → 403 on every write · accept: self → 403, second → 409, **two concurrent accepts → exactly one 200** · transitions: `pending → done` → 409 (admin included), after `done` → 409 · edit: owner pending → 200, non-owner/volunteer → 403, admin → 200, after accept → 409 · delete: stranger → 403, owner/admin → 200 then 404 · lists: own rows only, `createdAt` desc, page/limit/status meta + `page=2` slice, admin `/all` sees all requesters, donor `/all` → 403 · public: no auth, pending only, exact 7-field projection, `bloodGroup`/`district` filters, bad enum → 400 · details: full request, donor contact only while `inprogress`, invalid/unknown id → 404.

> **Audit regressions (`tests/audit.test.js`):** `connectDB()` rethrows MongoDB connection errors so `server.js` fails fast; production CORS allows only `CLIENT_URL` and rejects `http://localhost:3000` while non-production keeps localhost for development; `validateEnvironment()` reports missing required variable names and enforces HTTPS origins + a 32+ char secret in production.

### T-User — User management

| ID | Case | Expect |
|---|---|---|
| T-User-1 | Admin lists users with `status=blocked` filter | only blocked users, paginated |
| T-User-2 | Block → user blocked; unblock → active; block self | 200, 200, 403 |
| T-User-3 | Make volunteer, make admin (admin only) | 200 with new role |
| T-User-4 | `PATCH /users/profile` with `email`/`role` in body | stripped — unchanged in DB |
| T-Search-1 | Search by blood group/district; blocked/admin excluded; no emails | matches only active donors/volunteers |

> **Implemented:** the profile rows run in `tests/users.test.js` - valid update (name/blood group/location) -> 200 + DB check; invalid values (short name, empty district, bad enum, non-URL `image`) -> 400 with `errors[].path`; unauthenticated -> 401; blocked account -> 403 (write) while `GET /auth/me` still reads; another user's `id`/`_id`/`role`/`status` in the body ignored (target row unchanged); empty body -> no-op 200. Admin list/block/role rows run in `tests/admin.test.js`. T-Search-1 runs in `tests/search.test.js` - public access; no-filter empty list; blood group / district / upazila / combined filters; unknown location returns empty; invalid, empty, overlong, and repeated query params -> 400; unknown params stripped; blocked/admin excluded, active volunteers included; newest-first order; response exposes only `id, name, image, bloodGroup, district, upazila` and never emails/roles/statuses; broad results capped at 50; admin user listing stays 401.

### T-Pay — Funding

| ID | Case | Expect |
|---|---|---|
| T-Pay-1 | `create-session` amount 0.20 / invalid | 400; valid → fund `pending` + url returned |
| T-Pay-2 | Webhook: bad signature | 400, fund unchanged |
| T-Pay-2b | Webhook: valid `checkout.session.completed` (signed with test secret) | fund `succeeded`, `paidAt` set |
| T-Pay-2c | Same webhook replayed | no change (idempotent) |
| T-Pay-3 | Funding list ordering/pagination | newest first, meta correct |
| T-Pay-4 | `GET /dashboard/stats` after mixed funds | `totalFunding` = succeeded sum only |

> **Implemented:** `tests/funding.test.js` covers GET list ordering/pagination/meta + exact safe-field allowlist (no `stripeSessionId`/`userId`) + auth/blocked/query validation; create-session invalid amounts (400, no Stripe call/fund), missing/expired JWT (401), blocked (403), Stripe missing/error (503 safe message, no fund, no secret leak), valid amount (201 `{ url }`, server-set pending fund, cent rounding, body-supplied fields stripped, Checkout session params incl. URLs/metadata); confirm fallback auth/validation/ownership (401/403/400/404), paid session → `succeeded` + `paidAt`, repeat returns stored terminal status without another Stripe call, unpaid stays pending, expired → `canceled`, metadata mismatch → 409, Stripe failure/not-configured → safe 503; webhook missing/bad signature (400, fund unchanged), signed `checkout.session.completed` → `succeeded` + `paidAt`, replay idempotent, unpaid completion stays pending, `checkout.session.expired` → `canceled`, `checkout.session.async_payment_succeeded` → `succeeded`, `checkout.session.async_payment_failed` / `payment_intent.*failed` → `failed`, final-state immutability, unknown session no-op, missing webhook secret → 503; dashboard `totalFunding` increases only by succeeded sums amid mixed statuses. `tests/funding-ratelimit.test.js` verifies the 10 / 15-min budget blocks the 11th create-session request with 429. Webhook tests construct real Stripe signatures with a test secret; live Stripe test-key session creation was verified separately.

### T-Dash-Home — Donor dashboard (implemented)

The donor home has **no dedicated endpoint** ([API_ENDPOINTS.md](./API_ENDPOINTS.md) § Dashboard): it is served by `GET /auth/me` (welcome + sidebar profile) and `GET /donations/mine?limit=3` (recent requests). `tests/dashboard.test.js` pins both as the dashboard consumes them:

| ID | Case | Expect |
|---|---|---|
| T-Dash-Home-1 | `GET /donations/mine?limit=3` with donor JWT | 200, exactly ≤3 newest rows, every table field present, `donorName/donorEmail` on the `inprogress` row |
| T-Dash-Home-2 | No JWT / expired JWT | 401 |
| T-Dash-Home-3 | Blocked donor reads dashboard data | 403 `Account blocked` |
| T-Dash-Home-4 | Fresh donor (zero requests) | `items: []`, `meta.total: 0` (UI hides the section) |
| T-Dash-Home-5 | Second donor's dashboard | own rows only — never another donor's data |
| T-Dash-Home-6 | `GET /auth/me` welcome/profile fields | exact 9-field payload, role/status from DB |
| T-Dash-Home-7 | Valid JWT for a deleted user | 401 on both dashboard calls (missing DB record) |
| T-Dash-Home-8 | `?limit=0` | 400 with `errors[].path: "limit"` |

### T-Volunteer — Volunteer dashboard (implemented)

Assignment §4.3: the volunteer home reuses the admin overview stats (`GET /dashboard/stats`), and the volunteer All Donation Requests page reads `GET /donations/all` and may only update status (`PATCH /donations/:id/status`). `tests/volunteer.test.js` pins the whole surface:

| ID | Case | Expect |
|---|---|---|
| T-Vol-1 | `GET /dashboard/stats` with volunteer JWT | 200, exact `{ totalUsers, totalFunding, totalBloodDonationRequests }` |
| T-Vol-2 | Same endpoint: no JWT / donor / blocked volunteer / admin | 401 / 403 / 403 / 200 |
| T-Vol-3 | `GET /donations/all` as volunteer | 200, sees every user's request, `items + meta`, list matches collection count |
| T-Vol-4 | `?status=` filter, `?page=&limit=`, page beyond end | filtered rows + count, 1-row page, empty `items: []` |
| T-Vol-5 | `GET /donations/all` no JWT / donor / blocked volunteer | 401 / 403 / 403 |
| T-Vol-6 | Volunteer `PATCH /:id/status` on `inprogress` → `done`, then again | 200 + DB updated, then 409 |
| T-Vol-7 | Volunteer `PATCH /:id/status` on `pending` → `done` | 409 (no skipped transition) |
| T-Vol-8 | Status update with bad id / unknown id / bad value | 404 / 404 / 400 |
| T-Vol-9 | Volunteer edits or deletes someone else's request | 403, row unchanged |
| T-Vol-10 | Volunteer hits admin-only user routes (`GET /users`, block, role) | 403, target user unchanged |
| T-Vol-11 | Blocked volunteer updates status | 403 |

### T-Dash (implemented in `tests/admin.test.js`)

| ID | Case | Expect |
|---|---|---|
| T-Dash-1 | Stats as admin/volunteer; as donor | 200 / 403 |

### T-Stats — Public homepage statistics (implemented in `tests/stats.test.js`)

| ID | Case | Expect |
|---|---|---|
| T-Stats-1 | `GET /api/v1/stats/public` without auth | 200 standard envelope, `Cache-Control: no-store`, exact aggregate keys incl. all 8 blood groups, no PII |
| T-Stats-2 | Add active donors/volunteers, blocked/admin accounts and pending/inprogress/done requests | Counts update live; only active donors/volunteers counted; admin/blocked excluded; status totals and completion rate recomputed |

### T-Contact — Contact form (implemented in `tests/contact.test.js` and `tests/contact-email.test.js`)

| ID | Case | Expect |
|---|---|---|
| T-Contact-1 | Valid contact message; invalid email | 201 stored (unknown keys stripped); 400 with `errors[].path` |
| T-Contact-2 | `GET /contact` as admin / donor / volunteer / blocked / guest | 200 newest-first `items`; 403 / 403 / 403 / 401 |
| T-Contact-3 | 5 / 15 min per-IP budget | 6th POST → 429 standard envelope, nothing saved |
| T-Contact-4 | SMTP not configured | Message still stored (201); notification skipped gracefully |
| T-Contact-5 | SMTP configured (mocked transport) | Email sent to `CONTACT_EMAIL_TO` (default `mdnaimhasan.official@gmail.com`), sender as Reply-To, name/message included; message stored |

### T-Chat — AI chatbot (implemented in `tests/chatbot.test.js`)

| ID | Case | Expect |
|---|---|---|
| T-Chat-1 | Empty / >500-char message / missing message; unknown keys (`role`, `systemPrompt`) | 400 with `errors[].path: "message"`; extra keys stripped and never forwarded to provider |
| T-Chat-2 | No AI key (`AI_API_KEY` / `BLOODBRIDGE_GIMINI_API` absent) | 503 safe "not configured" message; provider `fetch` never called |
| T-Chat-3 | Mocked OpenAI response | System prompt includes BloodBridge/donation scope, no-diagnosis/emergency/private-internal-info rules + healthcare-professional rule; reply always appends disclaimer |
| T-Chat-4 | Mocked Gemini response (`AIza…` key) | `x-goog-api-key` header (key not in URL); reply appends disclaimer |
| T-Chat-5 | Provider HTTP 500 / network error / malformed JSON / empty reply | 503 safe "unavailable" message; key never leaked |
| T-Chat-6 | Provider timeout/abort | 503 safe "unavailable" message; key never leaked |
| T-Chat-7 | 20 / 15 min per-IP budget | 21st POST → 429 standard envelope |
| T-Chat-8 | `BLOODBRIDGE_GIMINI_API` + default Gemini model, Bangla message | Gemini REST call with `gemini-3.5-flash-lite`, platform-aware prompt, Bangla reply + disclaimer |
| T-Chat-9 | Malformed JSON request body | Safe 400 `{ success:false, message:"Invalid JSON body" }` |

### Deployment smoke tests (manual, per [DEPLOYMENT.md](./DEPLOYMENT.md))

- Health endpoint 200 on live URL; CORS preflight from live frontend origin; private API 401/403 as expected; webhook rejects unsigned POST; no secrets in client bundle.

## What is intentionally NOT tested

- Stripe real network calls (webhook tested by constructing signed test payloads).
- Better Auth internals (trusted library; we test our hooks/defaults and Express integration).
- Frontend E2E — manual verification checklist in Phase 6 handoff (Playwright optional later).

## Running

```bash
npm test          # node --test — runs tests/*.test.js (serial, shared BloodBridge_test DB)
```

Rate-limit note: sign-up/sign-in share a 10 / 15 min per-IP budget, contact
form 5 / 15 min and chatbot 20 / 15 min; all live in process memory, so each
suite file runs in its own process — each rate-limit suite burns its own budget
and cannot affect the others. Restart the server (or wait out the window) if
manual testing hits 429.
