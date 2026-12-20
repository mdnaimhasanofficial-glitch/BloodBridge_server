import mongoose from "mongoose";

/**
 * `contacts` collection (DATABASE_SCHEMA.md § 5) — messages submitted through
 * the public homepage contact form. Read only by admins (GET /api/v1/contact).
 */
const contactSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    message: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

// Admin list is newest first.
contactSchema.index({ createdAt: -1 });

export const Contact = mongoose.model("Contact", contactSchema, "contacts");
