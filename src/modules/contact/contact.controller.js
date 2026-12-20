import {
  createContactMessage,
  listContactMessages,
} from "./contact.service.js";

/** POST /api/v1/contact — public homepage contact form. */
export const createContactController = async (req, res, next) => {
  try {
    const contact = await createContactMessage(req.body);
    return res.status(201).json({
      success: true,
      message: "Message sent successfully",
      data: contact,
    });
  } catch (error) {
    next(error);
  }
};

/** GET /api/v1/contact — admin-only message list (role gate on the route). */
export const listContactsController = async (req, res, next) => {
  try {
    const items = await listContactMessages();
    return res.status(200).json({
      success: true,
      message: "Messages fetched successfully",
      data: { items },
    });
  } catch (error) {
    next(error);
  }
};
