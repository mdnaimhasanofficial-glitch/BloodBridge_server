/**
 * Global error handler — the single place that formats error responses
 * (ERROR_HANDLING.md, API_RESPONSE_FORMAT.md):
 *   success: false, message, errors? (errors only for Zod validation)
 *
 * Services attach `statusCode` to thrown Errors and controllers forward with
 * next(error). Unexpected failures (no statusCode) are logged server-side and
 * answered with a generic 500 — never with stack traces or DB internals.
 */
export const errorHandler = (err, req, res, next) => {
  // If headers are already sent, delegate to Express.
  if (res.headersSent) {
    return next(err);
  }

  const statusCode = Number.isInteger(err.statusCode) ? err.statusCode : 500;

  if (statusCode >= 500) {
    console.error(`[${statusCode}] ${req.method} ${req.originalUrl}`, err);
  }

  const body = {
    success: false,
    message:
      statusCode < 500 && err.message
        ? err.message
        : "Internal server error",
  };

  // Zod validation failures carry a formatted `errors` array.
  if (err.name === "ZodError" && Array.isArray(err.errors)) {
    body.errors = err.errors;
  }

  res.status(statusCode).json(body);
};

/** Unknown /api/v1 route → standard JSON 404 (API_ENDPOINTS.md). */
export const notFound = (req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
};
