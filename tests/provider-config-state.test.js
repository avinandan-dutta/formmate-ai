const assert = require("node:assert/strict");

global.FormMateAiConfig = require("../ai/config.js");

const storage = {};
global.chrome = {
  storage: {
    local: {
      async get(key) {
        return { [key]: storage[key] };
      },
      async set(values) {
        Object.assign(storage, values);
      }
    }
  }
};

const observedKeys = [];
global.FormMateProviderRegistry = {
  list() {
    return [
      { id: "ollama", label: "Ollama" },
      { id: "openai", label: "OpenAI API" },
      { id: "anthropic", label: "Claude by Anthropic" }
    ];
  },
  create(config) {
    observedKeys.push({ providerId: config.providerId, apiKey: config.apiKey });
    return {
      async testConnection() {
        return {
          connected: true,
          models: [{ id: `${config.providerId}-model`, label: `${config.providerId} model` }]
        };
      },
      async testModel() {
        return { connected: true, model: config.model };
      },
      async embedTexts() {
        return [[1, 0, 0]];
      }
    };
  }
};

const service = require("../ai/ai-service.js");

(async () => {
  await service.handle({
    type: "FORMMATE_AI_SAVE_CONFIG",
    config: {
      providerId: "openai",
      endpoint: "https://api.openai.com/v1",
      apiKey: "openai-secret",
      model: "openai-model",
      allowCloud: true
    }
  });

  await service.handle({
    type: "FORMMATE_AI_SAVE_CONFIG",
    config: {
      providerId: "anthropic",
      endpoint: "https://api.anthropic.com/v1",
      apiKey: "anthropic-secret",
      model: "anthropic-model",
      allowCloud: true
    }
  });

  const publicState = await service.handle({ type: "FORMMATE_AI_GET_CONFIG" });
  assert.equal(publicState.config.providerId, "anthropic");
  assert.equal(publicState.config.hasApiKey, true);
  assert.equal(publicState.config.apiKey, undefined);
  assert.equal(publicState.providerConfigs.openai.hasApiKey, true);
  assert.equal(publicState.providerConfigs.openai.apiKey, undefined);
  assert.equal(publicState.providerConfigs.anthropic.hasApiKey, true);
  assert.equal(publicState.providerConfigs.anthropic.apiKey, undefined);

  await service.handle({
    type: "FORMMATE_AI_LIST_MODELS",
    config: {
      providerId: "openai",
      endpoint: "https://api.openai.com/v1",
      apiKey: ""
    }
  });
  assert.deepEqual(observedKeys.at(-1), {
    providerId: "openai",
    apiKey: "openai-secret"
  });

  await service.handle({
    type: "FORMMATE_AI_LIST_MODELS",
    config: {
      providerId: "anthropic",
      endpoint: "https://api.anthropic.com/v1",
      apiKey: ""
    }
  });
  assert.deepEqual(observedKeys.at(-1), {
    providerId: "anthropic",
    apiKey: "anthropic-secret"
  });

  assert.equal(storage.formMateAiProviderConfigs.openai.apiKey, "openai-secret");
  assert.equal(storage.formMateAiProviderConfigs.anthropic.apiKey, "anthropic-secret");
  console.log("All provider-specific configuration state tests passed.");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
