(function registerProfileRecordsUi(root) {
  const collectionsTools = root.FormMateProfileCollections;
  let controller = null;

  root.FormMateProfileRecordsUi = Object.freeze({
    mount(options) {
      controller = createController(options);
      controller.render();
      return controller;
    },
    current() {
      return controller;
    }
  });

  function createController({ sectionsContainer, store = {} }) {
    let workingStore = collectionsTools.normalize(store);

    function getStore() {
      return collectionsTools.normalize(workingStore);
    }

    function setStore(nextStore) {
      workingStore = collectionsTools.normalize(nextStore);
      render();
    }

    function render() {
      sectionsContainer.querySelectorAll(".record-collection").forEach((node) => node.remove());
      sectionsContainer.querySelector(".profile-record-section")?.remove();

      ["education", "employment", "references"].forEach((type) => {
        const definition = collectionsTools.DEFINITIONS[type];
        const details = [...sectionsContainer.querySelectorAll(":scope > details")]
          .find((item) => item.dataset.section === definition.section.toLowerCase());
        const body = details?.querySelector(".profile-section-body");
        if (body) body.prepend(createCollection(type));
      });
      sectionsContainer.append(createFamilySection());
      updateCounts();
    }

    function createFamilySection() {
      const details = document.createElement("details");
      details.className = "profile-record-section";
      details.dataset.section = "family members";
      const summary = document.createElement("summary");
      const title = document.createElement("span");
      title.className = "record-private-title";
      title.innerHTML = `${shieldIcon()}<span>Family members</span>`;
      const count = document.createElement("small");
      count.className = "profile-section-count";
      summary.append(title, count);
      const body = document.createElement("div");
      body.className = "profile-section-body";
      body.append(createCollection("family"));
      details.append(summary, body);
      return details;
    }

    function createCollection(type) {
      const definition = collectionsTools.DEFINITIONS[type];
      const collection = document.createElement("section");
      collection.className = `record-collection record-collection-${type}`;
      collection.dataset.recordType = type;

      const header = document.createElement("div");
      header.className = "record-collection-heading";
      const text = document.createElement("div");
      const heading = document.createElement("h3");
      heading.textContent = definition.title;
      const description = document.createElement("p");
      description.textContent = definition.emptyText;
      text.append(heading, description);
      const addButton = document.createElement("button");
      addButton.type = "button";
      addButton.className = "record-add-button";
      addButton.textContent = "+";
      addButton.title = definition.addLabel;
      addButton.setAttribute("aria-label", definition.addLabel);
      addButton.addEventListener("click", () => addRecord(type));
      header.append(text, addButton);

      const list = document.createElement("div");
      list.className = "record-list";
      const records = workingStore[type] || [];
      if (!records.length) {
        const empty = document.createElement("p");
        empty.className = "record-empty";
        empty.textContent = "Nothing added yet.";
        list.append(empty);
      } else {
        records.forEach((record, index) => {
          list.append(createRecordCard(type, record, index));
        });
      }
      collection.append(header, list);
      return collection;
    }

    function createRecordCard(type, record, index) {
      const definition = collectionsTools.DEFINITIONS[type];
      const card = document.createElement("article");
      card.className = "record-card";
      card.dataset.recordId = record.id;

      const header = document.createElement("div");
      header.className = "record-card-heading";
      const summary = document.createElement("div");
      summary.className = "record-card-summary";
      summary.textContent = collectionsTools.summarize(type, record, index);
      const actions = document.createElement("div");
      actions.className = "record-card-actions";
      const edit = iconButton(pencilIcon(), `Edit ${summary.textContent}`, "record-edit");
      const remove = iconButton(trashIcon(), `Remove ${summary.textContent}`, "record-remove");
      actions.append(edit, remove);
      header.append(summary, actions);

      const body = document.createElement("div");
      body.className = "record-card-body";
      body.hidden = !isEmptyRecord(type, record);
      const grid = document.createElement("div");
      grid.className = "record-field-grid";

      definition.fields.forEach((descriptor) => {
        const label = document.createElement("label");
        label.className = descriptor.type === "textarea" ? "wide" : "";
        const labelText = document.createElement("span");
        labelText.textContent = descriptor.label;
        const input = createRecordInput(descriptor, record[descriptor.key]);
        input.dataset.recordField = descriptor.key;
        input.setAttribute(
          "aria-label",
          `${descriptor.label} for ${definition.title} ${index + 1}`
        );
        input.addEventListener("input", () => {
          updateRecord(type, record.id, descriptor, input.value);
          summary.textContent = collectionsTools.summarize(
            type,
            workingStore[type].find((item) => item.id === record.id),
            index
          );
        });
        input.addEventListener("change", () => {
          updateRecord(type, record.id, descriptor, input.value);
        });
        label.append(labelText, input);
        grid.append(label);
      });

      const done = document.createElement("button");
      done.type = "button";
      done.className = "record-done-button";
      done.textContent = "Done";
      done.addEventListener("click", () => {
        body.hidden = true;
        edit.hidden = false;
        summary.focus?.();
      });
      body.append(grid, done);

      edit.addEventListener("click", () => {
        body.hidden = false;
        edit.hidden = true;
        body.querySelector("input, select, textarea")?.focus();
      });
      remove.addEventListener("click", () => removeRecord(type, record.id, summary.textContent));
      card.append(header, body);
      return card;
    }

    function createRecordInput(descriptor, value) {
      if (descriptor.type === "boolean") {
        const select = document.createElement("select");
        [
          ["", "Not answered"],
          ["true", "Yes"],
          ["false", "No"]
        ].forEach(([optionValue, label]) => {
          const option = document.createElement("option");
          option.value = optionValue;
          option.textContent = label;
          select.append(option);
        });
        select.value = value === true ? "true" : value === false ? "false" : "";
        return select;
      }
      if (descriptor.type === "textarea") {
        const textarea = document.createElement("textarea");
        textarea.rows = 3;
        textarea.value = String(value || "");
        return textarea;
      }
      const input = document.createElement("input");
      input.type = ["email", "tel", "date", "number"].includes(descriptor.type)
        ? descriptor.type
        : "text";
      input.value = String(value || "");
      ["min", "max", "step"].forEach((attribute) => {
        if (descriptor[attribute] !== undefined) {
          input.setAttribute(attribute, String(descriptor[attribute]));
        }
      });
      return input;
    }

    function addRecord(type) {
      const previousStore = getStore();
      if (!Array.isArray(workingStore[type])) workingStore[type] = [];
      workingStore[type].push(collectionsTools.createRecord(type));
      render();
      const records = sectionsContainer.querySelectorAll(
        `.record-collection-${type} .record-card`
      );
      const newest = records[records.length - 1];
      newest?.querySelector("input, select, textarea")?.focus();
      dispatchChange({
        store: getStore(),
        previousStore,
        action: "add",
        label: collectionsTools.DEFINITIONS[type].title
      });
    }

    function updateRecord(type, id, descriptor, value) {
      const record = workingStore[type].find((item) => item.id === id);
      if (!record) return;
      record[descriptor.key] = descriptor.type === "boolean"
        ? value === "true" ? true : value === "false" ? false : ""
        : value;
      dispatchChange({ store: getStore(), action: "edit", label: descriptor.label });
      updateCounts();
    }

    function removeRecord(type, id, label) {
      const previousStore = getStore();
      workingStore[type] = workingStore[type].filter((record) => record.id !== id);
      render();
      dispatchChange({
        store: getStore(),
        previousStore,
        action: "remove",
        label
      });
    }

    function mergeImported(imported) {
      const result = collectionsTools.mergeImported(getStore(), imported);
      workingStore = result.store;
      render();
      if (result.added) {
        dispatchChange({
          store: getStore(),
          action: "import",
          label: `${result.added} résumé record${result.added === 1 ? "" : "s"}`
        });
      }
      return result.added;
    }

    function updateCounts() {
      sectionsContainer.querySelectorAll(":scope > details").forEach((details) => {
        const recordCount = [...details.querySelectorAll(".record-collection")]
          .reduce((total, collection) => {
            const type = collection.dataset.recordType;
            return total + (workingStore[type]?.filter((record) =>
              !isEmptyRecord(type, record)
            ).length || 0);
          }, 0);
        details.dataset.recordCount = String(recordCount);
        if (details.classList.contains("profile-record-section")) {
          const count = details.querySelector(".profile-section-count");
          if (count) {
            count.textContent = recordCount
              ? `${recordCount} member${recordCount === 1 ? "" : "s"} added`
              : "No members yet";
          }
        }
      });
    }

    function dispatchChange(detail) {
      window.dispatchEvent(new CustomEvent("formmate-profile-collections-change", {
        detail
      }));
    }

    function isEmptyRecord(type, record) {
      return !collectionsTools.DEFINITIONS[type].fields.some((descriptor) => {
        const value = record[descriptor.key];
        return value === true || value === false || String(value || "").trim();
      });
    }

    return Object.freeze({
      render,
      getStore,
      setStore,
      mergeImported
    });
  }

  function iconButton(icon, label, className) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `record-icon-button ${className}`;
    button.innerHTML = icon;
    button.title = label;
    button.setAttribute("aria-label", label);
    return button;
  }

  function pencilIcon() {
    return `<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
      <path d="m4 16-.8 4 4-.8L18.4 8 16 5.6 4 16Zm10.6-8.6L17 5l2 2-2.4 2.4"
        fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"
        stroke-linejoin="round"/></svg>`;
  }

  function trashIcon() {
    return `<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
      <path d="M9 3h6l1 2h4v2H4V5h4l1-2Zm-2 6h10l-.7 11H7.7L7 9Zm3 2v7m4-7v7"
        fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"
        stroke-linejoin="round"/></svg>`;
  }

  function shieldIcon() {
    return `<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17">
      <path d="M12 3 5.5 5.7v5.4c0 4.3 2.6 7.6 6.5 9.9 3.9-2.3 6.5-5.6 6.5-9.9V5.7L12 3Z"
        fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>`;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
