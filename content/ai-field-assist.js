(() => {
  if (globalThis.__formMateFieldAssistLoaded) {
    globalThis.FormMateFieldAssist?.enable();
    return;
  }
  globalThis.__formMateFieldAssistLoaded = true;

  const state = {
    enabled: false,
    installed: false,
    activeField: null,
    revisedText: "",
    panelOpen: false
  };
  const controlLayout = globalThis.FormMateAiControlLayout;

  const host = document.createElement("div");
  host.id = "formmate-ai-assist-root";
  const shadow = host.attachShadow({
    mode: globalThis.__FORMMATE_TEST_OPEN_SHADOW ? "open" : "closed"
  });
  const ui = buildUi(shadow);
  document.documentElement.append(host);

  globalThis.FormMateFieldAssist = { enable, disable };
  enable();

  async function enable() {
    const response = await sendMessage({ type: "FORMMATE_AI_GET_CONFIG" });
    state.enabled = Boolean(response?.ok && response.config?.enabled);
    if (!state.enabled) {
      hideTrigger();
      return;
    }
    if (state.installed) return;

    state.installed = true;
    document.addEventListener("focusin", handleFocus, true);
    document.addEventListener("keydown", handleKeydown, true);
    window.addEventListener("scroll", positionUi, true);
    window.addEventListener("resize", positionUi);
  }

  function disable() {
    state.enabled = false;
    state.activeField = null;
    closePanel();
    hideTrigger();
  }

  function handleFocus(event) {
    if (!state.enabled || event.composedPath().includes(host)) return;
    const field = findEditableField(event.target);
    if (!field) {
      if (!state.panelOpen) hideTrigger();
      return;
    }

    state.activeField = field;
    ui.trigger.hidden = false;
    positionUi();
  }

  function handleKeydown(event) {
    if (event.key === "Escape" && state.panelOpen) closePanel();
  }

  function findEditableField(target) {
    if (!(target instanceof Element)) return null;
    const field = target.closest("textarea, input, [contenteditable='true'], [contenteditable='']");
    if (!field || field.disabled || field.readOnly) return null;

    if (field instanceof HTMLInputElement) {
      const allowedTypes = new Set(["text", "search"]);
      if (!allowedTypes.has((field.type || "text").toLowerCase())) return null;
    }
    return field;
  }

  function openPanel() {
    if (!state.activeField || !document.contains(state.activeField)) return;
    state.panelOpen = true;
    state.revisedText = "";
    ui.fieldName.textContent = getFieldLabel(state.activeField);
    ui.currentText.textContent = getFieldValue(state.activeField).slice(0, 900) || "This field is empty.";
    ui.instruction.value = "";
    ui.result.value = "";
    ui.resultGroup.hidden = true;
    ui.applyButton.hidden = true;
    setPanelStatus("");
    ui.panel.hidden = false;
    positionUi();
    window.setTimeout(() => ui.instruction.focus(), 30);
  }

  function closePanel() {
    state.panelOpen = false;
    state.revisedText = "";
    ui.panel.hidden = true;
    if (state.activeField && document.contains(state.activeField)) {
      ui.trigger.hidden = false;
      positionUi();
    }
  }

  async function generatePreview() {
    const field = state.activeField;
    const currentText = getFieldValue(field).trim();
    const instruction = ui.instruction.value.trim();

    if (!currentText) {
      setPanelStatus("Add initial text to the field before asking AI to revise it.", true);
      return;
    }
    if (!instruction) {
      setPanelStatus("Write what you want changed.", true);
      ui.instruction.focus();
      return;
    }

    setBusy(true);
    setPanelStatus("FormMate is preparing your preview…");
    const response = await sendMessage({
      type: "FORMMATE_AI_REWRITE",
      payload: {
        currentText,
        instruction,
        fieldLabel: getFieldLabel(field)
      }
    });
    setBusy(false);

    if (!response?.ok) {
      console.warn("FormMate could not prepare the field preview.", response?.error);
      setPanelStatus(friendlyAiError(response?.error), true);
      return;
    }

    state.revisedText = response.revisedText;
    ui.result.value = state.revisedText;
    ui.resultGroup.hidden = false;
    ui.applyButton.hidden = false;
    setPanelStatus("Your preview is ready. Review it before applying.");
    positionUi();
  }

  function friendlyAiError(value) {
    const message = String(value || "").replace(/\s+/g, " ").trim().toLowerCase();
    if (
      /json|unexpected (?:token|end)|after array element|unterminated|parse|invalid response|invalid output/
        .test(message)
    ) {
      return "The AI response was incomplete. Please try again.";
    }
    if (/timeout|timed out|abort|took too long/.test(message)) {
      return "Your AI took longer than expected. Please try again.";
    }
    if (/failed to fetch|network|connection|could not reach|refused|unavailable/.test(message)) {
      return "FormMate couldn’t reach your AI. Check that it is running, then try again.";
    }
    if (/sign in|login|log in|authentication|unauthorized|forbidden/.test(message)) {
      return "Your AI needs you to sign in again before FormMate can continue.";
    }
    if (/model.*not found|unknown model|choose a model/.test(message)) {
      return "Your selected AI model isn’t available. Choose another model and try again.";
    }
    return "The AI couldn’t prepare a reliable preview this time. Please try again.";
  }

  function applyPreview() {
    if (!state.revisedText || !state.activeField) return;
    setFieldValue(state.activeField, state.revisedText);
    ui.currentText.textContent = state.revisedText.slice(0, 900);
    closePanel();
    showToast("AI revision applied. Review the field before submitting.");
  }

  function positionUi() {
    const field = state.activeField;
    if (!field || !document.contains(field) || !isVisible(field)) {
      hideTrigger();
      if (state.panelOpen) closePanel();
      return;
    }

    const rect = field.getBoundingClientRect();
    const placement = controlLayout.choosePlacement(
      rect,
      { width: window.innerWidth, height: window.innerHeight },
      (candidate) => isPlacementFree(candidate, field)
    );
    ui.trigger.classList.toggle("compact", placement.mode === "compact");
    ui.trigger.classList.toggle("pill", placement.mode === "pill");
    ui.trigger.dataset.dock = placement.dock;
    ui.trigger.style.width = `${placement.width}px`;
    ui.trigger.style.height = `${placement.height}px`;
    ui.trigger.style.left = `${placement.left}px`;
    ui.trigger.style.top = `${placement.top}px`;
    ui.trigger.textContent = placement.mode === "compact" ? "✦" : "✦ AI";

    if (!state.panelOpen) return;
    const panelWidth = Math.min(390, window.innerWidth - 20);
    const panelHeight = Math.min(ui.panel.offsetHeight || 520, window.innerHeight - 20);
    let left = rect.right - panelWidth;
    let top = rect.bottom + 10;

    if (top + panelHeight > window.innerHeight - 10) top = rect.top - panelHeight - 10;
    if (top < 10) top = 10;
    left = Math.max(10, Math.min(window.innerWidth - panelWidth - 10, left));
    ui.panel.style.width = `${panelWidth}px`;
    ui.panel.style.left = `${left}px`;
    ui.panel.style.top = `${top}px`;
  }

  function isPlacementFree(candidate, activeField) {
    const inset = 3;
    const samplePoints = [
      [candidate.left + (candidate.width / 2), candidate.top + (candidate.height / 2)],
      [candidate.left + inset, candidate.top + inset],
      [candidate.left + candidate.width - inset, candidate.top + candidate.height - inset]
    ];
    return samplePoints.every(([x, y]) => {
      const elements = document.elementsFromPoint(x, y);
      return !elements.some((node) => {
        if (!(node instanceof Element) || node === host || host.contains(node)) return false;
        if (node === activeField || activeField.contains(node)) return false;
        return Boolean(node.closest(
          "input, textarea, select, button, a[href], [contenteditable], " +
          "[role='button'], [role='textbox'], [role='combobox'], [role='listbox']"
        ));
      });
    });
  }

  function hideTrigger() {
    ui.trigger.hidden = true;
  }

  function getFieldValue(field) {
    if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
      return field.value;
    }
    return field.innerText || field.textContent || "";
  }

  function setFieldValue(field, value) {
    if (field instanceof HTMLTextAreaElement) {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
      setter?.call(field, value);
    } else if (field instanceof HTMLInputElement) {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(field, value);
    } else {
      field.textContent = value;
    }
    field.dispatchEvent(new InputEvent("input", {
      bubbles: true,
      inputType: "insertText",
      data: value
    }));
    field.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function getFieldLabel(field) {
    const explicit = field.id
      ? document.querySelector(`label[for="${CSS.escape(field.id)}"]`)?.textContent
      : "";
    const wrapped = field.closest("label")?.textContent;
    const aria = field.getAttribute("aria-label");
    const labelledBy = field.getAttribute("aria-labelledby")
      ?.split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent || "")
      .join(" ");
    return String(explicit || aria || labelledBy || wrapped || field.placeholder || field.name || "Text response")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 180);
  }

  function setBusy(isBusy) {
    ui.generateButton.disabled = isBusy;
    ui.closeButton.disabled = isBusy;
    ui.generateButton.textContent = isBusy ? "Working…" : "Generate preview";
  }

  function setPanelStatus(text, isError = false) {
    ui.status.textContent = text;
    ui.status.classList.toggle("error", isError);
  }

  function showToast(text) {
    ui.toast.textContent = text;
    ui.toast.hidden = false;
    window.setTimeout(() => {
      ui.toast.hidden = true;
    }, 3200);
  }

  function isVisible(element) {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 &&
      style.display !== "none" && style.visibility !== "hidden";
  }

  async function sendMessage(message) {
    try {
      return await chrome.runtime.sendMessage(message);
    } catch (error) {
      return { ok: false, error: error.message || "FormMate AI is unavailable." };
    }
  }

  function buildUi(root) {
    const style = document.createElement("style");
    style.textContent = `
      :host { all: initial; }
      * { box-sizing: border-box; }
      [hidden] { display: none !important; }
      button, textarea { font: inherit; }
      .trigger {
        position: fixed; z-index: 2147483646; display: inline-flex; align-items: center; gap: 5px;
        justify-content: center; border: 1px solid rgba(101,75,246,.28); border-radius: 999px;
        background: linear-gradient(145deg,rgba(255,255,255,.98),rgba(239,235,255,.96));
        color: #5d42e7; box-shadow: 0 5px 16px rgba(55,43,126,.18), inset 0 1px 0 #fff;
        cursor: pointer; font: 800 12px/1 system-ui,sans-serif;
        transition: transform .15s ease, box-shadow .15s ease, background .15s ease;
        isolation: isolate;
      }
      .trigger:hover, .trigger:focus-visible {
        transform: translateY(-1px); outline: 0; background: linear-gradient(145deg,#fff,#e7e0ff);
        box-shadow: 0 7px 20px rgba(55,43,126,.25),0 0 0 3px rgba(101,75,246,.11);
      }
      .trigger.compact { padding:0; font-size:14px; }
      .trigger.pill { padding:0 10px; }
      .trigger.compact::after {
        content: "Edit with AI"; position:absolute; top:50%; left:calc(100% + 7px);
        transform:translateY(-50%) translateX(-3px); padding:6px 8px; border-radius:7px;
        background:#1f2433; color:#fff; box-shadow:0 6px 16px rgba(17,24,39,.22);
        font:700 11px/1 system-ui,sans-serif; white-space:nowrap; opacity:0; pointer-events:none;
        transition:opacity .12s ease,transform .12s ease;
      }
      .trigger.compact[data-dock="right"]::after,
      .trigger.compact[data-dock="inside"]::after {
        left:auto; right:calc(100% + 7px); transform:translateY(-50%) translateX(3px);
      }
      .trigger.compact:hover::after,.trigger.compact:focus-visible::after {
        opacity:1; transform:translateY(-50%) translateX(0);
      }
      .panel {
        position: fixed; z-index: 2147483647; max-height: calc(100vh - 20px); overflow: auto;
        border: 1px solid #ddd8fa; border-radius: 16px; background: #fff; color: #172033;
        box-shadow: 0 24px 70px rgba(22,27,50,.26); font: 13px/1.45 system-ui,-apple-system,sans-serif;
        animation: appear .16s ease-out;
      }
      @keyframes appear { from { opacity: 0; transform: translateY(5px) scale(.985); } }
      .head { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; padding:15px 16px 12px;
        background: radial-gradient(circle at 100% 0,rgba(111,82,255,.15),transparent 55%),#fafaff;
        border-bottom:1px solid #ebe8fb; }
      .eyebrow { color:#654bf6; font-size:9px; font-weight:850; letter-spacing:.12em; }
      h2 { margin:4px 0 2px; font-size:15px; line-height:1.25; }
      .field-name { color:#667085; font-size:11px; }
      .icon { width:28px;height:28px;border:0;border-radius:8px;background:#eceaf6;color:#4b4569;cursor:pointer;font-size:17px; }
      .body { padding:14px 16px 16px; }
      label { display:block; margin-top:12px; color:#344054; font-size:11px; font-weight:800; }
      .current { max-height:92px; overflow:auto; margin-top:7px; padding:9px 10px; border:1px solid #e5e7ed;
        border-radius:9px; background:#f8f9fb; color:#5d6678; font-size:11px; white-space:pre-wrap; }
      textarea { width:100%; margin-top:7px; padding:10px 11px; resize:vertical; border:1px solid #cfd4e0;
        border-radius:9px; outline:0; background:#fff; color:#172033; }
      textarea:focus { border-color:#654bf6; box-shadow:0 0 0 3px rgba(101,75,246,.12); }
      .instruction { min-height:70px; }
      .result { min-height:110px; background:#fbfbff; }
      .actions { display:flex; align-items:center; gap:8px; margin-top:12px; }
      .primary,.secondary { border:0;border-radius:9px;padding:10px 12px;cursor:pointer;font-weight:800; }
      .primary { background:#654bf6;color:#fff; }
      .secondary { border:1px solid #d9dce6;background:#fff;color:#344054; }
      button:disabled { opacity:.55;cursor:not-allowed; }
      .status { min-height:17px; margin:9px 0 0; color:#657086; font-size:11px; }
      .status.error { color:#b42318; }
      .privacy { margin:12px 0 0;color:#8a92a2;font-size:10px; }
      .toast { position:fixed;z-index:2147483647;left:50%;bottom:22px;transform:translateX(-50%);
        max-width:min(430px,calc(100vw - 24px));padding:11px 14px;border-radius:10px;background:#172033;color:#fff;
        box-shadow:0 12px 30px rgba(0,0,0,.24);font:650 12px/1.4 system-ui,sans-serif; }
    `;

    const trigger = element("button", "trigger pill", "✦ AI");
    trigger.type = "button";
    trigger.hidden = true;
    trigger.title = "Edit this field with AI";
    trigger.setAttribute("aria-label", "Edit this field with AI");
    trigger.addEventListener("click", openPanel);

    const panel = element("section", "panel");
    panel.hidden = true;
    const heading = element("div", "head");
    const headingText = element("div");
    headingText.append(
      element("div", "eyebrow", "FORMMATE LOCAL AI"),
      element("h2", "", "Revise this field")
    );
    const fieldName = element("div", "field-name");
    headingText.append(fieldName);
    const closeButton = element("button", "icon", "×");
    closeButton.type = "button";
    closeButton.title = "Close";
    closeButton.addEventListener("click", closePanel);
    heading.append(headingText, closeButton);

    const body = element("div", "body");
    const currentLabel = element("label", "", "Current field text");
    const currentText = element("div", "current");
    const instructionLabel = element("label", "", "What should AI change?");
    const instruction = element("textarea", "instruction");
    instruction.placeholder = "Example: Adjust point 3 to be shorter and more direct.";
    instruction.maxLength = 1000;
    const actionRow = element("div", "actions");
    const generateButton = element("button", "primary", "Generate preview");
    generateButton.type = "button";
    generateButton.addEventListener("click", generatePreview);
    const cancelButton = element("button", "secondary", "Cancel");
    cancelButton.type = "button";
    cancelButton.addEventListener("click", closePanel);
    actionRow.append(generateButton, cancelButton);
    const status = element("p", "status");

    const resultGroup = element("div");
    resultGroup.hidden = true;
    const resultLabel = element("label", "", "AI preview — edit if needed");
    const result = element("textarea", "result");
    result.addEventListener("input", () => {
      state.revisedText = result.value;
    });
    const applyButton = element("button", "primary", "Apply to field");
    applyButton.type = "button";
    applyButton.hidden = true;
    applyButton.addEventListener("click", applyPreview);
    resultGroup.append(resultLabel, result, applyButton);

    body.append(
      currentLabel,
      currentText,
      instructionLabel,
      instruction,
      actionRow,
      status,
      resultGroup,
      element("p", "privacy", "Uses your connected AI. Nothing is submitted automatically.")
    );
    panel.append(heading, body);
    const toast = element("div", "toast");
    toast.hidden = true;
    root.append(style, trigger, panel, toast);

    return {
      trigger, panel, closeButton, fieldName, currentText, instruction,
      generateButton, status, resultGroup, result, applyButton, toast
    };
  }

  function element(tag, className = "", text = "") {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }
})();
