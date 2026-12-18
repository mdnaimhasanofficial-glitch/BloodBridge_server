import { getMe } from "./auth.service.js";

/**
 * GET /api/v1/auth/me
 * Returns the profile of the authenticated user.
 * The user id is read from the verified JWT (req.user), never from the client.
 */
export const getMeController = async (req, res, next) => {
  try {
    const data = await getMe(req.user.id);
    return res.status(200).json({
      success: true,
      message: "Profile loaded successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};
