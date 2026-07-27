const assert = require("node:assert/strict");
const knowledgeStore = require("../ai/knowledge-store.js");

const sourceText = [
  "JORDAN LEE",
  "Email: jordan.lee@example.com",
  "Phone: +1 202 555 0147",
  "Date of birth: 01 January 1990",
  "Professional Summary",
  "Data scientist experienced in SQL, Python, Power BI and machine learning.",
  "Work Experience",
  "Built forecasting models and automated reporting pipelines for business teams.",
  "Improved dashboard delivery and worked with stakeholders."
].join("\n");

const document = knowledgeStore.createDocument({
  id: "resume-1",
  name: "Resume.pdf",
  type: "pdf",
  method: "PDF extraction",
  text: sourceText
});

assert.ok(document.chunks.length >= 2);
const storedText = document.chunks.map((chunk) => chunk.text).join("\n");
assert.doesNotMatch(storedText, /01 January 1990/);
assert.doesNotMatch(storedText, /202 555 0147/);
assert.doesNotMatch(storedText, /jordan\.lee@example\.com/);
assert.match(storedText, /forecasting models/);

let store = knowledgeStore.upsertDocument({}, document);
assert.equal(store.documents.length, 1);
assert.equal(store.documents[0].name, "Resume.pdf");

const missing = knowledgeStore.getMissingEmbeddingChunks(store, "embeddinggemma");
assert.equal(missing.length, document.chunks.length);
store = knowledgeStore.applyEmbeddings(
  store,
  "embeddinggemma",
  missing.map((chunk, index) => ({
    ...chunk,
    vector: index % 2 ? [0, 1, 0] : [1, 0, 0]
  }))
);
assert.equal(
  knowledgeStore.getMissingEmbeddingChunks(store, "embeddinggemma").length,
  0
);
assert.equal(store.documents[0].chunks[0].embedding.model, "embeddinggemma");

const replacement = knowledgeStore.createDocument({
  id: "resume-1",
  name: "Resume updated.pdf",
  text: "Skills\nPython, SQL, statistics and machine learning."
});
store = knowledgeStore.upsertDocument(store, replacement);
assert.equal(store.documents.length, 1);
assert.equal(store.documents[0].name, "Resume updated.pdf");

console.log("All local knowledge-store tests passed.");
