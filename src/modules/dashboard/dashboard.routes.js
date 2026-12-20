import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware.js";
import authorize from "../../middleware/authorize.middleware.js";
import { getStatsController } from "./dashboard.controller.js";

const router = Router();

/**
 * GET /api/v1/dashboard/stats — admin/volunteer only (ROLE_PERMISSION_MATRIX):
 * donor and blocked accounts get 403, missing JWT 401. Role is re-derived
 * from the DB in authenticate/authorize, never from the token.
 */
router.get("/stats", authenticate, authorize("admin", "volunteer"), getStatsController);

export default router;
