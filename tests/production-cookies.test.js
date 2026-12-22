/**
 * Production cookie regression test.
 *
 * The frontend (Vercel) and backend (Render) are on different sites, so the
 * Better Auth session cookie must be `__Secure-` prefixed with
 * `Secure; SameSite=None; HttpOnly`. Without `NODE_ENV=production`, Better
 * Auth falls back to `SameSite=Lax` and login "succeeds" while every follow-up
 * session/profile request is unauthenticated.
 */
import "dotenv/config";

import { after, before, test } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";
import mongoose from "mongoose";

let prodApp;

before(async () => {
  await mongoose.connect(process.env.MONGO_URI, { dbName: "BloodBridge_test" });
  process.env.NODE_ENV = "production";
  ({ default: prodApp } = await import(`../app.js?production-cookie=${Date.now()}`));
});

after(async () => {
  await mongoose.disconnect();
});

test("production Better Auth cookies are Secure; SameSite=None with __Secure- prefix", async () => {
  const res = await request(prodApp)
    .post("/api/auth/sign-out")
    .set("Origin", process.env.CLIENT_URL)
    .send({});

  assert.equal(res.status, 200);

  const cookies = res.headers["set-cookie"] ?? [];
  const sessionCookie = cookies.find((cookie) =>
    /better-auth\.session_token=/.test(cookie)
  );

  assert.ok(sessionCookie, "session cookie must be cleared/set");
  assert.match(sessionCookie, /^__Secure-better-auth\.session_token=/);
  assert.match(sessionCookie, /;\s*Secure/i);
  assert.match(sessionCookie, /;\s*SameSite=None/i);
  assert.match(sessionCookie, /;\s*HttpOnly/i);
});
