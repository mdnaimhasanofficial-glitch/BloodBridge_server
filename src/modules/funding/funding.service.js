import mongoose from "mongoose";
import Stripe from "stripe";

import { Fund } from "./funding.model.js";

/**
 * Funding module (API_ENDPOINTS.md § Funding, PAYMENT_STRIPE.md,
 * BUSINESS_LOGIC.md rules 16-19).
 *
 * Payment status is server-controlled:
 *   - POST /funding/create-session creates a pending fund + Stripe Checkout
 *     session (the client only receives the Checkout URL).
 *   - POST /funding/webhook is the only status writer; the signature is
 *     verified and updates are idempotent (`status: "pending"` guard).
 *   - GET /funding returns the paginated funding table without internal
 *     fields (`stripeSessionId`, `userId` are never exposed).
 */

const httpError = (message, statusCode, { expose = false } = {}) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (expose) error.expose = true;
  return error;
};

const pageMeta = (page, limit, total) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});

// Small Stripe client cache. Reads both the documented key name and the
// legacy `STRIPE_SECRET_kEY` spelling found in the local dev `.env`.
let stripeClient = null;
let stripeKeyUsed = null;

const getStripeClient = () => {
  const key = process.env.STRIPE_SECRET_KEY || process.env.STRIPE_SECRET_kEY;
  if (!key) return null;
  if (!stripeClient || stripeKeyUsed !== key) {
    stripeClient = new Stripe(key);
    stripeKeyUsed = key;
  }
  return stripeClient;
};

const serializeFund = (fund) => ({
  id: fund._id.toString(),
  name: fund.name,
  amount: fund.amount,
  currency: fund.currency || "usd",
  status: fund.status,
  paidAt: fund.paidAt ?? null,
  createdAt: fund.createdAt,
});

/** GET /api/v1/funding — newest first, paginated, safe fields only. */
export const listFunding = async ({ page, limit }) => {
  const [funds, total] = await Promise.all([
    Fund.find()
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select("name amount currency status paidAt createdAt")
      .lean(),
    Fund.countDocuments(),
  ]);

  return { items: funds.map(serializeFund), meta: pageMeta(page, limit, total) };
};

/**
 * POST /api/v1/funding/create-session — creates Stripe Checkout session and a
 * pending fund record. `stripe` defaults to the configured client; tests may
 * inject a fake through `app.locals.stripe` (never a fabricated success in
 * production).
 */
export const createFundingSession = async (user, amount, stripe = getStripeClient()) => {
  if (!stripe) {
    throw httpError(
      "Online payments are not configured yet. Please try again later.",
      503,
      { expose: true }
    );
  }

  const normalizedAmount = Math.round(amount * 100) / 100;
  const fundId = new mongoose.Types.ObjectId();
  const clientUrl = (process.env.CLIENT_URL || "http://localhost:3000").replace(/\/+$/, "");

  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: Math.round(normalizedAmount * 100),
            product_data: {
              name: "BloodBridge Funding Contribution",
              description:
                "Supports emergency blood transport, donor screening kits, and rural hospital coordination.",
            },
          },
        },
      ],
      success_url: `${clientUrl}/funding/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${clientUrl}/funding/cancel`,
      metadata: { fundId: fundId.toString() },
      payment_intent_data: {
        metadata: { fundId: fundId.toString() },
      },
    });
  } catch (error) {
    console.error("[funding] Stripe checkout session creation failed:", error?.message || error);
    throw httpError(
      "Payment service is temporarily unavailable. Please try again later.",
      503,
      { expose: true }
    );
  }

  if (!session?.id || !session?.url) {
    throw httpError(
      "Payment service is temporarily unavailable. Please try again later.",
      503,
      { expose: true }
    );
  }

  try {
    await Fund.create({
      _id: fundId,
      userId: user.id,
      name: user.name,
      amount: normalizedAmount,
      currency: "usd",
      status: "pending",
      stripeSessionId: session.id,
      paidAt: null,
    });
  } catch (error) {
    // Do not leave an orphaned payable Checkout Session behind.
    try {
      await stripe.checkout.sessions.expire(session.id);
    } catch {
      // best-effort cleanup only
    }
    console.error("[funding] Failed to store pending fund:", error?.message || error);
    throw httpError("Could not create funding record. Please try again.", 500);
  }

  return { url: session.url };
};

