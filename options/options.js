const PROFILE_KEY = "formMateProfile";
const layoutTools = globalThis.FormMateProfileLayout;
const profileTools = globalThis.FormMateProfileIntelligence;
const knowledgeStoreTools = globalThis.FormMateKnowledgeStore;
const collectionsTools = globalThis.FormMateProfileCollections;
const recordsUiTools = globalThis.FormMateProfileRecordsUi;
const standardSchema = globalThis.FormMateFieldSchema;
const VISIBLE_OPTIONAL_KEY = "formMateVisibleOptionalFields";
const form = document.querySelector("#profile-form");
const sectionsContainer = document.querySelector("#profile-sections");
const clearButton = document.querySelector("#clear-button");
const saveMessage = document.querySelector("#save-message");
const profileSaveButton = form.querySelector('button[type="submit"]');
const searchInput = document.querySelector("#field-search");
const countLabel = document.querySelector("#profile-count");
const progressBar = document.querySelector("#profile-progress");
const autosaveStatus = document.querySelector("#autosave-status");
const undoToast = document.querySelector("#undo-toast");
const undoMessage = document.querySelector("#undo-message");
const undoButton = document.querySelector("#undo-button");

const COMMON_FIELDS = new Set([
  "firstName", "lastName", "preferredName", "fullName",
  "email", "phoneCountryCode", "phone",
  "addressLine1", "city", "state", "postalCode", "country",
  "linkedin", "github", "portfolio",
  "currentJobTitle", "currentCompany", "currentWorkLocation",
  "yearsExperience", "noticePeriod", "workAuthorization",
  "sponsorshipRequired", "visaStatus", "desiredJobTitle",
  "preferredLocations", "desiredSalary", "desiredSalaryCurrency",
  "desiredSalaryPeriod", "employmentType", "workplacePreference",
  "willingToRelocate", "referralSource", "additionalInformation",
  "professionalSummary", "skills", "languages"
]);

let profileLayout = layoutTools.normalize();
let activeFields = [];
let lastDerivedFullName = "";
let fullNameManuallyEdited = false;
let saveInProgress = false;
let messageTimer;
let autosaveTimer;
let undoTimer;
let undoAction = null;
let visibleOptionalFields = new Set();
let profileCollections = collectionsTools.normalize();
let recordsController = null;

document.addEventListener("DOMContentLoaded", initialize);
form.addEventListener("submit", saveProfile);
form.addEventListener("input", handleProfileInput);
form.addEventListener("change", handleProfileChange);
clearButton.addEventListener("click", clearProfile);
searchInput.addEventListener("input", filterFields);
window.addEventListener("formmate-layout-changed", handleLayoutChange);
window.addEventListener("formmate-profile-collections-change", handleCollectionsChange);
undoButton?.addEventListener("click", runUndo);

async function initialize() {
  const stored = await chrome.storage.local.get([
    PROFILE_KEY,
    layoutTools.STORAGE_KEY,
    collectionsTools.STORAGE_KEY,
    VISIBLE_OPTIONAL_KEY
  ]);
  profileLayout = layoutTools.normalize(stored[layoutTools.STORAGE_KEY]);
  visibleOptionalFields = new Set(
    Array.isArray(stored[VISIBLE_OPTIONAL_KEY]) ? stored[VISIBLE_OPTIONAL_KEY] : []
  );
  renderProfileSections();
  const profile = migrateProfile(stored[PROFILE_KEY] || {});
  profileCollections = collectionsTools.seedFromProfile(
    stored[collectionsTools.STORAGE_KEY],
    profile
  );
  const projectedProfile = collectionsTools.projectToProfile(profileCollections, profile);
  applyProfileValues(projectedProfile);
  initializeConnectedValues(projectedProfile);
  recordsController = recordsUiTools.mount({
    sectionsContainer,
    store: profileCollections
  });
  await chrome.storage.local.set({
    [collectionsTools.STORAGE_KEY]: profileCollections
  });
  globalThis.FormMateProfilePage = Object.freeze({
    mergeImportedRecords(records) {
      return recordsController?.mergeImported(records) || 0;
    }
  });
  applyProgressiveVisibility();
  updateProgress();
  runProfileValidation();
  setAutosaveState("saved", "Saved");
}

