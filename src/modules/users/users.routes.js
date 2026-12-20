import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware.js";
import authorize from "../../middleware/authorize.middleware.js";
import { validate, validateQuery } from "../../middleware/validate.js";
import {
  updateProfileSchema,
  searchQuerySchema,
  listUsersQuerySchema,
  updateUserStatusSchema,
  updateUserRoleSchema,
} from "./users.validation.js";
import {
  updateProfileController,
  searchUsersController,
  listUsersController,
  updateUserStatusController,
  updateUserRoleController,
} from "./users.controller.js";

const router = Router();

/**
 * Users module (API_ENDPOINTS § Users, ROLE_PERMISSION_MATRIX rows 13–17):
 *   GET  /users/search     public — active donors/volunteers, no emails
 *   GET  /users            admin  — table with status filter + pagination
 *   PATCH /users/:id/status admin — block/unblock (never self-block)
 *   PATCH /users/:id/role  admin — donor→volunteer, donor/volunteer→admin
 *   PATCH /users/profile   own    — the existing profile endpoint
 *
 * Reading the profile is GET /api/v1/auth/me (auth module) — no duplicate.
 * All role/status values are re-derived from the DB in authenticate/
 * authorize; the body can only ever carry the validated field itself.
 */

// Own profile (declared before /:id/* so the literal always wins).
router.patch("/profile", authenticate, validate(updateProfileSchema), updateProfileController);

// Public donor search — no authentication (matrix row 14).
router.get("/search", validateQuery(searchQuerySchema), searchUsersController);

// Admin table — admin only (matrix row 15).
router.get("/", authenticate, authorize("admin"), validateQuery(listUsersQuerySchema), listUsersController);

// Account status + role management — admin only (matrix rows 16–17).
router.patch(
  "/:id/status",
  authenticate,
  authorize("admin"),
  validate(updateUserStatusSchema),
  updateUserStatusController
);
router.patch(
  "/:id/role",
  authenticate,
  authorize("admin"),
  validate(updateUserRoleSchema),
  updateUserRoleController
);

export default router;
