# Production Environment Variables

Reference for every environment variable used by BloodBridge. **No real secrets
belong in this file or in Git.** Values shown are placeholders/examples only.

- Backend variables go in the host's environment settings (Vercel →
  Project → **Settings → Environment Variables**, or Render → your Web
  Service → **Environment**) or a local, gitignored `.env` for development.
- Frontend variables go in Vercel → Project → **Settings → Environment
  Variables** or a local, gitignored `.env.local`.
- Templates: [`BloodBridge_Server/.env.example`](../.env.example) and
  [`BloodBridge_Client/.env.example`](../../BloodBridge_Client/.env.example).

## Backend (`BloodBridge_Server`)

| Variable | Purpose | Secret? | Required? | Production notes |
|---|---|---|---|---|
| `PORT` | TCP port the HTTP server listens on | No | Optional | Vercel/Render inject `PORT` automatically. Local default in code is `4000`; the local `.env` usually sets `5000`. Do not hardcode a port in production; read from the platform. |
| `NODE_ENV` | Runtime mode | No | Required (production) | Set to the exact lowercase value `production` on Vercel/Render. Never copy `NODE_ENV=development` from a local `.env`/`.env.example`. The backend also treats Vercel's `VERCEL=1` / `VERCEL_ENV` and Render's `RENDER=true` as production, so secure cross-site cookies, strict CORS, and `trust proxy` stay enabled even if `NODE_ENV` is wrong — but set it correctly for Express/Node defaults. Symptom when cookies are misconfigured: login appears to succeed but profile loading fails with `Signed in, but your profile could not be loaded`. |
| `MONGO_URI` | MongoDB connection string, including database name and credentials | **Yes** | Required | Use a MongoDB Atlas cluster + dedicated database user. URL-encode special characters in the password. Never commit or expose it. |
| `BETTER_AUTH_SECRET` | Signs Better Auth sessions and the HS256 API JWT (one shared secret) | **Yes** | Required | Must be at least 32 characters in production; generate a 64-char hex value with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Rotating it invalidates sessions/JWTs. |
| `BETTER_AUTH_URL` | Public backend origin used by Better Auth | No | Required | Example: `https://bloodbridge-server.vercel.app` (or `https://bloodbridge-server.onrender.com`). Origin only, `https://`, **no trailing slash/path**. Must match the deployed backend URL (or custom backend domain). |
| `CLIENT_URL` | Public frontend origin; CORS whitelist, Better Auth `trustedOrigins`, Stripe return URLs | No | Required | Example: `https://bloodbridge-client.vercel.app`. Origin only, `https://`, **no trailing slash/path**. Must exactly match the browser origin; production rejects localhost. |
| `STRIPE_SECRET_KEY` | Stripe **test-mode** secret key for Checkout session creation | **Yes** | Optional | Omit to disable funding sessions with a safe `503`. Use canonical spelling; legacy `STRIPE_SECRET_kEY` is read as a fallback by existing code. Live Stripe payments are blocked for Bangladesh (see `PAYMENT_STRIPE.md`). |
| `STRIPE_WEBHOOK_SECRET` | Verifies Stripe webhook signatures | **Yes** | Optional | From the Stripe Dashboard webhook endpoint `<BETTER_AUTH_URL>/api/v1/funding/webhook` (or `stripe listen` locally). Missing → webhook returns `503`; invalid signature → `400`. |
| `BLOODBRIDGE_GIMINI_API` | Google Gemini API key for the homepage chatbot | **Yes** | Optional | Server-only. If unset (and `AI_API_KEY` unset), `POST /api/v1/chatbot` returns an honest `503`. Never expose in `NEXT_PUBLIC_*`. |
| `GEMINI_AI_MODEL` | Gemini model override | No | Optional | Default: `gemini-3.5-flash-lite`. |
| `AI_API_KEY` | Legacy generic chatbot key | **Yes** | Optional | Takes precedence over `BLOODBRIDGE_GIMINI_API` if both are set. A value starting with `AIza` routes to Gemini; any other value routes to OpenAI Chat Completions. Leave unset unless using the legacy path. |
| `AI_MODEL` | Legacy generic model override | No | Optional | Defaults: Gemini `gemini-3.5-flash-lite` (or `GEMINI_AI_MODEL` if set), OpenAI `gpt-4o-mini`. |
| `SMTP_HOST` | SMTP host for contact-form email notifications | No | Optional | Defaults to `smtp.gmail.com`. |
| `SMTP_PORT` | SMTP port | No | Optional | Defaults to `465`. |
| `SMTP_SECURE` | SMTP TLS mode (`true`/`false`) | No | Optional | Defaults to `true` when port is `465`, otherwise `false`. |
| `SMTP_USER` | Sender mailbox for contact notifications | No* | Optional | Example: `mdnaimhasan.official@gmail.com`. If `SMTP_USER` or `SMTP_PASS` is missing, messages are still stored in MongoDB but no email is sent. *Not a secret by itself, but keep server-only. |
| `SMTP_PASS` | SMTP password / Gmail App Password | **Yes** | Optional | Gmail requires 2-Step Verification + an App Password (not the normal account password). Never commit or expose. Without it, contact email delivery is disabled. |
| `CONTACT_EMAIL_TO` | Recipient of contact-form notification emails | No* | Optional | Defaults to `mdnaimhasan.official@gmail.com`. *Keep server-side; do not expose in frontend env. |

