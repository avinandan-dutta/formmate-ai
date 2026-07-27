const addAiButton = document.querySelector("#add-ai-button");
const aiPanel = document.querySelector("#ai-config-panel");
const aiProvider = document.querySelector("#ai-provider");
const aiEndpoint = document.querySelector("#ai-endpoint");
const aiEndpointLabel = document.querySelector("#ai-endpoint-label");
const aiKeyRow = document.querySelector("#ai-key-row");
const aiApiKey = document.querySelector("#ai-api-key");
const aiKeyLabel = document.querySelector("#ai-key-label");
const aiKeyHelp = document.querySelector("#ai-key-help");
const aiModel = document.querySelector("#ai-model");
const aiModelHelp = document.querySelector("#ai-model-help");
const aiEmbeddingModel = document.querySelector("#ai-embedding-model");
const aiEmbeddingLabel = document.querySelector("#ai-embedding-label");
const aiEmbeddingHelp = document.querySelector("#ai-embedding-help");
const testAiButton = document.querySelector("#test-ai-connection");
const saveAiButton = document.querySelector("#save-ai-connection");
const disableAiButton = document.querySelector("#disable-ai");
const aiStatus = document.querySelector("#ai-config-status");
const connectionBadge = document.querySelector("#ai-connection-badge");
const ollamaOrigin = document.querySelector("#ollama-origin-value");
const ollamaSetupCommand = document.querySelector("#ollama-setup-command");
const copyOllamaCommandButton = document.querySelector("#copy-ollama-command");
const ollamaHelp = document.querySelector("#ollama-help");
const cloudConsentRow = document.querySelector("#ai-cloud-consent-row");
const cloudConsent = document.querySelector("#ai-cloud-consent");
const cloudConsentText = document.querySelector("#ai-cloud-consent-text");
const cloudNote = document.querySelector("#ai-cloud-note");
const localNetworkNote = document.querySelector(".local-network-note");

const PROVIDERS = Object.freeze({
  ollama: {
    endpoint: "http://127.0.0.1:11434",
    endpointLabel: "Local endpoint",
    keyLabel: "",
    connectionMessage: "Connecting to local Ollama… If Chrome asks for local network access, choose Allow.",
    readyMessage: "Connected. Choose an installed model or the optional Ollama Cloud model, then save.",
    supportsEmbeddings: true,
    modelHelp: "Smaller local models normally respond faster. Larger downloads usually improve quality but take longer.",
    consentName: "Ollama Cloud"
  },
  openai: {
    endpoint: "https://api.openai.com/v1",
    endpointLabel: "API endpoint",
    keyLabel: "OpenAI API key",
    connectionMessage: "Checking your OpenAI API connection…",
    readyMessage: "Connected. Choose one of the text models available to your API key, then save.",
    supportsEmbeddings: true,
    modelHelp: "Models are loaded from your OpenAI API account after the connection is tested.",
    consentName: "OpenAI"
  },
  anthropic: {
    endpoint: "https://api.anthropic.com/v1",
    endpointLabel: "API endpoint",
    keyLabel: "Anthropic API key",
    connectionMessage: "Checking your Claude API connection…",
    readyMessage: "Connected. Choose one of the Claude models available to your API key, then save.",
    supportsEmbeddings: false,
    modelHelp: "Claude models are loaded from your Anthropic API account after the connection is tested.",
    consentName: "Anthropic"
  }
});

const CLOUD_MODELS = [{ id: "minimax-m3:cloud", label: "MiniMax M3 — Ollama Cloud", size: 0, parameters: "" }];
let availableModels = [];
let savedConfig;
let providerConfigs = {};

document.addEventListener("DOMContentLoaded", loadAiConfiguration);
addAiButton.addEventListener("click", toggleAiPanel);
testAiButton.addEventListener("click", testAiConnection);
saveAiButton.addEventListener("click", saveAiConnection);
disableAiButton.addEventListener("click", disableAi);
aiEndpoint.addEventListener("input", resetConnectionTest);
aiApiKey.addEventListener("input", resetConnectionTest);
aiProvider.addEventListener("change", handleProviderChange);
aiModel.addEventListener("change", updateCloudState);
copyOllamaCommandButton.addEventListener("click", copyOllamaCommand);

