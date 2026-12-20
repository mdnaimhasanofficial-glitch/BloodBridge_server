import mongoose from "mongoose";

import { User } from "../auth/auth.model.js";
import { DonationRequest } from "../donations/donations.model.js";

/**
 * GET /api/v1/dashboard/stats (API_ENDPOINTS § Dashboard, admin/volunteer):
 *   totalUsers                    → every registered account
 *   totalBloodDonationRequests    → every donation request
 *   totalFunding                  → sum of `succeeded` funds only
 *                                  (BUSINESS_LOGIC rule 18)
 *
 * `funds` has no Mongoose model yet (the funding module is a later
 * milestone), so the sum runs on the raw collection exactly as
 * PAYMENT_STRIPE.md documents it — the number lights up automatically
 * once funds exist. No invented statistics: only these three fields.
 */
export const getStats = async () => {
  const funds = mongoose.connection.db.collection("funds");

  const [totalUsers, totalBloodDonationRequests, succeeded] = await Promise.all([
    User.countDocuments(),
    DonationRequest.countDocuments(),
    funds
      .aggregate([
        { $match: { status: "succeeded" } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ])
      .toArray(),
  ]);

  return {
    totalUsers,
    totalFunding: succeeded[0]?.total ?? 0,
    totalBloodDonationRequests,
  };
};
