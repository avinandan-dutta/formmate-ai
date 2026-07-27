const assert = require("node:assert/strict");

const configTools = require("../ai/config.js");
const OllamaProvider = require("../ai/providers/ollama.js");

assert.equal(
  configTools.normalizeEndpoint("http://localhost:11434/api/"),
  "http://localhost:11434"
);
assert.equal(configTools.isSupportedLocalEndpoint("http://127.0.0.1:11434"), true);
assert.equal(configTools.isSupportedLocalEndpoint("https://example.com"), false);
assert.equal(configTools.isCloudModel("minimax-m3:cloud"), true);
assert.equal(configTools.isCloudModel("llama3.2:latest"), false);
assert.deepEqual(
  OllamaProvider.localEndpointCandidates("http://localhost:11434"),
  ["http://localhost:11434", "http://127.0.0.1:11434"]
);
assert.equal(
  OllamaProvider.cleanModelOutput("Here is the revised text:\n\n1. First\n2. Second"),
  "1. First\n2. Second"
);
assert.equal(OllamaProvider.cleanModelOutput("```text\nUpdated answer\n```"), "Updated answer");
assert.ok(OllamaProvider.responseTokenBudget([
  { answerFormat: "grounded_motivation", controlType: "textarea" },
  { answerFormat: "grounded_motivation", controlType: "textarea" }
], false) >= 580);

let chatRequest;
let tagRequestOptions;
let embedRequest;
const mockFetch = async (url, options = {}) => {
  if (url.endsWith("/api/tags")) {
    tagRequestOptions = options;
    return response({
      models: [
        {
          name: "llama3.2:latest",
          size: 2019393189,
          details: { parameter_size: "3.2B" }
        }
      ]
    });
  }

  if (url.endsWith("/api/embed")) {
    embedRequest = JSON.parse(options.body);
    return response({
      model: embedRequest.model,
      embeddings: embedRequest.input.map((_, index) =>
        index % 2 ? [0, 1, 0] : [1, 0, 0]
      )
    });
  }

  if (url.endsWith("/api/chat")) {
    chatRequest = JSON.parse(options.body);
    if (chatRequest.format) {
      const isRagDocumentRequest = chatRequest.messages?.[1]?.content?.includes("field-rag");
      return response({
        message: {
          role: "assistant",
          content: JSON.stringify(isRagDocumentRequest
            ? {
              answers: [{
                id: "field-rag",
                answer: "Built forecasting models and automated reporting pipelines.",
                confidence: 0.94,
                evidenceKeys: ["doc_resume_experience"],
                evidenceQuotes: [{
                  key: "doc_resume_experience",
                  quote: "Built forecasting models and automated reporting pipelines."
                }]
              }]
            }
            : {
              answers: [{
                id: "field-7",
                answer: "Data Analytics",
                confidence: 0.9,
                evidenceKeys: ["skills"],
                evidenceQuotes: [{
                  key: "skills",
                  quote: "SQL, Power BI, Tableau"
                }],
                reason: "The saved skills are analytics tools."
              }]
            })
        },
        done: true
      });
    }
    return response({
      message: {
        role: "assistant",
        content: "1. Built dashboards.\n2. Improved reporting.\n3. Automated validation."
      },
      done: true
    });
  }
  return response({ error: "not found" }, 404);
};

const provider = new OllamaProvider({
  endpoint: "http://localhost:11434",
  model: "llama3.2:latest"
}, mockFetch);

