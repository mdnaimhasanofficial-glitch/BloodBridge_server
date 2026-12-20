import { Contact } from "./contact.model.js";

/**
 * Contact module (API_ENDPOINTS.md § Contact):
 *   POST /api/v1/contact  public — store a homepage contact message
 *   GET  /api/v1/contact  admin  — list messages, newest first
 */

/** POST /api/v1/contact — zod already stripped unknown keys. */
export const createContactMessage = (payload) => Contact.create(payload);

/** GET /api/v1/contact — admin content-management list, newest first. */
export const listContactMessages = () =>
  Contact.find().sort({ createdAt: -1 }).lean();