For Gmail delivery: enable Google 2-Step Verification → Security → App
Passwords → generate a 16-character app password → set `SMTP_USER` to the Gmail
address and `SMTP_PASS` to the app password (remove spaces).

## Frontend (`BloodBridge_Client`)

Every `NEXT_PUBLIC_*` value is compiled into the browser bundle and is **not
secret**. Never place database, auth, Stripe secret, SMTP, or AI keys here.

| Variable | Purpose | Secret? | Required? | Production notes |
|---|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | Backend origin used for `/api/auth/*` and `/api/v1/*` calls | No | **Required** | Example: `https://bloodbridge-server.vercel.app` (or `https://bloodbridge-server.onrender.com`). **No `/api/v1` suffix and no trailing slash** (a trailing slash is normalized). Production builds fail fast if it is missing, invalid, non-HTTPS, or points to localhost on Vercel. |
| `NEXT_PUBLIC_SITE_URL` | Public frontend origin for canonical URLs, sitemap, robots, Open Graph | No | Recommended | Example: `https://bloodbridge-client.vercel.app`. On Vercel, falls back to `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL`; otherwise localhost for local dev. Set explicitly when using a custom domain. |
| `NEXT_PUBLIC_IMGBB_KEY` | ImageBB browser key for register/profile avatar upload | No (public by design) | Optional | When unset, avatar upload shows a clear "not configured" notice; users can add an image later. Restrict the key in ImageBB if the service allows referrer restrictions. |

## Environment checklist

- `NODE_ENV=production` on Vercel/Render — verify the exact value in Environment; delete any `NODE_ENV=development` copied from local `.env`.
  Production mode is also auto-detected from Vercel's `VERCEL=1` / `VERCEL_ENV` and Render's `RENDER=true`, which would otherwise prevent wrong `NODE_ENV` values from breaking secure cross-site login.
  To verify, send a sign-out request with the frontend `Origin` and check that `Set-Cookie` uses the `__Secure-better-auth.session_token` name with `Secure; SameSite=None` (not `SameSite=Lax`).
- [ ] `MONGO_URI` points to the intended production Atlas database; DB user has least privilege.
- [ ] `BETTER_AUTH_SECRET` is unique, random, at least 32 characters, and not shared with dev.
- [ ] `BETTER_AUTH_URL` and `CLIENT_URL` are exact HTTPS origins with no trailing slash.
- [ ] `CLIENT_URL` matches `NEXT_PUBLIC_SITE_URL` (or the actual Vercel/custom frontend origin).
- [ ] `NEXT_PUBLIC_API_URL` matches `BETTER_AUTH_URL` exactly.
- [ ] Optional services are either fully configured or deliberately left unset (the app degrades honestly with `503`/stored-only messages).
- [ ] No `.env` / `.env.local` files are committed; only `.env.example` templates are tracked.
- [ ] No secret values appear in logs, screenshots, frontend bundles, or documentation.
