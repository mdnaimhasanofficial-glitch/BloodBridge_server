# BloodBridge — Blood Donation Application (Server)

## Purpose

BloodBridge is a blood donation platform connecting donors with people in need of blood. Users register as donors, create and respond to blood donation requests, search for donors, and fund the organization. Admins and volunteers manage users, requests, and platform statistics with role-based access control.

This repository is the **backend API server**. The frontend lives in a **separate repository** (`blood-donation-client`).

## Live URL

> ⏳ Deployment pending — backend will be deployed to Render; update this section after Phase 5.
>
> - API base: `https://<server-url>/api/v1`
> - Health check: `https://<server-url>/api/v1/health`

## Key Features

- **Authentication** — Better Auth (email/password) + MongoDB Adapter + JWT verification for protected APIs
- **Role-based access control** — Admin, Donor (default), Volunteer; blocked-account handling
- **Donation requests** — create (always `pending`), atomic accept by one donor (`pending → inprogress`), `done`/`canceled` transitions with strict guards, edit/delete with ownership checks
- **Public features** — pending request listing, donor search (blood group/district/upazila), contact form
- **Funding** — Stripe Checkout (test mode) with signature-verified webhook and idempotent payment status updates
- **AI chatbot** — blood donation Q&A with medical disclaimer
- **Dashboard statistics** — total users, total funding, total donation requests (admin/volunteer)
- **Security** — zod validation, rate limiting, CORS whitelist, no secrets in Git, consistent error responses

## Tech Stack

Node.js · Express 5 (ES Modules) · MongoDB · Mongoose · Better Auth + MongoDB Adapter · JWT · Stripe · Zod · Express Rate Limit

## NPM Packages

**Dependencies:** `express`, `mongoose`, `cors`, `dotenv`, `jsonwebtoken`, `better-auth`, `@better-auth/mongodb-adapter`, `stripe`, `zod`, `express-rate-limit`
**Dev:** `nodemon` (+ `supertest` for tests in Phase 5)

> `bcryptjs` and the custom session model from the initial WIP were removed when auth moved to Better Auth.

## Getting Started

```bash
git clone https://github.com/mdnaimhasanofficial-glitch/BloodBridge_server.git
cd BloodBridge_server
npm install
# create .env (see .env.example) with: PORT, MONGO_URI, BETTER_AUTH_SECRET, BETTER_AUTH_URL, CLIENT_URL, NODE_ENV
# optional: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, BLOODBRIDGE_GIMINI_API (+ optional GEMINI_AI_MODEL), or legacy AI_API_KEY (+ optional AI_MODEL)
# optional contact email: SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, CONTACT_EMAIL_TO (default mdnaimhasan.official@gmail.com)
npm run dev
```

Production deployment: see [`docs/DEPLOYMENT_GUIDE.md`](./docs/DEPLOYMENT_GUIDE.md)
and [`docs/PRODUCTION_ENV_VARIABLES.md`](./docs/PRODUCTION_ENV_VARIABLES.md). A
Render Blueprint is provided in `render.yaml`; `docs/ENVIRONMENT_VARIABLES.md`
remains the full variable reference.

## Documentation

Full technical documentation lives in [`docs/`](./docs/README.md) — architecture, database schema, API endpoints, auth flow, role matrix, business rules, security, payment workflow, testing, deployment, and the original [Assignment 10 requirements](./docs/source/ASSIGNMENT_10.md).

## Repository Rules

- Two separate Git repositories (server / client) — never combined.
- `.env` and secrets are never committed.
- Minimum 12 meaningful server commits (see [`docs/GIT_COMMIT_PLAN.md`](./docs/GIT_COMMIT_PLAN.md)).
