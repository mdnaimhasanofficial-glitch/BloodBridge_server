/**
 * JSON 404 for unknown /api/v1 routes — the API never returns HTML error pages
 * (DEPLOYMENT.md: "Unknown API route → JSON 404").
 */
export const notFound = (req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
};

/**
 * The single place that formats every error (ERROR_HANDLING.md).
 * - errors thrown with `statusCode` keep their message (4xx messages are ours, safe)
 * - unexpected failures (5xx) get a generic message; details are logged server-side
 * - `errors` array is attached only by the zod validate middleware (400)
 * Express requires all four parameters to recognize this as an error handler.
 */
export const errorHandler = (error, req, res, next) => {
  const statusCode = typeof error.statusCode === "number" ? error.statusCode : 500;
  const message =
    statusCode < 500 && error.message ? error.message : "Internal server error";

  if (statusCode >= 500) {
    console.error(error);
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(Array.isArray(error.errors) && { errors: error.errors }),
  });
};
