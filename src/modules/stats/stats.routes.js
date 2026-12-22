import { Router } from "express";

import { getPublicStatsController } from "./stats.controller.js";

const router = Router();

/**
 * Public homepage statistics (API_ENDPOINTS.md § Stats):
 *   GET /api/v1/stats/public  public — aggregate donor/request counts only
 */
router.get("/public", getPublicStatsController);

export default router;
