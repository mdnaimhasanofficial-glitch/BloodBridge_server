import { Router } from "express";

import { validate } from "../../middleware/validate.js";
import { chatbotSchema } from "../chatbot/chatbot.validation.js";
import { chatbotController } from "../chatbot/chatbot.controller.js";

/**
 * AI Assistant route.
 *
 * Canonical controller/service/validation live in ../chatbot/. This router is
 * re-exported by ../chatbot/chatbot.routes.js and mounted by app.js at
 * POST /api/v1/chatbot (public, rate limited 20 / 15 min per IP).
 */
export const chatRouter = Router();

chatRouter.post("/", validate(chatbotSchema), chatbotController);

export default chatRouter;