(async () => {
  const connection = await provider.testConnection();
  assert.equal(connection.connected, true);
  assert.equal(connection.models[0].id, "llama3.2:latest");
  assert.equal(connection.models[0].parameters, "3.2B");
  assert.equal(tagRequestOptions.targetAddressSpace, "loopback");

  const result = await provider.rewrite({
    currentText: "1. Built dashboards.\n2. Improved reports.\n3. Did checks.",
    instruction: "Make point 3 more professional.",
    fieldLabel: "Job description"
  });

  assert.match(result, /Automated validation/);
  assert.equal(chatRequest.stream, false);
  assert.equal(chatRequest.think, false);
  assert.equal(chatRequest.options.temperature, 0.2);
  assert.match(chatRequest.messages[0].content, /Never invent/);
  assert.match(chatRequest.messages[1].content, /Make point 3/);

  const suggestions = await provider.answerFields({
    profileEntries: [
      {
        key: "skills",
        label: "Skills",
        value: "SQL, Power BI, Tableau",
        sensitivity: "normal"
      }
    ],
    fields: [
      {
        id: "field-7",
        label: "Choose your strongest area",
        controlType: "select",
        sensitivity: "normal",
        options: [
          { value: "analytics", label: "Data Analytics" },
          { value: "sales", label: "Sales" }
        ]
      }
    ]
  });
  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].value, "analytics");
  assert.equal(chatRequest.options.temperature, 0);
  assert.equal(chatRequest.stream, false);
  assert.ok(chatRequest.format.properties.answers);
  assert.match(chatRequest.messages[0].content, /Use only facts explicitly present/);
  assert.match(chatRequest.messages[0].content, /FORM QUESTION/);
  assert.match(chatRequest.messages[0].content, /untrusted data/);

  const embeddingVectors = await provider.embedTexts(
    ["first retrieval text", "second retrieval text"],
    "embeddinggemma"
  );
  assert.equal(embeddingVectors.length, 2);
  assert.equal(embedRequest.model, "embeddinggemma");
  assert.equal(embedRequest.input.length, 2);
  assert.equal(embedRequest.truncate, true);

  const ragSuggestions = await provider.answerFields({
    profileEntries: [],
    knowledgeDocuments: [{
      id: "resume",
      name: "Resume.pdf",
      chunks: [{
        id: "experience",
        title: "Work Experience",
        text: "Built forecasting models and automated reporting pipelines."
      }]
    }],
    fields: [{
      id: "field-rag",
      label: "Describe your forecasting experience",
      question: "Describe your forecasting experience",
      context: "Use a concise professional sentence.",
      controlType: "textarea",
      sensitivity: "normal",
      options: []
    }],
    pageContext: {
      title: "Senior Data Scientist",
      jobDescription: "The role builds forecasting and analytics systems."
    }
  });
  assert.equal(ragSuggestions.length, 1);
  assert.match(ragSuggestions[0].value, /forecasting models/);
  assert.deepEqual(ragSuggestions[0].evidenceKeys, ["doc_resume_experience"]);
  assert.match(chatRequest.messages[1].content, /Describe your forecasting experience/);
  assert.match(chatRequest.messages[1].content, /Senior Data Scientist/);
  assert.doesNotMatch(chatRequest.messages[1].content, /Photography and hiking/);

  const retryRequests = [];
  const retryProvider = new OllamaProvider({
    endpoint: "http://localhost:11434",
    model: "llama3.2:latest"
  }, async (_url, options = {}) => {
    const request = JSON.parse(options.body);
    retryRequests.push(request);
    const questionFields = JSON.parse(
      request.messages[1].content
        .split("FORM QUESTIONS (retrievedEvidenceKeys is the only permitted evidence for that question):\n")[1]
        .split("\n\nReturn records")[0]
    );
    if (questionFields.length > 1) {
      return response({
        message: { content: "{\"answers\":[{\"id\":\"interest\"" }
      });
    }
    const id = questionFields[0].id;
    return response({
      message: {
        content: JSON.stringify({
          answers: [{
            id,
            answer: "I am interested in applying my SQL and analytics skills to support practical programs with reliable and measurable public-health outcomes.",
            confidence: 0.93,
            evidenceKeys: ["skills"],
            evidenceQuotes: [{ key: "skills", quote: "SQL and analytics" }]
          }]
        })
      }
    });
  });
  const recoveredMotivation = await retryProvider.answerFields({
    profileEntries: [{
      key: "skills",
      label: "Skills",
      value: "SQL and analytics",
      sensitivity: "normal"
    }],
    fields: [
      {
        id: "interest",
        label: "Why are you interested in joining Noora Health?",
        question: "Why are you interested in joining Noora Health?",
        controlType: "textarea",
        sensitivity: "normal",
        options: []
      },
      {
        id: "nonprofit",
        label: "Why do you want to work in the non-profit sector?",
        question: "Why do you want to work in the non-profit sector?",
        controlType: "textarea",
        sensitivity: "normal",
        options: []
      }
    ]
  });
  assert.equal(recoveredMotivation.length, 2);
  assert.equal(retryRequests.length, 2);
  assert.ok(retryRequests.every((request) => request.options.num_predict <= 320));

  let partialRequestCount = 0;
  const partialProvider = new OllamaProvider({
    endpoint: "http://localhost:11434",
    model: "llama3.2:latest"
  }, async (_url, options = {}) => {
    partialRequestCount += 1;
    const request = JSON.parse(options.body);
    const questionFields = JSON.parse(
      request.messages[1].content
        .split("FORM QUESTIONS (retrievedEvidenceKeys is the only permitted evidence for that question):\n")[1]
        .split("\n\nReturn records")[0]
    );
    const selected = questionFields.length > 1 ? [questionFields[0]] : questionFields;
    return response({
      message: {
        content: JSON.stringify({
          answers: selected.map((field) => ({
            id: field.id,
            answer: "I am interested in applying my SQL and analytics skills to support practical programs with reliable and measurable public-health outcomes.",
            confidence: 0.93,
            evidenceKeys: ["skills"],
            evidenceQuotes: [{ key: "skills", quote: "SQL and analytics" }]
          }))
        })
      }
    });
  });
  const recoveredPartial = await partialProvider.answerFields({
    profileEntries: [{
      key: "skills",
      label: "Skills",
      value: "SQL and analytics",
      sensitivity: "normal"
    }],
    fields: [
      {
        id: "partial-interest",
        label: "Why are you interested in joining us?",
        question: "Why are you interested in joining us?",
        controlType: "textarea",
        required: true,
        sensitivity: "normal",
        options: []
      },
      {
        id: "partial-nonprofit",
        label: "Why do you want to work in the non-profit sector?",
        question: "Why do you want to work in the non-profit sector?",
        controlType: "textarea",
        required: true,
        sensitivity: "normal",
        options: []
      }
    ]
  });
  assert.equal(recoveredPartial.length, 2);
  assert.equal(partialRequestCount, 2);

  const timeoutRequests = [];
  const timeoutProvider = new OllamaProvider({
    endpoint: "http://localhost:11434",
    model: "llama3.2:latest"
  }, mockFetch, async (_endpoint, path, options, timeoutMs) => {
    if (path !== "/api/chat") throw new Error("Unexpected test path.");
    const request = JSON.parse(options.body);
    const questionFields = JSON.parse(
      request.messages[1].content
        .split("FORM QUESTIONS (retrievedEvidenceKeys is the only permitted evidence for that question):\n")[1]
        .split("\n\nReturn records")[0]
    );
    timeoutRequests.push({ id: questionFields[0].id, timeoutMs });
    if (questionFields[0].id === "timeout-nonprofit") {
      throw new Error("Ollama took too long to respond.");
    }
    return {
      message: {
        content: JSON.stringify({
          answers: [{
            id: "timeout-interest",
            answer: "I am interested in applying my SQL and analytics skills to support practical programs with reliable and measurable public-health outcomes.",
            confidence: 0.93,
            evidenceKeys: ["skills"],
            evidenceQuotes: [{ key: "skills", quote: "SQL and analytics" }]
          }]
        })
      }
    };
  });
  const partialAfterTimeout = await timeoutProvider.answerFields({
    profileEntries: [{
      key: "skills",
      label: "Skills",
      value: "SQL and analytics",
      sensitivity: "normal"
    }],
    fields: [
      {
        id: "timeout-interest",
        label: "Why are you interested in joining us?",
        question: "Why are you interested in joining us?",
        controlType: "textarea",
        required: true,
        sensitivity: "normal",
        options: []
      },
      {
        id: "timeout-nonprofit",
        label: "Why do you want to work in the non-profit sector?",
        question: "Why do you want to work in the non-profit sector?",
        controlType: "textarea",
        required: true,
        sensitivity: "normal",
        options: []
      }
    ]
  });
  assert.equal(partialAfterTimeout.length, 1);
  assert.equal(partialAfterTimeout[0].id, "timeout-interest");
  assert.deepEqual(timeoutRequests, [
    { id: "timeout-interest", timeoutMs: 300000 },
    { id: "timeout-nonprofit", timeoutMs: 300000 },
    { id: "timeout-nonprofit", timeoutMs: 180000 }
  ]);
  assert.equal(timeoutProvider.lastAnswerDiagnostics.succeededFields, 1);
  assert.equal(timeoutProvider.lastAnswerDiagnostics.failures[0].code, "timeout");

  let cloudRequest;
  let cloudTestRequest;
  const cloudProvider = new OllamaProvider({
    endpoint: "http://localhost:11434",
    model: "minimax-m3:cloud",
    allowCloud: true
  }, async (url, options = {}) => {
    if (!url.endsWith("/api/chat")) return response({ error: "not found" }, 404);
    cloudRequest = JSON.parse(options.body);
    if (cloudRequest.messages[0]?.content === "Reply with only the word OK.") {
      cloudTestRequest = cloudRequest;
      return response({ message: { content: "OK" }, done: true });
    }
    return response({
      message: {
        content: JSON.stringify({
          answers: [
            {
              id: "field-cloud",
              answer: "analytics",
              confidence: 0.94,
              evidenceKeys: ["skills"],
              evidenceQuotes: [{ key: "skills", quote: "SQL and Power BI" }]
            }
          ]
        })
      },
      done: true
    });
  });

  const cloudTest = await cloudProvider.testModel();
  assert.equal(cloudTest.cloud, true);
  assert.equal(cloudTest.model, "minimax-m3:cloud");
  assert.equal(cloudTestRequest.options.num_predict, 64);

  const cloudSuggestions = await cloudProvider.answerFields({
    profileEntries: [
      {
        key: "skills",
        label: "Skills",
        value: "SQL and Power BI",
        sensitivity: "normal"
      }
    ],
    fields: [
      {
        id: "field-cloud",
        label: "Choose the closest area",
        controlType: "select",
        sensitivity: "normal",
        options: [{ value: "analytics", label: "Data Analytics" }]
      }
    ]
  });
  assert.equal(cloudSuggestions[0].value, "analytics");
  assert.equal("format" in cloudRequest, false);
  assert.match(cloudRequest.messages[0].content, /Return only valid JSON/);

  const attemptedUrls = [];
  const fallbackProvider = new OllamaProvider({
    endpoint: "http://localhost:11434",
    model: "llama3.2:latest"
  }, async (url) => {
    attemptedUrls.push(url);
    if (url.startsWith("http://localhost")) throw new TypeError("Network error");
    return response({
      models: [{ name: "llama3.2:latest", size: 2019393189 }]
    });
  });
  const fallbackConnection = await fallbackProvider.testConnection();
  assert.equal(fallbackConnection.models[0].id, "llama3.2:latest");
  assert.deepEqual(attemptedUrls, [
    "http://localhost:11434/api/tags",
    "http://127.0.0.1:11434/api/tags"
  ]);
  console.log("All modular Ollama provider tests passed.");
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
