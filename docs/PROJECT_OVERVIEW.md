# Project Overview

## Purpose

BloodBridge is a blood donation platform that connects blood donors with people in need. Users register as donors, create and respond to donation requests, and admins/volunteers manage the platform. Users can also fund the organization via Stripe.

Source of requirements: **Programming Hero Assignment 10 — Blood Donation Application (CAT_0002)**.

## Scope

- User registration and login (email/password, no social login, no email verification, no password reset — per assignment)
- Donation request lifecycle (create → accept → done/canceled) with role-based control
- Public pages: home, pending donation requests, donor search
- Private dashboards: donor, admin, volunteer (sidebar layout, responsive)
- User management (admin): block/unblock, make volunteer/admin
- Funding via Stripe (test mode — see [PAYMENT_STRIPE.md](./PAYMENT_STRIPE.md))
- Contact form, AI blood donation chatbot
- Out of scope: social login, email verification, password reset, content CMS beyond contact messages

## User Roles

| Role | Summary |
|---|---|
| `admin` | Full access: user management, all donation requests, stats, contact messages. Created by editing the database directly (assignment rule). |
| `donor` (default) | Register, create own donation requests, accept pending requests, manage own profile. |
| `volunteer` | Per §2.1: can create and manage donation requests. Per §4.3: on the All Requests page only view-all + update-status. Conflict recorded in [OPEN_QUESTIONS.md](./OPEN_QUESTIONS.md). |

Every user has status `active` by default; admins can set `blocked`. Blocked users cannot create donation requests or use protected write APIs.

## Technology Stack

**Backend:** Node.js, Express 5, MongoDB, Mongoose, JavaScript (ES Modules), modular pattern (`src/modules/<name>/`), Better Auth + MongoDB Adapter, JWT verification, Stripe.

**Frontend (separate repo):** Next.js App Router, JavaScript, Tailwind CSS, Shadcn/UI, Better Auth client, React Hook Form + Zod.

## Repository Boundaries

| Repo | Path | Remote |
|---|---|---|
| Backend (this repo) | `BloodBridge_Server` | `https://github.com/mdnaimhasanofficial-glitch/BloodBridge_server.git` |
| Frontend (separate) | `BloodBridge_Client` (empty, not yet initialized) | TBD |

Two completely separate Git repositories. No monorepo. No shared commits. Secrets (`.env`) are gitignored and never pushed. Frontend receives only public keys via `NEXT_PUBLIC_*` env vars.
