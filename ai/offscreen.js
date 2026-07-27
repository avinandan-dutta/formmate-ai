chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  if (
    request?.type !== "FORMMATE_OFFSCREEN_OLLAMA_REQUEST" ||
    request?.target !== "formmate-offscreen"
  ) {
    return;
  }

  handleRequest(request)
    .then((result) => sendResponse({ offscreen: true, ...result }))
    .catch((error) => sendResponse({
      offscreen: true,
      ok: false,
      error: error.message || "The hidden Ollama request failed."
    }));
  return true;
});

async function handleRequest(request) {
  const endpoint = validateEndpoint(request.endpoint);
  const path = validatePath(request.path);
  const controller = new AbortController();
  const policy = globalThis.FormMateRequestPolicy || {};
  const maximumTimeout = Number(policy.MAX_OFFSCREEN_TIMEOUT_MS) || 300000;
  const defaultTimeout = Number(policy.CONNECTION_TIMEOUT_MS) || 12000;
  const timeoutMs = Math.max(
    1000,
    Math.min(Number(request.timeoutMs) || defaultTimeout, maximumTimeout)
  );
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${endpoint}${path}`, {
      method: request.options?.method || "GET",
      headers: request.options?.headers || {},
      body: request.options?.body,
      cache: "no-store",
      targetAddressSpace: "loopback",
      signal: controller.signal
    });
    const text = await response.text();
    const body = parseBody(text, response.headers.get("content-type"));

    if (!response.ok) {
      const detail = body?.error || body?.message || body?.text || "";
      return {
        ok: false,
        status: response.status,
        error: `Ollama request failed (${response.status})${detail ? `: ${detail}` : "."}`
      };
    }
    return { ok: true, status: response.status, body };
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("Ollama took too long to respond.");
    }
    throw new Error(`Hidden Ollama connection failed: ${error?.message || "Network error"}`);
  } finally {
    window.clearTimeout(timeout);
  }
}

function validateEndpoint(value) {
  const url = new URL(String(value || ""));
  if (
    url.protocol !== "http:" ||
    !["127.0.0.1", "localhost"].includes(url.hostname) ||
    url.port !== "11434"
  ) {
    throw new Error("Only local Ollama on port 11434 is allowed.");
  }
  return `${url.protocol}//${url.host}`;
}

function validatePath(value) {
  if (!["/api/tags", "/api/chat", "/api/embed"].includes(value)) {
    throw new Error("Unsupported Ollama API path.");
  }
  return value;
}

function parseBody(text, contentType = "") {
  if (contentType.includes("application/json")) return JSON.parse(text || "{}");
  try {
    return JSON.parse(text || "{}");
  } catch {
    const documentValue = new DOMParser().parseFromString(text, "text/html");
    return { text: documentValue.body?.textContent?.trim() || text };
  }
}
