const resumeFileInput = document.querySelector("#resume-file");
const analyzeResumeButton = document.querySelector("#analyze-resume");
const resumeStatus = document.querySelector("#resume-status");
const resumeResults = document.querySelector("#resume-results");
const resumeSummary = document.querySelector("#resume-summary");
const resumeSuggestions = document.querySelector("#resume-suggestions");
const applySuggestionsButton = document.querySelector("#apply-suggestions");
const profileSchemaByKey = new Map(
  globalThis.FormMateFieldSchema.map((profileField) => [profileField.key, profileField])
);

let extractedSuggestions = [];
let extractedRecordSuggestions = [];
let ocrWorker;

analyzeResumeButton.addEventListener("click", analyzeResume);
applySuggestionsButton.addEventListener("click", applySelectedSuggestions);
window.addEventListener("pagehide", terminateOcrWorker);

async function analyzeResume() {
  const file = resumeFileInput.files[0];
  if (!file) {
    setResumeStatus("Choose a résumé file first.", true);
    return;
  }
  if (file.size > 25 * 1024 * 1024) {
    setResumeStatus("Please choose a file smaller than 25 MB.", true);
    return;
  }

  setResumeBusy(true);
  resumeResults.hidden = true;
  setResumeStatus(`Reading ${file.name}…`);

  try {
    const { text, method, pageCount = 1 } = await extractDocumentText(file);
    if (text.replace(/\s/g, "").length < 30) {
      throw new Error("Very little readable text was found. Try a clearer scan or a DOCX/PDF copy.");
    }

    extractedSuggestions = globalThis.FormMateResumeParser.parse(text);
    extractedRecordSuggestions =
      globalThis.FormMateProfileCollections.extractResumeRecords(text, extractedSuggestions);
    setResumeStatus("Building the local résumé knowledge index…");
    const knowledgeResponse = await chrome.runtime.sendMessage({
      type: "FORMMATE_AI_SAVE_KNOWLEDGE_DOCUMENT",
      payload: {
        id: globalThis.FormMateKnowledgeStore.makeDocumentId(file),
        name: file.name,
        type: file.name.split(".").at(-1).toLowerCase(),
        method,
        text
      }
    });
    renderSuggestions(extractedSuggestions, {
      fileName: file.name,
      method,
      pageCount,
      knowledgeMessage: knowledgeResponse?.ok ? knowledgeResponse.message : ""
    });
    if (!knowledgeResponse?.ok) {
      setResumeStatus(
        `Profile details were detected, but the AI knowledge index was not saved: ${knowledgeResponse?.error || "unknown error"}`,
        true
      );
    } else if (knowledgeResponse.embeddingWarning) {
      setResumeStatus(
        `${knowledgeResponse.message} Semantic embeddings were skipped: ${knowledgeResponse.embeddingWarning}`
      );
    } else {
      setResumeStatus(knowledgeResponse.message);
    }
  } catch (error) {
    console.error("FormMate résumé import failed", error);
    setResumeStatus(error.message || "The résumé could not be read.", true);
  } finally {
    setResumeBusy(false);
  }
}

async function extractDocumentText(file) {
  const extension = file.name.split(".").at(-1).toLowerCase();

  if (extension === "txt") {
    return { text: await file.text(), method: "text file" };
  }

  if (extension === "docx") {
    setResumeStatus("Extracting text from the Word document…");
    const result = await globalThis.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return { text: result.value, method: "Word text extraction" };
  }

  if (extension === "pdf") {
    return extractPdfText(file);
  }

  if (["png", "jpg", "jpeg", "webp", "bmp"].includes(extension)) {
    setResumeStatus("Running local OCR on the image. This can take a minute…");
    return { text: await recognizeImage(file), method: "local OCR" };
  }

  throw new Error("Supported files are PDF, DOCX, TXT, PNG, JPG, WEBP and BMP.");
}

