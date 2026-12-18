/**
 * Role guard (AUTHENTICATION_FLOW.md):
 *   1. authenticate() must have run → req.user with role from DB
 *   2. role not in the allowed list → 403
 *
 * Usage: router.get("/users", authenticate, authorize("admin"), handler)
 * Roles are always re-derived from MongoDB in auth.middleware.js —
 * never from the token or the request body.
 */
const authorize =
  (...allowedRoles) =>
  (req, res, next) => {
    if (!req.user) {
      const error = new Error("Unauthorized");
      error.statusCode = 401;
      return next(error);
    }

    if (!allowedRoles.includes(req.user.role)) {
      const error = new Error("Forbidden");
      error.statusCode = 403;
      return next(error);
    }

    next();
  };

export default authorize;
