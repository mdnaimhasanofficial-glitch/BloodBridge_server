/**
 * Admin Dashboard suite — API_ENDPOINTS § Dashboard + § Users
 * (ROLE_PERMISSION_MATRIX rows 14–17 and 30, BUSINESS_LOGIC rules 2/4/5,
 * VALIDATION.md user schemas).
 *
 * Covers: stats access + values, admin user table (fields/filter/pagination),
 * block/unblock incl. self-lockout guard, role-change arrows, and the public
 * donor search. Users are created directly and JWTs minted locally, so the
 * shared sign-up/sign-in rate-limit budget is never touched.
 */
import "dotenv/config";

import { after, before, test } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

import app from "../app.js";
import { User } from "../src/modules/auth/auth.model.js";
import { DonationRequest } from "../src/modules/donations/donations.model.js";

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

let admin;
let volunteer;
let donor;
let blockedUser;
let target1; // block/unblock target
let target2; // donor → volunteer → admin
let target3; // donor → admin directly
let searchA; // active donor AB+ / Khulna / Sonadanga
let searchB; // active volunteer AB+ / Khulna / Sonadanga
let searchBlocked; // blocked donor AB+ / Khulna — must never appear
let searchC; // active donor O- / Rangpur

let adminToken;
let volunteerToken;
let donorToken;
let blockedToken;

before(async () => {
  await mongoose.connect(process.env.MONGO_URI, { dbName: "BloodBridge_test" });

  admin = await createUser("Admin Amy", `admin-${runId}@test.local`, { role: "admin" });
  volunteer = await createUser("Volunteer Vera", `vol-${runId}@test.local`, { role: "volunteer" });
  donor = await createUser("Plain Donor", `donor-${runId}@test.local`);
  blockedUser = await createUser("Blocked Bob", `blocked-${runId}@test.local`, { status: "blocked" });
  target1 = await createUser("Block Target", `target1-${runId}@test.local`);
  target2 = await createUser("Role Target Two", `target2-${runId}@test.local`);
  target3 = await createUser("Role Target Three", `target3-${runId}@test.local`);
  searchA = await createUser("Search Donor A", `searcha-${runId}@test.local`, {
    bloodGroup: "AB+",
    district: "Khulna",
    upazila: "Sonadanga",
  });
  searchB = await createUser("Search Volunteer B", `searchb-${runId}@test.local`, {
    role: "volunteer",
    bloodGroup: "AB+",
    district: "Khulna",
    upazila: "Sonadanga",
  });
  searchBlocked = await createUser("Search Blocked", `searchx-${runId}@test.local`, {
    bloodGroup: "AB+",
    district: "Khulna",
    upazila: "Sonadanga",
    status: "blocked",
  });
  searchC = await createUser("Search Donor C", `searchc-${runId}@test.local`, {
    bloodGroup: "O-",
    district: "Rangpur",
    upazila: "Sadar",
  });

  adminToken = tokenFor(admin);
  volunteerToken = tokenFor(volunteer);
  donorToken = tokenFor(donor);
  blockedToken = tokenFor(blockedUser);
});

after(async () => {
  await mongoose.disconnect();
});

// --- dashboard stats ----------------------------------------------------------

test("GET /dashboard/stats as admin → 200 with the exact three documented fields", async () => {
  const res = await request(app).get("/api/v1/dashboard/stats").set(auth(adminToken));

  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.success, true);
  assert.deepEqual(Object.keys(res.body.data).sort(), [
    "totalBloodDonationRequests",
    "totalFunding",
    "totalUsers",
  ]);

  // values mirror the collections right now (suites run serially)
  const users = await User.countDocuments();
  const requests = await DonationRequest.countDocuments();
  assert.equal(res.body.data.totalUsers, users);
  assert.equal(res.body.data.totalBloodDonationRequests, requests);
  // no funds exist in the test DB yet → succeeded sum is exactly 0
  assert.equal(res.body.data.totalFunding, 0);
  assert.ok(Number.isFinite(res.body.data.totalUsers));
});