async function loadAiConfiguration() {
  const extensionOrigin = chrome.runtime.getURL("").replace(/\/$/, "");
  ollamaOrigin.textContent = extensionOrigin;
  ollamaSetupCommand.textContent = `setx OLLAMA_ORIGINS "${extensionOrigin}"`;
  const response = await sendAiMessage({ type: "FORMMATE_AI_GET_CONFIG" });
  if (!response.ok) return setAiStatus(response.error, true);
  savedConfig = response.config;
  providerConfigs = response.providerConfigs || {
    [savedConfig.providerId]: savedConfig
  };
  aiProvider.value = savedConfig.providerId;
  applyProviderUi(savedConfig.providerId, false);
  aiEndpoint.value = savedConfig.endpoint;
  updateKeyPlaceholder(savedConfig);
  cloudConsent.checked = Boolean(savedConfig.allowCloud);
  aiEmbeddingModel.value = savedConfig.embeddingModel || "";
  if (savedConfig.enabled) {
    updateConnectedState(savedConfig.model);
    aiPanel.hidden = false;
    await loadModelsForSavedConfig();
  }
}

async function copyOllamaCommand() {
  await navigator.clipboard.writeText(ollamaSetupCommand.textContent);
  copyOllamaCommandButton.textContent = "Copied";
  window.setTimeout(() => { copyOllamaCommandButton.textContent = "Copy setup command"; }, 1800);
}

async function toggleAiPanel() {
  aiPanel.hidden = !aiPanel.hidden;
  if (!aiPanel.hidden) {
    aiPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    if (!availableModels.length) await requestModels(true);
  }
}

async function handleProviderChange() {
  const provider = providerInfo();
  const storedProvider = providerConfigs[aiProvider.value] || {};
  aiEndpoint.value = storedProvider.endpoint || provider.endpoint;
  aiApiKey.value = "";
  aiEmbeddingModel.value = storedProvider.embeddingModel || "";
  cloudConsent.checked = Boolean(storedProvider.allowCloud);
  updateKeyPlaceholder(storedProvider);
  applyProviderUi(aiProvider.value, true);
  setDraftConnectionState();
  if (aiProvider.value !== "ollama" && storedProvider.hasApiKey) {
    setAiStatus(`Loading the models available to your saved ${provider.keyLabel}…`);
    await requestModels(true);
    return;
  }
  setAiStatus(
    aiProvider.value === "ollama"
      ? "Test this Ollama connection to load its models."
      : `Enter your ${provider.keyLabel}, then test the connection to load available models.`
  );
}

function applyProviderUi(providerId, resetModel) {
  const provider = PROVIDERS[providerId] || PROVIDERS.ollama;
  const remote = providerId !== "ollama";
  aiEndpointLabel.textContent = provider.endpointLabel;
  aiKeyRow.hidden = !remote;
  aiKeyLabel.textContent = provider.keyLabel;
  aiKeyHelp.textContent = remote
    ? "Saved only in this browser profile and never added to your FormMate profile. For a shared public product, use a secure server instead of a personal key."
    : "";
  aiModelHelp.textContent = provider.modelHelp;
  aiEmbeddingModel.closest("label").hidden = false;
  aiEmbeddingLabel.textContent = provider.supportsEmbeddings
    ? "Optional RAG embedding model"
    : "RAG retrieval";
  if (!provider.supportsEmbeddings) {
    renderEmbeddingModels([]);
  }
  ollamaHelp.hidden = remote;
  localNetworkNote.hidden = remote;
  cloudConsentText.textContent =
    `I understand that retrieved safe profile/résumé evidence, page context, form questions and AI editor text will be sent to ${provider.consentName} when this provider is used.`;
  cloudNote.innerHTML = remote
    ? `<strong>${provider.consentName} API:</strong> Usage is billed by your provider account. FormMate keeps deterministic matching local and sends only safe context needed for AI assistance.`
    : `<strong>Ollama Cloud:</strong> Sign in inside Ollama before selecting a cloud model.`;
  if (resetModel) {
    const hasSavedKey = Boolean(providerConfigs[providerId]?.hasApiKey);
    renderModelPrompt(remote
      ? hasSavedKey
        ? "Loading models from your saved connection"
        : "Enter API key and test connection to load models"
      : "Test connection to load installed models");
  }
  updateCloudState();
}

async function loadModelsForSavedConfig() {
  const response = await requestModels(false);
  if (response.ok && savedConfig?.model) {
    aiModel.value = savedConfig.model;
    if (savedConfig.embeddingModel) aiEmbeddingModel.value = savedConfig.embeddingModel;
    updateCloudState();
  }
}

async function testAiConnection() { await requestModels(true); }

