# Validation

Tool: **zod** schemas, enforced by one shared middleware:

```js
router.post("/donations", authenticate, validate(createDonationSchema), createController);
```

`validate(schema)` parses `req.body`; on failure → 400 with `errors: [{ path, message }]`. Schemas live in `<module>.validation.js` (only for modules with body input).

## Shared enums

```js
bloodGroup: ["A+","A-","B+","B-","AB+","AB-","O+","O-"]
role:       ["donor","admin","volunteer"]      // NEVER accepted from any request body
userStatus: ["active","blocked"]               // admin-only, body-validated but role-gated
donationStatus: ["pending","inprogress","done","canceled"]  // only "done"|"canceled" accepted via status endpoint
```

## Per module

### Auth (Better Auth `/api/auth/*`)

Better Auth validates `email`, `password` (min length per Better Auth config), `name`. Extra sign-up fields validated by our zod schema before forwarding/accepting: `bloodGroup` (enum), `district` (string, 1–100), `upazila` (string, 1–100), `image` (URL string, optional). `role`/`status`/`emailVerified` are rejected (`input: false`). `confirm_password` never reaches the server (frontend match).

### Users

| Schema | Fields |
|---|---|
| `updateProfileSchema` | `name?` (2–100), `image?` (URL), `bloodGroup?` (enum), `district?` (1–100), `upazila?` (1–100). **Strip: email, role, status.** |
| `updateUserStatusSchema` | `status: ["active","blocked"]` (required) |
| `updateUserRoleSchema` | `role: ["volunteer","admin"]` (required) — donor→volunteer, donor/volunteer→admin |
| `searchQuerySchema` | `bloodGroup?` enum, `district?` string (1-100), `upazila?` string (1-100). All optional; no filters returns an empty list, never a full dump. Unknown keys stripped; invalid/empty/overlong values return 400. |
| `listUsersQuerySchema` | `page?` int ≥1 default 1, `limit?` int 1–50 default 10, `status?` enum optional |

### Donations

| Schema | Fields |
|---|---|
| `createDonationSchema` | `recipientName` (2–100, req), `recipientDistrict` (req), `recipientUpazila` (req), `hospitalName` (2–150, req), `fullAddress` (3–200, req), `bloodGroup` (enum, req), `donationDate` (`YYYY-MM-DD`, valid calendar date, req), `donationTime` (`HH:mm`, req), `requestMessage` (10–1000, req). **Strip: status, donorId, requesterId/Name/Email** (server-set). |
| `updateDonationSchema` | Same fields, all optional; same stripping; status unchanged. |
| `donationStatusSchema` | `status: ["done","canceled"]` (req) — `pending`/`inprogress` not accepted here (inprogress comes from accept). |
| `listDonationsQuerySchema` | `page?`, `limit?` (1–50, default 10), `status?` (full enum, optional) |
| `publicDonationQuerySchema` | `bloodGroup?` enum, `district?` string (GET `/donations/public`; invalid values → 400) |

### Funding

| Schema | Fields |
|---|---|
| `createSessionSchema` | `amount` (number, finite, ≥ 0.50, ≤ 100000, rounded to cents) |
| `listFundingQuerySchema` | `page` (integer ≥ 1, default 1), `limit` (integer 1–50, default 10) |

### Contact

| Schema | Fields |
|---|---|
| `contactSchema` | `name` (2–100), `email` (valid), `message` (5–1000) |

### Chatbot

| Schema | Fields |
|---|---|
| `chatbotSchema` | `message` (1–500, non-empty after trim) |

## Rules

- Validation happens **before** business logic; services may still re-check invariants (e.g. status transitions).
- Query params are coerced to numbers and bounded — no unbounded `limit`.
- Whitelisting: schemas define exactly what may enter; unknown keys are stripped (`zod` default behavior with these schemas).
