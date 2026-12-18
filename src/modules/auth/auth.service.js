import { User } from "./auth.model.js";

/**
 * Current user's profile for GET /api/v1/auth/me.
 * Values always come from the database — never from the client.
 */
export const getUserById = async (id) => {
  const user = await User.findById(id).select("-__v").lean();

  if (!user) return null;

  return {
    id: user._id,
    name: user.name,
    email: user.email,
    image: user.image,
    bloodGroup: user.bloodGroup,
    district: user.district,
    upazila: user.upazila,
    role: user.role,
    status: user.status,
  };
};
