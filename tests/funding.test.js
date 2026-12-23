/**
 * Funding module — API_ENDPOINTS.md § Funding, PAYMENT_STRIPE.md,
 * BUSINESS_LOGIC.md rules 16-19, VALIDATION.md createSessionSchema,
 * SECURITY.md (server-controlled status, no stripeSessionId leakage).
 *
 * Stripe network calls are NOT made here: create-session tests inject a fake
 * Stripe client through `app.locals.stripe`. Webhook tests construct real
 * signatures with Stripe's own helper against a test webhook secret.
 *
 * The POST /funding/create-session rate limiter allows 10 requests per
 * process; every counted request below is intentional (4 validation + 3 auth
 * + 2 Stripe-unavailable/error + 1 valid = 10). Rate-limit overflow is tested
 * in tests/funding-ratelimit.test.js.
 */
import "dotenv/config";

import { after, before, test } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import Stripe from "stripe";

import app from "../app.js";
import { User } from "../src/modules/auth/auth.model.js";
import { Fund } from "../src/modules/funding/funding.model.js";

const SECRET = process.env.BETTER_AUTH_SECRET;
const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const emailPrefix = `funding-${runId}`;
const TEST_WEBHOOK_SECRET = `whsec_funding_${runId}`;
const savedWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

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

const createUser = (label, extra = {}) =>
  User.create({
    name: `Funding ${label} ${runId}`,
    email: `${emailPrefix}-${label.toLowerCase()}@test.local`,
    bloodGroup: "O+",
    district: "Dhaka",
    upazila: "Mirpur",
    role: "donor",
    status: "active",
    ...extra,
  });

const makeFakeStripe = ({ sessionId = `cs_test_${runId}`, url = `https://checkout.stripe.test/${runId}` } = {}) => {
  const calls = [];
  return {
    calls,
    client: {
      checkout: {
        sessions: {
          create: async (params) => {
            calls.push(params);
            return { id: sessionId, url };
          },
          expire: async () => ({}),
        },
      },
    },
  };
};

const makeFakeRetrieve = (sessionOrFn) => {
  const calls = [];
  return {
    calls,
    client: {
      checkout: {
        sessions: {
          retrieve: async (sessionId) => {
            calls.push(sessionId);
            return typeof sessionOrFn === "function"
              ? sessionOrFn(sessionId)
              : sessionOrFn;
          },
        },
      },
    },
  };
};

const makeFund = (label, overrides = {}) =>
  Fund.create({
    userId: overrides.userId,
    name: `Funding ${label} ${runId}`,
    amount: 25,
    currency: "usd",
    status: "pending",
    stripeSessionId: `cs_test_${label}_${runId}`,
    paidAt: null,
    ...overrides,
  });

const signWebhook = (payload, secret = TEST_WEBHOOK_SECRET) =>
  Stripe.webhooks.generateTestHeaderString({ payload, secret });

const webhookRequest = (payload, signature) => {
  let req = request(app)
    .post("/api/v1/funding/webhook")
    .set("Content-Type", "application/json");
  if (signature) req = req.set("Stripe-Signature", signature);
  return req.send(payload);
};

const eventPayload = (type, object) =>
  JSON.stringify({
    id: `evt_${Math.random().toString(36).slice(2)}`,
    object: "event",
    type,
    data: { object },
  });

let donor;
let admin;
let blockedUser;
let donorToken;
let adminToken;
let blockedToken;

before(async () => {
  await mongoose.connect(process.env.MONGO_URI, { dbName: "BloodBridge_test" });
  process.env.STRIPE_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;

  donor = await createUser("Donor");
  admin = await createUser("Admin", { role: "admin" });
  blockedUser = await createUser("Blocked", { status: "blocked" });

  donorToken = tokenFor(donor);
  adminToken = tokenFor(admin);
  blockedToken = tokenFor(blockedUser);
});

