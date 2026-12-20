import { z } from "zod";

/** POST /api/v1/contact (VALIDATION.md § Contact). */
export const contactSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email(),
  message: z.string().trim().min(5).max(1000),
});
