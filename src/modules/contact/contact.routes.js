import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware.js";
import authorize from "../../middleware/authorize.middleware.js";
import { validate } from "../../middleware/validate.js";
import { contactSchema } from "./contact.validation.js";
import {
  createContactController,
  listContactsController,
} from "./contact.controller.js";

const router = Router();

/**
 *    Contact (API_ENDPOINTS.md § Contact, ROLE_PERMISSION_MATRIX):
 *   POST /api/v1/contact  public (rate limited 5 / 15 min in app.js)
 *   GET  /api/v1/contact  admin
 */
router.post("/", validate(contactSchema), createContactController);
router.get("/", authenticate, authorize("admin"), listContactsController);

export default router;
