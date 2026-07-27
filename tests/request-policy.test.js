const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const policy = require("../ai/request-policy.js");

assert.equal(policy.GENERATION_TIMEOUT_MS, 300000);
assert.equal(policy.MAX_OFFSCREEN_TIMEOUT_MS, 300000);
assert.ok(policy.FAST_RETRY_TIMEOUT_MS < policy.GENERATION_TIMEOUT_MS);
assert.equal(policy.clampOffscreenTimeout(300000), 300000);
assert.equal(policy.clampOffscreenTimeout(999999), 300000);
assert.equal(policy.clampOffscreenTimeout(0), policy.CONNECTION_TIMEOUT_MS);

const offscreen = fs.readFileSync(
  path.join(__dirname, "../ai/offscreen.js"),
  "utf8"
);
const offscreenHtml = fs.readFileSync(
  path.join(__dirname, "../ai/offscreen.html"),
  "utf8"
);
assert.match(offscreen, /FormMateRequestPolicy/);
assert.match(offscreenHtml, /request-policy\.js/);

console.log("All shared AI request-policy tests passed.");
