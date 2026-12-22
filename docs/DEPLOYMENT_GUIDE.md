# BloodBridge Production Deployment Guide

Beginner-friendly guide to deploying the two BloodBridge repositories:

- **Backend:** `BloodBridge_Server` → **Render** Web Service + **MongoDB Atlas**
- **Frontend:** `BloodBridge_Client` → **Vercel** (Next.js)
- **Payments:** **Stripe test mode only** (live payments are blocked for
  Bangladesh entities — see [`PAYMENT_STRIPE.md`](./PAYMENT_STRIPE.md))
- **Contact email:** Gmail SMTP via a Google App Password

> Preparation only: this guide does not deploy anything, does not commit/push,
> and contains no real credentials. Replace every `<placeholder>` with your own
> values in the hosting dashboards' environment settings.

Quick references:
[`PRODUCTION_ENV_VARIABLES.md`](./PRODUCTION_ENV_VARIABLES.md) ·
[`ENVIRONMENT_VARIABLES.md`](./ENVIRONMENT_VARIABLES.md) ·
[`DEPLOYMENT.md`](./DEPLOYMENT.md) ·
[`SECURITY.md`](./SECURITY.md)

---

## 1. Prerequisites

1. **Accounts:** GitHub (both repos), Render, Vercel, MongoDB Atlas, Stripe
   (test mode), Google AI Studio or OpenAI (optional chatbot), Gmail account
   with 2-Step Verification (optional contact email), ImageBB account
   (optional avatar uploads).
2. **Local tools:** Node.js **22 LTS or newer** (tested locally on v24.18.0),
   npm, Git. Both `package.json` files declare `"engines": { "node": ">=22.0.0" }`.
3. **Repositories:** confirm both repositories are pushed to GitHub. **This
   preparation phase did not commit or push anything** — commit and push your
   existing work yourself when ready (see §13).
4. **Domain/URLs plan:** decide your backend URL (Render default or custom
   domain) and frontend URL (Vercel default or custom domain). The two origins
   must be recorded before configuring environment variables and webhooks.
5. **Secret generation:** generate a fresh production `BETTER_AUTH_SECRET`:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   Keep secrets in a password manager; never paste them into chat, docs, or
   committed files.

---

## 2. Database setup (MongoDB Atlas)

1. Create a free/paid **Atlas cluster** (choose a region close to your Render
   region and users, e.g. Singapore/Mumbai for Bangladesh users).
2. Create a dedicated **database user** with a strong password and
   **read/write** access to one database (e.g. `bloodbridge_prod`). Do not reuse
   personal/admin credentials.
3. Copy the connection string and insert the database name in the path:

   ```text
   mongodb+srv://<db-user>:<url-encoded-password>@<cluster>.mongodb.net/bloodbridge_prod?retryWrites=true&w=majority
   ```

   URL-encode special characters in the password (`@` → `%40`, `#` → `%23`, etc.).
4. **Network access:** Atlas → Network Access → allow only Render's outbound
   IPs where possible. Render free-tier IPs can change; if you must use
   `0.0.0.0/0` as a last resort, enforce strong DB credentials and least
   privilege, and restrict it later.
5. **Collections and indexes:** no manual migration is required. Better Auth
   creates its collections (`user`, `session`, `account`, `verification`) and
   Mongoose models define `donationrequests`, `funds`, and `contacts`.
   Mongoose/Better Auth create the documented indexes on boot/first use. Check
   Atlas → Collections → Indexes after the first boot; see
   [`DATABASE_SCHEMA.md`](./DATABASE_SCHEMA.md) for expected indexes.
6. **Connection pooling and timeout:** the app uses Mongoose's connection pool
   (default max pool size 100) and now sets `serverSelectionTimeoutMS: 10000`
   so an unreachable Atlas cluster fails fast with a clear boot error instead of
   hanging. `NODE_ENV=production` startup also validates required env vars.
7. **Backups:** enable Atlas scheduled backups/snapshots (or Cloud Provider
   Backup on paid tiers) before real users are onboarded. Record the retention
   window. Restore drills should be tested into a separate database first.
8. **Do not delete or modify existing data** during deployment; point
   `MONGO_URI` at the intended production database and verify the database name
   twice before starting Render.

---

## 3. Backend deployment steps (Render)

A Render Blueprint file is provided at `BloodBridge_Server/render.yaml`. You can
use it (Render → **New → Blueprint**) or configure the Web Service manually.

Manual settings:

| Setting | Value |
|---|---|
| Repository | `BloodBridge_Server` |
| Runtime | Node |
| Build command | `npm ci` (or `npm install`) |
| Start command | `npm start` (`node server.js`) |
| Health check path | `/api/v1/health` |
| Node version | Node 22 LTS or newer (`engines` in `package.json`) |
| Instance port | Render sets `PORT` automatically; do not hardcode it |

