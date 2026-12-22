import { sendContactNotification } from "../../config/mailer.js";
import { Contact } from "./contact.model.js";

/**
 * Contact module (API_ENDPOINTS.md § Contact):
 *   POST /api/v1/contact  public — store a homepage contact message + email admin
 *   GET  /api/v1/contact  admin  — list messages, newest first
 */

/** POST /api/v1/contact — zod already stripped unknown keys. */
export const createContactMessage = async (payload) => {
  const contact = await Contact.create(payload);

  // Stored messages remain the source of truth; an SMTP failure must not lose
  // the submission or leak provider details to the public client.
  try {
    await sendContactNotification(payload);
  } catch (error) {
    console.error("[contact] Failed to send email notification:", error.message);
  }

  return contact;
};

/** GET /api/v1/contact — admin content-management list, newest first. */
export const listContactMessages = () =>
  Contact.find().sort({ createdAt: -1 }).lean();
