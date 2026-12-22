/**
 * Donation Request module — all nine endpoints of API_ENDPOINTS.md § Donations
 * (BUSINESS_LOGIC rules 6–15, ROLE_PERMISSION_MATRIX rows 18–26, VALIDATION.md).
 *
 * Runs in-process with supertest against the disposable BloodBridge_test DB.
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

const expiredTokenFor = (user) =>
  jwt.sign(
    { sub: user._id.toString(), exp: Math.floor(Date.now() / 1000) - 60 },
    SECRET,
    { algorithm: "HS256" }
  );

const validBody = (overrides = {}) => ({
  recipientName: "Rahim Uddin",
  recipientDistrict: "Dhaka",
  recipientUpazila: "Mirpur",
  hospitalName: "City Hospital",
  fullAddress: "House 12, Road 5, Mirpur, Dhaka",
  bloodGroup: "O+",
  donationDate: "2026-12-25",
  donationTime: "09:00",
  requestMessage: "Urgent need of O+ blood for a surgery scheduled next week.",
  ...overrides,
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

let owner; // donor who creates requests
let other; // second donor (accepts / forbidden checks)
let volunteer;
let admin;
let blockedUser;

let ownerToken;
let otherToken;
let volunteerToken;
let adminToken;
let blockedToken;
let expiredToken;

before(async () => {
  await mongoose.connect(process.env.MONGO_URI, { dbName: "BloodBridge_test" });

  owner = await createUser("Request Owner", `owner-${runId}@test.local`);
  other = await createUser("Other Donor", `other-${runId}@test.local`);
  volunteer = await createUser("Volunteer Vera", `vol-${runId}@test.local`, {
    role: "volunteer",
  });
  admin = await createUser("Admin Amy", `admin-${runId}@test.local`, {
    role: "admin",
  });
  blockedUser = await createUser("Blocked Bob", `blocked-${runId}@test.local`, {
    status: "blocked",
  });

  ownerToken = tokenFor(owner);
  otherToken = tokenFor(other);
  volunteerToken = tokenFor(volunteer);
  adminToken = tokenFor(admin);
  blockedToken = tokenFor(blockedUser);
  expiredToken = expiredTokenFor(owner);
});

after(async () => {
  await mongoose.disconnect();
});

// --- create ------------------------------------------------------------------

test("POST /donations: valid request → 201, server-set identity and status", async () => {
  const res = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(
      validBody({
        // hostile inputs that must be stripped by the schema
        status: "done",
        requesterName: "Hacker",
        requesterId: new mongoose.Types.ObjectId(),
        donorId: new mongoose.Types.ObjectId(),
      })
    );

  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.success, true);
  assert.equal(res.body.message, "Donation request created successfully");
  assert.equal(res.body.data.status, "pending");
  assert.equal(res.body.data.requesterName, owner.name); // from JWT, not body
  assert.equal(res.body.data.requesterEmail, owner.email);
  assert.equal(res.body.data.donorId, null);

  const saved = await DonationRequest.findById(res.body.data._id).lean();
  assert.equal(saved.status, "pending");
  assert.equal(saved.recipientName, "Rahim Uddin");
});

test("POST /donations: missing required fields → 400 with field errors", async () => {
  const res = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send({});
  assert.equal(res.status, 400);
  assert.equal(res.body.success, false);
  const paths = res.body.errors.map((e) => e.path);
  assert.ok(paths.includes("recipientName"));
  assert.ok(paths.includes("bloodGroup"));
  assert.ok(paths.includes("requestMessage"));
});

test("POST /donations: invalid blood group → 400", async () => {
  const res = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody({ bloodGroup: "Z-" }));
  assert.equal(res.status, 400);
  assert.equal(res.body.errors?.[0]?.path, "bloodGroup");
});

test("POST /donations: invalid location (empty district) → 400", async () => {
  const res = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody({ recipientDistrict: "", recipientUpazila: "" }));
  assert.equal(res.status, 400);
  const paths = res.body.errors.map((e) => e.path);
  assert.ok(paths.includes("recipientDistrict"));
  assert.ok(paths.includes("recipientUpazila"));
});

test("POST /donations: bad date/time formats and short message → 400", async () => {
  const res = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(
      validBody({
        donationDate: "tomorrow",
        donationTime: "25:00",
        requestMessage: "too short",
      })
    );
  assert.equal(res.status, 400);
  const paths = res.body.errors.map((e) => e.path);
  assert.ok(paths.includes("donationDate"));
  assert.ok(paths.includes("donationTime"));
  assert.ok(paths.includes("requestMessage"));
});

test("POST /donations: impossible calendar date → 400", async () => {
  const res = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody({ donationDate: "2026-02-31" }));
  assert.equal(res.status, 400);
  assert.equal(res.body.errors?.[0]?.path, "donationDate");
});

test("POST /donations: missing / expired / blocked JWT → 401 / 401 / 403", async () => {
  const noJwt = await request(app).post("/api/v1/donations").send(validBody());
  const expired = await request(app)
    .post("/api/v1/donations")
    .set(auth(expiredToken))
    .send(validBody());
  const blockedRes = await request(app)
    .post("/api/v1/donations")
    .set(auth(blockedToken))
    .send(validBody());

  assert.equal(noJwt.status, 401);
  assert.equal(expired.status, 401);
  assert.equal(blockedRes.status, 403);
  assert.equal(blockedRes.body.message, "Account blocked");
});

test("POST /donations: volunteer may create requests (matrix row 20)", async () => {
  const res = await request(app)
    .post("/api/v1/donations")
    .set(auth(volunteerToken))
    .send(validBody({ recipientDistrict: "Sylhet" }));
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.data.requesterRole, undefined); // not a schema field
});

// --- lists: mine / all / public ----------------------------------------------

test("GET /donations/mine: own rows only, items + meta envelope", async () => {
  // owner has 1 valid request so far (failed creates save nothing)
  const res = await request(app)
    .get("/api/v1/donations/mine")
    .set(auth(ownerToken));

  assert.equal(res.status, 200);
  assert.equal(res.body.message, "Requests fetched successfully");
  const { items, meta } = res.body.data;
  assert.ok(Array.isArray(items));
  assert.ok(items.length >= 1);
  assert.ok(items.every((r) => String(r.requesterId) === owner._id.toString()));
  assert.deepEqual(Object.keys(meta).sort(), [
    "limit",
    "page",
    "total",
    "totalPages",
  ]);
  assert.equal(meta.page, 1);
});

test("GET /donations/mine: status filter + pagination", async () => {
  const res = await request(app)
    .get("/api/v1/donations/mine?page=1&limit=1&status=pending")
    .set(auth(ownerToken));

  assert.equal(res.status, 200);
  assert.equal(res.body.data.items.length, 1);
  assert.equal(res.body.data.items[0].status, "pending");
  assert.equal(res.body.data.meta.limit, 1);
  assert.equal(res.body.data.meta.page, 1);

  // The filter must really narrow: every pending row is returned, rows with
  // other statuses are excluded even though they exist unfiltered.
  const unfiltered = await request(app)
    .get("/api/v1/donations/mine?limit=50")
    .set(auth(ownerToken));
  const expectedPending = unfiltered.body.data.items.filter(
    (r) => r.status === "pending"
  ).length;
  const pendingOnly = await request(app)
    .get("/api/v1/donations/mine?status=pending&limit=50")
    .set(auth(ownerToken));
  assert.equal(pendingOnly.body.data.meta.total, expectedPending);
  assert.ok(pendingOnly.body.data.items.every((r) => r.status === "pending"));
  const nonPending = unfiltered.body.data.items.find((r) => r.status !== "pending");
  if (nonPending) {
    assert.ok(
      !pendingOnly.body.data.items.some((r) => r._id === nonPending._id),
      "a non-pending request must not appear in ?status=pending"
    );
  }

  // newest first (T-Don-6)
  const all = await request(app)
    .get("/api/v1/donations/mine?limit=50")
    .set(auth(ownerToken));
  for (let i = 1; i < all.body.data.items.length; i++) {
    assert.ok(
      new Date(all.body.data.items[i - 1].createdAt) >=
        new Date(all.body.data.items[i].createdAt),
      "requests must be ordered createdAt desc"
    );
  }

  // page beyond the end: empty slice, meta still correct (T-Don-7)
  const page2 = await request(app)
    .get("/api/v1/donations/mine?page=2&limit=50")
    .set(auth(ownerToken));
  assert.equal(page2.status, 200);
  assert.equal(page2.body.data.items.length, 0);
  assert.equal(page2.body.data.meta.page, 2);
  assert.ok(page2.body.data.meta.total >= 1);

  const badPage = await request(app)
    .get("/api/v1/donations/mine?page=0")
    .set(auth(ownerToken));
  const badLimit = await request(app)
    .get("/api/v1/donations/mine?limit=999")
    .set(auth(ownerToken));
  const badStatus = await request(app)
    .get("/api/v1/donations/mine?status=zzz")
    .set(auth(ownerToken));
  assert.equal(badPage.status, 400);
  assert.equal(badLimit.status, 400);
  assert.equal(badStatus.status, 400);
});

test("GET /donations/mine: unauthenticated → 401", async () => {
  const res = await request(app).get("/api/v1/donations/mine");
  assert.equal(res.status, 401);
});

test("GET /donations/all: donor → 403, blocked → 403, admin & volunteer → 200", async () => {
  const donor = await request(app)
    .get("/api/v1/donations/all")
    .set(auth(ownerToken));
  const blockedRes = await request(app)
    .get("/api/v1/donations/all")
    .set(auth(blockedToken));
  const asAdmin = await request(app)
    .get("/api/v1/donations/all?limit=50")
    .set(auth(adminToken));
  const asVolunteer = await request(app)
    .get("/api/v1/donations/all?limit=50")
    .set(auth(volunteerToken));

  assert.equal(donor.status, 403);
  assert.equal(blockedRes.status, 403);
  assert.equal(asAdmin.status, 200);
  assert.equal(asVolunteer.status, 200);
  // admin sees rows from every requester, not just their own
  const requesterIds = new Set(
    asAdmin.body.data.items.map((r) => String(r.requesterId))
  );
  assert.ok(requesterIds.size >= 2);
});

test("GET /donations/public: no auth, pending only, minimal fields, newest first", async () => {
  // make one non-pending request to prove it is excluded
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody({ recipientName: "Public Filter Probe" }));
  const probeId = created.body.data._id;
  await request(app)
    .post(`/api/v1/donations/${probeId}/accept`)
    .set(auth(otherToken));
  await request(app)
    .patch(`/api/v1/donations/${probeId}/status`)
    .set(auth(otherToken))
    .send({ status: "done" });

  // newest pending request from this run (created after the probe)
  const latest = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody({ recipientName: "Latest Pending" }));

  const res = await request(app).get("/api/v1/donations/public");
  assert.equal(res.status, 200);
  const { items } = res.body.data;

  assert.equal(String(items[0]._id), latest.body.data._id); // newest first
  assert.ok(!items.some((r) => String(r._id) === probeId)); // not pending → hidden

  // exact documented field list — nothing else is exposed publicly
  assert.deepEqual(Object.keys(items[0]).sort(), [
    "_id",
    "bloodGroup",
    "donationDate",
    "donationTime",
    "recipientDistrict",
    "recipientName",
    "recipientUpazila",
  ]);
  assert.ok(items.every((r) => r.bloodGroup !== undefined));
});

test("GET /donations/public: bloodGroup and district filters; bad enum → 400", async () => {
  const byBlood = await request(app).get(
    "/api/v1/donations/public?bloodGroup=AB-"
  );
  assert.equal(byBlood.status, 200);
  assert.ok(
    byBlood.body.data.items.every((r) => r.bloodGroup === "AB-"),
    "filter must return only AB-"
  );

  const byDistrict = await request(app).get(
    "/api/v1/donations/public?district=Sylhet"
  );
  assert.ok(
    byDistrict.body.data.items.every((r) => r.recipientDistrict === "Sylhet")
  );

  const bad = await request(app).get("/api/v1/donations/public?bloodGroup=Z+");
  assert.equal(bad.status, 400);
});

// --- details -----------------------------------------------------------------

test("GET /donations/:id: full request for any signed-in user", async () => {
  const mine = await request(app)
    .get("/api/v1/donations/mine?limit=1")
    .set(auth(ownerToken));
  const id = mine.body.data.items[0]._id;

  const asStranger = await request(app)
    .get(`/api/v1/donations/${id}`)
    .set(auth(otherToken));

  assert.equal(asStranger.status, 200);
  const data = asStranger.body.data;
  // newest own request is the "Latest Pending" one from the public test
  assert.equal(data.recipientName, "Latest Pending");
  assert.equal(data.requesterEmail, owner.email); // intentionally shown
  assert.equal(data.status, "pending");
  // donor contact only while inprogress (API_ENDPOINTS row 60)
  assert.ok(!("donorName" in data));
  assert.ok(!("donorEmail" in data));
});

test("GET /donations/:id: no JWT → 401; invalid / unknown id → 404", async () => {
  const noJwt = await request(app).get("/api/v1/donations/abc123");
  const invalid = await request(app)
    .get("/api/v1/donations/not-an-id")
    .set(auth(ownerToken));
  const unknown = await request(app)
    .get(`/api/v1/donations/${new mongoose.Types.ObjectId()}`)
    .set(auth(ownerToken));

  assert.equal(noJwt.status, 401); // auth runs before id parsing
  assert.equal(invalid.status, 404);
  assert.equal(unknown.status, 404);
  assert.equal(invalid.body.success, false);
});

// --- edit --------------------------------------------------------------------

test("PATCH /donations/:id: owner edits while pending; status/donor stripped", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody({ recipientName: "Edit Target" }));
  const id = created.body.data._id;

  const res = await request(app)
    .patch(`/api/v1/donations/${id}`)
    .set(auth(ownerToken))
    .send({
      hospitalName: "Updated Hospital",
      status: "done", // must be ignored
      donorId: other._id, // must be ignored
      requesterEmail: "stolen@evil.example", // must be ignored
    });

  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.data.hospitalName, "Updated Hospital");
  assert.equal(res.body.data.status, "pending");

  const saved = await DonationRequest.findById(id).lean();
  assert.equal(saved.status, "pending");
  assert.equal(saved.requesterEmail, owner.email);
});

test("PATCH /donations/:id: non-owner donor → 403, admin → 200", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody({ recipientName: "Owner Only Target" }));
  const id = created.body.data._id;

  const stranger = await request(app)
    .patch(`/api/v1/donations/${id}`)
    .set(auth(otherToken))
    .send({ hospitalName: "Hijacked" });
  const asAdmin = await request(app)
    .patch(`/api/v1/donations/${id}`)
    .set(auth(adminToken))
    .send({ hospitalName: "Admin Edited" });

  assert.equal(stranger.status, 403);
  assert.equal(asAdmin.status, 200);

  const saved = await DonationRequest.findById(id).lean();
  assert.equal(saved.hospitalName, "Admin Edited");
});

test("PATCH /donations/:id: invalid body / invalid id → 400 / 404", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody());
  const id = created.body.data._id;

  const badBody = await request(app)
    .patch(`/api/v1/donations/${id}`)
    .set(auth(ownerToken))
    .send({ recipientName: "x" }); // below min length 2
  const badId = await request(app)
    .patch("/api/v1/donations/not-an-id")
    .set(auth(ownerToken))
    .send({ hospitalName: "Nope" });

  assert.equal(badBody.status, 400);
  assert.equal(badId.status, 404);
});

// --- accept ------------------------------------------------------------------

test("POST /donations/:id/accept: another user accepts → inprogress + donor set", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody({ recipientName: "Accept Target" }));
  const id = created.body.data._id;

  const res = await request(app)
    .post(`/api/v1/donations/${id}/accept`)
    .set(auth(otherToken));

  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.data.status, "inprogress");
  assert.equal(res.body.data.donorName, other.name);
  assert.equal(res.body.data.donorEmail, other.email);

  // details now expose donor contact
  const details = await request(app)
    .get(`/api/v1/donations/${id}`)
    .set(auth(ownerToken));
  assert.equal(details.body.data.donorName, other.name);
  assert.equal(details.body.data.donorEmail, other.email);
});

test("POST /donations/:id/accept: requester accepts own → 403; second accept → 409", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody({ recipientName: "Double Accept Target" }));
  const id = created.body.data._id;

  const selfAccept = await request(app)
    .post(`/api/v1/donations/${id}/accept`)
    .set(auth(ownerToken));
  assert.equal(selfAccept.status, 403);
  assert.ok(selfAccept.body.message.length > 0);

  const first = await request(app)
    .post(`/api/v1/donations/${id}/accept`)
    .set(auth(otherToken));
  assert.equal(first.status, 200);

  const second = await request(app)
    .post(`/api/v1/donations/${id}/accept`)
    .set(auth(volunteerToken));
  assert.equal(second.status, 409);
  assert.equal(second.body.message, "Request already accepted");
});

test("POST /donations/:id/accept: two concurrent accepts → exactly one wins (T-Don-2b)", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody({ recipientName: "Race Target" }));
  const id = created.body.data._id;

  const [a, b] = await Promise.all([
    request(app).post(`/api/v1/donations/${id}/accept`).set(auth(otherToken)),
    request(app)
      .post(`/api/v1/donations/${id}/accept`)
      .set(auth(volunteerToken)),
  ]);

  const statuses = [a.status, b.status].sort();
  assert.deepEqual(statuses, [200, 409]);

  const saved = await DonationRequest.findById(id).lean();
  assert.equal(saved.status, "inprogress");
  const winner = a.status === 200 ? other : volunteer;
  assert.equal(String(saved.donorId), winner._id.toString()); // one donor only
});

test("volunteer cannot edit or delete someone else's request (T-Don-9)", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody({ recipientName: "Volunteer Guard Target" }));
  const id = created.body.data._id;

  const edit = await request(app)
    .patch(`/api/v1/donations/${id}`)
    .set(auth(volunteerToken))
    .send({ hospitalName: "Volunteer Edit" });
  const del = await request(app)
    .delete(`/api/v1/donations/${id}`)
    .set(auth(volunteerToken));

  assert.equal(edit.status, 403);
  assert.equal(del.status, 403);

  const saved = await DonationRequest.findById(id).lean();
  assert.equal(saved.hospitalName, "City Hospital"); // untouched
  assert.ok(saved); // still there
});

test("POST /donations/:id/accept: invalid/unknown id → 404; blocked → 403", async () => {
  const invalid = await request(app)
    .post("/api/v1/donations/xyz/accept")
    .set(auth(otherToken));
  const unknown = await request(app)
    .post(`/api/v1/donations/${new mongoose.Types.ObjectId()}/accept`)
    .set(auth(otherToken));
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody());
  const blockedRes = await request(app)
    .post(`/api/v1/donations/${created.body.data._id}/accept`)
    .set(auth(blockedToken));

  assert.equal(invalid.status, 404);
  assert.equal(unknown.status, 404);
  assert.equal(blockedRes.status, 403);
  assert.equal(blockedRes.body.message, "Account blocked");
});

// --- edit after accept (OPEN_QUESTIONS Q4) -----------------------------------

test("PATCH /donations/:id: accepted request → 409, fields unchanged", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody({ recipientName: "Locked After Accept" }));
  const id = created.body.data._id;
  await request(app)
    .post(`/api/v1/donations/${id}/accept`)
    .set(auth(otherToken));

  const res = await request(app)
    .patch(`/api/v1/donations/${id}`)
    .set(auth(ownerToken))
    .send({ hospitalName: "Should Not Apply" });

  assert.equal(res.status, 409);
  assert.equal(res.body.message, "Only pending requests can be edited");

  const saved = await DonationRequest.findById(id).lean();
  assert.equal(saved.hospitalName, "City Hospital");
});

// --- status transitions ------------------------------------------------------

test("PATCH /donations/:id/status: assigned donor marks done; then 409", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody({ recipientName: "Status Flow Target" }));
  const id = created.body.data._id;
  await request(app)
    .post(`/api/v1/donations/${id}/accept`)
    .set(auth(otherToken));

  const done = await request(app)
    .patch(`/api/v1/donations/${id}/status`)
    .set(auth(otherToken))
    .send({ status: "done" });
  assert.equal(done.status, 200, JSON.stringify(done.body));
  assert.equal(done.body.data.status, "done");

  const again = await request(app)
    .patch(`/api/v1/donations/${id}/status`)
    .set(auth(otherToken))
    .send({ status: "canceled" });
  assert.equal(again.status, 409);
});

test("PATCH /donations/:id/status: pending → done is rejected (409) for admin", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody());
  const id = created.body.data._id;

  const jump = await request(app)
    .patch(`/api/v1/donations/${id}/status`)
    .set(auth(adminToken))
    .send({ status: "done" });

  assert.equal(jump.status, 409);
  const saved = await DonationRequest.findById(id).lean();
  assert.equal(saved.status, "pending");
});

test("PATCH /donations/:id/status: non-assigned donor → 403; volunteer → 200", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody());
  const id = created.body.data._id;
  await request(app)
    .post(`/api/v1/donations/${id}/accept`)
    .set(auth(otherToken));

  // owner is a donor but not the assigned donor
  const notAssigned = await request(app)
    .patch(`/api/v1/donations/${id}/status`)
    .set(auth(ownerToken))
    .send({ status: "canceled" });
  assert.equal(notAssigned.status, 403);

  const byVolunteer = await request(app)
    .patch(`/api/v1/donations/${id}/status`)
    .set(auth(volunteerToken))
    .send({ status: "canceled" });
  assert.equal(byVolunteer.status, 200);
  assert.equal(byVolunteer.body.data.status, "canceled");
});

test("PATCH /donations/:id/status: invalid body values → 400", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody());
  const id = created.body.data._id;

  const notAllowed = await request(app)
    .patch(`/api/v1/donations/${id}/status`)
    .set(auth(adminToken))
    .send({ status: "pending" }); // only done/canceled accepted here
  const missing = await request(app)
    .patch(`/api/v1/donations/${id}/status`)
    .set(auth(adminToken))
    .send({});

  assert.equal(notAllowed.status, 400);
  assert.equal(missing.status, 400);
});

// --- delete ------------------------------------------------------------------

test("DELETE /donations/:id: non-owner → 403; owner → 200; then 404", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody({ recipientName: "Delete Target" }));
  const id = created.body.data._id;

  const stranger = await request(app)
    .delete(`/api/v1/donations/${id}`)
    .set(auth(otherToken));
  assert.equal(stranger.status, 403);

  const ownerDelete = await request(app)
    .delete(`/api/v1/donations/${id}`)
    .set(auth(ownerToken));
  assert.equal(ownerDelete.status, 200);
  assert.equal(ownerDelete.body.success, true);

  const gone = await request(app)
    .get(`/api/v1/donations/${id}`)
    .set(auth(ownerToken));
  assert.equal(gone.status, 404);
});

test("DELETE /donations/:id: admin can delete another user's request; bad id → 404", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody());
  const id = created.body.data._id;

  const asAdmin = await request(app)
    .delete(`/api/v1/donations/${id}`)
    .set(auth(adminToken));
  const badId = await request(app)
    .delete("/api/v1/donations/nope")
    .set(auth(adminToken));

  assert.equal(asAdmin.status, 200);
  assert.equal(badId.status, 404);
});

test("blocked account is rejected on every donations write route", async () => {
  const created = await request(app)
    .post("/api/v1/donations")
    .set(auth(ownerToken))
    .send(validBody());
  const id = created.body.data._id;

  const results = await Promise.all([
    request(app)
      .patch(`/api/v1/donations/${id}`)
      .set(auth(blockedToken))
      .send({ hospitalName: "Blocked Edit" }),
    request(app)
      .delete(`/api/v1/donations/${id}`)
      .set(auth(blockedToken)),
    request(app)
      .patch(`/api/v1/donations/${id}/status`)
      .set(auth(blockedToken))
      .send({ status: "done" }),
  ]);

  for (const res of results) {
    assert.equal(res.status, 403);
    assert.equal(res.body.message, "Account blocked");
  }

  // public list stays readable (no auth on that route)
  const pub = await request(app).get("/api/v1/donations/public");
  assert.equal(pub.status, 200);
});
