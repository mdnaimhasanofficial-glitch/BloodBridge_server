import mongoose from "mongoose";

import { connectDB } from "./db.js";
import { getAuth } from "./better-auth.js";
import { validateEnvironment } from "./validate-env.js";

let readyPromise = null;

async function prepare() {
  // Callers that already own the connection (server.js on Render/local, or
  // test suites connecting to BloodBridge_test) skip validation so tests can
  // exercise production cookie rules without production HTTPS origins.
  if (mongoose.connection.readyState !== 1) {
    const envErrors = validateEnvironment();
    if (envErrors.length > 0) {
      const error = new Error("Invalid environment configuration");
      error.details = envErrors;
      throw error;
    }
    await connectDB();
  }

  getAuth();
}

/**
 * Shared boot sequence for long-running servers and Vercel Functions.
 * Runs once per warm instance; failed attempts are retried on the next request.
 */
export function ensureReady() {
  if (!readyPromise) {
    readyPromise = prepare().catch((error) => {
      readyPromise = null;
      throw error;
    });
  }
  return readyPromise;
}

/** Logs variable names only for env errors — never values/secrets. */
export function reportStartupError(error) {
  if (Array.isArray(error?.details)) {
    console.error("Invalid environment configuration:");
    for (const message of error.details) console.error(`- ${message}`);
    return;
  }
  console.error("Server initialization failed:", error?.message || "Unknown error");
}