async function extractPdfText(file) {
  setResumeStatus("Opening the PDF…");
  const pdfjs = await import(chrome.runtime.getURL("vendor/pdfjs/pdf.min.mjs"));
  pdfjs.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("vendor/pdfjs/pdf.worker.min.mjs");
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const pageTexts = [];
  const documentLinks = new Set();
  let usedOcr = false;
  const maximumPages = Math.min(pdf.numPages, 10);

  for (let pageNumber = 1; pageNumber <= maximumPages; pageNumber += 1) {
    setResumeStatus(`Reading PDF page ${pageNumber} of ${maximumPages}…`);
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    let pageText = reconstructPdfLines(content.items);
    const annotations = await page.getAnnotations();
    annotations.forEach((annotation) => {
      if (annotation.url) documentLinks.add(annotation.url);
      if (annotation.unsafeUrl) documentLinks.add(annotation.unsafeUrl);
    });

    if (pageText.replace(/\s/g, "").length < 50) {
      usedOcr = true;
      setResumeStatus(`Page ${pageNumber} is scanned. Running local OCR…`);
      const viewport = page.getViewport({ scale: 1.7 });
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { alpha: false });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: context, viewport }).promise;
      pageText = await recognizeImage(canvas);
      canvas.width = 1;
      canvas.height = 1;
    }

    pageTexts.push(pageText);
  }

  return {
    text: `${pageTexts.join("\n")}\n${[...documentLinks].join("\n")}`.trim(),
    method: usedOcr ? "PDF text extraction + local OCR" : "PDF text extraction",
    pageCount: maximumPages
  };
}

function reconstructPdfLines(items) {
  const rows = [];

  items.forEach((item) => {
    const text = String(item.str || "").trim();
    if (!text) return;
    const x = Number(item.transform?.[4] || 0);
    const y = Number(item.transform?.[5] || 0);
    const width = Number(item.width || 0);
    let row = rows.find((candidate) => Math.abs(candidate.y - y) <= 2.5);

    if (!row) {
      row = { y, items: [] };
      rows.push(row);
    }
    row.items.push({ text, x, width });
  });

  return rows
    .sort((a, b) => b.y - a.y)
    .map((row) => {
      const sorted = row.items.sort((a, b) => a.x - b.x);
      let line = "";
      let previousEnd = null;

      sorted.forEach((item) => {
        if (previousEnd !== null) {
          const gap = item.x - previousEnd;
          line += gap > 18 ? "\t" : " ";
        }
        line += item.text;
        previousEnd = item.x + item.width;
      });
      return line.trim();
    })
    .filter(Boolean)
    .join("\n");
}

async function recognizeImage(image) {
  const worker = await getOcrWorker();
  const result = await worker.recognize(image);
  return result.data.text;
}

async function getOcrWorker() {
  if (ocrWorker) return ocrWorker;

  ocrWorker = await globalThis.Tesseract.createWorker("eng", 1, {
    workerPath: chrome.runtime.getURL("vendor/tesseract/worker.min.js"),
    corePath: chrome.runtime.getURL("vendor/tesseract-core"),
    langPath: chrome.runtime.getURL("vendor/tessdata"),
    workerBlobURL: false,
    logger(message) {
      if (message.status && Number.isFinite(message.progress)) {
        const percentage = Math.round(message.progress * 100);
        setResumeStatus(`OCR: ${friendlyOcrStatus(message.status)} ${percentage}%`);
      }
    }
  });
  return ocrWorker;
}

async function terminateOcrWorker() {
  if (!ocrWorker) return;
  await ocrWorker.terminate();
  ocrWorker = null;
}

