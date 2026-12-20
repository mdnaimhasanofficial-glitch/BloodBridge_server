# Environment Variables

Never commit real values. `.env` is gitignored. Placeholders only.

## Backend (`BloodBridge_Server/.env`)

| Variable | Purpose | Example placeholder |
|---|---|---|
| `PORT` | Server port | `4000` |
| `MONGO_URI` | MongoDB connection string (credentials inside) | `mongodb+srv://<user>:<pass>@cluster0.mongodb.net/bloodbridge` |
| `BETTER_AUTH_SECRET` | Better Auth secret; **also signs/verifies the API JWT (HS256)** | `<64-char random hex>` |
| `BETTER_AUTH_URL` | Backend base URL used by Better Auth | `http://localhost:4000` |
| `CLIENT_URL` | Frontend origin — CORS whitelist + Better Auth `trustedOrigins` | `http://localhost:3000` |
| `NODE_ENV` | `development` \| `production` (cookie secure flags, CORS strictness) | `development` |
| `STRIPE_SECRET_KEY` | Stripe **test-mode** secret key (server only) | `sk_test_...` |
| `STRIPE_WEBHOOK_SECRET` | Verifies webhook signatures | `whsec_...` |
| `AI_API_KEY` | Server-only key for the chatbot AI provider (Q3). A key starting with `AIza` uses Google Gemini; any other key uses OpenAI Chat Completions. Leave unset to return the honest 503 "not configured" response. | `<provider-key>` |
| `AI_MODEL` | Optional chatbot model override (defaults: `gemini-2.5-flash` for Gemini, `gpt-4o-mini` for OpenAI). | `gemini-2.5-flash` |

Current committed `.env` (values never committed): `PORT`, `MONGO_URI`, `JWT_SECRET`.
Migration note: existing `JWT_SECRET` is superseded by `BETTER_AUTH_SECRET` (single-secret model, [AUTHENTICATION_FLOW.md](./AUTHENTICATION_FLOW.md)); `JWT_SECRET` can be removed once Better Auth lands.

## Frontend (`BloodBridge_Client/.env.local` — separate repo, never in backend repo)

| Variable | Purpose | Example |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Backend base URL for `/api/v1` | `http://localhost:4000/api/v1` |
| `NEXT_PUBLIC_SERVER_URL` | Backend origin for Better Auth client (`/api/auth`) | `http://localhost:4000` |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe publishable key (public by design) | `pk_test_...` |
| `NEXT_PUBLIC_IMGBB_KEY` | ImageBB avatar upload key (public by design; read by `src/lib/imagebb.js`) | `<imagebb-key>` |

## Rules

- No secret ever appears in `NEXT_PUBLIC_*` variables or in any committed file.
- Backend docs and README contain placeholders only.
- Production values are set in the deployment platform's environment settings (see [DEPLOYMENT.md](./DEPLOYMENT.md)).
