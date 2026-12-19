/**
 * T-Auth — authentication & authorization (docs/TESTING.md).
 *
 * Runs in-process against `app` with supertest, connected to the disposable
 * `BloodBridge_test` database (never the dev data). Each file runs in its own
 * process, so the in-memory rate-limit store here is independent of
 * tests/ratelimit.test.js.
 *
 * Rate-limit budget: sign-up/sign-in share 10 requests / 15 min per IP in
 * this process — the suite deliberately stays at 8 (rate limiting itself is
 * covered in tests/ratelimit.test.js).
 */
import "dotenv/config";

import { after, before, test } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

import app from "../app.js";
import { User } from "../src/modules/auth/auth.model.js";
import { authenticate } from "../src/middleware/auth.middleware.js";
import authorize from "../src/middleware/authorize.middleware.js";

const ORIGIN = process.env.CLIENT_URL; // http://localhost:3000
const SECRET = process.env.BETTER_AUTH_SECRET;
const runId = Date.now().toString(36);
const donorEmail = `donor-${runId}@test.local`;
const password = "Passw0rd!123";

let donor; // the donor created by T-Auth-1 (DB document)
let donorToken; // HS256 token for that donor (as POST /api/auth/jwt issues it)
let blockedToken;
let wrongPasswordCode;

// Separate cookie jars: registration and login are different flows.
const donorAgent = request.agent(app);
const loginAgent = request.agent(app);

before(async () => {
  await mongoose.connect(process.env.MONGO_URI, { dbName: "BloodBridge_test" });
});

after(async () => {
  await mongoose.disconnect();
});

/** Run a middleware as (req, res, next) and capture what next() received. */
function runMw(middleware, authorization) {
  const req = { headers: authorization ? { authorization } : {} };
  return new Promise((resolve) => {
    middleware(req, {}, (err) => resolve({ err, req }));
  });
}

// --- smoke / envelope -------------------------------------------------------

test("health endpoint answers with the standard envelope", async () => {
  const res = await request(app).get("/api/v1/health");
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
});

test("unknown /api/v1 route → standard 404 envelope", async () => {
  const res = await request(app).get("/api/v1/nope");
  assert.equal(res.status, 404);
  assert.equal(res.body.success, false);
  assert.equal(res.body.message, "Route not found");
});

// --- registration -----------------------------------------------------------

test("T-Auth-1: registers a new donor with full fields (role/status server-set)", async () => {
  const res = await donorAgent.post("/api/auth/sign-up/email").send({
    name: "Test Donor",
    email: donorEmail,
    password,
    bloodGroup: "O+",
    district: "Dhaka",
    upazila: "Mirpur",
  });
  assert.equal(
    res.status,
    200,
    `sign-up failed: ${res.status} ${JSON.stringify(res.body)}`
  );

  const saved = await User.findOne({ email: donorEmail }).lean();
  assert.ok(saved, "user must be stored");
  assert.equal(saved.role, "donor");
  assert.equal(saved.status, "active");
  assert.equal(saved.name, "Test Donor");
  assert.equal(saved.district, "Dhaka");
  assert.equal(saved.bloodGroup, "O+");
  donor = saved;
});

test("T-Auth-1b: role/status in the sign-up body are never accepted", async () => {
  const email = `injector-${runId}@test.local`;
  const res = await request(app).post("/api/auth/sign-up/email").send({
    name: "Role Injector",
    email,
    password,
    bloodGroup: "A+",
    district: "Dhaka",
    upazila: "Dhanmondi",
    role: "admin",
    status: "blocked",
  });

  // API_ENDPOINTS.md: input:false → 400 for role/status.
  assert.equal(res.status, 400, `documented 400, got ${res.status} ${JSON.stringify(res.body)}`);

  const saved = await User.findOne({ email }).lean();
  if (saved) {
    assert.equal(saved.role, "donor");
    assert.equal(saved.status, "active");
  }
});

test("T-Auth-1c: duplicate email → 422 with Better Auth's own error format", async () => {
  const res = await request(app).post("/api/auth/sign-up/email").send({
    name: "Test Donor",
    email: donorEmail,
    password,
    bloodGroup: "O+",
    district: "Dhaka",
    upazila: "Mirpur",
  });
  assert.equal(res.status, 422, JSON.stringify(res.body));
  assert.match(
    String(res.body?.code ?? res.body?.message ?? ""),
    /ALREADY_EXISTS/i
  );
});

test("invalid email at sign-up → 400", async () => {
  const res = await request(app).post("/api/auth/sign-up/email").send({
    name: "Bad Email",
    email: "not-an-email",
    password,
    bloodGroup: "O+",
    district: "Dhaka",
    upazila: "Mirpur",
  });
  assert.equal(res.status, 400);
});

