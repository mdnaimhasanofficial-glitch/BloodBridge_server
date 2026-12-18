import mongoose from "mongoose";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

/**
 * Shared `user` collection (DATABASE_SCHEMA.md).
 * - Created/updated by Better Auth through the MongoDB adapter (sign-in/sign-up).
 * - Read/updated by this Mongoose model (authenticate, profile, admin actions).
 * Third argument forces the collection name `user` — Mongoose would otherwise
 * pluralize to `users` and create a duplicate collection.
 * No password/session fields here: Better Auth owns those (`account`, `session`).
 */
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true, // same index the Better Auth adapter creates
      lowercase: true,
      trim: true,
    },
    emailVerified: {
      type: Boolean,
      default: false, // verification intentionally disabled (assignment)
    },
    image: {
      type: String,
      default: null, // avatar URL uploaded client-side to ImageBB
    },
    bloodGroup: {
      type: String,
      required: true,
      enum: BLOOD_GROUPS,
    },
    district: {
      type: String,
      required: true,
      trim: true,
    },
    upazila: {
      type: String,
      required: true,
      trim: true,
    },
    // role/status are NEVER set from client input:
    // Better Auth declares them `input: false` + databaseHooks set the defaults.
    // Only admin APIs change them, server-side.
    role: {
      type: String,
      enum: ["donor", "admin", "volunteer"],
      default: "donor",
    },
    status: {
      type: String,
      enum: ["active", "blocked"],
      default: "active",
    },
  },
  { timestamps: true }
);

// Donor search + stats (DATABASE_SCHEMA.md indexes).
userSchema.index({ bloodGroup: 1, district: 1, upazila: 1, status: 1 });
userSchema.index({ role: 1 });

export const User = mongoose.model("User", userSchema, "user");
