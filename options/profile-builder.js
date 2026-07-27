const profileLayoutTools = globalThis.FormMateProfileLayout;
const profileIntelligenceTools = globalThis.FormMateProfileIntelligence;
const standardProfileSchema = globalThis.FormMateFieldSchema;
const customizeButton = document.querySelector("#customize-profile-button");
const builderPanel = document.querySelector("#profile-builder-panel");
const closeBuilderButton = document.querySelector("#close-profile-builder");
const newSectionName = document.querySelector("#new-section-name");
const addSectionButton = document.querySelector("#add-profile-section");
const standardFieldSelect = document.querySelector("#standard-field-select");
const hideStandardFieldButton = document.querySelector("#hide-standard-field");
const hiddenStandardFieldsContainer = document.querySelector("#hidden-standard-fields");
const customProfileTree = document.querySelector("#custom-profile-tree");
const builderMessage = document.querySelector("#profile-builder-message");

let editableLayout = profileLayoutTools.normalize();

document.addEventListener("DOMContentLoaded", initializeProfileBuilder);
window.addEventListener("formmate-layout-changed", syncProfileBuilderLayout);
customizeButton.addEventListener("click", openBuilder);
closeBuilderButton.addEventListener("click", closeBuilder);
addSectionButton.addEventListener("click", addSection);
hideStandardFieldButton.addEventListener("click", hideStandardField);
newSectionName.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    addSection();
  }
});

async function initializeProfileBuilder() {
  const stored = await chrome.storage.local.get(profileLayoutTools.STORAGE_KEY);
  editableLayout = profileLayoutTools.normalize(stored[profileLayoutTools.STORAGE_KEY]);
  renderBuilder();
}

function syncProfileBuilderLayout(event) {
  if (!event.detail?.layout) return;
  editableLayout = profileLayoutTools.normalize(event.detail.layout);
  renderBuilder();
}

