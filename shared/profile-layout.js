(function registerProfileLayout(root, factory) {
  const tools = factory();
  root.FormMateProfileLayout = tools;
  if (typeof module === "object" && module.exports) module.exports = tools;
})(typeof globalThis !== "undefined" ? globalThis : this, function createProfileLayoutTools() {
  const STORAGE_KEY = "formMateProfileLayout";
  const VERSION = 1;
  const ALLOWED_TYPES = new Set([
    "text",
    "textarea",
    "number",
    "date",
    "boolean",
    "email",
    "tel",
    "url"
  ]);

  function normalize(layout = {}) {
    return {
      version: VERSION,
      hiddenStandardFields: uniqueStrings(layout.hiddenStandardFields),
      sections: (Array.isArray(layout.sections) ? layout.sections : [])
        .map((section, sectionIndex) => normalizeSection(section, sectionIndex))
        .filter((section) => section.name)
    };
  }

  function normalizeSection(section = {}, index = 0) {
    return {
      id: normalizeId(section.id, `section_${index + 1}`),
      name: cleanName(section.name, "Untitled section"),
      fields: normalizeFields(section.fields, `section_${index + 1}`),
      groups: (Array.isArray(section.groups) ? section.groups : [])
        .map((group, groupIndex) => ({
          id: normalizeId(group.id, `group_${index + 1}_${groupIndex + 1}`),
          name: cleanName(group.name, "Untitled subheader"),
          fields: normalizeFields(group.fields, `group_${index + 1}_${groupIndex + 1}`)
        }))
        .filter((group) => group.name)
    };
  }

  function normalizeFields(fields, fallbackPrefix) {
    return (Array.isArray(fields) ? fields : [])
      .map((field, index) => {
        const id = normalizeId(field?.id, `${fallbackPrefix}_field_${index + 1}`);
        const label = cleanName(field?.label, "");
        if (!label) return null;
        return {
          id,
          key: fieldKey(id),
          label,
          type: ALLOWED_TYPES.has(field?.type) ? field.type : "text"
        };
      })
      .filter(Boolean);
  }

  function flattenCustomFields(layout) {
    const normalized = normalize(layout);
    const fields = [];

    normalized.sections.forEach((section) => {
      section.fields.forEach((field) => {
        fields.push(toSchemaField(field, section, null));
      });
      section.groups.forEach((group) => {
        group.fields.forEach((field) => {
          fields.push(toSchemaField(field, section, group));
        });
      });
    });
    return fields;
  }

  function toSchemaField(field, section, group) {
    const path = [section.name, group?.name, field.label].filter(Boolean);
    return {
      key: field.key,
      label: field.label,
      section: section.name,
      subgroup: group?.name || "",
      aliases: uniqueStrings([
        field.label,
        group ? `${group.name} ${field.label}` : "",
        `${section.name} ${field.label}`,
        path.join(" ")
      ]),
      type: field.type,
      autocomplete: [],
      excludes: [],
      sensitivity: "normal",
      custom: true,
      customFieldId: field.id,
      customSectionId: section.id,
      customGroupId: group?.id || ""
    };
  }

  function activeSchema(standardSchema, layout) {
    const normalized = normalize(layout);
    const hidden = new Set(normalized.hiddenStandardFields);
    return [
      ...standardSchema.filter((field) => !hidden.has(field.key)),
      ...flattenCustomFields(normalized)
    ];
  }

  function collectCustomKeys(layout) {
    return flattenCustomFields(layout).map((field) => field.key);
  }

  function fieldKey(id) {
    return `custom_${normalizeId(id, "field")}`;
  }

  function createId(prefix = "item") {
    const randomPart = globalThis.crypto?.randomUUID
      ? globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    return `${normalizeId(prefix, "item")}_${randomPart}`;
  }

  function cleanName(value, fallback = "") {
    const cleaned = String(value || "").replace(/\s+/g, " ").trim().slice(0, 100);
    return cleaned || fallback;
  }

  function normalizeId(value, fallback) {
    const cleaned = String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 80);
    return cleaned || fallback;
  }

  function uniqueStrings(values) {
    return [...new Set(
      (Array.isArray(values) ? values : [])
        .map((value) => String(value || "").trim())
        .filter(Boolean)
    )];
  }

  return {
    STORAGE_KEY,
    VERSION,
    ALLOWED_TYPES: [...ALLOWED_TYPES],
    normalize,
    flattenCustomFields,
    activeSchema,
    collectCustomKeys,
    fieldKey,
    createId,
    cleanName
  };
});
