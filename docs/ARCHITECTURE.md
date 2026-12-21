# Architecture

## Backend structure

```
BloodBridge_Server/
├── server.js                  # Boot: dotenv → connectDB → app.listen
├── app.js                     # Express app: middleware + route mounting
├── src/
│   ├── config/
│   │   ├── db.js              # Mongoose connection
│   │   └── better-auth.js     # Better Auth instance + MongoDB adapter
│   ├── middleware/
│   │   ├── auth.middleware.js     # verify JWT → load user → attach req.user
│   │   ├── authorize.middleware.js# requireRole("admin", ...)
│   │   ├── validate.middleware.js # zod schema validation
│   │   └── error.middleware.js    # global error handler
│   └── modules/
│       ├── auth/      # Better Auth handler, /me endpoint  (model: user collection)
│       ├── users/     # profile update, donor search, admin user management
│       ├── donations/ # request CRUD, accept, status transitions
│       ├── funding/   # Stripe checkout session, webhook, fund list
│       ├── contact/   # contact form messages
│       ├── dashboard/ # admin/volunteer statistics
│       └── chatbot/   # AI blood donation chatbot
└── docs/              # this documentation set
```

Module pattern (per module, only the files it needs):

```
modules/<name>/
  <name>.model.js        # Mongoose schema (skip for stateless modules)
  <name>.service.js      # business logic + database access
  <name>.controller.js   # HTTP request/response handling
  <name>.routes.js       # route definitions + middleware chain
  <name>.validation.js   # zod schemas (skip if module has no body input)
```

Rules: controllers never write business logic; services never touch `req`/`res`; routes only wire middleware; no factories/interfaces/wrappers.

## Request lifecycle

```
Client (Next.js)
  → CORS check (origin whitelist, credentials allowed)
  → express.json()  (except Better Auth handler and Stripe webhook, mounted before it)
  → route in src/modules/<name>/<name>.routes.js
      → validate (zod)        [for body inputs]
      → authenticate          [protected routes: verify JWT, load user]
      → authorize(roles)      [role-restricted routes]
      → blocked-status check  [inside authenticate: blocked users → 403]
      → controller
          → service (business logic + DB)
      → controller sends standard success response
  → error middleware (any thrown error → standard error response)
```

## Middleware flow

1. **`authenticate`** — reads `Authorization: Bearer <jwt>`, verifies HS256 with `BETTER_AUTH_SECRET`, loads the user from MongoDB by `sub` (user id), sets `req.user = { id, name, email, role, status }`. Missing/invalid token → 401. `status === "blocked"` → 403. Role/status always come from the database, never from the token or frontend.
2. **`authorize(...roles)`** — rejects when `req.user.role` is not in the allowed list → 403.
3. **`validate(schema)`** — parses `req.body` with zod; failure → 400 with field errors.
4. **`errorMiddleware`** — single place converting thrown errors to `{ success: false, message }` with the right status code.

## Database connection

- One Mongoose connection (`src/config/db.js`) opened at boot in `server.js`.
- Better Auth's MongoDB adapter binds to the **same database** via the native driver handle from the active Mongoose connection. No second connection, no duplicate user collections: both write to the `user` collection.

## Error handling

- Services throw plain `Error` with `statusCode` (small local `createError` helper per module or shared).
- Controllers `try/catch` → `next(error)`.
- Global error middleware is the only responder for failures (see [ERROR_HANDLING.md](./ERROR_HANDLING.md)).
- Unexpected errors are logged server-side; clients get a generic 500 message.

## Frontend ↔ backend communication

- Frontend calls `NEXT_PUBLIC_API_URL` — the backend **origin** (e.g. `https://bloodbridge-server.onrender.com`) — and appends `/api/auth/*` or `/api/v1/*` itself.
- **Better Auth endpoints** (`/api/auth/*`): used by `authClient` with `credentials: "include"` (session cookie, `SameSite=None; Secure` in production, cross-origin).
- **Custom APIs** (`/api/v1/*`): protected routes use `Authorization: Bearer <jwt>` where the JWT is exchanged via `POST /api/auth/jwt` (session-cookie authenticated; see [AUTHENTICATION_FLOW.md](./AUTHENTICATION_FLOW.md)) and verified by Express.
- CORS: explicit origin list (`CLIENT_URL`), `credentials: true`. No wildcard in production.
- Payment: frontend only ever receives a Stripe Checkout **URL** from `POST /funding/create-session`; payment status is decided server-side (webhook), never by the frontend.

## Authentication integration

Full detail in [AUTHENTICATION_FLOW.md](./AUTHENTICATION_FLOW.md). Summary:

- Better Auth (email/password plugin) owns registration, login, logout, sessions, password hashing.
- Mongoose `User` model maps to Better Auth's `user` collection (extra fields: `bloodGroup`, `district`, `upazila`, `role`, `status`).
- `role`/`status` are set server-side only (`input: false` + `databaseHooks` defaults) — public sign-up can never assign admin/volunteer.
- Express trusts only a verified Better Auth JWT + a fresh DB read.
