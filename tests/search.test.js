/**
 * Search Donors module — GET /api/v1/users/search
 * (API_ENDPOINTS.md Users, VALIDATION.md searchQuerySchema,
 * BUSINESS_LOGIC.md rule 5, SECURITY.md public data exposure).
 *
 * Public endpoint: active donors/volunteers only, blocked and admin accounts
 * excluded, no email/role/status in the response, no full dump without filters,
 * bounded to 50 results, newest first.
 */
import "dotenv/config";

import { after, before, test } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";
import mongoose from "mongoose";

import app from "../app.js";
import { User } from "../src/modules/auth/auth.model.js";

const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const district = `SearchDistrict-${runId}`;
const otherDistrict = `SearchOtherDistrict-${runId}`;
const upazilaA = `SearchUpazilaA-${runId}`;
const upazilaB = `SearchUpazilaB-${runId}`;
const unknownDistrict = `SearchUnknown-${runId}`;

const emailPrefix = `search-${runId}`;
const emailFor = (label) => `${emailPrefix}-${label}@test.local`;

const ALLOWED_FIELDS = [
  "bloodGroup",
  "district",
  "id",
  "image",
  "name",
  "upazila",
].sort();

let oldDonor;
let secondDonor;
let volunteer;
let aMinusDonor;
let otherDistrictDonor;
let adminUser;
let blockedDonor;

const createUser = (label, overrides = {}) =>
  User.create({
    name: `Search ${label}`,
    email: emailFor(label.toLowerCase().replace(/\s+/g, "-")),
    bloodGroup: "O+",
    district,
    upazila: upazilaA,
    role: "donor",
    status: "active",
    ...overrides,
  });

const setCreatedAt = async (user, isoDate) => {
  await User.collection.updateOne(
    { _id: user._id },
    { $set: { createdAt: new Date(isoDate) } }
  );
};

before(async () => {
  await mongoose.connect(process.env.MONGO_URI, { dbName: "BloodBridge_test" });

  oldDonor = await createUser("Old Donor", {
    image: `https://i.ibb.co/${runId}/old-donor.png`,
  });
  secondDonor = await createUser("Second Donor", { upazila: upazilaB });
  volunteer = await createUser("Volunteer", { role: "volunteer" });
  aMinusDonor = await createUser("AMinus Donor", { bloodGroup: "A-" });
  otherDistrictDonor = await createUser("Far Donor", {
    district: otherDistrict,
  });
  adminUser = await createUser("Admin", { role: "admin" });
  blockedDonor = await createUser("Blocked", { status: "blocked" });

  await setCreatedAt(oldDonor, "2026-01-01T00:00:00.000Z");
  await setCreatedAt(secondDonor, "2026-01-02T00:00:00.000Z");
  await setCreatedAt(volunteer, "2026-01-03T00:00:00.000Z");
  await setCreatedAt(aMinusDonor, "2026-01-04T00:00:00.000Z");
  await setCreatedAt(otherDistrictDonor, "2026-01-05T00:00:00.000Z");
});

after(async () => {
  await User.deleteMany({ email: { $regex: `^${emailPrefix}` } });
  await mongoose.disconnect();
});

const search = (query = "") => request(app).get(`/api/v1/users/search${query}`);

// --- public access -----------------------------------------------------------

test("GET /users/search: public access without a token", async () => {
  const res = await search(`?district=${encodeURIComponent(district)}`);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.success, true);
  assert.equal(res.body.message, "Donors fetched successfully");
  assert.ok(Array.isArray(res.body.data.items));
});

test("search does not open the admin-only user listing", async () => {
  const res = await request(app).get(
    `/api/v1/users?district=${encodeURIComponent(district)}`
  );
  assert.equal(res.status, 401);
  assert.equal(res.body.success, false);
});

// --- filtering ---------------------------------------------------------------

test("no filters returns an empty list (never a full dump)", async () => {
  const res = await search();
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data, { items: [] });
});

test("district-only search: active donors/volunteers in that district, newest first", async () => {
  const res = await search(`?district=${encodeURIComponent(district)}`);
  assert.equal(res.status, 200);
  const items = res.body.data.items;

  assert.deepEqual(
    items.map((item) => item.id),
    [
      aMinusDonor._id.toString(),
      volunteer._id.toString(),
      secondDonor._id.toString(),
      oldDonor._id.toString(),
    ]
  );

  const ids = new Set(items.map((item) => item.id));
  assert.equal(ids.has(adminUser._id.toString()), false, "admin excluded");
  assert.equal(ids.has(blockedDonor._id.toString()), false, "blocked excluded");
  assert.equal(
    ids.has(otherDistrictDonor._id.toString()),
    false,
    "other district excluded"
  );
});

test("upazila-only search filters across districts", async () => {
  const res = await search(`?upazila=${encodeURIComponent(upazilaA)}`);
  assert.equal(res.status, 200);
  assert.deepEqual(
    res.body.data.items.map((item) => item.id),
    [
      otherDistrictDonor._id.toString(),
      aMinusDonor._id.toString(),
      volunteer._id.toString(),
      oldDonor._id.toString(),
    ]
  );
});