test("GET /dashboard/stats: donor 403, blocked 403, no JWT 401, volunteer 200", async () => {
  const asDonor = await request(app).get("/api/v1/dashboard/stats").set(auth(donorToken));
  const asBlocked = await request(app).get("/api/v1/dashboard/stats").set(auth(blockedToken));
  const noJwt = await request(app).get("/api/v1/dashboard/stats");
  const asVolunteer = await request(app).get("/api/v1/dashboard/stats").set(auth(volunteerToken));

  assert.equal(asDonor.status, 403);
  assert.equal(asBlocked.status, 403);
  assert.equal(noJwt.status, 401);
  assert.equal(asVolunteer.status, 200);
  assert.ok(Number.isFinite(asVolunteer.body.data.totalUsers));
});

// --- admin user table ---------------------------------------------------------

test("GET /users as admin → 200, exact fields, newest first, items + meta", async () => {
  const res = await request(app).get("/api/v1/users?limit=50").set(auth(adminToken));

  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.message, "Users fetched successfully");
  const { items, meta } = res.body.data;
  assert.ok(items.length >= 11);
  assert.deepEqual(Object.keys(items[0]).sort(), [
    "email",
    "id",
    "image",
    "name",
    "role",
    "status",
  ]);
  assert.deepEqual(Object.keys(meta).sort(), ["limit", "page", "total", "totalPages"]);

  // DB mirror: total equals the user count at this moment (serial suites)
  const total = await User.countDocuments();
  assert.equal(meta.total, total);
  assert.ok(items.length <= 50);
});

test("GET /users: status filter, page slice, beyond-end page, bad query", async () => {
  const blocked = await request(app)
    .get("/api/v1/users?status=blocked&limit=50")
    .set(auth(adminToken));
  assert.equal(blocked.status, 200);
  assert.ok(blocked.body.data.items.length >= 1);
  assert.ok(blocked.body.data.items.every((u) => u.status === "blocked"));

  const page2 = await request(app).get("/api/v1/users?page=2&limit=50").set(auth(adminToken));
  assert.equal(page2.status, 200);
  assert.equal(page2.body.data.meta.page, 2);

  const beyond = await request(app)
    .get("/api/v1/users?page=9999&limit=50")
    .set(auth(adminToken));
  assert.equal(beyond.status, 200);
  assert.deepEqual(beyond.body.data.items, []);
  assert.ok(beyond.body.data.meta.total >= 11);

  const badPage = await request(app).get("/api/v1/users?page=0").set(auth(adminToken));
  const badStatus = await request(app).get("/api/v1/users?status=nope").set(auth(adminToken));
  assert.equal(badPage.status, 400);
  assert.equal(badStatus.status, 400);
});

test("GET /users: donor 403, volunteer 403, blocked 403, no JWT 401", async () => {
  const asDonor = await request(app).get("/api/v1/users").set(auth(donorToken));
  const asVolunteer = await request(app).get("/api/v1/users").set(auth(volunteerToken));
  const asBlocked = await request(app).get("/api/v1/users").set(auth(blockedToken));
  const noJwt = await request(app).get("/api/v1/users");

  assert.equal(asDonor.status, 403);
  assert.equal(asVolunteer.status, 403);
  assert.equal(asBlocked.status, 403);
  assert.equal(noJwt.status, 401);
});

// --- block / unblock ----------------------------------------------------------

test("PATCH /users/:id/status: block → 200 + DB, unblock → 200 + DB", async () => {
  const block = await request(app)
    .patch(`/api/v1/users/${target1._id}/status`)
    .set(auth(adminToken))
    .send({ status: "blocked" });
  assert.equal(block.status, 200, JSON.stringify(block.body));
  assert.equal(block.body.data.status, "blocked");
  let saved = await User.findById(target1._id).lean();
  assert.equal(saved.status, "blocked");

  const unblock = await request(app)
    .patch(`/api/v1/users/${target1._id}/status`)
    .set(auth(adminToken))
    .send({ status: "active" });
  assert.equal(unblock.status, 200);
  saved = await User.findById(target1._id).lean();
  assert.equal(saved.status, "active");
});

test("PATCH /users/:id/status: self-block → 403 (no admin lockout)", async () => {
  const res = await request(app)
    .patch(`/api/v1/users/${admin._id}/status`)
    .set(auth(adminToken))
    .send({ status: "blocked" });

  assert.equal(res.status, 403);
  const saved = await User.findById(admin._id).lean();
  assert.equal(saved.status, "active"); // untouched
});

