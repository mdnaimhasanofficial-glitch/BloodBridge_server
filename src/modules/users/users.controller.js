import {
  updateOwnProfile,
  searchDonors,
  listUsers,
  updateUserStatus,
  updateUserRole,
} from "./users.service.js";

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

/** GET /api/v1/users/search — public donor search (no authentication). */
export const searchUsersController = async (req, res, next) => {
  try {
    const items = await searchDonors(req.query);
    return res.status(200).json({
      success: true,
      message: "Donors fetched successfully",
      data: { items },
    });
  } catch (error) {
    next(error);
  }
};

/** GET /api/v1/users — admin table (role gate lives on the route). */
export const listUsersController = async (req, res, next) => {
  try {
    const data = await listUsers(req.query);
    return res.status(200).json({
      success: true,
      message: "Users fetched successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

/** PATCH /api/v1/users/:id/status — block/unblock. */
export const updateUserStatusController = async (req, res, next) => {
  try {
    const data = await updateUserStatus(req.params.id, req.user, req.body.status);
    return res.status(200).json({
      success: true,
      message: "User status updated successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

/** PATCH /api/v1/users/:id/role — make volunteer / make admin. */
export const updateUserRoleController = async (req, res, next) => {
  try {
    const data = await updateUserRole(req.params.id, req.body.role);
    return res.status(200).json({
      success: true,
      message: "User role updated successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};
