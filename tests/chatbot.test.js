/**
 * Chatbot module — API_ENDPOINTS.md § Chatbot, BUSINESS_LOGIC rule 20,
 * VALIDATION.md § Chatbot, SECURITY.md (20 / 15 min rate limit).
 *
 * No real AI provider call is made: provider HTTP is mocked with
 * `node:test` mock.method(globalThis, "fetch"). Without AI_API_KEY the route
 * fails honestly (503) — never a fabricated answer.
 */
import "dotenv/config";

import { afterEach, test, mock } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";

import app from "../app.js";

const savedKey = process.env.AI_API_KEY;
const savedModel = process.env.AI_MODEL;

const clearEnv = () => {
  delete process.env.AI_API_KEY;
  delete process.env.AI_MODEL;
};

const restoreEnv = () => {
  if (savedKey === undefined) delete process.env.AI_API_KEY;
  else process.env.AI_API_KEY = savedKey;
  if (savedModel === undefined) delete process.env.AI_MODEL;
  else process.env.AI_MODEL = savedModel;
};

afterEach(() => {
  mock.restoreAll();
  restoreEnv();
});

// All requests below share the 20 / 15-min budget in order:
// validation (2) + unconfigured (1) + mocked success/errors (4)
// + rate limit loop (13) ⇒ request 21 is the first 429.

test("POST /chatbot: empty/too-long messages → 400 with field errors", async () => {
  const empty = await request(app).post("/api/v1/chatbot").send({ message: "   " });
  assert.equal(empty.status, 400);
  assert.equal(empty.body.success, false);
  assert.equal(empty.body.errors?.[0]?.path, "message");

  const tooLong = await request(app)
    .post("/api/v1/chatbot")
    .send({ message: "x".repeat(501) });
  assert.equal(tooLong.status, 400);
  assert.equal(tooLong.body.errors?.[0]?.path, "message");
});

test("POST /chatbot: no AI_API_KEY → honest 503, no fabricated reply", async () => {
  clearEnv();
  const fetchMock = mock.method(globalThis, "fetch", async () => {
    throw new Error("fetch must not be called without a key");
  });

  const res = await request(app)
    .post("/api/v1/chatbot")
    .send({ message: "Who can donate blood?" });

  assert.equal(res.status, 503);
  assert.equal(res.body.success, false);
  assert.match(res.body.message, /not configured/i);
  assert.equal(fetchMock.mock.callCount(), 0);
  assert.equal(res.body.data, undefined);
});

test("POST /chatbot: OpenAI call uses system prompt + appends mandatory disclaimer", async () => {
  process.env.AI_API_KEY = "sk-test-key";
  delete process.env.AI_MODEL;

  const fetchMock = mock.method(globalThis, "fetch", async (url, options) => {
    assert.match(String(url), /api\.openai\.com\/v1\/chat\/completions$/);
    assert.equal(options.method, "POST");
    assert.equal(options.headers.Authorization, "Bearer sk-test-key");
    const body = JSON.parse(options.body);
    assert.equal(body.model, "gpt-4o-mini");
    assert.equal(body.messages[0].role, "system");
    assert.match(body.messages[0].content, /blood donation/i);
    assert.match(body.messages[0].content, /qualified healthcare professional/i);
    assert.deepEqual(body.messages[1], {
      role: "user",
      content: "Who can donate blood?",
    });
    return new Response(
      JSON.stringify({ choices: [{ message: { content: "Most healthy adults can donate." } }] }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  });

  const res = await request(app)
    .post("/api/v1/chatbot")
    .send({ message: "Who can donate blood?" });

  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.success, true);
  assert.equal(fetchMock.mock.callCount(), 1);
  assert.match(res.body.data.reply, /Most healthy adults can donate\./);
  assert.match(res.body.data.reply, /consult a qualified healthcare professional/i);
});

test("POST /chatbot: Gemini key (AIza…) routes to Gemini with x-goog-api-key", async () => {
  process.env.AI_API_KEY = "AIza-test-key";
  delete process.env.AI_MODEL;

  const fetchMock = mock.method(globalThis, "fetch", async (url, options) => {
    assert.match(String(url), /generativelanguage\.googleapis\.com/);
    assert.doesNotMatch(String(url), /AIza-test-key/);
    assert.equal(options.headers["x-goog-api-key"], "AIza-test-key");
    const body = JSON.parse(options.body);
    assert.match(body.systemInstruction.parts[0].text, /blood donation/i);
    assert.equal(body.contents[0].parts[0].text, "How should I prepare?");
    return new Response(
      JSON.stringify({
        candidates: [
          { content: { parts: [{ text: "Eat well and stay hydrated." }] } },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  });

  const res = await request(app)
    .post("/api/v1/chatbot")
    .send({ message: "How should I prepare?" });

  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(fetchMock.mock.callCount(), 1);
  assert.match(res.body.data.reply, /Eat well and stay hydrated\./);
  assert.match(res.body.data.reply, /consult a qualified healthcare professional/i);
});

test("POST /chatbot: provider error / network failure → safe 503, no key leak", async () => {
  process.env.AI_API_KEY = "sk-secret-test-key";

  mock.method(globalThis, "fetch", async () => {
    return new Response(JSON.stringify({ error: { message: "sk-secret-test-key" } }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  });

  const upstream = await request(app)
    .post("/api/v1/chatbot")
    .send({ message: "What happens during donation?" });
  assert.equal(upstream.status, 503);
  assert.equal(upstream.body.success, false);
  assert.match(upstream.body.message, /temporarily unavailable/i);
  assert.doesNotMatch(JSON.stringify(upstream.body), /sk-secret-test-key/);

  mock.restoreAll();
  mock.method(globalThis, "fetch", async () => {
    throw new Error("network down sk-secret-test-key");
  });

  const network = await request(app)
    .post("/api/v1/chatbot")
    .send({ message: "What should I do after donating?" });
  assert.equal(network.status, 503);
  assert.match(network.body.message, /temporarily unavailable/i);
  assert.doesNotMatch(JSON.stringify(network.body), /sk-secret-test-key/);
});

test("POST /chatbot: 20 / 15 min budget blocks the 21st request (429)", async () => {
  // Seven requests were sent above; 13 more reach the limit (20 total).
  for (let i = 1; i <= 13; i++) {
    const res = await request(app).post("/api/v1/chatbot").send({ message: "" });
    assert.equal(res.status, 400, `remaining request ${i}: ${res.status}`);
  }

  const blocked = await request(app)
    .post("/api/v1/chatbot")
    .send({ message: "One more question?" });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.success, false);
  assert.match(blocked.body.message, /too many requests/i);
});