function openBuilder() {
  builderPanel.hidden = false;
  builderPanel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function closeBuilder() {
  builderPanel.hidden = true;
}

async function addSection() {
  const name = profileLayoutTools.cleanName(newSectionName.value);
  if (!name) {
    showBuilderMessage("Enter a section header name first.", true);
    return;
  }
  if (editableLayout.sections.some(
    (section) => profileIntelligenceTools.normalizeText(section.name) ===
      profileIntelligenceTools.normalizeText(name)
  )) {
    showBuilderMessage(`A section named “${name}” already exists.`, true);
    return;
  }

  editableLayout.sections.push({
    id: profileLayoutTools.createId("section"),
    name,
    fields: [],
    groups: []
  });
  newSectionName.value = "";
  await saveLayout([], `Added section “${name}”.`);
}

async function hideStandardField() {
  const key = standardFieldSelect.value;
  const field = standardProfileSchema.find((item) => item.key === key);
  if (!field) return;
  const confirmed = window.confirm(
    `Hide “${field.label}” and remove its saved value? You can restore the empty field later.`
  );
  if (!confirmed) return;

  editableLayout.hiddenStandardFields.push(key);
  await saveLayout([key], `Hidden standard field “${field.label}”.`);
}

function renderBuilder() {
  renderStandardFieldManager();
  customProfileTree.replaceChildren();

  if (!editableLayout.sections.length) {
    const empty = document.createElement("p");
    empty.className = "builder-empty";
    empty.textContent = "No custom sections yet. Add a section such as Family members.";
    customProfileTree.append(empty);
    return;
  }

  editableLayout.sections.forEach((section) => {
    customProfileTree.append(createSectionCard(section));
  });
}

function renderStandardFieldManager() {
  const hidden = new Set(editableLayout.hiddenStandardFields);
  const visibleFields = standardProfileSchema.filter((field) => !hidden.has(field.key));
  standardFieldSelect.replaceChildren();

  if (!visibleFields.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "All standard fields are hidden";
    standardFieldSelect.append(option);
    hideStandardFieldButton.disabled = true;
  } else {
    visibleFields.forEach((field) => {
      const option = document.createElement("option");
      option.value = field.key;
      option.textContent = `${field.section} → ${field.label}`;
      standardFieldSelect.append(option);
    });
    hideStandardFieldButton.disabled = false;
  }

  hiddenStandardFieldsContainer.replaceChildren();
  editableLayout.hiddenStandardFields.forEach((key) => {
    const field = standardProfileSchema.find((item) => item.key === key);
    if (!field) return;
    const row = document.createElement("div");
    row.className = "hidden-field-row";
    const text = document.createElement("span");
    text.textContent = `${field.section} → ${field.label}`;
    const restore = document.createElement("button");
    restore.type = "button";
    restore.className = "secondary compact";
    restore.textContent = "Restore";
    restore.addEventListener("click", async () => {
      editableLayout.hiddenStandardFields = editableLayout.hiddenStandardFields
        .filter((hiddenKey) => hiddenKey !== key);
      await saveLayout([], `Restored “${field.label}”.`);
    });
    row.append(text, restore);
    hiddenStandardFieldsContainer.append(row);
  });
}

function createSectionCard(section) {
  const card = document.createElement("article");
  card.className = "builder-section-card";

  const heading = document.createElement("div");
  heading.className = "builder-item-heading";
  const nameInput = createNameInput(section.name, "Section header");
  nameInput.addEventListener("change", async () => {
    const nextName = profileLayoutTools.cleanName(nameInput.value, section.name);
    const duplicate = editableLayout.sections.some((item) =>
      item.id !== section.id &&
      profileIntelligenceTools.normalizeText(item.name) ===
        profileIntelligenceTools.normalizeText(nextName)
    );
    if (duplicate) {
      nameInput.value = section.name;
      showBuilderMessage(`A section named “${nextName}” already exists.`, true);
      return;
    }
    section.name = nextName;
    await saveLayout([], "Section name updated.");
  });
  const remove = createDangerButton("Delete section", async () => {
    const confirmed = window.confirm(
      `Delete the section “${section.name}”, all fields inside it, and their saved values?`
    );
    if (!confirmed) return;
    const removedKeys = collectSectionKeys(section);
    editableLayout.sections = editableLayout.sections.filter((item) => item.id !== section.id);
    await saveLayout(removedKeys, `Deleted section “${section.name}”.`);
  });
  heading.append(nameInput, remove);

  const rootFields = createFieldList(section.fields, section, null);
  const addFieldControls = createAddFieldControls(async (label, type) => {
    section.fields.push(createCustomField(label, type));
    await saveLayout([], `Added “${label}” to ${section.name}.`);
  }, {
    sectionName: section.name,
    existingFields: section.fields
  });

  const groupControls = document.createElement("div");
  groupControls.className = "builder-add-row";
  const groupName = document.createElement("input");
  groupName.type = "text";
  groupName.placeholder = "Subheader, for example: Family member 1";
  const addGroup = document.createElement("button");
  addGroup.type = "button";
  addGroup.className = "secondary";
  addGroup.textContent = "Add subheader";
  addGroup.addEventListener("click", async () => {
    const name = profileLayoutTools.cleanName(groupName.value);
    if (!name) {
      showBuilderMessage("Enter a subheader name first.", true);
      return;
    }
    if (section.groups.some(
      (group) => profileIntelligenceTools.normalizeText(group.name) ===
        profileIntelligenceTools.normalizeText(name)
    )) {
      showBuilderMessage(`A subheader named “${name}” already exists in ${section.name}.`, true);
      return;
    }
    section.groups.push({
      id: profileLayoutTools.createId("group"),
      name,
      fields: []
    });
    await saveLayout([], `Added subheader “${name}”.`);
  });
  groupControls.append(groupName, addGroup);

  const groups = document.createElement("div");
  groups.className = "builder-groups";
  section.groups.forEach((group) => groups.append(createGroupCard(section, group)));

  card.append(heading, addFieldControls, rootFields, groupControls, groups);
  return card;
}

function createGroupCard(section, group) {
  const card = document.createElement("div");
  card.className = "builder-group-card";

  const heading = document.createElement("div");
  heading.className = "builder-item-heading";
  const nameInput = createNameInput(group.name, "Subheader");
  nameInput.addEventListener("change", async () => {
    const nextName = profileLayoutTools.cleanName(nameInput.value, group.name);
    const duplicate = section.groups.some((item) =>
      item.id !== group.id &&
      profileIntelligenceTools.normalizeText(item.name) ===
        profileIntelligenceTools.normalizeText(nextName)
    );
    if (duplicate) {
      nameInput.value = group.name;
      showBuilderMessage(`A subheader named “${nextName}” already exists in ${section.name}.`, true);
      return;
    }
    group.name = nextName;
    await saveLayout([], "Subheader name updated.");
  });
  const remove = createDangerButton("Delete subheader", async () => {
    const confirmed = window.confirm(
      `Delete the subheader “${group.name}”, all fields inside it, and their saved values?`
    );
    if (!confirmed) return;
    const removedKeys = group.fields.map((field) => field.key);
    section.groups = section.groups.filter((item) => item.id !== group.id);
    await saveLayout(removedKeys, `Deleted subheader “${group.name}”.`);
  });
  heading.append(nameInput, remove);

  const addFieldControls = createAddFieldControls(async (label, type) => {
    group.fields.push(createCustomField(label, type));
    await saveLayout([], `Added “${label}” under ${group.name}.`);
  }, {
    sectionName: section.name,
    existingFields: group.fields
  });
  const fields = createFieldList(group.fields, section, group);
  card.append(heading, addFieldControls, fields);
  return card;
}

function createFieldList(fields, section, group) {
  const list = document.createElement("div");
  list.className = "builder-field-list";

  fields.forEach((field) => {
    const row = document.createElement("div");
    row.className = "builder-field-row";
    const labelInput = createNameInput(field.label, "Field label");
    const typeSelect = createTypeSelect(field.type);
    const remove = createDangerButton("Delete", async () => {
      const confirmed = window.confirm(
        `Delete the field “${field.label}” and its saved value?`
      );
      if (!confirmed) return;
      const target = group ? group.fields : section.fields;
      const remaining = target.filter((item) => item.id !== field.id);
      if (group) group.fields = remaining;
      else section.fields = remaining;
      await saveLayout([field.key], `Deleted field “${field.label}”.`);
    });

    labelInput.addEventListener("change", async () => {
      const nextLabel = profileLayoutTools.cleanName(labelInput.value, field.label);
      const problem = customFieldNameProblem(
        nextLabel,
        section.name,
        group ? group.fields : section.fields,
        field.id
      );
      if (problem) {
        labelInput.value = field.label;
        showBuilderMessage(problem, true);
        return;
      }
      field.label = nextLabel;
      await saveLayout([], "Field label updated.");
    });
    typeSelect.addEventListener("change", async () => {
      field.type = typeSelect.value;
      await saveLayout([], "Field type updated.");
    });
    row.append(labelInput, typeSelect, remove);
    list.append(row);
  });
  return list;
}

function createAddFieldControls(onAdd, context) {
  const row = document.createElement("div");
  row.className = "builder-add-row builder-field-controls";
  const labelInput = document.createElement("input");
  labelInput.type = "text";
  labelInput.placeholder = "Field label, for example: Age";
  const typeSelect = createTypeSelect("text");
  const add = document.createElement("button");
  add.type = "button";
  add.className = "secondary";
  add.textContent = "Add field";
  add.addEventListener("click", async () => {
    const label = profileLayoutTools.cleanName(labelInput.value);
    if (!label) {
      showBuilderMessage("Enter a field label first.", true);
      return;
    }
    const problem = customFieldNameProblem(
      label,
      context.sectionName,
      context.existingFields
    );
    if (problem) {
      showBuilderMessage(problem, true);
      labelInput.focus();
      return;
    }
    await onAdd(label, typeSelect.value);
  });
  row.append(labelInput, typeSelect, add);
  return row;
}

function customFieldNameProblem(label, sectionName, siblingFields, currentId = "") {
  const canonicalDuplicate = profileIntelligenceTools.findCanonicalDuplicate(
    { label, section: sectionName },
    standardProfileSchema
  );
  if (canonicalDuplicate) {
    return `“${label}” is already covered by ${canonicalDuplicate.label}. Use the standard field instead.`;
  }
  const normalized = profileIntelligenceTools.normalizeText(label);
  const siblingDuplicate = siblingFields.some((field) =>
    field.id !== currentId &&
    profileIntelligenceTools.normalizeText(field.label) === normalized
  );
  return siblingDuplicate
    ? `A field named “${label}” already exists at this level.`
    : "";
}

function createCustomField(label, type) {
  const id = profileLayoutTools.createId("field");
  return {
    id,
    key: profileLayoutTools.fieldKey(id),
    label,
    type
  };
}

function createTypeSelect(selectedType) {
  const select = document.createElement("select");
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
    select.append(option);
  });
  select.value = selectedType;
  return select;
}

function createNameInput(value, ariaLabel) {
  const input = document.createElement("input");
  input.type = "text";
  input.value = value;
  input.setAttribute("aria-label", ariaLabel);
  return input;
}

function createDangerButton(text, listener) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "danger compact";
  button.textContent = text;
  button.addEventListener("click", listener);
  return button;
}

function collectSectionKeys(section) {
  return [
    ...section.fields.map((field) => field.key),
    ...section.groups.flatMap((group) => group.fields.map((field) => field.key))
  ];
}

async function saveLayout(removedKeys = [], message = "Profile structure updated.") {
  editableLayout = profileLayoutTools.normalize(editableLayout);
  await chrome.storage.local.set({
    [profileLayoutTools.STORAGE_KEY]: editableLayout
  });
  renderBuilder();
  window.dispatchEvent(new CustomEvent("formmate-layout-changed", {
    detail: {
      layout: editableLayout,
      removedKeys
    }
  }));
  showBuilderMessage(message);
}

function showBuilderMessage(text, isError = false) {
  builderMessage.textContent = text;
  builderMessage.classList.toggle("error", isError);
}