async function requestModels(showSuccess) {
  const draft = getDraftConfig();
  const storedProvider = providerConfigs[draft.providerId] || {};
  if (draft.providerId !== "ollama" && !draft.apiKey && !storedProvider.hasApiKey) {
    setAiStatus(`Paste your ${providerInfo().keyLabel} first.`, true);
    aiApiKey.focus();
    return { ok: false, error: "API key required" };
  }
  setAiBusy(true);
  setAiStatus(providerInfo().connectionMessage);
  const response = await sendAiMessage({ type: "FORMMATE_AI_LIST_MODELS", config: draft });
  setAiBusy(false);
  if (!response.ok) {
    availableModels = [];
    renderModels([]);
    renderEmbeddingModels([]);
    setConnectionIssueState();
    setAiStatus(response.error || "Could not connect. Check the endpoint and credentials.", true);
    return response;
  }
  availableModels = mergeProviderModels(response.models || [], draft.providerId)
    .filter((model) => !isEmbeddingModel(model.id));
  renderModels(availableModels);
  renderEmbeddingModels(response.models || []);
  if (showSuccess) {
    setTestedConnectionState();
    setAiStatus(providerInfo().readyMessage);
  }
  return { ok: true, ...response };
}

async function saveAiConnection() {
  const config = getDraftConfig();
  if (!config.model) return setAiStatus("Choose a model.", true);
  if (isCloudProvider(config) && !config.allowCloud) return setAiStatus("Tick the data-sharing confirmation before saving a cloud provider.", true);
  const storedProvider = providerConfigs[config.providerId] || {};
  if (config.providerId !== "ollama" && !config.apiKey && !storedProvider.hasApiKey) {
    return setAiStatus(`Paste your ${providerInfo().keyLabel}.`, true);
  }
  setAiBusy(true);
  setAiStatus(`Testing ${config.model}…`);
  const testResponse = await sendAiMessage({ type: "FORMMATE_AI_TEST_MODEL", config });
  if (!testResponse.ok) {
    setAiBusy(false);
    return setAiStatus(testResponse.error, true);
  }
  const response = await sendAiMessage({ type: "FORMMATE_AI_SAVE_CONFIG", config });
  setAiBusy(false);
  if (!response.ok) return setAiStatus(response.error, true);
  savedConfig = response.config;
  providerConfigs[savedConfig.providerId] = savedConfig;
  aiApiKey.value = "";
  updateKeyPlaceholder(savedConfig);
  updateConnectedState(savedConfig.model);
  setAiStatus(`${response.message} ${savedConfig.embeddingModel ? `Semantic RAG uses ${savedConfig.embeddingModel}.` : "Fast lexical RAG is enabled."} Review every generated answer before filling.`);
}

async function disableAi() {
  const response = await sendAiMessage({ type: "FORMMATE_AI_DISABLE" });
  if (!response.ok) return setAiStatus(response.error, true);
  savedConfig = response.config;
  connectionBadge.textContent = "Disabled";
  connectionBadge.classList.remove("connected");
  addAiButton.innerHTML = "<span>+</span> Add AI";
  disableAiButton.hidden = true;
  setAiStatus(response.message);
}

function renderModels(models) {
  const previous = providerConfigs[aiProvider.value]?.model || aiModel.value;
  aiModel.replaceChildren();
  if (!models.length) {
    aiModel.append(new Option("No models available", ""));
    aiModel.disabled = true;
    saveAiButton.disabled = true;
    return;
  }
  const localSizes = models.map((model) => model.size).filter((size) => size > 0);
  const smallest = localSizes.length ? Math.min(...localSizes) : 0;
  models.forEach((model) => {
    const size = model.size ? `${(model.size / 1024 ** 3).toFixed(1)} GB` : "";
    const hint = smallest && model.size === smallest ? "smallest installed" : "";
    aiModel.append(new Option([model.label, model.parameters, size, hint].filter(Boolean).join(" · "), model.id));
  });
  aiModel.disabled = false;
  saveAiButton.disabled = false;
  if (models.some((model) => model.id === previous)) aiModel.value = previous;
  updateCloudState();
}

function renderEmbeddingModels(models) {
  const label = aiEmbeddingModel.closest("label");
  const providerId = aiProvider.value;
  const provider = providerInfo();
  if (!provider.supportsEmbeddings) {
    aiEmbeddingModel.replaceChildren(
      new Option("Fast lexical RAG — no separate embedding model required", "")
    );
    aiEmbeddingModel.disabled = true;
    aiEmbeddingHelp.textContent =
      "Claude uses FormMate's fast lexical retrieval. Your saved profile and résumé evidence are still used to ground every answer.";
    return;
  }
  const previous = providerConfigs[providerId]?.embeddingModel || aiEmbeddingModel.value;
  aiEmbeddingModel.replaceChildren(new Option("Fast lexical retrieval — no embedding model", ""));
  const candidates = providerId === "ollama"
    ? models.filter((model) => !/:cloud$/i.test(model.id))
    : models.filter((model) => isEmbeddingModel(model.id));
  candidates.forEach((model) => {
    aiEmbeddingModel.append(new Option(`${model.label} · semantic retrieval`, model.id));
  });
  aiEmbeddingHelp.textContent = providerId === "ollama"
    ? "Choose an installed Ollama embedding model. Leave this blank for faster lexical retrieval."
    : candidates.length
      ? "Choose an OpenAI embedding model for semantic retrieval, or leave this blank for faster lexical retrieval."
      : "No OpenAI embedding model was available to this API key. FormMate will use fast lexical retrieval.";
  aiEmbeddingModel.disabled = false;
  if ([...aiEmbeddingModel.options].some((option) => option.value === previous)) aiEmbeddingModel.value = previous;
}

