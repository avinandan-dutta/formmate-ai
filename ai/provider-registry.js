(function registerProviderRegistry(root, factory) {
  const registry = factory(root.FormMateOllamaProvider, root.FormMateOpenAiProvider, root.FormMateAnthropicProvider);
  root.FormMateProviderRegistry = registry;
  if (typeof module === "object" && module.exports) module.exports = registry;
})(typeof globalThis !== "undefined" ? globalThis : this, function createRegistry(OllamaProvider, OpenAiProvider, AnthropicProvider) {
  const providers = new Map();

  function register(providerId, providerFactory) {
    providers.set(providerId, providerFactory);
  }

  function create(config, dependencies = {}) {
    const factory = providers.get(config.providerId);
    if (!factory) throw new Error(`Unsupported AI provider: ${config.providerId}`);
    return factory(config, dependencies);
  }

  function list() {
    return [...providers.keys()];
  }

  register("ollama", (config, dependencies) =>
    new OllamaProvider(
      config,
      dependencies.fetchImplementation || globalThis.fetch,
      dependencies.requestImplementation || null
    )
  );
  register("openai", (config, dependencies) =>
    new OpenAiProvider(config, dependencies.fetchImplementation || globalThis.fetch)
  );
  register("anthropic", (config, dependencies) =>
    new AnthropicProvider(config, dependencies.fetchImplementation || globalThis.fetch)
  );

  return { register, create, list };
});