Steps:

1. Create the Render Web Service / Blueprint from the backend repo.
2. Add environment variables from
   [`PRODUCTION_ENV_VARIABLES.md`](./PRODUCTION_ENV_VARIABLES.md):
   - Required: `NODE_ENV=production`, `MONGO_URI`, `BETTER_AUTH_SECRET`,
     `BETTER_AUTH_URL`, `CLIENT_URL`.
   - Optional: Stripe, AI, SMTP variables.
   - Leave `PORT` to Render.
3. Deploy and watch the logs. Expected successful boot:
   `Database connection successfully!` then `Server is running on port ...`.
4. If startup fails, the new env validation prints **only variable names**
   that are missing/invalid (never values). Fix in Render → Environment and
   redeploy.
5. Open `https://<backend-origin>/api/v1/health` — expect `200` with
   `{"success":true,"message":"ok"}`.
6. Verify a protected route without a token returns JSON `401`, and an unknown
   `/api/v1/...` route returns JSON `404` (`{ "success": false }`), not HTML.

Server protections that must remain enabled (do not disable to “make deployment
easier”): CORS whitelist (`CLIENT_URL` only in production), Better Auth origin
checks / HS256 JWT verification, rate limiting on auth/sign-in/sign-up,
contact 5/15 min, chatbot 20/15 min, funding create-session 10/15 min,
zod validation, atomic donation acceptance, Stripe webhook signature checks,
and `trust proxy` in production for correct client IPs behind Render.

---

## 4. Frontend deployment steps (Vercel)

1. Vercel → **Add New Project** → import `BloodBridge_Client`.
2. Framework preset: **Next.js** (auto-detected). No custom `vercel.json` is
   required; default Next.js build/output settings apply.
3. Build command: `npm run build`; install command: `npm install` (or
   `npm ci`); output is handled by Next.js (`.next`).
4. Node version: **22 or newer** (`engines` in `package.json`).
5. Add environment variables in Vercel → Settings → Environment Variables
   (Production, and Preview/Development if desired):
   - `NEXT_PUBLIC_API_URL=https://<backend-origin>` — **required**, no
     `/api/v1` suffix and no trailing slash.
   - `NEXT_PUBLIC_SITE_URL=https://<frontend-origin>` — recommended (custom
     domain/canonical URLs).
   - `NEXT_PUBLIC_IMGBB_KEY=<imgbb-key>` — optional.
6. Deploy. The production build **fails fast** if `NEXT_PUBLIC_API_URL` is
   missing, malformed, non-HTTPS, or points to localhost on Vercel.
7. Open the live frontend and confirm:
   - Homepage loads with live stats from the backend (not `—` only, once the
     backend is reachable).
   - No browser console CORS/mixed-content errors.
   - Login/register works and survives a full page reload.
   - Sitemap/robots/canonical URLs use the live site origin (`/sitemap.xml`,
     `/robots.txt`).

Note: `NEXT_PUBLIC_*` variables are public and baked in at build time. If you
change one, **redeploy** the frontend.

---

## 5. Environment variable configuration

Full table (name, purpose, secret?, required/optional, production notes):
[`PRODUCTION_ENV_VARIABLES.md`](./PRODUCTION_ENV_VARIABLES.md).

Templates (placeholders only, safe to commit):

- Backend: `BloodBridge_Server/.env.example`
- Frontend: `BloodBridge_Client/.env.example`

Rules:
- Never commit `.env` or `.env.local`; confirm they remain untracked.
- Never place server secrets in `NEXT_PUBLIC_*` variables.
- Set production values in Render/Vercel dashboards, not in repo files.
- Production startup validates required backend variables and origin format;
  frontend production build validates `NEXT_PUBLIC_API_URL`.

---

## 6. CORS setup

- Backend CORS is an explicit whitelist with credentials enabled, never `*`.
- In production (`NODE_ENV=production`), only `CLIENT_URL` is allowed;
  `http://localhost:3000` is **not** allowed.
- Set `CLIENT_URL` to the exact browser origin, e.g.
  `https://bloodbridge-client.vercel.app` (no trailing slash, no path).
- Better Auth `trustedOrigins` also uses `CLIENT_URL`, so stale origins cause
  auth/CSRF and CORS failures.
- Session cookies are configured for production as
  `HttpOnly; Secure; SameSite=None; Path=/` (with the `__Secure-` cookie-name
  prefix) so credentialed cross-site requests between Vercel and Render work.
  In local development they remain `HttpOnly; SameSite=Lax` over HTTP.
- **Common pitfall:** `NODE_ENV` should be `production` on Render. If it is
  missing, misspelled, or set to `development` (for example copied from a local
  `.env`), the backend now treats Render's `RENDER=true` as production, so
  secure cross-site cookies and strict CORS remain enabled. Still set
  `NODE_ENV=production` on Render for Express/Node production defaults.