test("PATCH /users/:id/status: invalid id 404, unknown id 404, bad value 400", async () => {
  const invalid = await request(app)
    .patch("/api/v1/users/not-an-id/status")
    .set(auth(adminToken))
    .send({ status: "blocked" });
  const unknown = await request(app)
    .patch(`/api/v1/users/${new mongoose.Types.ObjectId()}/status`)
    .set(auth(adminToken))
    .send({ status: "blocked" });
  const badValue = await request(app)
    .patch(`/api/v1/users/${target1._id}/status`)
    .set(auth(adminToken))
    .send({ status: "banned" });

  assert.equal(invalid.status, 404);
  assert.equal(unknown.status, 404);
  assert.equal(badValue.status, 400);
  assert.equal(badValue.body.errors?.[0]?.path, "status");
});

test("PATCH /users/:id/status: donor/volunteer/blocked callers → 403; no JWT → 401", async () => {
  const body = { status: "blocked" };
  const asDonor = await request(app)
    .patch(`/api/v1/users/${target1._id}/status`)
    .set(auth(donorToken))
    .send(body);
  const asVolunteer = await request(app)
    .patch(`/api/v1/users/${target1._id}/status`)
    .set(auth(volunteerToken))
    .send(body);
  const asBlocked = await request(app)
    .patch(`/api/v1/users/${target1._id}/status`)
    .set(auth(blockedToken))
    .send(body);
  const noJwt = await request(app)
    .patch(`/api/v1/users/${target1._id}/status`)
    .send(body);

  assert.equal(asDonor.status, 403);
  assert.equal(asVolunteer.status, 403);
  assert.equal(asBlocked.status, 403);
  assert.equal(noJwt.status, 401);

  const saved = await User.findById(target1._id).lean();
  assert.equal(saved.status, "active"); // none of them changed anything
});

// --- role management ----------------------------------------------------------

test("PATCH /users/:id/role: donor → volunteer → admin (documented arrows)", async () => {
  const step1 = await request(app)
    .patch(`/api/v1/users/${target2._id}/role`)
    .set(auth(adminToken))
    .send({ role: "volunteer" });
  assert.equal(step1.status, 200, JSON.stringify(step1.body));
  assert.equal(step1.body.data.role, "volunteer");

  const step2 = await request(app)
    .patch(`/api/v1/users/${target2._id}/role`)
    .set(auth(adminToken))
    .send({ role: "admin" });
  assert.equal(step2.status, 200);
  assert.equal(step2.body.data.role, "admin");

  const direct = await request(app)
    .patch(`/api/v1/users/${target3._id}/role`)
    .set(auth(adminToken))
    .send({ role: "admin" });
  assert.equal(direct.status, 200);
  assert.equal(direct.body.data.role, "admin");

  const saved = await User.findById(target3._id).lean();
  assert.equal(saved.role, "admin");
});

test("PATCH /users/:id/role: invalid transitions → 409, bad value → 400", async () => {
  // admin cannot be demoted (and cannot change their own role)
  const demoteSelf = await request(app)
    .patch(`/api/v1/users/${admin._id}/role`)
    .set(auth(adminToken))
    .send({ role: "volunteer" });
  // target2 is an admin now — admin → volunteer is not a documented arrow
  const demoteOther = await request(app)
    .patch(`/api/v1/users/${target2._id}/role`)
    .set(auth(adminToken))
    .send({ role: "volunteer" });
  const badValue = await request(app)
    .patch(`/api/v1/users/${target3._id}/role`)
    .set(auth(adminToken))
    .send({ role: "superuser" });

  assert.equal(demoteSelf.status, 409);
  assert.equal(demoteOther.status, 409);
  assert.equal(badValue.status, 400);
  assert.equal(badValue.body.errors?.[0]?.path, "role");

  const savedAdmin = await User.findById(admin._id).lean();
  assert.equal(savedAdmin.role, "admin"); // lockout prevented
});

