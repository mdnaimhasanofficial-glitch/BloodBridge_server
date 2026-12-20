# Error Handling

## Standard error response

Every error from a custom `/api/v1` endpoint uses one shape (see [API_RESPONSE_FORMAT.md](./API_RESPONSE_FORMAT.md)):

```json
{
  "success": false,
  "message": "Human-readable, safe to display",
  "errors": [ { "path": "email", "message": "Invalid email" } ]
}
```

- `errors` only for zod validation failures; omitted otherwise.
- One global error middleware (`src/middleware/error.middleware.js`) is the only place that formats errors. Controllers forward with `next(error)`.

## How errors flow

```
service throws Error(message) with error.statusCode
  → controller catches → next(error)
  → error middleware:
      statusCode = error.statusCode || 500
      message    = (statusCode < 500 || error.expose) ? error.message : "Internal server error"
      (log full error server-side unless expose marks an expected safe 5xx)
      → res.status(statusCode).json({ success: false, message, errors? })
```

## Status code conventions

| Code | Meaning | Used for |
|---|---|---|
| 200 | OK | Successful GET/PATCH/DELETE |
| 201 | Created | Successful POST (registration, request creation) |
| 400 | Bad Request | Validation failure, missing fields, bad amount |
| 401 | Unauthorized | Missing/invalid/expired JWT, unknown user in token |
| 403 | Forbidden | Blocked account, wrong role, not owner, self-block prevention, requester accepting own request |
| 404 | Not Found | Resource id does not exist |
| 409 | Conflict | Request already accepted, invalid status transition |
| 422 | Unprocessable Entity | Duplicate email on Better Auth sign-up (`USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL`) — Better Auth's own format, not our envelope |
| 429 | Too Many Requests | Rate limiter |
| 500 | Internal Server Error | Unexpected failure (generic message, no internals leaked) |
| 503 | Service Unavailable | Chatbot unconfigured (`AI_API_KEY` missing) or provider failure — safe message explicitly marked `expose` |

## Rules

- Services never send responses — they throw.
- Never leak stack traces, MongoDB errors, or Stripe internals to clients.
- Better Auth endpoints return Better Auth's own error format; the frontend treats both formats (documented for handoff).
- Frontend maps: 401 → attempt token refresh then login redirect; 403 → "not allowed / blocked" message; 409 → specific conflict message; 429 → "try again later"; 500 → generic error state.