test("missing required field (bloodGroup) at sign-up → 400", async () => {
  const res = await request(app).post("/api/auth/sign-up/email").send({
    name: "No Blood Group",
    email: `nog-${runId}@test.local`,
    password,
    district: "Dhaka",
    upazila: "Mirpur",
  });
  assert.equal(res.status, 400);
});

// --- login ------------------------------------------------------------------

test("T-Auth: valid login starts a session (cookie set)", async () => {
  const res = await loginAgent
    .post("/api/auth/sign-in/email")
    .send({ email: donorEmail, password });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const cookie = (res.headers["set-cookie"] ?? []).join(";");
  assert.match(cookie, /session/i, "session cookie must be set");
});

test("login with wrong password → 401", async () => {
  const res = await request(app)
    .post("/api/auth/sign-in/email")
    .send({ email: donorEmail, password: "WrongPass123!" });
  assert.equal(res.status, 401);
  wrongPasswordCode = res.body?.code;
});

test("login with unknown email → 401, same error as wrong password", async () => {
  const res = await request(app)
    .post("/api/auth/sign-in/email")
    .send({ email: `ghost-${runId}@test.local`, password });
  assert.equal(res.status, 401);
  assert.equal(
    res.body?.code,
    wrongPasswordCode,
    "identical error prevents account enumeration"
  );
});

// --- JWT exchange + /me -----------------------------------------------------

test("session cookie exchanges for an HS256 JWT; /me returns the profile", async () => {
  const ex = await donorAgent.post("/api/auth/jwt").set("Origin", ORIGIN).send({});
  assert.equal(ex.status, 200, JSON.stringify(ex.body));
  assert.equal(ex.body.success, true);
  donorToken = ex.body.data.token;
  assert.ok(donorToken, "token must be returned");

  // Documented contract: HS256, 1h TTL, payload { sub } only.
  const decoded = jwt.verify(donorToken, SECRET, { algorithms: ["HS256"] });
  assert.equal(decoded.sub, donor._id.toString());
  assert.equal(decoded.exp - decoded.iat, 3600);

  const me = await request(app)
    .get("/api/v1/auth/me")
    .set("Authorization", `Bearer ${donorToken}`);
  assert.equal(me.status, 200, JSON.stringify(me.body));
  assert.equal(me.body.success, true);

  const data = me.body.data;
  assert.deepEqual(
    Object.keys(data).sort(),
    [
      "bloodGroup",
      "district",
      "email",
      "id",
      "image",
      "name",
      "role",
      "status",
      "upazila",
    ].sort()
  );
  assert.equal(data.id, donor._id.toString());
  assert.equal(data.role, "donor");
  assert.equal(data.status, "active");
  assert.equal(data.image, null);
});

test("T-Auth-2: /me without a token → 401", async () => {
  const res = await request(app).get("/api/v1/auth/me");
  assert.equal(res.status, 401);
  assert.equal(res.body.success, false);
});

test("/me with a malformed token → 401", async () => {
  const res = await request(app)
    .get("/api/v1/auth/me")
    .set("Authorization", "Bearer not.a.jwt");
  assert.equal(res.status, 401);
});

