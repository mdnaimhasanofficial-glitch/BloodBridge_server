# Deployment

> **Production preparation:** see the complete beginner-friendly
> [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) and the env reference
> [PRODUCTION_ENV_VARIABLES.md](./PRODUCTION_ENV_VARIABLES.md). This file is the
> short operational summary.

## Backend

**Target:** Vercel Functions (Express `app.js` default export) or Render + MongoDB Atlas. Frontend: Vercel (separate repo).

> On Vercel the backend runs as one Node.js Function from the exported Express
> `app.js` (`server.js` is only used for local/Render). The app lazily validates
> env vars, caches the MongoDB connection per warm instance, and initializes
> Better Auth on the first production request. No `vercel.json` is required.

### Steps

1. **Atlas:** create cluster + DB user; allow Render's egress (or `0.0.0.0/0` only as last resort — prefer IP allowlist). Copy connection string into `MONGO_URI`.
2. **Render:** new Web Service from `BloodBridge_server` repo (or use the provided `render.yaml` Blueprint).
   - Build: `npm ci` (or `npm install`)
   - Start: `npm start`
   - Health check path: `/api/v1/health`
   - Node: 22 LTS or newer (`engines` in `package.json`)
   - Env vars (from [PRODUCTION_ENV_VARIABLES.md](./PRODUCTION_ENV_VARIABLES.md)): `PORT` (Render-provided), `MONGO_URI`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (= live server URL), `CLIENT_URL` (= live frontend URL), `NODE_ENV=production`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, one AI key (`BLOODBRIDGE_GIMINI_API` with optional `GEMINI_AI_MODEL`, or legacy `AI_API_KEY` with optional `AI_MODEL`), and contact-email SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, optional `CONTACT_EMAIL_TO`).
3. **CORS/cookies:** `CLIENT_URL` must exactly match the frontend origin (HTTPS, no trailing slash). Backend responds to preflight with credentials allowed and sets `HttpOnly; Secure; SameSite=None` Better Auth cookies when `NODE_ENV=production`.
4. **Frontend env (Vercel):** `NEXT_PUBLIC_API_URL=<live backend origin>` (no `/api/v1` suffix), `NEXT_PUBLIC_SITE_URL=<live frontend origin>`, and optionally `NEXT_PUBLIC_IMGBB_KEY`. No Stripe key is needed in the frontend (Checkout is server-created and redirected).
5. **Stripe webhook:** dashboard → Webhooks → add endpoint `<live>/api/v1/funding/webhook` for test events `checkout.session.completed`, `checkout.session.expired`, `payment_intent.failed`; put signing secret in `STRIPE_WEBHOOK_SECRET`.
   - Reminder: test-mode only — see [PAYMENT_STRIPE.md](./PAYMENT_STRIPE.md) (Bangladesh limitation).

### Production verification checklist

- [ ] `GET /api/v1/health` → 200 on live URL
- [ ] Live frontend loads landing page with **zero console errors**
- [ ] Reload on every route (public + private) → no errors, no bounce to login while session valid (G9/G10)
- [ ] CORS: no browser console CORS errors between live frontend ↔ backend
- [ ] Register → login → create request → accept → done works end-to-end on live
- [ ] Protected API without token → 401 JSON (not HTML 404 page)
- [ ] Unknown API route → JSON 404 (`{ success: false }`), not server HTML
- [ ] Stripe test payment completes; webhook marks fund `succeeded`
- [ ] Contact form: submit a test message → stored in DB and received at `CONTACT_EMAIL_TO` (requires `SMTP_USER` + `SMTP_PASS`)
- [ ] Homepage statistics load live and update after donor/request changes
- [ ] No `.env`/secrets present in either repo's Git history
- [ ] `README.md` live URLs updated

### Common failure modes

| Symptom | Cause | Fix |
|---|---|---|
| CORS error | origin mismatch / wildcard+credentials | exact `CLIENT_URL`, `credentials: true` |
| 404 on API | route not mounted or wrong base URL | check `/api/v1` prefix, `NEXT_PUBLIC_API_URL` |
| 504/timeout | free-tier cold start or crash loop | check logs; `connectDB` must fail fast with clear log |
| Redirect to login on reload | cookie blocked cross-origin | `SameSite=None; Secure`, correct `CLIENT_URL`, `trustedOrigins` |
| Webhook 400 | wrong/missing `STRIPE_WEBHOOK_SECRET` | copy from Stripe dashboard endpoint |
