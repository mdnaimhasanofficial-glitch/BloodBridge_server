import express from "express";
import cors from "cors";
import { rateLimit } from "express-rate-limit";

import { authHandler } from "./src/config/better-auth.js";
import { ensureReady, reportStartupError } from "./src/config/bootstrap.js";
import { isProductionRuntime } from "./src/config/runtime.js";
import authRoutes from "./src/modules/auth/auth.routes.js";
import usersRoutes from "./src/modules/users/users.routes.js";
import donationsRoutes from "./src/modules/donations/donations.routes.js";
import dashboardRoutes from "./src/modules/dashboard/dashboard.routes.js";
import contactRoutes from "./src/modules/contact/contact.routes.js";
import chatbotRoutes from "./src/modules/chatbot/chatbot.routes.js";
import fundingRoutes from "./src/modules/funding/funding.routes.js";
import statsRoutes from "./src/modules/stats/stats.routes.js";
import { webhookController as fundingWebhookController } from "./src/modules/funding/funding.controller.js";
import { errorHandler, notFound } from "./src/middleware/error.middleware.js";

const app = express();
const isProduction = isProductionRuntime();

// Behind Vercel/Render's proxy in production — required so rate limiting sees real client IPs.
if (isProduction) {
  app.set("trust proxy", 1);
}

// Explicit origin whitelist + credentials — never a wildcard (SECURITY.md).
// Localhost is a development convenience only; production allows CLIENT_URL.
const devOrigins =
  isProduction ? [] : ["https://blood-bridge-client-eight.vercel.app"];
const allowedOrigins = [
  ...new Set([process.env.CLIENT_URL, ...devOrigins].filter(Boolean)),
];
app.use(cors({ origin: allowedOrigins, credentials: true }));

// Vercel Functions invoke the exported app directly (server.js does not run),
// so lazily validate env, reuse the MongoDB connection, and initialize Better
// Auth once per warm instance before any route touches the database.
// OPTIONS preflight is already answered by cors() above.
if (isProduction) {
  app.use(async (req, res, next) => {
    try {
      await ensureReady();
      next();
    } catch (error) {
      reportStartupError(error);
      res.status(503).json({ success: false, message: "Service unavailable" });
    }
  });
}

// Rate limit sign-up/sign-in only: 10 requests / 15 min per IP (SECURITY.md).
// get-session/jwt stay unlimited so normal page loads are never locked out.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: "Too many requests. Please try again later.",
    });
  },
});
app.post("/api/auth/sign-up/email", authLimiter);
app.post("/api/auth/sign-in/email", authLimiter);

// Public forms: SECURITY.md — contact 5 / 15 min, chatbot 20 / 15 min per IP.
const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: "Too many requests. Please try again later.",
    });
  },
});
const chatbotLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: "Too many requests. Please try again later.",
    });
  },
});
app.post("/api/v1/contact", contactLimiter);
app.post("/api/v1/chatbot", chatbotLimiter);

// Funding checkout: SECURITY.md — 10 / 15 min per IP.
const fundingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: "Too many requests. Please try again later.",
    });
  },
});
app.post("/api/v1/funding/create-session", fundingLimiter);

// Confirm reads Stripe's session state on redirect; 20 / 15 min per IP.
const fundingConfirmLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: "Too many requests. Please try again later.",
    });
  },
});
app.post("/api/v1/funding/confirm", fundingConfirmLimiter);

// Stripe webhook must receive the RAW body for signature verification
// (PAYMENT_STRIPE.md), so it is mounted before express.json().
app.post(
  "/api/v1/funding/webhook",
  express.raw({ type: "application/json" }),
  fundingWebhookController
);

// Our token exchange (POST /api/auth/jwt) is a Better Auth plugin endpoint,
// so it is served by the same handler below — no separate router.

// Better Auth owns everything under /api/auth (sign-up, sign-in, session, jwt).
// Mounted BEFORE express.json() so it can read the raw body itself
// (official Better Auth + Express 5 guide; Express 5 wildcard = /*splat syntax).
app.all("/api/auth/{*any}", (req, res) => authHandler(req, res));

// Body parsing for our own /api/v1 routes only — always after the Better Auth handler.
app.use(express.json());

// Health check (API_ENDPOINTS.md).
app.get("/api/v1/health", (req, res) => {
  res.status(200).json({ success: true, message: "ok" });
});

// Our protected API surface (standard { success, message, data } format).
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/users", usersRoutes);
app.use("/api/v1/donations", donationsRoutes);
app.use("/api/v1/dashboard", dashboardRoutes);
app.use("/api/v1/contact", contactRoutes);
app.use("/api/v1/chatbot", chatbotRoutes);
app.use("/api/v1/funding", fundingRoutes);
app.use("/api/v1/stats", statsRoutes);

app.get("/", (req, res) => {
  res.send("Your server is work fine!");
});

// Unknown /api/v1 route → JSON 404, then the single global error formatter.
app.use("/api/v1", notFound);
app.use(errorHandler);

export default app;
