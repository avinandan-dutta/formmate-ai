(function registerAiConfig(root, factory) {
  const value = factory();
  root.FormMateAiConfig = value;
  if (typeof module === "object" && module.exports) module.exports = value;
})(typeof globalThis !== "undefined" ? globalThis : this, function createAiConfig() {
  const STORAGE_KEY = "formMateAiConfig";
  const DEFAULT_CONFIG = Object.freeze({
    providerId: "ollama",
    endpoint: "http://127.0.0.1:11434",
    model: "",
    embeddingModel: "",
    apiKey: "",
    allowCloud: false,
    enabled: false
  });

  function normalize(config = {}) {
    return {
      providerId: String(config.providerId || DEFAULT_CONFIG.providerId),
      endpoint: normalizeEndpoint(config.endpoint || defaultEndpoint(config.providerId), config.providerId),
      model: String(config.model || "").trim(),
      embeddingModel: String(config.embeddingModel || "").trim(),
      apiKey: String(config.apiKey || "").trim(),
      allowCloud: Boolean(config.allowCloud),
      enabled: Boolean(config.enabled)
    };
  }

  function normalizeEndpoint(value, providerId = "ollama") {
    const url = new URL(String(value || DEFAULT_CONFIG.endpoint).trim());
    if (!["http:", "https:"].includes(url.protocol)) {
      throw new Error("The AI endpoint must use http:// or https://.");
    }
    url.pathname = String(providerId || "") === "ollama"
      ? url.pathname.replace(/\/api\/?$/, "").replace(/\/+$/, "")
      : url.pathname.replace(/\/+$/, "");
    url.search = "";
    url.hash = "";
    return url.toString().replace(/\/$/, "");
  }

  function defaultEndpoint(providerId) {
    if (providerId === "openai") return "https://api.openai.com/v1";
    if (providerId === "anthropic") return "https://api.anthropic.com/v1";
    return DEFAULT_CONFIG.endpoint;
  }

  function isSupportedLocalEndpoint(value) {
    try {
      const url = new URL(normalizeEndpoint(value, "ollama"));
      return ["localhost", "127.0.0.1"].includes(url.hostname) && url.port === "11434";
    } catch {
      return false;
    }
  }

  function isCloudModel(value) {
    return /:cloud$/i.test(String(value || "").trim());
  }

  function isCloudProvider(config = {}) {
    return String(config.providerId || "") !== "ollama" || isCloudModel(config.model);
  }

  return {
    STORAGE_KEY,
    DEFAULT_CONFIG,
    normalize,
    normalizeEndpoint,
    defaultEndpoint,
    isSupportedLocalEndpoint,
    isCloudModel,
    isCloudProvider
  };
});
