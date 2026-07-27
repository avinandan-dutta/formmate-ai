const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const policy = require("../ai/request-policy.js");
const source = fs.readFileSync(
  path.join(__dirname, "../ai/offscreen.js"),
  "utf8"
);

let listener;
let scheduledTimeout = 0;
const context = {
  AbortController,
  URL,
  FormMateRequestPolicy: policy,
  chrome: {
    runtime: {
      onMessage: {
        addListener(callback) {
          listener = callback;
        }
      }
    }
  },
  window: {
    setTimeout(_callback, timeoutMs) {
      scheduledTimeout = timeoutMs;
      return 1;
    },
    clearTimeout() {}
  },
  async fetch() {
    return {
      ok: true,
      status: 200,
      headers: { get: () => "application/json" },
      async text() {
        return "{\"models\":[]}";
      }
    };
  },
  DOMParser: class DOMParser {},
  console
};
context.globalThis = context;
vm.runInNewContext(source, context);

(async () => {
  const response = await new Promise((resolve) => {
    const asynchronous = listener({
      type: "FORMMATE_OFFSCREEN_OLLAMA_REQUEST",
      target: "formmate-offscreen",
      endpoint: "http://127.0.0.1:11434",
      path: "/api/tags",
      options: { method: "GET" },
      timeoutMs: policy.GENERATION_TIMEOUT_MS
    }, {}, resolve);
    assert.equal(asynchronous, true);
  });

  assert.equal(response.ok, true);
  assert.equal(scheduledTimeout, 300000);
  console.log("All hidden Ollama timeout relay tests passed.");
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
