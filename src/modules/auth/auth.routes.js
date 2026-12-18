import { Router } from "express";
import { authenticateAllowBlocked } from "../../middleware/auth.middleware.js";
import { getMeController } from "./auth.controller.js";

const router = Router();

/**
 * GET /api/v1/auth/me
 * Returns the authenticated user's profile.
 * Blocked users are deliberately allowed (ROLE_PERMISSION_MATRIX footnote 4):
 * the frontend must be able to read status: "blocked" and hide the dashboard.
 *
 * Register / login / session endpoints are handled natively by Better Auth
 * at /api/auth/* (mounted in app.js) — they are not defined here.
 */
router.get("/me", authenticateAllowBlocked, getMeController);

export default router;
