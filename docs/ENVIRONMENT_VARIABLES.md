# Environment Variables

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
| `AI_API_KEY` | Server-only key for the chatbot AI provider (Q3). A key starting with `AIza` uses Google Gemini; any other key uses OpenAI Chat Completions. Leave unset to return the honest 503 "not configured" response. | `<provider-key>` |
| `AI_MODEL` | Optional chatbot model override (defaults: `gemini-2.5-flash` for Gemini, `gpt-4o-mini` for OpenAI). | `gemini-2.5-flash` |

Current local `.env` in this workspace (gitignored; values never committed): `PORT`, `MONGO_URI`, `BETTER_AUTH_URL`, `CLIENT_URL`, `NODE_ENV`, `BETTER_AUTH_SECRET`, and the legacy spelling `STRIPE_SECRET_kEY`. `STRIPE_WEBHOOK_SECRET`, `AI_API_KEY`, and `AI_MODEL` are unset locally, so the webhook returns 503 and the chatbot returns its honest 503 until configured. `JWT_SECRET` is not used by the current code; `BETTER_AUTH_SECRET` is the single secret for sessions and API JWTs.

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
