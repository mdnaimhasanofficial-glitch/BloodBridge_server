# Authentication Flow

Stack: **Better Auth + MongoDB Adapter** (sessions, passwords) + **JWT (HS256)** for Express API authorization. One password system, one session system — no duplicates.

## Components

| Piece | Responsibility |
|---|---|
| Better Auth (`src/config/better-auth.js`) | Registration, login, logout, session cookies, password hashing (scrypt) |
| MongoDB Adapter | Stores `user`, `session`, `account`, `verification` collections in the **same database** Mongoose uses |
| Token endpoint `POST /api/auth/jwt` (Better Auth plugin in `src/config/better-auth.js`) | Exchanges the session cookie for the short-lived HS256 JWT signed with `BETTER_AUTH_SECRET` |
| Express `authenticate` middleware | Verifies the JWT, loads the user from DB, attaches `req.user` |
| Express `authorize(...roles)` middleware | Role gate |

## Registration

1. Frontend uploads avatar to ImageBB → gets URL.
2. `authClient.signUp.email({ name, email, password, image, bloodGroup, district, upazila })` → `POST /api/auth/sign-up/email`.
3. Better Auth validates email/password and hashes the password (stored in `account`).
4. `databaseHooks.user.create.before` injects `role: "donor"`, `status: "active"` — **`role`/`status` are declared `input: false`**, so a crafted request containing `role: "admin"` is rejected/ignored. Public registration can never assign admin/volunteer.
5. No verification email (feature disabled). No password reset (disabled per assignment).

## Login

1. `authClient.signIn.email({ email, password })` → `POST /api/auth/sign-in/email`.
2. Better Auth verifies the password hash, creates a session, sets an **httpOnly session cookie**.
3. The frontend `authClient` (configured with `fetchOptions: { credentials: "include" }`) persists the session — this is what keeps private routes alive after a page reload (assignment deployment rule).
4. Blocked users: Better Auth login succeeds structurally, but **every protected `/api/v1` call then fails with 403** because `authenticate` checks `status` from the DB. The single exception is `GET /api/v1/auth/me`, which is allowed for blocked users so the frontend can read `status: "blocked"` and hide the dashboard (ROLE_PERMISSION_MATRIX footnote 4).

## Logout

`authClient.signOut()` → `POST /api/auth/sign-out` → session destroyed, cookie cleared.

## JWT issuance (how the frontend gets the token)

- After sign-in the frontend calls **`POST /api/auth/jwt`** (session-cookie authenticated) → `{ success, message, data: { token } }`.
- The endpoint is ours — a small Better Auth plugin endpoint (`apiJwtPlugin` in `src/config/better-auth.js`), not the Better Auth `jwt()` plugin: current Better Auth versions issue JWKS-based asymmetric tokens (adds a `jwks` collection, 15-min default), which would break the approved single-secret HS256 model. Issuing it ourselves keeps the documented path, payload, and secret exactly as approved (recorded in OPEN_QUESTIONS.md).
- Token: `{ sub: "<user id>", iat, exp }`, **HS256, secret = `BETTER_AUTH_SECRET`, TTL 1 hour**.
- The frontend stores it in memory (module variable) and attaches `Authorization: Bearer <token>` to every `/api/v1` protected call; on 401 it re-fetches the token once and retries.
- The token contains **only the user id** — no role, no status, nothing the client could abuse.

## Express verification (server is the source of truth)

```
authenticate:
  1. Read Authorization: Bearer <token>        → missing → 401
  2. jwt.verify(token, process.env.BETTER_AUTH_SECRET, HS256) → invalid/expired → 401
  3. User.findById(decoded.sub)                → not found → 401
  4. user.status === "blocked"                 → 403 "Account blocked"
     (exception: allowed for GET /api/v1/auth/me only, so a blocked user
      can read their own status and the frontend can hide the dashboard)
  5. req.user = { id, name, email, role, status }   ← values from DB, never from the token
```

- `authorize("admin")` / `authorize("admin", "volunteer")` then checks `req.user.role` → mismatch 403.
- Role and ownership are **always** re-checked against the database. Nothing sent by the frontend (role, user id, ownership claims) is trusted.

## Token transport summary

| Use | Transport | Verified by |
|---|---|---|
| Session (authClient, `/api/auth/*`) | httpOnly cookie (`SameSite=None; Secure` in production) | Better Auth |
| API authorization (`/api/v1` protected) | `Authorization: Bearer <jwt>` | Express `authenticate` (same secret) |

Both derive from the same Better Auth secret — one credential system, two consumers.

## Session persistence on reload

- Session cookie + `authClient.getSession()` on app load → frontend restores user state without redirecting to login (assignment: "Logged in User must not redirect to Login on reloading any private route").
- CORS is configured with `credentials: true` and an explicit origin so the cookie survives cross-origin (frontend on Vercel, backend on Render).

## Why the old custom auth was replaced

The previous implementation (bcryptjs + custom `Session` collection + hand-rolled JWT) conflicted with the assignment's mandated stack ("BetterAuth + MongoDB Adapter + JWT"). Per approved decision it is removed: no second password system, no second session collection. `jsonwebtoken` is retained only to **sign and verify** the API JWT — the session system itself never uses it.
