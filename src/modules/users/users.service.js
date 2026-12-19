import { User } from "../auth/auth.model.js";

const PROFILE_FIELDS = "name email image bloodGroup district upazila role status";

// Same shape as getMe (auth.service.js): `id` not `_id`, and `image` defaulted
// first — Better Auth writes documents natively, so the key may be absent.
const toProfile = (doc) => {
  const { _id, ...rest } = doc;
  return { id: _id.toString(), image: null, ...rest };
};

const notFound = () => {
  const err = new Error("User not found");
  err.statusCode = 404;
  return err;
};

/**
 * PATCH /api/v1/users/profile — updates ONLY the caller's own document.
 * The target is always `userId` from the verified JWT; the request body
 * cannot name another account (updateProfileSchema strips `id`/`_id`).
 * `patch` contains at most the five documented editable fields.
 *
 * @param {string} userId - id from req.user (JWT, loaded fresh from the DB)
 * @param {object} patch - validated partial profile body
 * @returns {Promise<object>} updated profile in the standard response shape
 */
export const updateOwnProfile = async (userId, patch) => {
  const hasChanges = Object.keys(patch).length > 0;

  const doc = hasChanges
    ? await User.findByIdAndUpdate(
        userId,
        { $set: patch },
        { returnDocument: "after", runValidators: true, select: PROFILE_FIELDS }
      ).lean()
    : await User.findById(userId).select(PROFILE_FIELDS).lean();

  if (!doc) throw notFound();
  return toProfile(doc);
};
