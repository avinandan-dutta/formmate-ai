const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const optionsHtml = fs.readFileSync(
  path.join(__dirname, "..", "options", "options.html"),
  "utf8"
);
const optionsScript = fs.readFileSync(
  path.join(__dirname, "..", "options", "options.js"),
  "utf8"
);

assert.match(
  optionsHtml,
  /<form\s+id="profile-form"\s+novalidate>/,
  "The browser must not block the submit event before FormMate can reveal a collapsed invalid field"
);
assert.match(
  optionsScript,
  /function revealInvalidField\(/,
  "Save must reveal and focus the first invalid field"
);
assert.match(
  optionsScript,
  /context invalidated/i,
  "Save must explain how to recover after the extension is reloaded"
);
assert.match(
  optionsScript,
  /Profile saved successfully at/,
  "Save must provide a persistent, timestamped success confirmation"
);

console.log("All profile Save-flow markup tests passed.");
