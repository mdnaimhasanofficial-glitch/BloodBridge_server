import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import mongoose from "mongoose";
import { z } from "zod";

// Blood groups — assignment §3.1 (same list used by Mongoose schema + zod validators).
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

// Explicit origin whitelist: production CLIENT_URL + local frontend (SECURITY.md).
const allowedOrigins = [process.env.CLIENT_URL, "http://localhost:3000"].filter(Boolean);

let authInstance = null;

/**
 * Better Auth instance (sessions, passwords, registration).
 * Created lazily on the first request — the MongoDB connection must be open first,
 * because the adapter needs the live native `Db` handle from Mongoose.
 * `server.js` calls this once at boot to fail fast on bad config.
 */
export function getAuth() {
  if (authInstance) return authInstance;

  if (!mongoose.connection.db) {
    throw new Error("MongoDB is not connected — connectDB() must run before auth requests.");
  }

  authInstance = betterAuth({
    // baseURL: process.env.BETTER_AUTH_URL and secret: process.env.BETTER_AUTH_SECRET
    // are read natively by Better Auth from the environment (official setup).
    // One secret signs both the session system and our API JWT (single-secret model).
    database: mongodbAdapter(mongoose.connection.db),
    trustedOrigins: allowedOrigins,

    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8, // assignment: "Minimum 8 characters"
      // Email verification + password reset intentionally disabled (assignment §3.1).
    },

    // Profile fields on the shared `user` collection (DATABASE_SCHEMA.md).
    additionalFields: {
      bloodGroup: {
        type: "string",
        required: true,
        validator: { input: z.enum(BLOOD_GROUPS) },
      },
      district: {
        type: "string",
        required: true,
        validator: { input: z.string().min(1).max(100) },
      },
      upazila: {
        type: "string",
        required: true,
        validator: { input: z.string().min(1).max(100) },
      },
      // Server-set only: never accepted from any request body.
      role: { type: "string", required: false, input: false },
      status: { type: "string", required: false, input: false },
    },

    // Defaults are injected here (not in the Mongoose schema): the adapter inserts
    // documents with the native driver, so Mongoose defaults never run.
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: { ...user, role: "donor", status: "active" },
          }),
        },
      },
    },

    // Production frontend (Vercel) and backend (Render) are cross-site:
    // session cookie must be SameSite=None; Secure (AUTHENTICATION_FLOW.md).
    ...(process.env.NODE_ENV === "production"
      ? { advanced: { defaultCookieAttributes: { sameSite: "none", secure: true } } }
      : {}),
  });

  return authInstance;
}
