import { generateReply } from "./chatbot.service.js";

/** POST /api/v1/chatbot — public, rate limited 20 / 15 min in app.js. */
export const chatbotController = async (req, res, next) => {
  try {
    const reply = await generateReply(req.body.message);
    return res.status(200).json({
      success: true,
      message: "Reply generated successfully",
      data: { reply },
    });
  } catch (error) {
    next(error);
  }
};
