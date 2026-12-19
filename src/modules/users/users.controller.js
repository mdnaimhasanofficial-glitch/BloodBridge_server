import { updateOwnProfile } from "./users.service.js";

/**
 * PATCH /api/v1/users/profile
 * The user id always comes from the verified JWT (req.user), never the body.
 */
export const updateProfileController = async (req, res, next) => {
  try {
    const data = await updateOwnProfile(req.user.id, req.body);
    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};
