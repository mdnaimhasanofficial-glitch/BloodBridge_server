/**
 * Rate limiting for sign-up/sign-in (SECURITY.md: shared 10 / 15 min budget
 * per IP). Kept in its own file so it runs in its own process — the in-memory
 * store is per-process, so burning the budget here can never affect
 * tests/auth.test.js.
 */
import "dotenv/config";

import { after, before, test } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";
import mongoose from "mongoose";

import app from "../app.js";

before(async () => {
  // Better Auth builds its config on first request and needs a live client.
  await mongoose.connect(process.env.MONGO_URI, { dbName: "BloodBridge_test" });
});

after(async () => {
  await mongoose.disconnect();
});

test("shared 10/15-min budget blocks the 11th sign-up, and sign-in shares it", async () => {
  const statuses = [];
  for (let i = 0; i < 11; i++) {
    const res = await request(app)
      .post("/api/auth/sign-up/email")
      .send({ email: "invalid", password: "x" });
    statuses.push(res.status);
  }

  assert.ok(
    statuses.slice(0, 10).every((s) => s !== 429),
    `first 10 requests must pass the limiter, got: ${statuses.join(",")}`
  );
  assert.equal(statuses[10], 429, "11th request must be rate limited");

  // The sign-in route is mounted with the same limiter → shared budget.
  const signIn = await request(app)
    .post("/api/auth/sign-in/email")
    .send({ email: "invalid", password: "x" });
  assert.equal(signIn.status, 429);
  assert.equal(signIn.body.success, false);
  assert.match(signIn.body.message, /too many requests/i);
});