test("blood group + district + upazila combined search", async () => {
  const params = new URLSearchParams({
    bloodGroup: "O+",
    district,
    upazila: upazilaA,
  });
  const res = await search(`?${params}`);
  assert.equal(res.status, 200);
  assert.deepEqual(
    res.body.data.items.map((item) => item.id).sort(),
    [oldDonor._id.toString(), volunteer._id.toString()].sort()
  );
});

test("blood group + district excludes other blood groups", async () => {
  const params = new URLSearchParams({ bloodGroup: "A-", district });
  const res = await search(`?${params}`);
  assert.equal(res.status, 200);
  assert.deepEqual(
    res.body.data.items.map((item) => item.id),
    [aMinusDonor._id.toString()]
  );
});

test("unknown district or upazila is a valid empty result, not an error", async () => {
  const byDistrict = await search(
    `?district=${encodeURIComponent(unknownDistrict)}`
  );
  assert.equal(byDistrict.status, 200);
  assert.deepEqual(byDistrict.body.data.items, []);

  const byUpazila = await search(
    `?upazila=${encodeURIComponent(`SearchNoUpazila-${runId}`)}`
  );
  assert.equal(byUpazila.status, 200);
  assert.deepEqual(byUpazila.body.data.items, []);
});

// --- validation --------------------------------------------------------------

test("invalid blood group -> 400 with bloodGroup field error", async () => {
  const res = await search(
    `?bloodGroup=Z%2B&district=${encodeURIComponent(district)}`
  );
  assert.equal(res.status, 400);
  assert.equal(res.body.success, false);
  assert.equal(res.body.errors?.[0]?.path, "bloodGroup");
});

test("empty or overlong filters -> 400", async () => {
  const emptyBloodGroup = await search("?bloodGroup=");
  assert.equal(emptyBloodGroup.status, 400);
  assert.equal(emptyBloodGroup.body.errors?.[0]?.path, "bloodGroup");

  const emptyDistrict = await search("?district=");
  assert.equal(emptyDistrict.status, 400);
  assert.equal(emptyDistrict.body.errors?.[0]?.path, "district");

  const longDistrict = await search(`?district=${"x".repeat(101)}`);
  assert.equal(longDistrict.status, 400);
  assert.equal(longDistrict.body.errors?.[0]?.path, "district");
});

test("repeated query parameters and unknown keys -> 400 / ignored", async () => {
  const repeated = await search("?district=a&district=b");
  assert.equal(repeated.status, 400);

  const params = new URLSearchParams({
    district,
    role: "admin",
    status: "blocked",
    limit: "1",
    page: "2",
  });
  const res = await search(`?${params}`);
  assert.equal(res.status, 200);
  const ids = new Set(res.body.data.items.map((item) => item.id));
  assert.equal(ids.has(adminUser._id.toString()), false);
  assert.equal(ids.has(blockedDonor._id.toString()), false);
  assert.equal(res.body.data.items.length, 4);
});

// --- privacy -----------------------------------------------------------------

test("results expose only allowed public fields and never emails or roles", async () => {
  const res = await search(`?district=${encodeURIComponent(district)}`);
  assert.equal(res.status, 200);

  for (const item of res.body.data.items) {
    assert.deepEqual(Object.keys(item).sort(), ALLOWED_FIELDS);
    assert.equal("email" in item, false);
    assert.equal("role" in item, false);
    assert.equal("status" in item, false);
  }

  const old = res.body.data.items.find(
    (item) => item.id === oldDonor._id.toString()
  );
  assert.equal(old.image, oldDonor.image);
  const vol = res.body.data.items.find(
    (item) => item.id === volunteer._id.toString()
  );
  assert.equal(vol.image, null);

  const serialized = JSON.stringify(res.body);
  for (const user of [
    oldDonor,
    secondDonor,
    volunteer,
    aMinusDonor,
    otherDistrictDonor,
    adminUser,
    blockedDonor,
  ]) {
    assert.equal(
      serialized.includes(user.email),
      false,
      `email leaked for ${user.name}`
    );
  }
});

// --- bounded results ---------------------------------------------------------

test("broad search is capped at 50 results", async () => {
  const capDistrict = `SearchCapDistrict-${runId}`;
  const docs = Array.from({ length: 55 }, (_, index) => ({
    name: `Cap Donor ${index}`,
    email: emailFor(`cap-${index}`),
    emailVerified: false,
    image: null,
    bloodGroup: "B+",
    district: capDistrict,
    upazila: upazilaA,
    role: "donor",
    status: "active",
    createdAt: new Date(Date.UTC(2026, 0, 1, 0, index)),
    updatedAt: new Date(),
  }));

  try {
    await User.insertMany(docs);
    const res = await search(`?district=${encodeURIComponent(capDistrict)}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.items.length, 50);
    assert.equal(res.body.message, "Donors fetched successfully");
  } finally {
    await User.deleteMany({ district: capDistrict });
  }
});