after(async () => {
  delete app.locals.stripe;
  if (savedWebhookSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
  else process.env.STRIPE_WEBHOOK_SECRET = savedWebhookSecret;

  const escaped = runId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  await Fund.deleteMany({ name: { $regex: escaped } });
  await User.deleteMany({ email: { $regex: `^funding-${escaped}` } });
  await mongoose.disconnect();
});

// --- GET /funding -------------------------------------------------------------

test("GET /funding: newest first, paginated, only safe fields (no stripeSessionId/userId)", async () => {
  const baseline = await Fund.countDocuments();
  const baseTime = Date.now();
  const created = [];

  for (let i = 0; i < 5; i++) {
    const fund = await makeFund(`List${i + 1}`, {
      userId: donor._id,
      amount: (i + 1) * 10,
      status: i === 0 ? "succeeded" : i === 1 ? "failed" : i === 2 ? "canceled" : "pending",
      paidAt: i === 0 ? new Date(baseTime - 1000) : null,
    });
    await Fund.collection.updateOne(
      { _id: fund._id },
      { $set: { createdAt: new Date(baseTime - (5 - i) * 60_000) } }
    );
    created.push(fund);
  }

  const page1 = await request(app)
    .get("/api/v1/funding?page=1&limit=2")
    .set(auth(donorToken));

  assert.equal(page1.status, 200, JSON.stringify(page1.body));
  assert.equal(page1.body.success, true);
  assert.equal(page1.body.data.items.length, 2);
  assert.deepEqual(
    page1.body.data.items.map((item) => item.name),
    [`Funding List5 ${runId}`, `Funding List4 ${runId}`]
  );

  const meta = page1.body.data.meta;
  assert.equal(meta.page, 1);
  assert.equal(meta.limit, 2);
  assert.equal(meta.total, baseline + 5);
  assert.equal(meta.totalPages, Math.ceil((baseline + 5) / 2));

  // Exact allowlist: never expose stripeSessionId or internal userId.
  for (const item of page1.body.data.items) {
    assert.deepEqual(Object.keys(item).sort(), [
      "amount",
      "createdAt",
      "currency",
      "id",
      "name",
      "paidAt",
      "status",
    ]);
    assert.equal("stripeSessionId" in item, false);
    assert.equal("userId" in item, false);
  }

  // Deterministic newest-first across the whole page.
  assert.ok(
    new Date(page1.body.data.items[0].createdAt).getTime() >
      new Date(page1.body.data.items[1].createdAt).getTime()
  );

  const page2 = await request(app)
    .get("/api/v1/funding?page=2&limit=2")
    .set(auth(donorToken));

  assert.equal(page2.status, 200);
  assert.deepEqual(
    page2.body.data.items.map((item) => item.name),
    [`Funding List3 ${runId}`, `Funding List2 ${runId}`]
  );
});

test("GET /funding: auth (missing/invalid/expired JWT, blocked) + query validation", async () => {
  const noJwt = await request(app).get("/api/v1/funding");
  const invalidJwt = await request(app)
    .get("/api/v1/funding")
    .set(auth("not-a-valid-token"));
  const expiredJwt = await request(app)
    .get("/api/v1/funding")
    .set(auth(expiredTokenFor(donor)));
  const blocked = await request(app)
    .get("/api/v1/funding")
    .set(auth(blockedToken));
  const asAdmin = await request(app)
    .get("/api/v1/funding?limit=1")
    .set(auth(adminToken));

  assert.equal(noJwt.status, 401);
  assert.equal(invalidJwt.status, 401);
  assert.equal(expiredJwt.status, 401);
  assert.equal(blocked.status, 403);
  assert.equal(asAdmin.status, 200);

  const badLimit = await request(app)
    .get("/api/v1/funding?limit=51")
    .set(auth(donorToken));
  const zeroPage = await request(app)
    .get("/api/v1/funding?page=0")
    .set(auth(donorToken));

  assert.equal(badLimit.status, 400);
  assert.equal(badLimit.body.errors?.[0]?.path, "limit");
  assert.equal(zeroPage.status, 400);
  assert.equal(zeroPage.body.errors?.[0]?.path, "page");
});

// --- POST /funding/create-session --------------------------------------------

test("create-session: invalid amounts -> 400 and no Stripe call or fund", async () => {
  const fake = makeFakeStripe();
  app.locals.stripe = fake.client;

  const beforeCount = await Fund.countDocuments();
  const payloads = [
    { amount: 0.2 },
    {},
    { amount: "50" },
    { amount: 100000.01 },
  ];

  for (const payload of payloads) {
    const res = await request(app)
      .post("/api/v1/funding/create-session")
      .set(auth(donorToken))
      .send(payload);
    assert.equal(res.status, 400, JSON.stringify(res.body));
    assert.equal(res.body.success, false);
    assert.equal(res.body.errors?.[0]?.path, "amount");
  }

  assert.equal(fake.calls.length, 0);
  assert.equal(await Fund.countDocuments(), beforeCount);
});

test("create-session: no JWT / expired JWT / blocked -> 401/401/403", async () => {
  const fake = makeFakeStripe();
  app.locals.stripe = fake.client;

  const noJwt = await request(app)
    .post("/api/v1/funding/create-session")
    .send({ amount: 50 });
  const expired = await request(app)
    .post("/api/v1/funding/create-session")
    .set(auth(expiredTokenFor(donor)))
    .send({ amount: 50 });
  const blocked = await request(app)
    .post("/api/v1/funding/create-session")
    .set(auth(blockedToken))
    .send({ amount: 50 });

  assert.equal(noJwt.status, 401);
  assert.equal(expired.status, 401);
  assert.equal(blocked.status, 403);
  assert.equal(fake.calls.length, 0);
});

test("create-session: Stripe unavailable/error -> honest 503, no fund, no internals leaked", async () => {
  const beforeCount = await Fund.countDocuments();

  app.locals.stripe = null;
  const unconfigured = await request(app)
    .post("/api/v1/funding/create-session")
    .set(auth(donorToken))
    .send({ amount: 50 });
  assert.equal(unconfigured.status, 503);
  assert.equal(unconfigured.body.success, false);
  assert.match(unconfigured.body.message, /not configured/i);

  app.locals.stripe = {
    checkout: {
      sessions: {
        create: async () => {
          throw new Error("STRIPE_INTERNAL_SECRET_DETAIL");
        },
      },
    },
  };
  const failed = await request(app)
    .post("/api/v1/funding/create-session")
    .set(auth(donorToken))
    .send({ amount: 50 });
  assert.equal(failed.status, 503);
  assert.match(failed.body.message, /temporarily unavailable/i);
  assert.equal(failed.body.message.includes("STRIPE_INTERNAL_SECRET_DETAIL"), false);

  assert.equal(await Fund.countDocuments(), beforeCount);
});

test("create-session: valid amount -> 201 { url }, pending fund, server-controlled fields", async () => {
  const sessionId = `cs_test_valid_${runId}`;
  const url = `https://checkout.stripe.test/pay/${runId}`;
  const fake = makeFakeStripe({ sessionId, url });
  app.locals.stripe = fake.client;

  const res = await request(app)
    .post("/api/v1/funding/create-session")
    .set(auth(donorToken))
    .send({
      amount: 50.555, // normalized to cents: 50.56
      status: "succeeded",
      userId: String(admin._id),
      name: "Injected Name",
      currency: "eur",
      stripeSessionId: "cs_test_forged",
      paidAt: "2026-01-01T00:00:00.000Z",
    });

  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.success, true);
  assert.deepEqual(res.body.data, { url });
  assert.deepEqual(Object.keys(res.body.data), ["url"]);

  const fund = await Fund.findOne({ stripeSessionId: sessionId }).lean();
  assert.ok(fund, "pending fund record must be created");
  assert.equal(fund.userId.toString(), donor._id.toString());
  assert.equal(fund.name, donor.name);
  assert.equal(fund.amount, 50.56);
  assert.equal(fund.currency, "usd");
  assert.equal(fund.status, "pending");
  assert.equal(fund.paidAt, null);

  assert.equal(fake.calls.length, 1);
  const params = fake.calls[0];
  assert.equal(params.mode, "payment");
  assert.equal(params.line_items[0].quantity, 1);
  assert.equal(params.line_items[0].price_data.currency, "usd");
  assert.equal(params.line_items[0].price_data.unit_amount, 5056);
  assert.equal(params.metadata.fundId, fund._id.toString());
  assert.equal(params.payment_intent_data.metadata.fundId, fund._id.toString());
  assert.equal(
    params.success_url,
    `${process.env.CLIENT_URL}/funding/success?session_id={CHECKOUT_SESSION_ID}`
  );
  assert.equal(params.cancel_url, `${process.env.CLIENT_URL}/funding/cancel`);
  assert.equal("status" in params, false);

  delete app.locals.stripe;
});

