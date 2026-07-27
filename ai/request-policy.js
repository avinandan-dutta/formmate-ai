(function registerAiRequestPolicy(root, factory) {
  const policy = factory();
  root.FormMateRequestPolicy = policy;
  if (typeof module === "object" && module.exports) module.exports = policy;
})(typeof globalThis !== "undefined" ? globalThis : this, function createAiRequestPolicy() {
  const policy = Object.freeze({
    CONNECTION_TIMEOUT_MS: 12000,
    MODEL_TEST_TIMEOUT_MS: 60000,
    EDITOR_TIMEOUT_MS: 120000,
    EMBEDDING_TIMEOUT_MS: 120000,
    GENERATION_TIMEOUT_MS: 300000,
    FAST_RETRY_TIMEOUT_MS: 180000,
    MAX_OFFSCREEN_TIMEOUT_MS: 300000
  });

  function clampOffscreenTimeout(value) {
    return Math.max(
      1000,
      Math.min(
        Number(value) || policy.CONNECTION_TIMEOUT_MS,
        policy.MAX_OFFSCREEN_TIMEOUT_MS
      )
    );
  }

  return Object.freeze({ ...policy, clampOffscreenTimeout });
});
