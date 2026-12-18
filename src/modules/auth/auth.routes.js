
import { Router } from "express";

import {
  registerController,
  loginController,
  // logoutController,
  // getMeController,
} from "./auth.controller.js";
import { authenticate } from "../../middleware/auth.middleware.js";

// // Middlewares
// import { authenticate } from "../../middlewares/auth.middleware.js";

// // Validation
// import { validateRequest } from "../../middlewares/validate.middleware.js";
// import {
//   registerSchema,
//   loginSchema,
// } from "./auth.validation.js";

const router = Router();

// Public Routes
router.post(
  "/register",
  // validateRequest(registerSchema),
  registerController
);

router.get("/profile", authenticate, loginController);

// // Protected Routes
// router.post(
//   "/logout",
//   authenticate,
//   logoutController
// );

// router.get(
//   "/me",
//   authenticate,
//   getMeController
// );

export default router;
