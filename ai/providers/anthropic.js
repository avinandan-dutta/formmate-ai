(function registerAnthropicProvider(root, factory) {
  const Provider = factory(
    root.FormMateOllamaProvider,
    root.FormMateProfileGrounding || (typeof require === "function" ? require("../profile-grounding.js") : null),
    root.FormMateRequestPolicy || (typeof require === "function" ? require("../request-policy.js") : null)
  );
  root.FormMateAnthropicProvider = Provider;
  if (typeof module === "object" && module.exports) module.exports = Provider;
})(typeof globalThis !== "undefined" ? globalThis : this, function createAnthropicProvider(
  BaseProvider,
  grounding,
  requestPolicy
) {
  const policy = requestPolicy || {};
  const FALLBACK_MODELS = ["claude-sonnet-4-20250514", "claude-opus-4-20250514", "claude-3-5-haiku-20241022"];

  class AnthropicProvider extends BaseProvider {
    constructor(config, fetchImplementation = globalThis.fetch) { super(config, fetchImplementation, null); }

    async listModels() {
      try {
        const response = await this.request("/models?limit=100", { method: "GET", headers: this.headers() }, policy.CONNECTION_TIMEOUT_MS);
        const models = response.data || [];
        if (models.length) return models.map((model) => ({ id: model.id, label: model.display_name || model.id, size: 0, parameters: "Anthropic" }));
      } catch (error) {
        if (!/404|not found/i.test(String(error?.message || error))) throw error;
      }
      return FALLBACK_MODELS.map((id) => ({ id, label: id, size: 0, parameters: "Anthropic" }));
    }

    async testConnection() {
      const models = await this.listModels();
      return { connected: true, models, message: `Connected securely. Found ${models.length} Claude model(s).` };
    }

    async testModel() {
      if (!this.config.model) throw new Error("Choose a Claude model first.");
      const content = await this.complete("Reply with only the word OK.", "", 32, policy.MODEL_TEST_TIMEOUT_MS);
      if (!content) throw new Error("The selected model returned an empty test response.");
      return { connected: true, model: this.config.model, message: `${this.config.model} responded successfully.` };
    }

    async rewrite({ currentText, instruction, fieldLabel }) {
      const original = String(currentText || "").trim();
      const userInstruction = String(instruction || "").trim();
      if (!original) throw new Error("The selected field is empty.");
      if (!userInstruction) throw new Error("Write an instruction for the AI.");
      const content = await this.complete(
        `Field: ${String(fieldLabel || "Application response").slice(0, 300)}\n\nInstruction: ${userInstruction}\n\nCurrent field text:\n${original}`,
        "You are a careful professional writing editor inside a job-application form. Rewrite only the supplied field text. Preserve factual claims unless explicitly asked to change them. Never invent facts. Return only the revised text, with no explanation or markdown.",
        1200,
        policy.EDITOR_TIMEOUT_MS
      );
      const revised = BaseProvider.cleanModelOutput(content);
      if (!revised) throw new Error("Claude returned an empty response.");
      return revised;
    }

    async answerFieldBatch({ fieldBatch, knowledgeBase, pageContext, fastMode = false }) {
      const requestKnowledge = BaseProvider.selectKnowledgeForFields(knowledgeBase, fieldBatch, fastMode);
      const allowedEvidenceKeys = new Set(requestKnowledge.map((entry) => entry.key));
      const requestFields = fieldBatch.map((field) => ({
        ...field,
        retrievedEvidenceKeys: (field.retrievedEvidenceKeys || []).filter((key) => allowedEvidenceKeys.has(key))
      }));
      const messages = grounding.buildMessages(requestKnowledge, requestFields, BaseProvider.compactPageContext(pageContext, fastMode));
      const system = messages.filter((item) => item.role === "system").map((item) => item.content).join("\n");
      const user = messages.filter((item) => item.role !== "system").map((item) => `${item.role}: ${item.content}`).join("\n\n");
      const content = await this.complete(
        `${user}\n\nReturn a single valid JSON object matching this schema exactly:\n${JSON.stringify(grounding.createResponseSchema(requestFields, requestKnowledge))}`,
        system,
        BaseProvider.generationTokenBudget(requestFields, true, fastMode),
        fastMode ? policy.FAST_RETRY_TIMEOUT_MS : policy.GENERATION_TIMEOUT_MS
      );
      return grounding.parseSuggestions(content, requestFields, requestKnowledge);
    }

    async embedTexts() { throw new Error("Claude does not provide embeddings through this connection. FormMate will use fast lexical RAG."); }

    headers() {
      if (!this.config.apiKey) throw new Error("Enter your Anthropic API key.");
      return { "Content-Type": "application/json", "x-api-key": this.config.apiKey, "anthropic-version": "2023-06-01" };
    }

    async complete(prompt, system, maxTokens, timeoutMs) {
      const response = await this.request("/messages", {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ model: this.config.model, max_tokens: Math.max(32, maxTokens), temperature: 0, system, messages: [{ role: "user", content: prompt }] })
      }, timeoutMs);
      return (response.content || []).filter((item) => item.type === "text").map((item) => item.text).join("\n").trim();
    }

    async request(path, options, timeoutMs) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs || 60000);
      try {
        const response = await this.fetch(`${String(this.config.endpoint).replace(/\/$/, "")}${path}`, { ...options, signal: controller.signal });
        if (!response.ok) {
          const detail = await response.json().catch(() => ({}));
          throw new Error(`Anthropic request failed (${response.status})${detail?.error?.message ? `: ${detail.error.message}` : ""}.`);
        }
        return await response.json();
      } catch (error) {
        if (error?.name === "AbortError") throw new Error("Claude took too long to respond.");
        throw error;
      } finally { clearTimeout(timer); }
    }
  }
  return AnthropicProvider;
});
