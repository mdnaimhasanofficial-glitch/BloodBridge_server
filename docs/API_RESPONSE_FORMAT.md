# API Response Format

One consistent structure for **all custom `/api/v1` endpoints**. (Better Auth `/api/auth/*` responses use Better Auth's native format — the frontend uses `authClient` for those.)

## Success

```json
{
  "success": true,
  "message": "Donation request created successfully",
  "data": { }
}
```

- `data` is the payload (object, array, or null when only a message is needed).
- `message` is a short human-readable confirmation.

### List responses (paginated)

```json
{
  "success": true,
  "message": "Requests fetched successfully",
  "data": {
    "items": [ ],
    "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 }
  }
}
```

### Non-paginated list (e.g. donor search, public requests)

```json
{
  "success": true,
  "message": "Donors fetched successfully",
  "data": { "items": [ ] }
}
```

## Failure

```json
{
  "success": false,
  "message": "You are not allowed to perform this action",
  "errors": [
    { "path": "email", "message": "Invalid email" }
  ]
}
```

- `errors` is **optional** — present only for validation failures (zod), otherwise omitted.
- `message` is safe for display; internal details are logged server-side only.

## Rules

- Controllers always use `res.status(<code>).json({ success, message, data })`.
- Errors are thrown in services and rendered only by the global error middleware.
- Never include: passwords/hashes, tokens, `stripeSessionId` secrets, other users' private data.
- HTTP status codes follow [ERROR_HANDLING.md](./ERROR_HANDLING.md).