// --- POST /funding/confirm ------------------------------------------------

test("confirm: auth, validation, unknown session, foreign fund -> 400/401/403/404 without Stripe call", async () => {
  const fake = makeFakeRetrieve({});
  app.locals.stripe = fake.client;
  const foreign = await makeFund("ConfirmForeign", { userId: admin._id });

  const noJwt = await request(app)
    .post("/api/v1/funding/confirm")
    .send({ sessionId: foreign.stripeSessionId });
  const blocked = await request(app)
    .post("/api/v1/funding/confirm")
    .set(auth(blockedToken))
    .send({ sessionId: foreign.stripeSessionId });
  const invalid = await request(app)
    .post("/api/v1/funding/confirm")
    .set(auth(donorToken))
    .send({});
  const unknown = await request(app)
    .post("/api/v1/funding/confirm")
    .set(auth(donorToken))
    .send({ sessionId: `cs_test_unknown_${runId}` });
  const notOwned = await request(app)
    .post("/api/v1/funding/confirm")
    .set(auth(donorToken))
    .send({ sessionId: foreign.stripeSessionId });

  assert.equal(noJwt.status, 401);
  assert.equal(blocked.status, 403);
  assert.equal(invalid.status, 400);
  assert.equal(invalid.body.errors?.[0]?.path, "sessionId");
  assert.equal(unknown.status, 404);
  assert.equal(notOwned.status, 404);
  assert.equal(fake.calls.length, 0);

  delete app.locals.stripe;
});

