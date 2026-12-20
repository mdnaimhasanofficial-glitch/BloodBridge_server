import mongoose from "mongoose";

import { User } from "../auth/auth.model.js";

const PROFILE_FIELDS = "name email image bloodGroup district upazila role status";
const ADMIN_LIST_FIELDS = "name email image role status";
const DONOR_SEARCH_FIELDS = "name image bloodGroup district upazila";

// Hard safety ceiling: search is a non-paginated public list
// (API_RESPONSE_FORMAT.md), so a broad filter such as district-only must never
// return an unbounded result set. Clients narrow the filters to see more.
const MAX_SEARCH_RESULTS = 50;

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

const forbidden = (message) => {
  const err = new Error(message);
  err.statusCode = 403;
  return err;
};

const conflict = (message) => {
  const err = new Error(message);
  err.statusCode = 409;
  return err;
};

// Malformed ids from the URL must be 404, never a CastError 500.
const ensureValidId = (id) => {
  if (!mongoose.isValidObjectId(id)) throw notFound();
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

// --- donor search (public) ----------------------------------------------------

/**
 * GET /api/v1/users/search — active donors/volunteers only: admins are an
 * administrative label (not a donor listing) and blocked accounts never
 * appear (BUSINESS_LOGIC rule 5). Emails are never selected (no public
 * contact exposure). No filters → empty list, never a full dump.
 *
 * @param {object} query - validated { bloodGroup?, district?, upazila? }
 * @returns {Promise<object[]>} matching profiles in `toProfile` shape
 */
export const searchDonors = async ({ bloodGroup, district, upazila } = {}) => {
  if (!bloodGroup && !district && !upazila) return [];

  const filter = { status: "active", role: { $in: ["donor", "volunteer"] } };
  if (bloodGroup) filter.bloodGroup = bloodGroup;
  if (district) filter.district = district;
  if (upazila) filter.upazila = upazila;

  // Newest-first deterministic order, bounded so broad filters stay safe.
  const docs = await User.find(filter)
    .select(DONOR_SEARCH_FIELDS)
    .sort({ createdAt: -1, _id: -1 })
    .limit(MAX_SEARCH_RESULTS)
    .lean();
  return docs.map(toProfile);
};

// --- admin user management ----------------------------------------------------

const pageMeta = (page, limit, total) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});

/**
 * GET /api/v1/users — admin table, newest first (feeds the home's
 * "Recent Users" card), optional status filter, paginated.
 *
 * @param {object} query - validated { page, limit, status? }
 */
export const listUsers = async ({ page, limit, status }) => {
  const filter = status ? { status } : {};

  const [docs, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select(ADMIN_LIST_FIELDS)
      .lean(),
    User.countDocuments(filter),
  ]);

  return { items: docs.map(toProfile), meta: pageMeta(page, limit, total) };
};

/**
 * PATCH /api/v1/users/:id/status — block/unblock (admin only, route-gated).
 * An admin can never block themselves (BUSINESS_LOGIC rule 4 — prevents
 * lockout); unblocking yourself is a harmless no-op and stays allowed.
 *
 * @param {string} targetId - :id from the URL
 * @param {object} admin - req.user (the acting admin, from the DB)
 * @param {string} newStatus - validated "active" | "blocked"
 */
export const updateUserStatus = async (targetId, admin, newStatus) => {
  ensureValidId(targetId);

  if (newStatus === "blocked" && targetId === admin.id) {
    throw forbidden("You cannot block your own account");
  }

  const doc = await User.findByIdAndUpdate(
    targetId,
    { $set: { status: newStatus } },
    { returnDocument: "after", runValidators: true, select: ADMIN_LIST_FIELDS }
  ).lean();

  if (!doc) throw notFound();
  return toProfile(doc);
};

/**
 * PATCH /api/v1/users/:id/role — only the documented arrows are allowed:
 * donor→volunteer and donor/volunteer→admin (VALIDATION.md). Anything else
 * (demoting an admin, re-assigning an existing role) → 409, which also
 * stops an admin from changing their own role.
 *
 * @param {string} targetId - :id from the URL
 * @param {string} newRole - validated "volunteer" | "admin"
 */
export const updateUserRole = async (targetId, newRole) => {
  ensureValidId(targetId);

  const existing = await User.findById(targetId).select("role").lean();
  if (!existing) throw notFound();

  const allowed =
    newRole === "volunteer"
      ? existing.role === "donor"
      : existing.role === "donor" || existing.role === "volunteer";

  if (!allowed) {
    throw conflict(
      newRole === "volunteer"
        ? "Only donors can be made volunteers"
        : "Only donors or volunteers can be made admins"
    );
  }

  const doc = await User.findByIdAndUpdate(
    targetId,
    { $set: { role: newRole } },
    { returnDocument: "after", runValidators: true, select: ADMIN_LIST_FIELDS }
  ).lean();

  if (!doc) throw notFound();
  return toProfile(doc);
};
