# Git Commit Plan (Server — minimum 12 meaningful commits)

Progressive commits after meaningful milestones. No squashing, no fake commits, no secrets.

| # | Commit message (planned) | Milestone | Status |
|---|---|---|---|
| 1 | `first commit` | Repo initialization | ✅ done |
| 2 | `Database connection successfully!` | Server boot + MongoDB connection | ✅ done |
| 3 | `feat(auth): add initial register and login endpoints (WIP)` | First custom auth attempt (superseded by Better Auth decision) | ✅ done |
| 4 | `docs: add project overview, architecture, and database schema` | Phase 2 core docs | ✅ done |
| 5 | `docs: add API contracts, auth flow, role matrix, and business logic` | Phase 2 API/business docs | ✅ done |
| 6 | `docs: add Assignment 10 original requirements as primary source` | Source-of-truth archive | ✅ done |
| 7 | `docs: add security, Stripe payment, error, validation, and env var documentation` | Phase 2 security/payment docs | ✅ done |
| 8 | `docs: add testing, deployment, and implementation plans` | Phase 2 planning docs | ✅ done (`92a9cbb`) |
| 9 | `docs: add root README and AGENTS guide` | Repo-level docs | ✅ done (`813a1c5`) |
| 10 | `chore: replace custom auth with Better Auth + MongoDB adapter` | Phase 3: foundation (Better Auth instance, DB wiring, remove bcrypt/custom session) | ✅ done |
| 11 | `feat(auth): add JWT issuance, verification, and /me endpoint` | Phase 3: `authenticate` + error middleware + `POST /api/auth/jwt` + `GET /api/v1/auth/me` (`authorize` moves to row 12, users module) | ✅ done (split into 2 genuine commits: `26a10ba` + `81ebf53` — milestone needed the plugin endpoint and middleware split) |
| 12 | `feat(users): add profile, donor search, and admin user management APIs` | Phase 4 module | profile part ✅ done (`35b4ffc` + `6c74b89` — `PATCH /users/profile` + tests); donor search and admin list/status/role still planned |
| 13 | `feat(donations): add donation request APIs with atomic accept` | Phase 4 module | ✅ done (`3a6990a` + `a5c9f3a`) |
| 14 | `feat(funding): add Stripe checkout session and webhook handling` | Phase 4 module | planned |
| 15 | `feat(contact): add contact form API` | Phase 4 module | planned |
| 16 | `feat(chatbot): add AI blood donation chatbot API` | Phase 4 module | planned |
| 17 | `feat(dashboard): add admin statistics API` | Phase 4 module | planned |
| 18 | `test(auth): add role authorization and auth flow tests` | Phase 5 verification | ✅ done (`bb30d45` fix + `e2a61da` — T-Auth + rate-limit suites, 29 passing; the fix aligned Better Auth with mongoose's connected DB, exposed by the suite) |
| 19 | `test(donations): add status transition and atomic accept tests` | Phase 5 verification | ✅ done (`cb7b045` — 31 tests, incl. concurrent accepts) |
| 20 | `docs: update API docs and add frontend handoff` | Phase 6 handoff | planned |
| 21 | `test(dashboard): pin donor home API contract (auth/me + mine?limit=3)` | Phase 5 verification (donor dashboard) — no new endpoint is documented for the donor home, so the milestone is the contract suite | ✅ done (`fc06ab6` — 8 tests) |

Count: **21 planned** (≥12 required). If a milestone needs splitting (e.g. donations CRUD vs status transitions), additional genuine commits are added — never padding.
