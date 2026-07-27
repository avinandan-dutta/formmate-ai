(function registerProfileCollections(root, factory) {
  const tools = factory();
  root.FormMateProfileCollections = tools;
  if (typeof module === "object" && module.exports) module.exports = tools;
})(typeof globalThis !== "undefined" ? globalThis : this, function createProfileCollections() {
  const STORAGE_KEY = "formMateProfileCollections";
  const VERSION = 1;
  const TYPES = Object.freeze(["education", "employment", "references", "family"]);

  const DEFINITIONS = Object.freeze({
    education: Object.freeze({
      title: "Education history",
      section: "Education",
      addLabel: "Add education",
      emptyText: "Add qualifications once and reuse them in future applications.",
      allowAi: true,
      fields: Object.freeze([
        field("schoolName", "School or university", "text"),
        field("degree", "Degree or qualification", "text"),
        field("fieldOfStudy", "Field of study", "text"),
        field("startDate", "Start date", "date"),
        field("endDate", "End date", "date"),
        field("currentlyStudying", "Currently studying", "boolean"),
        field("gpa", "Result or GPA", "text"),
        field("notes", "Additional education details", "textarea")
      ])
    }),
    employment: Object.freeze({
      title: "Employment history",
      section: "Work experience",
      addLabel: "Add position",
      emptyText: "Add roles and responsibilities as separate positions.",
      allowAi: true,
      fields: Object.freeze([
        field("employer", "Employer", "text"),
        field("jobTitle", "Job title", "text"),
        field("location", "Location", "text"),
        field("startDate", "Start date", "date"),
        field("endDate", "End date", "date"),
        field("current", "Current position", "boolean"),
        field("responsibilities", "Responsibilities and achievements", "textarea"),
        field("reasonForLeaving", "Reason for leaving", "textarea")
      ])
    }),
    references: Object.freeze({
      title: "References",
      section: "References",
      addLabel: "Add reference",
      emptyText: "Keep each reference person as a separate record.",
      allowAi: false,
      fields: Object.freeze([
        field("name", "Name", "text"),
        field("relationship", "Professional relationship", "text"),
        field("email", "Email", "email"),
        field("phone", "Phone", "tel"),
        field("notes", "Notes", "textarea")
      ])
    }),
    family: Object.freeze({
      title: "Family members",
      section: "Family members",
      addLabel: "Add family member",
      emptyText: "Optional private records. FormMate does not send these details to AI.",
      allowAi: false,
      fields: Object.freeze([
        field("name", "Name", "text"),
        field("relationship", "Relationship", "text"),
        field("age", "Age", "number", { min: 0, max: 130, step: 1 }),
        field("occupation", "Occupation", "text"),
        field("notes", "Additional details", "textarea")
      ])
    })
  });

  const MANAGED_KEYS = Object.freeze({
    education: Object.freeze([
      "highestEducation", "degree", "fieldOfStudy", "schoolName", "gpa",
      "educationStartDate", "educationEndDate", "currentlyStudying", "educationHistory"
    ]),
    employment: Object.freeze([
      "currentJobTitle", "currentCompany", "currentWorkLocation",
      "currentEmploymentStartDate", "recentJobTitle", "recentEmployer",
      "recentWorkLocation", "recentWorkStartDate", "recentWorkEndDate",
      "recentResponsibilities", "reasonForLeaving", "employmentHistory"
    ]),
    references: Object.freeze([
      "referenceName", "referenceRelationship", "referenceEmail", "referencePhone"
    ]),
    family: Object.freeze([])
  });

  function field(key, label, type, extra = {}) {
    return Object.freeze({ key, label, type, ...extra });
  }

  function normalize(store = {}) {
    const normalized = { version: VERSION };
    TYPES.forEach((type) => {
      normalized[type] = uniqueRecords(
        (Array.isArray(store?.[type]) ? store[type] : [])
          .slice(0, 30)
          .map((record, index) => normalizeRecord(type, record, index))
          .filter(hasRecordValue)
      );
    });
    return normalized;
  }

  function normalizeRecord(type, record = {}, index = 0) {
    const definition = DEFINITIONS[type];
    if (!definition) return null;
    const normalized = {
      id: normalizeId(record.id, `${type}_${index + 1}`)
    };
    definition.fields.forEach((descriptor) => {
      if (descriptor.type === "boolean") {
        normalized[descriptor.key] = normalizeBoolean(record[descriptor.key]);
      } else {
        normalized[descriptor.key] = cleanValue(record[descriptor.key], descriptor.type);
      }
    });
    return normalized;
  }

  function createRecord(type, values = {}) {
    return normalizeRecord(type, {
      ...values,
      id: createId(type)
    });
  }

  function seedFromProfile(store, profile = {}) {
    const normalized = normalize(store);
    if (!normalized.education.length && hasAny(profile, MANAGED_KEYS.education)) {
      normalized.education.push(createRecord("education", {
        schoolName: profile.schoolName,
        degree: profile.degree || profile.highestEducation,
        fieldOfStudy: profile.fieldOfStudy,
        startDate: profile.educationStartDate,
        endDate: profile.educationEndDate,
        currentlyStudying: profile.currentlyStudying,
        gpa: profile.gpa,
        notes: profile.educationHistory
      }));
    }

    if (!normalized.employment.length) {
      if (hasAny(profile, [
        "currentJobTitle", "currentCompany", "currentWorkLocation",
        "currentEmploymentStartDate", "recentResponsibilities"
      ])) {
        normalized.employment.push(createRecord("employment", {
          employer: profile.currentCompany,
          jobTitle: profile.currentJobTitle,
          location: profile.currentWorkLocation,
          startDate: profile.currentEmploymentStartDate,
          current: true,
          responsibilities: profile.recentResponsibilities
        }));
      }
      if (hasAny(profile, [
        "recentJobTitle", "recentEmployer", "recentWorkLocation",
        "recentWorkStartDate", "recentWorkEndDate", "reasonForLeaving"
      ])) {
        normalized.employment.push(createRecord("employment", {
          employer: profile.recentEmployer,
          jobTitle: profile.recentJobTitle,
          location: profile.recentWorkLocation,
          startDate: profile.recentWorkStartDate,
          endDate: profile.recentWorkEndDate,
          current: false,
          responsibilities: profile.recentResponsibilities,
          reasonForLeaving: profile.reasonForLeaving
        }));
      }
    }

    if (!normalized.references.length && hasAny(profile, MANAGED_KEYS.references)) {
      normalized.references.push(createRecord("references", {
        name: profile.referenceName,
        relationship: profile.referenceRelationship,
        email: profile.referenceEmail,
        phone: profile.referencePhone
      }));
    }
    return normalize(normalized);
  }

  function projectToProfile(store, profile = {}) {
    const normalized = normalize(store);
    const projected = { ...profile };
    Object.values(MANAGED_KEYS).flat().forEach((key) => delete projected[key]);
    const education = normalized.education[0];
    if (education) {
      assign(projected, "schoolName", education.schoolName);
      assign(projected, "degree", education.degree);
      assign(projected, "highestEducation", education.degree);
      assign(projected, "fieldOfStudy", education.fieldOfStudy);
      assign(projected, "gpa", education.gpa);
      assign(projected, "educationStartDate", education.startDate);
      assign(projected, "educationEndDate", education.endDate);
      if (education.currentlyStudying !== "") {
        projected.currentlyStudying = education.currentlyStudying;
      }
      assign(projected, "educationHistory", recordsText("education", normalized.education));
    }

    const currentRole = normalized.employment.find((record) => record.current === true);
    const recentRole = normalized.employment.find((record) => record !== currentRole);
    if (currentRole) {
      assign(projected, "currentCompany", currentRole.employer);
      assign(projected, "currentJobTitle", currentRole.jobTitle);
      assign(projected, "currentWorkLocation", currentRole.location);
      assign(projected, "currentEmploymentStartDate", currentRole.startDate);
    }
    if (recentRole) {
      assign(projected, "recentEmployer", recentRole.employer);
      assign(projected, "recentJobTitle", recentRole.jobTitle);
      assign(projected, "recentWorkLocation", recentRole.location);
      assign(projected, "recentWorkStartDate", recentRole.startDate);
      assign(projected, "recentWorkEndDate", recentRole.endDate);
      assign(projected, "recentResponsibilities", recentRole.responsibilities);
      assign(projected, "reasonForLeaving", recentRole.reasonForLeaving);
    } else if (currentRole) {
      assign(projected, "recentResponsibilities", currentRole.responsibilities);
    }
    if (normalized.employment.length) {
      assign(projected, "employmentHistory", recordsText("employment", normalized.employment));
    }

    const reference = normalized.references[0];
    if (reference) {
      assign(projected, "referenceName", reference.name);
      assign(projected, "referenceRelationship", reference.relationship);
      assign(projected, "referenceEmail", reference.email);
      assign(projected, "referencePhone", reference.phone);
    }
    return projected;
  }

  function toKnowledgeEntries(store) {
    const normalized = normalize(store);
    return TYPES.flatMap((type) => {
      if (!DEFINITIONS[type].allowAi) return [];
      return normalized[type].map((record, index) => ({
        key: `record_${type}_${record.id}`,
        label: `${DEFINITIONS[type].title} · ${summarize(type, record, index)}`,
        section: DEFINITIONS[type].section,
        group: "Structured record",
        value: recordText(type, record),
        sourceType: "profile_record",
        sensitivity: "normal"
      })).filter((entry) => entry.value);
    });
  }

  function extractResumeRecords(text, suggestions = []) {
    const suggestionMap = new Map(
      (Array.isArray(suggestions) ? suggestions : [])
        .map((item) => [item.fieldKey, item.value])
    );
    const records = [];
    const educationText = suggestionMap.get("educationHistory") || sectionText(text, "education");
    const employmentText = suggestionMap.get("employmentHistory") || sectionText(text, "experience");

    const education = parseDatedBlocks("education", educationText);
    const employment = parseDatedBlocks("employment", employmentText);
    education.forEach((record) => records.push({ type: "education", record, confidence: 0.82 }));
    employment.forEach((record) => records.push({ type: "employment", record, confidence: 0.8 }));

    if (!education.length && hasAny(Object.fromEntries(suggestionMap), [
      "schoolName", "degree", "fieldOfStudy", "educationStartDate", "educationEndDate", "gpa"
    ])) {
      records.push({
        type: "education",
        confidence: 0.86,
        record: createRecord("education", {
          schoolName: suggestionMap.get("schoolName"),
          degree: suggestionMap.get("degree"),
          fieldOfStudy: suggestionMap.get("fieldOfStudy"),
          startDate: suggestionMap.get("educationStartDate"),
          endDate: suggestionMap.get("educationEndDate"),
          gpa: suggestionMap.get("gpa"),
          notes: educationText
        })
      });
    }

    if (!employment.length && hasAny(Object.fromEntries(suggestionMap), [
      "currentCompany", "currentJobTitle", "currentWorkLocation",
      "currentEmploymentStartDate", "recentResponsibilities"
    ])) {
      records.push({
        type: "employment",
        confidence: 0.86,
        record: createRecord("employment", {
          employer: suggestionMap.get("currentCompany"),
          jobTitle: suggestionMap.get("currentJobTitle"),
          location: suggestionMap.get("currentWorkLocation"),
          startDate: suggestionMap.get("currentEmploymentStartDate"),
          current: true,
          responsibilities: suggestionMap.get("recentResponsibilities"),
          notes: employmentText
        })
      });
    }
    return dedupeImported(records);
  }

  function mergeImported(store, imported = []) {
    const normalized = normalize(store);
    let added = 0;
    imported.forEach((item) => {
      if (!TYPES.includes(item?.type)) return;
      const record = normalizeRecord(item.type, item.record);
      if (!record || !hasRecordValue(record)) return;
      const signature = recordSignature(item.type, record);
      if (normalized[item.type].some((existing) =>
        recordSignature(item.type, existing) === signature
      )) return;
      normalized[item.type].push({ ...record, id: createId(item.type) });
      added += 1;
    });
    return { store: normalize(normalized), added };
  }

  function parseDatedBlocks(type, value) {
    const lines = String(value || "").split(/\n+/).map(cleanLine).filter(Boolean);
    const dated = lines
      .map((line, index) => ({ line, index, dates: parseDateRange(line) }))
      .filter((item) => item.dates);
    if (!dated.length) return [];

    return dated.slice(0, 12).map((item, datedIndex) => {
      const previousBoundary = datedIndex ? dated[datedIndex - 1].index + 1 : 0;
      const nextBoundary = dated[datedIndex + 1]?.index ?? lines.length;
      const block = lines.slice(previousBoundary, nextBoundary);
      return type === "education"
        ? educationFromBlock(block, item)
        : employmentFromBlock(block, item);
    }).filter(hasRecordValue);
  }

  function educationFromBlock(block, datedItem) {
    const institution = block.find((line) =>
      /\b(?:university|college|institute|school|academy|polytechnic)\b/i.test(line)
    ) || "";
    const degree = block.find((line) =>
      /\b(?:degree|bachelor|master|mba|phd|doctor|diploma|b\.?tech|m\.?tech|b\.?sc|m\.?sc)\b/i.test(line)
    ) || block.find((line) => line !== institution && line !== datedItem.line) || "";
    const fieldMatch = degree.match(/\b(?:in|of)\s+(.+?)(?=\s*(?:\||,|–|—|-|\d{4}|$))/i);
    return createRecord("education", {
      schoolName: stripDates(institution),
      degree: stripDates(degree),
      fieldOfStudy: fieldMatch?.[1],
      startDate: datedItem.dates.start,
      endDate: datedItem.dates.end,
      currentlyStudying: datedItem.dates.current,
      notes: block.filter((line) => ![institution, degree, datedItem.line].includes(line)).join("\n")
    });
  }

  function employmentFromBlock(block, datedItem) {
    const beforeDate = datedItem.line.slice(0, datedItem.line.search(/\d{4}/)).trim();
    const title = stripDates(beforeDate) ||
      block.find((line) => line !== datedItem.line && !looksLikeOrganization(line)) || "";
    const employer = block.find((line) =>
      line !== datedItem.line && line !== title && looksLikeOrganization(line)
    ) || block.find((line) => line !== datedItem.line && line !== title) || "";
    const responsibilities = block
      .filter((line) => ![datedItem.line, title, employer].includes(line))
      .join("\n");
    return createRecord("employment", {
      employer: stripDates(employer),
      jobTitle: stripDates(title),
      startDate: datedItem.dates.start,
      endDate: datedItem.dates.end,
      current: datedItem.dates.current,
      responsibilities
    });
  }

  function parseDateRange(value) {
    const monthNumbers = {
      jan: "01", january: "01", feb: "02", february: "02",
      mar: "03", march: "03", apr: "04", april: "04",
      may: "05", jun: "06", june: "06", jul: "07", july: "07",
      aug: "08", august: "08", sep: "09", sept: "09", september: "09",
      oct: "10", october: "10", nov: "11", november: "11",
      dec: "12", december: "12"
    };
    const normalizedValue = String(value || "").replace(
      /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+((?:19|20)\d{2})\b/ig,
      (matchText, month, year) => `${monthNumbers[month.toLowerCase()] || "01"}/${year}`
    );
    const match = normalizedValue.match(
      /\b(?:(0?[1-9]|1[0-2])[/-])?((?:19|20)\d{2})\s*(?:-|–|—|to)\s*(?:(0?[1-9]|1[0-2])[/-])?((?:19|20)\d{2}|present|current)\b/i
    );
    if (!match) return null;
    const startMonth = match[1] ? String(match[1]).padStart(2, "0") : "01";
    const current = /present|current/i.test(match[4]);
    const endMonth = match[3] ? String(match[3]).padStart(2, "0") : "01";
    return {
      start: `${match[2]}-${startMonth}-01`,
      end: current ? "" : `${match[4]}-${endMonth}-01`,
      current
    };
  }

  function sectionText(text, kind) {
    const source = String(text || "");
    const heading = kind === "education"
      ? /(?:^|\n)\s*(?:education|academic background|qualifications)\s*:?\s*\n/i
      : /(?:^|\n)\s*(?:experience|work experience|professional experience|employment history)\s*:?\s*\n/i;
    const match = heading.exec(source);
    if (!match) return "";
    return source.slice(match.index + match[0].length)
      .split(/\n\s*(?:education|skills|projects|certifications|languages|achievements|references)\s*:?\s*\n/i)[0]
      .slice(0, 12000);
  }

  function summarize(type, record, index = 0) {
    if (type === "education") {
      return [record.degree, record.fieldOfStudy, record.schoolName].filter(Boolean).join(" · ") ||
        `Education ${index + 1}`;
    }
    if (type === "employment") {
      return [record.jobTitle, record.employer].filter(Boolean).join(" · ") ||
        `Position ${index + 1}`;
    }
    if (type === "references") {
      return [record.name, record.relationship].filter(Boolean).join(" · ") ||
        `Reference ${index + 1}`;
    }
    return [record.name, record.relationship].filter(Boolean).join(" · ") ||
      `Family member ${index + 1}`;
  }

  function recordsText(type, records) {
    return records.map((record) => recordText(type, record)).filter(Boolean).join("\n\n");
  }

  function recordText(type, record) {
    const definition = DEFINITIONS[type];
    return definition.fields
      .filter((descriptor) => descriptor.key !== "notes" || record[descriptor.key])
      .map((descriptor) => {
        const value = record[descriptor.key];
        if (value === "" || value === undefined || value === null) return "";
        const rendered = typeof value === "boolean" ? (value ? "Yes" : "No") : value;
        return `${descriptor.label}: ${rendered}`;
      })
      .filter(Boolean)
      .join("\n");
  }

  function managedTypeForKey(key) {
    return TYPES.find((type) => MANAGED_KEYS[type].includes(key)) || "";
  }

  function hasRecords(store, type) {
    return normalize(store)[type]?.length > 0;
  }

  function assign(target, key, value) {
    if (value === "" || value === undefined || value === null) return;
    target[key] = value;
  }

  function hasAny(object, keys) {
    return keys.some((key) => hasValue(object?.[key]));
  }

  function hasRecordValue(record) {
    if (!record) return false;
    return Object.entries(record).some(([key, value]) => key !== "id" && hasValue(value));
  }

  function hasValue(value) {
    return value === true || value === false || String(value ?? "").trim() !== "";
  }

  function cleanValue(value, type) {
    const cleaned = String(value ?? "").replace(/\r/g, "").trim();
    if (type === "textarea") return cleaned.slice(0, 8000);
    if (type === "number") return cleaned.replace(/[^\d.]/g, "").slice(0, 12);
    return cleaned.replace(/\s+/g, " ").slice(0, 500);
  }

  function normalizeBoolean(value) {
    if (value === true || value === "true") return true;
    if (value === false || value === "false") return false;
    return "";
  }

  function cleanLine(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function stripDates(value) {
    return cleanLine(value)
      .replace(/\b(?:(?:0?[1-9]|1[0-2])[/-])?(?:19|20)\d{2}\s*(?:-|–|—|to)\s*(?:(?:0?[1-9]|1[0-2])[/-])?(?:(?:19|20)\d{2}|present|current)\b/ig, "")
      .replace(/^[|,;:\s-]+|[|,;:\s-]+$/g, "");
  }

  function looksLikeOrganization(value) {
    return /\b(?:inc|ltd|limited|llp|corp|company|technologies|solutions|services|university|institute|hospital|foundation|health|group)\b/i
      .test(value) || /[|,]/.test(value);
  }

  function normalizeId(value, fallback) {
    const cleaned = String(value || "").toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 90);
    return cleaned || fallback;
  }

  function createId(prefix) {
    const random = globalThis.crypto?.randomUUID
      ? globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    return `${prefix}_${random}`;
  }

  function recordSignature(type, record) {
    const keys = type === "education"
      ? ["schoolName", "degree", "fieldOfStudy", "startDate"]
      : type === "employment"
        ? ["employer", "jobTitle", "startDate"]
        : ["name", "relationship", "email", "phone"];
    return keys.map((key) => String(record[key] || "").toLowerCase().trim()).join("|");
  }

  function uniqueRecords(records) {
    const seen = new Set();
    return records.filter((record) => {
      const signature = `${record.id}:${JSON.stringify(record)}`;
      if (seen.has(signature)) return false;
      seen.add(signature);
      return true;
    });
  }

  function dedupeImported(items) {
    const seen = new Set();
    return items.filter((item) => {
      const signature = `${item.type}:${recordSignature(item.type, item.record)}`;
      if (seen.has(signature)) return false;
      seen.add(signature);
      return Boolean(signature.replace(/[|:]/g, ""));
    });
  }

  return Object.freeze({
    STORAGE_KEY,
    VERSION,
    TYPES,
    DEFINITIONS,
    MANAGED_KEYS,
    normalize,
    normalizeRecord,
    createRecord,
    seedFromProfile,
    projectToProfile,
    toKnowledgeEntries,
    extractResumeRecords,
    mergeImported,
    summarize,
    recordText,
    recordsText,
    managedTypeForKey,
    hasRecords
  });
});
