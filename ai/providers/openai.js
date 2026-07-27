(function registerOpenAiProvider(root, factory) {
  const Provider = factory(
    root.FormMateOllamaProvider,
    root.FormMateProfileGrounding || (typeof require === "function" ? require("../profile-grounding.js") : null),
    root.FormMateRequestPolicy || (typeof require === "function" ? require("../request-policy.js") : null)
  );
  root.FormMateOpenAiProvider = Provider;
  if (typeof module === "object" && module.exports) module.exports = Provider;
})(typeof globalThis !== "undefined" ? globalThis : this, function createOpenAiProvider(
  BaseProvider,
  grounding,
  requestPolicy
) {
  const policy = requestPolicy || {};

  class OpenAiProvider extends BaseProvider {
    constructor(config, fetchImplementation = globalThis.fetch) {
      super(config, fetchImplementation, null);
    }

    async listModels() {
      const response = await this.request("/models", { method: "GET" }, policy.CONNECTION_TIMEOUT_MS);
      return (response.data || [])
        .map((model) => ({
          id: String(model.id || ""),
          label: String(model.id || ""),
          size: 0,
          parameters: String(model.owned_by || "OpenAI")
        }))
        .filter((model) => /^(?:gpt|o[0-9]|chatgpt|text-embedding)/i.test(model.id))
        .sort((left, right) => left.id.localeCompare(right.id));
    }

    async testConnection() {
      const models = await this.listModels();
      return {
        connected: true,
        models,
        message: models.length
          ? `Connected securely. Found ${models.length} available OpenAI text model(s).`
          : "Connected, but this API key has no available text models."
      };
    }

    async testModel() {
      if (!this.config.model) throw new Error("Choose an OpenAI model first.");
      const content = await this.complete([
        { role: "user", content: "Reply with only the word OK." }
      ], 32, policy.MODEL_TEST_TIMEOUT_MS);
      if (!String(content || "").trim()) throw new Error("The selected model returned an empty test response.");
      return { connected: true, model: this.config.model, message: `${this.config.model} responded successfully.` };
    }

    async rewrite({ currentText, instruction, fieldLabel }) {
      const original = String(currentText || "").trim();
      const userInstruction = String(instruction || "").trim();
      if (!original) throw new Error("The selected field is empty.");
      if (!userInstruction) throw new Error("Write an instruction for the AI.");
      const content = await this.complete([
        {
          role: "system",
          content: "You are a careful professional writing editor inside a job-application form. Rewrite only the supplied field text according to the user's instruction. Preserve factual claims unless explicitly asked to change them. Never invent facts. Return only the revised field text, with no explanation or markdown."
        },
        {
          role: "user",
          content: `Field: ${String(fieldLabel || "Application response").slice(0, 300)}\n\nInstruction: ${userInstruction}\n\nCurrent field text:\n${original}`
        }
      ], 1200, policy.EDITOR_TIMEOUT_MS);
      const revised = BaseProvider.cleanModelOutput(content);
      if (!revised) throw new Error("OpenAI returned an empty response.");
      return revised;
    }

    async answerFieldBatch({ fieldBatch, knowledgeBase, pageContext, fastMode = false }) {
      const requestKnowledge = BaseProvider.selectKnowledgeForFields(knowledgeBase, fieldBatch, fastMode);
      const allowedEvidenceKeys = new Set(requestKnowledge.map((entry) => entry.key));
      const requestFields = fieldBatch.map((field) => ({
        ...field,
        retrievedEvidenceKeys: (field.retrievedEvidenceKeys || []).filter((key) => allowedEvidenceKeys.has(key))
      }));
      const messages = grounding.buildMessages(
        requestKnowledge,
        requestFields,
        BaseProvider.compactPageContext(pageContext, fastMode)
      );
      const maxTokens = BaseProvider.generationTokenBudget(requestFields, true, fastMode);
      const schema = grounding.createResponseSchema(requestFields, requestKnowledge);
      let content;
      try {
        content = await this.complete(messages, maxTokens, fastMode ? policy.FAST_RETRY_TIMEOUT_MS : policy.GENERATION_TIMEOUT_MS, schema);
      } catch (error) {
        if (!/response_format|json_schema|schema/i.test(String(error?.message || error))) throw error;
        content = await this.complete(messages, maxTokens, fastMode ? policy.FAST_RETRY_TIMEOUT_MS : policy.GENERATION_TIMEOUT_MS);
      }
      return grounding.parseSuggestions(content, requestFields, requestKnowledge);
    }

    async embedTexts(inputs, model = this.config.embeddingModel) {
      const embeddingModel = String(model || "").trim();
      const texts = (Array.isArray(inputs) ? inputs : [inputs])
        .map((value) => String(value || "").trim().slice(0, 12000))
        .filter(Boolean);
      if (!embeddingModel || !texts.length) return [];
      const response = await this.request("/embeddings", {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ model: embeddingModel, input: texts, encoding_format: "float" })
      }, policy.EMBEDDING_TIMEOUT_MS);
      const vectors = (response.data || []).sort((left, right) => left.index - right.index)
        .map((item) => item.embedding);
      if (vectors.length !== texts.length || vectors.some((vector) => !Array.isArray(vector) || !vector.length)) {
        throw new Error("OpenAI returned an incomplete embedding batch.");
      }
      return vectors;
    }

    async complete(messages, maxTokens, timeoutMs, schema = null) {
      const body = {
        model: this.config.model,
        messages,
        temperature: 0,
        max_completion_tokens: Math.max(32, maxTokens)
      };
      if (schema) {
        body.response_format = {
          type: "json_schema",
          json_schema: { name: "formmate_answers", strict: true, schema }
        };
      }
      const response = await this.request("/chat/completions", {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify(body)
      }, timeoutMs);
      return String(response.choices?.[0]?.message?.content || "").trim();
    }

    headers() {
      if (!this.config.apiKey) throw new Error("Enter your OpenAI API key.");
      return { "Content-Type": "application/json", Authorization: `Bearer ${this.config.apiKey}` };
    }

    async request(path, options, timeoutMs) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs || 60000);
      try {
        const response = await this.fetch(`${String(this.config.endpoint).replace(/\/$/, "")}${path}`, {
          ...options,
          signal: controller.signal
        });
        if (!response.ok) {
          const detail = await response.json().catch(() => ({}));
          throw new Error(`OpenAI request failed (${response.status})${detail?.error?.message ? `: ${detail.error.message}` : ""}.`);
        }
        return await response.json();
      } catch (error) {
        if (error?.name === "AbortError") throw new Error("OpenAI took too long to respond.");
        throw error;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  return OpenAiProvider;
});
