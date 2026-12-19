import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware.js";
import authorize from "../../middleware/authorize.middleware.js";
import { validate, validateQuery } from "../../middleware/validate.js";
import {
  createDonationSchema,
  updateDonationSchema,
  donationStatusSchema,
  listDonationsQuerySchema,
  publicDonationQuerySchema,
} from "./donations.validation.js";
import {
  listPublicController,
  listMineController,
  listAllController,
  getRequestController,
  createRequestController,
  updateRequestController,
  deleteRequestController,
  acceptRequestController,
  updateStatusController,
} from "./donations.controller.js";

const router = Router();

/**
 * Donation requests (API_ENDPOINTS.md § Donations).
 * Literal paths (/public, /mine, /all) are declared before /:id so they are
 * never swallowed by the parameter route. `authenticate` rejects blocked
 * accounts on every route except /public (ROLE_PERMISSION_MATRIX).
 */

// Public pending list — no auth, minimal fields.
router.get(
  "/public",
  validateQuery(publicDonationQuerySchema),
  listPublicController
);

// Own requests (any role), paginated + status filter.
router.get(
  "/mine",
  authenticate,
  validateQuery(listDonationsQuerySchema),
  listMineController
);

// All requests — admin/volunteer only.
router.get(
  "/all",
  authenticate,
  authorize("admin", "volunteer"),
  validateQuery(listDonationsQuerySchema),
  listAllController
);

// Details (any authenticated user — ownership is not required to view).
router.get("/:id", authenticate, getRequestController);

// Create — server sets requester fields and forces status "pending".
router.post("/", authenticate, validate(createDonationSchema), createRequestController);

// Edit (owner/admin, pending only) and delete (owner/admin).
router.patch("/:id", authenticate, validate(updateDonationSchema), updateRequestController);
router.delete("/:id", authenticate, deleteRequestController);

// Status transitions: accept (atomic) then done/canceled (inprogress only).
router.post("/:id/accept", authenticate, acceptRequestController);
router.patch("/:id/status", authenticate, validate(donationStatusSchema), updateStatusController);

export default router;
