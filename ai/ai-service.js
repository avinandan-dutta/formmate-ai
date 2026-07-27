(function registerAiService(root, factory) {
  const service = factory(
    root.FormMateAiConfig,
    root.FormMateProviderRegistry,
    root.FormMateOffscreenClient,
    root.FormMateKnowledgeStore ||
      (typeof require === "function" ? require("./knowledge-store.js") : null)
  );
  root.FormMateAiService = service;
  if (typeof module === "object" && module.exports) module.exports = service;
})(typeof globalThis !== "undefined" ? globalThis : this, function createAiService(
  configTools,
  registry,
  offscreenClient,
  knowledgeStore
) {
  const PROVIDER_CONFIGS_KEY = "formMateAiProviderConfigs";

  async function getSavedConfig() {
    const stored = await chrome.storage.local.get(configTools.STORAGE_KEY);
    return configTools.normalize(stored[configTools.STORAGE_KEY] || configTools.DEFAULT_CONFIG);
  }

  async function getSavedProviderConfigs(activeConfig = null) {
    const current = activeConfig || await getSavedConfig();
    const stored = await chrome.storage.local.get(PROVIDER_CONFIGS_KEY);
    const raw = stored[PROVIDER_CONFIGS_KEY] || {};
    const profiles = {};
    ["ollama", "openai", "anthropic"].forEach((providerId) => {
      if (!raw[providerId]) return;
      profiles[providerId] = configTools.normalize({
        ...raw[providerId],
        providerId
      });
    });
    if (!profiles[current.providerId]) profiles[current.providerId] = current;
    return profiles;
  }

  async function handle(request) {
    switch (request.type) {
      case "FORMMATE_AI_GET_CONFIG": {
        const config = await getSavedConfig();
        const providerConfigs = await getSavedProviderConfigs();
        return {
          config: publicConfig(config),
          providerConfigs: publicProviderConfigs(providerConfigs),
          providers: registry.list()
        };
      }

      case "FORMMATE_AI_LIST_MODELS": {
        const config = await resolveRequestConfig(request.config);
        ensureSupportedEndpoint(config);
        const provider = createProvider(config);
        return provider.testConnection();
      }

      case "FORMMATE_AI_SAVE_CONFIG": {
        const config = await resolveRequestConfig({ ...request.config, enabled: true });
        ensureSupportedEndpoint(config);
        if (!config.model) throw new Error("Choose a model before saving.");
        ensureCloudConsent(config);
        if (config.embeddingModel) {
          if (config.providerId === "anthropic") {
            throw new Error("Claude uses FormMate's fast lexical RAG. It does not use an embedding model here.");
          }
          const vectors = await createProvider(config).embedTexts(
            ["FormMate semantic retrieval test"],
            config.embeddingModel
          );
          if (!vectors[0]?.length) {
            throw new Error("The selected embedding model did not return a vector.");
          }
        }
        const providerConfigs = await getSavedProviderConfigs();
        providerConfigs[config.providerId] = config;
        await chrome.storage.local.set({
          [configTools.STORAGE_KEY]: config,
          [PROVIDER_CONFIGS_KEY]: providerConfigs
        });
        return { config: publicConfig(config), message: `Connected to ${config.model}.` };
      }

      case "FORMMATE_AI_TEST_MODEL": {
        const config = await resolveRequestConfig(request.config);
        ensureSupportedEndpoint(config);
        if (!config.model) throw new Error("Choose a model before testing.");
        ensureCloudConsent(config);
        const provider = createProvider(config);
        return provider.testModel();
      }

      case "FORMMATE_AI_DISABLE": {
        const config = { ...(await getSavedConfig()), enabled: false };
        await chrome.storage.local.set({ [configTools.STORAGE_KEY]: config });
        return { config: publicConfig(config), message: "AI assistance disabled." };
      }

      case "FORMMATE_AI_REWRITE": {
        const config = await getSavedConfig();
        if (!config.enabled) throw new Error("Connect an AI provider in FormMate settings first.");
        ensureCloudConsent(config);
        const provider = createProvider(config);
        const revisedText = await provider.rewrite(request.payload || {});
        return { revisedText, model: config.model, providerId: config.providerId };
      }

      case "FORMMATE_AI_ANSWER_FIELDS": {
        const config = await getSavedConfig();
        if (!config.enabled) throw new Error("Connect an AI provider in FormMate settings first.");
        ensureCloudConsent(config);
        const provider = createProvider(config);
        const storedKnowledge = knowledgeStore
          ? await chrome.storage.local.get(knowledgeStore.STORAGE_KEY)
          : {};
        let documentStore = knowledgeStore
          ? knowledgeStore.normalize(storedKnowledge[knowledgeStore.STORAGE_KEY])
          : { documents: [] };
        try {
          documentStore = await ensureDocumentEmbeddings(documentStore, provider, config);
        } catch (error) {
          console.warn("FormMate document embeddings were unavailable; using lexical RAG.", error);
        }
        const suggestions = await provider.answerFields({
          ...(request.payload || {}),
          knowledgeDocuments: documentStore.documents
        });
        return {
          suggestions,
          retrievalStats: provider.lastRetrievalStats || {},
          diagnostics: provider.lastAnswerDiagnostics || {
            attemptedFields: 0,
            answerableFields: 0,
            succeededFields: suggestions.length,
            retryCount: 0,
            failures: []
          },
          model: config.model,
          providerId: config.providerId
        };
      }

      case "FORMMATE_AI_SAVE_KNOWLEDGE_DOCUMENT": {
        if (!knowledgeStore) throw new Error("The local knowledge-store module is unavailable.");
        const payload = request.payload || {};
        const document = knowledgeStore.createDocument({
          id: payload.id,
          name: payload.name,
          type: payload.type,
          method: payload.method,
          text: payload.text
        });
        if (!document.chunks.length) {
          throw new Error("The document did not contain reusable non-sensitive text.");
        }

        const stored = await chrome.storage.local.get(knowledgeStore.STORAGE_KEY);
        let documentStore = knowledgeStore.upsertDocument(
          stored[knowledgeStore.STORAGE_KEY],
          document
        );
        const config = await getSavedConfig();
        let embedded = false;
        let embeddingWarning = "";
        if (config.enabled && config.embeddingModel) {
          try {
            documentStore = await ensureDocumentEmbeddings(
              documentStore,
              createProvider(config),
              config
            );
            embedded = true;
          } catch (error) {
            embeddingWarning = error.message || "Semantic embedding indexing failed.";
          }
        }
        await chrome.storage.local.set({
          [knowledgeStore.STORAGE_KEY]: documentStore
        });
        return {
          documentId: document.id,
          chunkCount: document.chunks.length,
          embedded,
          embeddingWarning,
          message: embedded
            ? `Saved ${document.chunks.length} résumé evidence chunks with semantic embeddings.`
            : `Saved ${document.chunks.length} résumé evidence chunks for local retrieval.`
        };
      }

      default:
        throw new Error("Unknown AI request.");
    }
  }

  function ensureSupportedEndpoint(config) {
    if (config.providerId === "ollama" && !configTools.isSupportedLocalEndpoint(config.endpoint)) {
      throw new Error("This release supports local Ollama at localhost:11434 or 127.0.0.1:11434.");
    }
  }

  function ensureCloudConsent(config) {
    if (configTools.isCloudProvider(config) && !config.allowCloud) {
      throw new Error(config.providerId === "ollama"
        ? "Confirm Ollama Cloud data sharing before using a cloud model."
        : "Confirm cloud AI data sharing before using this provider.");
    }
    if (config.providerId !== "ollama" && !config.apiKey) {
      throw new Error(`Enter your ${config.providerId === "anthropic" ? "Anthropic" : "OpenAI"} API key.`);
    }
  }

  async function resolveRequestConfig(candidate = {}) {
    const stored = await getSavedConfig();
    const providerConfigs = await getSavedProviderConfigs(stored);
    const requestedProvider = String(candidate.providerId || stored.providerId || configTools.DEFAULT_CONFIG.providerId);
    const providerStored = providerConfigs[requestedProvider] || {};
    const suppliedKey = String(candidate.apiKey || "").trim();
    const reusableKey = String(providerStored.apiKey || "").trim();
    return configTools.normalize({
      ...configTools.DEFAULT_CONFIG,
      ...providerStored,
      ...candidate,
      providerId: requestedProvider,
      endpoint: candidate.endpoint || providerStored.endpoint ||
        configTools.defaultEndpoint(requestedProvider),
      apiKey: suppliedKey || reusableKey
    });
  }

  function publicConfig(config) {
    const { apiKey, ...safe } = config;
    return { ...safe, hasApiKey: Boolean(apiKey) };
  }

  function publicProviderConfigs(configs) {
    return Object.fromEntries(
      Object.entries(configs || {}).map(([providerId, config]) => [
        providerId,
        publicConfig(config)
      ])
    );
  }

  function createProvider(config) {
    return registry.create(config, {
      requestImplementation: offscreenClient?.request
    });
  }

  async function ensureDocumentEmbeddings(documentStore, provider, config) {
    if (!knowledgeStore || !config.embeddingModel) return documentStore;
    const missing = knowledgeStore.getMissingEmbeddingChunks(
      documentStore,
      config.embeddingModel
    );
    if (!missing.length) return documentStore;

    const vectors = await provider.embedTexts(
      missing.map((item) => item.text),
      config.embeddingModel
    );
    const embeddedChunks = missing.map((item, index) => ({
      ...item,
      vector: vectors[index]
    }));
    const updated = knowledgeStore.applyEmbeddings(
      documentStore,
      config.embeddingModel,
      embeddedChunks
    );
    await chrome.storage.local.set({
      [knowledgeStore.STORAGE_KEY]: updated
    });
    return updated;
  }

  function installMessageHandler() {
    chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
      if (!String(request?.type || "").startsWith("FORMMATE_AI_")) return;

      handle(request)
        .then((result) => sendResponse({ ok: true, ...result }))
        .catch((error) => sendResponse({ ok: false, error: error.message || "AI request failed." }));
      return true;
    });
  }

  return { handle, installMessageHandler };
});
