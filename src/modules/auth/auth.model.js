import mongoose from "mongoose";

const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

/**
 * Maps to the `user` collection that the Better Auth MongoDB adapter writes.
 * The third argument forces the collection name — Mongoose would otherwise
 * pluralize to `users` and create a duplicate collection.
 *
 * No `passwordHash` (Better Auth keeps credentials in `account`) and no
 * custom `Session` model (Better Auth owns `session`).
 * `email` is intentionally not `unique` here: the adapter owns that index.
 */
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    emailVerified: { type: Boolean, default: false },
    image: { type: String, default: null },
    bloodGroup: { type: String, required: true, enum: bloodGroups },
    district: { type: String, required: true, trim: true },
    upazila: { type: String, required: true, trim: true },
    role: { type: String, enum: ["donor", "admin", "volunteer"], default: "donor" },
    status: { type: String, enum: ["active", "blocked"], default: "active" },
  },
  { timestamps: true }
);

// Per docs/DATABASE_SCHEMA.md: donor search + role-based stats.
userSchema.index({ bloodGroup: 1, district: 1, upazila: 1, status: 1 });
userSchema.index({ status: 1, role: 1, district: 1 }); // district-only search
userSchema.index({ status: 1, role: 1, upazila: 1 }); // upazila-only search
userSchema.index({ role: 1 });

export const User = mongoose.model("User", userSchema, "user");