function mergeProviderModels(models, providerId) {
  const merged = [...models];
  if (providerId === "ollama") CLOUD_MODELS.forEach((model) => {
    if (!merged.some((existing) => existing.id === model.id)) merged.push(model);
  });
  return merged;
}

function getDraftConfig() {
  const providerId = aiProvider.value;
  return {
    providerId,
    endpoint: aiEndpoint.value.trim(),
    apiKey: aiApiKey.value.trim(),
    model: aiModel.value,
    embeddingModel: aiEmbeddingModel.closest("label").hidden ? "" : aiEmbeddingModel.value,
    allowCloud: isCloudProvider({ providerId, model: aiModel.value }) && cloudConsent.checked,
    enabled: true
  };
}

function updateConnectedState(model) {
  connectionBadge.textContent = `Connected · ${model}`;
  connectionBadge.classList.add("connected");
  connectionBadge.classList.remove("testing");
  addAiButton.innerHTML = "<span>✓</span> AI connected";
  disableAiButton.hidden = false;
}

function setDraftConnectionState() {
  connectionBadge.textContent = "Not tested";
  connectionBadge.classList.remove("connected", "testing");
  addAiButton.innerHTML = "<span>+</span> Add AI";
}

function setTestedConnectionState() {
  connectionBadge.textContent = "Connection tested";
  connectionBadge.classList.remove("connected");
  connectionBadge.classList.add("testing");
}

function setConnectionIssueState() {
  connectionBadge.textContent = "Needs attention";
  connectionBadge.classList.remove("connected", "testing");
  addAiButton.innerHTML = "<span>!</span> Check AI";
}

function updateKeyPlaceholder(providerConfig = {}) {
  aiApiKey.placeholder = providerConfig.hasApiKey
    ? `Saved ${providerInfo().keyLabel} — paste a new key to replace it`
    : "Paste your API key";
}

function renderModelPrompt(message) {
  availableModels = [];
  aiModel.replaceChildren(new Option(message, ""));
  aiModel.disabled = true;
  saveAiButton.disabled = true;
}

function updateCloudState() {
  const cloud = isCloudProvider(getDraftConfig());
  cloudConsentRow.hidden = !cloud;
  cloudNote.hidden = !cloud;
}

function isCloudProvider(config) { return config.providerId !== "ollama" || /:cloud$/i.test(String(config.model || "")); }
function isEmbeddingModel(model) { return /(?:embed|embedding|minilm|nomic|bge)/i.test(String(model || "")); }
function providerInfo() { return PROVIDERS[aiProvider.value] || PROVIDERS.ollama; }

function resetConnectionTest() {
  const hasSavedKey = Boolean(providerConfigs[aiProvider.value]?.hasApiKey);
  renderModelPrompt(
    aiProvider.value === "ollama"
      ? "Test connection to load installed models"
      : hasSavedKey
        ? "Test connection to reload available models"
        : "Enter API key and test connection to load models"
  );
  renderEmbeddingModels([]);
  setDraftConnectionState();
  setAiStatus("Test the connection again after changing provider settings.");
}

function setAiBusy(isBusy) {
  testAiButton.disabled = isBusy;
  saveAiButton.disabled = isBusy || !availableModels.length;
  aiModel.disabled = isBusy || !availableModels.length;
  aiEmbeddingModel.disabled = isBusy || !availableModels.length;
  cloudConsent.disabled = isBusy;
  aiApiKey.disabled = isBusy;
  testAiButton.textContent = isBusy ? "Connecting…" : "Test connection";
}

function setAiStatus(text, isError = false) {
  aiStatus.textContent = text || "";
  aiStatus.classList.toggle("error", isError);
}

async function sendAiMessage(message) {
  try { return await chrome.runtime.sendMessage(message); }
  catch (error) { return { ok: false, error: error.message || "The FormMate AI service is unavailable." }; }
}
