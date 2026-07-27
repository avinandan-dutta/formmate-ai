const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
const assistant = fs.readFileSync(
  path.join(root, "content", "in-page-assistant.js"),
  "utf8"
);
const engine = fs.readFileSync(path.join(root, "content", "content.js"), "utf8");
const popup = fs.readFileSync(path.join(root, "popup", "popup.html"), "utf8");

assert.equal(manifest.version, "0.13.0");
assert.ok(
  manifest.content_scripts[0].js.includes("content/in-page-assistant.js"),
  "The on-page control must load without opening the toolbar popup"
);
assert.ok(
  manifest.content_scripts[0].matches.includes("https://*/*"),
  "The on-page control must be available on normal HTTPS application pages"
);
assert.doesNotMatch(
  popup,
  /Fill approved fields|id="matches"/,
  "The popup must not recreate the old long review workflow"
);
assert.match(
  assistant,
  /directMatches\.map\(\(match\) => match\.id\)/,
  "Safe deterministic matches must fill in the same on-page run"
);
assert.match(
  assistant,
  /match\.sensitivity !== "legal"/,
  "Explicitly saved sensitive values may fill directly while legal answers remain blocked"
);
assert.match(
  assistant,
  /showIndicator\(candidate\.id, "loading"/,
  "AI candidates must show per-field progress"
);
assert.match(
  assistant,
  /dot\(\), dot\(\), dot\(\)/,
  "The progress treatment must use three dots instead of a spinner"
);
assert.match(
  assistant,
  /addEventListener\("pointerdown", startLauncherDrag\)/,
  "The compact launcher must support pointer dragging"
);
assert.match(
  assistant,
  /LAUNCHER_POSITION_KEY[\s\S]*chrome\.storage\.local\.set/,
  "The snapped launcher position must be remembered locally"
);
assert.match(
  assistant,
  /function friendlyAiError\(/,
  "Raw AI errors must be converted into user-friendly explanations"
);
assert.doesNotMatch(
  assistant,
  /AI could not finish: \$\{shortError|Nothing safe to fill/,
  "The result card must not display raw technical AI errors or cold empty-state language"
);
assert.match(
  assistant,
  /data-edge|"right"\] \.launcher/,
  "The hover label must be able to expand toward available space"
);
assert.match(
  engine,
  /if \(hasExistingValue\(element\)\) \{\s*preservedCount \+= 1;\s*return;/,
  "Existing user or website values must be preserved before matching"
);
assert.match(
  engine,
  /getVisualLabelSignals\(element\)/,
  "Visual job-portal headings must be considered when sites omit proper HTML labels"
);
assert.match(
  engine,
  /getPositionedLabelSignals\(element\)/,
  "Visually adjacent labels must work even when portal markup puts them in distant containers"
);
assert.match(
  engine,
  /isPlaceholderOption\(selected\)/,
  "Dropdown prompts with non-empty values must still be treated as unanswered"
);
assert.match(
  engine,
  /getPreviousVisibleFieldBottom\(element, fieldRect\)/,
  "A previous question's label must not be reused for the current field"
);
assert.match(
  engine,
  /function refreshAiCandidates\(/,
  "AI answers must safely rebind when a dynamic job portal replaces form controls"
);
assert.match(
  engine,
  /function matchWithSignalPriority\(/,
  "Explicit labels and backend aliases must be resolved before visual fallback"
);
assert.match(
  engine,
  /if \(hasMeaningfulPrimaryLabel\(primarySignals\)\) return null;/,
  "A meaningful unmatched label must go to AI instead of borrowing a nearby field meaning"
);
assert.match(
  engine,
  /function adaptDirectValueForControl\(/,
  "Deterministic values must be checked against dropdown or radio options before filling"
);
assert.match(
  engine,
  /function matchFallbackSignalsInOrder\(/,
  "Portals with visually shown but technically unconnected labels need a nearest-label fallback"
);
assert.match(
  engine,
  /function deriveBooleanFromNumericRequirement\(/,
  "Safe numeric threshold questions should be derived deterministically"
);
assert.match(
  assistant,
  /refreshAiCandidates\?\.\(aiCandidates\)/,
  "The page must refresh AI field references after a slow model response"
);
assert.match(
  assistant,
  /function summarizeAiFailures\(/,
  "Partial AI failures need a clear user-facing diagnosis"
);
assert.match(
  engine,
  /fieldStatesEqual\(captureFieldState\(record\.element\), record\.after\)/,
  "Undo must preserve values edited after FormMate filled them"
);
assert.doesNotMatch(
  `${assistant}\n${engine}`,
  /\.requestSubmit\(|\.submit\(\)|type="submit"/,
  "Execution code must never submit the host page's form"
);

console.log("All in-page assistant interaction-contract tests passed.");
