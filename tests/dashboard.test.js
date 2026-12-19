/**
 * Donor Dashboard contract — per API_ENDPOINTS.md § Dashboard the donor home
 * needs NO dedicated endpoint; it is served by the two calls the page makes:
 *   GET /api/v1/auth/me               → welcome message + sidebar profile
 *   GET /api/v1/donations/mine?limit=3 → recent requests table (≤3, own rows)
 * This suite pins exactly those calls as the dashboard consumes them.
 *
 * Users are created directly and JWTs minted locally (no sign-up/sign-in
 * budget use), following tests/donations.test.js.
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
  recipientName: "Dashboard Recipient",
  recipientDistrict: "Dhaka",
  recipientUpazila: "Mirpur",
  hospitalName: "Dashboard Hospital",
  fullAddress: "House 9, Road 9, Mirpur, Dhaka",
  bloodGroup: "O+",
  donationDate: "2026-12-28",
  donationTime: "11:00",
  requestMessage: "Dashboard contract test request with a long enough message.",
  ...overrides,
});

let owner; // donor with requests (the dashboard user)
let other; // second donor — accepts one row + isolation check
let blockedUser;
let freshUser; // donor with zero requests → empty dashboard

let ownerToken;
let otherToken;
let blockedToken;
let freshToken;

const createAs = (token, body) =>
  request(app).post("/api/v1/donations").set(auth(token)).send(body);

before(async () => {
  await mongoose.connect(process.env.MONGO_URI, { dbName: "BloodBridge_test" });

  owner = await createUser("Dashboard Owner", `dash.owner-${runId}@test.local`);
  other = await createUser("Dashboard Other", `dash.other-${runId}@test.local`);
  blockedUser = await createUser(
    "Dashboard Blocked",
    `dash.blocked-${runId}@test.local`,
    { status: "blocked" }
  );
  freshUser = await createUser("Dashboard Fresh", `dash.fresh-${runId}@test.local`);

  ownerToken = tokenFor(owner);
  otherToken = tokenFor(other);
  blockedToken = tokenFor(blockedUser);
  freshToken = tokenFor(freshUser);

  // Four requests so the dashboard's ?limit=3 truncation is observable.
  for (let i = 1; i <= 4; i++) {
    await createAs(ownerToken, validBody({ recipientName: `Dashboard Recipient ${i}` }));
  }
  // One inprogress row → the table must include donor name/email for it.
  const first = await request(app)
    .get("/api/v1/donations/mine?limit=1")
    .set(auth(ownerToken));
  await request(app)
    .post(`/api/v1/donations/${first.body.data.items[0]._id}/accept`)
    .set(auth(otherToken));
});

after(async () => {
  await mongoose.disconnect();
});

test("dashboard fetch: GET /donations/mine?limit=3 → 200, ≤3 newest rows, table fields", async () => {
  const res = await request(app)
    .get("/api/v1/donations/mine?limit=3")
    .set(auth(ownerToken));

  assert.equal(res.status, 200, JSON.stringify(res.body));
  const { items, meta } = res.body.data;
  assert.ok(items.length <= 3, "dashboard shows at most 3 recent rows");
  assert.equal(items.length, 3);
  assert.equal(meta.limit, 3);

  // newest first — recipient names were created 1..4, newest is "4"
  assert.equal(items[0].recipientName, "Dashboard Recipient 4");

  // every column the recent-requests table renders must be present
  for (const row of items) {
    for (const field of [
      "_id",
      "recipientName",
      "recipientDistrict",
      "recipientUpazila",
      "donationDate",
      "donationTime",
      "bloodGroup",
      "status",
    ]) {
      assert.ok(field in row, `missing table field ${field}`);
    }
  }

  // donor info (name/email) is included while inprogress (row 48 of the
  // requirements traceability)
  const inprogress = items.find((r) => r.status === "inprogress");
  assert.ok(inprogress, "the accepted row must be in the window");
  assert.equal(inprogress.donorName, other.name);
  assert.equal(inprogress.donorEmail, other.email);
});

test("dashboard fetch without JWT / with expired JWT → 401", async () => {
  const noJwt = await request(app).get("/api/v1/donations/mine?limit=3");
  const expired = await request(app)
    .get("/api/v1/donations/mine?limit=3")
    .set(auth(expiredTokenFor(owner)));

  assert.equal(noJwt.status, 401);
  assert.equal(expired.status, 401);
  assert.equal(noJwt.body.success, false);
});

test("blocked donor cannot load dashboard data → 403", async () => {
  const res = await request(app)
    .get("/api/v1/donations/mine?limit=3")
    .set(auth(blockedToken));

  assert.equal(res.status, 403);
  assert.equal(res.body.message, "Account blocked");
});

test("empty dashboard: fresh donor → items [] and meta.total 0 (section hidden)", async () => {
  const res = await request(app)
    .get("/api/v1/donations/mine?limit=3")
    .set(auth(freshToken));

  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data.items, []);
  assert.equal(res.body.data.meta.total, 0);
});

test("dashboard shows only the signed-in donor's rows (no cross-donor data)", async () => {
  const res = await request(app)
    .get("/api/v1/donations/mine?limit=3")
    .set(auth(otherToken)); // second donor has zero requests of their own

  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data.items, []);
  assert.equal(res.body.data.meta.total, 0);
});

test("welcome/profile summary: GET /auth/me returns the dashboard fields", async () => {
  const res = await request(app).get("/api/v1/auth/me").set(auth(ownerToken));

  assert.equal(res.status, 200);
  const data = res.body.data;
  assert.deepEqual(Object.keys(data).sort(), [
    "bloodGroup",
    "district",
    "email",
    "id",
    "image",
    "name",
    "role",
    "status",
    "upazila",
  ]);
  assert.equal(data.name, owner.name);
  assert.equal(data.role, "donor");
  assert.equal(data.status, "active");
});

test("missing DB record: valid JWT for a deleted user → 401", async () => {
  const ghostToken = jwt.sign(
    { sub: new mongoose.Types.ObjectId().toString() },
    SECRET,
    { algorithm: "HS256", expiresIn: "1h" }
  );

  const dashboard = await request(app)
    .get("/api/v1/donations/mine?limit=3")
    .set(auth(ghostToken));
  const me = await request(app).get("/api/v1/auth/me").set(auth(ghostToken));

  assert.equal(dashboard.status, 401);
  assert.equal(me.status, 401);
});

test("invalid dashboard query (limit=0) → 400 with field error", async () => {
  const res = await request(app)
    .get("/api/v1/donations/mine?limit=0")
    .set(auth(ownerToken));

  assert.equal(res.status, 400);
  assert.equal(res.body.errors?.[0]?.path, "limit");
});
