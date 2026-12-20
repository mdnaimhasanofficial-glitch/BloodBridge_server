import { z } from "zod";

/** POST /api/v1/chatbot (VALIDATION.md § Chatbot). */
export const chatbotSchema = z.object({
  message: z.string().trim().min(1).max(500),
});
