import { Router } from "express";

import {
  authenticate,
  authenticateAllowBlocked,
} from "../../middleware/auth.middleware.js";
import { meController, issueJwtController } from "./auth.controller.js";

// Mounted at /api/v1/auth — our standard { success, message, data } format.
const authRoutes = Router();

authRoutes.get("/me", authenticateAllowBlocked, meController);

// Mounted at /api/auth BEFORE the Better Auth catch-all handler.
// Better Auth owns every other path under /api/auth.
const authApiRoutes = Router();

authApiRoutes.post("/jwt", issueJwtController);

export { authApiRoutes };
export default authRoutes;
