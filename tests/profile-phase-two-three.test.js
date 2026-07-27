const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "options", "options.html"), "utf8");
const options = fs.readFileSync(path.join(root, "options", "options.js"), "utf8");
const records = fs.readFileSync(path.join(root, "options", "profile-records.js"), "utf8");
const resume = fs.readFileSync(path.join(root, "options", "resume-import.js"), "utf8");
const assistant = fs.readFileSync(path.join(root, "content", "in-page-assistant.js"), "utf8");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));

assert.match(html, /id="autosave-status"/);
assert.match(html, /id="undo-toast"/);
assert.doesNotMatch(html, /type="submit">Save profile/);
assert.ok(
  html.indexOf("../shared/profile-collections.js") <
    html.indexOf("profile-records.js") &&
  html.indexOf("profile-records.js") < html.indexOf("options.js"),
  "Structured profile modules must load before the options controller"
);

assert.match(options, /function scheduleAutosave\(/);
assert.match(options, /function applyProgressiveVisibility\(/);
assert.match(options, /function handleCollectionsChange\(/);
assert.match(options, /never sends these details to AI automatically/i);
assert.match(records, /\["education", "employment", "references"\]/);
assert.match(records, /createFamilySection/);
assert.match(resume, /extractResumeRecords/);
assert.match(resume, /mergeImportedRecords/);

const scripts = manifest.content_scripts[0].js;
assert.ok(
  scripts.indexOf("shared/profile-collections.js") <
    scripts.indexOf("content/in-page-assistant.js")
);
assert.match(assistant, /toKnowledgeEntries\(profileCollections\)/);

console.log("All Phase 2 and Phase 3 profile UI contracts passed.");
