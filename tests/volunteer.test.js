/**
 * Volunteer Dashboard suite — assignment §4.3, API_ENDPOINTS § Dashboard /
 * Donations, ROLE_PERMISSION_MATRIX rows 15–17, 21–26, 30, and BUSINESS_LOGIC
 * rules 13–14.
 *
 * Covers the full volunteer surface: overview stats, all-requests list
 * (filter + pagination + empty slice), status updates (inprogress → done /
 * canceled only), and the admin-only edges a volunteer must never cross.
 * Users are created directly and JWTs minted locally, so the shared
 * sign-up/sign-in rate-limit budget is never touched.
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

const validBody = (overrides = {}) => ({
  recipientName: "Volunteer Flow Recipient",
  recipientDistrict: "Dhaka",
  recipientUpazila: "Dhanmondi",
  hospitalName: "City Hospital",
  fullAddress: "House 3, Road 7, Dhanmondi, Dhaka",
  bloodGroup: "O-",
  donationDate: "2026-12-29",
  donationTime: "10:30",
  requestMessage: "Urgent need of O- blood for a scheduled transfusion next week.",
  ...overrides,
});

let volunteer;
let donor;
let admin;
let blockedVolunteer;

let volunteerToken;
let donorToken;
let adminToken;
let blockedVolunteerToken;

before(async () => {
  await mongoose.connect(process.env.MONGO_URI, { dbName: "BloodBridge_test" });

  volunteer = await createUser("Volunteer Vera", `volsuite-${runId}@test.local`, {
    role: "volunteer",
  });
  donor = await createUser("Donor Dan", `voldonor-${runId}@test.local`);
  admin = await createUser("Admin Amy", `voladmin-${runId}@test.local`, { role: "admin" });
  blockedVolunteer = await createUser("Blocked Vol", `volblocked-${runId}@test.local`, {
    role: "volunteer",
    status: "blocked",
  });

  volunteerToken = tokenFor(volunteer);
  donorToken = tokenFor(donor);
  adminToken = tokenFor(admin);
  blockedVolunteerToken = tokenFor(blockedVolunteer);
});

after(async () => {
  await mongoose.disconnect();
});

// --- overview stats -----------------------------------------------------------

test("GET /dashboard/stats: volunteer gets the 3 overview cards", async () => {
  const res = await request(app)
    .get("/api/v1/dashboard/stats")
    .set(auth(volunteerToken));

  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.success, true);
  assert.deepEqual(Object.keys(res.body.data).sort(), [
    "totalBloodDonationRequests",
    "totalFunding",
    "totalUsers",
  ]);
  assert.equal(res.body.data.totalUsers, await User.countDocuments());
  assert.equal(
    res.body.data.totalBloodDonationRequests,
    await DonationRequest.countDocuments()
  );
  assert.equal(typeof res.body.data.totalFunding, "number");
});

test("GET /dashboard/stats: no JWT 401, donor 403, blocked volunteer 403, admin 200", async () => {
  const noJwt = await request(app).get("/api/v1/dashboard/stats");
  const asDonor = await request(app)
    .get("/api/v1/dashboard/stats")
    .set(auth(donorToken));
  const asBlocked = await request(app)
    .get("/api/v1/dashboard/stats")
    .set(auth(blockedVolunteerToken));
  const asAdmin = await request(app)
    .get("/api/v1/dashboard/stats")
    .set(auth(adminToken));

  assert.equal(noJwt.status, 401);
  assert.equal(asDonor.status, 403);
  assert.equal(asBlocked.status, 403);
  assert.equal(asAdmin.status, 200);
});

// --- all donation requests ----------------------------------------------------

test("GET /donations/all: volunteer sees every user's request with items + meta", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(donorToken))
    .send(validBody({ recipientName: "Volunteer Visible Request" }));
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const id = created.body.data._id;

  const res = await request(app)
    .get("/api/v1/donations/all?limit=50")
    .set(auth(volunteerToken));

  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.ok(Array.isArray(res.body.data.items));
  assert.deepEqual(Object.keys(res.body.data.meta).sort(), [
    "limit",
    "page",
    "total",
    "totalPages",
  ]);
  assert.ok(res.body.data.items.some((r) => r._id === id));
  assert.equal(res.body.data.meta.total, await DonationRequest.countDocuments());
});

test("GET /donations/all: status filter narrows and pagination slices", async () => {
  const filtered = await request(app)
    .get("/api/v1/donations/all?status=pending&limit=50")
    .set(auth(volunteerToken));
  assert.equal(filtered.status, 200);
  assert.ok(filtered.body.data.items.every((r) => r.status === "pending"));
  assert.equal(
    filtered.body.data.meta.total,
    await DonationRequest.countDocuments({ status: "pending" })
  );
  assert.equal(filtered.body.data.items.length, Math.min(50, filtered.body.data.meta.total));

  const firstPage = await request(app)
    .get("/api/v1/donations/all?page=1&limit=1")
    .set(auth(volunteerToken));
  assert.equal(firstPage.status, 200);
  assert.equal(firstPage.body.data.items.length, 1);
  assert.equal(firstPage.body.data.meta.limit, 1);

  // Empty dashboard slice (page beyond the end)
  const beyond = await request(app)
    .get("/api/v1/donations/all?page=9999&limit=50")
    .set(auth(volunteerToken));
  assert.equal(beyond.status, 200);
  assert.deepEqual(beyond.body.data.items, []);
});

test("GET /donations/all: no JWT 401, donor 403, blocked volunteer 403", async () => {
  const noJwt = await request(app).get("/api/v1/donations/all");
  const asDonor = await request(app)
    .get("/api/v1/donations/all")
    .set(auth(donorToken));
  const asBlocked = await request(app)
    .get("/api/v1/donations/all")
    .set(auth(blockedVolunteerToken));

  assert.equal(noJwt.status, 401);
  assert.equal(asDonor.status, 403);
  assert.equal(asBlocked.status, 403);
});

// --- status updates (the volunteer's only write on this page) -----------------

test("PATCH /donations/:id/status: volunteer moves inprogress → done, then 409", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(donorToken))
    .send(validBody({ recipientName: "Volunteer Status Target" }));
  const id = created.body.data._id;

  // Someone else accepts first → inprogress (volunteer's status page does not accept)
  const accepted = await request(app)
    .post(`/api/v1/donations/${id}/accept`)
    .set(auth(adminToken));
  assert.equal(accepted.status, 200, JSON.stringify(accepted.body));

  const done = await request(app)
    .patch(`/api/v1/donations/${id}/status`)
    .set(auth(volunteerToken))
    .send({ status: "done" });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.equal(done.body.data.status, "done");

  const saved = await DonationRequest.findById(id).lean();
  assert.equal(saved.status, "done");

  const again = await request(app)
    .patch(`/api/v1/donations/${id}/status`)
    .set(auth(volunteerToken))
    .send({ status: "canceled" });
  assert.equal(again.status, 409);
});

test("PATCH /donations/:id/status: volunteer cannot skip pending → done (409)", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(donorToken))
    .send(validBody({ recipientName: "Volunteer Pending Guard" }));
  const id = created.body.data._id;

  const res = await request(app)
    .patch(`/api/v1/donations/${id}/status`)
    .set(auth(volunteerToken))
    .send({ status: "done" });

  assert.equal(res.status, 409);
  const saved = await DonationRequest.findById(id).lean();
  assert.equal(saved.status, "pending");
});

test("PATCH /donations/:id/status: invalid id 404, bad value 400, blocked 403", async () => {
  const invalidId = await request(app)
    .patch("/api/v1/donations/not-an-id/status")
    .set(auth(volunteerToken))
    .send({ status: "done" });
  const unknownId = await request(app)
    .patch(`/api/v1/donations/${new mongoose.Types.ObjectId()}/status`)
    .set(auth(volunteerToken))
    .send({ status: "done" });
  const badValue = await request(app)
    .patch(`/api/v1/donations/${new mongoose.Types.ObjectId()}/status`)
    .set(auth(volunteerToken))
    .send({ status: "pending" });

  assert.equal(invalidId.status, 404);
  assert.equal(unknownId.status, 404);
  assert.equal(badValue.status, 400);
  assert.equal(badValue.body.errors?.[0]?.path, "status");
});

// --- admin-only boundaries ----------------------------------------------------

test("volunteer cannot edit or delete someone else's request (403)", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(donorToken))
    .send(validBody({ recipientName: "Volunteer Not Owner" }));
  const id = created.body.data._id;

  const edit = await request(app)
    .patch(`/api/v1/donations/${id}`)
    .set(auth(volunteerToken))
    .send({ recipientName: "Hijacked Name" });
  const remove = await request(app)
    .delete(`/api/v1/donations/${id}`)
    .set(auth(volunteerToken));

  assert.equal(edit.status, 403);
  assert.equal(remove.status, 403);

  const saved = await DonationRequest.findById(id).lean();
  assert.equal(saved.recipientName, "Volunteer Not Owner");
});

test("volunteer is denied admin-only user management endpoints (403)", async () => {
  const listUsers = await request(app).get("/api/v1/users").set(auth(volunteerToken));
  const block = await request(app)
    .patch(`/api/v1/users/${donor._id}/status`)
    .set(auth(volunteerToken))
    .send({ status: "blocked" });
  const role = await request(app)
    .patch(`/api/v1/users/${donor._id}/role`)
    .set(auth(volunteerToken))
    .send({ role: "admin" });

  assert.equal(listUsers.status, 403);
  assert.equal(block.status, 403);
  assert.equal(role.status, 403);

  const saved = await User.findById(donor._id).lean();
  assert.equal(saved.role, "donor");
  assert.equal(saved.status, "active");
});

test("blocked volunteer is rejected on the status update route too (403)", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(donorToken))
    .send(validBody({ recipientName: "Blocked Volunteer Guard" }));
  const accepted = await request(app)
    .post(`/api/v1/donations/${created.body.data._id}/accept`)
    .set(auth(adminToken));
  assert.equal(accepted.status, 200);

  const res = await request(app)
    .patch(`/api/v1/donations/${created.body.data._id}/status`)
    .set(auth(blockedVolunteerToken))
    .send({ status: "done" });
  assert.equal(res.status, 403);
});
