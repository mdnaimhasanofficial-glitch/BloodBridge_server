# BloodBridge Server — Documentation Index

Backend documentation for the BloodBridge Blood Donation Application (Programming Hero Assignment 10, CAT_0002).

## Documents

| Document | Purpose |
|---|---|
| [PROJECT_OVERVIEW.md](./PROJECT_OVERVIEW.md) | Purpose, scope, roles, tech stack, repository boundaries |
| [REQUIREMENTS_TRACEABILITY.md](./REQUIREMENTS_TRACEABILITY.md) | Every assignment requirement mapped to module/endpoint/frontend/test |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Backend structure, request lifecycle, middleware flow |
| [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) | Collections, fields, enums, indexes |
| [API_ENDPOINTS.md](./API_ENDPOINTS.md) | Full endpoint reference |
| [API_RESPONSE_FORMAT.md](./API_RESPONSE_FORMAT.md) | Success/failure response contract |
| [AUTHENTICATION_FLOW.md](./AUTHENTICATION_FLOW.md) | Better Auth, MongoDB adapter, JWT, Express middleware |
| [ROLE_PERMISSION_MATRIX.md](./ROLE_PERMISSION_MATRIX.md) | Endpoint-level permissions per role |
| [BUSINESS_LOGIC.md](./BUSINESS_LOGIC.md) | Business rules incl. donation status transitions |
| [SECURITY.md](./SECURITY.md) | Security controls and rationale |
| [PAYMENT_STRIPE.md](./PAYMENT_STRIPE.md) | Funding workflow, webhook, Bangladesh limitation |
| [ERROR_HANDLING.md](./ERROR_HANDLING.md) | HTTP status codes and error structure |
| [VALIDATION.md](./VALIDATION.md) | Input validation rules per module |
| [ENVIRONMENT_VARIABLES.md](./ENVIRONMENT_VARIABLES.md) | All env vars (no real secrets) |
| [PRODUCTION_ENV_VARIABLES.md](./PRODUCTION_ENV_VARIABLES.md) | Production env checklist (secret/required status per variable) |
| [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md) | Step-by-step production deployment guide (Render + Vercel + Atlas) |
| [TESTING.md](./TESTING.md) | Test strategy and coverage targets |
| [DEPLOYMENT.md](./DEPLOYMENT.md) | Production deployment and verification |
| [GIT_COMMIT_PLAN.md](./GIT_COMMIT_PLAN.md) | ≥12 server commits mapped to milestones |
| [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) | Ordered build steps with dependencies |
| [OPEN_QUESTIONS.md](./OPEN_QUESTIONS.md) | Unresolved decisions, conflicts, blockers |

## Source documents (verbatim / primary references)

| Document | Purpose |
|---|---|
| [source/ASSIGNMENT_10.md](./source/ASSIGNMENT_10.md) | Assignment 10 original requirements — primary source of truth |
| [source/STITCH_FIGMA_DESIGN_REFERENCE.md](./source/STITCH_FIGMA_DESIGN_REFERENCE.md) | Design handoff: 17 screens, coverage matrix, gaps (from Stitch export) |
| [source/STITCH_DESIGN_SYSTEM.md](./source/STITCH_DESIGN_SYSTEM.md) | Canonical design tokens (colors, type, spacing, shapes, motion) |

## Canonical conventions (used by every document)

- **API base:** `/api/v1` (custom endpoints), `/api/auth` (Better Auth handler)
- **Roles:** `donor` (default) · `admin` · `volunteer`
- **User status:** `active` (default) · `blocked`
- **Donation status:** `pending` (default) → `inprogress` → `done` | `canceled`
- **Blood groups:** A+, A-, B+, B-, AB+, AB-, O+, O-
- **Response shape:** see [API_RESPONSE_FORMAT.md](./API_RESPONSE_FORMAT.md)
