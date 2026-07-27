const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const optionsScript = fs.readFileSync(
  path.join(__dirname, "..", "options", "options.js"),
  "utf8"
);
const optionsCss = fs.readFileSync(
  path.join(__dirname, "..", "options", "options.css"),
  "utf8"
);
const optionsHtml = fs.readFileSync(
  path.join(__dirname, "..", "options", "options.html"),
  "utf8"
);
const intelligence = fs.readFileSync(
  path.join(__dirname, "..", "shared", "profile-intelligence.js"),
  "utf8"
);

assert.doesNotMatch(
  optionsScript,
  /textContent\s*=\s*"Auto-connected"/,
  "The profile must not expose internal full-name synchronization"
);
assert.doesNotMatch(
  optionsScript,
  /textContent\s*=\s*"Delete"/,
  "Field-level destructive actions should use an accessible icon"
);
assert.match(optionsScript, /function trashIcon\(/);
assert.match(optionsScript, /setAttribute\("aria-label", `Remove/);
assert.match(optionsScript, /function createFullNameSummary\(/);
assert.match(optionsScript, /Edit full legal name/);
assert.match(optionsScript, /Reset to name parts/);
assert.match(optionsScript, /profile-section-count/);
assert.match(optionsScript, /No details yet/);
assert.match(optionsScript, /Add a detail to \$\{sectionName\}/);
assert.doesNotMatch(
  intelligence,
  /Your full legal name is built from the name parts below/,
  "The Legal name group must not teach users an internal synchronization rule"
);
assert.match(optionsHtml, /Everything is optional/);
assert.doesNotMatch(optionsHtml, /profile-progress/);
assert.match(optionsCss, /\.profile-field-delete[\s\S]*width:\s*40px/);
assert.match(optionsCss, /\.profile-field-full-name/);

console.log("All Phase 1 reusable-profile UI contract tests passed.");
