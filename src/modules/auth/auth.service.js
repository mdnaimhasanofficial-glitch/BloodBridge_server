import { User } from "./auth.model.js";

/**
 * Fetch the profile of the currently authenticated user.
 * Only returns the fields that are safe to send to the client.
 *
 * @param {string} userId - id of the authenticated user (from JWT)
 * @returns {Promise<object>} profile fields
 * @throws {Error} 404 if the user no longer exists
 */
export const getMe = async (userId) => {
  const user = await User.findById(userId)
    .select("name email image bloodGroup district upazila role status")
    .lean();

  if (!user) {
    const err = new Error("User not found");
    err.statusCode = 404;
    throw err;
  }

  // `id` (not `_id`) to match Better Auth's field naming used everywhere else.
  const { _id, ...rest } = user;
  return { id: _id.toString(), ...rest };
};
