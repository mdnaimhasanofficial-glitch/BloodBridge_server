import { getPublicStats } from "./stats.service.js";

/** GET /api/v1/stats/public — public aggregate counts for the homepage. */
export const getPublicStatsController = async (req, res, next) => {
  try {
    const data = await getPublicStats();
    res.set("Cache-Control", "no-store");
    return res.status(200).json({
      success: true,
      message: "Statistics fetched successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};