function renderProfileSections() {
  sectionsContainer.replaceChildren();
  activeFields = layoutTools.activeSchema(standardSchema, profileLayout);
  const grouped = groupFieldsBySection(activeFields);

  for (const [sectionName, fields] of grouped) {
    const details = document.createElement("details");
    details.open = fields.some((field) => field.custom) ||
      ["Identity", "Contact", "Address", "Online profiles"].includes(sectionName);
    details.dataset.section = sectionName.toLowerCase();
    if (sectionName === "Sensitive information") {
      details.classList.add("sensitive-profile-section");
      details.open = false;
    }

    const summary = document.createElement("summary");
    const title = document.createElement("span");
    const summaryActions = document.createElement("span");
    summaryActions.className = "profile-summary-actions";
    const count = document.createElement("small");
    const addFieldButton = document.createElement("button");
    addFieldButton.type = "button";
    addFieldButton.className = "profile-add-field-button";
    addFieldButton.textContent = "+";
    addFieldButton.title = `Add a detail to ${sectionName}`;
    addFieldButton.setAttribute("aria-label", `Add a detail to ${sectionName}`);
    if (sectionName === "Sensitive information") {
      title.className = "sensitive-section-title";
      title.innerHTML = `${privacyShieldIcon()}<span>${sectionName}</span>`;
    } else {
      title.textContent = sectionName;
    }
    count.className = "profile-section-count";
    count.textContent = "No details yet";

    const quickAddPanel = createQuickAddPanel(sectionName, fields);
    addFieldButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      details.open = true;
      quickAddPanel.hidden = !quickAddPanel.hidden;
      if (!quickAddPanel.hidden) {
        quickAddPanel.refresh?.();
        quickAddPanel.querySelector("input")?.focus();
      }
    });
    summaryActions.append(count, addFieldButton);
    summary.append(title, summaryActions);

    const sectionBody = document.createElement("div");
    sectionBody.className = "profile-section-body";
    profileTools.getGroups(sectionName, fields).forEach((group) => {
      const groupCard = document.createElement("div");
      groupCard.className = "profile-connected-group";

      const groupHeading = document.createElement("div");
      groupHeading.className = "profile-group-heading";
      const heading = document.createElement("h3");
      heading.textContent = group.name;
      groupHeading.append(heading);
      if (group.description) {
        const description = document.createElement("p");
        description.textContent = group.description;
        groupHeading.append(description);
      }

      const grid = document.createElement("div");
      grid.className = "grid";
      appendFieldGroup(grid, group.fields);
      groupCard.append(groupHeading, grid);
      sectionBody.append(groupCard);
    });

    if (sectionName === "Address") {
      sectionBody.append(createAddressPreview());
    }
    if (sectionName === "Sensitive information") {
      const privacyNote = document.createElement("p");
      privacyNote.className = "sensitive-section-note";
      privacyNote.textContent =
        "Optional and private. FormMate never sends these details to AI automatically.";
      sectionBody.prepend(privacyNote);
    }

    details.append(summary, quickAddPanel, sectionBody);
    sectionsContainer.append(details);
  }
}

function groupFieldsBySection(fields) {
  const grouped = new Map();
  fields.forEach((item) => {
    if (!grouped.has(item.section)) grouped.set(item.section, []);
    grouped.get(item.section).push(item);
  });
  return grouped;
}

function appendFieldGroup(grid, fields) {
  fields.forEach((profileField) => {
    if (profileField.key === "fullName") {
      grid.append(createFullNameSummary(profileField));
      return;
    }

    const fieldContainer = document.createElement("div");
    fieldContainer.className = "profile-field";
    fieldContainer.dataset.key = profileField.key;
    fieldContainer.dataset.search = [
      profileField.label,
      profileField.section,
      profileField.subgroup,
      ...profileField.aliases
    ].filter(Boolean).join(" ").toLowerCase();
    fieldContainer.classList.toggle("wide", ["textarea", "url"].includes(profileField.type));

    const label = document.createElement("label");
    const labelText = document.createElement("span");
    labelText.textContent = profileField.label;
    const canonicalDuplicate = profileField.custom
      ? profileTools.findCanonicalDuplicate(profileField, standardSchema)
      : null;
    if (profileField.custom) {
      const badge = document.createElement("em");
      badge.textContent = "Custom";
      badge.className = "custom-field-badge";
      labelText.append(" ", badge);
    } else if (
      profileField.sensitivity !== "normal" &&
      profileField.section !== "Sensitive information"
    ) {
      const badge = document.createElement("em");
      badge.textContent = profileField.sensitivity === "legal" ? "Review every time" : "Sensitive";
      labelText.append(" ", badge);
    }
    if (canonicalDuplicate) {
      const badge = document.createElement("em");
      badge.textContent = `Duplicate of ${canonicalDuplicate.label}`;
      badge.className = "duplicate-field-badge";
      labelText.append(" ", badge);
      fieldContainer.classList.add("profile-field-duplicate");
    }

    const input = createInput(profileField);
    input.id = `profile-field-${profileField.key}`;
    label.htmlFor = input.id;
    label.append(labelText);

    const inputRow = document.createElement("div");
    inputRow.className = "profile-field-input-row";
    const fieldActions = document.createElement("div");
    fieldActions.className = "profile-field-actions";
    if (canonicalDuplicate) {
      const mergeButton = document.createElement("button");
      mergeButton.type = "button";
      mergeButton.className = "profile-field-merge";
      mergeButton.textContent = "Merge";
      mergeButton.title = `Move this value into ${canonicalDuplicate.label} and remove the duplicate`;
      mergeButton.addEventListener("click", () => {
        mergeDuplicateField(profileField, canonicalDuplicate);
      });
      fieldActions.append(mergeButton);
    }
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "profile-field-delete";
    deleteButton.innerHTML = trashIcon();
    deleteButton.title = `Remove ${profileField.label}`;
    deleteButton.setAttribute("aria-label", `Remove ${profileField.label}`);
    deleteButton.addEventListener("click", () => deleteProfileField(profileField));

    fieldActions.append(deleteButton);
    inputRow.append(input, fieldActions);
    fieldContainer.append(label, inputRow);
    const rule = profileTools.getInputRule(profileField);
    const helpMessages = [];
    if (rule.help) helpMessages.push(rule.help);
    if (canonicalDuplicate) {
      helpMessages.push(
        `This custom field represents the existing ${canonicalDuplicate.label} field. Merge it to keep one source of truth.`
      );
    }
    if (helpMessages.length) {
      const help = document.createElement("small");
      help.className = "profile-field-help";
      help.id = `${input.id}-help`;
      help.textContent = helpMessages.join(" ");
      input.setAttribute("aria-describedby", help.id);
      fieldContainer.append(help);
    }
    const validation = document.createElement("small");
    validation.className = "profile-field-validation";
    validation.id = `${input.id}-validation`;
    input.setAttribute(
      "aria-describedby",
      [input.getAttribute("aria-describedby"), validation.id].filter(Boolean).join(" ")
    );
    fieldContainer.append(validation);
    grid.append(fieldContainer);
  });
}

