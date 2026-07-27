const assert = require("node:assert/strict");
const grounding = require("../ai/profile-grounding.js");
const policy = require("../ai/request-policy.js");
global.FormMateProfileGrounding = grounding;
global.FormMateRequestPolicy = policy;
global.FormMateOllamaProvider = require("../ai/providers/ollama.js");
const OpenAiProvider = require("../ai/providers/openai.js");
const AnthropicProvider = require("../ai/providers/anthropic.js");

(async () => {

function response(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

const openAiRequests = [];
const openAi = new OpenAiProvider({
  providerId: "openai",
  endpoint: "https://api.openai.com/v1",
  apiKey: "test-openai-key",
  model: "gpt-test"
}, async (url, options = {}) => {
  openAiRequests.push({ url, options });
  if (url.endsWith("/models")) {
    return response({ data: [
      { id: "gpt-test", owned_by: "openai" },
      { id: "text-embedding-test", owned_by: "openai" },
      { id: "image-only", owned_by: "openai" }
    ] });
  }
  if (url.endsWith("/embeddings")) return response({ data: [{ index: 0, embedding: [0.1, 0.2] }] });
  return response({ choices: [{ message: { content: "OK" } }] });
});

const openModels = await openAi.listModels();
assert.deepEqual(openModels.map((model) => model.id), ["gpt-test", "text-embedding-test"]);
await openAi.testModel();
assert.equal(openAiRequests.at(-1).options.headers.Authorization, "Bearer test-openai-key");
assert.deepEqual(await openAi.embedTexts(["profile text"], "text-embedding-test"), [[0.1, 0.2]]);

const anthropicRequests = [];
const anthropic = new AnthropicProvider({
  providerId: "anthropic",
  endpoint: "https://api.anthropic.com/v1",
  apiKey: "test-anthropic-key",
  model: "claude-test"
}, async (url, options = {}) => {
  anthropicRequests.push({ url, options });
  if (url.includes("/models")) return response({ data: [{ id: "claude-test", display_name: "Claude Test" }] });
  return response({ content: [{ type: "text", text: "OK" }] });
});

assert.equal((await anthropic.listModels())[0].id, "claude-test");
await anthropic.testModel();
assert.equal(anthropicRequests.at(-1).options.headers["x-api-key"], "test-anthropic-key");
await assert.rejects(() => anthropic.embedTexts(["text"]), /lexical RAG/);

console.log("All cloud provider adapter tests passed.");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
