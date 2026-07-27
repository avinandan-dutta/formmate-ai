(function registerOllamaProvider(root, factory) {
  const grounding = root.FormMateProfileGrounding ||
    (typeof require === "function" ? require("../profile-grounding.js") : null);
  const requestPolicy = root.FormMateRequestPolicy ||
    (typeof require === "function" ? require("../request-policy.js") : null);
  const Provider = factory(grounding, requestPolicy);
  root.FormMateOllamaProvider = Provider;
  if (typeof module === "object" && module.exports) module.exports = Provider;
})(typeof globalThis !== "undefined" ? globalThis : this, function createOllamaProvider(
  grounding,
  requestPolicy
) {
  const policy = requestPolicy || {
    CONNECTION_TIMEOUT_MS: 12000,
    MODEL_TEST_TIMEOUT_MS: 90000,
    GENERATION_TIMEOUT_MS: 300000,
    FAST_RETRY_TIMEOUT_MS: 180000,
    EMBEDDING_TIMEOUT_MS: 180000
  };

  class OllamaProvider {
    constructor(config, fetchImplementation = globalThis.fetch, requestImplementation = null) {
      this.config = config;
      this.fetch = fetchImplementation;
      this.requestImplementation = requestImplementation;
    }

    async listModels() {
      const response = await this.request(
        "/api/tags",
        { method: "GET" },
        policy.CONNECTION_TIMEOUT_MS
      );
      return (response.models || [])
        .map((model) => ({
          id: model.name || model.model,
          label: model.name || model.model,
          size: Number(model.size || 0),
          parameters: model.details?.parameter_size || ""
        }))
        .filter((model) => model.id);
    }

    async testConnection() {
      const models = await this.listModels();
      return {
        connected: true,
        models,
        message: models.length
          ? `Connected. Found ${models.length} local model(s).`
          : "Connected, but no local models are installed."
      };
    }

    async testModel() {
      if (!this.config.model) throw new Error("Choose an Ollama model first.");
      const response = await this.request("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: this.config.model,
          stream: false,
          think: false,
          keep_alive: "5m",
          options: {
            temperature: 0,
            num_predict: 64
          },
          messages: [
            {
              role: "user",
              content: "Reply with only the word OK."
            }
          ]
        })
      }, policy.MODEL_TEST_TIMEOUT_MS);

      if (!String(response.message?.content || "").trim()) {
        throw new Error("The selected model returned an empty test response.");
      }
      return {
        connected: true,
        model: this.config.model,
        cloud: isCloudModel(this.config.model),
        message: `${this.config.model} responded successfully.`
      };
    }

    async rewrite({ currentText, instruction, fieldLabel }) {
      if (!this.config.model) throw new Error("Choose an Ollama model first.");

      const original = String(currentText || "").trim();
      const userInstruction = String(instruction || "").trim();
      if (!original) throw new Error("The selected field is empty.");
      if (!userInstruction) throw new Error("Write an instruction for the AI.");
      if (original.length > 12000) throw new Error("This field is too long. Keep it under 12,000 characters.");
      if (userInstruction.length > 1000) throw new Error("Keep the instruction under 1,000 characters.");

      const response = await this.request("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: this.config.model,
          stream: false,
          think: false,
          keep_alive: "5m",
          options: {
            temperature: 0.2
          },
          messages: [
            {
              role: "system",
              content: [
                "You are a careful professional writing editor inside a job-application form.",
                "Rewrite only the supplied field text according to the user's instruction.",
                "Preserve all factual claims, names, numbers, dates, employers, skills, and meaning unless the user explicitly asks to remove or rephrase them.",
                "Never invent experience, qualifications, achievements, metrics, or personal facts.",
                "Return only the revised field text. Do not add explanations, labels, quotation marks, or markdown fences."
              ].join(" ")
            },
            {
              role: "user",
              content: [
                `Field: ${String(fieldLabel || "Application response").slice(0, 300)}`,
                `Instruction: ${userInstruction}`,
                "Current field text:",
                original
              ].join("\n\n")
            }
          ]
        })
      }, policy.GENERATION_TIMEOUT_MS);

      const revisedText = cleanModelOutput(response.message?.content);
      if (!revisedText) throw new Error("Ollama returned an empty response.");
      return revisedText;
    }

    async answerFields({
      profileEntries,
      knowledgeDocuments = [],
      fields,
      pageContext = {}
    }) {
      if (!this.config.model) throw new Error("Choose an Ollama model first.");
      if (!grounding) throw new Error("The profile-grounding module is unavailable.");

      const embeddingModel = String(this.config.embeddingModel || "").trim();
      const queryEmbeddings = {};
      const sourceEmbeddings = {};
      if (embeddingModel) {
        try {
          const queryInputs = grounding.prepareQueryInputs(fields, pageContext);
          const sourceInputs = grounding.prepareProfileEmbeddingInputs(profileEntries);
          const vectors = await this.embedTexts(
            [...queryInputs, ...sourceInputs].map((item) => item.text),
            embeddingModel
          );
          queryInputs.forEach((item, index) => {
            if (vectors[index]) queryEmbeddings[item.id] = vectors[index];
          });
          sourceInputs.forEach((item, index) => {
            const vector = vectors[queryInputs.length + index];
            if (vector) sourceEmbeddings[item.id] = vector;
          });
        } catch (error) {
          console.warn("FormMate semantic retrieval fell back to lexical retrieval.", error);
        }
      }

      const ragRequest = grounding.prepareRagRequest({
        profileEntries,
        knowledgeDocuments,
        fields,
        pageContext,
        queryEmbeddings,
        sourceEmbeddings,
        embeddingModel
      });
      const knowledgeBase = ragRequest.knowledgeBase;
      const preparedFields = ragRequest.fields;
      this.lastRetrievalStats = ragRequest.stats;
      this.lastAnswerDiagnostics = {
        attemptedFields: Array.isArray(fields) ? fields.length : 0,
        answerableFields: preparedFields.length,
        succeededFields: 0,
        retryCount: 0,
        failures: []
      };

      const answerableIds = new Set(preparedFields.map((field) => field.id));
      (Array.isArray(fields) ? fields : []).forEach((field) => {
        const id = String(field?.id || "").trim();
        if (!id || answerableIds.has(id)) return;
        this.lastAnswerDiagnostics.failures.push({
          id,
          label: String(field.label || field.question || "Unanswered field"),
          code: "no_evidence",
          message: "No relevant saved profile or document evidence was found."
        });
      });
      if (!knowledgeBase.length || !preparedFields.length) return [];

      const suggestions = [];
      const acceptedIds = new Set();
      for (const fieldBatch of grounding.chunkFields(preparedFields)) {
        let primary = [];
        let primaryError = null;
        try {
          primary = await this.answerFieldBatch({
            fieldBatch,
            knowledgeBase,
            pageContext: ragRequest.pageContext,
            fastMode: false
          });
        } catch (error) {
          primaryError = error;
          console.warn("FormMate AI field batch needs a compact retry.", error);
        }

        primary.forEach((suggestion) => {
          if (acceptedIds.has(suggestion.id)) return;
          acceptedIds.add(suggestion.id);
          suggestions.push(suggestion);
        });

        const retryTargets = fieldBatch.filter((field) =>
          !acceptedIds.has(field.id) &&
          (
            Boolean(primaryError) ||
            field.required ||
            field.answerFormat === "grounded_motivation"
          )
        );
        if (!retryTargets.length) continue;

        const recovery = await this.retryFieldsSeparately({
          fields: retryTargets,
          knowledgeBase,
          pageContext: ragRequest.pageContext,
          cause: primaryError
        });
        recovery.suggestions.forEach((suggestion) => {
          if (acceptedIds.has(suggestion.id)) return;
          acceptedIds.add(suggestion.id);
          suggestions.push(suggestion);
        });
        this.lastAnswerDiagnostics.retryCount += retryTargets.length;
        this.lastAnswerDiagnostics.failures.push(...recovery.failures);
      }

      this.lastAnswerDiagnostics.succeededFields = suggestions.length;
      return suggestions;
    }

    async answerFieldBatch({
      fieldBatch,
      knowledgeBase,
      pageContext,
      fastMode = false
    }) {
      const requestKnowledge = selectKnowledgeForFields(
        knowledgeBase,
        fieldBatch,
        fastMode
      );
      const allowedEvidenceKeys = new Set(requestKnowledge.map((entry) => entry.key));
      const requestFields = fieldBatch.map((field) => ({
        ...field,
        retrievedEvidenceKeys: (field.retrievedEvidenceKeys || [])
          .filter((key) => allowedEvidenceKeys.has(key))
      }));
      const requestBody = {
        model: this.config.model,
        stream: false,
        think: false,
        keep_alive: "5m",
        options: {
          temperature: 0,
          seed: 42,
          num_predict: generationTokenBudget(
            requestFields,
            isCloudModel(this.config.model),
            fastMode
          )
        },
        messages: grounding.buildMessages(
          requestKnowledge,
          requestFields,
          compactPageContext(pageContext, fastMode)
        )
      };
      if (!isCloudModel(this.config.model)) {
        requestBody.format = grounding.createResponseSchema(
          requestFields,
          requestKnowledge
        );
      }

      const response = await this.request("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody)
      }, fastMode
        ? policy.FAST_RETRY_TIMEOUT_MS
        : policy.GENERATION_TIMEOUT_MS);

      return grounding.parseSuggestions(
        response.message?.content,
        requestFields,
        requestKnowledge
      );
    }

    async retryFieldsSeparately({
      fields,
      knowledgeBase,
      pageContext,
      cause = null
    }) {
      const suggestions = [];
      const failures = [];
      for (const field of fields.slice(0, 6)) {
        try {
          const recovered = await this.answerFieldBatch({
            fieldBatch: [field],
            knowledgeBase,
            pageContext,
            fastMode: true
          });
          if (recovered.length) {
            suggestions.push(...recovered);
          } else {
            failures.push(createFieldFailure(
              field,
              cause,
              "no_supported_answer"
            ));
          }
        } catch (retryError) {
          console.warn(`FormMate could not recover AI answer ${field.id}.`, retryError);
          failures.push(createFieldFailure(field, retryError, "request_failed"));
        }
      }
      return { suggestions, failures };
    }

    async embedTexts(inputs, model = this.config.embeddingModel) {
      const embeddingModel = String(model || "").trim();
      const texts = (Array.isArray(inputs) ? inputs : [inputs])
        .map((input) => String(input || "").trim().slice(0, 12000))
        .filter(Boolean);
      if (!embeddingModel || !texts.length) return [];
      if (isCloudModel(embeddingModel)) {
        throw new Error("Choose a local Ollama embedding model.");
      }

      const vectors = [];
      for (let index = 0; index < texts.length; index += 48) {
        const batch = texts.slice(index, index + 48);
        const response = await this.request("/api/embed", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: embeddingModel,
            input: batch,
            truncate: true,
            keep_alive: "10m"
          })
        }, policy.EMBEDDING_TIMEOUT_MS);
        const batchVectors = Array.isArray(response.embeddings) ? response.embeddings : [];
        if (batchVectors.length !== batch.length) {
          throw new Error("Ollama returned an incomplete embedding batch.");
        }
        vectors.push(...batchVectors);
      }
      return vectors;
    }

    async request(path, options, timeoutMs) {
      const endpoints = localEndpointCandidates(this.config.endpoint);
      let lastError;

      for (const endpoint of endpoints) {
        if (this.requestImplementation) {
          try {
            return await this.requestImplementation(endpoint, path, options, timeoutMs);
          } catch (error) {
            lastError = error;
            if (isTimeoutError(error)) throw error;
            continue;
          }
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), timeoutMs);
        let response;

        try {
          response = await this.fetch(`${endpoint}${path}`, {
            ...options,
            targetAddressSpace: "loopback",
            signal: controller.signal
          });
        } catch (error) {
          if (error?.name === "AbortError") {
            throw new Error("Ollama took too long to respond.");
          }
          lastError = error;
          continue;
        } finally {
          clearTimeout(timeout);
        }

        if (!response.ok) {
          let detail = "";
          try {
            const body = await response.json();
            detail = body.error || body.message || "";
          } catch {
            detail = await response.text().catch(() => "");
          }
          throw new Error(`Ollama request failed (${response.status})${detail ? `: ${detail}` : "."}`);
        }

        return response.json();
      }

      if (lastError?.name === "AbortError") {
        throw new Error("Ollama took too long to respond.");
      }
      throw new Error(
        "Could not reach Ollama at localhost or 127.0.0.1. Make sure Ollama is running and then test again."
      );
    }
  }

  function localEndpointCandidates(endpoint) {
    const candidates = [String(endpoint || "").replace(/\/$/, "")];
    try {
      const url = new URL(candidates[0]);
      if (url.hostname === "localhost") {
        url.hostname = "127.0.0.1";
        candidates.push(url.toString().replace(/\/$/, ""));
      } else if (url.hostname === "127.0.0.1") {
        url.hostname = "localhost";
        candidates.push(url.toString().replace(/\/$/, ""));
      }
    } catch {
      // Configuration validation reports malformed endpoints before this code runs.
    }
    return [...new Set(candidates)];
  }

  function cleanModelOutput(value) {
    let output = String(value || "").trim();
    output = output
      .replace(/^```(?:text|markdown)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();

    const paragraphs = output.split(/\n\s*\n/);
    if (
      paragraphs.length > 1 &&
      paragraphs[0].length < 220 &&
      /^(?:here(?:'s| is)|sure|certainly|revised|updated|below is)/i.test(paragraphs[0])
    ) {
      output = paragraphs.slice(1).join("\n\n").trim();
    }

    if (
      output.length > 1 &&
      ((output.startsWith("\"") && output.endsWith("\"")) ||
        (output.startsWith("“") && output.endsWith("”")))
    ) {
      output = output.slice(1, -1).trim();
    }
    return output;
  }

  function responseTokenBudget(fields, cloud) {
    const fieldBudget = fields.reduce((total, field) => {
      if (field.answerFormat === "grounded_motivation") return total + 210;
      if (field.controlType === "textarea") return total + 120;
      return total + 55;
    }, 0);
    return cloud
      ? Math.min(2600, 420 + fieldBudget)
      : Math.min(1500, 180 + fieldBudget);
  }

  function generationTokenBudget(fields, cloud, fastMode) {
    const calculated = responseTokenBudget(fields, cloud);
    if (fastMode) return Math.min(calculated, cloud ? 360 : 220);
    if (
      fields.length === 1 &&
      fields[0]?.answerFormat === "grounded_motivation"
    ) {
      return Math.min(calculated, cloud ? 480 : 320);
    }
    return calculated;
  }

  function selectKnowledgeForFields(knowledgeBase, fields, fastMode) {
    const permittedKeys = new Set(
      fields.flatMap((field) => field.retrievedEvidenceKeys || [])
    );
    const sourceLimit = fastMode ? 2 : 8;
    const characterLimit = fastMode ? 2600 : 7000;
    const selected = [];
    let usedCharacters = 0;

    for (const entry of knowledgeBase) {
      if (permittedKeys.size && !permittedKeys.has(entry.key)) continue;
      const value = String(entry.value || "");
      if (selected.length >= sourceLimit) break;
      if (usedCharacters + value.length > characterLimit) continue;
      selected.push(entry);
      usedCharacters += value.length;
    }
    return selected;
  }

  function compactPageContext(pageContext = {}, fastMode = false) {
    return {
      title: String(pageContext.title || "").slice(0, 240),
      site: String(pageContext.site || "").slice(0, 120),
      headings: String(pageContext.headings || "").slice(0, fastMode ? 450 : 900),
      jobDescription: String(pageContext.jobDescription || "")
        .slice(0, fastMode ? 1000 : 2800)
    };
  }

  function createFieldFailure(field, error, fallbackCode) {
    const message = String(error?.message || error || "").replace(/\s+/g, " ").trim();
    let code = fallbackCode;
    if (/timeout|timed out|abort|took too long/i.test(message)) code = "timeout";
    else if (/json|parse|invalid|incomplete|empty|no response/i.test(message)) {
      code = "invalid_response";
    }
    return {
      id: String(field.id || ""),
      label: String(field.label || field.question || "Unanswered field"),
      code,
      message: message || (
        fallbackCode === "no_supported_answer"
          ? "The AI did not return a sufficiently supported answer."
          : "The AI request could not be completed."
      )
    };
  }

  function isTimeoutError(error) {
    return error?.name === "AbortError" ||
      /\b(?:timeout|timed out|abort|took too long)\b/i
        .test(String(error?.message || error || ""));
  }

  function isCloudModel(value) {
    return /:cloud$/i.test(String(value || "").trim());
  }

  OllamaProvider.cleanModelOutput = cleanModelOutput;
  OllamaProvider.responseTokenBudget = responseTokenBudget;
  OllamaProvider.generationTokenBudget = generationTokenBudget;
  OllamaProvider.selectKnowledgeForFields = selectKnowledgeForFields;
  OllamaProvider.compactPageContext = compactPageContext;
  OllamaProvider.isTimeoutError = isTimeoutError;
  OllamaProvider.localEndpointCandidates = localEndpointCandidates;
  OllamaProvider.isCloudModel = isCloudModel;
  return OllamaProvider;
});
