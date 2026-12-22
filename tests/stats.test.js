/**
 * Public homepage statistics — GET /api/v1/stats/public.
 * Counts aggregate active donors/volunteers and donation request statuses.
 */
import "dotenv/config";

import { after, before, test } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";
import mongoose from "mongoose";

import app from "../app.js";
import { User } from "../src/modules/auth/auth.model.js";
import { DonationRequest } from "../src/modules/donations/donations.model.js";

const runId = Date.now().toString(36);
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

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

const createRequest = (requester, status) =>
  DonationRequest.create({
    requesterId: requester._id,
    requesterName: requester.name,
    requesterEmail: requester.email,
    recipientName: "Stats Recipient",
    recipientDistrict: "Dhaka",
    recipientUpazila: "Mirpur",
    hospitalName: "Dhaka Medical College Hospital",
    fullAddress: "Bakshibazar, Dhaka",
    bloodGroup: "A+",
    donationDate: "2026-12-25",
    donationTime: "10:30",
    requestMessage: "Live statistics aggregation test request.",
    status,
  });

before(async () => {
  await mongoose.connect(process.env.MONGO_URI, { dbName: "BloodBridge_test" });
});

after(async () => {
  await mongoose.disconnect();
});

test("GET /stats/public: public, no-store, exact aggregate shape, no PII", async () => {
  const res = await request(app).get("/api/v1/stats/public");
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.success, true);
  assert.equal(res.headers["cache-control"], "no-store");

  const data = res.body.data;
  assert.deepEqual(Object.keys(data).sort(), [
    "activeRequests",
    "completedRequests",
    "completionRate",
    "districtsCovered",
    "donorsByBloodGroup",
    "inprogressRequests",
    "pendingRequests",
    "totalDonors",
    "totalRequests",
    "updatedAt",
  ]);
  assert.deepEqual(Object.keys(data.donorsByBloodGroup), BLOOD_GROUPS);
  for (const group of BLOOD_GROUPS) {
    assert.equal(typeof data.donorsByBloodGroup[group], "number");
  }
  assert.ok(!Number.isNaN(Date.parse(data.updatedAt)));
  assert.equal(data.email, undefined);
  assert.equal(data.name, undefined);
});

test("GET /stats/public updates live when donors and requests change", async () => {
  const before = (await request(app).get("/api/v1/stats/public")).body.data;

  const aPlusOne = await createUser("Stats Donor A1", `stats-a1-${runId}@test.local`, {
    bloodGroup: "A+",
  });
  await createUser("Stats Donor A2", `stats-a2-${runId}@test.local`, {
    bloodGroup: "A+",
  });
  await createUser("Stats Donor O", `stats-o1-${runId}@test.local`, {
    bloodGroup: "O+",
    district: "Sylhet",
  });
  await createUser("Stats Volunteer B", `stats-vb-${runId}@test.local`, {
    bloodGroup: "B+",
    role: "volunteer",
  });
  await createUser("Stats Blocked A", `stats-blocked-${runId}@test.local`, {
    bloodGroup: "A+",
    status: "blocked",
  });
  await createUser("Stats Admin A", `stats-admin-${runId}@test.local`, {
    bloodGroup: "A+",
    role: "admin",
  });

  await createRequest(aPlusOne, "pending");
  await createRequest(aPlusOne, "inprogress");
  await createRequest(aPlusOne, "done");

  const after = (await request(app).get("/api/v1/stats/public")).body.data;

  assert.equal(after.totalDonors, before.totalDonors + 4);
  assert.equal(after.donorsByBloodGroup["A+"], before.donorsByBloodGroup["A+"] + 2);
  assert.equal(after.donorsByBloodGroup["O+"], before.donorsByBloodGroup["O+"] + 1);
  assert.equal(after.donorsByBloodGroup["B+"], before.donorsByBloodGroup["B+"] + 1);
  assert.equal(after.donorsByBloodGroup["AB-"], before.donorsByBloodGroup["AB-"]);

  assert.equal(after.totalRequests, before.totalRequests + 3);
  assert.equal(after.pendingRequests, before.pendingRequests + 1);
  assert.equal(after.inprogressRequests, before.inprogressRequests + 1);
  assert.equal(after.activeRequests, before.activeRequests + 2);
  assert.equal(after.completedRequests, before.completedRequests + 1);
  assert.equal(
    after.completionRate,
    Math.round((after.completedRequests / after.totalRequests) * 1000) / 10
  );
  assert.ok(after.districtsCovered >= before.districtsCovered);
});