test("confirm: paid session -> succeeded + paidAt; repeat uses stored terminal status", async () => {
  const fund = await makeFund("ConfirmPaid", { userId: donor._id });
  const fake = makeFakeRetrieve({
    id: fund.stripeSessionId,
    status: "complete",
    payment_status: "paid",
    metadata: { fundId: fund._id.toString() },
  });
  app.locals.stripe = fake.client;

  const first = await request(app)
    .post("/api/v1/funding/confirm")
    .set(auth(donorToken))
    .send({ sessionId: fund.stripeSessionId });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.success, true);
  assert.equal(first.body.data.status, "succeeded");
  assert.ok(first.body.data.paidAt);
  assert.equal(JSON.stringify(first.body).includes("stripeSessionId"), false);
  assert.equal(JSON.stringify(first.body).includes("userId"), false);

  const stored = await Fund.findById(fund._id).lean();
  assert.equal(stored.status, "succeeded");
  assert.ok(stored.paidAt instanceof Date);
  const paidAt = stored.paidAt.getTime();

  const replay = await request(app)
    .post("/api/v1/funding/confirm")
    .set(auth(donorToken))
    .send({ sessionId: fund.stripeSessionId });
  assert.equal(replay.status, 200);
  assert.equal(replay.body.data.status, "succeeded");
  assert.equal(replay.body.data.paidAt, stored.paidAt.toISOString());
  assert.equal(fake.calls.length, 1);
  assert.equal((await Fund.findById(fund._id).lean()).paidAt.getTime(), paidAt);

  delete app.locals.stripe;
});

test("confirm: unpaid stays pending, expired cancels, mismatch 409, Stripe failure 503 safe", async () => {
  const unpaid = await makeFund("ConfirmUnpaid", { userId: donor._id });
  app.locals.stripe = makeFakeRetrieve({
    id: unpaid.stripeSessionId,
    status: "complete",
    payment_status: "unpaid",
    metadata: { fundId: unpaid._id.toString() },
  }).client;
  const unpaidRes = await request(app)
    .post("/api/v1/funding/confirm")
    .set(auth(donorToken))
    .send({ sessionId: unpaid.stripeSessionId });
  assert.equal(unpaidRes.status, 200);
  assert.equal(unpaidRes.body.data.status, "pending");
  assert.equal(unpaidRes.body.data.paidAt, null);
  assert.equal((await Fund.findById(unpaid._id).lean()).status, "pending");

  const expired = await makeFund("ConfirmExpired", { userId: donor._id });
  app.locals.stripe = makeFakeRetrieve({
    id: expired.stripeSessionId,
    status: "expired",
    payment_status: "unpaid",
    metadata: { fundId: expired._id.toString() },
  }).client;
  const expiredRes = await request(app)
    .post("/api/v1/funding/confirm")
    .set(auth(donorToken))
    .send({ sessionId: expired.stripeSessionId });
  assert.equal(expiredRes.status, 200);
  assert.equal(expiredRes.body.data.status, "canceled");
  assert.equal((await Fund.findById(expired._id).lean()).status, "canceled");

  const mismatch = await makeFund("ConfirmMismatch", { userId: donor._id });
  app.locals.stripe = makeFakeRetrieve({
    id: mismatch.stripeSessionId,
    status: "complete",
    payment_status: "paid",
    metadata: { fundId: new mongoose.Types.ObjectId().toString() },
  }).client;
  const mismatchRes = await request(app)
    .post("/api/v1/funding/confirm")
    .set(auth(donorToken))
    .send({ sessionId: mismatch.stripeSessionId });
  assert.equal(mismatchRes.status, 409);
  assert.equal((await Fund.findById(mismatch._id).lean()).status, "pending");

  const failing = await makeFund("ConfirmFail", { userId: donor._id });
  app.locals.stripe = makeFakeRetrieve(() => {
    throw new Error("STRIPE_INTERNAL_SECRET_DETAIL");
  }).client;
  const failedRes = await request(app)
    .post("/api/v1/funding/confirm")
    .set(auth(donorToken))
    .send({ sessionId: failing.stripeSessionId });
  assert.equal(failedRes.status, 503);
  assert.match(failedRes.body.message, /temporarily unavailable/i);
  assert.equal(failedRes.body.message.includes("STRIPE_INTERNAL_SECRET_DETAIL"), false);
  assert.equal((await Fund.findById(failing._id).lean()).status, "pending");

  app.locals.stripe = null;
  const unconfigured = await request(app)
    .post("/api/v1/funding/confirm")
    .set(auth(donorToken))
    .send({ sessionId: failing.stripeSessionId });
  assert.equal(unconfigured.status, 503);
  assert.match(unconfigured.body.message, /not configured/i);

  delete app.locals.stripe;
});

