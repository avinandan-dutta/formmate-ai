const assert = require("node:assert/strict");
const collections = require("../shared/profile-collections.js");

const seeded = collections.seedFromProfile({}, {
  schoolName: "Example University",
  degree: "MSc Data Science",
  fieldOfStudy: "Data Science",
  currentCompany: "Example Analytics",
  currentJobTitle: "Data Scientist",
  currentEmploymentStartDate: "2024-01-01",
  referenceName: "Jane Manager",
  referenceEmail: "jane@example.com"
});

assert.equal(seeded.education.length, 1);
assert.equal(seeded.employment.length, 1);
assert.equal(seeded.references.length, 1);
assert.equal(seeded.employment[0].current, true);

const projected = collections.projectToProfile(seeded, {});
assert.equal(projected.schoolName, "Example University");
assert.equal(projected.degree, "MSc Data Science");
assert.equal(projected.currentCompany, "Example Analytics");
assert.equal(projected.currentJobTitle, "Data Scientist");
assert.equal(projected.referenceName, "Jane Manager");

const clearedProjection = collections.projectToProfile({}, {
  schoolName: "Old school",
  currentCompany: "Old company",
  referenceName: "Old reference",
  firstName: "Jordan"
});
assert.equal(clearedProjection.schoolName, undefined);
assert.equal(clearedProjection.currentCompany, undefined);
assert.equal(clearedProjection.referenceName, undefined);
assert.equal(clearedProjection.firstName, "Jordan");

const knowledge = collections.toKnowledgeEntries({
  ...seeded,
  family: [{
    id: "family_1",
    name: "Private Person",
    relationship: "Sibling",
    age: "30"
  }]
});
assert.ok(knowledge.some((entry) => entry.key.startsWith("record_education_")));
assert.ok(knowledge.some((entry) => entry.key.startsWith("record_employment_")));
assert.ok(
  !knowledge.some((entry) => entry.key.includes("family")),
  "Private family records must stay out of the automatic AI second pass"
);
assert.ok(
  !knowledge.some((entry) => entry.key.includes("references")),
  "Reference contact records must stay out of the automatic AI second pass"
);

const imported = collections.extractResumeRecords(`
WORK EXPERIENCE
Data Scientist | Jan 2024 - Present
Example Analytics Ltd
Built machine-learning pipelines and stakeholder dashboards.
Analyst | Jan 2022 - Dec 2023
Earlier Company Ltd
Automated reporting with SQL and Python.

EDUCATION
MSc in Data Science | 2020 - 2022
Example University
BSc in Statistics | 2017 - 2020
Sample State University
`, []);

assert.ok(imported.filter((item) => item.type === "employment").length >= 2);
assert.ok(imported.filter((item) => item.type === "education").length >= 2);

const merged = collections.mergeImported({}, imported);
assert.equal(merged.added, imported.length);
const duplicateMerge = collections.mergeImported(merged.store, imported);
assert.equal(duplicateMerge.added, 0);

console.log("All structured profile-collection tests passed.");
