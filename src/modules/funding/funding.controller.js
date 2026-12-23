import {
  confirmFundingSession,
  createFundingSession,
  handleStripeWebhook,
  listFunding,
} from "./funding.service.js";

/** GET /api/v1/funding — authenticated funding table (paginated). */
export const listFundingController = async (req, res, next) => {
  try {
    const data = await listFunding(req.query);
    return res.status(200).json({
      success: true,
      message: "Funding fetched successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

/** POST /api/v1/funding/create-session — returns only the Checkout URL. */
export const createSessionController = async (req, res, next) => {
  try {
    const data = await createFundingSession(
      req.user,
      req.body.amount,
      req.app.locals.stripe
    );
    return res.status(201).json({
      success: true,
      message: "Funding session created successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

/** POST /api/v1/funding/confirm — verifies the Stripe Checkout session server-side. */
export const confirmSessionController = async (req, res, next) => {
  try {
    const data = await confirmFundingSession(
      req.user,
      req.body.sessionId,
      req.app.locals.stripe
    );
    return res.status(200).json({
      success: true,
      message: "Funding status checked successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};

/** POST /api/v1/funding/webhook — mounted with express.raw before json(). */
export const webhookController = async (req, res, next) => {
  try {
    await handleStripeWebhook(req.body, req.headers["stripe-signature"]);
    return res.status(200).json({
      success: true,
      message: "Webhook processed successfully",
    });
  } catch (error) {
    next(error);
  }
};
