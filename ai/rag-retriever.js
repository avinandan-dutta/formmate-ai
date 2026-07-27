(function registerRagRetriever(root, factory) {
  const retriever = factory();
  root.FormMateRagRetriever = retriever;
  if (typeof module === "object" && module.exports) module.exports = retriever;
})(typeof globalThis !== "undefined" ? globalThis : this, function createRagRetriever() {
  const MAX_EVIDENCE_PER_FIELD = 6;
  const MAX_EVIDENCE_CHARACTERS_PER_FIELD = 5600;
  const MAX_REQUEST_EVIDENCE_SOURCES = 40;
  const MAX_REQUEST_EVIDENCE_CHARACTERS = 30000;
  const MIN_LEXICAL_SCORE = 0.08;

  const STOP_WORDS = new Set([
    "a", "an", "and", "are", "as", "at", "be", "been", "by", "can", "do", "does",
    "for", "from", "have", "how", "i", "in", "is", "it", "of", "on", "or", "our",
    "please", "the", "this", "to", "us", "was", "we", "what", "when", "where", "which",
    "why", "will", "with", "would", "you", "your"
  ]);

  const QUERY_EXPANSIONS = [
    [/\b(?:about yourself|background|profile|summary|introduce yourself)\b/i,
      "professional summary experience skills education expertise"],
    [/\b(?:skills?|skill set|tools?|technolog(?:y|ies)|tech stack)\b/i,
      "skills expertise tools technologies qualifications competencies"],
    [/\b(?:achievement|accomplishment|impact|success)\b/i,
      "achievements accomplishments results impact projects experience"],
    [/\b(?:responsibilities|responsibility|duties|worked on)\b/i,
      "work experience responsibilities duties projects employment"],
    [/\b(?:strength|strongest|expertise|proficient)\b/i,
      "skills expertise tools technologies qualifications"],
    [/\b(?:why.*(?:join|joining|work|organization|organisation|employer|mission|sector)|interest(?:ed)?\s+in\s+(?:joining|working)|motivation|how.*(?:background|skills|experience).*(?:help|contribute|support|add value))\b/i,
      "professional summary skills achievements projects experience motivation mission impact"],
    [/\b(?:non[\s-]?profit|not[\s-]?for[\s-]?profit|social impact|public health|mission driven|corporate world)\b/i,
      "professional summary skills achievements projects community impact mission purpose"],
    [/\b(?:area|category|discipline|specialization|specialisation|function)\b/i,
      "skills expertise tools technologies experience"],
    [/\b(?:why.*(?:role|job|company)|motivation|interested)\b/i,
      "skills experience role requirements motivation relevant"],
    [/\b(?:project|portfolio|example of work)\b/i,
      "projects portfolio work experience achievements"],
    [/\b(?:leadership|team|collaboration)\b/i,
      "leadership teamwork collaboration stakeholders experience"]
  ];

  function buildSources(knowledgeBase = [], documents = []) {
    const sources = [];

    knowledgeBase.forEach((entry) => {
      const key = String(entry?.key || "").trim();
      const value = String(entry?.value || "").trim();
      if (!key || !value) return;
      sources.push({
        key,
        label: String(entry.label || key).trim(),
        value,
        sourceType: String(entry.sourceType || "profile"),
        embedding: null
      });
    });

    (Array.isArray(documents) ? documents : []).forEach((document) => {
      (Array.isArray(document?.chunks) ? document.chunks : []).forEach((chunk) => {
        const value = String(chunk?.text || "").trim();
        if (!value) return;
        const key = normalizeEvidenceKey(`doc_${document.id}_${chunk.id}`);
        sources.push({
          key,
          label: [
            String(document.name || "Imported document").trim(),
            String(chunk.title || "").trim()
          ].filter(Boolean).join(" — "),
          value,
          sourceType: "document",
          embedding: chunk.embedding || null
        });
      });
    });

    return uniqueSources(sources);
  }

  function buildQuery(field, pageContext = {}) {
    const fieldText = [
      field.question || field.label,
      field.context,
      (field.options || []).map((option) => option.label || option.value).join(" ")
    ].filter(Boolean).join(" ");
    const expansions = QUERY_EXPANSIONS
      .filter(([pattern]) => pattern.test(fieldText))
      .map(([, terms]) => terms)
      .join(" ");
    const page = normalizePageContext(pageContext);
    const useJobContext = /\b(?:role|job|position|background|experience|skill|project|qualification|achievement|motivation|interested|relevant|responsibilit)\b/i
      .test(`${fieldText} ${expansions}`);
    return [
      fieldText,
      expansions,
      useJobContext ? page.title : "",
      useJobContext ? page.headings : "",
      useJobContext ? page.jobDescription : ""
    ].filter(Boolean).join("\n").slice(0, 9000);
  }

  function createQueryInputs(fields, pageContext) {
    return fields.map((field) => ({
      id: field.id,
      text: buildQuery(field, pageContext)
    }));
  }

  function retrieve({
    knowledgeBase = [],
    documents = [],
    fields = [],
    pageContext = {},
    queryEmbeddings = {},
    sourceEmbeddings = {},
    embeddingModel = ""
  } = {}) {
    const sources = buildSources(knowledgeBase, documents);
    if (embeddingModel) {
      sources.forEach((source) => {
        if (!source.embedding && Array.isArray(sourceEmbeddings[source.key])) {
          source.embedding = {
            model: embeddingModel,
            vector: sourceEmbeddings[source.key]
          };
        }
      });
    }
    if (!sources.length) return { knowledgeBase: [], fields: [], stats: emptyStats() };

    const sourceStats = createSourceStats(sources);
    const selectedSourceKeys = new Set();
    const selectedSourceScores = new Map();
    const retrievedFields = [];
    let semanticFieldCount = 0;

    fields.forEach((field) => {
      const query = buildQuery(field, pageContext);
      const queryTokens = tokenize(query);
      const queryEmbedding = queryEmbeddings[field.id];
      const fieldIntent = classifyFieldIntent(field);
      const ranked = sources
        .filter((source) => isSourceEligibleForField(source, fieldIntent))
        .map((source) => {
          const lexicalScore = scoreLexical(
            queryTokens,
            sourceStats.get(source.key),
            sourceStats.documentFrequency,
            sources.length,
            field
          );
          const semanticScore = (
            embeddingModel &&
            source.embedding?.model === embeddingModel &&
            Array.isArray(queryEmbedding)
          )
            ? Math.max(0, cosineSimilarity(queryEmbedding, source.embedding.vector))
            : 0;
          return {
            source,
            lexicalScore,
            semanticScore,
            score: (semanticScore
              ? lexicalScore * 0.52 + semanticScore * 0.48
              : lexicalScore) * sourceIntentBoost(source, fieldIntent)
          };
        })
        .filter((item) =>
          item.lexicalScore >= MIN_LEXICAL_SCORE ||
          item.semanticScore >= 0.32
        )
        .sort((a, b) => b.score - a.score);

      const selected = [];
      let usedCharacters = 0;
      for (const item of ranked) {
        if (selected.length >= MAX_EVIDENCE_PER_FIELD) break;
        if (usedCharacters + item.source.value.length > MAX_EVIDENCE_CHARACTERS_PER_FIELD) continue;
        selected.push(item);
        usedCharacters += item.source.value.length;
        selectedSourceKeys.add(item.source.key);
        selectedSourceScores.set(
          item.source.key,
          Math.max(selectedSourceScores.get(item.source.key) || 0, item.score)
        );
      }
      if (!selected.length) return;
      if (selected.some((item) => item.semanticScore > 0)) semanticFieldCount += 1;

      retrievedFields.push({
        ...field,
        question: String(field.question || field.label || "").trim(),
        retrievedEvidenceKeys: selected.map((item) => item.source.key),
        retrievalScore: Number(selected[0].score.toFixed(4))
      });
    });

    let globalCharacters = 0;
    const selectedKnowledge = sources
      .filter((source) => selectedSourceKeys.has(source.key))
      .sort((left, right) =>
        (selectedSourceScores.get(right.key) || 0) -
        (selectedSourceScores.get(left.key) || 0)
      )
      .filter((source, index) => {
        if (index >= MAX_REQUEST_EVIDENCE_SOURCES) return false;
        if (globalCharacters + source.value.length > MAX_REQUEST_EVIDENCE_CHARACTERS) return false;
        globalCharacters += source.value.length;
        return true;
      })
      .map(({ embedding: _embedding, sourceType, ...source }) => ({
        ...source,
        sourceType
      }));
    const allowedKeys = new Set(selectedKnowledge.map((source) => source.key));
    const finalFields = retrievedFields
      .map((field) => ({
        ...field,
        retrievedEvidenceKeys: field.retrievedEvidenceKeys
          .filter((key) => allowedKeys.has(key))
      }))
      .filter((field) => field.retrievedEvidenceKeys.length);

    return {
      knowledgeBase: selectedKnowledge,
      fields: finalFields,
      stats: {
        totalSources: sources.length,
        selectedSources: selectedKnowledge.length,
        answerableFields: finalFields.length,
        semanticFieldCount
      }
    };
  }

  function createSourceStats(sources) {
    const map = new Map();
    const documentFrequency = new Map();

    sources.forEach((source) => {
      const valueTokens = tokenize(source.value);
      const labelTokens = tokenize(source.label);
      const allTokens = [...valueTokens, ...labelTokens];
      const frequencies = new Map();
      allTokens.forEach((token) => frequencies.set(token, (frequencies.get(token) || 0) + 1));
      new Set(allTokens).forEach((token) => {
        documentFrequency.set(token, (documentFrequency.get(token) || 0) + 1);
      });
      map.set(source.key, {
        valueTokens,
        labelTokens: new Set(labelTokens),
        frequencies,
        length: Math.max(1, allTokens.length)
      });
    });
    map.documentFrequency = documentFrequency;
    return map;
  }

  function scoreLexical(queryTokens, sourceStats, documentFrequency, sourceCount, field) {
    if (!sourceStats || !queryTokens.length) return 0;
    const uniqueQuery = new Set(queryTokens);
    let score = 0;
    let matches = 0;

    uniqueQuery.forEach((token) => {
      const frequency = sourceStats.frequencies.get(token) || 0;
      if (!frequency) return;
      matches += 1;
      const df = documentFrequency.get(token) || 0;
      const idf = Math.log(1 + (sourceCount + 1) / (df + 1));
      const labelBoost = sourceStats.labelTokens.has(token) ? 2.4 : 1;
      score += idf * labelBoost * (1 + Math.log(frequency));
    });

    if (!matches) return 0;
    const coverage = matches / Math.max(3, uniqueQuery.size);
    const lengthPenalty = 1 + Math.log(1 + sourceStats.length / 45);
    const controlBoost = field.controlType === "textarea" ? 1.08 : 1;
    return (score / lengthPenalty) * (0.65 + coverage) * controlBoost;
  }

  function classifyFieldIntent(field = {}) {
    const text = `${field.question || field.label || ""} ${field.context || ""}`;
    if (
      /\b(?:why.*(?:join|joining|work|want|interest|interested)|motivation|non[\s-]?profit|not[\s-]?for[\s-]?profit|corporate world|mission driven|how.*(?:background|skills|experience).*(?:help|contribute|support|add value))\b/i
        .test(text)
    ) return "motivation";
    return "general";
  }

  function isSourceEligibleForField(source, fieldIntent) {
    if (fieldIntent !== "motivation") return true;
    const key = String(source.key || "").toLowerCase();
    const value = String(source.value || "").trim();
    if (
      /(?:yearsexperience|salary|compensation|noticeperiod|phone|postalcode|gpa)$/
        .test(key)
    ) return false;
    return !/^(?:[-+]?\d+(?:[.,]\d+)?%?|yes|no|true|false|\d{4}-\d{2}-\d{2})$/i
      .test(value);
  }

  function sourceIntentBoost(source, fieldIntent) {
    if (fieldIntent !== "motivation") return 1;
    const keyAndLabel = `${source.key || ""} ${source.label || ""}`.toLowerCase();
    if (
      /\b(?:professionalsummary|professional summary|skills|project|achievement|responsibilit|employmenthistory|employment history|currentjobtitle|current job title)\b/
        .test(keyAndLabel)
    ) return 1.55;
    return source.sourceType === "document" ? 1.18 : 1;
  }

  function normalizePageContext(value = {}) {
    return {
      title: clean(value.title, 240),
      site: clean(value.site, 120),
      headings: clean(value.headings, 1500),
      jobDescription: clean(value.jobDescription, 6500)
    };
  }

  function tokenize(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/[^a-z0-9+#.]+/g, " ")
      .split(/\s+/)
      .map(stemToken)
      .filter((token) => token.length >= 2 && !STOP_WORDS.has(token))
      .slice(0, 1200);
  }

  function stemToken(token) {
    if (token.length > 6 && token.endsWith("ing")) return token.slice(0, -3);
    if (token.length > 5 && token.endsWith("ed")) return token.slice(0, -2);
    if (token.length > 4 && token.endsWith("s") && !token.endsWith("ss")) return token.slice(0, -1);
    return token;
  }

  function cosineSimilarity(left, right) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length || !left.length) {
      return 0;
    }
    let dot = 0;
    let leftNorm = 0;
    let rightNorm = 0;
    for (let index = 0; index < left.length; index += 1) {
      const a = Number(left[index]) || 0;
      const b = Number(right[index]) || 0;
      dot += a * b;
      leftNorm += a * a;
      rightNorm += b * b;
    }
    if (!leftNorm || !rightNorm) return 0;
    return dot / Math.sqrt(leftNorm * rightNorm);
  }

  function uniqueSources(sources) {
    const seen = new Set();
    return sources.filter((source) => {
      if (!source.key || seen.has(source.key)) return false;
      seen.add(source.key);
      return true;
    });
  }

  function normalizeEvidenceKey(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 180);
  }

  function clean(value, maximum) {
    return String(value || "").replace(/\s+/g, " ").trim().slice(0, maximum);
  }

  function emptyStats() {
    return {
      totalSources: 0,
      selectedSources: 0,
      answerableFields: 0,
      semanticFieldCount: 0
    };
  }

  return {
    MAX_EVIDENCE_PER_FIELD,
    MAX_REQUEST_EVIDENCE_SOURCES,
    MIN_LEXICAL_SCORE,
    buildSources,
    buildQuery,
    createQueryInputs,
    retrieve,
    normalizePageContext,
    tokenize,
    cosineSimilarity,
    classifyFieldIntent,
    isSourceEligibleForField
  };
});
