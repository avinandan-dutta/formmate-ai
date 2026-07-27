const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "options", "options.html"), "utf8");
const script = fs.readFileSync(path.join(root, "options", "ai-config.js"), "utf8");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));

assert.match(html, /option value="openai"/);
assert.match(html, /option value="anthropic"/);
assert.match(html, /id="ai-api-key"/);
assert.match(html, /id="ai-model-help"/);
assert.match(html, /id="ai-embedding-label"/);
assert.match(html, /id="ai-embedding-help"/);
assert.match(html, /id="ai-cloud-consent-text"/);
assert.match(script, /PROVIDERS/);
assert.match(script, /FORMMATE_AI_LIST_MODELS/);
assert.match(script, /Saved only in this browser profile/);
assert.match(script, /providerConfigs/);
assert.match(script, /setDraftConnectionState/);
assert.match(script, /setTestedConnectionState/);
assert.match(script, /Fast lexical RAG/);
assert.match(script, /Usage is billed by your provider account/);
assert.ok(manifest.host_permissions.includes("https://api.openai.com/*"));
assert.ok(manifest.host_permissions.includes("https://api.anthropic.com/*"));

console.log("All provider settings UI contracts passed.");
