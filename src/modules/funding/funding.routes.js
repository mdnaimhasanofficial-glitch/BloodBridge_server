import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware.js";
import { validate, validateQuery } from "../../middleware/validate.js";
import {
  confirmSessionSchema,
  createSessionSchema,
  listFundingQuerySchema,
} from "./funding.validation.js";
import {
  confirmSessionController,
  createSessionController,
  listFundingController,
} from "./funding.controller.js";

const router = Router();

/**
 * Funding (API_ENDPOINTS.md § Funding, ROLE_PERMISSION_MATRIX):
 *   GET  /api/v1/funding                user (active) — paginated table
 *   POST /api/v1/funding/create-session user (active) — Stripe Checkout URL
 *
 * POST /api/v1/funding/webhook is mounted directly in app.js BEFORE
 * express.json() so Stripe signature verification receives the raw body.
 */
router.get(
  "/",
  authenticate,
  validateQuery(listFundingQuerySchema),
  listFundingController
);

router.post(
  "/create-session",
  authenticate,
  validate(createSessionSchema),
  createSessionController
);

router.post(
  "/confirm",
  authenticate,
  validate(confirmSessionSchema),
  confirmSessionController
);

export default router;
