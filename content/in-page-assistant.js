(() => {
  if (globalThis.__formMateInPageAssistantLoaded) {
    globalThis.FormMateInPageAssistant?.refresh();
    return;
  }
  globalThis.__formMateInPageAssistantLoaded = true;

  const PROFILE_KEY = "formMateProfile";
  const LAUNCHER_POSITION_KEY = "formMateLauncherPosition";
  const LAUNCHER_SIZE = 48;
  const VIEWPORT_MARGIN = 16;
  const DRAG_THRESHOLD = 6;
  const schema = globalThis.FormMateFieldSchema || [];
  const profileIntelligence = globalThis.FormMateProfileIntelligence;
  const profileLayout = globalThis.FormMateProfileLayout;
  const profileCollectionsTools = globalThis.FormMateProfileCollections;
  const engine = globalThis.FormMatePageEngine;
  if (!engine || !profileIntelligence || !profileLayout || !profileCollectionsTools) return;

  const state = {
    running: false,
    cancelled: false,
    runId: "",
    filledIds: [],
    indicators: new Map(),
    reviewIndex: 0,
    refreshTimer: 0,
    indicatorTimer: 0,
    position: {
      edge: "right",
      yRatio: 1
    },
    drag: null,
    suppressLauncherClick: false
  };

  const host = document.createElement("div");
  host.id = "formmate-page-assistant-root";
  const shadow = host.attachShadow({
    mode: globalThis.__FORMMATE_TEST_OPEN_SHADOW ? "open" : "closed"
  });
  const ui = buildUi(shadow);
  document.documentElement.append(host);

  globalThis.FormMateInPageAssistant = Object.freeze({
    run: startRun,
    refresh: refreshAvailability
  });

  chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
    if (request?.type === "FORMMATE_IN_PAGE_PING") {
      sendResponse({ ok: true });
      return;
    }
    if (request?.type !== "FORMMATE_IN_PAGE_RUN") return;
    startRun()
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({
        ok: false,
        error: error.message || "FormMate could not fill this page."
      }));
    return true;
  });

  ui.launcher.addEventListener("click", handleLauncherClick);
  ui.launcher.addEventListener("pointerdown", startLauncherDrag);
  ui.launcher.addEventListener("pointermove", moveLauncher);
  ui.launcher.addEventListener("pointerup", endLauncherDrag);
  ui.launcher.addEventListener("pointercancel", cancelLauncherDrag);
  ui.stopButton.addEventListener("click", cancelRun);
  ui.undoButton.addEventListener("click", undoRun);
  ui.reviewButton.addEventListener("click", reviewNextField);
  ui.doneButton.addEventListener("click", collapse);
  ui.settingsButton.addEventListener("click", () => chrome.runtime.openOptionsPage());
  ui.closeButton.addEventListener("click", collapse);
  window.addEventListener("resize", handleViewportResize);
  window.addEventListener("scroll", scheduleIndicatorPosition, true);

  const observer = new MutationObserver(() => {
    window.clearTimeout(state.refreshTimer);
    state.refreshTimer = window.setTimeout(refreshAvailability, 700);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  initializeLauncherPosition();

  async function refreshAvailability() {
    if (state.running || !ui.card.hidden) return;
    const availability = engine.getPageAvailability();
    const fieldCount = availability.fieldCount;
    ui.launcherSlot.hidden = !availability.shouldShow;
    if (!ui.launcherSlot.hidden) {
      ui.launcher.setAttribute(
        "aria-label",
        `Fill this page with FormMate. ${fieldCount} form fields detected. Drag to move this button.`
      );
    }
  }

  async function initializeLauncherPosition() {
    try {
      const stored = await chrome.storage.local.get(LAUNCHER_POSITION_KEY);
      state.position = normalizeLauncherPosition(stored[LAUNCHER_POSITION_KEY]);
    } catch {
      state.position = normalizeLauncherPosition();
    }
    applyLauncherPosition();
    await refreshAvailability();
  }

  function normalizeLauncherPosition(position = {}) {
    const edge = position?.edge === "left" ? "left" : "right";
    const yRatio = Number(position?.yRatio);
    return {
      edge,
      yRatio: Number.isFinite(yRatio)
        ? Math.max(0, Math.min(1, yRatio))
        : 1
    };
  }

  function applyLauncherPosition() {
    const maximumTop = Math.max(
      VIEWPORT_MARGIN,
      window.innerHeight - LAUNCHER_SIZE - VIEWPORT_MARGIN
    );
    const verticalRange = Math.max(0, maximumTop - VIEWPORT_MARGIN);
    const top = VIEWPORT_MARGIN + (verticalRange * state.position.yRatio);
    const left = state.position.edge === "left"
      ? VIEWPORT_MARGIN
      : Math.max(VIEWPORT_MARGIN, window.innerWidth - LAUNCHER_SIZE - VIEWPORT_MARGIN);

    ui.launcherSlot.style.left = `${Math.round(left)}px`;
    ui.launcherSlot.style.top = `${Math.round(top)}px`;
    ui.launcherSlot.dataset.edge = state.position.edge;
  }

  function handleViewportResize() {
    applyLauncherPosition();
    if (!ui.card.hidden) positionCard();
    scheduleIndicatorPosition();
  }

  function handleLauncherClick(event) {
    if (state.suppressLauncherClick) {
      event.preventDefault();
      state.suppressLauncherClick = false;
      return;
    }
    startRun();
  }

  function startLauncherDrag(event) {
    if (event.button !== 0 || state.running) return;
    const rect = ui.launcherSlot.getBoundingClientRect();
    state.drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startLeft: rect.left,
      startTop: rect.top,
      moved: false
    };
    try {
      ui.launcher.setPointerCapture?.(event.pointerId);
    } catch {
      // Synthetic test pointers and a few embedded browser surfaces cannot capture.
    }
  }

  function moveLauncher(event) {
    const drag = state.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(deltaX, deltaY) < DRAG_THRESHOLD) return;

    drag.moved = true;
    event.preventDefault();
    ui.launcherSlot.classList.add("dragging");
    const maximumLeft = Math.max(
      VIEWPORT_MARGIN,
      window.innerWidth - LAUNCHER_SIZE - VIEWPORT_MARGIN
    );
    const maximumTop = Math.max(
      VIEWPORT_MARGIN,
      window.innerHeight - LAUNCHER_SIZE - VIEWPORT_MARGIN
    );
    const left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(maximumLeft, drag.startLeft + deltaX)
    );
    const top = Math.max(
      VIEWPORT_MARGIN,
      Math.min(maximumTop, drag.startTop + deltaY)
    );
    ui.launcherSlot.style.left = `${Math.round(left)}px`;
    ui.launcherSlot.style.top = `${Math.round(top)}px`;
  }

  function endLauncherDrag(event) {
    const drag = state.drag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    try {
      ui.launcher.releasePointerCapture?.(event.pointerId);
    } catch {
      // The pointer may already have been released by the browser.
    }
    state.drag = null;

    if (!drag.moved) return;
    state.suppressLauncherClick = true;
    window.setTimeout(() => {
      state.suppressLauncherClick = false;
    }, 500);

    const rect = ui.launcherSlot.getBoundingClientRect();
    const edge = rect.left + (LAUNCHER_SIZE / 2) < window.innerWidth / 2
      ? "left"
      : "right";
    const maximumTop = Math.max(
      VIEWPORT_MARGIN,
      window.innerHeight - LAUNCHER_SIZE - VIEWPORT_MARGIN
    );
    const verticalRange = Math.max(1, maximumTop - VIEWPORT_MARGIN);
    state.position = normalizeLauncherPosition({
      edge,
      yRatio: (rect.top - VIEWPORT_MARGIN) / verticalRange
    });

    ui.launcherSlot.classList.remove("dragging");
    ui.launcherSlot.classList.add("snapping");
    applyLauncherPosition();
    window.setTimeout(() => ui.launcherSlot.classList.remove("snapping"), 280);
    chrome.storage.local.set({
      [LAUNCHER_POSITION_KEY]: state.position
    }).catch(() => {});
  }

  function cancelLauncherDrag(event) {
    if (!state.drag || state.drag.pointerId !== event.pointerId) return;
    state.drag = null;
    ui.launcherSlot.classList.remove("dragging");
    applyLauncherPosition();
  }

  async function startRun() {
    if (state.running) return { ok: false, error: "FormMate is already filling this page." };

    const runId = createRunId();
    state.running = true;
    state.cancelled = false;
    state.runId = runId;
    state.filledIds = [];
    state.reviewIndex = 0;
    clearIndicators();
    openCard();
    setRunningActions(true);
    setStatus("Reading this form", "Your entries stay in place.");
    setCounts(0, 0, 0);

    try {
      const stored = await chrome.storage.local.get([
        PROFILE_KEY,
        profileLayout.STORAGE_KEY,
        profileCollectionsTools.STORAGE_KEY
      ]);
      const savedProfile = stored[PROFILE_KEY] || {};
      const profileCollections = profileCollectionsTools.seedFromProfile(
        stored[profileCollectionsTools.STORAGE_KEY],
        savedProfile
      );
      const profile = profileCollectionsTools.projectToProfile(
        profileCollections,
        savedProfile
      );
      const layout = profileLayout.normalize(stored[profileLayout.STORAGE_KEY]);
      const customFields = profileLayout.flattenCustomFields(layout);
      const availableFields = profileLayout.activeSchema(schema, layout);
      const hasProfile = Object.values(profile).some(hasProfileValue);

      if (!hasProfile) {
        setStatus("Your profile is empty", "Add your details once, then FormMate can reuse them here.", true);
        setRunningActions(false);
        ui.settingsButton.hidden = false;
        return { ok: false, error: "Your FormMate profile is empty." };
      }

      const scan = engine.scanPage(
        profile,
        customFields,
        layout.hiddenStandardFields
      );
      if (isRunCancelled(runId)) return cancelledResult();

      if (!scan.fieldCount) {
        setStatus("No form fields found", "Scroll to the application form and try again.", true);
        setRunningActions(false);
        return { ok: false, error: "No fillable form fields were found." };
      }

      const directMatches = (scan.matches || []).filter(
        (match) => match.sensitivity !== "legal"
      );
      setStatus(
        directMatches.length ? "Adding saved details" : "Checking unanswered fields",
        scan.preservedCount
          ? `${scan.preservedCount} value${scan.preservedCount === 1 ? "" : "s"} you already entered will not be changed.`
          : "FormMate never submits the application."
      );

      const directFill = engine.fillFields(
        new Set(directMatches.map((match) => match.id)),
        { runId }
      );
      state.filledIds.push(...(directFill.filledIds || []));
      (directFill.filledIds || []).forEach((id) => {
        showIndicator(id, "profile", "Filled from your profile");
      });
      setCounts(directFill.filledCount, 0, scan.preservedCount);
      if (isRunCancelled(runId)) return cancelledResult();

      const aiCandidates = scan.aiCandidates || [];
      const aiConfig = await sendMessage({ type: "FORMMATE_AI_GET_CONFIG" });
      let aiFilledCount = 0;
      let aiError = "";

      if (aiCandidates.length && aiConfig?.ok && aiConfig.config?.enabled) {
        aiCandidates.forEach((candidate) => {
          showIndicator(candidate.id, "loading", `Preparing an answer for ${candidate.label}`);
        });
        setStatus(
          `AI is checking ${aiCandidates.length} unanswered field${aiCandidates.length === 1 ? "" : "s"}`,
          "Answers are grounded in your saved profile and documents."
        );

        const answer = await sendMessage({
          type: "FORMMATE_AI_ANSWER_FIELDS",
          payload: {
            profileEntries: createProfileKnowledgeBase(profile, availableFields)
              .concat(profileCollectionsTools.toKnowledgeEntries(profileCollections)),
            fields: aiCandidates,
            pageContext: scan.pageContext || {}
          }
        });
        if (isRunCancelled(runId)) return cancelledResult();

        if (answer?.ok) {
          engine.refreshAiCandidates?.(aiCandidates);
          const registration = engine.registerAiSuggestions(answer.suggestions || []);
          const aiMatches = registration.matches || [];
          const aiFill = engine.fillFields(
            new Set(aiMatches.map((match) => match.id)),
            { runId }
          );
          state.filledIds.push(...(aiFill.filledIds || []));
          aiFilledCount = aiFill.filledCount;
          const filledSet = new Set(aiFill.filledIds || []);
          aiCandidates.forEach((candidate) => {
            if (filledSet.has(candidate.id)) {
              showIndicator(candidate.id, "ai", "Filled by AI from your saved evidence");
            } else {
              removeIndicator(candidate.id);
            }
          });
          const aiFailures = Array.isArray(answer.diagnostics?.failures)
            ? answer.diagnostics.failures
            : [];
          if (aiFailures.length) {
            aiError = summarizeAiFailures(aiFailures);
          }
        } else {
          aiError = answer?.error || "AI was unavailable.";
          console.warn("FormMate AI could not finish the page pass.", aiError);
          aiCandidates.forEach((candidate) => removeIndicator(candidate.id));
        }
      }

      const totalFilled = directFill.filledCount + aiFilledCount;
      const leftForUser = Math.max(
        0,
        scan.fieldCount - scan.preservedCount - totalFilled
      );
      setCounts(directFill.filledCount, aiFilledCount, scan.preservedCount);
      setStatus(
        totalFilled
          ? `${totalFilled} field${totalFilled === 1 ? "" : "s"} filled`
          : completionTitle({
            leftForUser,
            preservedCount: scan.preservedCount,
            aiError
          }),
        completionDetail({
          leftForUser,
          preservedCount: scan.preservedCount,
          aiCandidates: aiCandidates.length,
          aiEnabled: Boolean(aiConfig?.ok && aiConfig.config?.enabled),
          aiError
        }),
        !totalFilled && Boolean(aiError)
      );
      setRunningActions(false);
      ui.undoButton.hidden = !state.filledIds.length;
      ui.reviewButton.hidden = !state.filledIds.length;
      scheduleIndicatorRemoval();
      return {
        ok: true,
        filledCount: totalFilled,
        directCount: directFill.filledCount,
        aiCount: aiFilledCount,
        preservedCount: scan.preservedCount,
        remainingCount: leftForUser
      };
    } catch (error) {
      if (!isRunCancelled(runId)) {
        console.warn("FormMate page filling stopped.", error);
        clearIndicators();
        setStatus(
          "We couldn’t finish this time",
          friendlyExecutionError(error),
          true
        );
        setRunningActions(false);
      }
      return { ok: false, error: "FormMate could not finish this page." };
    } finally {
      if (state.runId === runId) state.running = false;
    }
  }

  function isRunCancelled(runId) {
    return state.cancelled || state.runId !== runId;
  }

  function cancelRun() {
    if (!state.running) return;
    state.cancelled = true;
    state.running = false;
    clearIndicators();
    setRunningActions(false);
    setStatus(
      state.filledIds.length ? "Stopped" : "Nothing was changed",
      state.filledIds.length
        ? "Details already added remain available. Use Undo to remove them."
        : "You can try again whenever you are ready."
    );
    ui.undoButton.hidden = !state.filledIds.length;
    ui.reviewButton.hidden = !state.filledIds.length;
  }

  function cancelledResult() {
    return { ok: false, cancelled: true, error: "FormMate was stopped." };
  }

  function undoRun() {
    const result = engine.undoFill(state.runId);
    clearIndicators();
    state.filledIds = [];
    ui.undoButton.hidden = true;
    ui.reviewButton.hidden = true;
    setCounts(0, 0, 0);
    setStatus(
      `${result.restoredCount} change${result.restoredCount === 1 ? "" : "s"} undone`,
      result.preservedCount
        ? `${result.preservedCount} field${result.preservedCount === 1 ? " was" : "s were"} kept because you edited them after FormMate filled them.`
        : "Your own entries were not changed."
    );
  }

  function reviewNextField() {
    const elements = state.filledIds
      .map((id) => engine.getElementForId(id))
      .filter((element) => element && document.contains(element));
    if (!elements.length) return;

    const element = elements[state.reviewIndex % elements.length];
    state.reviewIndex += 1;
    element.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "center"
    });
    window.setTimeout(() => {
      try {
        element.focus({ preventScroll: true });
      } catch {
        element.focus();
      }
    }, prefersReducedMotion() ? 0 : 280);
    ui.reviewButton.textContent = elements.length > 1
      ? `Next field · ${(state.reviewIndex % elements.length) + 1}/${elements.length}`
      : "Review field";
  }

  function createProfileKnowledgeBase(profile, availableFields) {
    const groupByKey = new Map();
    const sections = new Set(availableFields.map((field) => field.section));
    sections.forEach((section) => {
      const sectionFields = availableFields.filter((field) => field.section === section);
      profileIntelligence.getGroups(section, sectionFields).forEach((group) => {
        group.fields.forEach((field) => groupByKey.set(field.key, group.name));
      });
    });

    return availableFields
      .filter((field) => field.sensitivity === "normal" && hasProfileValue(profile[field.key]))
      .map((field) => ({
        key: field.key,
        label: field.label,
        section: field.section,
        group: groupByKey.get(field.key) || "",
        value: profile[field.key],
        sensitivity: field.sensitivity
      }));
  }

  function hasProfileValue(value) {
    return value === true || value === false || String(value ?? "").trim() !== "";
  }

  function completionTitle({ leftForUser, preservedCount, aiError }) {
    if (aiError) return "We couldn’t finish this time";
    if (leftForUser) return "A few details need you";
    if (preservedCount) return "Everything is already filled";
    return "No changes needed";
  }

  function completionDetail({
    leftForUser,
    preservedCount,
    aiCandidates,
    aiEnabled,
    aiError
  }) {
    const review = leftForUser
      ? `There ${leftForUser === 1 ? "is" : "are"} ${leftForUser} field${leftForUser === 1 ? "" : "s"} left for you.`
      : preservedCount
        ? "Your existing answers are already in place."
        : "Review the page before submitting.";
    if (aiError) return `${review} ${friendlyAiError(aiError)}`;
    if (aiCandidates && !aiEnabled) {
      return `${review} Turn on AI in your FormMate profile if you’d like help with them.`;
    }
    if (leftForUser) {
      return `${review} FormMate left them blank because it wasn’t confident enough.`;
    }
    return review;
  }

  function friendlyAiError(value) {
    const message = String(value || "").replace(/\s+/g, " ").trim().toLowerCase();
    if (
      /json|unexpected (?:token|end)|after array element|unterminated|parse|invalid response|invalid output/
        .test(message)
    ) {
      return "The AI response was incomplete, so FormMate left those fields empty. Please try again.";
    }
    if (/timeout|timed out|abort|took too long/.test(message)) {
      return "Your AI took longer than expected. Please try again.";
    }
    if (/no relevant.*(?:information|evidence)|no evidence/.test(message)) {
      return "FormMate couldnâ€™t find enough relevant information in your saved profile and documents.";
    }
    if (/failed to fetch|network|connection|could not reach|refused|unavailable/.test(message)) {
      return "FormMate couldn’t reach your AI. Check that it is running, then try again.";
    }
    if (/sign in|login|log in|authentication|unauthorized|forbidden/.test(message)) {
      return "Your AI needs you to sign in again before FormMate can continue.";
    }
    if (/model.*not found|unknown model|choose a model/.test(message)) {
      return "Your selected AI model isn’t available right now. Choose another model and try again.";
    }
    if (/empty|no response|did not return/.test(message)) {
      return "Your AI didn’t return an answer this time. Please try again.";
    }
    if (/rate limit|too many requests|busy/.test(message)) {
      return "Your AI is busy right now. Wait a moment, then try again.";
    }
    return "The AI couldn’t prepare a reliable answer this time, so FormMate left those fields empty. Please try again.";
  }

  function summarizeAiFailures(failures) {
    const count = failures.length;
    const codes = new Set(failures.map((failure) => String(failure.code || "")));
    if (codes.size === 1 && codes.has("timeout")) {
      return `AI took too long for ${count} question${count === 1 ? "" : "s"}.`;
    }
    if (codes.size === 1 && codes.has("no_evidence")) {
      return `No relevant saved information was found for ${count} question${count === 1 ? "" : "s"}.`;
    }
    if (codes.size === 1 && codes.has("invalid_response")) {
      return `AI returned an incomplete answer for ${count} question${count === 1 ? "" : "s"}.`;
    }
    return `AI could not safely answer ${count} question${count === 1 ? "" : "s"}.`;
  }

  function friendlyExecutionError(error) {
    const message = String(error?.message || error || "").toLowerCase();
    if (/context invalidated|extension.*updated|receiving end/.test(message)) {
      return "FormMate was updated while this page was open. Refresh the page and try again.";
    }
    if (/page changed|no form fields|cannot access|could not establish/.test(message)) {
      return "The page changed while FormMate was working. Refresh it and try again.";
    }
    return "Something interrupted FormMate. Your existing answers are safe, so you can try again.";
  }

  function openCard() {
    ui.launcherSlot.hidden = true;
    ui.card.hidden = false;
    positionCard();
    ui.settingsButton.hidden = true;
    ui.undoButton.hidden = true;
    ui.reviewButton.hidden = true;
    ui.doneButton.hidden = false;
    ui.reviewButton.textContent = "Review";
  }

  function collapse() {
    ui.card.hidden = true;
    refreshAvailability();
  }

  function positionCard() {
    if (ui.card.hidden) return;
    const launcherTop = Number.parseFloat(ui.launcherSlot.style.top) || VIEWPORT_MARGIN;
    const cardWidth = Math.min(336, Math.max(280, window.innerWidth - (VIEWPORT_MARGIN * 2)));
    ui.card.style.width = `${cardWidth}px`;
    ui.card.style.left = state.position.edge === "left"
      ? `${VIEWPORT_MARGIN}px`
      : `${Math.max(VIEWPORT_MARGIN, window.innerWidth - cardWidth - VIEWPORT_MARGIN)}px`;

    const cardHeight = ui.card.offsetHeight || 300;
    const maximumTop = Math.max(VIEWPORT_MARGIN, window.innerHeight - cardHeight - VIEWPORT_MARGIN);
    const preferredTop = Math.min(launcherTop, maximumTop);
    ui.card.style.top = `${Math.max(VIEWPORT_MARGIN, preferredTop)}px`;
    ui.card.dataset.edge = state.position.edge;
  }

  function setRunningActions(running) {
    ui.stopButton.hidden = !running;
    ui.doneButton.hidden = running;
    ui.closeButton.disabled = running;
    requestAnimationFrame(positionCard);
  }

  function setStatus(title, detail, isError = false) {
    ui.statusTitle.textContent = title;
    ui.statusDetail.textContent = detail;
    ui.card.classList.toggle("error", isError);
    requestAnimationFrame(positionCard);
  }

  function setCounts(profileCount, aiCount, keptCount) {
    ui.profileCount.textContent = String(profileCount);
    ui.aiCount.textContent = String(aiCount);
    ui.keptCount.textContent = String(keptCount);
  }

  function showIndicator(id, kind, accessibleLabel) {
    let indicator = state.indicators.get(id);
    if (!indicator) {
      const element = engine.getElementForId(id);
      if (!element) return;
      const node = document.createElement("div");
      node.className = "field-indicator";
      node.setAttribute("role", "status");
      node.setAttribute("aria-label", accessibleLabel);
      ui.overlay.append(node);
      indicator = { id, element, node, kind };
      state.indicators.set(id, indicator);
    }

    indicator.kind = kind;
    indicator.node.className = `field-indicator ${kind}`;
    indicator.node.setAttribute("aria-label", accessibleLabel);
    if (kind === "loading") {
      indicator.node.replaceChildren(
        dot(), dot(), dot(),
        visuallyHidden(accessibleLabel)
      );
    } else {
      indicator.node.textContent = kind === "ai" ? "AI ✓" : "✓";
    }
    positionIndicator(indicator);
  }

  function dot() {
    const node = document.createElement("i");
    node.setAttribute("aria-hidden", "true");
    return node;
  }

  function visuallyHidden(text) {
    const node = document.createElement("span");
    node.className = "sr-only";
    node.textContent = text;
    return node;
  }

  function positionIndicator(indicator) {
    if (!document.contains(indicator.element)) {
      removeIndicator(indicator.id);
      return;
    }
    const rect = indicator.element.getBoundingClientRect();
    if (
      rect.bottom < 0 ||
      rect.top > window.innerHeight ||
      rect.right < 0 ||
      rect.left > window.innerWidth
    ) {
      indicator.node.hidden = true;
      return;
    }
    indicator.node.hidden = false;
    const width = indicator.kind === "ai" ? 46 : indicator.kind === "loading" ? 42 : 26;
    indicator.node.style.left = `${Math.max(4, Math.min(window.innerWidth - width - 4, rect.right - width - 8))}px`;
    indicator.node.style.top = `${Math.max(4, Math.min(window.innerHeight - 28, rect.top + (rect.height - 24) / 2))}px`;
  }

  function scheduleIndicatorPosition() {
    if (state.indicatorTimer) return;
    state.indicatorTimer = requestAnimationFrame(() => {
      state.indicatorTimer = 0;
      state.indicators.forEach(positionIndicator);
    });
  }

  function scheduleIndicatorRemoval() {
    window.setTimeout(clearIndicators, 4200);
  }

  function removeIndicator(id) {
    const indicator = state.indicators.get(id);
    indicator?.node.remove();
    state.indicators.delete(id);
  }

  function clearIndicators() {
    state.indicators.forEach((indicator) => indicator.node.remove());
    state.indicators.clear();
  }

  async function sendMessage(message) {
    try {
      return await chrome.runtime.sendMessage(message);
    } catch (error) {
      return { ok: false, error: error.message || "FormMate AI is unavailable." };
    }
  }

  function createRunId() {
    return globalThis.crypto?.randomUUID?.() ||
      `run-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }

  function prefersReducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function buildUi(root) {
    const style = document.createElement("style");
    style.textContent = `
      :host { all: initial; }
      * { box-sizing: border-box; }
      [hidden] { display: none !important; }
      button { font: inherit; }
      .launcher-slot {
        position: fixed; z-index: 2147483645; width: 48px; height: 48px;
        pointer-events: none;
      }
      .launcher-slot.snapping {
        transition: left .24s cubic-bezier(.2,.8,.2,1), top .24s cubic-bezier(.2,.8,.2,1);
      }
      .launcher {
        position: absolute; top: 0; display: inline-flex; width: 48px; height: 48px;
        align-items: center; gap: 0; padding: 5px; overflow: hidden;
        border: 1px solid rgba(109,82,223,.27); border-radius: 999px;
        background:
          radial-gradient(circle at 20% 10%,rgba(255,255,255,1),rgba(255,255,255,0) 42%),
          linear-gradient(135deg,rgba(255,255,255,.98),rgba(247,243,255,.97) 54%,rgba(231,223,255,.96));
        color: #423873;
        box-shadow:
          0 13px 34px rgba(56,48,100,.19),
          0 3px 10px rgba(63,50,126,.10),
          inset 0 1px 0 rgba(255,255,255,.95);
        cursor: grab; pointer-events: auto; touch-action: none; user-select: none;
        font: 750 13px/1 system-ui,-apple-system,"Segoe UI",sans-serif;
        -webkit-backdrop-filter: blur(18px) saturate(135%);
        backdrop-filter: blur(18px) saturate(135%);
        transition:
          width .2s cubic-bezier(.2,.8,.2,1),
          gap .2s ease,
          padding .2s ease,
          transform .18s ease,
          box-shadow .18s ease,
          border-color .18s ease;
      }
      .launcher-slot[data-edge="left"] .launcher { left: 0; flex-direction: row; }
      .launcher-slot[data-edge="right"] .launcher { right: 0; flex-direction: row-reverse; }
      .launcher:hover,
      .launcher:focus {
        width: 164px; gap: 9px; padding-inline: 5px 13px;
        transform: translateY(-1px);
        border-color: rgba(105,77,225,.42);
        box-shadow:
          0 17px 42px rgba(56,48,100,.23),
          0 4px 12px rgba(95,70,206,.13),
          inset 0 1px 0 rgba(255,255,255,.98);
      }
      .launcher-slot[data-edge="right"] .launcher:hover,
      .launcher-slot[data-edge="right"] .launcher:focus {
        padding-inline: 13px 5px;
      }
      .launcher-slot.dragging .launcher {
        width: 48px; gap: 0; padding: 5px; transform: scale(.96);
        cursor: grabbing; transition: transform .12s ease, box-shadow .12s ease;
        box-shadow:
          0 20px 42px rgba(56,48,100,.26),
          0 0 0 5px rgba(111,82,255,.10);
      }
      .launcher:focus-visible, button:focus-visible {
        outline: 2px solid rgba(101,76,232,.34); outline-offset: 2px;
      }
      .launcher-label {
        display: block; max-width: 0; overflow: hidden; opacity: 0;
        white-space: nowrap; letter-spacing: -.005em;
        transition: max-width .2s cubic-bezier(.2,.8,.2,1), opacity .13s ease .04s;
      }
      .launcher:hover .launcher-label,
      .launcher:focus .launcher-label {
        max-width: 108px; opacity: 1;
      }
      .launcher-slot.dragging .launcher-label { max-width: 0; opacity: 0; }
      .mark {
        display: grid; width: 36px; height: 36px; flex: 0 0 36px; place-items: center;
        border: 1px solid rgba(106,78,223,.30); border-radius: 50%;
        background:
          radial-gradient(circle at 30% 22%,#fff 0 15%,transparent 38%),
          linear-gradient(145deg,#fbfaff 0%,#eee8ff 47%,#d8cdff 100%);
        color: #674fd8;
        box-shadow:
          inset 0 1px 1px rgba(255,255,255,.95),
          0 3px 9px rgba(88,65,185,.16);
        font-size: 16px; font-weight: 860;
      }
      .card {
        position: fixed; z-index: 2147483646; overflow: hidden;
        max-height: calc(100vh - 32px); overflow-y: auto;
        border: 1px solid rgba(110,82,224,.20); border-radius: 20px;
        background:
          radial-gradient(circle at 5% 0,rgba(255,255,255,1),transparent 34%),
          linear-gradient(145deg,rgba(255,255,255,.98),rgba(249,247,255,.97));
        color: #161927;
        box-shadow: 0 24px 70px rgba(42,35,80,.20), 0 4px 16px rgba(70,51,150,.10);
        font: 13px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;
        -webkit-backdrop-filter: blur(24px); backdrop-filter: blur(24px);
        animation: card-in .2s cubic-bezier(.2,.8,.2,1);
      }
      @keyframes card-in { from { opacity: 0; transform: translateY(8px) scale(.985); } }
      .card.error { border-color: #f1cbc6; }
      .head { display:flex;align-items:center;gap:10px;padding:14px 14px 12px; }
      .head .mark { width:34px;height:34px;flex-basis:34px;border-radius:11px; }
      .title-wrap { min-width:0;flex:1; }
      h2 { margin:0;color:#161927;font-size:14px;line-height:1.2;font-weight:760;letter-spacing:-.01em; }
      .privacy { margin:3px 0 0;color:#7a8191;font-size:10px; }
      .icon {
        display:grid;width:36px;height:36px;place-items:center;border:0;border-radius:50%;
        background:transparent;color:#697184;cursor:pointer;font-size:18px;
      }
      .icon:hover { background:#f0f2f7;color:#202534; }
      .body { padding:0 14px 14px; }
      .status-box { padding:13px 14px;border:1px solid #e5e0f3;border-radius:14px;
        background:linear-gradient(145deg,#fff,#f7f4ff); }
      .error .status-box { border-color:#f1d5d1;background:#fff8f7; }
      .status-title { margin:0;color:#202433;font-size:14px;font-weight:760;letter-spacing:-.01em; }
      .status-detail { margin:4px 0 0;color:#697184;font-size:11px;line-height:1.45; }
      .counts { display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-top:10px; }
      .count { padding:9px 6px;border:1px solid #e8eaf0;border-radius:11px;background:#fff;text-align:center; }
      .count strong { display:block;font-size:15px;line-height:1.1;font-weight:780; }
      .count span { display:block;margin-top:3px;color:#7a8191;font-size:9px;font-weight:650; }
      .actions { display:flex;flex-wrap:wrap;gap:8px;margin-top:11px; }
      .button {
        min-height:42px;padding:9px 13px;border:1px solid #dfe2ea;border-radius:12px;
        background:#fff;color:#34394a;cursor:pointer;font-weight:720;
      }
      .button:hover { background:#f5f6fa; }
      .button.primary { border-color:#6552d8;
        background:linear-gradient(135deg,#7662ee,#5b49ce);color:#fff;
        box-shadow:0 6px 14px rgba(90,70,190,.18); }
      .button.primary:hover { background:linear-gradient(135deg,#6d59e7,#503fc0); }
      .button.stop { color:#a63b31; }
      .button:disabled { opacity:.5;cursor:not-allowed; }
      .overlay { position:fixed;inset:0;z-index:2147483644;pointer-events:none; }
      .field-indicator {
        position:fixed;display:flex;height:24px;min-width:26px;align-items:center;justify-content:center;
        gap:3px;padding:0 7px;border:1px solid rgba(215,218,231,.95);border-radius:999px;
        background:rgba(255,255,255,.96);color:#5448df;
        box-shadow:0 4px 14px rgba(27,31,55,.17);font:800 10px/1 system-ui,sans-serif;
        -webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);
        animation:indicator-in .16s ease-out;
      }
      .field-indicator.profile { min-width:24px;color:#287a57;background:#f4fff9;border-color:#cce9da; }
      .field-indicator.ai { color:#5745e5;background:#f8f6ff;border-color:#dcd5ff; }
      .field-indicator.loading i {
        display:block;width:5px;height:5px;border-radius:50%;background:#6455ef;
        animation:dots 1.05s ease-in-out infinite;
      }
      .field-indicator.loading i:nth-child(2) { animation-delay:.13s; }
      .field-indicator.loading i:nth-child(3) { animation-delay:.26s; }
      @keyframes dots { 0%,65%,100% { opacity:.28;transform:translateY(0); } 32% { opacity:1;transform:translateY(-2px); } }
      @keyframes indicator-in { from { opacity:0;transform:scale(.88); } }
      .sr-only { position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;
        clip:rect(0,0,0,0);white-space:nowrap;border:0; }
      @media (max-width: 520px) {
        .card { max-width:calc(100vw - 24px); }
      }
      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after { animation-duration:.001ms !important; animation-iteration-count:1 !important; scroll-behavior:auto !important; }
        .launcher,.launcher-slot { transition:none; }
        .field-indicator.loading i { opacity:.72;transform:none; }
      }
    `;

    const launcherSlot = element("div", "launcher-slot");
    launcherSlot.dataset.edge = "right";
    const launcher = element("button", "launcher");
    launcher.type = "button";
    launcher.title = "Fill this page · Drag to move";
    launcher.append(
      element("span", "mark", "F"),
      element("span", "launcher-label", "Fill this page")
    );
    launcherSlot.append(launcher);

    const card = element("section", "card");
    card.hidden = true;
    card.setAttribute("aria-label", "FormMate page assistant");
    const head = element("div", "head");
    const titleWrap = element("div", "title-wrap");
    titleWrap.append(
      element("h2", "", "FormMate"),
      element("p", "privacy", "Fills fields only. Never submits.")
    );
    const closeButton = element("button", "icon", "×");
    closeButton.type = "button";
    closeButton.title = "Minimize FormMate";
    closeButton.setAttribute("aria-label", "Minimize FormMate");
    head.append(element("span", "mark", "F"), titleWrap, closeButton);

    const body = element("div", "body");
    const statusBox = element("div", "status-box");
    statusBox.setAttribute("role", "status");
    statusBox.setAttribute("aria-live", "polite");
    const statusTitle = element("p", "status-title", "Ready");
    const statusDetail = element("p", "status-detail", "Your existing entries will stay in place.");
    statusBox.append(statusTitle, statusDetail);

    const counts = element("div", "counts");
    const profileCount = countItem(counts, "Profile");
    const aiCount = countItem(counts, "AI");
    const keptCount = countItem(counts, "Kept");

    const actions = element("div", "actions");
    const stopButton = actionButton("Stop", "button stop");
    const undoButton = actionButton("Undo", "button");
    const reviewButton = actionButton("Review", "button primary");
    const settingsButton = actionButton("Open my profile", "button primary");
    const doneButton = actionButton("Done", "button");
    actions.append(stopButton, undoButton, reviewButton, settingsButton, doneButton);
    body.append(statusBox, counts, actions);
    card.append(head, body);
    const overlay = element("div", "overlay");
    root.append(style, launcherSlot, card, overlay);

    return {
      launcherSlot, launcher, card, closeButton, statusTitle, statusDetail,
      profileCount, aiCount, keptCount, stopButton, undoButton,
      reviewButton, settingsButton, doneButton, overlay
    };
  }

  function countItem(parent, label) {
    const item = element("div", "count");
    const value = element("strong", "", "0");
    item.append(value, element("span", "", label));
    parent.append(item);
    return value;
  }

  function actionButton(text, className) {
    const button = element("button", className, text);
    button.type = "button";
    button.hidden = true;
    return button;
  }

  function element(tag, className = "", text = "") {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }
})();
