import { z } from "zod";

const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

/**
 * PATCH /api/v1/users/profile — VALIDATION.md `updateProfileSchema`:
 * every field optional (partial update); `image` must be a URL (the upload
 * itself happens client-side on ImageBB — AUTHENTICATION_FLOW.md).
 *
 * email / role / status / id are NOT declared here, so zod strips them:
 * email stays non-editable and role/status remain server-set only.
 */
export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    image: z.url(),
    bloodGroup: z.enum(bloodGroups),
    district: z.string().trim().min(1).max(100),
    upazila: z.string().trim().min(1).max(100),
  })
  .partial();

/**
 * GET /api/v1/users/search?bloodGroup=&district=&upazila= — public donor
 * search (VALIDATION.md `searchQuerySchema`). All filters optional; the
 * service returns an empty list when none are sent (never a full dump).
 */
export const searchQuerySchema = z.object({
  bloodGroup: z.enum(bloodGroups).optional(),
  district: z.string().trim().min(1).max(100).optional(),
  upazila: z.string().trim().min(1).max(100).optional(),
});

/** GET /api/v1/users (admin table) — query strings arrive as text. */
export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(["active", "blocked"]).optional(),
});

/** PATCH /api/v1/users/:id/status — block/unblock only. */
export const updateUserStatusSchema = z.object({
  status: z.enum(["active", "blocked"]),
});

/**
 * PATCH /api/v1/users/:id/role — make-volunteer (donor→volunteer) and
 * make-admin (donor/volunteer→admin) only; the service enforces the arrows.
 */
export const updateUserRoleSchema = z.object({
  role: z.enum(["volunteer", "admin"]),
});
