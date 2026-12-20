# Database Schema

MongoDB collections in one database (connection via `MONGO_URI`). Collections `user`, `session`, `account`, `verification` are managed by the **Better Auth MongoDB adapter**; `donationrequests`, `funds`, `contacts` are Mongoose models.

## 1. `user` (Better Auth core + profile fields)

Mongoose model registered as `mongoose.model("User", userSchema, "user")` — **third argument forces the collection name `user`** (Mongoose would otherwise pluralize to `users` and create a duplicate collection).

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| `_id` | ObjectId | yes | generated | Better Auth user id; referenced by other collections |
| `name` | String | yes | — | trimmed |
| `email` | String | yes | — | unique, lowercase, trimmed |
| `emailVerified` | Boolean | no | `false` | Better Auth core; verification is intentionally NOT enabled |
| `image` | String | no | `null` | Avatar URL (uploaded client-side to ImageBB) |
| `bloodGroup` | String | yes | — | enum: `A+ A- B+ B- AB+ AB- O+ O-` |
| `district` | String | yes | — | free string from bangladesh-geocode dataset |
| `upazila` | String | yes | — | free string from bangladesh-geocode dataset |
| `role` | String | no | `donor` | enum: `donor` \| `admin` \| `volunteer`. **`input: false`** — never accepted from sign-up/requests |
| `status` | String | no | `active` | enum: `active` \| `blocked`. **`input: false`** — admin-only changes |
| `createdAt` / `updatedAt` | Date | no | now | Better Auth core |

**Indexes:** unique index on `email` (adapter); `{ bloodGroup: 1, district: 1, upazila: 1, status: 1 }` for donor search; `{ status: 1, role: 1, district: 1 }` and `{ status: 1, role: 1, upazila: 1 }` for location-only search; `{ role: 1 }` for stats.

> Defaults for `role`/`status` are applied in Better Auth `databaseHooks.user.create.before` because the adapter inserts documents with the native driver (Mongoose schema defaults do not run).

## 2. `session`, `account`, `verification` (Better Auth managed)

Managed entirely by the adapter — **no custom models, no duplicate session system.**

- `session`: Better Auth session records (cookie sessions for the frontend `authClient`).
- `account`: provider credentials (email/password credential record; password hash stored here by Better Auth — never exposed).
- `verification`: Better Auth tokens (unused features stay dormant).

Do not read/write these collections directly in application code.

## 3. `donationrequests`

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| `_id` | ObjectId | yes | generated | |
| `requesterId` | ObjectId → `user` | yes | — | who created the request |
| `requesterName` | String | yes | — | denormalized at creation (display only) |
| `requesterEmail` | String | yes | — | denormalized at creation |
| `recipientName` | String | yes | — | |
| `recipientDistrict` | String | yes | — | |
| `recipientUpazila` | String | yes | — | |
| `hospitalName` | String | yes | — | |
| `fullAddress` | String | yes | — | full address line |
| `bloodGroup` | String | yes | — | enum of 8 blood groups |
| `donationDate` | String (`YYYY-MM-DD`) | yes | — | date input |
| `donationTime` | String (`HH:mm`) | yes | — | time input |
| `requestMessage` | String | yes | — | why blood is needed |
| `status` | String | enum `pending` \| `inprogress` \| `done` \| `canceled` | `pending` | set only by backend rules |
| `donorId` | ObjectId → `user` | no | `null` | set atomically on accept |
| `donorName` | String | no | `null` | denormalized when accepted |
| `donorEmail` | String | no | `null` | denormalized when accepted |
| `createdAt` / `updatedAt` | Date | no | now | Mongoose `timestamps` |

**Indexes:** `{ status: 1, createdAt: -1 }` (public pending list), `{ requesterId: 1, createdAt: -1 }` (my requests), `{ donorId: 1 }`.

Status is **never** accepted from client input on create — backend forces `pending`.

## 4. `funds`

| Field | Type | Required | Default | Notes |
|---|---|---|---|---|
| `_id` | ObjectId | yes | generated | |
| `userId` | ObjectId → `user` | yes | — | who initiated the funding |
| `name` | String | yes | — | denormalized funder name (shown in table) |
| `amount` | Number | yes | — | in USD, minimum 0.50, rounded to cents |
| `currency` | String | no | `usd` | |
| `status` | String | enum `pending` \| `succeeded` \| `failed` \| `canceled` | `pending` | changed only by server webhook; transitions guarded on `pending` |
| `stripeSessionId` | String | yes | — | Checkout Session id; **unique index** → duplicate webhook protection |
| `paidAt` | Date | no | `null` | set only when `succeeded` |
| `createdAt` / `updatedAt` | Date | no | now | Mongoose `timestamps` |

**Indexes:** unique `{ stripeSessionId: 1 }`, `{ status: 1 }`, `{ createdAt: -1 }` (funding table ordering).

## 5. `contacts`

| Field | Type | Required | Notes |
|---|---|---|---|
| `_id` | ObjectId | yes | |
| `name` | String | yes | |
| `email` | String | yes | |
| `message` | String | yes | |
| `createdAt` | Date | yes | Mongoose `timestamps` |

**Indexes:** `{ createdAt: -1 }`.

## Design decisions

- **No duplicate user collection** — one `user` collection shared by Better Auth and Mongoose.
- **Denormalized requester/donor/funder names** on requests and funds: keeps public/list queries single-collection and cheap; names are display snapshots (profile edits do not rewrite history).
- District/upazila are plain strings; the dataset lives in the frontend (bangladesh-geocode) — no locations collection needed.
