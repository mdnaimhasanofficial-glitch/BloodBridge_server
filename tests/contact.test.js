/**
 * Contact module — API_ENDPOINTS.md § Contact, ROLE_PERMISSION_MATRIX rows 27–28,
 * VALIDATION.md § Contact, SECURITY.md (5 / 15 min rate limit).
 *
 * The rate-limiter store is per-process, so the POST tests below account for
 * every counted request in order (5 allowed, the 6th is 429).
 */
import "dotenv/config";

import { after, before, test } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

import app from "../app.js";
import { User } from "../src/modules/auth/auth.model.js";
import { Contact } from "../src/modules/contact/contact.model.js";

const SECRET = process.env.BETTER_AUTH_SECRET;
const runId = Date.now().toString(36);

const auth = (token) => ({ Authorization: `Bearer ${token}` });

const tokenFor = (user) =>
  jwt.sign({ sub: user._id.toString() }, SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });

const createUser = (name, email, extra = {}) =>
  User.create({
    name,
    email,
    bloodGroup: "O+",
    district: "Dhaka",
    upazila: "Mirpur",
    role: "donor",
    status: "active",
    ...extra,
  });

const validBody = (overrides = {}) => ({
  name: "Contact Sender",
  email: "sender@example.com",
  message: "Need help coordinating a blood request at Dhaka Medical College.",
  ...overrides,
});

let admin;
let donor;
let volunteer;
let blockedUser;
let adminToken;
let donorToken;
let volunteerToken;
let blockedToken;
let savedMailEnv;

const MAIL_ENV_KEYS = [
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_SECURE",
  "SMTP_USER",
  "SMTP_PASS",
  "CONTACT_EMAIL_TO",
];

before(async () => {
  // Never make real SMTP calls from API tests; email behavior is covered with
  // a mocked transport in tests/contact-email.test.js.
  savedMailEnv = Object.fromEntries(
    MAIL_ENV_KEYS.map((key) => [key, process.env[key]])
  );
  for (const key of MAIL_ENV_KEYS) delete process.env[key];

  await mongoose.connect(process.env.MONGO_URI, { dbName: "BloodBridge_test" });

  admin = await createUser("Contact Admin", `ctadmin-${runId}@test.local`, {
    role: "admin",
  });
  donor = await createUser("Contact Donor", `ctdonor-${runId}@test.local`);
  volunteer = await createUser("Contact Vol", `ctvol-${runId}@test.local`, {
    role: "volunteer",
  });
  blockedUser = await createUser("Contact Blocked", `ctblocked-${runId}@test.local`, {
    status: "blocked",
  });

  adminToken = tokenFor(admin);
  donorToken = tokenFor(donor);
  volunteerToken = tokenFor(volunteer);
  blockedToken = tokenFor(blockedUser);
});

after(async () => {
  for (const key of MAIL_ENV_KEYS) {
    if (savedMailEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedMailEnv[key];
  }
  await mongoose.disconnect();
});

// --- POST /contact (counted by the rate limiter) ------------------------------

test("POST /contact: invalid body → 400 with per-field errors, nothing saved", async () => {
  const beforeCount = await Contact.countDocuments();

  const res = await request(app)
    .post("/api/v1/contact")
    .send({ name: "A", email: "not-an-email", message: "Hi" });

  assert.equal(res.status, 400);
  assert.equal(res.body.success, false);
  assert.equal(res.body.message, "Invalid request data");
  const paths = res.body.errors.map((e) => e.path).sort();
  assert.deepEqual(paths, ["email", "message", "name"]);
  assert.equal(await Contact.countDocuments(), beforeCount);
});

test("POST /contact: unknown keys are stripped and the message is stored", async () => {
  const beforeCount = await Contact.countDocuments();

  const res = await request(app)
    .post("/api/v1/contact")
    .send(validBody({ role: "admin", status: "active", createdAt: "2000-01-01" }));

  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.success, true);
  assert.equal(res.body.message, "Message sent successfully");
  assert.equal(res.body.data.name, "Contact Sender");
  assert.equal(res.body.data.email, "sender@example.com");
  assert.equal(res.body.data.role, undefined);
  assert.equal(res.body.data.status, undefined);
  assert.equal(await Contact.countDocuments(), beforeCount + 1);

  const saved = await Contact.findById(res.body.data._id).lean();
  assert.ok(saved);
  assert.equal(saved.message, validBody().message);
  assert.ok(saved.createdAt instanceof Date);
});

// --- GET /contact (admin only) ------------------------------------------------

test("GET /contact: admin gets messages newest first; public can't read them", async () => {
  const older = await Contact.create(
    validBody({
      name: "Older Message",
      email: `older-${runId}@test.local`,
      message: "Earlier coordination question for the admin list.",
    })
  );
  // Ensure deterministic ordering regardless of same-millisecond timestamps.
  await Contact.collection.updateOne(
    { _id: older._id },
    { $set: { createdAt: new Date(Date.now() - 60_000) } }
  );

  const res = await request(app).get("/api/v1/contact").set(auth(adminToken));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.success, true);
  const { items } = res.body.data;
  assert.ok(Array.isArray(items));
  assert.ok(items.length >= 2);
  assert.ok(items.some((m) => m.name === "Older Message"));
  for (let i = 1; i < items.length; i++) {
    assert.ok(
      new Date(items[i - 1].createdAt).getTime() >= new Date(items[i].createdAt).getTime()
    );
  }

  const noJwt = await request(app).get("/api/v1/contact");
  const asDonor = await request(app).get("/api/v1/contact").set(auth(donorToken));
  const asVolunteer = await request(app)
    .get("/api/v1/contact")
    .set(auth(volunteerToken));
  const asBlocked = await request(app)
    .get("/api/v1/contact")
    .set(auth(blockedToken));

  assert.equal(noJwt.status, 401);
  assert.equal(asDonor.status, 403);
  assert.equal(asVolunteer.status, 403);
  assert.equal(asBlocked.status, 403);
});

// --- rate limit (continues the same process-wide POST budget) -----------------

test("POST /contact: 5 / 15 min budget blocks the 6th request (429)", async () => {
  // Requests 1–2 were consumed above; three more are still allowed.
  for (let i = 3; i <= 5; i++) {
    const res = await request(app)
      .post("/api/v1/contact")
      .send(validBody({ name: `Rate Tester ${i}` }));
    assert.equal(res.status, 201, `request ${i}: ${res.status} ${JSON.stringify(res.body)}`);
  }

  const beforeCount = await Contact.countDocuments();
  const blocked = await request(app).post("/api/v1/contact").send(validBody());
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.success, false);
  assert.match(blocked.body.message, /too many requests/i);
  assert.equal(await Contact.countDocuments(), beforeCount);
});
