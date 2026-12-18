import express from "express";
import cors from "cors";
import { rateLimit } from "express-rate-limit";
import { toNodeHandler } from "better-auth/node";

import { getAuth } from "./src/config/better-auth.js";

const app = express();

// Behind Render's proxy in production — required so rate limiting sees real client IPs.
if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

// Explicit origin whitelist + credentials — never a wildcard (SECURITY.md).
const allowedOrigins = [process.env.CLIENT_URL, "http://localhost:3000"].filter(Boolean);
app.use(cors({ origin: allowedOrigins, credentials: true }));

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

// Better Auth owns everything under /api/auth.
// Mounted BEFORE express.json() so it can read the raw body itself
// (official Better Auth + Express 5 guide; Express 5 wildcard = /*splat syntax).
let betterAuthHandler = null;
app.all("/api/auth/{*any}", (req, res) => {
  betterAuthHandler ??= toNodeHandler(getAuth());
  return betterAuthHandler(req, res);
});

// Body parsing for our own /api/v1 routes only — always after the Better Auth handler.
app.use(express.json());

// Health check (API_ENDPOINTS.md).
app.get("/api/v1/health", (req, res) => {
  res.status(200).json({ success: true, message: "ok" });
});

app.get("/", (req, res) => {
  res.send("Your server is work fine!");
});

export default app;
