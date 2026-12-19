/**
 * Zod body validation (VALIDATION.md, API_RESPONSE_FORMAT.md):
 *   invalid → 400 { success:false, message:"Invalid request data",
 *                   errors:[{ path, message }] } via the global error handler.
 *   valid   → req.body is REPLACED with the parsed body, so keys the schema
 *             does not declare (email, role, status, id …) are stripped and
 *             can never reach a service.
 */
export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body ?? {});

  if (!result.success) {
    const error = new Error("Invalid request data");
    error.statusCode = 400;
    // The global error handler attaches `errors` when name is ZodError.
    error.name = "ZodError";
    error.errors = result.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    return next(error);
  }

  req.body = result.data;
  next();
};
