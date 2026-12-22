// dotenv must load BEFORE any module reads process.env
// (app.js builds CORS origins at import time).
import "dotenv/config";

import app from "./app.js";
import { connectDB } from "./src/config/db.js";
import { getAuth } from "./src/config/better-auth.js";
import { validateEnvironment } from "./src/config/validate-env.js";

const start = async () => {
  try {
    const envErrors = validateEnvironment();
    if (envErrors.length > 0) {
      console.error("Invalid environment configuration:");
      for (const message of envErrors) console.error(`- ${message}`);
      process.exit(1);
    }

    const PORT = process.env.PORT || 4000;

    await connectDB();
    console.log("Database connection successfully!");

    // Fail fast at boot if Better Auth config or the DB handle is unusable.
    getAuth();

    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

start();
