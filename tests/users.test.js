/**
 * Users/Profile module — PATCH /api/v1/users/profile + GET /api/v1/auth/me
 * (API_ENDPOINTS.md Users section, VALIDATION.md updateProfileSchema,
 * ROLE_PERMISSION_MATRIX, BUSINESS_LOGIC blocked rule).
 *
 * Runs in-process with supertest against the disposable BloodBridge_test DB.
 * No sign-up/sign-in requests are made (users are created directly and JWTs
 * minted locally), so the shared 10/15-min auth rate-limit budget is untouched.
 */
import "dotenv/config";

import { after, before, test } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

import app from "../app.js";
import { User } from "../src/modules/auth/auth.model.js";

const SECRET = process.env.BETTER_AUTH_SECRET;
const runId = Date.now().toString(36);

const tokenFor = (user) =>
  jwt.sign({ sub: user._id.toString() }, SECRET, {
    algorithm: "HS256",
    expiresIn: "1h",
  });

let userA; // the profile owner
let userB; // the "other user" nobody may touch
let blockedUser;
let aToken;
let bToken;
let blockedToken;

before(async () => {
  await mongoose.connect(process.env.MONGO_URI, { dbName: "BloodBridge_test" });

  userA = await User.create({
    name: "Profile Owner",
    email: `owner-${runId}@test.local`,
    bloodGroup: "O+",
    district: "Dhaka",
    upazila: "Mirpur",
    role: "donor",
    status: "active",
  });
  userB = await User.create({
    name: "Other User",
    email: `other-${runId}@test.local`,
    bloodGroup: "A+",
    district: "Chattogram",
    upazila: "Pahartali",
    role: "donor",
    status: "active",
  });
  blockedUser = await User.create({
    name: "Blocked Bob",
    email: `blocked-${runId}@test.local`,
    bloodGroup: "B+",
    district: "Sylhet",
    upazila: "Zindabazar",
    role: "donor",
    status: "blocked",
  });

  aToken = tokenFor(userA);
  bToken = tokenFor(userB);
  blockedToken = tokenFor(blockedUser);
});

after(async () => {
  await mongoose.disconnect();
});

// --- read --------------------------------------------------------------------

test("GET /me: valid authentication returns the full profile", async () => {
  const res = await request(app)
    .get("/api/v1/auth/me")
    .set("Authorization", `Bearer ${aToken}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.deepEqual(
    Object.keys(res.body.data).sort(),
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
  assert.equal(res.body.data.id, userA._id.toString());
  assert.equal(res.body.data.email, userA.email);
});

test("GET /me: without authentication → 401", async () => {
  const res = await request(app).get("/api/v1/auth/me");
  assert.equal(res.status, 401);
  assert.equal(res.body.success, false);
});

// --- update: happy path -------------------------------------------------------

test("PATCH /profile: valid data updates name, blood group and location", async () => {
  const res = await request(app)
    .patch("/api/v1/users/profile")
    .set("Authorization", `Bearer ${aToken}`)
    .send({
      name: "Profile Owner II",
      bloodGroup: "AB-",
      district: "Sylhet",
      upazila: "Zindabazar",
    });

  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.success, true);
  assert.equal(res.body.message, "Profile updated successfully");
  assert.equal(res.body.data.name, "Profile Owner II");
  assert.equal(res.body.data.bloodGroup, "AB-");
  assert.equal(res.body.data.district, "Sylhet");
  assert.equal(res.body.data.upazila, "Zindabazar");
  // untouched fields survive
  assert.equal(res.body.data.email, userA.email);
  assert.equal(res.body.data.role, "donor");
  assert.equal(res.body.data.status, "active");

  const saved = await User.findById(userA._id).lean();
  assert.equal(saved.name, "Profile Owner II");
  assert.equal(saved.bloodGroup, "AB-");
});

// --- update: invalid data -----------------------------------------------------

test("PATCH /profile: invalid blood group → 400 with field errors", async () => {
  const res = await request(app)
    .patch("/api/v1/users/profile")
    .set("Authorization", `Bearer ${aToken}`)
    .send({ bloodGroup: "X+" });
  assert.equal(res.status, 400);
  assert.equal(res.body.success, false);
  assert.equal(res.body.errors?.[0]?.path, "bloodGroup");
});

test("PATCH /profile: name shorter than 2 chars → 400", async () => {
  const res = await request(app)
    .patch("/api/v1/users/profile")
    .set("Authorization", `Bearer ${aToken}`)
    .send({ name: "A" });
  assert.equal(res.status, 400);
  assert.equal(res.body.errors?.[0]?.path, "name");
});

test("PATCH /profile: empty district → 400", async () => {
  const res = await request(app)
    .patch("/api/v1/users/profile")
    .set("Authorization", `Bearer ${aToken}`)
    .send({ district: "" });
  assert.equal(res.status, 400);
});

// --- avatar -------------------------------------------------------------------

test("PATCH /profile: invalid avatar URL → 400 (upload itself is client-side ImageBB)", async () => {
  const res = await request(app)
    .patch("/api/v1/users/profile")
    .set("Authorization", `Bearer ${aToken}`)
    .send({ image: "not-a-url" });
  assert.equal(res.status, 400);
  assert.equal(res.body.errors?.[0]?.path, "image");
});

test("PATCH /profile: valid avatar URL is stored and returned", async () => {
  const url = `https://i.ibb.co/${runId}/avatar.png`;
  const res = await request(app)
    .patch("/api/v1/users/profile")
    .set("Authorization", `Bearer ${aToken}`)
    .send({ image: url });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.data.image, url);
});

