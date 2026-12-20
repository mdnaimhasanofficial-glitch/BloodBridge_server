import mongoose from "mongoose";

/**
 * `funds` collection (DATABASE_SCHEMA.md § 4).
 *
 * One record is created at checkout-session creation time with status
 * `pending`. Status only ever changes through the signature-verified Stripe
 * webhook service (BUSINESS_LOGIC.md rules 16-17) — never from client input.
 */
const fundSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    name: { type: String, required: true },
    amount: { type: Number, required: true, min: 0.5 },
    currency: { type: String, default: "usd" },
    status: {
      type: String,
      enum: ["pending", "succeeded", "failed", "canceled"],
      default: "pending",
    },
    // Unique index prevents the same Checkout Session from creating two
    // records / being processed twice.
    stripeSessionId: { type: String, required: true, unique: true },
    paidAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    // Force the documented collection name.
    collection: "funds",
  }
);

// Funding table ordering + dashboard succeeded-sum lookups.
fundSchema.index({ status: 1 });
fundSchema.index({ createdAt: -1 });

export const Fund = mongoose.model("Fund", fundSchema);
