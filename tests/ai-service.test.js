const assert = require("node:assert/strict");

global.FormMateAiConfig = require("../ai/config.js");
global.FormMateProfileGrounding = require("../ai/profile-grounding.js");
global.FormMateOllamaProvider = require("../ai/providers/ollama.js");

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

global.fetch = async (url, options = {}) => {
  if (url.endsWith("/api/tags")) {
    return response({
      models: [{ name: "llama3.2:latest", size: 2000000000, details: { parameter_size: "3.2B" } }]
    });
  }
  if (url.endsWith("/api/embed")) {
    const request = JSON.parse(options.body);
    return response({
      model: request.model,
      embeddings: request.input.map(() => [1, 0, 0])
    });
  }
  if (url.endsWith("/api/chat")) {
    const request = JSON.parse(options.body);
    if (request.format) {
      return response({
        message: {
          content: JSON.stringify({
            answers: [
              {
                id: "field-2",
                answer: "Data Analytics",
                confidence: 0.9,
                evidenceKeys: ["skills"],
                evidenceQuotes: [{ key: "skills", quote: "SQL, Tableau" }],
                reason: "Grounded in saved skills."
              }
            ]
          })
        },
        done: true
      });
    }
    return response({ message: { content: "Revised field text." }, done: true });
  }
  return response({ error: "not found" }, 404);
};

global.FormMateProviderRegistry = require("../ai/provider-registry.js");
const service = require("../ai/ai-service.js");

(async () => {
  const models = await service.handle({
    type: "FORMMATE_AI_LIST_MODELS",
    config: {
      providerId: "ollama",
      endpoint: "http://localhost:11434"
    }
  });
  assert.equal(models.models[0].id, "llama3.2:latest");

  const saved = await service.handle({
    type: "FORMMATE_AI_SAVE_CONFIG",
    config: {
      providerId: "ollama",
      endpoint: "http://localhost:11434",
      model: "llama3.2:latest"
    }
  });
  assert.equal(saved.config.enabled, true);

  const embeddingSaved = await service.handle({
    type: "FORMMATE_AI_SAVE_CONFIG",
    config: {
      providerId: "ollama",
      endpoint: "http://localhost:11434",
      model: "llama3.2:latest",
      embeddingModel: "embeddinggemma"
    }
  });
  assert.equal(embeddingSaved.config.embeddingModel, "embeddinggemma");

  const indexed = await service.handle({
    type: "FORMMATE_AI_SAVE_KNOWLEDGE_DOCUMENT",
    payload: {
      id: "resume-test",
      name: "Resume.txt",
      type: "txt",
      method: "text extraction",
      text: "Work Experience\nBuilt analytics dashboards with SQL and Power BI."
    }
  });
  assert.ok(indexed.chunkCount >= 1);
  assert.equal(indexed.embedded, true);
  assert.equal(
    storage.formMateKnowledgeStore.documents[0].chunks[0].embedding.model,
    "embeddinggemma"
  );

  const rewrite = await service.handle({
    type: "FORMMATE_AI_REWRITE",
    payload: {
      currentText: "Old field text.",
      instruction: "Make it clearer.",
      fieldLabel: "Job description"
    }
  });
  assert.equal(rewrite.revisedText, "Revised field text.");

  const answers = await service.handle({
    type: "FORMMATE_AI_ANSWER_FIELDS",
    payload: {
      profileEntries: [
        {
          key: "skills",
          label: "Skills",
          value: "SQL, Tableau",
          sensitivity: "normal"
        }
      ],
      fields: [
        {
          id: "field-2",
          label: "Strongest area",
          controlType: "select",
          sensitivity: "normal",
          options: [{ value: "analytics", label: "Data Analytics" }]
        }
      ]
    }
  });
  assert.equal(answers.suggestions[0].value, "analytics");
  assert.equal(answers.diagnostics.succeededFields, 1);
  assert.deepEqual(answers.diagnostics.failures, []);

  await assert.rejects(
    service.handle({
      type: "FORMMATE_AI_SAVE_CONFIG",
      config: {
        providerId: "ollama",
        endpoint: "http://localhost:11434",
        model: "minimax-m3:cloud",
        allowCloud: false
      }
    }),
    /Confirm Ollama Cloud data sharing/
  );

  const cloudTest = await service.handle({
    type: "FORMMATE_AI_TEST_MODEL",
    config: {
      providerId: "ollama",
      endpoint: "http://localhost:11434",
      model: "minimax-m3:cloud",
      allowCloud: true
    }
  });
  assert.equal(cloudTest.cloud, true);

  const cloudSaved = await service.handle({
    type: "FORMMATE_AI_SAVE_CONFIG",
    config: {
      providerId: "ollama",
      endpoint: "http://localhost:11434",
      model: "minimax-m3:cloud",
      allowCloud: true
    }
  });
  assert.equal(cloudSaved.config.allowCloud, true);

  const disabled = await service.handle({ type: "FORMMATE_AI_DISABLE" });
  assert.equal(disabled.config.enabled, false);
  console.log("All modular AI service tests passed.");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});

function response(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return body;
    },
    async text() {
      return JSON.stringify(body);
    }
  };
}