// --- email is non-editable ----------------------------------------------------

test("PATCH /profile: email in the body is stripped — address never changes", async () => {
  const res = await request(app)
    .patch("/api/v1/users/profile")
    .set("Authorization", `Bearer ${aToken}`)
    .send({ email: `hacked-${runId}@evil.example` });

  // email is not a schema key → stripped → no-op update, still 200
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.data.email, userA.email);

  const saved = await User.findById(userA._id).lean();
  assert.equal(saved.email, userA.email);
});

// --- cannot touch another user's profile --------------------------------------

test("PATCH /profile: another user's id/role/status in the body are ignored", async () => {
  const res = await request(app)
    .patch("/api/v1/users/profile")
    .set("Authorization", `Bearer ${aToken}`)
    .send({
      id: userB._id.toString(),
      _id: userB._id.toString(),
      name: "Attacker Name",
      role: "admin",
      status: "blocked",
    });

  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.data.name, "Attacker Name"); // own profile updated
  assert.equal(res.body.data.role, "donor"); // own role untouched
  assert.equal(res.body.data.status, "active");

  const other = await User.findById(userB._id).lean();
  assert.equal(other.name, "Other User"); // other user untouched
  assert.equal(other.role, "donor");
  assert.equal(other.status, "active");
});

// --- missing/empty values + no-op body ----------------------------------------

test("PATCH /profile: empty body is a no-op that returns the current profile", async () => {
  const res = await request(app)
    .patch("/api/v1/users/profile")
    .set("Authorization", `Bearer ${aToken}`)
    .send({});
  assert.equal(res.status, 200);
  assert.equal(res.body.data.name, "Attacker Name");
  assert.equal(res.body.data.email, userA.email);
});

test("PATCH /profile: without authentication → 401", async () => {
  const res = await request(app)
    .patch("/api/v1/users/profile")
    .send({ name: "Nobody" });
  assert.equal(res.status, 401);
});

// --- blocked accounts ---------------------------------------------------------

test("PATCH /profile: blocked account → 403 (BUSINESS_LOGIC write rule)", async () => {
  const res = await request(app)
    .patch("/api/v1/users/profile")
    .set("Authorization", `Bearer ${blockedToken}`)
    .send({ name: "Blocked Rename" });
  assert.equal(res.status, 403);
  assert.equal(res.body.message, "Account blocked");

  const saved = await User.findById(blockedUser._id).lean();
  assert.equal(saved.name, "Blocked Bob");
});

test("GET /me: blocked account may still read its own profile (footnote 4)", async () => {
  const res = await request(app)
    .get("/api/v1/auth/me")
    .set("Authorization", `Bearer ${blockedToken}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.data.status, "blocked");
});

// --- the other user's token works independently -------------------------------

test("PATCH /profile: a second user edits only their own row", async () => {
  const res = await request(app)
    .patch("/api/v1/users/profile")
    .set("Authorization", `Bearer ${bToken}`)
    .send({ name: "Other User Renamed" });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.name, "Other User Renamed");

  const owner = await User.findById(userA._id).lean();
  assert.equal(owner.name, "Attacker Name"); // userA unchanged by userB's call
});
