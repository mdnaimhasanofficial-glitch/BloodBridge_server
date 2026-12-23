import { z } from "zod";

/**
 * Funding schemas (VALIDATION.md § Funding).
 *
 * `amount` is USD; Stripe minimum is 0.50 and the documented upper bound is
 * 100000. Values are normalized to cents in the parsed body so the stored
 * amount always matches the amount charged. Unknown keys (status, userId,
 * stripeSessionId, ...) are stripped by zod and never reach the service.
 */
export const createSessionSchema = z.object({
  amount: z
    .number()
    .finite()
    .min(0.5, "Minimum contribution is $0.50")
    .max(100000, "Maximum contribution is $100,000")
    .transform((value) => Math.round(value * 100) / 100),
});

/** POST /api/v1/funding/confirm { sessionId } — success-page server verification. */
export const confirmSessionSchema = z.object({
  sessionId: z.string().trim().min(1, "sessionId is required").max(255),
});

/** GET /api/v1/funding?page=&limit= (query strings arrive as text). */
export const listFundingQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
