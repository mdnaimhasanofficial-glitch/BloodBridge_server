# Open Questions

Unresolved decisions and conflicts. **Nothing here is treated as approved.**

## Conflicts between sources

### Q1 — Payment provider: Stripe vs SSLCommerz ⚠️ high impact

- **Source A (assignment, §8 + Tech Stack):** "integrate sslcommerz/stripe payment method"; "Payment Method: Stripe/SSLCommerz(**recommended**)" — SSLCommerz recommended because it works in Bangladesh.
- **Source B (project directives):** "Stripe integration for funding" + document Bangladesh-not-supported-by-Stripe as a live-payment limitation.
- **Impact:** Stripe cannot process live payments from a Bangladesh entity; SSLCommerz requires a merchant account and different integration. Choosing wrong wastes implementation effort; examiners may expect the *recommended* SSLCommerz.
- **Proposed resolution:** implement **Stripe test mode** now (per Source B, testable with test cards, webhook fully verifiable), document the live limitation prominently (done in PAYMENT_STRIPE.md), keep integration seam small so SSLCommerz can replace/complement it later (Q1 decision needed before Phase 4 funding module).
- **Status:** awaiting your decision.

### Q2 — Volunteer permissions: §2.1 vs §4.3

- **Source A (§2.1):** "Volunteer 🤝: Can create and manage donation requests."
- **Source B (§4.3):** "Only these two functions are allowed for volunteers [view all requests, update status]. Volunteers are restricted to do all other actions in All Blood Donation Request management."
- **Impact:** whether `POST/PATCH/DELETE /donations` are available to volunteers.
- **Proposed resolution (scoped, no contradiction):** §4.3's restriction applies to the **All Blood Donation Request page** (view + status only → backend denies volunteer editing/deleting *others'* requests via ownership checks); §2.1 allows volunteers to create and manage **their own** requests. This satisfies both statements. Current ROLE_PERMISSION_MATRIX reflects this.
- **Design evidence (Stitch export):** the volunteer screens (dashboard sidebar: *Dashboard Home, All Donation Requests* only; requests table: *Update Status + Details* columns only, no create/edit/delete anywhere) **favor the §4.3-restricted reading**. Recorded per conflict rules — not applied until approved.
- **Status:** proposed — confirm before Phase 4.

### Q3 — Chatbot AI provider

- **Source (assignment §11):** "AI-powered chatbot" — no provider specified. Backend needs one API key.
- **Impact:** env var name and cost. Options: OpenAI (`gpt-4o-mini`-class), Google Gemini (free tier), or a local rule-based fallback.
- **Proposed:** single `AI_API_KEY` env var, provider chosen by what key you can provide; implementation behind one small service function so the provider is swappable.
- **Status:** endpoint implemented (`src/modules/chatbot/` + route in `src/modules/chat/`). The local workspace uses `BLOODBRIDGE_GIMINI_API` with optional `GEMINI_AI_MODEL` (default `gemini-3.5-flash-lite`); the legacy `AI_API_KEY` alias routes `AIza…` keys to Google Gemini and other keys to OpenAI Chat Completions, with optional `AI_MODEL`. Google Gemini live replies are verified end-to-end; without any key the API returns an honest 503 (never a fabricated answer).

### Q4 — Editing a donation request after acceptance

- **Source (assignment):** edit button exists on request tables; no statement about status restrictions on editing.
- **Impact:** if a donor edits location/date after another donor accepted (`inprogress`), the assigned donor may be misled.
- **Proposed:** allow edit only while `status === "pending"` (409 otherwise). Slightly stricter than the (silent) assignment; matches the mental model that acceptance freezes the deal.
- **Status:** proposed — confirm (alternative: allow edit while pending **and** inprogress).

### Q5 — "Content management" (admin, §1/§2.1) is never specified

- **Source:** objective mentions "content management"; no section defines any content to manage.
- **Impact:** missing feature vs. invented feature.
- **Proposed:** interpret minimally as **contact messages viewable by admin** (`GET /contact`) — already in API docs. No CMS.
- **Status:** proposed — confirm.

### Q6 — Admin statistic card "total user(Donors)"

- **Source (§4.2):** card titled "total user(Donors)".
- **Ambiguity:** count all users, or only role=donor?
- **Proposed:** `totalUsers` = count of **all** users (label frontend "Total Users"); simplest reading of "total user".
- **Status:** low impact — confirm or leave as proposed.

## Decisions taken (recorded, not questions)

- **Auth:** replace custom bcrypt+Session+JWT with **Better Auth + MongoDB Adapter + JWT** — your explicit approval (C1). `jsonwebtoken` retained for the API JWT (sign + verify) with `BETTER_AUTH_SECRET` (one secret, documented).
- **JWT issuance deviation (recorded):** current Better Auth's `jwt()` plugin issues JWKS-based asymmetric tokens (adds a `jwks` collection, 15-min default), contradicting the approved HS256 single-secret design. Resolution: `POST /api/auth/jwt` is a small **Better Auth plugin endpoint** (`apiJwtPlugin` in `src/config/better-auth.js`) — session cookie → `sub`-only HS256 token, TTL 1h, signed with `jsonwebtoken`, wrapped in the standard `{ success, message, data: { token } }` shape. Documented path, payload, and secret unchanged; no extra collections or packages. (Superseded the earlier `issueJwtController` sketch — a standalone controller would have required reading the session cookie by hand.)
- **`@better-auth/mongodb-adapter` no longer exists on npm** — the MongoDB adapter ships inside `better-auth` (`better-auth/adapters/mongodb`); IMPLEMENTATION_PLAN 3.1 wording corrected.
- **Frontend language:** JavaScript (you chose; assignment allows JS/TS).
- **`JWT_SECRET` → `BETTER_AUTH_SECRET`** consolidation to avoid two secrets.
- **Status enum:** assignment's `active`/`blocked` overrides code's `active`/`inactive`/`suspended` (C5).
- **Single user collection** shared by Better Auth and Mongoose (C6 fixed, no duplicate collections).
- **Source file:** `docs/source/ASSIGNMENT_10.md` created verbatim from the message you pasted — replace it if your original copy differs.

## Known limitations (documented, not blocking)

- No email verification / password reset — explicitly required by assignment.
- Stripe live payments blocked by country availability — test mode only (PAYMENT_STRIPE.md).
- Rate limiting uses in-memory store (resets on restart; fine for this scale — no Redis, not overengineered).

## Environment blockers

- Stripe test keys, AI provider key, ImageBB key (frontend) not yet provided — Phase 4/5 items depending on them will be reported as not-run if absent.
