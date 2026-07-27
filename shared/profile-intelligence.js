(function registerProfileIntelligence(root, factory) {
  const tools = factory();
  root.FormMateProfileIntelligence = tools;
  if (typeof module === "object" && module.exports) module.exports = tools;
})(typeof globalThis !== "undefined" ? globalThis : this, function createProfileIntelligence() {
  const SECTION_GROUPS = {
    Identity: [
      {
        name: "Legal name",
        keys: ["firstName", "middleName", "lastName", "honorificSuffix", "fullName"]
      },
      {
        name: "How you prefer to be addressed",
        keys: ["honorificPrefix", "preferredName", "pronouns"]
      }
    ],
    Contact: [
      {
        name: "Primary contact",
        keys: ["email", "phoneCountryCode", "phone"]
      },
      {
        name: "Alternate contact",
        keys: ["alternateEmail", "alternatePhone"]
      }
    ],
    Address: [
      {
        name: "Street address",
        keys: ["addressLine1", "addressLine2"]
      },
      {
        name: "City and region",
        keys: ["city", "district", "state", "postalCode", "country"]
      },
      {
        name: "Local time",
        keys: ["timeZone"]
      }
    ],
    "Online profiles": [
      {
        name: "Professional networks",
        keys: ["linkedin", "github"]
      },
      {
        name: "Work showcase and websites",
        keys: ["portfolio", "website", "otherProfile"]
      }
    ],
    "Current employment": [
      {
        name: "Current role",
        keys: [
          "currentJobTitle",
          "currentCompany",
          "currentWorkLocation",
          "currentEmploymentStartDate"
        ]
      },
      {
        name: "Experience and availability",
        keys: ["yearsExperience", "noticePeriod"]
      },
      {
        name: "Current compensation",
        description: "Amount and currency form one compensation value; they are not duplicate fields.",
        keys: ["currentSalary", "currentSalaryCurrency"]
      }
    ],
    "Work authorization": [
      {
        name: "Work eligibility",
        keys: ["workAuthorization", "sponsorshipRequired", "minimumWorkingAge"]
      },
      {
        name: "Visa and immigration",
        keys: ["visaStatus", "visaExpiryDate", "citizenship"]
      },
      {
        name: "Other legal eligibility",
        keys: ["securityClearance"]
      }
    ],
    "Job preferences": [
      {
        name: "Target role and location",
        keys: ["desiredJobTitle", "preferredLocations", "earliestStartDate"]
      },
      {
        name: "Expected compensation",
        description: "Expected amount, ISO currency and pay period are stored separately for accurate dropdown matching.",
        keys: ["desiredSalary", "desiredSalaryCurrency", "desiredSalaryPeriod"]
      },
      {
        name: "Work arrangement",
        keys: ["employmentType", "workplacePreference", "willingToRelocate"]
      },
      {
        name: "Travel",
        keys: ["willingToTravel", "travelPercentage"]
      }
    ],
    "Application details": [
      {
        name: "Application source",
        keys: ["referralSource", "referrerName"]
      },
      {
        name: "Previous relationship with the employer",
        keys: ["formerEmployee", "formerEmployeeId", "previouslyApplied"]
      },
      {
        name: "Declarations",
        keys: ["relativeAtCompany", "conflictOfInterest"]
      },
      {
        name: "Supporting information",
        keys: ["additionalInformation"]
      }
    ],
    Education: [
      {
        name: "Most recent qualification",
        keys: ["highestEducation", "degree", "fieldOfStudy", "schoolName", "gpa"]
      },
      {
        name: "Study dates and status",
        keys: ["educationStartDate", "educationEndDate", "currentlyStudying"]
      },
      {
        name: "Complete education record",
        keys: ["educationHistory"]
      }
    ],
    "Work experience": [
      {
        name: "Most recent previous role",
        keys: ["recentJobTitle", "recentEmployer", "recentWorkLocation"]
      },
      {
        name: "Employment dates",
        keys: ["recentWorkStartDate", "recentWorkEndDate"]
      },
      {
        name: "Role details",
        keys: ["recentResponsibilities", "reasonForLeaving"]
      },
      {
        name: "Complete experience record",
        keys: ["employmentHistory", "internships"]
      }
    ],
    Qualifications: [
      {
        name: "Professional profile",
        keys: ["professionalSummary", "skills", "languages"]
      },
      {
        name: "Evidence and interests",
        keys: ["certifications", "projects", "achievements", "hobbies"]
      }
    ],
    "Sensitive information": [
      {
        name: "Personal information",
        description: "Optional. FormMate never sends these fields in its automatic AI second pass.",
        keys: ["dateOfBirth", "gender"]
      },
      {
        name: "Voluntary self-identification",
        keys: ["race", "ethnicity", "veteranStatus", "disabilityStatus"]
      }
    ],
    References: [
      {
        name: "Reference person",
        keys: ["referenceName", "referenceRelationship"]
      },
      {
        name: "Reference contact",
        keys: ["referenceEmail", "referencePhone"]
      }
    ]
  };

  const FIELD_RULES = {
    firstName: {
      maxLength: 80,
      placeholder: "Example: Jordan"
    },
    middleName: {
      maxLength: 80
    },
    lastName: {
      maxLength: 80,
      placeholder: "Example: Lee"
    },
    fullName: {
      maxLength: 200,
      placeholder: "Built automatically from your name parts",
      help: "Automatically kept in sync until you type a different full legal name."
    },
    preferredName: {
      maxLength: 100
    },
    honorificPrefix: {
      maxLength: 30
    },
    honorificSuffix: {
      maxLength: 30
    },
    phoneCountryCode: {
      maxLength: 5,
      inputMode: "tel",
      pattern: "^\\+?[0-9]{1,4}$",
      placeholder: "Example: +91",
      help: "Use + followed by the international calling code."
    },
    phone: {
      maxLength: 30,
      inputMode: "tel"
    },
    alternatePhone: {
      maxLength: 30,
      inputMode: "tel"
    },
    referencePhone: {
      maxLength: 30,
      inputMode: "tel"
    },
    postalCode: {
      maxLength: 12,
      placeholder: "ZIP, postal or PIN code",
      help: "Validated using the selected country when a supported country is recognized."
    },
    yearsExperience: {
      inputType: "number",
      min: 0,
      max: 80,
      step: 0.1,
      inputMode: "decimal",
      placeholder: "Example: 2.7",
      help: "Decimals are accepted, for example 2.7 years."
    },
    travelPercentage: {
      inputType: "number",
      min: 0,
      max: 100,
      step: 1,
      inputMode: "numeric",
      placeholder: "0–100",
      help: "Enter a whole percentage from 0 to 100."
    },
    currentSalary: {
      inputType: "number",
      min: 0,
      step: 0.01,
      inputMode: "decimal",
      placeholder: "Example: 1200000",
      help: "Enter the numeric amount only; keep INR, USD or another currency in the connected currency field."
    },
    desiredSalary: {
      inputType: "number",
      min: 0,
      step: 0.01,
      inputMode: "decimal",
      placeholder: "Example: 1500000",
      help: "Enter the numeric amount only; currency and yearly/monthly/hourly period are connected fields."
    },
    currentSalaryCurrency: {
      maxLength: 3,
      inputMode: "text",
      pattern: "^[A-Za-z]{3}$",
      placeholder: "INR",
      transform: "uppercase",
      help: "Use a 3-letter currency code such as INR, USD or GBP."
    },
    desiredSalaryCurrency: {
      maxLength: 3,
      inputMode: "text",
      pattern: "^[A-Za-z]{3}$",
      placeholder: "INR",
      transform: "uppercase",
      help: "Use a 3-letter currency code such as INR, USD or GBP."
    },
    desiredSalaryPeriod: {
      maxLength: 20,
      placeholder: "Yearly, monthly or hourly"
    },
    dateOfBirth: {
      inputType: "date",
      dateRole: "birth",
      help: "Use the calendar picker. The accepted age range is 14–120 years."
    },
    currentEmploymentStartDate: {
      inputType: "date",
      dateRole: "past-or-today"
    },
    visaExpiryDate: {
      inputType: "date",
      dateRole: "expiry",
      help: "An expired date is allowed but will be highlighted for review."
    },
    earliestStartDate: {
      inputType: "date",
      dateRole: "future-or-today",
      help: "A past date is allowed but will be highlighted for review."
    },
    educationStartDate: {
      inputType: "date",
      dateRole: "past-or-today"
    },
    educationEndDate: {
      inputType: "date",
      dateRole: "education-end"
    },
    recentWorkStartDate: {
      inputType: "date",
      dateRole: "past-or-today"
    },
    recentWorkEndDate: {
      inputType: "date",
      dateRole: "past-or-today"
    }
  };

  const DATE_PAIRS = [
    {
      start: "educationStartDate",
      end: "educationEndDate",
      message: "Education end date cannot be earlier than the education start date."
    },
    {
      start: "recentWorkStartDate",
      end: "recentWorkEndDate",
      message: "Previous job end date cannot be earlier than its start date."
    }
  ];

  function normalizeText(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function getGroups(sectionName, fields = []) {
    const definitions = SECTION_GROUPS[sectionName] || [];
    const byKey = new Map(fields.map((field) => [field.key, field]));
    const used = new Set();
    const result = [];

    definitions.forEach((definition) => {
      const members = definition.keys
        .map((key) => byKey.get(key))
        .filter(Boolean);
      if (!members.length) return;
      members.forEach((field) => used.add(field.key));
      result.push({
        name: definition.name,
        description: definition.description || "",
        fields: members
      });
    });

    const remaining = fields.filter((field) => !used.has(field.key));
    const subgroups = new Map();
    remaining.forEach((field) => {
      const groupName = field.subgroup ||
        (field.custom ? "Your custom fields" : "Other details");
      if (!subgroups.has(groupName)) subgroups.set(groupName, []);
      subgroups.get(groupName).push(field);
    });
    subgroups.forEach((members, name) => {
      result.push({ name, description: "", fields: members });
    });

    return result;
  }

  function getInputRule(fieldOrKey) {
    const key = typeof fieldOrKey === "string" ? fieldOrKey : fieldOrKey?.key;
    const fieldType = typeof fieldOrKey === "object" ? fieldOrKey?.type : "";
    const base = fieldType === "number"
      ? { inputType: "number", step: "any", inputMode: "decimal" }
      : {};
    return { ...base, ...(FIELD_RULES[key] || {}) };
  }

  function deriveFullName(profile = {}) {
    return [
      profile.firstName,
      profile.middleName,
      profile.lastName,
      profile.honorificSuffix
    ]
      .map((value) => String(value || "").replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .join(" ");
  }

  function formatAddress(profile = {}) {
    const street = [profile.addressLine1, profile.addressLine2]
      .map(cleanValue)
      .filter(Boolean)
      .join(", ");
    const locality = [profile.city, profile.district]
      .map(cleanValue)
      .filter(Boolean)
      .join(", ");
    const region = [profile.state, profile.postalCode]
      .map(cleanValue)
      .filter(Boolean)
      .join(" ");
    return [street, locality, region, cleanValue(profile.country)]
      .filter(Boolean)
      .join(", ");
  }

  function validateProfile(profile = {}, fields = [], todayValue) {
    const results = [];
    const today = parseDate(todayValue) || new Date();
    const todayText = toDateInputValue(today);

    validateNameParts(profile, results);
    validateDatePairs(profile, results);

    fields.forEach((field) => {
      const value = cleanValue(profile[field.key]);
      if (!value) return;
      const rule = getInputRule(field);

      if ((rule.inputType || field.type) === "number") {
        const numeric = Number(value);
        if (!Number.isFinite(numeric)) {
          addResult(results, field.key, "error", `${field.label} must be a valid number.`);
        } else {
          if (rule.min !== undefined && numeric < Number(rule.min)) {
            addResult(results, field.key, "error", `${field.label} cannot be less than ${rule.min}.`);
          }
          if (rule.max !== undefined && numeric > Number(rule.max)) {
            addResult(results, field.key, "error", `${field.label} cannot be greater than ${rule.max}.`);
          }
          if (!matchesStep(numeric, rule.step, rule.min)) {
            addResult(results, field.key, "error", stepMessage(field.key, field.label, rule.step));
          }
        }
      }

      if (rule.pattern && !(new RegExp(rule.pattern).test(value))) {
        addResult(results, field.key, "error", patternMessage(field.key, field.label));
      }

      if (rule.maxLength && value.length > rule.maxLength) {
        addResult(
          results,
          field.key,
          "error",
          `${field.label} cannot contain more than ${rule.maxLength} characters.`
        );
      }

      if (field.type === "email" && !isValidEmail(value)) {
        addResult(results, field.key, "error", `${field.label} is not a valid email address.`);
      }
      if (field.type === "url" && !isValidHttpUrl(value)) {
        addResult(results, field.key, "error", `${field.label} must be a complete http:// or https:// address.`);
      }
      if (field.type === "tel" && field.key !== "phoneCountryCode" && !isValidPhone(value)) {
        addResult(results, field.key, "error", `${field.label} must contain a valid phone number.`);
      }

      if (rule.dateRole) {
        validateDateRole(field, value, rule.dateRole, today, todayText, results);
      }
    });

    validatePostalCode(profile, results);
    validateConnectedFields(profile, results);
    return deduplicateResults(results);
  }

  function validateNameParts(profile, results) {
    const first = normalizeText(profile.firstName);
    const last = normalizeText(profile.lastName);
    const full = normalizeText(profile.fullName);
    if (first && last && first === last) {
      addResult(results, "lastName", "error", "First name and last name cannot be identical.");
    }
    if (first && full && first === full && full.includes(" ")) {
      addResult(results, "firstName", "error", "Enter only your given name in First / given name.");
    }
    if (last && full && last === full && full.includes(" ")) {
      addResult(results, "lastName", "error", "Enter only your family name in Last / family name.");
    }
  }

  function validateDatePairs(profile, results) {
    DATE_PAIRS.forEach((pair) => {
      const start = parseDate(profile[pair.start]);
      const end = parseDate(profile[pair.end]);
      if (start && end && start > end) {
        addResult(results, pair.end, "error", pair.message);
      }
    });
  }

  function validateDateRole(field, value, role, today, todayText, results) {
    const date = parseDate(value);
    if (!date) {
      addResult(results, field.key, "error", `${field.label} must be a valid calendar date.`);
      return;
    }

    if (role === "birth") {
      const youngest = addYears(today, -14);
      const oldest = addYears(today, -120);
      if (date > youngest) {
        addResult(results, field.key, "error", "Date of birth must show an age of at least 14 years.");
      } else if (date < oldest) {
        addResult(results, field.key, "error", "Date of birth cannot imply an age over 120 years.");
      }
      return;
    }

    if (role === "past-or-today" && value > todayText) {
      addResult(results, field.key, "error", `${field.label} cannot be in the future.`);
    }
    if (role === "future-or-today" && value < todayText) {
      addResult(results, field.key, "warning", `${field.label} is in the past. Please review it.`);
    }
    if (role === "expiry" && value < todayText) {
      addResult(results, field.key, "warning", `${field.label} has passed. Update it if the permit was renewed.`);
    }
  }

  function validatePostalCode(profile, results) {
    const code = cleanValue(profile.postalCode);
    if (!code) return;
    const country = normalizeText(profile.country);
    const rules = [
      {
        countries: ["india", "in", "ind"],
        pattern: /^[1-9][0-9]{5}$/,
        message: "An Indian PIN code must contain 6 digits and cannot start with 0."
      },
      {
        countries: ["united states", "united states of america", "usa", "us"],
        pattern: /^[0-9]{5}(?:-[0-9]{4})?$/,
        message: "A US ZIP code must be 5 digits, optionally followed by -1234."
      },
      {
        countries: ["united kingdom", "uk", "great britain", "gb"],
        pattern: /^[A-Z]{1,2}[0-9][A-Z0-9]?\s?[0-9][A-Z]{2}$/i,
        message: "The UK postcode format is not recognized."
      },
      {
        countries: ["canada", "ca"],
        pattern: /^[A-Z][0-9][A-Z]\s?[0-9][A-Z][0-9]$/i,
        message: "A Canadian postal code should look like A1A 1A1."
      }
    ];
    const matched = rules.find((rule) => rule.countries.includes(country));
    if (matched && !matched.pattern.test(code)) {
      addResult(results, "postalCode", "error", matched.message);
    } else if (!matched && !/^[A-Za-z0-9][A-Za-z0-9 -]{1,11}$/.test(code)) {
      addResult(results, "postalCode", "error", "Postal code contains unsupported characters.");
    }
  }

  function validateConnectedFields(profile, results) {
    if (cleanValue(profile.currentSalary) && !cleanValue(profile.currentSalaryCurrency)) {
      addResult(
        results,
        "currentSalaryCurrency",
        "warning",
        "Add a currency code so the current compensation amount is unambiguous."
      );
    }
    if (cleanValue(profile.desiredSalary) && !cleanValue(profile.desiredSalaryCurrency)) {
      addResult(
        results,
        "desiredSalaryCurrency",
        "warning",
        "Add a currency code so the expected compensation amount is unambiguous."
      );
    }
    if (cleanValue(profile.desiredSalary) && !cleanValue(profile.desiredSalaryPeriod)) {
      addResult(
        results,
        "desiredSalaryPeriod",
        "warning",
        "Add yearly, monthly or hourly so the expected compensation is unambiguous."
      );
    }
    if (profile.willingToTravel === "false" && Number(profile.travelPercentage) > 0) {
      addResult(
        results,
        "travelPercentage",
        "warning",
        "Travel percentage is above 0 even though Willing to travel is No."
      );
    }
    if (profile.currentlyStudying === "true") {
      const end = parseDate(profile.educationEndDate);
      if (end && end < new Date()) {
        addResult(
          results,
          "educationEndDate",
          "warning",
          "Education end date is in the past while Currently studying is Yes."
        );
      }
    }
  }

  function findCanonicalDuplicate(candidate = {}, standardSchema = []) {
    const label = normalizeText(candidate.label);
    const section = normalizeText(candidate.section);
    if (!label) return null;

    const specialKey = salaryDuplicateKey(label, section);
    if (specialKey) {
      const canonical = standardSchema.find((field) => field.key === specialKey);
      if (canonical) return duplicateResult(canonical, "same compensation concept");
    }

    for (const canonical of standardSchema) {
      const canonicalSection = normalizeText(canonical.section);
      const canonicalLabel = normalizeText(canonical.label);
      if (label === canonicalLabel) {
        return duplicateResult(canonical, "same canonical field name");
      }
      if (section && section === canonicalSection) {
        const aliases = [canonical.label, ...(canonical.aliases || [])].map(normalizeText);
        if (aliases.includes(label)) {
          return duplicateResult(canonical, "known name for the same field");
        }
      }
    }
    return null;
  }

  function salaryDuplicateKey(label, section) {
    const currentSection = section === "current employment" ||
      section === "employment" ||
      section === "compensation";
    const desiredSection = section === "job preferences" ||
      section === "salary expectations" ||
      section === "expected compensation";
    if (["ctc", "current ctc", "present ctc", "current salary", "current compensation"].includes(label)) {
      return currentSection || label !== "ctc" ? "currentSalary" : "";
    }
    if (["expected ctc", "desired ctc", "expected salary", "desired salary"].includes(label)) {
      return desiredSection || label !== "ctc" ? "desiredSalary" : "";
    }
    if (label === "salary currency" || label === "currency") {
      if (currentSection) return "currentSalaryCurrency";
      if (desiredSection) return "desiredSalaryCurrency";
    }
    if (label === "salary period" || label === "pay period") {
      return desiredSection ? "desiredSalaryPeriod" : "";
    }
    return "";
  }

  function duplicateResult(canonical, reason) {
    return {
      key: canonical.key,
      label: canonical.label,
      section: canonical.section,
      reason
    };
  }

  function applyTransform(key, value) {
    const rule = getInputRule(key);
    if (rule.transform === "uppercase") return String(value || "").toUpperCase();
    return value;
  }

  function addResult(results, key, severity, message) {
    results.push({ key, severity, message });
  }

  function deduplicateResults(results) {
    const seen = new Set();
    return results.filter((result) => {
      const signature = `${result.key}:${result.severity}:${result.message}`;
      if (seen.has(signature)) return false;
      seen.add(signature);
      return true;
    });
  }

  function patternMessage(key, label) {
    if (key === "phoneCountryCode") {
      return "Phone country code must contain 1–4 digits, optionally starting with +.";
    }
    if (key.endsWith("SalaryCurrency")) {
      return `${label} must be a 3-letter code such as INR, USD or GBP.`;
    }
    return `${label} has an invalid format.`;
  }

  function matchesStep(value, step, minimum = 0) {
    if (step === undefined || step === null || step === "" || step === "any") return true;
    const numericStep = Number(step);
    const numericMinimum = Number(minimum || 0);
    if (!Number.isFinite(numericStep) || numericStep <= 0) return true;
    const steps = (value - numericMinimum) / numericStep;
    return Math.abs(steps - Math.round(steps)) < 1e-8;
  }

  function stepMessage(key, label, step) {
    if (key === "yearsExperience") {
      return "Total years of experience accepts one decimal place, for example 2.7.";
    }
    if (key === "travelPercentage") {
      return "Maximum travel percentage must be a whole number from 0 to 100.";
    }
    if (key === "currentSalary" || key === "desiredSalary") {
      return `${label} can contain no more than two decimal places.`;
    }
    return `${label} must use increments of ${step}.`;
  }

  function isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  function isValidHttpUrl(value) {
    try {
      const url = new URL(value);
      return ["http:", "https:"].includes(url.protocol) && Boolean(url.hostname);
    } catch {
      return false;
    }
  }

  function isValidPhone(value) {
    const digits = value.replace(/\D/g, "");
    return digits.length >= 7 && digits.length <= 15 && /^[+0-9().\s-]+$/.test(value);
  }

  function parseDate(value) {
    const text = cleanValue(value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
    const [year, month, day] = text.split("-").map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) return null;
    return date;
  }

  function addYears(date, amount) {
    const copy = new Date(date.getTime());
    copy.setUTCFullYear(copy.getUTCFullYear() + amount);
    return copy;
  }

  function toDateInputValue(date) {
    return [
      date.getUTCFullYear(),
      String(date.getUTCMonth() + 1).padStart(2, "0"),
      String(date.getUTCDate()).padStart(2, "0")
    ].join("-");
  }

  function cleanValue(value) {
    return String(value ?? "").replace(/\s+/g, " ").trim();
  }

  return {
    SECTION_GROUPS,
    FIELD_RULES,
    DATE_PAIRS,
    normalizeText,
    getGroups,
    getInputRule,
    deriveFullName,
    formatAddress,
    validateProfile,
    findCanonicalDuplicate,
    applyTransform,
    parseDate,
    toDateInputValue
  };
});
