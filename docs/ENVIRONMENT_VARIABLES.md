# Environment Variables

> **Production checklist:** see
> [PRODUCTION_ENV_VARIABLES.md](./PRODUCTION_ENV_VARIABLES.md) for the
> secret/required status of every variable and
> [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) for step-by-step setup.
> Templates: `BloodBridge_Server/.env.example` and
> `BloodBridge_Client/.env.example`.

Never commit real values. `.env` is gitignored. Placeholders only.

## Backend (`BloodBridge_Server/.env`)

| Variable | Purpose | Example placeholder |
|---|---|---|
| `PORT` | Server port | `5000` |
| `MONGO_URI` | MongoDB connection string (credentials inside) | `mongodb+srv://<user>:<pass>@cluster0.mongodb.net/bloodbridge` |
| `BETTER_AUTH_SECRET` | Better Auth secret; **also signs/verifies the API JWT (HS256)** | `<64-char random hex>` |
| `BETTER_AUTH_URL` | Backend base URL used by Better Auth | `http://localhost:5000` |
| `CLIENT_URL` | Frontend origin — CORS whitelist, Better Auth `trustedOrigins`, Stripe return URLs | `http://localhost:3000` |
| `NODE_ENV` | `development` \| `production` (cookie secure flags, CORS strictness) | `development` |
| `STRIPE_SECRET_KEY` | Stripe **test-mode** secret key (server only). Legacy local spelling `STRIPE_SECRET_kEY` is accepted as a fallback. | `sk_test_...` |
| `STRIPE_WEBHOOK_SECRET` | Verifies webhook signatures | `whsec_...` |
| `AI_API_KEY` | Legacy generic chatbot provider key. A key starting with `AIza` uses Google Gemini; any other key uses OpenAI Chat Completions. If set alongside `BLOODBRIDGE_GIMINI_API`, the generic key takes precedence. Leave all AI keys unset to return the honest 503 "not configured" response. | `<provider-key>` |
| `AI_MODEL` | Optional legacy chatbot model override (defaults: `gemini-3.5-flash-lite` for Gemini, `gpt-4o-mini` for OpenAI). `GEMINI_AI_MODEL` takes precedence for Gemini when set. | `gemini-3.5-flash-lite` |
| `BLOODBRIDGE_GIMINI_API` | Explicit Google Gemini API key for the chatbot (server only). Used when `AI_API_KEY` is unset. Never expose to the frontend. | `<gemini-api-key>` |
| `GEMINI_AI_MODEL` | Optional Gemini model override for `BLOODBRIDGE_GIMINI_API`. Default: `gemini-3.5-flash-lite`. If empty/unset, the default is used. | `gemini-3.5-flash-lite` |
| `SMTP_HOST` | SMTP server host for contact-form email notifications. Defaults to `smtp.gmail.com`. | `smtp.gmail.com` |
| `SMTP_PORT` | SMTP port. Defaults to `465`. | `465` |
| `SMTP_SECURE` | Optional `"true"`/`"false"` TLS mode. Defaults to `true` when port is `465`, otherwise `false`. | `true` |
| `SMTP_USER` | Sender mailbox (server only). For Gmail use the full Gmail address. If unset/empty, contact email notifications are skipped (messages are still stored). | `mdnaimhasan.official@gmail.com` |
| `SMTP_PASS` | Sender mailbox password / Gmail App Password (server only). Never commit or expose to the frontend. | `<gmail-app-password>` |
| `CONTACT_EMAIL_TO` | Recipient of contact-form notification emails. Defaults to `mdnaimhasan.official@gmail.com`. | `mdnaimhasan.official@gmail.com` |

Current local `.env` in this workspace (gitignored; values never committed): `PORT`, `MONGO_URI`, `BETTER_AUTH_URL`, `CLIENT_URL`, `NODE_ENV`, `BETTER_AUTH_SECRET`, the legacy spelling `STRIPE_SECRET_kEY`, and the chatbot variables `BLOODBRIDGE_GIMINI_API` (configured) and `GEMINI_AI_MODEL` (present; empty falls back to the default model). Contact email keys `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and `CONTACT_EMAIL_TO` are present; a local test attempt was rejected by Gmail with `Application-specific password required`, so live delivery remains blocked until a valid Gmail App Password is placed in `SMTP_PASS` (and tests are isolated from real SMTP calls). `STRIPE_WEBHOOK_SECRET` is unset locally, so the webhook returns 503. `AI_API_KEY` and `AI_MODEL` are unset locally. `JWT_SECRET` is not used by the current code; `BETTER_AUTH_SECRET` is the single secret for sessions and API JWTs.

> **Contact email setup (Gmail):** enable 2-Step Verification on the sender Google account, create an App Password, and set `SMTP_USER` + `SMTP_PASS` in the backend `.env` (production: in the host's environment settings). Without those two values, form submissions are stored in MongoDB and visible via `GET /api/v1/contact` but no email is sent.

## Frontend (`BloodBridge_Client/.env.local` — separate repo, never in backend repo)

| Variable | Purpose | Example |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | **Backend origin** (no `/api/v1` suffix). All requests append `/api/auth/*` or `/api/v1/*`. | `http://localhost:5000` |
| `NEXT_PUBLIC_SITE_URL` | Optional public frontend origin for canonical URLs, sitemap, robots, and Open Graph. Defaults to `http://localhost:3000`. | `http://localhost:3000` |
| `NEXT_PUBLIC_IMGBB_KEY` | Optional ImageBB avatar upload key (public by design; read by `src/lib/imagebb.js`). When unset, avatar upload shows an unavailable notice and can be added later in profile. | `<imagebb-key>` |

No Stripe key is required in the frontend: Checkout sessions are created server-side and the browser is redirected to the returned URL.

## Rules

- No secret ever appears in `NEXT_PUBLIC_*` variables or in any committed file.
- Backend docs and README contain placeholders only.
- Production values are set in the deployment platform's environment settings (see [DEPLOYMENT.md](./DEPLOYMENT.md)).
