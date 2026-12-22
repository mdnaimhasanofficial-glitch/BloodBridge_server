import { z } from "zod";

/**
 * Donation request schemas (VALIDATION.md § Donations).
 * status / donorId / requesterId / requesterName / requesterEmail are NOT
 * declared on create or update — zod strips them, so server-set fields can
 * never arrive from a client body.
 */
const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const donationStatuses = ["pending", "inprogress", "done", "canceled"];

export const createDonationSchema = z.object({
  recipientName: z.string().trim().min(2).max(100),
  recipientDistrict: z.string().trim().min(1).max(100),
  recipientUpazila: z.string().trim().min(1).max(100),
  hospitalName: z.string().trim().min(2).max(150),
  fullAddress: z.string().trim().min(3).max(200),
  bloodGroup: z.enum(bloodGroups),
  donationDate: z
    .string()
    .regex(
      /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/,
      "Must be a date in YYYY-MM-DD format"
    )
    .refine((value) => {
      const date = new Date(`${value}T00:00:00.000Z`);
      return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
      );
    }, "Must be a valid calendar date in YYYY-MM-DD format"),
  donationTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Must be a time in HH:mm format"),
  requestMessage: z.string().trim().min(10).max(1000),
});

/** Partial update: same fields, all optional. */
export const updateDonationSchema = createDonationSchema.partial();

/** Status action accepts only done/canceled (inprogress comes from accept). */
export const donationStatusSchema = z.object({
  status: z.enum(["done", "canceled"]),
});

/** GET /donations/mine and /donations/all (query strings arrive as text). */
export const listDonationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.enum(donationStatuses).optional(),
});

/** GET /donations/public?bloodGroup=&district= */
export const publicDonationQuerySchema = z.object({
  bloodGroup: z.enum(bloodGroups).optional(),
  district: z.string().trim().min(1).max(100).optional(),
});
