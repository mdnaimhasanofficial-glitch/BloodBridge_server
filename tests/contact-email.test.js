/**
 * Contact email notification — POST /api/v1/contact emails the site owner
 * (default mdnaimhasan.official@gmail.com) via SMTP when credentials exist.
 */
import "dotenv/config";

import { after, before, test, mock } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";
import mongoose from "mongoose";
import nodemailer from "nodemailer";

import app from "../app.js";
import { Contact } from "../src/modules/contact/contact.model.js";
import { sendContactNotification } from "../src/config/mailer.js";

const runId = Date.now().toString(36);
const MAIL_ENV_KEYS = [
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_SECURE",
  "SMTP_USER",
  "SMTP_PASS",
  "CONTACT_EMAIL_TO",
];

let savedEnv;
let sent = [];

before(async () => {
  await mongoose.connect(process.env.MONGO_URI, { dbName: "BloodBridge_test" });
  savedEnv = Object.fromEntries(MAIL_ENV_KEYS.map((key) => [key, process.env[key]]));
});

after(async () => {
  mock.restoreAll();
  for (const key of MAIL_ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  await mongoose.disconnect();
});

test("contact notification skips gracefully when SMTP is not configured", async () => {
  for (const key of MAIL_ENV_KEYS) delete process.env[key];

  const sentResult = await sendContactNotification({
    name: "No SMTP",
    email: "nosmtp@example.com",
    message: "Should still be stored by the contact service.",
  });
  assert.equal(sentResult, false);
});

test("POST /contact stores the message and emails mdnaimhasan.official@gmail.com", async () => {
  process.env.SMTP_HOST = "smtp.test.local";
  process.env.SMTP_PORT = "465";
  process.env.SMTP_SECURE = "true";
  process.env.SMTP_USER = "bloodbridge-sender@test.local";
  process.env.SMTP_PASS = "test-app-password";
  delete process.env.CONTACT_EMAIL_TO;

  sent = [];
  mock.method(nodemailer, "createTransport", (config) => {
    assert.equal(config.host, "smtp.test.local");
    assert.equal(config.auth.user, "bloodbridge-sender@test.local");
    return {
      sendMail: async (options) => {
        sent.push(options);
        return { accepted: [options.to] };
      },
    };
  });

  const res = await request(app)
    .post("/api/v1/contact")
    .send({
      name: "Urgent Sender",
      email: "sender@example.com",
      message: "Need O- blood at Dhaka Medical College Hospital urgently.",
    });

  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(res.body.success, true);
  assert.equal(sent.length, 1);

  const mail = sent[0];
  assert.equal(mail.to, "mdnaimhasan.official@gmail.com");
  assert.equal(mail.replyTo, "sender@example.com");
  assert.match(mail.from, /bloodbridge-sender@test\.local/);
  assert.match(mail.subject, /Urgent Sender/);
  assert.match(mail.text, /Need O- blood at Dhaka Medical College Hospital urgently\./);
  assert.match(mail.text, /sender@example\.com/);

  const saved = await Contact.findById(res.body.data._id).lean();
  assert.ok(saved);
  assert.equal(saved.email, "sender@example.com");
  assert.equal(saved.message, "Need O- blood at Dhaka Medical College Hospital urgently.");
});
