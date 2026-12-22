/**
 * Environment helpers for the AI Assistant.
 *
 * Values are read lazily on each call so tests can safely override
 * process.env without needing to re-import modules. Secrets are never logged
 * or returned to API clients.
 */

const readEnv = (key) => {
  const value = process.env[key];
  return typeof value === "string" ? value.trim() : "";
};

/**
 * Resolve the configured chatbot provider without assuming a key format for
 * explicitly named providers.
 *
 * Supported variables:
 *   BLOODBRIDGE_GIMINI_API  explicit Google Gemini key (existing workspace var)
 *   GEMINI_AI_MODEL         optional Gemini model override
 *   AI_API_KEY              generic key (AIza… -> Gemini, otherwise OpenAI)
 *   AI_MODEL                optional generic model override
 *
 * Generic AI_API_KEY takes precedence when both key names are present so the
 * documented behavior remains available; otherwise the Gemini-specific key is
 * used.
 */
export const getChatbotConfig = () => {
  const genericKey = readEnv("AI_API_KEY");
  const geminiKey = readEnv("BLOODBRIDGE_GIMINI_API");
  const apiKey = genericKey || geminiKey;

  if (!apiKey) {
    return { provider: null, apiKey: "", model: "" };
  }

  const provider = genericKey
    ? genericKey.startsWith("AIza")
      ? "gemini"
      : "openai"
    : "gemini";

  const model =
    provider === "gemini"
      ? readEnv("GEMINI_AI_MODEL") || readEnv("AI_MODEL") || "gemini-3.5-flash-lite"
      : readEnv("AI_MODEL") || "gpt-4o-mini";

  return { provider, apiKey, model };
};

/**
 * Backwards-compatible helper for callers that only need the Gemini values.
 * Returns empty strings when the configured provider is not Gemini or when no
 * key is configured.
 */
export const getGeminiKey = () => {
  const config = getChatbotConfig();
  if (config.provider !== "gemini") {
    return { gemini_api_key: "", gemini_model: "" };
  }
  return {
    gemini_api_key: config.apiKey,
    gemini_model: config.model,
  };
};
