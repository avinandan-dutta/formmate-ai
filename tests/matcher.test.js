const assert = require("node:assert/strict");

global.FormMateFieldSchema = require("../shared/field-schema.js");
const matcher = require("../shared/matcher.js");

const profile = Object.fromEntries(
  global.FormMateFieldSchema.map((field) => [field.key, `value:${field.key}`])
);

function matchLabel(label, autocomplete = "") {
  return matcher.match([{ kind: "label", text: label }], autocomplete, profile)?.field.key || null;
}

function matchName(name) {
  return matcher.match([{ kind: "name", text: name }], "", profile)?.field.key || null;
}

function identifyLabel(label) {
  return matcher.identify([{ kind: "label", text: label }], "")?.field || null;
}

assert.equal(matchLabel("Given name"), "firstName");
assert.equal(matchLabel("Family name"), "lastName");
assert.equal(matchLabel("Full legal name"), "fullName");
assert.equal(matchLabel("Middle name"), "middleName");
assert.equal(matchLabel("Current job title"), "currentJobTitle");
assert.equal(matchLabel("Desired job title"), "desiredJobTitle");
assert.equal(matchLabel("Current salary"), "currentSalary");
assert.equal(matchLabel("Expected salary"), "desiredSalary");
assert.equal(matchLabel("Current employer"), "currentCompany");
assert.equal(matchLabel("Previous employer"), "recentEmployer");
assert.equal(matchLabel("School name"), "schoolName");
assert.equal(matchLabel("Will you now or in the future require sponsorship?"), "sponsorshipRequired");
assert.equal(matchLabel("Are you legally authorized to work?"), "workAuthorization");
assert.equal(matchLabel("How did you hear about us?"), "referralSource");
assert.equal(matchLabel("Given name Family name"), null);
assert.equal(matchName("candidateGivenName"), "firstName");
assert.equal(matchName("candidateFamilyName"), "lastName");
assert.equal(matchName("contactEmail"), "email");
assert.equal(matchLabel("Unrelated custom question"), null);
assert.equal(matchLabel("Anything else?"), "additionalInformation");
assert.equal(matchLabel("Pronouns"), "pronouns");
assert.equal(matchLabel("PIN code"), "postalCode");
assert.equal(matchLabel("LinkedIn profile URL"), "linkedin");
assert.equal(matchLabel("GitHub profile URL"), "github");
assert.equal(matchLabel("Portfolio URL"), "portfolio");
assert.equal(
  matcher.match([{ kind: "visual", text: "SKILLS :" }], "", profile)?.field.key,
  "skills"
);
assert.equal(matchLabel("Name", "given-name"), "firstName");
assert.equal(matchLabel("Name", "family-name"), "lastName");
assert.equal(identifyLabel("Disability status").key, "disabilityStatus");
assert.equal(identifyLabel("Disability status").sensitivity, "sensitive");
assert.equal(identifyLabel("Unrelated custom question"), null);

const customField = {
  key: "custom_member_1_name",
  label: "Family member name",
  section: "Family members",
  aliases: ["family member name", "member 1 name"],
  type: "text",
  autocomplete: [],
  excludes: [],
  sensitivity: "normal"
};
const customProfile = { custom_member_1_name: "Riley Lee" };
assert.equal(
  matcher.match(
    [{ kind: "label", text: "Family member name" }],
    "",
    customProfile,
    [customField]
  )?.field.key,
  "custom_member_1_name"
);

for (const field of global.FormMateFieldSchema) {
  for (const alias of field.aliases) {
    const result = matcher.match(
      [{ kind: "label", text: alias }],
      "",
      { [field.key]: `coverage:${field.key}` }
    );
    assert.equal(
      result?.field.key,
      field.key,
      `Expected exact alias “${alias}” to match ${field.key}`
    );
  }
}

console.log("All deterministic matcher tests passed.");
