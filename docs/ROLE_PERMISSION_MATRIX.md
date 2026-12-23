# Role Permission Matrix

Endpoint-level permissions. Enforced **only** by the backend (`authenticate` + `authorize` + ownership/status checks). The frontend uses this matrix purely to show/hide UI.

| Endpoint | Public visitor | Donor (active) | Volunteer (active) | Admin | Blocked user |
|---|:--:|:--:|:--:|:--:|:--:|
| `POST /api/auth/sign-up/email` | ✅ | — | — | — | — |
| `POST /api/auth/sign-in/email` | ✅ | ✅ | ✅ | ✅ | ❌ login blocked¹ |
| `GET /api/auth/get-session` | ✅ | ✅ | ✅ | ✅ | ✅² |
| `POST /api/auth/jwt` | ❌ | ✅ | ✅ | ✅ | ❌³ |
| `GET /api/v1/health` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `GET /api/v1/auth/me` | ❌ | ✅ | ✅ | ✅ | ✅⁴ |
| `PATCH /api/v1/users/profile` (own) | ❌ | ✅ | ✅ | ✅ | ❌ |
| `GET /api/v1/users/search` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `GET /api/v1/users` (all users) | ❌ | ❌ | ❌ | ✅ | ❌ |
| `PATCH /api/v1/users/:id/status` | ❌ | ❌ | ❌ | ✅ | ❌ |
| `PATCH /api/v1/users/:id/role` | ❌ | ❌ | ❌ | ✅ | ❌ |
| `GET /api/v1/donations/public` (pending) | ✅ | ✅ | ✅ | ✅ | ✅ |
| `GET /api/v1/donations/:id` (details) | ❌ | ✅ | ✅ | ✅ | ❌ |
| `POST /api/v1/donations` | ❌ | ✅ | ✅⁵ | ✅ | ❌ |
| `GET /api/v1/donations/mine` | ❌ | ✅ | ✅ | ✅ | ❌ |
| `GET /api/v1/donations/all` | ❌ | ❌ | ✅ | ✅ | ❌ |
| `PATCH /api/v1/donations/:id` (edit) | ❌ | owner only | owner only | ✅ all | ❌ |
| `DELETE /api/v1/donations/:id` | ❌ | owner only | owner only | ✅ all | ❌ |
| `POST /api/v1/donations/:id/accept` | ❌ | ✅ (not requester) | ✅ (not requester) | ✅ (not requester) | ❌ |
| `PATCH /api/v1/donations/:id/status` (`done`/`canceled`) | ❌ | assigned donor only | ✅ all | ✅ all | ❌ |
| `GET /api/v1/funding` | ❌ | ✅ | ✅ | ✅ | ❌ |
| `POST /api/v1/funding/create-session` | ❌ | ✅ | ✅ | ✅ | ❌ |
| `POST /api/v1/funding/confirm` (own session) | ❌ | ✅ | ✅ | ✅ | ❌ |
| `POST /api/v1/funding/webhook` | Stripe signature only | — | — | — | — |
| `GET /api/v1/stats/public` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `GET /api/v1/dashboard/stats` | ❌ | ❌ | ✅ | ✅ | ❌ |
| `POST /api/v1/contact` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `GET /api/v1/contact` | ❌ | ❌ | ❌ | ✅ | ❌ |
| `POST /api/v1/chatbot` | ✅ | ✅ | ✅ | ✅ | ✅ |

¹ Better Auth sign-in succeeds structurally, but all protected APIs return 403 and the dashboard hides itself.
² Session exists; APIs still reject blocked users where relevant.
³ `authenticate` rejects blocked users before token issuance matters.
⁴ `/auth/me` returns the profile including `status: "blocked"` so the frontend can react.
⁵ Volunteer create is per assignment §2.1 ("Volunteer: can create and manage donation requests"); their restriction in §4.3 applies to the **All Blood Donation Request page** (view + status update only). Conflict details: [OPEN_QUESTIONS.md](./OPEN_QUESTIONS.md) Q2.

## Role rules

- Default role on registration: **donor**. Default status: **active**.
- Only an **admin** can change roles and block/unblock users. Admins are created by editing the database (assignment rule) — there is no API that creates an admin.
- `authorize()` never trusts role values sent by the client; role comes from `req.user` loaded from the DB.