function renderSuggestions(suggestions, details) {
  resumeSuggestions.replaceChildren();
  resumeResults.hidden = false;
  const totalSuggestions = suggestions.length + extractedRecordSuggestions.length;
  resumeSummary.textContent = totalSuggestions
    ? `Found ${totalSuggestions} possible profile details and records in ${details.fileName} using ${details.method}. ${details.knowledgeMessage || ""}`
    : `The document was readable, but no reusable profile details were detected. ${details.knowledgeMessage || ""}`;

  suggestions.forEach((suggestion, index) => {
    const profileField = profileSchemaByKey.get(suggestion.fieldKey);
    if (!profileField) return;

    const existingInput = document.querySelector(`[name="${CSS.escape(suggestion.fieldKey)}"]`);
    const existingValue = String(existingInput?.value || "").trim();
    const hasConflict = Boolean(existingValue && existingValue !== suggestion.value);
    const row = document.createElement("label");
    row.className = "resume-suggestion";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.dataset.suggestionIndex = String(index);
    checkbox.checked = suggestion.confidence >= 0.85 &&
      profileField.sensitivity === "normal" &&
      !hasConflict;

    const content = document.createElement("span");
    const title = document.createElement("strong");
    const value = document.createElement("b");
    const evidence = document.createElement("small");
    title.textContent = `${profileField.label} · ${Math.round(suggestion.confidence * 100)}% confidence`;
    value.textContent = suggestion.value;
    evidence.textContent = hasConflict
      ? `Existing profile value: ${existingValue}. Review before replacing.`
      : suggestion.evidence;

    content.append(title, value, evidence);
    row.append(checkbox, content);
    resumeSuggestions.append(row);
  });

  extractedRecordSuggestions.forEach((suggestion, index) => {
    const row = document.createElement("label");
    row.className = "resume-suggestion";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.dataset.recordIndex = String(index);
    checkbox.checked = suggestion.confidence >= 0.8;
    const content = document.createElement("span");
    const title = document.createElement("strong");
    const value = document.createElement("b");
    const evidence = document.createElement("small");
    const definition = globalThis.FormMateProfileCollections.DEFINITIONS[suggestion.type];
    title.textContent =
      `${definition.title} · ${Math.round(suggestion.confidence * 100)}% confidence`;
    value.textContent = globalThis.FormMateProfileCollections.summarize(
      suggestion.type,
      suggestion.record,
      index
    );
    evidence.textContent = suggestion.evidence || "Structured record found in résumé";
    content.append(title, value, evidence);
    row.append(checkbox, content);
    resumeSuggestions.append(row);
  });

  applySuggestionsButton.hidden = totalSuggestions === 0;
}

function applySelectedSuggestions() {
  const selected = [...resumeSuggestions.querySelectorAll("input:checked")];
  if (!selected.length) {
    setResumeStatus("Select at least one detected detail.", true);
    return;
  }

  let appliedCount = 0;
  selected.filter((checkbox) => checkbox.dataset.suggestionIndex !== undefined)
    .forEach((checkbox) => {
    const suggestion = extractedSuggestions[Number(checkbox.dataset.suggestionIndex)];
    const input = document.querySelector(`[name="${CSS.escape(suggestion.fieldKey)}"]`);
    if (!input) return;
    input.value = suggestion.value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    appliedCount += 1;
  });

  const selectedRecords = selected
    .filter((checkbox) => checkbox.dataset.recordIndex !== undefined)
    .map((checkbox) => extractedRecordSuggestions[Number(checkbox.dataset.recordIndex)])
    .filter(Boolean);
  const recordCount = globalThis.FormMateProfilePage?.mergeImportedRecords(selectedRecords) || 0;
  setResumeStatus(
    `${appliedCount} detail(s) and ${recordCount} structured record(s) added. Review them; changes save automatically.`
  );
  document.querySelector("#profile-form").scrollIntoView({ behavior: "smooth", block: "start" });
}

function setResumeBusy(isBusy) {
  analyzeResumeButton.disabled = isBusy;
  resumeFileInput.disabled = isBusy;
  analyzeResumeButton.textContent = isBusy ? "Reading résumé…" : "Read résumé";
}

function setResumeStatus(text, isError = false) {
  resumeStatus.textContent = text;
  resumeStatus.classList.toggle("error", isError);
}

function friendlyOcrStatus(status) {
  return String(status)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
