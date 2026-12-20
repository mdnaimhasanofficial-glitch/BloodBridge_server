/**
 * Funding create-session rate limit (SECURITY.md: 10 / 15 min per IP).
 * Kept in its own file/process so the in-memory store is fresh and cannot
 * consume the budget used by tests/funding.test.js.
 */
import "dotenv/config";

import { test } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";

import app from "../app.js";

test("POST /funding/create-session: 10 / 15 min budget blocks the 11th request (429)", async () => {
  const statuses = [];

  for (let i = 0; i < 11; i++) {
    const res = await request(app)
      .post("/api/v1/funding/create-session")
      .send({ amount: 50 });
    statuses.push(res.status);
  }

  // Unauthenticated requests still count toward the limiter, so the first
  // 10 pass the limiter and fail auth (401) — the 11th is 429 before auth.
  assert.ok(
    statuses.slice(0, 10).every((status) => status === 401),
    `first 10 requests must pass the limiter (401), got: ${statuses.join(",")}`
  );
  assert.equal(statuses[10], 429, "11th request must be rate limited");

  const blocked = await request(app)
    .post("/api/v1/funding/create-session")
    .send({ amount: 50 });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.success, false);
  assert.match(blocked.body.message, /too many requests/i);
});
