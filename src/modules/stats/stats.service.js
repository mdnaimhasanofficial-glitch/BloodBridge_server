import { User } from "../auth/auth.model.js";
import { DonationRequest } from "../donations/donations.model.js";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

// Same public eligibility rule as donor search: active donors/volunteers only.
const DONOR_FILTER = { status: "active", role: { $in: ["donor", "volunteer"] } };

/**
 * GET /api/v1/stats/public — live homepage figures from MongoDB.
 * Exposes aggregate counts only (never names, emails, or other PII).
 */
export const getPublicStats = async () => {
  const [groups, districts, statusRows] = await Promise.all([
    User.aggregate([
      { $match: DONOR_FILTER },
      { $group: { _id: "$bloodGroup", count: { $sum: 1 } } },
    ]),
    User.distinct("district", DONOR_FILTER),
    DonationRequest.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
  ]);

  const donorsByBloodGroup = Object.fromEntries(BLOOD_GROUPS.map((group) => [group, 0]));
  for (const row of groups) {
    if (row._id in donorsByBloodGroup) donorsByBloodGroup[row._id] = row.count;
  }

  const totalDonors = Object.values(donorsByBloodGroup).reduce((sum, count) => sum + count, 0);
  const statusCounts = Object.fromEntries(statusRows.map((row) => [row._id, row.count]));
  const totalRequests = statusRows.reduce((sum, row) => sum + row.count, 0);
  const pendingRequests = statusCounts.pending || 0;
  const inprogressRequests = statusCounts.inprogress || 0;
  const completedRequests = statusCounts.done || 0;

  return {
    totalDonors,
    donorsByBloodGroup,
    totalRequests,
    pendingRequests,
    inprogressRequests,
    activeRequests: pendingRequests + inprogressRequests,
    completedRequests,
    completionRate:
      totalRequests > 0
        ? Math.round((completedRequests / totalRequests) * 1000) / 10
        : 0,
    districtsCovered: districts.filter(Boolean).length,
    updatedAt: new Date().toISOString(),
  };
};
