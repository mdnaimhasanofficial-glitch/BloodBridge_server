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
