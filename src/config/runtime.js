const normalize = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

const isHttpsOrigin = (value) => {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

/**
 * True when the backend is running in a production deployment.
 *
 * Render always sets RENDER=true. Treating that as production keeps
 * Secure; SameSite=None cross-site auth cookies and proxy trust enabled even
 * when NODE_ENV was copied from a local .env (for example "development").
 * Local development stays on HTTP-friendly cookies unless RENDER/NODE_ENV
 * explicitly say otherwise.
 */
export function isProductionRuntime(env = process.env) {
  const nodeEnv = normalize(env.NODE_ENV);
  if (nodeEnv === "production") return true;
  if (normalize(env.RENDER) === "true") return true;

  // Non-local HTTPS frontend/backend origins also imply a production-style
  // cross-site deployment even if NODE_ENV was left unset.
  if (
    nodeEnv !== "development" &&
    isHttpsOrigin(env.BETTER_AUTH_URL) &&
    isHttpsOrigin(env.CLIENT_URL)
  ) {
    return true;
  }

  return false;
}
