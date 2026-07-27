(function registerOffscreenClient(root, factory) {
  const client = factory();
  root.FormMateOffscreenClient = client;
  if (typeof module === "object" && module.exports) module.exports = client;
})(typeof globalThis !== "undefined" ? globalThis : this, function createOffscreenClient() {
  const DOCUMENT_PATH = "ai/offscreen.html";
  let creatingDocument;

  async function request(endpoint, path, options, timeoutMs) {
    await ensureDocument();
    const response = await chrome.runtime.sendMessage({
      type: "FORMMATE_OFFSCREEN_OLLAMA_REQUEST",
      target: "formmate-offscreen",
      endpoint,
      path,
      options: {
        method: options?.method || "GET",
        headers: options?.headers || {},
        body: options?.body
      },
      timeoutMs
    });

    if (!response?.offscreen) {
      throw new Error("The hidden Ollama connection document did not respond.");
    }
    if (!response.ok) {
      throw new Error(response.error || `Ollama request failed (${response.status || "unknown"}).`);
    }
    return response.body;
  }

  async function ensureDocument() {
    const documentUrl = chrome.runtime.getURL(DOCUMENT_PATH);
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ["OFFSCREEN_DOCUMENT"],
      documentUrls: [documentUrl]
    });
    if (contexts.length) return;

    if (!creatingDocument) {
      creatingDocument = chrome.offscreen.createDocument({
        url: DOCUMENT_PATH,
        reasons: ["DOM_PARSER"],
        justification: "Parse and relay responses from the user-configured local Ollama service."
      }).finally(() => {
        creatingDocument = null;
      });
    }
    await creatingDocument;
  }

  return { request, ensureDocument, DOCUMENT_PATH };
});
