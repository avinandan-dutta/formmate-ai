(function registerLocalOllamaClient(root, factory) {
  const client = factory();
  root.FormMateLocalOllamaClient = client;
  if (typeof module === "object" && module.exports) module.exports = client;
})(typeof globalThis !== "undefined" ? globalThis : this, function createLocalOllamaClient() {
  async function listModels(config, fetchImplementation = globalThis.fetch) {
    const endpoints = endpointCandidates(config?.endpoint);
    let lastError;

    for (const endpoint of endpoints) {
      try {
        const response = await fetchImplementation(`${endpoint}/api/tags`, {
          method: "GET",
          cache: "no-store",
          targetAddressSpace: "loopback"
        });

        if (!response.ok) {
          let detail = "";
          try {
            const body = await response.json();
            detail = body.error || body.message || "";
          } catch {
            detail = await response.text().catch(() => "");
          }
          throw new Error(
            `Ollama request failed (${response.status})${detail ? `: ${detail}` : "."}`
          );
        }

        const body = await response.json();
        return {
          connected: true,
          endpoint,
          models: (body.models || [])
            .map((model) => ({
              id: model.name || model.model,
              label: model.name || model.model,
              size: Number(model.size || 0),
              parameters: model.details?.parameter_size || ""
            }))
            .filter((model) => model.id)
        };
      } catch (error) {
        lastError = error;
      }
    }

    const diagnostic = [lastError?.name, lastError?.message]
      .filter(Boolean)
      .join(": ");
    throw new Error(
      "Chrome blocked local network access. Click Test connection and choose Allow when Chrome asks." +
      (diagnostic ? ` Browser detail: ${diagnostic}` : "")
    );
  }

  function endpointCandidates(endpoint) {
    const primary = normalizeEndpoint(endpoint);
    const candidates = [primary];
    const url = new URL(primary);

    if (url.hostname === "127.0.0.1") {
      url.hostname = "localhost";
      candidates.push(url.toString().replace(/\/$/, ""));
    } else if (url.hostname === "localhost") {
      url.hostname = "127.0.0.1";
      candidates.push(url.toString().replace(/\/$/, ""));
    }

    return [...new Set(candidates)];
  }

  function normalizeEndpoint(endpoint) {
    const url = new URL(String(endpoint || "http://127.0.0.1:11434").trim());
    if (url.protocol !== "http:") {
      throw new Error("Local Ollama must use an http:// address.");
    }
    if (!["127.0.0.1", "localhost"].includes(url.hostname) || url.port !== "11434") {
      throw new Error("Use http://127.0.0.1:11434 for local Ollama.");
    }
    url.pathname = "";
    url.search = "";
    url.hash = "";
    return url.toString().replace(/\/$/, "");
  }

  return { listModels, endpointCandidates, normalizeEndpoint };
});
