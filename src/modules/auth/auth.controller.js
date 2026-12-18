import jwt from "jsonwebtoken";

import { getAuth } from "../../config/better-auth.js";
import * as authService from "./auth.service.js";

const createError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

/**
 * GET /api/v1/auth/me
 * Profile of the logged-in user (API_RESPONSE_FORMAT.md shape).
 * The id comes from the verified JWT (req.user) — never from the request body.
 * Blocked users are allowed here on purpose so the frontend can read
 * `status` and hide the dashboard (ROLE_PERMISSION_MATRIX footnote 4).
 */
export const meController = async (req, res, next) => {
  try {
    const user = await authService.getUserById(req.user.id);

    if (!user) {
      throw createError("User not found", 404);
    }

    res.status(200).json({
      success: true,
      message: "Profile fetched successfully",
      data: user,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/auth/jwt
 * Exchanges the Better Auth session cookie for the short-lived HS256 API token
 * used on every protected /api/v1 call (AUTHENTICATION_FLOW.md):
 *   - signed with BETTER_AUTH_SECRET (same secret as the session system)
 *   - payload contains ONLY the user id (sub) — no role, no status
 *   - TTL 1 hour
 * Requires a valid session — otherwise 401.
 */
export const issueJwtController = async (req, res, next) => {
  try {
    const session = await getAuth().api.getSession({
      headers: new Headers(req.headers),
    });

    if (!session?.user) {
      throw createError("Unauthorized", 401);
    }

    const token = jwt.sign({ sub: session.user.id }, process.env.BETTER_AUTH_SECRET, {
      algorithm: "HS256",
      expiresIn: "1h",
    });

    res.status(200).json({
      success: true,
      message: "Token issued successfully",
      data: { token },
    });
  } catch (error) {
    next(error);
  }
};