function createFullNameSummary(profileField) {
  const fieldContainer = document.createElement("div");
  fieldContainer.className = "profile-field profile-field-full-name wide";
  fieldContainer.dataset.key = profileField.key;
  fieldContainer.dataset.search = [
    profileField.label,
    profileField.section,
    ...profileField.aliases
  ].filter(Boolean).join(" ").toLowerCase();

  const heading = document.createElement("div");
  heading.className = "full-name-heading";
  const label = document.createElement("span");
  label.className = "full-name-label";
  label.textContent = profileField.label;
  const editButton = iconButton(
    pencilIcon(),
    "Edit full legal name",
    "full-name-edit"
  );
  heading.append(label, editButton);

  const summary = document.createElement("div");
  summary.className = "full-name-value";
  summary.id = "full-name-value";
  summary.textContent = "Add your name above";

  const editor = document.createElement("div");
  editor.className = "full-name-editor";
  editor.hidden = true;
  const input = createInput(profileField);
  input.id = `profile-field-${profileField.key}`;
  input.hidden = true;
  input.setAttribute("aria-label", profileField.label);
  const validation = document.createElement("small");
  validation.className = "profile-field-validation";
  validation.id = `${input.id}-validation`;
  input.setAttribute("aria-describedby", validation.id);

  const actions = document.createElement("div");
  actions.className = "full-name-editor-actions";
  const doneButton = document.createElement("button");
  doneButton.type = "button";
  doneButton.className = "full-name-done";
  doneButton.textContent = "Done";
  const resetButton = document.createElement("button");
  resetButton.type = "button";
  resetButton.className = "full-name-reset";
  resetButton.textContent = "Reset to name parts";
  resetButton.hidden = true;

  editButton.addEventListener("click", () => {
    summary.hidden = true;
    editButton.hidden = true;
    editor.hidden = false;
    input.hidden = false;
    input.focus();
    input.select();
  });
  doneButton.addEventListener("click", () => closeFullNameEditor());
  resetButton.addEventListener("click", () => {
    syncDerivedFullName(true);
    closeFullNameEditor();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      input.value = input.dataset.openedValue || input.value;
      closeFullNameEditor();
    }
    if (event.key === "Enter") {
      event.preventDefault();
      closeFullNameEditor();
    }
  });
  editButton.addEventListener("click", () => {
    input.dataset.openedValue = input.value;
  });

  actions.append(doneButton, resetButton);
  editor.append(input, actions);
  fieldContainer.append(heading, summary, editor, validation);
  return fieldContainer;
}

function closeFullNameEditor() {
  const input = form.elements.namedItem("fullName");
  const editor = document.querySelector(".full-name-editor");
  const summary = document.querySelector("#full-name-value");
  const editButton = document.querySelector(".full-name-edit");
  if (!input || !editor || !summary || !editButton) return;
  if (!input.value.trim()) syncDerivedFullName(true);
  const derived = profileTools.deriveFullName(captureCurrentValues());
  fullNameManuallyEdited = Boolean(
    input.value.trim() && input.value.trim() !== derived
  );
  lastDerivedFullName = derived;
  input.hidden = true;
  editor.hidden = true;
  summary.hidden = false;
  editButton.hidden = false;
  updateConnectedPreviews();
  runProfileValidation();
  updateProgress();
  editButton.focus();
}

function iconButton(icon, label, className) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `profile-icon-button ${className}`;
  button.innerHTML = icon;
  button.title = label;
  button.setAttribute("aria-label", label);
  return button;
}

function trashIcon() {
  return `
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
      <path d="M9 3h6l1 2h4v2H4V5h4l1-2Zm-2 6h10l-.7 11H7.7L7 9Zm3 2v7m4-7v7"
        fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"
        stroke-linejoin="round"/>
    </svg>`;
}