test("/me with a wrong-secret token → 401", async () => {
  const token = jwt.sign({ sub: donor._id.toString() }, "wrong-secret", {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  const res = await request(app)
    .get("/api/v1/auth/me")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(res.status, 401);
});

test("/me with an expired token → 401", async () => {
  const token = jwt.sign(
    { sub: donor._id.toString(), exp: Math.floor(Date.now() / 1000) - 60 },
    SECRET,
    { algorithm: "HS256" }
  );
  const res = await request(app)
    .get("/api/v1/auth/me")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(res.status, 401);
});

test("/me with a valid token but unknown user → 401", async () => {
  const token = jwt.sign(
    { sub: new mongoose.Types.ObjectId().toString() },
    SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );
  const res = await request(app)
    .get("/api/v1/auth/me")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(res.status, 401);
});

test("/me with a malformed subject (non-ObjectId) → 401, not 500", async () => {
  const token = jwt.sign({ sub: "not-an-object-id" }, SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });
  const res = await request(app)
    .get("/api/v1/auth/me")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(res.status, 401);
});

// --- account status verification -------------------------------------------

test("blocked user can still read /me with status=blocked", async () => {
  const blocked = await User.create({
    name: "Blocked Bob",
    email: `blocked-${runId}@test.local`,
    bloodGroup: "B+",
    district: "Chattogram",
    upazila: "Pahartali",
    role: "donor",
    status: "blocked",
  });
  blockedToken = jwt.sign({ sub: blocked._id.toString() }, SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });

  const res = await request(app)
    .get("/api/v1/auth/me")
    .set("Authorization", `Bearer ${blockedToken}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.data.status, "blocked");
});

test("strict authenticate rejects a blocked user with 403", async () => {
  const { err } = await runMw(authenticate, `Bearer ${blockedToken}`);
  assert.equal(err?.statusCode, 403);
  assert.equal(err?.message, "Account blocked");
});

// --- role verification ------------------------------------------------------

test("authenticate derives role/status from the DB, never from the token", async () => {
  const vol = await User.create({
    name: "Volunteer Vera",
    email: `vol-${runId}@test.local`,
    bloodGroup: "AB-",
    district: "Sylhet",
    upazila: "Zindabazar",
    role: "volunteer",
    status: "active",
  });
  // Token FORGES role:admin — the DB value must win.
  const token = jwt.sign({ sub: vol._id.toString(), role: "admin" }, SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });

  const { err, req } = await runMw(authenticate, `Bearer ${token}`);
  assert.equal(err, undefined);
  assert.equal(req.user.id, vol._id.toString());
  assert.equal(req.user.role, "volunteer");
  assert.equal(req.user.status, "active");
});

test("authorize passes when the role is allowed", async () => {
  const { err } = await new Promise((resolve) => {
    authorize("admin")({ user: { role: "admin" } }, {}, (e) => resolve({ err: e }));
  });
  assert.equal(err, undefined);
});

test("authorize blocks a non-matching role with 403", async () => {
  const { err } = await new Promise((resolve) => {
    authorize("admin")({ user: { role: "volunteer" } }, {}, (e) => resolve({ err: e }));
  });
  assert.equal(err?.statusCode, 403);
  assert.equal(err?.message, "Forbidden");
});

test("authorize without an authenticated user → 401", async () => {
  const { err } = await new Promise((resolve) => {
    authorize("admin")({}, {}, (e) => resolve({ err: e }));
  });
  assert.equal(err?.statusCode, 401);
});

// --- CSRF origin check (SECURITY.md) ----------------------------------------

test("CSRF: cookie-bearing /jwt without Origin → 403", async () => {
  const res = await donorAgent.post("/api/auth/jwt").send({});
  assert.equal(res.status, 403);
  assert.match(String(res.body?.code ?? res.body?.message ?? ""), /ORIGIN/i);
});

test("CSRF: cookie-bearing /jwt with foreign Origin → 403", async () => {
  const res = await donorAgent
    .post("/api/auth/jwt")
    .set("Origin", "http://evil.example")
    .send({});
  assert.equal(res.status, 403);
  assert.match(String(res.body?.code ?? res.body?.message ?? ""), /ORIGIN/i);
});

// --- logout ------------------------------------------------------------------

test("logout destroys the session: no fresh JWT afterwards", async () => {
  // loginAgent still holds the session created by the valid-login test.
  const beforeOut = await loginAgent
    .post("/api/auth/jwt")
    .set("Origin", ORIGIN)
    .send({});
  assert.equal(beforeOut.status, 200);

  const out = await loginAgent
    .post("/api/auth/sign-out")
    .set("Origin", ORIGIN)
    .send({});
  assert.equal(out.status, 200, JSON.stringify(out.body));

  const afterOut = await loginAgent
    .post("/api/auth/jwt")
    .set("Origin", ORIGIN)
    .send({});
  assert.equal(afterOut.status, 401, "session must be gone after sign-out");

  const sess = await loginAgent.get("/api/auth/get-session");
  assert.ok(
    sess.status === 401 || !sess.body?.session,
    `get-session must not report a session (got ${sess.status})`
  );
});

// --- CORS --------------------------------------------------------------------

test("CORS: preflight from the allowed origin advertises credentials", async () => {
  const res = await request(app)
    .options("/api/v1/auth/me")
    .set("Origin", ORIGIN)
    .set("Access-Control-Request-Method", "GET")
    .set("Access-Control-Request-Headers", "authorization");
  assert.ok([200, 204].includes(res.status), `preflight status ${res.status}`);
  assert.equal(res.headers["access-control-allow-origin"], ORIGIN);
  assert.equal(res.headers["access-control-allow-credentials"], "true");
});

test("CORS: unknown origin gets no CORS headers", async () => {
  const res = await request(app)
    .get("/api/v1/auth/me")
    .set("Origin", "http://evil.example");
  assert.equal(res.headers["access-control-allow-origin"], undefined);
});
