(function registerKnowledgeStore(root, factory) {
  const tools = factory();
  root.FormMateKnowledgeStore = tools;
  if (typeof module === "object" && module.exports) module.exports = tools;
})(typeof globalThis !== "undefined" ? globalThis : this, function createKnowledgeStore() {
  const STORAGE_KEY = "formMateKnowledgeStore";
  const VERSION = 1;
  const MAX_DOCUMENTS = 8;
  const MAX_CHUNKS = 160;
  const MAX_CHUNK_CHARACTERS = 1100;
  const MAX_TOTAL_CHARACTERS = 160000;

  const SENSITIVE_LINE_PATTERN = /\b(?:date of birth|birth date|dob|age|gender|sex|marital status|nationality|citizenship|visa|immigration|passport|aadhaar|aadhar|pan card|religion|race|ethnicity|disability|veteran|salary|compensation|current ctc|expected ctc|home address|residential address)\b/i;

  function normalize(store = {}) {
    let usedChunks = 0;
    let usedCharacters = 0;
    const documents = [];

    for (const rawDocument of Array.isArray(store.documents) ? store.documents : []) {
      if (documents.length >= MAX_DOCUMENTS || usedChunks >= MAX_CHUNKS) break;
      const id = normalizeId(rawDocument?.id, `document_${documents.length + 1}`);
      const name = cleanText(rawDocument?.name || "Imported document", 180);
      const chunks = [];

      for (const rawChunk of Array.isArray(rawDocument?.chunks) ? rawDocument.chunks : []) {
        if (usedChunks >= MAX_CHUNKS || usedCharacters >= MAX_TOTAL_CHARACTERS) break;
        const text = cleanText(rawChunk?.text, MAX_CHUNK_CHARACTERS);
        if (!text) continue;
        const remaining = MAX_TOTAL_CHARACTERS - usedCharacters;
        const safeText = text.slice(0, remaining);
        if (!safeText) break;
        chunks.push({
          id: normalizeId(rawChunk?.id, `${id}_chunk_${chunks.length + 1}`),
          title: cleanText(rawChunk?.title || `Part ${chunks.length + 1}`, 140),
          text: safeText,
          embedding: normalizeEmbedding(rawChunk?.embedding)
        });
        usedChunks += 1;
        usedCharacters += safeText.length;
      }
      if (!chunks.length) continue;

      documents.push({
        id,
        name,
        type: cleanText(rawDocument?.type || "document", 40),
        method: cleanText(rawDocument?.method || "", 100),
        addedAt: cleanText(rawDocument?.addedAt || new Date().toISOString(), 40),
        chunks
      });
    }

    return { version: VERSION, documents };
  }

  function createDocument({ id, name, type, method, text, addedAt } = {}) {
    const documentId = normalizeId(id, `document_${hashText(`${name}|${Date.now()}`)}`);
    const chunks = chunkText(sanitizeDocumentText(text)).map((chunk, index) => ({
      id: `${documentId}_chunk_${index + 1}`,
      title: chunk.title || `Part ${index + 1}`,
      text: chunk.text,
      embedding: null
    }));
    return {
      id: documentId,
      name: cleanText(name || "Imported document", 180),
      type: cleanText(type || "document", 40),
      method: cleanText(method || "", 100),
      addedAt: addedAt || new Date().toISOString(),
      chunks
    };
  }

  function upsertDocument(store, document) {
    const normalized = normalize(store);
    normalized.documents = normalized.documents.filter((item) => item.id !== document.id);
    normalized.documents.unshift(document);
    return normalize(normalized);
  }

  function removeDocument(store, documentId) {
    const normalized = normalize(store);
    normalized.documents = normalized.documents.filter((item) => item.id !== documentId);
    return normalize(normalized);
  }

  function getMissingEmbeddingChunks(store, model) {
    const wantedModel = String(model || "").trim();
    if (!wantedModel) return [];
    return normalize(store).documents.flatMap((document) =>
      document.chunks
        .filter((chunk) => chunk.embedding?.model !== wantedModel)
        .map((chunk) => ({
          documentId: document.id,
          chunkId: chunk.id,
          text: chunk.text
        }))
    );
  }

  function applyEmbeddings(store, model, embeddedChunks = []) {
    const normalized = normalize(store);
    const vectors = new Map(
      embeddedChunks
        .filter((item) => item?.documentId && item?.chunkId && Array.isArray(item.vector))
        .map((item) => [`${item.documentId}:${item.chunkId}`, compactVector(item.vector)])
    );
    normalized.documents.forEach((document) => {
      document.chunks.forEach((chunk) => {
        const vector = vectors.get(`${document.id}:${chunk.id}`);
        if (vector?.length) chunk.embedding = { model: String(model), vector };
      });
    });
    return normalize(normalized);
  }

  function chunkText(text) {
    const lines = String(text || "")
      .split(/\r?\n/)
      .map((line) => line.replace(/\s+/g, " ").trim())
      .filter(Boolean);
    const chunks = [];
    let title = "";
    let buffer = "";

    for (const line of lines) {
      if (looksLikeHeading(line)) {
        if (buffer) {
          chunks.push({ title, text: buffer });
          buffer = "";
        }
        title = line.replace(/[:|]+$/, "").trim();
        continue;
      }

      if (buffer && buffer.length + line.length + 1 > MAX_CHUNK_CHARACTERS) {
        chunks.push({ title, text: buffer });
        buffer = trailingOverlap(buffer);
      }
      buffer = [buffer, line].filter(Boolean).join("\n").slice(0, MAX_CHUNK_CHARACTERS);
    }
    if (buffer) chunks.push({ title, text: buffer });

    return chunks
      .filter((chunk) => chunk.text.length >= 20)
      .slice(0, MAX_CHUNKS);
  }

  function sanitizeDocumentText(value) {
    return String(value || "")
      .replace(/\u0000/g, " ")
      .split(/\r?\n/)
      .filter((line) => !SENSITIVE_LINE_PATTERN.test(line))
      .map((line) => line
        .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email removed]")
        .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, "[phone removed]")
        .trim())
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
      .slice(0, MAX_TOTAL_CHARACTERS);
  }

  function looksLikeHeading(line) {
    if (line.length > 90) return false;
    if (/^(?:experience|work experience|employment|education|skills|technical skills|projects|certifications|achievements|summary|profile|languages|publications|awards|volunteering|interests)\b/i.test(line)) {
      return true;
    }
    return line.length <= 55 &&
      !/[.!?]$/.test(line) &&
      /^[A-Z][A-Za-z0-9 &/+()#.,'-]+:?$/.test(line) &&
      line.split(/\s+/).length <= 7;
  }

  function trailingOverlap(text) {
    const tail = String(text || "").slice(-180);
    const boundary = tail.search(/[.!?]\s+/);
    return (boundary >= 0 ? tail.slice(boundary + 2) : tail).slice(-140).trim();
  }

  function normalizeEmbedding(value) {
    const model = cleanText(value?.model, 120);
    const vector = compactVector(value?.vector);
    return model && vector.length ? { model, vector } : null;
  }

  function compactVector(value) {
    if (!Array.isArray(value) || value.length > 4096) return [];
    return value
      .map((number) => Number(Number(number).toFixed(6)))
      .filter(Number.isFinite);
  }

  function makeDocumentId(file = {}) {
    return `document_${hashText([
      file.name || "",
      file.size || 0,
      file.lastModified || 0
    ].join("|"))}`;
  }

  function hashText(value) {
    let hash = 2166136261;
    const text = String(value || "");
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
  }

  function cleanText(value, maximum) {
    return String(value || "").replace(/\s+/g, " ").trim().slice(0, maximum);
  }

  function normalizeId(value, fallback) {
    const cleaned = String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 100);
    return cleaned || fallback;
  }

  return {
    STORAGE_KEY,
    VERSION,
    MAX_DOCUMENTS,
    MAX_CHUNKS,
    normalize,
    createDocument,
    upsertDocument,
    removeDocument,
    getMissingEmbeddingChunks,
    applyEmbeddings,
    chunkText,
    sanitizeDocumentText,
    makeDocumentId,
    hashText
  };
});
