# Requirements Traceability

Every requirement from [source/ASSIGNMENT_10.md](./source/ASSIGNMENT_10.md) mapped to its implementation. No requirement silently disappears.

## Grading checklist (100% marks)

| # | Requirement | Where implemented | Status |
|---|---|---|---|
| G1 | ≥12 meaningful server commits | [GIT_COMMIT_PLAN.md](./GIT_COMMIT_PLAN.md) | Planned — in progress |
| G2 | ≥20 meaningful client commits | Client repo (Phase 6 handoff) | Frontend phase |
| G3 | README: name, purpose, live URL, key features, npm packages | Root `README.md` | ✅ created (live URL pending deploy) |
| G4 | Frontend keys via env vars | [ENVIRONMENT_VARIABLES.md](./ENVIRONMENT_VARIABLES.md) `NEXT_PUBLIC_*` | Documented |
| G5 | MongoDB credentials via env var | `MONGO_URI` (used by `src/config/db.js`) | ✅ already in use |
| G6 | Recruiter-grade design, alignment, contrast | Frontend phase (Stitch/design refs) | Frontend phase |
| G7 | Not similar to module/assignment examples | Original design, unique theme (frontend) | Frontend phase |
| G8 | Production: no CORS/404/504 errors | [DEPLOYMENT.md](./DEPLOYMENT.md) | Documented |
| G9 | No errors on reload of any route | Client: Next.js routing + session restore | Frontend phase |
| G10 | Logged-in user not redirected to login on private-route reload | `authClient.getSession()` on load ([AUTHENTICATION_FLOW.md](./AUTHENTICATION_FLOW.md)) | Documented |

## Roles & permissions (§2)

| Requirement | Backend | API | Frontend | Test |
|---|---|---|---|---|
| Admin/Donor/Volunteer roles, role-based access | `role` field, `authorize()` | all role-gated endpoints | role-based nav/panels | T-Auth-2 |
| Default role donor/user | `databaseHooks` default `donor` | sign-up | — | T-Auth-1 |
| Admin made by database edit | no admin-creation API | — | — | T-Auth-4 |
| Admin: user mgmt, requests, content | users/donations/contact modules | see matrix | admin dashboard | T-User-1..3 |

## Authentication (§3)

| Requirement | Backend | API | Frontend | Test |
|---|---|---|---|---|
| Registration page, default donor role | Better Auth sign-up + hooks | `POST /api/auth/sign-up/email` | `/register` | T-Auth-1 |
| Fields: email, name, avatar, blood group, district, upazila, password, confirm | sign-up schema ([VALIDATION.md](./VALIDATION.md)) | sign-up body | form + ImageBB upload | T-Auth-1 |
| No email verification / no reset | Better Auth config (disabled) | — | — | — |
| No social login | not configured | — | — | — |
| Default status active; blocked by admin | `status` default + admin API | `PATCH /users/:id/status` | block button | T-User-2 |
| District/upazila data from bangladesh-geocode | strings stored | — | dataset import (frontend) | — |
| Login page + navigation both ways | Better Auth sign-in | `POST /api/auth/sign-in/email` | `/login` ↔ `/register` | T-Auth-1 |

## Dashboard (§4)

| Requirement | Backend | API | Frontend | Test |
|---|---|---|---|---|
| Sidebar, responsive dashboard layout | — | — | dashboard layout | Frontend |
| Profile page view + edit/save toggle, email not editable | `PATCH /users/profile` strips email | `GET /auth/me`, `PATCH /users/profile` | `/dashboard/profile` | T-User-4 |
| Donor home: welcome + max 3 recent own requests, hidden if none | — | `GET /donations/mine?limit=3` | `/dashboard` | T-Don-6 |
| Table columns incl. donor info when inprogress | response fields | `GET /donations/mine` | table | T-Don-6 |
| Done/cancel only when inprogress | transition guard | `PATCH /donations/:id/status` | conditional buttons | T-Don-3 |
| Edit → update page; delete → confirmation modal; view → details | ownership rules | `PATCH/DELETE /donations/:id`, `GET /donations/:id` | pages + modal | T-Don-4,5 |
| "View my all request" button | — | — | link to `/dashboard/my-donation-requests` | Frontend |
| My requests: pagination + status filter | query support | `GET /donations/mine?page&limit&status` | table UI | T-Don-7 |
| Create request form fields, status forced pending | create service forces `pending` | `POST /donations` | `/dashboard/create-donation-request` | T-Don-1 |
| Blocked user cannot create | `authenticate` 403 | `POST /donations` | — | T-Don-2 |
| Admin home: welcome + 3 stat cards | stats service | `GET /dashboard/stats` | `/dashboard` | T-Dash-1 |
| All users: table, status filter, pagination, block/unblock, make volunteer/admin | admin services | `GET /users`, `PATCH /users/:id/status`, `PATCH /users/:id/role` | `/dashboard/all-users` | T-User-1..3 |
| Admin all requests: like donor's own but for everyone | `GET /donations/all` | same | `/dashboard/all-blood-donation-request` | T-Don-8 |
| Volunteer home = admin home | shared stats | `GET /dashboard/stats` | `/dashboard` | T-Dash-1 |
| Volunteer: view all + filter; update status only | role gate: no edit/delete for non-owners | `GET /donations/all`, `PATCH /donations/:id/status` | restricted buttons | T-Don-9, T-Auth-3 |

## Public pages (§5–§7)

| Requirement | Backend | API | Frontend | Test |
|---|---|---|---|---|
| Home: navbar states, banner buttons, featured, contact form, footer | contact API | `POST /contact` | `/` | T-Contact-1 |
| Public requests: pending only + fields + view | `status: "pending"` filter | `GET /donations/public` | `/donation-requests` | T-Don-10 |
| Details page private → login redirect | JWT required | `GET /donations/:id` | route guard | T-Auth-5 |
| Donate modal (read-only donor fields) → pending→inprogress | atomic accept | `POST /donations/:id/accept` | modal | T-Don-2 |

## Funding (§8)

| Requirement | Backend | API | Frontend | Test |
|---|---|---|---|---|
| Funding table: name, amount, date | funds list | `GET /funding` | `/funding` | T-Pay-3 |
| Give fund button → payment (Stripe/SSLCommerz) | Stripe checkout session | `POST /funding/create-session` | redirect | T-Pay-1 |
| Total funds on admin/volunteer dashboard | succeeded-sum | `GET /dashboard/stats` | stat card | T-Pay-4 |
| Server-side verification + webhook | [PAYMENT_STRIPE.md](./PAYMENT_STRIPE.md) | `POST /funding/webhook` | — | T-Pay-2 |

## Challenges (§9–§11)

| Requirement | Backend | API | Frontend | Test |
|---|---|---|---|---|
| Search page: blood group/district/upazila, empty default | donor search excludes blocked/admin, no emails | `GET /users/search` | `/search` | T-Search-1 |
| JWT verification for private APIs | `authenticate` middleware | all protected | Bearer header | T-Auth-2 |
| AI chatbot: donation knowledge + medical disclaimer | system prompt + disclaimer | `POST /chatbot` | widget | T-Chat-1 |

## Optional tasks (not committed — recorded for later)

Animations (framer-motion/AOS), search-results PDF export, daily/weekly/monthly donation charts. No backend dependency required except possibly none — charts can derive from existing list endpoints.

## Deployment & README

See [DEPLOYMENT.md](./DEPLOYMENT.md) (G8–G10) and root `README.md` (G3).
