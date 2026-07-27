importScripts(
  chrome.runtime.getURL("ai/config.js"),
  chrome.runtime.getURL("ai/request-policy.js"),
  chrome.runtime.getURL("ai/knowledge-store.js"),
  chrome.runtime.getURL("ai/rag-retriever.js"),
  chrome.runtime.getURL("ai/profile-grounding.js"),
  chrome.runtime.getURL("ai/providers/ollama.js"),
  chrome.runtime.getURL("ai/providers/openai.js"),
  chrome.runtime.getURL("ai/providers/anthropic.js"),
  chrome.runtime.getURL("ai/provider-registry.js"),
  chrome.runtime.getURL("ai/offscreen-client.js"),
  chrome.runtime.getURL("ai/ai-service.js")
);

globalThis.FormMateAiService.installMessageHandler();