// --- POST /funding/webhook ----------------------------------------------------

test("webhook: missing/bad signature -> 400, fund unchanged", async () => {
  const fund = await makeFund("BadSig", { userId: donor._id });
  const payload = eventPayload("checkout.session.completed", {
    id: fund.stripeSessionId,
    payment_status: "paid",
  });

  const badSig = await webhookRequest(
    payload,
    signWebhook(payload, "whsec_wrong_secret")
  );
  assert.equal(badSig.status, 400);

  const missingSig = await webhookRequest(payload);
  assert.equal(missingSig.status, 400);

  const unchanged = await Fund.findById(fund._id).lean();
  assert.equal(unchanged.status, "pending");
  assert.equal(unchanged.paidAt, null);
});

test("webhook: valid checkout.session.completed -> succeeded + paidAt; replay is idempotent", async () => {
  const fund = await makeFund("Completed", { userId: donor._id });
  const payload = eventPayload("checkout.session.completed", {
    id: fund.stripeSessionId,
    payment_status: "paid",
  });

  const first = await webhookRequest(payload, signWebhook(payload));
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.success, true);

  const succeeded = await Fund.findById(fund._id).lean();
  assert.equal(succeeded.status, "succeeded");
  assert.ok(succeeded.paidAt instanceof Date);
  const firstPaidAt = succeeded.paidAt.getTime();

  const replay = await webhookRequest(payload, signWebhook(payload));
  assert.equal(replay.status, 200);

  const afterReplay = await Fund.findById(fund._id).lean();
  assert.equal(afterReplay.status, "succeeded");
  assert.equal(afterReplay.paidAt.getTime(), firstPaidAt);
});

test("webhook: completed with payment_status unpaid does not confirm fund", async () => {
  const fund = await makeFund("Unpaid", { userId: donor._id });
  const payload = eventPayload("checkout.session.completed", {
    id: fund.stripeSessionId,
    payment_status: "unpaid",
  });

  const res = await webhookRequest(payload, signWebhook(payload));
  assert.equal(res.status, 200);

  const unchanged = await Fund.findById(fund._id).lean();
  assert.equal(unchanged.status, "pending");
  assert.equal(unchanged.paidAt, null);
});

