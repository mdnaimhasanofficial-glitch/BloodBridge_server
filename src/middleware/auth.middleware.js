import jwt from "jsonwebtoken";
import mongoose from "mongoose";

import { User } from "../modules/auth/auth.model.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

/**
 * Bearer-token gate for /api/v1 protected routes (AUTHENTICATION_FLOW.md):
 *   1. Authorization: Bearer <token>        → missing → 401
 *   2. HS256 verify with BETTER_AUTH_SECRET → invalid/expired → 401
 *   3. Load the user fresh from MongoDB     → unknown id → 401
 *   4. status === "blocked"                 → 403 (unless allowBlocked)
 *   5. req.user from DB values — role/status are NEVER taken from the token
 */
const createAuthenticate =
  ({ allowBlocked = false } = {}) =>
  async (req, res, next) => {
    try {
      const header = req.headers.authorization;

      if (!header?.startsWith("Bearer ")) {
        throw createError("Unauthorized", 401);
      }

      const token = header.slice("Bearer ".length);

      let decoded;
      try {
        decoded = jwt.verify(token, process.env.BETTER_AUTH_SECRET, {
          algorithms: ["HS256"],
        });
      } catch {
        throw createError("Unauthorized", 401);
      }

      // A malformed `sub` would make findById throw a CastError (→ 500);
      // an unusable subject is exactly "unknown user in token" → 401.
      if (!mongoose.isValidObjectId(decoded.sub)) {
        throw createError("Unauthorized", 401);
      }

      const user = await User.findById(decoded.sub);

      if (!user) {
        throw createError("Unauthorized", 401);
      }

      if (user.status === "blocked" && !allowBlocked) {
        throw createError("Account blocked", 403);
      }

      req.user = {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
      };

      next();
    } catch (error) {
      next(error);
    }
  };

// Standard guard: any authenticated, non-blocked user.
export const authenticate = createAuthenticate();

// Exception for GET /api/v1/auth/me only: a blocked user must still be able to
// read their own profile (incl. status) so the frontend can react.
export const authenticateAllowBlocked = createAuthenticate({ allowBlocked: true });
