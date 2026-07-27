const assert = require("node:assert/strict");
const retriever = require("../ai/rag-retriever.js");

const knowledgeBase = [
  {
    key: "skills",
    label: "Skills",
    value: "Python, SQL, statistics, Power BI and machine learning"
  },
  {
    key: "professionalSummary",
    label: "Professional summary",
    value: "Data scientist with analytics and stakeholder reporting experience"
  },
  {
    key: "hobbies",
    label: "Hobbies",
    value: "Photography and hiking"
  },
  {
    key: "yearsExperience",
    label: "Total years of experience",
    value: "2.7"
  }
];

const documents = [
  {
    id: "resume",
    name: "Resume.pdf",
    chunks: [
      {
        id: "experience",
        title: "Work Experience",
        text: "Built forecasting models and automated Power BI reporting pipelines.",
        embedding: { model: "embeddinggemma", vector: [1, 0, 0] }
      },
      {
        id: "education",
        title: "Education",
        text: "Completed postgraduate study in data science and statistics.",
        embedding: { model: "embeddinggemma", vector: [0, 1, 0] }
      }
    ]
  }
];

const fields = [
  {
    id: "background",
    label: "Describe your relevant background",
    question: "Describe your relevant background",
    context: "Focus on analytics experience",
    controlType: "textarea",
    options: []
  },
  {
    id: "favorite-color",
    label: "Favorite color",
    question: "Favorite color",
    context: "",
    controlType: "text",
    options: []
  },
  {
    id: "tools",
    label: "List the tools and technologies you use",
    question: "List the tools and technologies you use",
    context: "Separate each skill with a comma.",
    controlType: "textarea",
    options: []
  },
  {
    id: "nonprofit-motivation",
    label: "Why do you want to work in the non-profit sector rather than the corporate world?",
    question: "Why do you want to work in the non-profit sector rather than the corporate world?",
    context: "",
    controlType: "textarea",
    options: []
  }
];

const queryInputs = retriever.createQueryInputs(fields, {
  title: "Senior Data Scientist",
  headings: "Senior Data Scientist | Responsibilities",
  jobDescription: "Build forecasting models with Python and SQL."
});
assert.match(queryInputs[0].text, /Senior Data Scientist/);
assert.match(queryInputs[0].text, /professional summary experience skills/);

const result = retriever.retrieve({
  knowledgeBase,
  documents,
  fields,
  pageContext: {
    title: "Senior Data Scientist",
    headings: "Responsibilities",
    jobDescription: "Build forecasting models with Python and SQL."
  },
  queryEmbeddings: {
    background: [1, 0, 0]
  },
  embeddingModel: "embeddinggemma"
});

const background = result.fields.find((field) => field.id === "background");
assert.ok(background);
assert.ok(background.retrievedEvidenceKeys.includes("skills"));
assert.ok(background.retrievedEvidenceKeys.some((key) => key.includes("experience")));
assert.equal(result.fields.some((field) => field.id === "favorite-color"), false);
const tools = result.fields.find((field) => field.id === "tools");
assert.ok(tools);
assert.ok(tools.retrievedEvidenceKeys.includes("skills"));
const motivation = result.fields.find((field) => field.id === "nonprofit-motivation");
assert.ok(motivation);
assert.ok(motivation.retrievedEvidenceKeys.includes("skills"));
assert.equal(motivation.retrievedEvidenceKeys.includes("yearsExperience"), false);
assert.ok(result.stats.selectedSources < retriever.buildSources(knowledgeBase, documents).length);
assert.equal(result.stats.semanticFieldCount, 1);
assert.equal(retriever.cosineSimilarity([1, 0], [1, 0]), 1);
assert.equal(retriever.cosineSimilarity([1, 0], [0, 1]), 0);

for (const question of [
  "Why are you interested in joining Noora Health?",
  "Why do you want to work in the non-profit sector rather than the corporate world?",
  "What interests you about our mission?",
  "Why do you want to work for this organization?",
  "How would your background help you contribute in this role?"
]) {
  const motivationResult = retriever.retrieve({
    knowledgeBase,
    fields: [{
      id: question,
      label: question,
      question,
      context: "Mission-driven role",
      controlType: "textarea",
      options: []
    }],
    pageContext: {
      title: "Mission-driven organization",
      jobDescription: "Use analytics to improve public-health outcomes."
    }
  });
  assert.equal(motivationResult.fields.length, 1, `No retrieval result for: ${question}`);
  assert.ok(
    motivationResult.fields[0].retrievedEvidenceKeys.some((key) =>
      ["skills", "professionalSummary"].includes(key)
    ),
    `No professional evidence retrieved for: ${question}`
  );
  assert.equal(
    motivationResult.fields[0].retrievedEvidenceKeys.includes("yearsExperience"),
    false,
    `Scalar experience leaked into motivation evidence for: ${question}`
  );
}

console.log("All hybrid RAG retriever tests passed.");
