import {
  listPublicRequests,
  listOwnRequests,
  listAllRequests,
  getRequest,
  createRequest,
  updateRequest,
  deleteRequest,
  acceptRequest,
  updateStatus,
} from "./donations.service.js";

// GET /donations/public — the only route without authentication.
const listPublicController = async (req, res, next) => {
  try {
    const items = await listPublicRequests(req.query);
    return res.status(200).json({
      success: true,
      message: "Requests fetched successfully",
      data: { items },
    });
  } catch (error) {
    next(error);
  }
};

// GET /donations/mine — requester always comes from the JWT.
const listMineController = async (req, res, next) => {
  try {
    const data = await listOwnRequests(req.user.id, req.query);
    return res.status(200).json({
      success: true,
      message: "Requests fetched successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

// GET /donations/all — role gate lives on the route (admin/volunteer).
const listAllController = async (req, res, next) => {
  try {
    const data = await listAllRequests(req.query);
    return res.status(200).json({
      success: true,
      message: "Requests fetched successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const getRequestController = async (req, res, next) => {
  try {
    const data = await getRequest(req.params.id);
    return res.status(200).json({
      success: true,
      message: "Request fetched successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const createRequestController = async (req, res, next) => {
  try {
    const data = await createRequest(req.user, req.body);
    return res.status(201).json({
      success: true,
      message: "Donation request created successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const updateRequestController = async (req, res, next) => {
  try {
    const data = await updateRequest(req.params.id, req.user, req.body);
    return res.status(200).json({
      success: true,
      message: "Donation request updated successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const deleteRequestController = async (req, res, next) => {
  try {
    await deleteRequest(req.params.id, req.user);
    return res.status(200).json({
      success: true,
      message: "Donation request deleted successfully",
      data: null,
    });
  } catch (error) {
    next(error);
  }
};

const acceptRequestController = async (req, res, next) => {
  try {
    const data = await acceptRequest(req.params.id, req.user);
    return res.status(200).json({
      success: true,
      message: "Donation request accepted successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

const updateStatusController = async (req, res, next) => {
  try {
    const data = await updateStatus(req.params.id, req.user, req.body.status);
    return res.status(200).json({
      success: true,
      message: "Donation request status updated successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

export {
  listPublicController,
  listMineController,
  listAllController,
  getRequestController,
  createRequestController,
  updateRequestController,
  deleteRequestController,
  acceptRequestController,
  updateStatusController,
};