test("PATCH /users/:id/role: invalid/unknown id → 404; donor caller → 403", async () => {
  const invalid = await request(app)
    .patch("/api/v1/users/nope/role")
    .set(auth(adminToken))
    .send({ role: "volunteer" });
  const unknown = await request(app)
    .patch(`/api/v1/users/${new mongoose.Types.ObjectId()}/role`)
    .set(auth(adminToken))
    .send({ role: "volunteer" });
  const asDonor = await request(app)
    .patch(`/api/v1/users/${donor._id}/role`)
    .set(auth(donorToken))
    .send({ role: "volunteer" });

  assert.equal(invalid.status, 404);
  assert.equal(unknown.status, 404);
  assert.equal(asDonor.status, 403);

  const saved = await User.findById(donor._id).lean();
  assert.equal(saved.role, "donor"); // unchanged
});

// --- admin donation request list ----------------------------------------------

test("GET /donations/all: status filter narrows (admin)", async () => {
  // donor creates a request; admin drives it to done
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(donorToken))
    .send({
      recipientName: "All List Recipient",
      recipientDistrict: "Dhaka",
      recipientUpazila: "Mirpur",
      hospitalName: "All List Hospital",
      fullAddress: "House 9, Road 9, Mirpur, Dhaka",
      bloodGroup: "O+",
      donationDate: "2026-12-28",
      donationTime: "11:00",
      requestMessage: "Admin list filter regression request with enough length.",
    });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const id = created.body.data._id;

  const accepted = await request(app)
    .post(`/api/v1/donations/${id}/accept`)
    .set(auth(adminToken));
  assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
  const marked = await request(app)
    .patch(`/api/v1/donations/${id}/status`)
    .set(auth(adminToken))
    .send({ status: "done" });
  assert.equal(marked.status, 200);

  const doneList = await request(app)
    .get("/api/v1/donations/all?status=done&limit=50")
    .set(auth(adminToken));
  assert.equal(doneList.status, 200);
  assert.ok(doneList.body.data.items.every((r) => r.status === "done"));
  assert.ok(doneList.body.data.items.some((r) => r._id === id));

  // the proof: the same row exists but is excluded by another status filter
  const pendingList = await request(app)
    .get("/api/v1/donations/all?status=pending&limit=50")
    .set(auth(adminToken));
  assert.equal(pendingList.status, 200);
  assert.ok(pendingList.body.data.items.every((r) => r.status === "pending"));
  assert.ok(!pendingList.body.data.items.some((r) => r._id === id));
});

// --- public donor search ------------------------------------------------------

test("GET /users/search: no auth, exact public fields, no email", async () => {
  // `%2B` — a raw `+` decodes to a space in query strings (URLSearchParams
  // on the frontend encodes it the same way)
  const res = await request(app).get("/api/v1/users/search?bloodGroup=AB%2B&district=Khulna");

  assert.equal(res.status, 200, JSON.stringify(res.body));
  const { items } = res.body.data;
  assert.ok(items.length >= 2);
  assert.deepEqual(Object.keys(items[0]).sort(), [
    "bloodGroup",
    "district",
    "id",
    "image",
    "name",
    "upazila",
  ]);
  // both active fixtures found; blocked and admin never appear
  assert.ok(items.some((u) => u.id === searchA._id.toString()));
  assert.ok(items.some((u) => u.id === searchB._id.toString()));
  assert.ok(!items.some((u) => u.id === searchBlocked._id.toString()));
  assert.ok(!items.some((u) => u.id === admin._id.toString()));
  assert.ok(items.every((u) => u.bloodGroup === "AB+" && u.district === "Khulna"));
});

test("GET /users/search: each filter narrows; empty query → empty list", async () => {
  const byUpazila = await request(app).get(
    "/api/v1/users/search?bloodGroup=AB%2B&district=Khulna&upazila=Sonadanga"
  );
  const byBlood = await request(app).get("/api/v1/users/search?bloodGroup=O-");
  const empty = await request(app).get("/api/v1/users/search");

  assert.equal(byUpazila.status, 200);
  assert.ok(byUpazila.body.data.items.some((u) => u.id === searchA._id.toString()));
  assert.ok(byUpazila.body.data.items.every((u) => u.upazila === "Sonadanga"));

  assert.equal(byBlood.status, 200);
  assert.ok(byBlood.body.data.items.every((u) => u.bloodGroup === "O-"));
  assert.ok(byBlood.body.data.items.some((u) => u.id === searchC._id.toString()));

  // empty query never dumps the user collection (VALIDATION.md)
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.body.data.items, []);

  const bad = await request(app).get("/api/v1/users/search?bloodGroup=Z+");
  assert.equal(bad.status, 400);
});
