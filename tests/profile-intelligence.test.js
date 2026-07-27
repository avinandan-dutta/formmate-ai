const assert = require("node:assert/strict");
const schema = require("../shared/field-schema.js");
const tools = require("../shared/profile-intelligence.js");

assert.equal(
  tools.deriveFullName({
    firstName: "Jordan",
    middleName: "Taylor",
    lastName: "Lee",
    honorificSuffix: "Jr"
  }),
  "Jordan Taylor Lee Jr"
);
assert.equal(
  tools.deriveFullName({
    honorificPrefix: "Mr",
    firstName: "Jordan",
    lastName: "Lee"
  }),
  "Jordan Lee",
  "A title/prefix is not part of a full legal name"
);

assert.equal(
  tools.formatAddress({
    addressLine1: "42 Example Avenue",
    addressLine2: "Unit 2",
    city: "Sample City",
    state: "Example State",
    postalCode: "12345",
    country: "Exampleland"
  }),
  "42 Example Avenue, Unit 2, Sample City, Example State 12345, Exampleland"
);

for (const section of [...new Set(schema.map((field) => field.section))]) {
  const sectionFields = schema.filter((field) => field.section === section);
  const organized = tools.getGroups(section, sectionFields).flatMap((group) => group.fields);
  assert.equal(
    organized.length,
    sectionFields.length,
    `${section} should keep every canonical field`
  );
  assert.equal(
    new Set(organized.map((field) => field.key)).size,
    sectionFields.length,
    `${section} should not duplicate a canonical field across groups`
  );
}

const dateFields = schema.filter((field) => field.type === "date");
assert.equal(dateFields.length, 8);
dateFields.forEach((field) => {
  assert.ok(
    tools.getInputRule(field).dateRole,
    `${field.key} must have an explicit date-validation role`
  );
});
assert.equal(schema.find((field) => field.key === "currentSalary").type, "number");
assert.equal(schema.find((field) => field.key === "desiredSalary").type, "number");

const experienceRule = tools.getInputRule(
  schema.find((field) => field.key === "yearsExperience")
);
assert.equal(experienceRule.step, 0.1);
assert.equal(experienceRule.min, 0);
assert.equal(
  tools.validateProfile(
    { yearsExperience: "2.7" },
    schema,
    "2026-07-24"
  ).some((result) => result.severity === "error"),
  false,
  "Decimal years of experience must be accepted"
);
assert.equal(
  tools.validateProfile(
    { yearsExperience: "2.75" },
    schema,
    "2026-07-24"
  ).some((result) =>
    result.key === "yearsExperience" && result.severity === "error"
  ),
  true,
  "Experience values outside the 0.1 step must receive a visible error"
);
assert.match(
  tools.validateProfile(
    { yearsExperience: "-0.1" },
    schema,
    "2026-07-24"
  ).find((result) => result.key === "yearsExperience").message,
  /cannot be less/
);

const datePairError = tools.validateProfile(
  {
    educationStartDate: "2024-01-01",
    educationEndDate: "2023-12-31"
  },
  schema,
  "2026-07-24"
);
assert.equal(datePairError.some(
  (result) => result.key === "educationEndDate" && result.severity === "error"
), true);

const invalidCalendarDate = tools.validateProfile(
  { visaExpiryDate: "2025-02-30" },
  schema,
  "2026-07-24"
);
assert.equal(invalidCalendarDate.some(
  (result) => result.key === "visaExpiryDate" && result.severity === "error"
), true);

const dateWarnings = tools.validateProfile(
  {
    currentEmploymentStartDate: "2027-01-01",
    visaExpiryDate: "2025-01-01",
    earliestStartDate: "2025-01-01"
  },
  schema,
  "2026-07-24"
);
assert.equal(dateWarnings.filter((result) => result.severity === "warning").length, 2);
assert.equal(dateWarnings.some(
  (result) => result.key === "currentEmploymentStartDate" &&
    result.severity === "error"
), true);

const birthErrors = tools.validateProfile(
  { dateOfBirth: "2020-01-01" },
  schema,
  "2026-07-24"
);
assert.equal(birthErrors.some(
  (result) => result.key === "dateOfBirth" && result.severity === "error"
), true);

const salaryWarnings = tools.validateProfile(
  { currentSalary: "1200000" },
  schema,
  "2026-07-24"
);
assert.equal(salaryWarnings.some(
  (result) => result.key === "currentSalaryCurrency" &&
    result.severity === "warning"
), true);
assert.equal(
  tools.validateProfile(
    {
      currentSalary: "1200000.001",
      currentSalaryCurrency: "INR"
    },
    schema,
    "2026-07-24"
  ).some((result) =>
    result.key === "currentSalary" && result.severity === "error"
  ),
  true
);
assert.equal(
  tools.validateProfile(
    { travelPercentage: "2.5" },
    schema,
    "2026-07-24"
  ).some((result) =>
    result.key === "travelPercentage" && result.severity === "error"
  ),
  true
);

const currencyError = tools.validateProfile(
  {
    currentSalary: "1200000.50",
    currentSalaryCurrency: "₹"
  },
  schema,
  "2026-07-24"
);
assert.equal(currencyError.some(
  (result) => result.key === "currentSalaryCurrency" &&
    result.severity === "error"
), true);
assert.equal(tools.applyTransform("currentSalaryCurrency", "inr"), "INR");

assert.equal(
  tools.validateProfile(
    { country: "India", postalCode: "700016" },
    schema,
    "2026-07-24"
  ).some((result) => result.key === "postalCode"),
  false
);
assert.equal(
  tools.validateProfile(
    { country: "India", postalCode: "070016" },
    schema,
    "2026-07-24"
  ).some((result) => result.key === "postalCode" && result.severity === "error"),
  true
);

assert.equal(
  tools.findCanonicalDuplicate(
    { label: "CTC", section: "Current employment" },
    schema
  ).key,
  "currentSalary"
);
assert.equal(
  tools.findCanonicalDuplicate(
    { label: "Expected CTC", section: "Job preferences" },
    schema
  ).key,
  "desiredSalary"
);
assert.equal(
  tools.findCanonicalDuplicate(
    { label: "Name", section: "Family members" },
    schema
  ),
  null,
  "A family-member name is not a duplicate of the applicant's legal name"
);

const aliasOwners = new Map();
schema.forEach((field) => {
  [field.label, ...field.aliases].forEach((alias) => {
    const normalized = tools.normalizeText(alias);
    if (!aliasOwners.has(normalized)) aliasOwners.set(normalized, new Set());
    aliasOwners.get(normalized).add(field.key);
  });
});
const ambiguousAliases = [...aliasOwners].filter(([, owners]) => owners.size > 1);
assert.deepEqual(ambiguousAliases, [], "Canonical aliases must remain unambiguous");

console.log("All profile-intelligence tests passed.");
