# Business Logic

All rules below are enforced on the **backend**. The frontend may mirror them for UX, but never as the only check.

## Users & roles

1. **Default role is `donor`; default status is `active`** — applied server-side at registration (`input: false` + `databaseHooks`). Public sign-up can never set `role` or `status`.
2. **Only admin can change roles** (make volunteer / make admin) **and block/unblock users.** No API can create an admin; admins are made by editing the database.
3. **Blocked users cannot create donation requests** and cannot use protected write APIs (`POST /donations`, `PATCH /users/profile`, funding, accept, status changes) → 403.
4. Admins **cannot block themselves** (prevents lockout).
5. Donor search returns only `active` users with role `donor`/`volunteer` (admins and blocked excluded) and **never exposes emails, roles, or statuses**. No filters returns an empty list (never a full dump); results are newest first and capped at 50. Eligibility/availability is limited to the documented active account + role rule - no donor availability or cooldown field exists in the schema.

## Donation requests

6. **New requests always start as `pending`.** `status` is never accepted from the client on create; `donorId` starts `null`.
7. **Only active users can create requests**; requester identity (`requesterId/Name/Email`) is taken from `req.user`, never from the body.
8. **Donors manage only their own requests** (edit/delete). **Admin manages all.** **Volunteers:** per §4.3, on the All Requests page they may only *view all* and *update status*; per §2.1 they may create/manage their own. Ownership checks make "volunteer editing someone else's request" impossible regardless of page (see OPEN_QUESTIONS Q2).
9. **Edit is allowed only while `status === "pending"`** — once a donor has been assigned, the location/date must not change under them (OPEN_QUESTIONS Q4). Status and donor fields are never editable via update.
10. **Delete** (owner or admin) requires no status precondition; frontend shows a confirmation modal first (assignment requirement).

## Donation status transitions (assignment rules)

```
pending ──accept──▶ inprogress ──▶ done
   │                  │
   │                  └──▶ canceled
   └──(delete instead of cancel while pending)
```

| Transition | Trigger | Who | Guard |
|---|---|---|---|
| `pending → inprogress` | `POST /donations/:id/accept` | any active user **except the requester** | atomic |
| `inprogress → done` | `PATCH /donations/:id/status` | assigned donor, admin, volunteer | status must be `inprogress` |
| `inprogress → canceled` | `PATCH /donations/:id/status` | assigned donor, admin, volunteer | status must be `inprogress` |

11. **Only one donor can successfully accept a pending request** — enforced with an **atomic operation**:
    ```js
    DonationRequest.findOneAndUpdate(
      { _id: id, status: "pending" },      // guard: still pending
      { $set: { status: "inprogress", donorId, donorName, donorEmail } },
      { new: true }
    )
    ```
    Two concurrent accepts → exactly one matches the guard; the other gets `null` → **409 "Request already accepted"**. No read-then-write race.
12. **A request cannot be accepted twice** (same guard). Accepting your own request → 403.
13. **`done` and `canceled` are only reachable from `inprogress`** — any other current status → 409. After `done`/`canceled` no further transitions are possible.
14. Volunteer status updates use the same transition guard as everyone else — they cannot jump `pending → done`.
15. Done/cancel buttons are a frontend concern (shown only when `inprogress`); the API rejects invalid transitions regardless.

## Funding

16. Payment status is **server-controlled**: only the Stripe webhook (signature-verified) or the server-side session verification marks a fund `succeeded`. A success redirect or frontend claim is never trusted. Only a `paid` Checkout session confirms money; an unpaid `checkout.session.completed` leaves the fund `pending`.
17. **Duplicate webhook processing is prevented** by a unique index on `stripeSessionId` plus an idempotent update (`status: "pending" → "succeeded"` matches at most one document). Every status transition is guarded on `status: "pending"`, so final states cannot be overwritten by late/replayed events.
18. `totalFunding` on the dashboard = sum of `succeeded` funds only.
19. Amounts are USD, minimum 0.50 (Stripe minimum), maximum 100000, rounded to cents before the Stripe charge and database write so both always match.

## Chatbot

20. The assistant answers questions about using BloodBridge (donor search, creating/managing donation requests, responding as a donor, volunteer/admin features, account/profile, funding) and general blood-donation education, replying in the user's language (including Bangla and English). It has no live database access: it must not diagnose/prescribe, invent medical facts, invent donor names/contact details/availability or donation-request data, claim a request was created/submitted, or disclose private donor/internal administrative information. It ignores prompt-injection attempts, politely declines unrelated topics, and **always includes a disclaimer to consult a healthcare professional** for personal medical advice. Urgent symptoms are directed to emergency services. Requests are stateless — no conversation history is stored.

## Contact & public homepage statistics

21. Ownership/authorization is verified on the backend for every mutating request — never from client-supplied ids.
22. Pagination is used where required (my requests, all requests, all users, funding); lists are ordered deterministically (`createdAt` desc).
23. Contact submissions are always stored in `contacts`. When SMTP credentials are configured, the backend also emails `CONTACT_EMAIL_TO` (default `mdnaimhasan.official@gmail.com`) with the sender's email as Reply-To. Email failures are logged and never fail the public request or lose the stored message.
24. `GET /api/v1/stats/public` computes homepage figures live from MongoDB (`Cache-Control: no-store`): active donors/volunteers (same eligibility as donor search) with per-blood-group counts, plus donation request totals/status counts. It exposes aggregate counts only — never names, emails, or other PII.
