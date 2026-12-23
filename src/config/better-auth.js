import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { toNodeHandler } from "better-auth/node";
import { createAuthEndpoint, sessionMiddleware } from "better-auth/api";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { z } from "zod";

import { isProductionRuntime } from "./runtime.js";

const bloodGroups = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

/**
 * POST /api/auth/jwt
 *
 * Better Auth 1.7.x's built-in `jwt()` plugin only issues asymmetric tokens
 * (EdDSA/RS256/ES256) — it cannot produce the HS256 token signed with
 * BETTER_AUTH_SECRET that the approved docs require. This plugin keeps the
 * documented contract (path, algorithm, secret, 1h TTL, `{ sub }` payload)
 * while Better Auth still owns passwords, sessions and cookies.
 *
 * See docs/OPEN_QUESTIONS.md ("JWT issuance deviation").
 */
const apiJwtPlugin = () => ({
  id: "api-jwt",
  endpoints: {
    getToken: createAuthEndpoint(
      "/jwt",
      { method: "POST", requireHeaders: true, use: [sessionMiddleware] },
      async (ctx) => {
        const { user } = ctx.context.session;
        const token = jwt.sign(
          { sub: user.id },
          process.env.BETTER_AUTH_SECRET,
          { algorithm: "HS256", expiresIn: "1h" }
        );
        return ctx.json({
          success: true,
          message: "Token issued successfully",
          data: { token },
        });
      }
    ),
  },
});

let authInstance;

/**
 * Built on first request instead of at import time: `app.js` is evaluated
 * before `server.js` calls connectDB(), so the Mongoose client does not
 * exist yet when the module loads.
 */
export function getAuth() {
  if (authInstance) return authInstance;

  const client = mongoose.connection.getClient();
  // Use mongoose's connected Db (not client.db(), which falls back to the
  // connection-string default) so Better Auth and our Mongoose models can
  // never end up on different databases — e.g. tests that override dbName.
  const db = mongoose.connection.db;
  if (!client || !db) throw new Error("MongoDB is not connected yet");

  const isProduction = isProductionRuntime();

  authInstance = betterAuth({
    baseURL: process.env.BETTER_AUTH_URL || undefined,
    database: mongodbAdapter(db, { client }),
    trustedOrigins: [process.env.CLIENT_URL].filter(Boolean),
    advanced: {
      // Production frontend and backend are separate HTTPS origins
      // (e.g. two Vercel projects or Vercel + Render), so session cookies
      // must be sent on cross-site credentialed requests.
      useSecureCookies: isProduction,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: isProduction ? "none" : "lax",
        secure: isProduction,
        path: "/",
      },
    },
    emailAndPassword: { enabled: true, requireEmailVerification: false },
    user: {
      additionalFields: {
        bloodGroup: {
          type: "string",
          required: true,
          validator: { input: z.enum(bloodGroups) },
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
        // Server-set only: a sign-up body carrying either is rejected (400),
        // and the real values are injected by the hook below.
        role: { type: "string", required: false, input: false },
        status: { type: "string", required: false, input: false },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: { ...user, role: "donor", status: "active" },
          }),
        },
      },
    },
    plugins: [apiJwtPlugin()],
  });

  return authInstance;
}

let nodeHandler;

/** Mounted at `/api/auth/{*any}` in app.js, before express.json(). */
export function authHandler(req, res) {
  nodeHandler ??= toNodeHandler(getAuth());
  return nodeHandler(req, res);
}
