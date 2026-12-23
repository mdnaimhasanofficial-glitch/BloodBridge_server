# Payment — Stripe Funding Workflow

> ⚠️ **Live-payment deployment limitation:** Bangladesh is **not** a Stripe-supported merchant country. A live (production) Stripe account cannot be operated from Bangladesh. This project therefore integrates **Stripe test mode only**. Test payments with test cards are the verifiable workflow; live payments are documented as blocked until an eligible Stripe account/entity exists. **No fake "success" is ever fabricated** — if Stripe is unavailable, the funding feature degrades honestly. SSLCommerz (assignment's recommended option, supports Bangladesh) is the recorded alternative — see [OPEN_QUESTIONS.md](./OPEN_QUESTIONS.md) Q1.

## Actors

- Frontend (Funding page, private)
- Express backend (session creation, webhook, verification)
- Stripe Checkout (hosted payment page)

## Workflow

```
1. User clicks "Give Fund" on /funding
2. Frontend → POST /api/v1/funding/create-session  { amount }   (Bearer JWT, active user)
3. Backend:
   a. validates amount (USD, ≥ 0.50)
   b. creates Stripe Checkout Session (mode: "payment",
      success_url / cancel_url → frontend pages, metadata: fundId)
   c. stores Fund { userId, name, amount, status: "pending", stripeSessionId }  ← "pending funding record"
   d. returns { url }  → frontend redirects the browser to Stripe
4. User completes (or fails/cancels) payment on Stripe
5. Stripe → POST /api/v1/funding/webhook  (signature verified)
   - checkout.session.completed  → Fund: pending → succeeded (paidAt set)
   - checkout.session.async_payment_succeeded → Fund: pending → succeeded (paidAt set)
   - checkout.session.expired    → Fund: pending → canceled
   - checkout.session.async_payment_failed → Fund: pending → failed
   - payment_intent.failed / payment_intent.payment_failed → Fund: pending → failed
6. Frontend success page sends `session_id` to `POST /api/v1/funding/confirm`;
   backend verifies it directly with Stripe (owner-only, server-side) and
   updates the fund. Cancel page shows a message ONLY and never sets status.
```

## Server-side verification (never trust the redirect)

1. **Primary: webhook** — `stripe.webhooks.constructEvent(rawBody, sig, STRIPE_WEBHOOK_SECRET)`. Unsigned/forged requests are rejected (400).
2. **Secondary (implemented fallback):** after returning from Stripe, the success page calls `POST /api/v1/funding/confirm` with the `session_id`. The backend verifies fund ownership and calls `stripe.checkout.sessions.retrieve(sessionId)` server-side; only Stripe's `paid` state marks the fund `succeeded`. The client's status/amount is never trusted. The webhook remains the primary server-to-server path.
3. A success redirect URL, a frontend `payment_status` claim, or any client-supplied field is **never** proof of payment.

## Duplicate processing protection

- **Unique index** on `funds.stripeSessionId` — the same session cannot create two records.
- Idempotent updates: all webhook status changes use `findOneAndUpdate({ _id, status: "pending" }, ...)` — a replayed event matches at most once and becomes a no-op.
- Each fund record is created exactly once, at session creation time (not on success), so total-count and dedup stay consistent.

## Status model

| Status | Set by | Meaning |
|---|---|---|
| `pending` | backend at session creation | Checkout session created, payment not confirmed |
| `succeeded` | webhook (`checkout.session.completed` / `async_payment_succeeded`) or server-side session verification (`POST /api/v1/funding/confirm`) | Money confirmed by Stripe |
| `failed` | webhook (`payment_intent.payment_failed` / `async_payment_failed`) | Payment attempt failed |
| `canceled` | webhook (`checkout.session.expired`) or server-side verification of an expired session | Session expired or abandoned |

**Total successful funding** = `db.funds.aggregate([{$match:{status:"succeeded"}}, {$group:{_id:null,total:{$sum:"$amount"}}}])` — feeds the admin/volunteer dashboard stat card.

## Security rules

- `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` live only in server env vars.
- No Stripe key is required in the frontend: Checkout is server-created and the browser is redirected to the returned URL (`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` is unused).
- Webhook route uses raw body parsing, mounted **before** `express.json()`.
- Only active authenticated users can create sessions; amount is re-validated server-side.

## Implementation notes

- **Route order:** `POST /api/v1/funding/webhook` is mounted directly in `app.js` with `express.raw({ type: "application/json" })` **before** `express.json()`; the rest of `/api/v1/funding` mounts after JSON parsing.
- **Session creation:** validates `amount` (0.50–100000, rounded to cents), generates the fund `_id` first, creates the Stripe Checkout session with `mode: "payment"`, `metadata.fundId` + `payment_intent_data.metadata.fundId`, and `success_url: ${CLIENT_URL}/funding/success?session_id={CHECKOUT_SESSION_ID}` / `cancel_url: ${CLIENT_URL}/funding/cancel`, then stores the `pending` fund with the returned `stripeSessionId`. If Stripe is unconfigured or fails, the route returns a safe **503** and no fund; if storing the fund fails, the Checkout session is expired best-effort.
- **Confirm fallback:** `POST /api/v1/funding/confirm { sessionId }` requires an active JWT, finds the fund by `{ stripeSessionId, userId }` (foreign/unknown → 404), calls `stripe.checkout.sessions.retrieve(sessionId)`, checks `metadata.fundId` when present, and updates only with the `status: "pending"` guard. Already-final records return their stored status without a Stripe call. Rate limited 20 / 15 min per IP.
- **Webhook handling:** missing `STRIPE_WEBHOOK_SECRET` → **503** (never processes unsigned input); invalid/missing signature → **400**. `checkout.session.completed` / `checkout.session.async_payment_succeeded` move `pending → succeeded` (+ `paidAt`) only when `payment_status === "paid"` (or omitted); `checkout.session.expired` moves `pending → canceled`; `checkout.session.async_payment_failed` and `payment_intent.failed` / `payment_intent.payment_failed` move `pending → failed`. Every update uses the `status: "pending"` guard; unknown sessions/events return 200 as a no-op.
- **Funding list:** `GET /api/v1/funding` returns newest-first paginated items with only `{ id, name, amount, currency, status, paidAt, createdAt }` — internal `userId`/`stripeSessionId` never leave the server.
- **Env compatibility:** the server reads `STRIPE_SECRET_KEY` (also accepts the legacy local `.env` spelling `STRIPE_SECRET_kEY` as a fallback). Keep the canonical name in new environments.

## Test-mode checklist

- [ ] `STRIPE_SECRET_KEY` = `sk_test_...`
- [ ] `STRIPE_WEBHOOK_SECRET` from `stripe listen` (local) or dashboard endpoint (deployed)
- [ ] Test card `4242 4242 4242 4242` completes → fund becomes `succeeded`
- [ ] Failed/expired test flows → `failed`/`canceled`
- [ ] Replaying the webhook changes nothing (idempotency)
- [ ] Production deploy clearly documented as test-mode-only until Stripe availability is solved