test("webhook: expired -> canceled; failed payment_intent -> failed; final states immutable", async () => {
  const expiredFund = await makeFund("Expired", { userId: donor._id });
  const failedFund = await makeFund("Failed", { userId: donor._id });

  const expiredPayload = eventPayload("checkout.session.expired", {
    id: expiredFund.stripeSessionId,
  });
  const expiredRes = await webhookRequest(expiredPayload, signWebhook(expiredPayload));
  assert.equal(expiredRes.status, 200);

  const failedPayload = eventPayload("payment_intent.payment_failed", {
    id: `pi_test_${runId}`,
    metadata: { fundId: failedFund._id.toString() },
  });
  const failedRes = await webhookRequest(failedPayload, signWebhook(failedPayload));
  assert.equal(failedRes.status, 200);

  assert.equal((await Fund.findById(expiredFund._id).lean()).status, "canceled");
  assert.equal((await Fund.findById(failedFund._id).lean()).status, "failed");

  // Replayed late events must never revive a finalized record.
  const lateCompleted = eventPayload("checkout.session.completed", {
    id: expiredFund.stripeSessionId,
    payment_status: "paid",
  });
  assert.equal((await webhookRequest(lateCompleted, signWebhook(lateCompleted))).status, 200);
  const lateFailed = eventPayload("payment_intent.failed", {
    metadata: { fundId: failedFund._id.toString() },
  });
  assert.equal((await webhookRequest(lateFailed, signWebhook(lateFailed))).status, 200);
  const lateExpired = eventPayload("checkout.session.expired", {
    id: failedFund.stripeSessionId,
  });
  assert.equal((await webhookRequest(lateExpired, signWebhook(lateExpired))).status, 200);

  assert.equal((await Fund.findById(expiredFund._id).lean()).status, "canceled");
  assert.equal((await Fund.findById(failedFund._id).lean()).status, "failed");
  assert.equal((await Fund.findById(failedFund._id).lean()).paidAt, null);
});

test("webhook: async payment succeeded confirms, async payment failed marks failed", async () => {
  const succeededFund = await makeFund("AsyncPaid", { userId: donor._id });
  const succeededPayload = eventPayload(
    "checkout.session.async_payment_succeeded",
    {
      id: succeededFund.stripeSessionId,
      payment_status: "paid",
    }
  );
  const succeededRes = await webhookRequest(
    succeededPayload,
    signWebhook(succeededPayload)
  );
  assert.equal(succeededRes.status, 200);
  const stored = await Fund.findById(succeededFund._id).lean();
  assert.equal(stored.status, "succeeded");
  assert.ok(stored.paidAt instanceof Date);

  const failedFund = await makeFund("AsyncFailed", { userId: donor._id });
  const failedPayload = eventPayload("checkout.session.async_payment_failed", {
    id: failedFund.stripeSessionId,
  });
  const failedRes = await webhookRequest(failedPayload, signWebhook(failedPayload));
  assert.equal(failedRes.status, 200);
  assert.equal((await Fund.findById(failedFund._id).lean()).status, "failed");
});

test("webhook: unknown session is acknowledged no-op; missing secret -> 503", async () => {
  const unknownPayload = eventPayload("checkout.session.completed", {
    id: `cs_test_unknown_${runId}`,
    payment_status: "paid",
  });
  const unknown = await webhookRequest(unknownPayload, signWebhook(unknownPayload));
  assert.equal(unknown.status, 200);

  delete process.env.STRIPE_WEBHOOK_SECRET;
  try {
    const noSecret = await webhookRequest(unknownPayload, "t=1,v1=deadbeef");
    assert.equal(noSecret.status, 503);
    assert.match(noSecret.body.message, /webhook is not configured/i);
  } finally {
    process.env.STRIPE_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
  }
});

// --- T-Pay-4: dashboard totalFunding sums succeeded only ----------------------

test("dashboard stats: totalFunding increases by succeeded sum only (mixed funds)", async () => {
  const before = await request(app)
    .get("/api/v1/dashboard/stats")
    .set(auth(adminToken));
  assert.equal(before.status, 200, JSON.stringify(before.body));

  await makeFund("StatsSucceeded1", { userId: donor._id, amount: 12.34, status: "succeeded", paidAt: new Date() });
  await makeFund("StatsSucceeded2", { userId: donor._id, amount: 7.66, status: "succeeded", paidAt: new Date() });
  await makeFund("StatsPending", { userId: donor._id, amount: 99, status: "pending" });
  await makeFund("StatsFailed", { userId: donor._id, amount: 50, status: "failed" });
  await makeFund("StatsCanceled", { userId: donor._id, amount: 40, status: "canceled" });

  const afterStats = await request(app)
    .get("/api/v1/dashboard/stats")
    .set(auth(adminToken));
  assert.equal(afterStats.status, 200, JSON.stringify(afterStats.body));

  const beforeCents = Math.round(before.body.data.totalFunding * 100);
  const afterCents = Math.round(afterStats.body.data.totalFunding * 100);
  assert.equal(afterCents - beforeCents, 2000);
});
