import mongoose from "mongoose";

/**
 * `donationrequests` collection (DATABASE_SCHEMA.md §3).
 * Denormalized requester/donor names are display snapshots; status is only
 * ever changed by the service's guarded operations — never from client input.
 */
const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const donationRequestSchema = new mongoose.Schema(
  {
    requesterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    requesterName: { type: String, required: true },
    requesterEmail: { type: String, required: true },

    recipientName: { type: String, required: true },
    recipientDistrict: { type: String, required: true },
    recipientUpazila: { type: String, required: true },
    hospitalName: { type: String, required: true },
    fullAddress: { type: String, required: true },
    bloodGroup: { type: String, enum: bloodGroups, required: true },
    donationDate: { type: String, required: true }, // YYYY-MM-DD
    donationTime: { type: String, required: true }, // HH:mm
    requestMessage: { type: String, required: true },

    status: {
      type: String,
      enum: ["pending", "inprogress", "done", "canceled"],
      default: "pending",
    },
    donorId: { type: mongoose.Schema.Types.ObjectId, ref: "user", default: null },
    donorName: { type: String, default: null },
    donorEmail: { type: String, default: null },
  },
  {
    timestamps: true,
    // Third argument forces the documented collection name (mongoose would
    // otherwise pluralize the model differently).
    collection: "donationrequests",
  }
);

// Indexes per DATABASE_SCHEMA.md §3: public list, my requests, accept lookup.
donationRequestSchema.index({ status: 1, createdAt: -1 });
donationRequestSchema.index({ requesterId: 1, createdAt: -1 });
donationRequestSchema.index({ donorId: 1 });

export const DonationRequest = mongoose.model(
  "DonationRequest",
  donationRequestSchema
);