- **Verify cookies after deploy:** in browser DevTools → Application → Cookies
  for the Render origin, the session cookie must be named
  `__Secure-better-auth.session_token` and show `Secure` + `SameSite=None`.
  A `POST /api/auth/sign-out` request with the frontend `Origin` also returns
  those attributes in `Set-Cookie`.
- If you add a custom frontend domain, update `CLIENT_URL` and redeploy the
  backend; if you keep the Vercel domain as well, choose one canonical origin
  (the code expects a single `CLIENT_URL`).

---

## 7. OAuth callback configuration

BloodBridge currently uses **Better Auth email/password only** — no external
OAuth/social providers are configured, so there are no provider callback URLs
or client IDs/secrets to register.

What still applies:
- `BETTER_AUTH_URL` = public backend origin (used by Better Auth).
- `CLIENT_URL` = public frontend origin (trusted origin; redirects after
  sign-in/sign-up happen on the frontend).
- Frontend auth routes: `/login`, `/register` (handled by Next.js pages).
- If you add an OAuth provider later, register the provider redirect/callback
  URL as `<BETTER_AUTH_URL>/api/auth/callback/<provider>`, add the provider
  credentials as server-side secrets, and keep `CLIENT_URL` in
  `trustedOrigins`. Do not enable social OAuth silently.

---

## 8. AI integration setup

The homepage chatbot calls `POST /api/v1/chatbot` on the backend.

- **Option A (workspace default): Google Gemini**
  - Set `BLOODBRIDGE_GIMINI_API=<gemini-key>` (server-only).
  - Optionally set `GEMINI_AI_MODEL` (default `gemini-3.5-flash-lite`).
- **Option B: legacy generic aliases**
  - Set `AI_API_KEY=<key>`; keys starting with `AIza` use Gemini, other keys
    use OpenAI Chat Completions. `AI_API_KEY` takes precedence if both are set.
  - Optionally set `AI_MODEL`.
- If no AI key is configured, the endpoint returns an honest `503` safe message
  (“Chatbot is not configured yet…”); no fabricated answers are served.
- Keep the existing chatbot rate limit (20 requests / 15 minutes per IP) and
  request validation (max 500 chars). Never expose provider keys to the
  frontend.
- Verify after deployment with one short test question and confirm the reply
  includes the medical disclaimer. Avoid unnecessary repeated requests.

---

## 9. Payment integration setup (Stripe test mode only)

1. In Stripe Dashboard (test mode), copy the **test secret key** to
   `STRIPE_SECRET_KEY` on Render. (Legacy `STRIPE_SECRET_kEY` is accepted as a
   fallback; use the canonical name in new environments.)
2. Create a webhook endpoint:
   - URL: `https://<backend-origin>/api/v1/funding/webhook`
   - Events: `checkout.session.completed`, `checkout.session.expired`,
     `payment_intent.failed` (the code also handles
     `payment_intent.payment_failed`).
   - Copy the signing secret to `STRIPE_WEBHOOK_SECRET`.
3. `success_url` and `cancel_url` are built from `CLIENT_URL`:
   `https://<frontend-origin>/funding/success?session_id={CHECKOUT_SESSION_ID}`
   and `.../funding/cancel`. Update `CLIENT_URL` if the frontend domain changes.
4. Test with Stripe test card `4242 4242 4242 4242`. Confirm the fund record
   changes from `pending` to `succeeded` **only** after the webhook is
   delivered and signature-verified. Replaying the webhook must be a no-op.
5. **Limitation:** live Stripe payments are not available for Bangladesh
   entities; this deployment remains test-mode for payments unless a Stripe-
   eligible entity/alternative (e.g. SSLCommerz decision) is approved. Never
   fake payment success in the UI.

---

## 10. Domain configuration

1. Deploy first on the default Render/Vercel domains and verify everything
   works.
2. Add custom domains in Render (backend) and Vercel (frontend) following their
   DNS instructions (A/CNAME records; HTTPS certificates are automatic).
3. Update **all coupled origins** together:
   - Render: `BETTER_AUTH_URL` = new backend origin,
     `CLIENT_URL` = new frontend origin.
   - Vercel: `NEXT_PUBLIC_API_URL` = new backend origin,
     `NEXT_PUBLIC_SITE_URL` = new frontend origin.
   - Stripe webhook URL = `<new backend origin>/api/v1/funding/webhook`
     (re-copy signing secret if Stripe generates a new one).
4. Redeploy **frontend after env changes** (public env vars are build-time) and
   restart/redeploy backend (env + Better Auth cookie/trusted origins are read
   at boot/instance creation).
