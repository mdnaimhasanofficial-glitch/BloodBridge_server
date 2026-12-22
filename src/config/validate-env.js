import { isProductionRuntime } from "./runtime.js";

/**
 * Fail-fast environment validation for production boot.
 * Only variable names are reported — never values/secrets.
 */
const REQUIRED_KEYS = [
  "MONGO_URI",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "CLIENT_URL",
];

const isLocalOrigin = (value) =>
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(value);

export function validateEnvironment(env = process.env) {
  const errors = [];
  const valueOf = (key) =>
    typeof env[key] === "string" ? env[key].trim() : "";

  const missing = REQUIRED_KEYS.filter((key) => !valueOf(key));
  if (missing.length > 0) {
    errors.push(`Missing required environment variables: ${missing.join(", ")}`);
  }

  if (isProductionRuntime(env)) {
    const secret = valueOf("BETTER_AUTH_SECRET");
    if (secret && secret.length < 32) {
      errors.push(
        "BETTER_AUTH_SECRET must be at least 32 characters in production"
      );
    }

    for (const key of ["BETTER_AUTH_URL", "CLIENT_URL"]) {
      const value = valueOf(key);
      if (!value) continue;

      let parsed;
      try {
        parsed = new URL(value);
      } catch {
        errors.push(`${key} must be a valid absolute URL`);
        continue;
      }

      if (parsed.protocol !== "https:") {
        errors.push(`${key} must use https:// in production`);
      }
      if (parsed.pathname !== "/" || parsed.search || parsed.hash) {
        errors.push(`${key} must be an origin only (no path, query, or trailing slash)`);
      }
      if (key === "CLIENT_URL" && isLocalOrigin(value)) {
        errors.push("CLIENT_URL must not point to localhost in production");
      }
    }
  }

  return errors;
}