/**
 * POST /api/v1/funding/confirm — server-side session verification fallback.
 *
 * The browser only sends the Stripe Checkout session id from `success_url`;
 * the amount, ownership and payment state are always re-read from Stripe and
 * our own fund record. Status transitions stay guarded on `pending`, so a
 * replayed confirm request can never overwrite a final state.
 */
export const confirmFundingSession = async (user, sessionId, stripe = getStripeClient()) => {
  const fund = await Fund.findOne({ stripeSessionId: sessionId, userId: user.id }).lean();
  if (!fund) {
    throw httpError("Funding record not found.", 404);
  }

  if (fund.status !== "pending") {
    return { status: fund.status, paidAt: fund.paidAt ?? null };
  }

  if (!stripe) {
    throw httpError(
      "Online payments are not configured yet. Please try again later.",
      503,
      { expose: true }
    );
  }

  let session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId);
  } catch (error) {
    console.error("[funding] Stripe session retrieval failed:", error?.message || error);
    throw httpError(
      "Payment service is temporarily unavailable. Please try again later.",
      503,
      { expose: true }
    );
  }

  if (!session?.id || session.id !== sessionId) {
    throw httpError(
      "Payment service is temporarily unavailable. Please try again later.",
      503,
      { expose: true }
    );
  }

  if (session.metadata?.fundId && session.metadata.fundId !== fund._id.toString()) {
    throw httpError("Payment session does not match this funding record.", 409, {
      expose: true,
    });
  }

  if (session.payment_status === "paid") {
    await Fund.findOneAndUpdate(
      { _id: fund._id, userId: user.id, status: "pending" },
      { $set: { status: "succeeded", paidAt: new Date() } }
    );
  } else if (session.status === "expired") {
    await Fund.findOneAndUpdate(
      { _id: fund._id, userId: user.id, status: "pending" },
      { $set: { status: "canceled" } }
    );
  }

  const updated = await Fund.findById(fund._id).lean();
  return { status: updated.status, paidAt: updated.paidAt ?? null };
};

/**
 * POST /api/v1/funding/webhook — verifies the Stripe signature against the raw
 * body and updates the fund idempotently (pending -> final state only).
 */
export const handleStripeWebhook = async (rawBody, signature) => {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    throw httpError("Payment webhook is not configured.", 503, { expose: true });
  }

  if (!Buffer.isBuffer(rawBody) || !signature) {
    throw httpError("Invalid webhook signature", 400);
  }

  let event;
  try {
    event = Stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch {
    throw httpError("Invalid webhook signature", 400);
  }

  const object = event?.data?.object;

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      // Only a paid Checkout session confirms money. Unpaid async methods
      // stay pending until a later paid confirmation event.
      if (!object?.id || (object.payment_status && object.payment_status !== "paid")) {
        break;
      }
      await Fund.findOneAndUpdate(
        { stripeSessionId: object.id, status: "pending" },
        { $set: { status: "succeeded", paidAt: new Date() } }
      );
      break;
    }
    case "checkout.session.expired": {
      if (!object?.id) break;
      await Fund.findOneAndUpdate(
        { stripeSessionId: object.id, status: "pending" },
        { $set: { status: "canceled" } }
      );
      break;
    }
    case "checkout.session.async_payment_failed": {
      if (!object?.id) break;
      await Fund.findOneAndUpdate(
        { stripeSessionId: object.id, status: "pending" },
        { $set: { status: "failed" } }
      );
      break;
    }
    case "payment_intent.failed":
    case "payment_intent.payment_failed": {
      const fundId = object?.metadata?.fundId;
      if (!fundId || !mongoose.isValidObjectId(fundId)) break;
      await Fund.findOneAndUpdate(
        { _id: fundId, status: "pending" },
        { $set: { status: "failed" } }
      );
      break;
    }
    default:
      break;
  }

  return { received: true };
};
