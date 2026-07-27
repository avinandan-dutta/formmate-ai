const assert = require("node:assert/strict");
const parser = require("../shared/resume-parser.js");

const sampleResume = `
JORDAN LEE
Email: jordan.lee@example.com
Mobile: +1 202 555 0147
https://www.linkedin.com/in/jordan-lee-demo/
https://github.com/jordan-lee-demo

PROFESSIONAL SUMMARY
Data analyst with 4 years of experience creating dashboards and business reports.

TECHNICAL SKILLS
SQL • Python • Microsoft Excel • Power BI • Tableau

WORK EXPERIENCE
Data Analyst                                    01/2022 to Present
Example Analytics Pvt Ltd                       Bengaluru, India
Built dashboards and automated reporting pipelines.

EDUCATION
Bachelor of Technology in Computer Science
Example University
2018 - 2022

CERTIFICATIONS
Microsoft Power BI Data Analyst

LANGUAGES
English, Bengali, Hindi
`;

const suggestions = parser.parse(sampleResume);
const byKey = Object.fromEntries(suggestions.map((item) => [item.fieldKey, item]));

assert.equal(byKey.email.value, "jordan.lee@example.com");
assert.equal(byKey.phone.value.replace(/\s/g, ""), "+12025550147");
assert.equal(byKey.linkedin.value, "https://www.linkedin.com/in/jordan-lee-demo/");
assert.equal(byKey.github.value, "https://github.com/jordan-lee-demo");
assert.equal(byKey.fullName.value, "JORDAN LEE");
assert.equal(byKey.firstName.value, "JORDAN");
assert.equal(byKey.lastName.value, "LEE");
assert.equal(byKey.yearsExperience.value, "4");
assert.equal(byKey.currentJobTitle.value, "Data Analyst");
assert.equal(byKey.currentCompany.value, "Example Analytics Pvt Ltd");
assert.equal(byKey.currentEmploymentStartDate.value, "2022-01-01");
assert.match(byKey.skills.value, /Power BI/);
assert.match(byKey.skills.value, /Python/);
assert.match(byKey.professionalSummary.value, /Data analyst/);
assert.match(byKey.employmentHistory.value, /automated reporting/);
assert.match(byKey.educationHistory.value, /Example University/);
assert.match(byKey.schoolName.value, /Example University/);
assert.match(byKey.degree.value, /Bachelor of Technology/);
assert.match(byKey.certifications.value, /Microsoft Power BI/);
assert.match(byKey.languages.value, /Bengali/);

const unsafe = parser.parse("NAME\nNo reusable information here.");
assert.equal(unsafe.some((item) => item.fieldKey === "firstName"), false);

console.log("All deterministic résumé parser tests passed.");
