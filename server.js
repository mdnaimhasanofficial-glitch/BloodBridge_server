// dotenv must load BEFORE any module reads process.env
// (app.js builds CORS origins at import time).
import "dotenv/config";

import app from "./app.js";
import { ensureReady, reportStartupError } from "./src/config/bootstrap.js";

// Vercel invokes the exported Express app directly. Avoid starting a listener
// there (and avoid an async listen/export race if Vercel selects server.js);
// Render/local runs still boot normally below.
const isVercel =
  process.env.VERCEL === "1" || process.env.VERCEL === "true";

if (!isVercel) {
  const start = async () => {
    try {
      await ensureReady();
      console.log("Database connection successfully!");

      const PORT = process.env.PORT || 4000;

      app.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}`);
      });
    } catch (error) {
      reportStartupError(error);
      process.exit(1);
    }
  };

  start();
}

export default app;
