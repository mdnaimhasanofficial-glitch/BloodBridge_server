/**
 * Zod body validation (VALIDATION.md, API_RESPONSE_FORMAT.md):
 *   invalid → 400 { success:false, message:"Invalid request data",
 *                   errors:[{ path, message }] } via the global error handler.
 *   valid   → req.body is REPLACED with the parsed body, so keys the schema
 *             does not declare (email, role, status, id …) are stripped and
 *             can never reach a service.
 */

// One place builds the 400 payload: safe message + per-field `errors`
// (the global error handler passes them through when name is ZodError).
const toValidationError = (zodError) => {
  const error = new Error("Invalid request data");
  error.statusCode = 400;
  error.name = "ZodError";
  error.errors = zodError.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
  return error;
};

export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body ?? {});

  if (!result.success) {
    return next(toValidationError(result.error));
  }

  req.body = result.data;
  next();
};

/** Same contract for query strings (page/limit/status arrive as text). */
export const validateQuery = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.query ?? {});

  if (!result.success) {
    return next(toValidationError(result.error));
  }

  // Express 5 defines req.query as a getter, so a plain assignment would
  // throw in strict mode — shadow it with an own data property instead.
  Object.defineProperty(req, "query", {
    value: result.data,
    writable: true,
    configurable: true,
    enumerable: true,
  });
  next();
};
