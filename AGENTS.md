# AGENTS.md — Working Guide for AI Agents (and humans)

Repository: **BloodBridge_Server** — backend only. The frontend is a separate repo (`BloodBridge_Client`); never create frontend files here.

## Priority order

1. `docs/source/ASSIGNMENT_10.md` — primary source of truth for requirements
2. Other files in `docs/` — approved technical decisions derived from it
3. This file — working conventions

If any doc conflicts with another: record both, propose a resolution in `docs/OPEN_QUESTIONS.md`, **never silently overwrite**.

## Stack (do not change)

Express 5, ES Modules, MongoDB + Mongoose, Better Auth + MongoDB Adapter, JWT (HS256 via `BETTER_AUTH_SECRET`), Stripe (test mode), Zod, express-rate-limit. JavaScript only.

## Code conventions

```
src/modules/<name>/          # auth, users, donations, funding, contact, dashboard, chatbot
  <name>.model.js            # Mongoose schema (skip if stateless)
  <name>.service.js          # business logic + DB access
  <name>.controller.js       # req/res handling only
  <name>.routes.js           # route + middleware wiring only
  <name>.validation.js       # zod schemas (only if module has body input)
src/middleware/              # auth, authorize, validate, error
src/config/                  # db.js, better-auth.js
```

- Keep functions short; no classes, factories, wrappers, or extra layers.
- Services throw `Error` with `statusCode`; controllers `next(error)`; one global error middleware formats responses.
- Response shapes: `docs/API_RESPONSE_FORMAT.md` — always `{ success, message, data? }`.
- Never trust frontend role/ownership/payment values — re-derive from DB on every request.
- Never accept `role`, `status`, or `donation status` from clients where the docs say server-set.
- Use the atomic accept pattern for donations (`findOneAndUpdate` with status guard).
- Strip sensitive fields (password hashes, tokens, `stripeSessionId`) from responses.

## Git rules

- Commit every meaningful change with conventional messages (`feat(auth): ...`, `docs: ...`) — plan in `docs/GIT_COMMIT_PLAN.md`.
- Never commit `.env`, keys, or secrets; never touch the Git remote; never commit from the client repo here.
- Do not squash; do not create padding commits.

## Commands

```bash
npm run dev    # nodemon — only when the user explicitly asks
npm start      # node server.js
npm test       # node --test (T-Auth + rate-limit suites)
```

Avoid: repeated builds, re-reading whole files, installing packages without checking `package.json`, running dev server unprompted, generating sample data.

## Phase discipline

- Phase 1 inspect → Phase 2 docs (done, awaiting approval) → Phase 3 foundation → Phase 4 modules → Phase 5 verification → Phase 6 frontend handoff, then **stop**.
- Do not modify application code during documentation phases.
- Update the relevant `docs/*.md` when an API becomes stable; log unresolved decisions in `docs/OPEN_QUESTIONS.md`.
- Never claim completion without verification; report tests that were not run.