function privacyShieldIcon() {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17">
    <path d="M12 3 5.5 5.7v5.4c0 4.3 2.6 7.6 6.5 9.9 3.9-2.3 6.5-5.6 6.5-9.9V5.7L12 3Z"
      fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>
  </svg>`;
}

function pencilIcon() {
  return `
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
      <path d="m4 16-.8 4 4-.8L18.4 8 16 5.6 4 16Zm10.6-8.6L17 5l2 2-2.4 2.4"
        fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"
        stroke-linejoin="round"/>
    </svg>`;
}

function createInput(profileField) {
  const rule = profileTools.getInputRule(profileField);
  if (profileField.type === "textarea") {
    const textarea = document.createElement("textarea");
    textarea.name = profileField.key;
    textarea.rows = 3;
    applyInputRule(textarea, rule, profileField);
    return textarea;
  }

  if (profileField.type === "boolean") {
    const select = document.createElement("select");
    select.name = profileField.key;
    [
      ["", "Not answered"],
      ["true", "Yes"],
      ["false", "No"]
    ].forEach(([value, label]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      select.append(option);
    });
    applyInputRule(select, rule, profileField);
    return select;
  }

  const input = document.createElement("input");
  input.name = profileField.key;
  const inputType = rule.inputType || profileField.type;
  input.type = ["email", "tel", "url", "date", "number"].includes(inputType)
    ? inputType
    : "text";
  if (profileField.autocomplete[0]) input.autocomplete = profileField.autocomplete[0];
  applyInputRule(input, rule, profileField);
  return input;
}

function applyInputRule(input, rule, profileField) {
  const attributes = {
    min: rule.min ?? profileField.min,
    max: rule.max ?? profileField.max,
    step: rule.step ?? profileField.step,
    maxLength: rule.maxLength,
    pattern: rule.pattern,
    placeholder: rule.placeholder,
    inputMode: rule.inputMode
  };
  Object.entries(attributes).forEach(([name, value]) => {
    if (value === undefined || value === null || value === "") return;
    if (name === "maxLength") input.maxLength = Number(value);
    else input.setAttribute(name.toLowerCase(), String(value));
  });
  if (rule.transform) input.dataset.transform = rule.transform;

  if (rule.dateRole === "birth" && input.type === "date") {
    input.min = dateYearsAgo(120);
    input.max = dateYearsAgo(14);
  }
  if (rule.dateRole === "past-or-today" && input.type === "date") {
    input.max = profileTools.toDateInputValue(new Date());
  }
}

function dateYearsAgo(years) {
  const date = new Date();
  date.setUTCFullYear(date.getUTCFullYear() - years);
  return profileTools.toDateInputValue(date);
}

function createAddressPreview() {
  const preview = document.createElement("div");
  preview.className = "connected-preview";
  preview.id = "address-preview";
  const heading = document.createElement("strong");
  heading.textContent = "Mailing address";
  const value = document.createElement("span");
  value.textContent = "Add address details to preview your mailing address.";
  preview.append(heading, value);
  return preview;
}

function createQuickAddPanel(sectionName, currentFields) {
  const panel = document.createElement("div");
  panel.className = "profile-quick-add";
  panel.hidden = true;

  const heading = document.createElement("strong");
  heading.textContent = "Add a saved detail";
  const hint = document.createElement("p");
  hint.textContent = "Choose an existing profile detail, or create your own below.";
  const optionSearch = document.createElement("input");
  optionSearch.type = "search";
  optionSearch.placeholder = "Search available details";
  optionSearch.setAttribute("aria-label", `Search details in ${sectionName}`);
  const standardOptions = document.createElement("div");
  standardOptions.className = "profile-standard-options";

  function refreshStandardOptions() {
    const query = optionSearch.value.trim().toLowerCase();
    const available = currentFields.filter((field) => {
      if (field.custom || COMMON_FIELDS.has(field.key) || visibleOptionalFields.has(field.key)) {
        return false;
      }
      const managedType = collectionsTools.managedTypeForKey(field.key);
      if (managedType && collectionsTools.hasRecords(profileCollections, managedType)) return false;
      const input = form.elements.namedItem(field.key);
      if (input && String(input.value || "").trim()) return false;
      return !query || [
        field.label,
        field.subgroup,
        ...(field.aliases || [])
      ].filter(Boolean).join(" ").toLowerCase().includes(query);
    });
    standardOptions.replaceChildren();
    if (!available.length) {
      const empty = document.createElement("span");
      empty.className = "profile-standard-options-empty";
      empty.textContent = query ? "No matching details." : "All common details are already visible.";
      standardOptions.append(empty);
      return;
    }
    available.forEach((field) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "profile-standard-option";
      button.textContent = field.label;
      button.addEventListener("click", async () => {
        visibleOptionalFields.add(field.key);
        await chrome.storage.local.set({
          [VISIBLE_OPTIONAL_KEY]: [...visibleOptionalFields]
        });
        panel.hidden = true;
        applyProgressiveVisibility();
        focusProfileField(field.key);
      });
      standardOptions.append(button);
    });
  }
  optionSearch.addEventListener("input", refreshStandardOptions);
  panel.refresh = refreshStandardOptions;

  const customDivider = document.createElement("div");
  customDivider.className = "profile-quick-add-divider";
  customDivider.textContent = "Create a custom detail";

  const labelInput = document.createElement("input");
  labelInput.type = "text";
  labelInput.placeholder = `New field in ${sectionName}`;
  labelInput.setAttribute("aria-label", `New field name for ${sectionName}`);

  const typeSelect = document.createElement("select");
  typeSelect.setAttribute("aria-label", `New field type for ${sectionName}`);
  [
    ["text", "Short text"],
    ["textarea", "Long text"],
    ["number", "Number"],
    ["date", "Date"],
    ["boolean", "Yes / No"],
    ["email", "Email"],
    ["tel", "Phone"],
    ["url", "Website / URL"]
  ].forEach(([value, label]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    typeSelect.append(option);
  });

  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.className = "primary";
  addButton.textContent = "Add";
  addButton.addEventListener("click", async () => {
    const label = layoutTools.cleanName(labelInput.value);
    if (!label) {
      showMessage("Enter a name for the new field.", true);
      labelInput.focus();
      return;
    }
    const canonicalDuplicate = profileTools.findCanonicalDuplicate(
      { label, section: sectionName },
      standardSchema
    );
    if (canonicalDuplicate) {
      showMessage(
        `“${label}” is already covered by ${canonicalDuplicate.label}. Use that existing field so your data is not duplicated.`,
        true
      );
      focusProfileField(canonicalDuplicate.key);
      return;
    }
    const duplicate = currentFields.some(
      (field) => profileTools.normalizeText(field.label) === profileTools.normalizeText(label)
    );
    if (duplicate) {
      showMessage(`“${label}” already exists in ${sectionName}.`, true);
      labelInput.focus();
      return;
    }

    const nextLayout = layoutTools.normalize(profileLayout);
    let section = nextLayout.sections.find(
      (item) => item.name.toLowerCase() === sectionName.toLowerCase()
    );
    if (!section) {
      section = {
        id: layoutTools.createId("section"),
        name: sectionName,
        fields: [],
        groups: []
      };
      nextLayout.sections.push(section);
    }

    const id = layoutTools.createId("field");
    section.fields.push({
      id,
      key: layoutTools.fieldKey(id),
      label,
      type: typeSelect.value
    });
    await persistProfileLayout(nextLayout, [], `Added “${label}” to ${sectionName}.`);
  });

  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.className = "secondary";
  cancelButton.textContent = "Cancel";
  cancelButton.addEventListener("click", () => {
    panel.hidden = true;
    labelInput.value = "";
  });

  labelInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addButton.click();
    }
    if (event.key === "Escape") cancelButton.click();
  });

  panel.append(
    heading,
    hint,
    optionSearch,
    standardOptions,
    customDivider,
    labelInput,
    typeSelect,
    addButton,
    cancelButton
  );
  return panel;
}

async function deleteProfileField(profileField) {
  const previousLayout = layoutTools.normalize(profileLayout);
  const previousProfile = captureCurrentValues();
  const savedValue = String(previousProfile[profileField.key] || "").trim();
  const restoreNote = profileField.custom
    ? ""
    : " You can restore the empty standard field from Customize fields.";
  const confirmed = !savedValue || window.confirm(
    `Delete “${profileField.label}” and its saved value?${restoreNote}`
  );
  if (!confirmed) return;

  const nextLayout = layoutTools.normalize(profileLayout);
  if (profileField.custom) {
    removeCustomField(nextLayout, profileField);
  } else {
    nextLayout.hiddenStandardFields.push(profileField.key);
  }
  await persistProfileLayout(
    nextLayout,
    [profileField.key],
    `Deleted “${profileField.label}” from your profile.`
  );
  showUndo(`Removed “${profileField.label}”.`, async () => {
    await chrome.storage.local.set({
      [PROFILE_KEY]: previousProfile,
      [layoutTools.STORAGE_KEY]: previousLayout
    });
    window.dispatchEvent(new CustomEvent("formmate-layout-changed", {
      detail: { layout: previousLayout, removedKeys: [] }
    }));
  });
}

function removeCustomField(layout, profileField) {
  const section = layout.sections.find(
    (item) => item.id === profileField.customSectionId
  );
  if (!section) return;

  if (profileField.customGroupId) {
    const group = section.groups.find(
      (item) => item.id === profileField.customGroupId
    );
    if (group) {
      group.fields = group.fields.filter(
        (field) => field.id !== profileField.customFieldId
      );
    }
    return;
  }
  section.fields = section.fields.filter(
    (field) => field.id !== profileField.customFieldId
  );
}

async function mergeDuplicateField(profileField, canonicalDuplicate) {
  const draft = captureCurrentValues();
  const duplicateValue = String(draft[profileField.key] || "").trim();
  const canonicalValue = String(draft[canonicalDuplicate.key] || "").trim();
  let mergedValue = canonicalValue || duplicateValue;

  if (duplicateValue && canonicalValue && duplicateValue !== canonicalValue) {
    const confirmed = window.confirm(
      `${canonicalDuplicate.label} already contains “${canonicalValue}”. Replace it with “${duplicateValue}” from the duplicate field?`
    );
    if (!confirmed) {
      showMessage("Merge cancelled. Compare the two values before removing either field.", true);
      return;
    }
    mergedValue = duplicateValue;
  }

  const nextLayout = layoutTools.normalize(profileLayout);
  removeCustomField(nextLayout, profileField);
  nextLayout.hiddenStandardFields = nextLayout.hiddenStandardFields
    .filter((key) => key !== canonicalDuplicate.key);

  const stored = await chrome.storage.local.get(PROFILE_KEY);
  const nextProfile = migrateProfile(stored[PROFILE_KEY] || {});
  delete nextProfile[profileField.key];
  if (mergedValue) nextProfile[canonicalDuplicate.key] = mergedValue;
  await chrome.storage.local.set({ [PROFILE_KEY]: nextProfile });

  const canonicalInput = form.elements.namedItem(canonicalDuplicate.key);
  if (canonicalInput) canonicalInput.value = mergedValue;
  await persistProfileLayout(
    nextLayout,
    [profileField.key],
    `Merged “${profileField.label}” into ${canonicalDuplicate.label}.`
  );
}

function focusProfileField(key) {
  const field = form.elements.namedItem(key);
  if (!field) {
    showMessage("That standard field is hidden. Restore it from Customize fields.", true);
    return;
  }
  const details = field.closest("details");
  if (details) details.open = true;
  field.scrollIntoView({ behavior: "smooth", block: "center" });
  field.focus({ preventScroll: true });
}

async function persistProfileLayout(nextLayout, removedKeys, message) {
  const normalized = layoutTools.normalize(nextLayout);
  await chrome.storage.local.set({
    [layoutTools.STORAGE_KEY]: normalized
  });
  window.dispatchEvent(new CustomEvent("formmate-layout-changed", {
    detail: {
      layout: normalized,
      removedKeys
    }
  }));
  showMessage(message);
}

async function handleLayoutChange(event) {
  const draft = captureCurrentValues();
  const removedKeys = new Set(event.detail?.removedKeys || []);
  removedKeys.forEach((key) => delete draft[key]);
  profileLayout = layoutTools.normalize(event.detail?.layout);

  const stored = await chrome.storage.local.get(PROFILE_KEY);
  const storedProfile = migrateProfile(stored[PROFILE_KEY] || {});
  removedKeys.forEach((key) => delete storedProfile[key]);
  if (removedKeys.size) await chrome.storage.local.set({ [PROFILE_KEY]: storedProfile });

  renderProfileSections();
  recordsController?.setStore(profileCollections);
  applyProfileValues({ ...storedProfile, ...draft });
  initializeConnectedValues({ ...storedProfile, ...draft });
  applyProgressiveVisibility();
  updateProgress();
  runProfileValidation();
}

function captureCurrentValues() {
  const values = {};
  activeFields.forEach((field) => {
    const input = form.elements.namedItem(field.key);
    if (input) values[field.key] = input.value;
  });
  return values;
}

function applyProfileValues(profile) {
  for (const [key, value] of Object.entries(profile)) {
    const input = form.elements.namedItem(key);
    if (input) input.value = String(value);
  }
}

function initializeConnectedValues(profile = {}) {
  const derived = profileTools.deriveFullName(profile);
  const fullNameInput = form.elements.namedItem("fullName");
  const savedFullName = String(profile.fullName || "").trim();
  lastDerivedFullName = derived;
  fullNameManuallyEdited = Boolean(savedFullName && savedFullName !== derived);
  if (fullNameInput && !savedFullName && derived) {
    fullNameInput.value = derived;
    fullNameManuallyEdited = false;
  }
  updateConnectedPreviews();
}

function handleProfileInput(event) {
  const input = event.target;
  if (!input?.name) return;

  if (input.dataset.transform) {
    const transformed = profileTools.applyTransform(input.name, input.value);
    if (transformed !== input.value) input.value = transformed;
  }

  if (input.name === "fullName") {
    const derived = profileTools.deriveFullName(captureCurrentValues());
    fullNameManuallyEdited = Boolean(input.value.trim() && input.value.trim() !== derived);
    lastDerivedFullName = derived;
  } else if (["firstName", "middleName", "lastName", "honorificSuffix"].includes(input.name)) {
    syncDerivedFullName();
  }

  updateConnectedPreviews();
  runProfileValidation();
  updateProgress();
  scheduleAutosave();
}

function handleProfileChange(event) {
  const input = event.target;
  if (!input?.name) return;
  if (input.dataset.transform) {
    input.value = profileTools.applyTransform(input.name, input.value);
  }
  updateConnectedPreviews();
  runProfileValidation();
  scheduleAutosave();
}

function syncDerivedFullName(force = false) {
  const fullNameInput = form.elements.namedItem("fullName");
  if (!fullNameInput) return;
  const values = captureCurrentValues();
  const derived = profileTools.deriveFullName(values);
  const current = fullNameInput.value.trim();
  const canUpdate = force ||
    !fullNameManuallyEdited ||
    !current ||
    current === derived ||
    current === lastDerivedFullName;

  lastDerivedFullName = derived;
  if (!canUpdate) return;
  fullNameInput.value = derived;
  fullNameManuallyEdited = false;
  updateConnectedPreviews();
  runProfileValidation();
  updateProgress();
  if (force) showMessage("Full legal name rebuilt from the connected name fields.");
}

function updateConnectedPreviews() {
  const fullNameInput = form.elements.namedItem("fullName");
  const fullNameValue = document.querySelector("#full-name-value");
  const resetButton = document.querySelector(".full-name-reset");
  if (fullNameInput && fullNameValue) {
    const value = fullNameInput.value.trim();
    fullNameValue.textContent = value || "Add your name above";
    fullNameValue.classList.toggle("empty", !value);
  }
  if (resetButton) resetButton.hidden = !fullNameManuallyEdited;

  const addressPreview = document.querySelector("#address-preview span");
  if (addressPreview) {
    const address = profileTools.formatAddress(captureCurrentValues());
    addressPreview.textContent = address ||
      "Add address details to preview your mailing address.";
    addressPreview.classList.toggle("empty", !address);
  }
}

function runProfileValidation() {
  const values = captureCurrentValues();
  const results = profileTools.validateProfile(values, activeFields);
  const byKey = new Map();

  activeFields.forEach((field) => {
    const input = form.elements.namedItem(field.key);
    const container = input?.closest(".profile-field");
    const validation = container?.querySelector(".profile-field-validation");
    if (!input || !container || !validation) return;
    input.setCustomValidity("");
    input.removeAttribute("aria-invalid");
    container.classList.remove("has-error", "has-warning");
    validation.textContent = "";
    validation.classList.remove("error", "warning");
  });

  results.forEach((result) => {
    if (!byKey.has(result.key)) byKey.set(result.key, []);
    byKey.get(result.key).push(result);
  });

  byKey.forEach((fieldResults, key) => {
    const input = form.elements.namedItem(key);
    const container = input?.closest(".profile-field");
    const validation = container?.querySelector(".profile-field-validation");
    if (!input || !container || !validation) return;
    const errors = fieldResults.filter((item) => item.severity === "error");
    const warnings = fieldResults.filter((item) => item.severity === "warning");
    const visible = [...errors, ...warnings];
    validation.textContent = visible.map((item) => item.message).join(" ");
    if (errors.length) {
      input.setCustomValidity(errors[0].message);
      input.setAttribute("aria-invalid", "true");
      container.classList.add("has-error");
      validation.classList.add("error");
    } else if (warnings.length) {
      container.classList.add("has-warning");
      validation.classList.add("warning");
    }
  });
  return results;
}

function migrateProfile(profile) {
  const migrated = { ...profile };
  if (migrated.address && !migrated.addressLine1) migrated.addressLine1 = migrated.address;
  if (migrated.jobTitle && !migrated.currentJobTitle) migrated.currentJobTitle = migrated.jobTitle;
  delete migrated.address;
  delete migrated.jobTitle;
  return migrated;
}

async function saveProfile(event, silent = false) {
  event?.preventDefault?.();
  if (saveInProgress) return;
  saveInProgress = true;
  setSaveBusy(true);
  setAutosaveState("saving", "Saving…");

  try {
    syncDerivedFullName();
    const validationResults = runProfileValidation();
    const errors = validationResults.filter((result) => result.severity === "error");
    const firstInvalid = findFirstInvalidInput();

    if (firstInvalid) {
      const matchedError = errors.find((result) => result.key === firstInvalid.name);
      const problem = matchedError?.message || nativeValidityMessage(firstInvalid);
      revealInvalidField(firstInvalid, problem);
      if (!silent) showMessage(`Profile not saved: ${problem}`, true, 0);
      setAutosaveState("attention", "Needs attention");
      window.requestAnimationFrame(() => firstInvalid.reportValidity?.());
      if (!silent) return;
    }

    const rawProfile = Object.fromEntries(new FormData(form).entries());
    let profile = {};

    activeFields.forEach((profileField) => {
      const value = rawProfile[profileField.key];
      if (value === "" || value === undefined) return;
      profile[profileField.key] = profileField.type === "boolean"
        ? value === "true"
        : String(value).trim();
    });

    profileCollections = recordsController?.getStore() || profileCollections;
    profile = collectionsTools.projectToProfile(profileCollections, profile);
    await chrome.storage.local.set({
      [PROFILE_KEY]: profile,
      [collectionsTools.STORAGE_KEY]: profileCollections
    });
    updateProgress();
    const warnings = validationResults.filter((result) => result.severity === "warning");
    const savedAt = new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit"
    }).format(new Date());
    setAutosaveState(
      warnings.length ? "attention" : "saved",
      warnings.length ? `Saved · ${warnings.length} item${warnings.length === 1 ? "" : "s"} to review` : `Saved at ${savedAt}`
    );
    if (!silent) {
      showMessage(
        warnings.length
          ? `Profile saved at ${savedAt}. ${warnings.length} item(s) remain for review.`
          : `Profile saved successfully at ${savedAt}.`,
        false,
        8000
      );
    }
  } catch (error) {
    console.error("FormMate profile save failed", error);
    const contextWasReloaded = /extension context|context invalidated/i.test(
      String(error?.message || error)
    );
    showMessage(
      contextWasReloaded
        ? "This profile tab belongs to the previous extension version. Close this tab, click FormMate AI again, open Edit my profile, and then Save."
        : `Profile could not be saved: ${error?.message || "unknown browser storage error"}.`,
      true,
      0
    );
    setAutosaveState("error", "Couldn’t save");
  } finally {
    saveInProgress = false;
    setSaveBusy(false);
  }
}

function findFirstInvalidInput() {
  return activeFields
    .map((field) => form.elements.namedItem(field.key))
    .find((input) =>
      input &&
      typeof input.checkValidity === "function" &&
      !input.checkValidity()
    ) || null;
}

function revealInvalidField(input, problem) {
  if (searchInput.value) {
    searchInput.value = "";
    filterFields();
  }
  const details = input.closest("details");
  const group = input.closest(".profile-connected-group");
  const container = input.closest(".profile-field");
  if (details) {
    details.hidden = false;
    details.open = true;
  }
  if (group) group.hidden = false;
  if (container) {
    container.hidden = false;
    container.classList.add("has-error");
    const validation = container.querySelector(".profile-field-validation");
    if (validation && !validation.textContent) {
      validation.textContent = problem;
      validation.classList.add("error");
    }
  }
  if (input.name === "fullName" && input.hidden) {
    container?.querySelector(".full-name-edit")?.click();
  }
  input.setAttribute("aria-invalid", "true");
  input.scrollIntoView({ behavior: "smooth", block: "center" });
  input.focus({ preventScroll: true });
}

function nativeValidityMessage(input) {
  const field = activeFields.find((item) => item.key === input.name);
  const label = field?.label || "This field";
  if (input.validity?.stepMismatch) {
    if (input.name === "yearsExperience") {
      return "Total years of experience accepts one decimal place, for example 2.7.";
    }
    if (input.name === "travelPercentage") {
      return "Maximum travel percentage must be a whole number from 0 to 100.";
    }
    if (["currentSalary", "desiredSalary"].includes(input.name)) {
      return `${label} can contain no more than two decimal places.`;
    }
  }
  if (input.validity?.rangeUnderflow) {
    return `${label} cannot be less than ${input.min}.`;
  }
  if (input.validity?.rangeOverflow) {
    return `${label} cannot be greater than ${input.max}.`;
  }
  if (input.validity?.typeMismatch) {
    return `${label} has an invalid format.`;
  }
  if (input.validity?.patternMismatch) {
    return `${label} has an invalid format.`;
  }
  return input.validationMessage || `Please correct ${label}.`;
}

function setSaveBusy(isBusy) {
  if (!profileSaveButton) return;
  profileSaveButton.disabled = isBusy;
  profileSaveButton.textContent = isBusy ? "Saving…" : "Save profile";
  profileSaveButton.setAttribute("aria-busy", String(isBusy));
}

function scheduleAutosave() {
  window.clearTimeout(autosaveTimer);
  setAutosaveState("pending", "Changes pending");
  autosaveTimer = window.setTimeout(() => saveProfile(null, true), 700);
}

function setAutosaveState(state, text) {
  if (!autosaveStatus) return;
  autosaveStatus.dataset.state = state;
  const dot = autosaveStatus.querySelector(".autosave-dot");
  autosaveStatus.replaceChildren();
  if (dot) autosaveStatus.append(dot);
  autosaveStatus.append(document.createTextNode(text));
}

function showUndo(message, action) {
  window.clearTimeout(undoTimer);
  undoAction = action;
  if (!undoToast) return;
  undoMessage.textContent = message;
  undoToast.hidden = false;
  undoTimer = window.setTimeout(() => {
    undoToast.hidden = true;
    undoAction = null;
  }, 7000);
}

async function runUndo() {
  if (!undoAction) return;
  const action = undoAction;
  undoAction = null;
  window.clearTimeout(undoTimer);
  undoToast.hidden = true;
  await action();
  showMessage("Restored.");
}

function handleCollectionsChange(event) {
  const detail = event.detail || {};
  profileCollections = collectionsTools.normalize(detail.store);
  const profile = captureCurrentValues();
  Object.values(collectionsTools.MANAGED_KEYS).flat().forEach((key) => {
    const input = form.elements.namedItem(key);
    if (input) input.value = "";
    delete profile[key];
  });
  applyProfileValues(collectionsTools.projectToProfile(profileCollections, profile));
  applyProgressiveVisibility();
  updateProgress();
  scheduleAutosave();
  if (detail.action === "remove" && detail.previousStore) {
    const previousStore = collectionsTools.normalize(detail.previousStore);
    showUndo(`Removed “${detail.label || "record"}”.`, async () => {
      profileCollections = previousStore;
      recordsController?.setStore(previousStore);
      scheduleAutosave();
    });
  }
}

async function clearProfile() {
  const confirmed = window.confirm(
    "Clear every saved profile value and imported résumé knowledge? Your custom field structure will remain."
  );
  if (!confirmed) return;

  await chrome.storage.local.remove([
    PROFILE_KEY,
    collectionsTools.STORAGE_KEY,
    knowledgeStoreTools?.STORAGE_KEY || "formMateKnowledgeStore"
  ]);
  profileCollections = collectionsTools.normalize();
  recordsController?.setStore(profileCollections);
  form.reset();
  lastDerivedFullName = "";
  fullNameManuallyEdited = false;
  updateConnectedPreviews();
  runProfileValidation();
  applyProgressiveVisibility();
  updateProgress();
  showMessage("Profile values and imported résumé knowledge cleared. Custom fields were kept.");
}

function filterFields() {
  applyProgressiveVisibility();
}

function applyProgressiveVisibility() {
  const query = searchInput.value.toLowerCase().trim();

  sectionsContainer.querySelectorAll(":scope > details").forEach((details) => {
    let visibleCount = 0;
    details.querySelectorAll(".profile-field").forEach((field) => {
      const key = field.dataset.key;
      const input = key ? form.elements.namedItem(key) : null;
      const hasValue = Boolean(String(input?.value || "").trim());
      const descriptor = activeFields.find((item) => item.key === key);
      const managedType = collectionsTools.managedTypeForKey(key);
      const managedByRecords = managedType &&
        collectionsTools.hasRecords(profileCollections, managedType);
      const normallyVisible = Boolean(
        descriptor?.custom ||
        COMMON_FIELDS.has(key) ||
        visibleOptionalFields.has(key) ||
        hasValue
      ) && !managedByRecords;
      const matches = !query || field.dataset.search.includes(query);
      const visible = query ? matches && !managedByRecords : normallyVisible;
      field.hidden = !visible;
      if (visible) visibleCount += 1;
    });
    details.querySelectorAll(".profile-connected-group").forEach((group) => {
      group.hidden = !group.querySelector(".profile-field:not([hidden])");
    });
    const addressPreview = details.querySelector(".connected-preview");
    if (addressPreview) addressPreview.hidden = Boolean(query);
    const recordCollection = details.querySelector(".record-collection");
    const recordMatches = Boolean(recordCollection) && (
      !query ||
      details.dataset.section.includes(query) ||
      recordCollection.textContent.toLowerCase().includes(query)
    );
    if (recordCollection) recordCollection.hidden = !recordMatches;
    details.hidden = Boolean(query) && visibleCount === 0 && !recordMatches;
    if (query && (visibleCount || recordMatches)) details.open = true;
  });
}

function updateProgress() {
  const eligibleFields = activeFields.filter((profileField) => {
    const input = form.elements.namedItem(profileField.key);
    const hasValue = input && String(input.value).trim();
    const managedType = collectionsTools.managedTypeForKey(profileField.key);
    const managedByRecords = managedType &&
      collectionsTools.hasRecords(profileCollections, managedType);
    return !managedByRecords && (
      profileField.custom ||
      COMMON_FIELDS.has(profileField.key) ||
      visibleOptionalFields.has(profileField.key) ||
      hasValue
    );
  });
  const populatedFields = eligibleFields.filter((profileField) => {
    const input = form.elements.namedItem(profileField.key);
    return input && String(input.value).trim();
  }).length;
  const recordCount = Object.values(profileCollections)
    .filter(Array.isArray)
    .reduce((total, records) => total + records.length, 0);
  const populated = populatedFields + recordCount;
  const denominator = eligibleFields.length + recordCount;
  const percentage = denominator
    ? Math.round((populated / denominator) * 100)
    : 0;
  countLabel.textContent = populated
    ? `${populated} detail${populated === 1 ? "" : "s"} added`
    : "No details added";
  if (progressBar) progressBar.style.width = `${percentage}%`;
  updateSectionCounts();
}

function updateSectionCounts() {
  sectionsContainer.querySelectorAll("details[data-section]").forEach((details) => {
    const populated = [...details.querySelectorAll(".profile-field[data-key]")]
      .filter((field) => {
        const input = form.elements.namedItem(field.dataset.key);
        return input && String(input.value).trim();
      }).length;
    const count = details.querySelector(".profile-section-count");
    if (!count) return;
    const records = Number(details.dataset.recordCount || 0);
    const total = populated + records;
    count.textContent = total
      ? `${total} detail${total === 1 ? "" : "s"} added`
      : "No details yet";
  });
}

function showMessage(text, isError = false, duration = isError ? 6000 : 2500) {
  window.clearTimeout(messageTimer);
  saveMessage.textContent = text;
  saveMessage.classList.toggle("error", isError);
  saveMessage.classList.toggle("success", Boolean(text) && !isError);
  if (!duration) return;
  messageTimer = window.setTimeout(() => {
    saveMessage.textContent = "";
    saveMessage.classList.remove("error", "success");
  }, duration);
}
