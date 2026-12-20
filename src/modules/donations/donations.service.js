import mongoose from "mongoose";

import { DonationRequest } from "./donations.model.js";

// --- error helpers (services throw; only the error middleware responds) ------

const httpError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const notFound = () => httpError("Donation request not found", 404);
const forbidden = (message) => httpError(message, 403);
const conflict = (message) => httpError(message, 409);

// The id comes from the URL — a malformed one must be a 404, not a CastError 500.
const ensureValidId = (id) => {
  if (!mongoose.isValidObjectId(id)) throw notFound();
};

const isOwner = (request, user) => String(request.requesterId) === user.id;

const pageMeta = (page, limit, total) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});

// --- reads -------------------------------------------------------------------

/** Public pending list — minimal fields only (SECURITY.md). */
export const listPublicRequests = async ({ bloodGroup, district } = {}) => {
  const filter = { status: "pending" };
  if (bloodGroup) filter.bloodGroup = bloodGroup;
  if (district) filter.recipientDistrict = district;

  const items = await DonationRequest.find(filter)
    .select(
      "_id recipientName recipientDistrict recipientUpazila bloodGroup donationDate donationTime"
    )
    .sort({ createdAt: -1 })
    .lean();

  return items;
};

const listPage = async (filter, { page, limit, status }) => {
  // status is documented for /mine and /all (API_ENDPOINTS) — apply it to
  // both the page slice and the total so meta matches what is returned.
  const full = status ? { ...filter, status } : filter;
  const [items, total] = await Promise.all([
    DonationRequest.find(full)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    DonationRequest.countDocuments(full),
  ]);
  return { items, meta: pageMeta(page, limit, total) };
};

/** Own requests, any role (GET /donations/mine). */
export const listOwnRequests = (userId, query) =>
  listPage({ requesterId: userId }, query);

/** All requests (GET /donations/all — admin/volunteer only, route-guarded). */
export const listAllRequests = (query) => listPage({}, query);

/** Details page: full request; donor contact only while inprogress. */
export const getRequest = async (id) => {
  ensureValidId(id);
  const request = await DonationRequest.findById(id).lean();
  if (!request) throw notFound();

  if (request.status !== "inprogress") {
    delete request.donorName;
    delete request.donorEmail;
  }
  return request;
};

// --- create ------------------------------------------------------------------

/** POST /donations — identity and status come from the server, never the body. */
export const createRequest = async (user, body) => {
  return DonationRequest.create({
    ...body, // zod already stripped status/donor/requester keys
    requesterId: user.id,
    requesterName: user.name,
    requesterEmail: user.email,
    status: "pending",
    donorId: null,
  });
};

// --- update / delete ---------------------------------------------------------

const conflictOnlyPending = () => conflict("Only pending requests can be edited");

/**
 * PATCH /donations/:id — owner (or admin) only, and only while pending so a
 * location/date cannot change under an accepted donor (OPEN_QUESTIONS Q4).
 * The atomic guard also closes the read-then-write race on status.
 */
export const updateRequest = async (id, user, patch) => {
  ensureValidId(id);
  const existing = await DonationRequest.findById(id).lean();
  if (!existing) throw notFound();

  if (!isOwner(existing, user) && user.role !== "admin") {
    throw forbidden("You are not allowed to edit this request");
  }

  if (Object.keys(patch).length === 0) {
    // Nothing editable was sent — still enforce the pending-only rule.
    if (existing.status !== "pending") throw conflictOnlyPending();
    return existing;
  }

  const updated = await DonationRequest.findOneAndUpdate(
    { _id: id, status: "pending" }, // guard: still editable
    { $set: patch },
    { returnDocument: "after", runValidators: true }
  ).lean();

  if (!updated) throw conflictOnlyPending();
  return updated;
};

/** DELETE /donations/:id — owner or admin, no status precondition. */
export const deleteRequest = async (id, user) => {
  ensureValidId(id);
  const existing = await DonationRequest.findById(id).lean();
  if (!existing) throw notFound();

  if (!isOwner(existing, user) && user.role !== "admin") {
    throw forbidden("You are not allowed to delete this request");
  }

  await DonationRequest.deleteOne({ _id: id });
};

// --- status transitions ------------------------------------------------------

/**
 * POST /donations/:id/accept — atomic pending → inprogress with donor
 * assignment; a second concurrent accept matches nothing → 409.
 */
export const acceptRequest = async (id, user) => {
  ensureValidId(id);
  const existing = await DonationRequest.findById(id).lean();
  if (!existing) throw notFound();

  if (isOwner(existing, user)) {
    throw forbidden("You cannot accept your own request");
  }

  const accepted = await DonationRequest.findOneAndUpdate(
    { _id: id, status: "pending" }, // guard: still acceptible
    {
      $set: {
        status: "inprogress",
        donorId: user.id,
        donorName: user.name,
        donorEmail: user.email,
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (!accepted) throw conflict("Request already accepted");
  return accepted;
};

/**
 * PATCH /donations/:id/status — done/canceled, only from inprogress.
 * Who: the assigned donor, or any admin/volunteer (matrix row 26).
 */
export const updateStatus = async (id, user, newStatus) => {
  ensureValidId(id);
  const existing = await DonationRequest.findById(id).lean();
  if (!existing) throw notFound();

  const isStaff = user.role === "admin" || user.role === "volunteer";
  const isAssignedDonor =
    existing.donorId != null && String(existing.donorId) === user.id;

  if (!isStaff && !isAssignedDonor) {
    throw forbidden("You are not allowed to update this request's status");
  }

  const updated = await DonationRequest.findOneAndUpdate(
    { _id: id, status: "inprogress" }, // guard: valid transition only
    { $set: { status: newStatus } },
    { returnDocument: "after" }
  ).lean();

  if (!updated) {
    throw conflict("Only in-progress requests can be marked done or canceled");
  }
  return updated;
};
