(() => {
  if (globalThis.__formMateLoaded) return;
  globalThis.__formMateLoaded = true;

  const schema = globalThis.FormMateFieldSchema;
  const matcher = globalThis.FormMateMatcher;
  const blockedInferenceKeys = new Set([
    "earliestStartDate",
    "desiredSalary",
    "desiredSalaryCurrency",
    "desiredSalaryPeriod",
    "employmentType",
    "workplacePreference",
    "willingToRelocate",
    "preferredLocations",
    "willingToTravel",
    "travelPercentage",
    "referralSource",
    "referrerName",
    "previouslyApplied"
  ]);
  let pendingMatches = new Map();
  let pendingAiCandidates = new Map();
  const fillRuns = new Map();
  let customSchema = [];
  let hiddenStandardFields = new Set();
  let visualLabelCandidates = null;

  chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
    if (request.type === "FORMMATE_SCAN") {
      sendResponse(scanPage(
        request.profile || {},
        request.customFields || [],
        request.hiddenStandardFields || []
      ));
      return;
    }

    if (request.type === "FORMMATE_FILL") {
      sendResponse(fillFields(
        new Set(request.approvedIds || []),
        { runId: request.runId }
      ));
      return;
    }

    if (request.type === "FORMMATE_REGISTER_AI_SUGGESTIONS") {
      sendResponse(registerAiSuggestions(request.suggestions || []));
      return;
    }

    if (request.type === "FORMMATE_UNDO_FILL") {
      sendResponse(undoFill(request.runId));
    }
  });

  function scanPage(profile, additionalFields, hiddenFields) {
    pendingMatches = new Map();
    pendingAiCandidates = new Map();
    customSchema = Array.isArray(additionalFields) ? additionalFields : [];
    hiddenStandardFields = new Set(hiddenFields);
    visualLabelCandidates = null;
    const activeProfile = { ...profile };
    hiddenStandardFields.forEach((key) => delete activeProfile[key]);
    const fields = getFillableFields();
    const seenAiCandidates = new Set();
    const questionContainerIds = new WeakMap();
    let nextQuestionContainerId = 1;
    let preservedCount = 0;

    fields.forEach((element, index) => {
      if (hasExistingValue(element)) {
        preservedCount += 1;
        return;
      }

      const signals = getFieldSignals(element);
      const match = matchField(element, activeProfile, index, signals);
      if (match) {
        pendingMatches.set(match.id, { ...match, element });
        return;
      }

      const candidate = createAiCandidate(element, index, signals);
      if (candidate) {
        const container = getQuestionContainer(element);
        if (!questionContainerIds.has(container)) {
          questionContainerIds.set(container, nextQuestionContainerId);
          nextQuestionContainerId += 1;
        }
        const signature = createAiCandidateSignature(
          candidate,
          questionContainerIds.get(container)
        );
        if (seenAiCandidates.has(signature)) return;
        seenAiCandidates.add(signature);
        pendingAiCandidates.set(candidate.id, { ...candidate, element });
      }
    });

    return {
      fieldCount: fields.length,
      preservedCount,
      pageContext: collectPageContext(),
      matches: [...pendingMatches.values()].map(({ element: _element, ...safeMatch }) => safeMatch),
      aiCandidates: [...pendingAiCandidates.values()]
        .map(({ element: _element, ...safeCandidate }) => safeCandidate)
    };
  }

  function getFillableFields() {
    const seenRadioGroups = new Set();

    return [...document.querySelectorAll("input, select, textarea")].filter((element) => {
      const type = (element.type || "").toLowerCase();
      if (["hidden", "submit", "button", "reset", "file", "password"].includes(type)) return false;
      if (element.disabled || element.readOnly || !isVisible(element)) return false;

      if (type === "radio" && element.name) {
        if (seenRadioGroups.has(element.name)) return false;
        seenRadioGroups.add(element.name);
      }
      return true;
    });
  }

  function getPageAvailability() {
    const fields = getFillableFields();
    const pageText = matcher.normalize([
      document.title,
      document.querySelector("h1")?.textContent,
      document.querySelector("h2")?.textContent,
      ...[...document.querySelectorAll("form label, form legend")]
        .slice(0, 30)
        .map((element) => element.textContent)
    ].filter(Boolean).join(" "));
    const hasApplicationCue = /\b(?:apply|application|applicant|candidate|resume|cv|employment|work experience|education|qualification)\b/
      .test(pageText);
    const hasTransactionCue = /\b(?:checkout|payment|credit card|debit card|card number|security code|cvv|billing address)\b/
      .test(pageText);
    const hasVisiblePassword = [...document.querySelectorAll('input[type="password"]')]
      .some(isVisible);

    return {
      fieldCount: fields.length,
      shouldShow: !hasVisiblePassword &&
        !hasTransactionCue &&
        (fields.length >= 4 || (fields.length >= 2 && hasApplicationCue))
    };
  }

  function matchField(element, profile, index, signals) {
    const result = matchWithSignalPriority(
      signals,
      element.autocomplete,
      profile
    );
    if (!result) return null;
    const adaptedValue = adaptDirectValueForControl(
      element,
      result.field,
      profile[result.field.key],
      signals
    );
    if (!adaptedValue) return null;

    return {
      id: `field-${index}`,
      label: getReadableLabel(element, signals),
      profileKey: result.field.key,
      profileLabel: result.field.label,
      value: adaptedValue.displayValue,
      rawValue: adaptedValue.value,
      confidence: result.score,
      reason: adaptedValue.reason || result.reason,
      sensitivity: result.field.sensitivity,
      source: "deterministic"
    };
  }

  function adaptDirectValueForControl(element, field, value, signals) {
    const type = (element.type || "").toLowerCase();
    const isChoiceControl = element instanceof HTMLSelectElement || type === "radio";
    if (!isChoiceControl) {
      return { value, displayValue: displayValue(value), reason: "" };
    }

    const options = getChoiceOptions(element);
    const compatibleOption = findMatchingOption(options, value, field.key);
    if (compatibleOption) {
      return {
        value,
        displayValue: compatibleOption.label || compatibleOption.value,
        reason: ""
      };
    }

    const derivedBoolean = deriveBooleanFromNumericRequirement(
      field,
      value,
      signals,
      options
    );
    if (derivedBoolean !== null) {
      const derivedOption = findMatchingOption(options, derivedBoolean);
      if (derivedOption) {
        return {
          value: derivedBoolean,
          displayValue: derivedOption.label || derivedOption.value,
          reason: "derived:numeric-threshold"
        };
      }
    }

    return null;
  }

  function deriveBooleanFromNumericRequirement(field, value, signals, options) {
    if (field.key !== "yearsExperience") return null;
    if (!findMatchingOption(options, true) || !findMatchingOption(options, false)) return null;

    const numericValue = Number.parseFloat(String(value));
    if (!Number.isFinite(numericValue)) return null;

    const question = signals
      .filter((signal) => ["label", "aria", "visual", "nearby"].includes(signal.kind))
      .map((signal) => String(signal.text || ""))
      .join(" ");
    const threshold = extractMinimumYearsRequirement(question);
    if (!Number.isFinite(threshold)) return null;

    if (numericValue < threshold) return false;

    const normalizedQuestion = matcher.normalize(question);
    const genericExperienceQuestion =
      /\byears of experience\b/.test(normalizedQuestion) &&
      !/\b(?:ai|artificial intelligence|machine learning|ml|industry|sector|domain|technology|tool|language|role|position|management|leadership)\b/
        .test(normalizedQuestion);
    return genericExperienceQuestion ? true : null;
  }

  function extractMinimumYearsRequirement(question) {
    const text = String(question || "");
    const patterns = [
      /(\d+(?:\.\d+)?)\s*(?:\+|or\s+more|or\s+above|and\s+above)\s*years?/i,
      /(?:at\s+least|minimum(?:\s+of)?)\s*(\d+(?:\.\d+)?)\s*years?/i
    ];
    for (const pattern of patterns) {
      const match = text.match(pattern);
      if (match) return Number.parseFloat(match[1]);
    }
    return Number.NaN;
  }

  function createAiCandidate(element, index, signals) {
    if (!isEmptyField(element)) return null;

    const type = (element.type || "").toLowerCase();
    const controlType = element instanceof HTMLSelectElement
      ? "select"
      : type === "radio"
        ? "radio"
        : element instanceof HTMLTextAreaElement
          ? "textarea"
          : "text";
    if (type === "checkbox") return null;

    const label = getAiQuestionLabel(signals);
    if (!isMeaningfulAiQuestion(label, element)) return null;
    const identification = identifyWithSignalPriority(signals, element.autocomplete);
    const sensitivity = identification?.field?.sensitivity || inferSensitivity(label);
    if (
      sensitivity !== "normal" ||
      hiddenStandardFields.has(identification?.field?.key) ||
      blockedInferenceKeys.has(identification?.field?.key) ||
      isBlockedAiQuestion(label)
    ) return null;

    const options = getChoiceOptions(element);
    if (["select", "radio"].includes(controlType) && !options.length) return null;
    if (!isMeaningfulAiQuestion(label, element, options)) return null;

    return {
      id: `field-${index}`,
      label,
      question: label,
      context: getQuestionContext(element),
      controlType,
      inputType: type,
      required: Boolean(element.required),
      maxLength: getMaximumLength(element, controlType),
      options,
      sensitivity
    };
  }

  function getAiQuestionLabel(signals) {
    const allowedKinds = new Set(["label", "aria", "visual", "nearby", "placeholder"]);
    for (const signal of signals) {
      if (!allowedKinds.has(signal.kind)) continue;
      const text = cleanContextText(signal.text, 600)
        .replace(/\s*[*:]\s*$/, "")
        .trim();
      if (isMeaningfulAiQuestion(text)) return text;
    }
    return "";
  }

  function matchWithSignalPriority(signals, autocomplete, profile) {
    const primarySignals = signals.filter((signal) =>
      !["visual", "nearby"].includes(signal.kind)
    );
    const primaryMatch = matcher.match(
      primarySignals,
      autocomplete,
      profile,
      customSchema
    );
    if (primaryMatch) return primaryMatch;
    if (hasMeaningfulPrimaryLabel(primarySignals)) return null;
    const orderedFallback = matchFallbackSignalsInOrder(
      signals,
      profile,
      "match"
    );
    if (orderedFallback) return orderedFallback;
    return matcher.match(signals, autocomplete, profile, customSchema);
  }

  function identifyWithSignalPriority(signals, autocomplete) {
    if (!matcher.identify) return null;
    const primarySignals = signals.filter((signal) =>
      !["visual", "nearby"].includes(signal.kind)
    );
    const primaryIdentification = matcher.identify(
      primarySignals,
      autocomplete,
      customSchema
    );
    if (primaryIdentification) return primaryIdentification;
    if (hasMeaningfulPrimaryLabel(primarySignals)) return null;
    const orderedFallback = matchFallbackSignalsInOrder(
      signals,
      null,
      "identify"
    );
    if (orderedFallback) return orderedFallback;
    return matcher.identify(signals, autocomplete, customSchema);
  }

  function matchFallbackSignalsInOrder(signals, profile, mode) {
    const orderedSignals = signals.filter((signal) =>
      ["visual", "nearby"].includes(signal.kind)
    );
    for (const signal of orderedSignals) {
      const result = mode === "match"
        ? matcher.match([signal], "", profile, customSchema)
        : matcher.identify([signal], "", customSchema);
      if (result) return result;
    }
    return null;
  }

  function hasMeaningfulPrimaryLabel(signals) {
    return signals.some((signal) =>
      ["label", "aria"].includes(signal.kind) &&
      isMeaningfulAiQuestion(signal.text)
    );
  }

  function isMeaningfulAiQuestion(label, element = null, options = []) {
    const normalized = matcher.normalize(label);
    if (!normalized || normalized.length < 3 || !/[a-z]/.test(normalized)) return false;
    if (
      /^(?:unlabelled|unlabeled|untitled|unknown|field|input|text|answer|response|select|choose|dropdown|combobox)(?: field| input| value| response| control|\s*\d+)?$/
        .test(normalized)
    ) return false;
    if (/^(?:required|optional|required field|optional field)$/.test(normalized)) return false;

    const optionTokens = new Set(
      options.flatMap((option) =>
        matcher.normalize(`${option.label || ""} ${option.value || ""}`).split(/\s+/)
      ).filter(Boolean)
    );
    const questionTokens = normalized.split(/\s+/).filter(Boolean);
    if (
      optionTokens.size &&
      questionTokens.length &&
      questionTokens.every((token) => optionTokens.has(token))
    ) return false;

    if (element) {
      const placeholder = matcher.normalize(element.placeholder);
      if (
        normalized === placeholder &&
        /^(?:select|choose|enter|type|search)(?: an?| your)?(?: option| answer| value)?$/
          .test(normalized)
      ) return false;
    }
    return true;
  }

  function getQuestionContainer(element) {
    return element.closest(
      "fieldset, [role='group'], [data-automation-id*='question'], [data-automation-id*='formField'], [class*='form-field'], [class*='question']"
    ) || element.parentElement || element;
  }

  function createAiCandidateSignature(candidate, containerId) {
    const optionSignature = candidate.options
      .map((option) => matcher.normalize(`${option.value} ${option.label}`))
      .join("|");
    return [
      containerId,
      matcher.normalize(candidate.question),
      matcher.normalize(candidate.context),
      candidate.controlType,
      optionSignature
    ].join("::");
  }

  function getQuestionContext(element) {
    const describedBy = element.getAttribute("aria-describedby")
      ?.split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent || "")
      .join(" ");
    const fieldsetLegend = element.closest("fieldset")?.querySelector(":scope > legend")?.textContent;
    const section = element.closest(
      "[data-automation-id*='question'], [class*='question'], [class*='form-group'], [class*='field'], fieldset, section"
    );
    const sectionHeading = section?.querySelector("h1, h2, h3, h4, legend")?.textContent;
    const helper = [
      element.parentElement?.querySelector(":scope > small")?.textContent,
      element.parentElement?.querySelector(":scope > p")?.textContent,
      element.previousElementSibling?.matches("small, p")
        ? element.previousElementSibling.textContent
        : ""
    ].filter(Boolean).join(" ");
    return cleanContextText([
      sectionHeading,
      fieldsetLegend,
      describedBy,
      helper,
      element.placeholder ? `Placeholder: ${element.placeholder}` : "",
      element.required ? "Required field" : ""
    ].filter(Boolean).join(" | "), 1600);
  }

  function collectPageContext() {
    const headings = [...document.querySelectorAll("h1, h2, h3")]
      .filter(isVisible)
      .map((heading) => cleanContextText(heading.textContent, 220))
      .filter(Boolean)
      .filter((value, index, values) => values.indexOf(value) === index)
      .slice(0, 14)
      .join(" | ");
    const selectors = [
      "[data-automation-id='jobPostingDescription']",
      "[data-testid*='job-description']",
      "[class*='job-description']",
      "[id*='job-description']",
      "[class*='jobDescription']",
      "article"
    ];
    let jobDescription = "";
    for (const selector of selectors) {
      const candidates = [...document.querySelectorAll(selector)]
        .filter(isVisible)
        .map(readStaticText)
        .filter((text) => text.length >= 120)
        .sort((left, right) => right.length - left.length);
      if (candidates[0]) {
        jobDescription = candidates[0];
        break;
      }
    }
    return {
      title: cleanContextText(document.title, 240),
      site: cleanContextText(location.hostname, 120),
      headings: cleanContextText(headings, 1500),
      jobDescription: cleanContextText(jobDescription, 6500)
    };
  }

  function readStaticText(element) {
    const clone = element.cloneNode(true);
    clone.querySelectorAll(
      "input, select, textarea, button, script, style, nav, [aria-hidden='true']"
    ).forEach((node) => node.remove());
    return cleanContextText(clone.textContent, 6500);
  }

  function cleanContextText(value, maximum) {
    return String(value || "")
      .replace(/\s+/g, " ")
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[email removed]")
      .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, "[phone removed]")
      .trim()
      .slice(0, maximum);
  }

  function getFieldSignals(element) {
    const explicitLabel = element.id
      ? document.querySelector(`label[for="${CSS.escape(element.id)}"]`)?.textContent
      : "";
    const wrappingLabel = element.closest("label")?.textContent;
    const fieldsetLegend = element.closest("fieldset")?.querySelector(":scope > legend")?.textContent;
    const ariaLabelledBy = element.getAttribute("aria-labelledby")
      ?.split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent || "")
      .join(" ");

    const isChoice = ["radio", "checkbox"].includes((element.type || "").toLowerCase());

    return [
      { kind: "label", text: isChoice ? fieldsetLegend : (explicitLabel || wrappingLabel || fieldsetLegend) },
      { kind: "aria", text: element.getAttribute("aria-label") || ariaLabelledBy },
      ...getVisualLabelSignals(element),
      ...getPositionedLabelSignals(element),
      { kind: "nearby", text: isChoice ? (explicitLabel || wrappingLabel) : fieldsetLegend },
      { kind: "placeholder", text: element.placeholder },
      { kind: "name", text: element.name },
      { kind: "id", text: element.id }
    ].filter((signal) => String(signal.text || "").trim());
  }

  function getVisualLabelSignals(element) {
    const signals = [];
    const seen = new Set();
    let branch = element;

    for (let depth = 0; depth < 4; depth += 1) {
      const container = branch.parentElement;
      if (!container || container === document.body) break;
      const otherVisibleControls = [...container.querySelectorAll("input, select, textarea")]
        .filter((control) => control !== element && isVisible(control));
      if (otherVisibleControls.length) break;

      let sibling = branch.previousElementSibling;
      for (let offset = 0; sibling && offset < 4; offset += 1) {
        addVisualLabelSignal(signals, seen, sibling);
        sibling = sibling.previousElementSibling;
      }

      if (container.matches("form, fieldset")) break;
      branch = container;
    }

    return signals.slice(0, 6);
  }

  function getPositionedLabelSignals(element) {
    const fieldRect = element.getBoundingClientRect();
    if (!fieldRect.width || !fieldRect.height) return [];
    const previousFieldBottom = getPreviousVisibleFieldBottom(element, fieldRect);

    return getVisualLabelCandidates()
      .map((candidate) => {
        if (candidate.element === element || candidate.element.contains(element)) return null;
        const rect = candidate.rect;
        const fieldCenterY = fieldRect.top + fieldRect.height / 2;
        const labelCenterY = rect.top + rect.height / 2;
        const verticalDistance = Math.abs(labelCenterY - fieldCenterY);
        const leftGap = fieldRect.left - rect.right;
        const horizontalOverlap = Math.min(fieldRect.right, rect.right) -
          Math.max(fieldRect.left, rect.left);
        const aboveGap = fieldRect.top - rect.bottom;

        const beside = leftGap >= -30 &&
          leftGap <= 760 &&
          verticalDistance <= Math.max(125, fieldRect.height * 1.1);
        const above = aboveGap >= -12 &&
          aboveGap <= 170 &&
          horizontalOverlap >= Math.min(60, fieldRect.width * 0.2);
        if (!beside && !above) return null;
        if (above && previousFieldBottom && rect.bottom < previousFieldBottom - 8) {
          return null;
        }

        return {
          kind: "visual",
          text: candidate.text,
          distance: beside
            ? verticalDistance + Math.max(0, leftGap) * 0.12
            : Math.max(0, aboveGap) + Math.max(0, -horizontalOverlap) * 0.1
        };
      })
      .filter(Boolean)
      .sort((left, right) => left.distance - right.distance)
      .slice(0, 8)
      .map(({ kind, text }) => ({ kind, text }));
  }

  function getPreviousVisibleFieldBottom(element, fieldRect) {
    return [...document.querySelectorAll("input, select, textarea")]
      .filter((candidate) =>
        candidate !== element &&
        isVisible(candidate)
      )
      .map((candidate) => candidate.getBoundingClientRect())
      .filter((rect) =>
        rect.width &&
        rect.height &&
        rect.bottom <= fieldRect.top + 4
      )
      .reduce((maximum, rect) => Math.max(maximum, rect.bottom), 0);
  }

  function getVisualLabelCandidates() {
    if (visualLabelCandidates) return visualLabelCandidates;

    const selector = [
      "label",
      "legend",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "[role='heading']",
      "[class*='label']",
      "[class*='title']",
      "[class*='question']",
      "p",
      "span",
      "div"
    ].join(",");

    const seen = new Set();
    visualLabelCandidates = [...document.querySelectorAll(selector)]
      .map((candidate) => {
        if (
          candidate.closest("#formmate-page-assistant-root") ||
          candidate.matches("script, style, button") ||
          candidate.querySelector("input, select, textarea, button")
        ) return null;

        const text = cleanContextText(candidate.textContent, 220);
        const normalized = matcher.normalize(text);
        if (
          !normalized ||
          normalized.length < 2 ||
          normalized.length > 160 ||
          seen.has(`${normalized}:${candidate.tagName}`)
        ) return null;

        const rect = candidate.getBoundingClientRect();
        if (
          !isVisible(candidate) ||
          rect.height > 130 ||
          rect.width > Math.max(900, window.innerWidth * 0.82)
        ) return null;

        seen.add(`${normalized}:${candidate.tagName}`);
        return { element: candidate, text, rect };
      })
      .filter(Boolean);

    return visualLabelCandidates;
  }

  function addVisualLabelSignal(signals, seen, node) {
    if (!node || node.matches("script, style, button, input, select, textarea")) return;
    if (node.querySelector?.("input, select, textarea, button")) return;

    const semanticNode = [
      ...node.querySelectorAll?.(
        "label, legend, h1, h2, h3, h4, h5, h6, [role='heading'], [class*='label'], [class*='title'], [class*='question']"
      ) || []
    ].filter((candidate) => isVisible(candidate)).at(-1);
    const source = semanticNode || node;
    if (!isVisible(source)) return;

    const text = cleanContextText(source.textContent, 220);
    const normalized = matcher.normalize(text);
    if (
      !normalized ||
      normalized.length < 2 ||
      normalized.length > 160 ||
      seen.has(normalized)
    ) return;

    seen.add(normalized);
    signals.push({ kind: "visual", text });
  }

  function getReadableLabel(element, signals) {
    const preferred = signals.find((signal) => signal.kind === "label") ||
      signals.find((signal) => signal.kind === "aria") ||
      signals[0];
    return String(preferred?.text || element.name || element.id || "Unlabelled field").trim();
  }

  function getChoiceOptions(element) {
    if (element instanceof HTMLSelectElement) {
      return [...element.options]
        .filter((option) => !option.disabled)
        .map((option) => ({
          value: String(option.value ?? "").trim(),
          label: String(option.textContent || option.value || "").trim(),
          option
        }))
        .filter((candidate) =>
          (candidate.value || candidate.label) &&
          !isPlaceholderOption(candidate.option)
        )
        .map(({ option: _option, ...candidate }) => candidate);
    }

    if ((element.type || "").toLowerCase() === "radio" && element.name) {
      return [...document.querySelectorAll(`input[type="radio"][name="${CSS.escape(element.name)}"]`)]
        .filter((radio) => !radio.disabled)
        .map((radio) => ({
          value: String(radio.value ?? "").trim(),
          label: getChoiceLabel(radio)
        }))
        .filter((option) => option.value || option.label);
    }

    return [];
  }

  function getChoiceLabel(element) {
    const explicitLabel = element.id
      ? document.querySelector(`label[for="${CSS.escape(element.id)}"]`)?.textContent
      : "";
    return String(
      explicitLabel ||
      element.closest("label")?.textContent ||
      element.getAttribute("aria-label") ||
      element.value ||
      ""
    ).trim();
  }

  function isEmptyField(element) {
    const type = (element.type || "").toLowerCase();
    if (type === "radio" && element.name) {
      return !document.querySelector(`input[type="radio"][name="${CSS.escape(element.name)}"]:checked`);
    }
    if (type === "checkbox") return !element.checked;
    if (element instanceof HTMLSelectElement) {
      const selected = element.selectedOptions?.[0] || element.options[element.selectedIndex];
      return !String(element.value ?? "").trim() || isPlaceholderOption(selected);
    }
    return !String(element.value ?? "").trim();
  }

  function hasExistingValue(element) {
    return !isEmptyField(element);
  }

  function getMaximumLength(element, controlType) {
    if (Number.isInteger(element.maxLength) && element.maxLength > 0) {
      return Math.min(element.maxLength, 4000);
    }
    return controlType === "textarea" ? 2500 : 500;
  }

  function inferSensitivity(label) {
    const normalized = matcher.normalize(label);
    return /\b(?:gender|sex|race|ethnic|disability|disabled|veteran|citizen|nationality|age|birth|visa|immigration|salary|compensation|sponsor|authorization|authorisation|clearance|conflict)\b/
      .test(normalized)
      ? "sensitive"
      : "normal";
  }

  function isBlockedAiQuestion(label) {
    const normalized = matcher.normalize(label);
    return /\b(?:password|passcode|captcha|signature|certify|certification of information|consent|agree to|terms|privacy policy|background check|drug test|criminal|conviction|arrest|upload|attach)\b/
      .test(normalized);
  }

  function registerAiSuggestions(suggestions) {
    const matches = [];

    for (const suggestion of suggestions) {
      const candidate = pendingAiCandidates.get(String(suggestion?.id || ""));
      if (!candidate || !document.contains(candidate.element)) continue;
      if (hasExistingValue(candidate.element)) continue;

      const safeValue = validateAiValue(candidate, suggestion);
      if (!safeValue) continue;

      const match = {
        id: candidate.id,
        label: candidate.label,
        profileKey: "",
        profileLabel: "AI from saved profile",
        value: safeValue.displayValue,
        rawValue: safeValue.value,
        confidence: Number(suggestion.confidence) || 0,
        reason: String(suggestion.reason || "Based on saved profile information."),
        sensitivity: "normal",
        source: "ai",
        evidenceKeys: Array.isArray(suggestion.evidenceKeys) ? suggestion.evidenceKeys : [],
        evidenceLabels: Array.isArray(suggestion.evidenceLabels) ? suggestion.evidenceLabels : []
      };

      pendingMatches.set(match.id, { ...match, element: candidate.element });
      matches.push(match);
    }

    return { matches, registeredCount: matches.length };
  }

  function refreshAiCandidates(candidates = []) {
    const requested = Array.isArray(candidates) ? candidates : [];
    const currentBySignature = new Map();

    getFillableFields().forEach((element, index) => {
      if (!isEmptyField(element)) return;
      const signals = getFieldSignals(element);
      const candidate = createAiCandidate(element, index, signals);
      if (!candidate) return;
      const signature = createStableAiSignature(candidate);
      const records = currentBySignature.get(signature) || [];
      records.push({ ...candidate, element });
      currentBySignature.set(signature, records);
    });

    let reboundCount = 0;
    requested.forEach((candidate) => {
      const existing = pendingAiCandidates.get(String(candidate.id || ""));
      if (
        existing &&
        document.contains(existing.element) &&
        isEmptyField(existing.element)
      ) return;

      const matches = currentBySignature.get(createStableAiSignature(candidate)) || [];
      if (matches.length !== 1) return;
      pendingAiCandidates.set(candidate.id, {
        ...candidate,
        element: matches[0].element
      });
      reboundCount += 1;
    });

    return { reboundCount };
  }

  function createStableAiSignature(candidate) {
    return [
      matcher.normalize(candidate.question || candidate.label),
      candidate.controlType,
      (candidate.options || [])
        .map((option) => matcher.normalize(`${option.value} ${option.label}`))
        .join("|")
    ].join("::");
  }

  function validateAiValue(candidate, suggestion) {
    const value = String(suggestion?.value ?? "").trim();
    if (!value) return null;

    if (candidate.options.length) {
      const option = findMatchingOption(candidate.options, value);
      if (!option) return null;
      return {
        value: option.value,
        displayValue: option.label || option.value
      };
    }

    if (value.length > candidate.maxLength) return null;
    return {
      value,
      displayValue: String(suggestion.displayValue || value)
    };
  }

  function fillFields(approvedIds, options = {}) {
    let filledCount = 0;
    let preservedCount = 0;
    const filledIds = [];
    const runId = String(options.runId || "");
    const records = runId ? (fillRuns.get(runId) || []) : [];

    for (const id of approvedIds) {
      const match = pendingMatches.get(id);
      if (!match || !document.contains(match.element)) continue;
      if (hasExistingValue(match.element)) {
        preservedCount += 1;
        continue;
      }
      const before = captureFieldState(match.element);
      if (!setNativeValue(match.element, match.rawValue, match.profileKey)) continue;
      const after = captureFieldState(match.element);
      if (runId) {
        records.push({
          id,
          element: match.element,
          before,
          after
        });
      }
      highlightField(match.element);
      filledIds.push(id);
      filledCount += 1;
    }

    if (runId) {
      fillRuns.set(runId, records);
      while (fillRuns.size > 10) {
        fillRuns.delete(fillRuns.keys().next().value);
      }
    }
    return { filledCount, preservedCount, filledIds };
  }

  function undoFill(runId) {
    const key = String(runId || "");
    const records = fillRuns.get(key) || [];
    let restoredCount = 0;
    let preservedCount = 0;

    [...records].reverse().forEach((record) => {
      if (!document.contains(record.element)) return;
      if (!fieldStatesEqual(captureFieldState(record.element), record.after)) {
        preservedCount += 1;
        return;
      }
      restoreFieldState(record.element, record.before);
      highlightField(record.element);
      restoredCount += 1;
    });

    fillRuns.delete(key);
    return { restoredCount, preservedCount };
  }

  function captureFieldState(element) {
    const type = (element.type || "").toLowerCase();
    if (type === "radio" && element.name) {
      return {
        kind: "radio",
        values: [...document.querySelectorAll(
          `input[type="radio"][name="${CSS.escape(element.name)}"]`
        )].map((radio) => Boolean(radio.checked))
      };
    }
    if (type === "checkbox") {
      return { kind: "checkbox", checked: Boolean(element.checked) };
    }
    return { kind: "value", value: String(element.value ?? "") };
  }

  function fieldStatesEqual(left, right) {
    if (!left || !right || left.kind !== right.kind) return false;
    if (left.kind === "radio") {
      return left.values.length === right.values.length &&
        left.values.every((value, index) => value === right.values[index]);
    }
    if (left.kind === "checkbox") return left.checked === right.checked;
    return left.value === right.value;
  }

  function restoreFieldState(element, state) {
    const type = (element.type || "").toLowerCase();
    if (state.kind === "radio" && type === "radio" && element.name) {
      const radios = [...document.querySelectorAll(
        `input[type="radio"][name="${CSS.escape(element.name)}"]`
      )];
      radios.forEach((radio, index) => {
        radio.checked = Boolean(state.values[index]);
        radio.dispatchEvent(new Event("input", { bubbles: true }));
        radio.dispatchEvent(new Event("change", { bubbles: true }));
      });
      return;
    }

    if (state.kind === "checkbox") {
      element.checked = state.checked;
    } else {
      const prototype = element instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : element instanceof HTMLSelectElement
          ? HTMLSelectElement.prototype
          : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
      if (setter) setter.call(element, state.value);
      else element.value = state.value;
    }
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function setNativeValue(element, value, profileKey = "") {
    const type = (element.type || "").toLowerCase();

    if (element instanceof HTMLSelectElement) {
      const option = findMatchingOption([...element.options], value, profileKey);
      if (!option) return false;
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
      if (setter) setter.call(element, option.value);
      else element.value = option.value;
    } else if (type === "radio") {
      const radios = [...document.querySelectorAll(`input[type="radio"][name="${CSS.escape(element.name)}"]`)];
      const radio = findMatchingOption(radios, value);
      if (!radio) return false;
      radio.checked = true;
      radio.dispatchEvent(new Event("input", { bubbles: true }));
      radio.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    } else if (type === "checkbox") {
      element.checked = toBoolean(value);
    } else {
      const prototype = element instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
      setter?.call(element, String(value));
    }

    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  function findMatchingOption(options, value, profileKey = "") {
    const wanted = normalizeChoice(value);
    const available = options.filter((option) => !isPlaceholderOption(option));
    const exact = available.find((option) => {
      const label = option.label || option.textContent || option.getAttribute?.("aria-label") || option.value;
      return normalizeChoice(option.value) === wanted || normalizeChoice(label) === wanted;
    });
    if (exact) return exact;

    const wantedGroup = canonicalChoiceGroup(value, profileKey);
    if (wantedGroup) {
      const grouped = available.filter((option) => {
        const label = option.label || option.textContent || option.getAttribute?.("aria-label") || option.value;
        return canonicalChoiceGroup(`${option.value} ${label}`, profileKey) === wantedGroup;
      });
      if (grouped.length === 1) return grouped[0];
    }

    const wantedTokens = choiceTokens(value);
    if (!wantedTokens.length) return null;
    const ranked = available
      .map((option) => {
        const label = option.label || option.textContent || option.getAttribute?.("aria-label") || option.value;
        const candidateTokens = choiceTokens(`${option.value} ${label}`);
        const common = wantedTokens.filter((token) => candidateTokens.includes(token)).length;
        const coverage = common / wantedTokens.length;
        const precision = common / Math.max(1, candidateTokens.length);
        return { option, score: coverage * 0.72 + precision * 0.28 };
      })
      .filter((candidate) => candidate.score >= 0.72)
      .sort((left, right) => right.score - left.score);
    if (!ranked.length) return null;
    if (ranked[1] && ranked[0].score - ranked[1].score < 0.12) return null;
    return ranked[0].option;
  }

  function isPlaceholderOption(option) {
    if (!option) return true;
    const value = String(option.value ?? "").trim();
    const label = String(option.label || option.textContent || value).trim();
    const normalizedValue = matcher.normalize(value);
    const normalizedLabel = matcher.normalize(label);
    return (!normalizedValue && !normalizedLabel) ||
      isSelectionPrompt(normalizedLabel) ||
      isSelectionPrompt(normalizedValue);
  }

  function isSelectionPrompt(normalized) {
    return !normalized ||
      /^(?:(?:please|kindly)\s+)?(?:select|choose|pick)(?:\s+(?:an?|one|your))?(?:\s+[\w ]+)?$/
        .test(normalized) ||
      /^(?:not selected|not answered|make a selection)$/.test(normalized);
  }

  function canonicalChoiceGroup(value, profileKey) {
    if (profileKey !== "degree") return "";
    const normalized = matcher.normalize(value);
    if (/\b(?:phd|ph d|doctorate|doctoral)\b/.test(normalized)) return "doctorate";
    if (/\b(?:master|masters|mba|msc|m sc|ms|m s|mtech|m tech)\b/.test(normalized)) return "master";
    if (/\b(?:bachelor|bachelors|bsc|b sc|ba|b a|btech|b tech)\b/.test(normalized)) return "bachelor";
    if (/\bassociate\b/.test(normalized)) return "associate";
    if (/\b(?:diploma|certificate)\b/.test(normalized)) return "diploma";
    if (/\b(?:high school|secondary school|secondary education)\b/.test(normalized)) return "secondary";
    return "";
  }

  function choiceTokens(value) {
    const ignored = new Set([
      "a", "an", "and", "degree", "in", "of", "option", "program", "select", "the"
    ]);
    return [...new Set(
      matcher.normalize(value)
        .split(/\s+/)
        .filter((token) => token.length >= 2 && !ignored.has(token))
    )];
  }

  function normalizeChoice(value) {
    if (value === true) return "yes";
    if (value === false) return "no";
    const normalized = matcher.normalize(value);
    if (["true", "yes", "y", "1"].includes(normalized)) return "yes";
    if (["false", "no", "n", "0"].includes(normalized)) return "no";
    return normalized;
  }

  function toBoolean(value) {
    return normalizeChoice(value) === "yes";
  }

  function displayValue(value) {
    if (value === true) return "Yes";
    if (value === false) return "No";
    return String(value);
  }

  function highlightField(element) {
    const previousOutline = element.style.outline;
    const previousOffset = element.style.outlineOffset;
    element.style.outline = "2px solid #654bf6";
    element.style.outlineOffset = "2px";
    window.setTimeout(() => {
      element.style.outline = previousOutline;
      element.style.outlineOffset = previousOffset;
    }, 1800);
  }

  function isVisible(element) {
    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== "none" &&
      style.visibility !== "hidden" &&
      rect.width > 0 &&
      rect.height > 0;
  }

  globalThis.FormMatePageEngine = Object.freeze({
    scanPage,
    registerAiSuggestions,
    refreshAiCandidates,
    fillFields,
    undoFill,
    getFillableFieldCount: () => getFillableFields().length,
    getPageAvailability,
    getElementForId: (id) =>
      pendingMatches.get(String(id || ""))?.element ||
      pendingAiCandidates.get(String(id || ""))?.element ||
      null
  });
  document.dispatchEvent(new CustomEvent("formmate-engine-ready"));
})();
