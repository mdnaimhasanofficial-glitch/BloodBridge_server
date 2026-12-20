import { getStats } from "./dashboard.service.js";

/** GET /api/v1/dashboard/stats — the 3 cards on admin/volunteer homes. */
export const getStatsController = async (req, res, next) => {
  try {
    const data = await getStats();
    return res.status(200).json({
      success: true,
      message: "Statistics fetched successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};
