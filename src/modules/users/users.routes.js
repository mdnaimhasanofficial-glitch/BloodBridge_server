import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware.js";
import { validate } from "../../middleware/validate.js";
import { updateProfileSchema } from "./users.validation.js";
import { updateProfileController } from "./users.controller.js";

const router = Router();

/**
 * PATCH /api/v1/users/profile — own profile only (ROLE_PERMISSION_MATRIX):
 *   1. authenticate → 401 without/invalid JWT, 403 for blocked accounts
 *   2. validate      → 400 for bad values; strips email/role/status/id
 *   3. controller    → updates the row identified by req.user.id
 *
 * Reading the profile is GET /api/v1/auth/me (auth module) — no duplicate.
 * Donor search and admin user management are later rows of the users module
 * (GIT_COMMIT_PLAN row 12) and are not part of this endpoint.
 */
router.patch("/profile", authenticate, validate(updateProfileSchema), updateProfileController);

export default router;
