/**
 * Regression: Render deployment with NODE_ENV accidentally left as development.
 *
 * Render sets RENDER=true. The backend must still use production cookies
 * (__Secure- prefix, Secure, SameSite=None) and strict CORS so the Vercel
 * frontend can complete login → session → JWT → /auth/me.
 */
import "dotenv/config";

import { after, before, test } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";
import mongoose from "mongoose";

const ORIGIN = process.env.CLIENT_URL;
const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const email = `render-cookie-${runId}@test.local`;
const password = "Passw0rd!123";

let app;

before(async () => {
  process.env.NODE_ENV = "development";
  process.env.RENDER = "true";
  await mongoose.connect(process.env.MONGO_URI, { dbName: "BloodBridge_test" });
  ({ default: app } = await import(
    `../app.js?render-cookie=${Date.now()}`
  ));
});

after(async () => {
  const db = mongoose.connection.db;
  const user = await db.collection("user").findOne({ email });
  if (user) {
    await db.collection("session").deleteMany({ userId: user._id });
    await db.collection("account").deleteMany({ userId: user._id });
    await db.collection("user").deleteOne({ _id: user._id });
  }
  await mongoose.disconnect();
});

test("Render runtime ignores wrong NODE_ENV for secure cookies, CORS, and login flow", async () => {
  const preflight = await request(app)
    .options("/api/v1/auth/me")
    .set("Origin", "http://localhost:3000")
    .set("Access-Control-Request-Method", "GET");
  assert.equal(preflight.headers["access-control-allow-origin"], undefined);

  const signUp = await request(app)
    .post("/api/auth/sign-up/email")
    .set("Origin", ORIGIN)
    .send({
      name: "Render Cookie Test",
      email,
      password,
      bloodGroup: "O+",
      district: "Dhaka",
      upazila: "Mirpur",
    });
  assert.equal(signUp.status, 200, JSON.stringify(signUp.body));

  const login = await request(app)
    .post("/api/auth/sign-in/email")
    .set("Origin", ORIGIN)
    .send({ email, password });
  assert.equal(login.status, 200, JSON.stringify(login.body));

  const setCookies = login.headers["set-cookie"] ?? [];
  const sessionCookie = setCookies.find((cookie) =>
    /^__Secure-better-auth\.session_token=/.test(cookie)
  );
  assert.ok(sessionCookie, "production session cookie must be set");
  assert.match(sessionCookie, /;\s*Secure/i);
  assert.match(sessionCookie, /;\s*SameSite=None/i);
  assert.match(sessionCookie, /;\s*HttpOnly/i);

  const cookieHeader = setCookies
    .map((cookie) => cookie.split(";")[0])
    .join("; ");

  const session = await request(app)
    .get("/api/auth/get-session")
    .set("Origin", ORIGIN)
    .set("Cookie", cookieHeader);
  assert.equal(session.status, 200, JSON.stringify(session.body));
  assert.equal(session.body?.user?.email, email);
  assert.ok(session.body?.session, "session must be retrievable with the cookie");

  const jwtRes = await request(app)
    .post("/api/auth/jwt")
    .set("Origin", ORIGIN)
    .set("Cookie", cookieHeader)
    .send({});
  assert.equal(jwtRes.status, 200, JSON.stringify(jwtRes.body));
  const token = jwtRes.body?.data?.token;
  assert.ok(token, "JWT must be issued from the session cookie");

  const me = await request(app)
    .get("/api/v1/auth/me")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(me.status, 200, JSON.stringify(me.body));
  assert.equal(me.body.data.email, email);
  assert.equal(me.body.data.role, "donor");
  assert.equal(me.body.data.status, "active");

  const signOut = await request(app)
    .post("/api/auth/sign-out")
    .set("Origin", ORIGIN)
    .set("Cookie", cookieHeader)
    .send({});
  assert.equal(signOut.status, 200, JSON.stringify(signOut.body));

  const cleared = (signOut.headers["set-cookie"] ?? []).find((cookie) =>
    /^__Secure-better-auth\.session_token=/.test(cookie)
  );
  assert.ok(cleared, "session cookie must be cleared");
  assert.match(cleared, /Max-Age=0/i);
  assert.match(cleared, /;\s*SameSite=None/i);

  const afterSignOut = await request(app)
    .get("/api/auth/get-session")
    .set("Origin", ORIGIN)
    .set("Cookie", cookieHeader);
  assert.equal(afterSignOut.status, 200);
  assert.equal(afterSignOut.body, null);
});
