import { Router } from "express";

import { validate } from "../../middleware/validate.js";
import { chatbotSchema } from "./chatbot.validation.js";
import { chatbotController } from "./chatbot.controller.js";

const router = Router();

/**
 * Chatbot (API_ENDPOINTS.md § Chatbot, ROLE_PERMISSION_MATRIX):
 *   POST /api/v1/chatbot  public (rate limited 20 / 15 min in app.js)
 */
router.post("/", validate(chatbotSchema), chatbotController);

export default router;
