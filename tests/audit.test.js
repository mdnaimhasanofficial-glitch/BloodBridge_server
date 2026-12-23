/**
 * Audit regression tests for cross-cutting backend issues.
 * No database connection or external provider calls are required.
 */
import "dotenv/config";

import { afterEach, test, mock } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";
import mongoose from "mongoose";

import { connectDB } from "../src/config/db.js";
import { isProductionRuntime } from "../src/config/runtime.js";
import { validateEnvironment } from "../src/config/validate-env.js";

afterEach(() => {
  mock.restoreAll();
});

test("connectDB rethrows MongoDB connection errors instead of swallowing them", async () => {
  mock.method(mongoose, "connect", async () => {
    throw new Error("test connection failure");
  });

  await assert.rejects(connectDB(), /test connection failure/);
});

test("validateEnvironment reports missing required variables by name only", () => {
  const errors = validateEnvironment({ NODE_ENV: "development" });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /MONGO_URI/);
  assert.match(errors[0], /BETTER_AUTH_SECRET/);
  assert.match(errors[0], /BETTER_AUTH_URL/);
  assert.match(errors[0], /CLIENT_URL/);
});

test("validateEnvironment enforces HTTPS origins and strong secret in production", () => {
  const errors = validateEnvironment({
    NODE_ENV: "production",
    MONGO_URI: "mongodb://example",
    BETTER_AUTH_SECRET: "short",
    BETTER_AUTH_URL: "http://api.example.com",
    CLIENT_URL: "http://localhost:3000",
  });
  assert.ok(errors.some((message) => /BETTER_AUTH_SECRET/.test(message)));
  assert.ok(errors.some((message) => /BETTER_AUTH_URL must use https/.test(message)));
  assert.ok(errors.some((message) => /CLIENT_URL must use https/.test(message)));
  assert.ok(errors.some((message) => /CLIENT_URL must not point to localhost/.test(message)));

  const valid = validateEnvironment({
    NODE_ENV: "production",
    MONGO_URI: "mongodb+srv://example",
    BETTER_AUTH_SECRET: "x".repeat(64),
    BETTER_AUTH_URL: "https://api.example.com",
    CLIENT_URL: "https://app.example.com",
  });
  assert.deepEqual(valid, []);
});

test("isProductionRuntime treats Render and NODE_ENV=production as production", () => {
  assert.equal(isProductionRuntime({ NODE_ENV: "production" }), true);
  assert.equal(
    isProductionRuntime({ NODE_ENV: "development", RENDER: "true" }),
    true
  );
  assert.equal(isProductionRuntime({ NODE_ENV: "development" }), false);
  assert.equal(
    isProductionRuntime({
      NODE_ENV: "development",
      BETTER_AUTH_URL: "https://api.example.com",
      CLIENT_URL: "https://app.example.com",
    }),
    false
  );
});

test("validateEnvironment enforces production rules on Render even when NODE_ENV is wrong", () => {
  const errors = validateEnvironment({
    NODE_ENV: "development",
    RENDER: "true",
    MONGO_URI: "mongodb://example",
    BETTER_AUTH_SECRET: "short",
    BETTER_AUTH_URL: "http://api.example.com",
    CLIENT_URL: "http://localhost:3000",
  });
  assert.ok(errors.some((message) => /BETTER_AUTH_SECRET/.test(message)));
  assert.ok(errors.some((message) => /BETTER_AUTH_URL must use https/.test(message)));
  assert.ok(errors.some((message) => /CLIENT_URL must use https/.test(message)));

  const valid = validateEnvironment({
    NODE_ENV: "development",
    RENDER: "true",
    MONGO_URI: "mongodb+srv://example",
    BETTER_AUTH_SECRET: "x".repeat(64),
    BETTER_AUTH_URL: "https://api.example.com",
    CLIENT_URL: "https://app.example.com",
  });
  assert.deepEqual(valid, []);
});

test("isProductionRuntime treats Vercel deployments as production", () => {
  assert.equal(isProductionRuntime({ VERCEL: "1", VERCEL_ENV: "production" }), true);
  assert.equal(
    isProductionRuntime({ NODE_ENV: "development", VERCEL: "1", VERCEL_ENV: "preview" }),
    true
  );
  assert.equal(
    isProductionRuntime({ NODE_ENV: "development", VERCEL: "1", VERCEL_ENV: "development" }),
    false
  );
});

test("validateEnvironment enforces production rules on Vercel even when NODE_ENV is wrong", () => {
  const errors = validateEnvironment({
    NODE_ENV: "development",
    VERCEL: "1",
    VERCEL_ENV: "production",
    MONGO_URI: "mongodb://example",
    BETTER_AUTH_SECRET: "short",
    BETTER_AUTH_URL: "http://api.example.com",
    CLIENT_URL: "http://localhost:3000",
  });
  assert.ok(errors.some((message) => /BETTER_AUTH_SECRET/.test(message)));
  assert.ok(errors.some((message) => /BETTER_AUTH_URL must use https/.test(message)));
  assert.ok(errors.some((message) => /CLIENT_URL must use https/.test(message)));
  assert.ok(errors.some((message) => /CLIENT_URL must not point to localhost/.test(message)));

  const valid = validateEnvironment({
    NODE_ENV: "development",
    VERCEL: "1",
    VERCEL_ENV: "production",
    MONGO_URI: "mongodb+srv://example",
    BETTER_AUTH_SECRET: "x".repeat(64),
    BETTER_AUTH_URL: "https://api.example.com",
    CLIENT_URL: "https://app.example.com",
  });
  assert.deepEqual(valid, []);
});

test("CORS: production app allows CLIENT_URL and rejects localhost:3000", async () => {
  const savedNodeEnv = process.env.NODE_ENV;
  const savedClientUrl = process.env.CLIENT_URL;
  process.env.NODE_ENV = "production";
  process.env.CLIENT_URL = "https://app.bloodbridge.test";

  try {
    const { default: prodApp } = await import(
      `../app.js?production-cors=${Date.now()}`
    );

    const localhost = await request(prodApp)
      .options("/api/v1/auth/me")
      .set("Origin", "http://localhost:3000")
      .set("Access-Control-Request-Method", "GET");
    assert.equal(localhost.headers["access-control-allow-origin"], undefined);

    const client = await request(prodApp)
      .options("/api/v1/auth/me")
      .set("Origin", "https://app.bloodbridge.test")
      .set("Access-Control-Request-Method", "GET")
      .set("Access-Control-Request-Headers", "authorization");
    assert.ok([200, 204].includes(client.status));
    assert.equal(
      client.headers["access-control-allow-origin"],
      "https://app.bloodbridge.test"
    );
    assert.equal(client.headers["access-control-allow-credentials"], "true");
  } finally {
    if (savedNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = savedNodeEnv;
    if (savedClientUrl === undefined) delete process.env.CLIENT_URL;
    else process.env.CLIENT_URL = savedClientUrl;
  }
});
