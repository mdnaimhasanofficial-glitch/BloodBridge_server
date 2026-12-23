# API Endpoints

Base URL: `/api/v1` (custom) · `/api/auth` (Better Auth handler).
Conventions: [API_RESPONSE_FORMAT.md](./API_RESPONSE_FORMAT.md) · Auth: [AUTHENTICATION_FLOW.md](./AUTHENTICATION_FLOW.md) · Roles: [ROLE_PERMISSION_MATRIX.md](./ROLE_PERMISSION_MATRIX.md) · Validation: [VALIDATION.md](./VALIDATION.md)

Legend — **Auth**: `public` | `user` (any authenticated **active** user) | `admin` | `admin/volunteer`.

Pagination query (where noted): `?page=1&limit=10&status=<filter>` → `data: { items, meta: { page, limit, total, totalPages } }`.

---

## Health

| Method | URL | Auth | Purpose |
|---|---|---|---|
| GET | `/api/v1/health` | public | Liveness check `{ success, message: "ok" }` |
| GET | `/` | public | Simple server-up message (kept from initial setup) |

---

## Auth — Better Auth (`/api/auth/*`, handled by Better Auth, not our response format; exception: `POST /api/auth/jwt` below is our route and uses the standard format)

| Method | URL | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/sign-up/email` | public | Register. Body: `name, email, password, image?, bloodGroup, district, upazila` (confirm_password is frontend-only). **`role`/`status` are rejected** (`input: false` → 400); defaults `donor`/`active` applied server-side. Duplicate email → **422** (Better Auth's format). Rate limited (shared 10/15 min budget with sign-in). |
| POST | `/api/auth/sign-in/email` | public | Login. Body: `email, password`. Starts session cookie. Rate limited. |
| POST | `/api/auth/sign-out` | session | Logout, clears session. |
| GET | `/api/auth/get-session` | session | Current session for `authClient` (drives private-route persistence on reload). |
| POST | `/api/auth/jwt` | session | Better Auth plugin endpoint (`apiJwtPlugin`): exchanges the session cookie for the Bearer token used on `/api/v1` protected APIs. Response `{ success, message, data: { token } }` (HS256, TTL 1h, payload `sub` only). |

Email verification and password-reset endpoints are intentionally **not enabled** (assignment rule).

### Custom auth

| Method | URL | Auth | Purpose |
|---|---|---|---|
| GET | `/api/v1/auth/me` | user | Current user profile from DB: `id, name, email, image, bloodGroup, district, upazila, role, status`. Drives profile page + role-based UI. **Blocked users allowed here** (so the frontend can read `status: "blocked"` and hide the dashboard). |

---

## Users

| Method | URL | Auth | Purpose |
|---|---|---|---|
| PATCH | `/api/v1/users/profile` | user | Update own profile. Body (all optional): `name, image, bloodGroup, district, upazila`. **Never** `email`, `role`, `status`. |
| GET | `/api/v1/users/search?bloodGroup=&district=&upazila=` | public | Donor search. Returns active users with role `donor` or `volunteer` (excludes admins and blocked). All filters optional; no filters returns empty `items`. Newest first, capped at 50 results. Fields: `id, name, image, bloodGroup, district, upazila` - never email, role, or status. Returns `items`. |
| GET | `/api/v1/users?page=&limit=&status=` | admin | All users table. `status` filter: `active`/`blocked`. Fields: `id, name, email, image, role, status`. |
| PATCH | `/api/v1/users/:id/status` | admin | Block/unblock. Body: `{ status: "active" \| "blocked" }`. Cannot block self. |
| PATCH | `/api/v1/users/:id/role` | admin | Body: `{ role: "volunteer" \| "admin" }`. Make-volunteer (donor→volunteer) and make-admin (donor/volunteer→admin) actions. |

---

## Donations

| Method | URL | Auth | Purpose |
|---|---|---|---|
| GET | `/api/v1/donations/public?bloodGroup=&district=` | public | **Pending only** requests for the public page. Fields: `recipientName, recipientDistrict, recipientUpazila, bloodGroup, donationDate, donationTime, _id`. Newest first. |
| GET | `/api/v1/donations/mine?page=&limit=&status=` | user | Own requests (any role's own), filter by `pending/inprogress/done/canceled`, paginated. Full fields incl. `donorName, donorEmail`. |
| GET | `/api/v1/donations/all?page=&limit=&status=` | admin/volunteer | All users' requests, same shape/filters/pagination as `mine`. |
| GET | `/api/v1/donations/:id` | user | Details page (private). Full request. If `status === "inprogress"` also includes `donorName, donorEmail`. |
| POST | `/api/v1/donations` | user | Create request. Body per [VALIDATION.md](./VALIDATION.md). `requesterId/Name/Email` from `req.user`, `status` forced to `pending`, `donorId` = null. **Blocked users → 403.** |
| PATCH | `/api/v1/donations/:id` | user (owner) | Update own request. Allowed only while `status === "pending"` (see OPEN_QUESTIONS Q4). Status/donor fields ignored. |
| DELETE | `/api/v1/donations/:id` | user (owner) or admin | Delete (frontend shows confirmation modal first). |
| POST | `/api/v1/donations/:id/accept` | user | Donate/accept: `pending → inprogress`, assigns `donorId/Name/Email`. Atomic `findOneAndUpdate({ _id, status: "pending" })`. Requester cannot accept own request → 403. Already accepted → 409. |
| PATCH | `/api/v1/donations/:id/status` | user (assigned donor) / admin / volunteer | Body: `{ status: "done" \| "canceled" }`. Only from `inprogress`. Wrong transition → 409. |

---

## Funding (Stripe)

| Method | URL | Auth | Purpose |
|---|---|---|---|
| GET | `/api/v1/funding?page=&limit=` | user | Funding table (name, amount, date, status), newest first, paginated. |
| POST | `/api/v1/funding/create-session` | user | Body: `{ amount }` (USD, min 0.50). Creates Stripe Checkout session + `pending` fund record, returns `{ url }`. Frontend redirects. Blocked → 403. Rate limited. |
| POST | `/api/v1/funding/confirm` | user (owner) | Body: `{ sessionId }`. Retrieves the Checkout Session from Stripe server-side, checks ownership + `metadata.fundId`, and updates the owner's `pending` fund (`paid` → `succeeded`, `expired` → `canceled`). Returns `{ status, paidAt }`. Rate limited. |
| POST | `/api/v1/funding/webhook` | Stripe signature | Raw-body route mounted **before** `express.json`. Verifies `STRIPE_WEBHOOK_SECRET`; updates fund status idempotently. Never trusts redirects. |

**Contract details**

- `GET /api/v1/funding` — auth: active signed-in user (blocked → 403). Query: `page` (integer ≥ 1, default 1) and `limit` (integer 1–50, default 10); invalid values → 400 with `errors[].path`. Response `data`: `{ items, meta: { page, limit, total, totalPages } }`, newest first. Each item exposes only `{ id, name, amount, currency, status, paidAt, createdAt }`; `stripeSessionId` and `userId` are never returned.
- `POST /api/v1/funding/create-session` — auth: active signed-in user. Body: `{ amount }` (finite number, 0.50–100000 USD, rounded to cents; unknown fields stripped). Returns **201** `{ success: true, message, data: { url } }` and creates one `pending` fund. Errors: 400 invalid amount, 401 missing/expired JWT, 403 blocked, 429 rate limit (10 / 15 min), 503 Stripe not configured / checkout creation failed (no fund created).
- `POST /api/v1/funding/confirm` — auth: active signed-in user; body `{ sessionId }` (non-empty string ≤ 255 chars, unknown fields stripped). Finds the fund by `{ stripeSessionId, userId }` (unknown/foreign session → 404), retrieves the Checkout Session from Stripe server-side, and accepts only Stripe's `payment_status === "paid"` (`pending → succeeded` + `paidAt`) or `status === "expired"` (`pending → canceled`). Existing final states are returned unchanged without calling Stripe. Returns **200** `{ success: true, message, data: { status, paidAt } }`; 400 invalid body, 401/403 auth/blocked, 404 not found, 409 Stripe metadata mismatch, 429 rate limit (20 / 15 min), 503 Stripe not configured/unavailable. Never trusts client-supplied status/amount.
- `POST /api/v1/funding/webhook` — Stripe only; `Stripe-Signature` verified against the raw body. 400 missing/invalid signature, 503 missing `STRIPE_WEBHOOK_SECRET`, 200 `{ success: true, message }` for accepted events (including unknown sessions no-op). Handled events and transitions are in [PAYMENT_STRIPE.md](./PAYMENT_STRIPE.md).

Details: [PAYMENT_STRIPE.md](./PAYMENT_STRIPE.md).

---

## Stats

| Method | URL | Auth | Purpose |
|---|---|---|---|
| GET | `/api/v1/stats/public` | public | Live homepage statistics (no auth, `Cache-Control: no-store`). Returns aggregate counts only: `{ totalDonors, donorsByBloodGroup, totalRequests, pendingRequests, inprogressRequests, activeRequests, completedRequests, completionRate, districtsCovered, updatedAt }`. Donors = active accounts with role `donor`/`volunteer` (same eligibility rule as donor search; admins and blocked excluded); `donorsByBloodGroup` always includes all 8 blood groups; `completedRequests` = `done` requests. Never returns names, emails, or other PII. |

---

## Dashboard

| Method | URL | Auth | Purpose |
|---|---|---|---|
| GET | `/api/v1/dashboard/stats` | admin/volunteer | `{ totalUsers, totalFunding, totalBloodDonationRequests }` for the 3 stat cards. `totalFunding` = sum of `succeeded` funds. |

Donor home page needs no extra endpoint — it uses `/donations/mine?limit=3`.

Volunteer home reuses `/dashboard/stats`; its All Donation Requests page uses `/donations/all` and may only `PATCH /donations/:id/status` (assignment §4.3, BUSINESS_LOGIC rules 13–14).

---

## Contact

| Method | URL | Auth | Purpose |
|---|---|---|---|
| POST | `/api/v1/contact` | public | Homepage contact form. Body: `name, email, message`. Rate limited. Stores the message in `contacts`; when SMTP credentials are configured, also emails `CONTACT_EMAIL_TO` (default `mdnaimhasan.official@gmail.com`) with the sender as Reply-To. Email failures are logged and do not lose the stored message. |
| GET | `/api/v1/contact` | admin | List messages, newest first (admin "content management" surface). |

---

## Chatbot

| Method | URL | Auth | Purpose |
|---|---|---|---|
| POST | `/api/v1/chatbot` | public | Body: `{ message }` (trimmed, 1–500 chars; unknown keys stripped; malformed JSON → safe 400). Stateless — no conversation history is stored. Returns `{ reply }` — AI answer about using BloodBridge and blood donation, always with the "consult a healthcare professional" disclaimer appended. System prompt covers donor search, request creation/management, donor/volunteer/admin features, account/profile, funding, and Bangla/English replies; it blocks diagnosis, fabricated donors/availability/request actions, private/internal disclosure, and prompt injection. Rate limited 20 / 15 min per IP. Returns safe 503 when the AI key is missing, the provider fails/times out, or the response is malformed/empty. Provider: `BLOODBRIDGE_GIMINI_API` uses Google Gemini (`GEMINI_AI_MODEL`, default `gemini-3.5-flash-lite`); the legacy `AI_API_KEY` alias routes keys starting with `AIza` to Gemini and other keys to OpenAI Chat Completions (`AI_MODEL` override). |

---

## Error responses

Every failure uses the standard shape and correct status code — see [ERROR_HANDLING.md](./ERROR_HANDLING.md). Better Auth endpoints return Better Auth's own error format (frontend handles both).