5. Keep one canonical frontend origin in `CLIENT_URL`/`NEXT_PUBLIC_SITE_URL`;
   update Google Search Console/sitemap URL after domain changes if relevant.
6. Verify cookies on the live site: browser DevTools → Application → Cookies →
   backend origin shows `HttpOnly`, `Secure`, `SameSite=None` in production.

---

## 11. Post-deployment testing

Run these checks against the live URLs (no secrets in screenshots/logs):

**Backend**
- [ ] `GET https://<backend-origin>/api/v1/health` → `200`, `{ success: true, message: "ok" }`.
- [ ] `GET /api/v1/stats/public` → `200`, `Cache-Control: no-store`, real aggregate counts, all 8 blood groups, no PII.
- [ ] Protected API without token → `401` JSON.
- [ ] Unknown `/api/v1/...` route → `404` JSON (`success: false`).
- [ ] Invalid JSON body → `400` standard envelope.
- [ ] Rate limits still trigger `429` on abuse (test responsibly).
- [ ] CORS preflight from live frontend origin succeeds; localhost origin is rejected.

**Frontend**
- [ ] Live homepage loads with zero console errors; stats update live after a DB change.
- [ ] `/login` and `/register` load; registration → login → session survives reload.
- [ ] Dashboard routes redirect unauthenticated users; role gates work (admin/volunteer/donor); blocked account screen works.
- [ ] Public search and public donation requests load/filter; private request detail requires login.
- [ ] Funding page creates a Stripe test Checkout session (if configured); success/cancel pages never mark payment succeeded by themselves.
- [ ] Contact form: submit a test message → stored in DB (`GET /api/v1/contact` as admin) and, if SMTP configured, received at `CONTACT_EMAIL_TO`.
- [ ] Chatbot (if configured) answers one short test question with disclaimer; unconfigured shows honest safe error.
- [ ] Mobile/desktop responsive check; no broken links; `/sitemap.xml`, `/robots.txt`, canonical URLs use the live site origin.

**Security/ops**
- [ ] No `.env`/`.env.local` or secret values in either repo's Git history.
- [ ] Render logs show startup success and no secret leakage.
- [ ] Atlas backups enabled and network access reviewed.
- [ ] Document both live URLs in READMEs (manual step after deployment).

---

## 12. Rollback procedure

Keep rollbacks simple and non-destructive:

1. **Frontend (Vercel):** Project → Deployments → find the last known-good
   deployment → **Promote to Production** / **Redeploy**. If an env var change
   caused the issue, revert the variable and redeploy (public vars require a
   new build).
2. **Backend (Render):** Service → Deploys → select the last successful deploy
   → **Rollback** (or revert the commit and push). If an env change caused the
   failure, restore the previous env values and manually redeploy. Render keeps
   the service running on the last successful build until a new build is
   healthy.
3. **Stripe:** disable the webhook endpoint or rotate the test keys if
   compromised; pending funds already stored are untouched. Never fake status
   updates to “fix” payment state.
4. **Database:** do not delete data during rollback. If a bad data change
   occurred, restore from Atlas backup into a new database, verify, then
   deliberately repoint `MONGO_URI` after review. Schema changes are
   additive/non-destructive in current code.
5. **Auth/secret rotation:** rotating `BETTER_AUTH_SECRET` invalidates all
   active sessions/JWTs and forces users to sign in again — announce if done.
   Rotate `MONGO_URI` password/Atlas user credentials and update Render env if
   leaked.
6. **After rollback:** re-run §11 checks, especially health, login/cookie,
   CORS, stats, contact, and Stripe webhook if applicable.

---

## 13. Manual actions checklist (what the owner must do)

- [ ] Commit and push existing uncommitted work in both repos yourself (this
      phase did not commit/push).
- [ ] Create Atlas cluster/database user, configure network access, enable backups.
- [ ] Create Render Web Service (or Blueprint) and set all backend env vars; deploy.
- [ ] Create Vercel project and set frontend env vars; deploy.
- [ ] Add Gmail App Password to Render `SMTP_PASS` (and confirm `SMTP_USER`) for live contact email.
- [ ] Configure Stripe test webhook and `STRIPE_WEBHOOK_SECRET`; verify test payment E2E.
- [ ] (Optional) Configure AI key on Render and test chatbot.
- [ ] (Optional) Configure ImageBB key on Vercel and test avatar upload.
- [ ] Configure custom domains (if desired) and update all coupled origins/envs.
- [ ] Update README live URLs after deployment.
- [ ] Run the complete §11 post-deployment checklist.

Current truthfulness note: this preparation did **not** deploy, did **not**
send real contact email (no `SMTP_PASS` configured), and did **not** run a real
Stripe test-card payment E2E (local `STRIPE_WEBHOOK_SECRET` is unset). Those
items remain manual post-deployment checks.
