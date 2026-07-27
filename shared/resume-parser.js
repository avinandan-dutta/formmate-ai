(function registerResumeParser(root, factory) {
  const parser = factory();
  root.FormMateResumeParser = parser;
  if (typeof module === "object" && module.exports) module.exports = parser;
})(typeof globalThis !== "undefined" ? globalThis : this, function createResumeParser() {
  const SECTION_HEADINGS = {
    professionalSummary: [
      "summary", "professional summary", "profile", "professional profile",
      "career summary", "career objective", "objective", "about me"
    ],
    skills: [
      "skills", "technical skills", "key skills", "core skills", "core competencies",
      "competencies", "areas of expertise", "technologies", "tools and technologies"
    ],
    experience: [
      "experience", "work experience", "professional experience", "employment",
      "employment history", "work history", "career history"
    ],
    education: [
      "education", "academic background", "academic qualifications",
      "educational qualifications", "qualifications"
    ],
    certifications: [
      "certifications", "certificates", "licenses and certifications",
      "licences and certifications", "professional certifications"
    ],
    languages: ["languages", "language skills", "languages known"],
    hobbies: ["hobbies", "interests", "hobbies and interests", "personal interests"],
    internships: ["internship", "internships"],
    projects: ["project", "projects", "personal projects", "academic projects"],
    achievements: ["achievement", "achievements", "awards", "awards and achievements"],
    publications: ["publication", "publications", "research", "research publications"],
    volunteering: ["volunteering", "volunteer experience", "community involvement"]
  };

  const DEGREE_TERMS = [
    "phd", "doctor of philosophy", "doctorate", "master of", "masters in",
    "master's", "mba", "m tech", "mtech", "m sc", "msc", "bachelor of",
    "bachelors in", "bachelor's", "b tech", "btech", "b sc", "bsc", "b com",
    "bcom", "bba", "ba", "ma", "diploma", "associate degree", "higher secondary"
  ];

  const KNOWN_SKILLS = [
    "Excel", "Microsoft Excel", "Power BI", "Tableau", "SQL", "Python", "R",
    "Java", "JavaScript", "TypeScript", "C++", "C#", "HTML", "CSS", "React",
    "Angular", "Vue", "Node.js", "Express", "Django", "Flask", "FastAPI",
    "Spring Boot", "AWS", "Azure", "Google Cloud", "Docker", "Kubernetes",
    "Git", "GitHub", "Linux", "PostgreSQL", "MySQL", "MongoDB", "Oracle",
    "Snowflake", "Databricks", "Spark", "Hadoop", "Airflow", "dbt", "ETL",
    "Data Analysis", "Data Analytics", "Data Visualization", "Machine Learning",
    "Deep Learning", "Natural Language Processing", "Statistics", "A/B Testing",
    "Financial Analysis", "Project Management", "Product Management", "Agile",
    "Scrum", "Jira", "Salesforce", "SAP", "QuickBooks", "Figma", "Photoshop",
    "Communication", "Leadership", "Team Management", "Problem Solving"
  ];

  function parse(text) {
    const cleanText = cleanupText(text);
    const lines = cleanText.split("\n").map((line) => line.trim()).filter(Boolean);
    const sections = splitSections(lines);
    const suggestions = new Map();

    const add = (fieldKey, value, confidence, evidence) => {
      const cleanValue = cleanSuggestion(value);
      if (!cleanValue) return;
      const current = suggestions.get(fieldKey);
      if (!current || confidence > current.confidence) {
        suggestions.set(fieldKey, { fieldKey, value: cleanValue, confidence, evidence });
      }
    };

    extractEmail(cleanText, add);
    extractPhone(lines, cleanText, add);
    extractUrls(cleanText, add);
    extractLocation(lines, add);
    extractName(lines, add);
    extractYearsExperience(cleanText, add);
    extractLabelledValues(lines, add);
    extractSections(sections, cleanText, add);
    extractExperience(sections.experience || [], add);
    extractEducation(sections.education || [], add);

    return [...suggestions.values()].sort((a, b) =>
      b.confidence - a.confidence || a.fieldKey.localeCompare(b.fieldKey)
    );
  }

  function extractEmail(text, add) {
    const match = text.match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i);
    if (match) add("email", match[0], 0.99, "Email pattern");
  }

  function extractPhone(lines, text, add) {
    const labelledLine = lines.find((line) =>
      /\b(phone|mobile|cell|telephone|contact)\b/i.test(line) &&
      countDigits(line) >= 8
    );
    const source = labelledLine || text;
    const candidates = source.match(/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)?\d(?:[\s.-]?\d){7,12}/g) || [];
    const match = candidates.find((candidate) => {
      const digits = countDigits(candidate);
      return digits >= 8 && digits <= 15 && !looksLikeDate(candidate);
    });
    if (match) add("phone", match.replace(/\s+/g, " ").trim(), labelledLine ? 0.98 : 0.9, "Phone pattern");
  }

  function extractUrls(text, add) {
    const urls = text.match(/(?:https?:\/\/|www\.)[^\s<>()]+/gi) || [];
    urls.forEach((rawUrl) => {
      const url = rawUrl.replace(/[|),.;]+$/, "");
      const lower = url.toLowerCase();
      if (lower.includes("linkedin.com/")) {
        add("linkedin", ensureProtocol(url), 0.99, "LinkedIn URL");
      } else if (lower.includes("github.com/")) {
        add("github", ensureProtocol(url), 0.99, "GitHub URL");
      } else if (lower.includes("kaggle.com/")) {
        add("portfolio", ensureProtocol(url), 0.96, "Kaggle portfolio URL");
      } else if (lower.includes("medium.com/")) {
        add("website", ensureProtocol(url), 0.94, "Medium profile URL");
      } else if (!lower.includes("mailto:")) {
        add("website", ensureProtocol(url), 0.9, "Website URL");
      }
    });
  }

  function extractLocation(lines, add) {
    const contactLine = lines.slice(0, 12).find((line) =>
      /@|\b(?:phone|mobile|tel)\b|\+\d{1,3}/i.test(line) &&
      /^[^|@\n]+,\s*[^|@\n]+/.test(line)
    );
    if (!contactLine) return;

    const locationPart = contactLine.split("|")[0].trim();
    const match = locationPart.match(
      /^([A-Za-zÀ-ÖØ-öø-ÿ .'-]{2,50}),\s*([A-Za-zÀ-ÖØ-öø-ÿ .'-]{2,50}?)(?:\s+([A-Za-z0-9 -]{4,10}))?$/
    );
    if (!match) return;
    add("city", match[1].trim(), 0.88, "Location in résumé header");
    add("country", match[2].trim(), 0.86, "Location in résumé header");
    if (match[3]) add("postalCode", match[3].trim(), 0.86, "Postal code in résumé header");
  }

  function extractName(lines, add) {
    const candidate = lines.slice(0, 10).find((line) => {
      if (line.length < 3 || line.length > 60) return false;
      if (/[@|/:\\]|\d/.test(line)) return false;
      if (isHeading(line)) return false;
      const words = line.split(/\s+/).filter(Boolean);
      return words.length >= 2 && words.length <= 5 &&
        words.every((word) =>
          /^[A-Za-zÀ-ÖØ-öø-ÿ.'-]+$/.test(word) &&
          (word === word.toUpperCase() || /^[A-ZÀ-ÖØ-Þ]/.test(word))
        );
    });

    if (!candidate) return;
    const words = candidate.split(/\s+/);
    add("fullName", candidate, 0.78, "Likely name near top of résumé");
    add("firstName", words[0], 0.72, "First word of likely name");
    add("lastName", words.at(-1), 0.72, "Last word of likely name");
  }

  function extractYearsExperience(text, add) {
    const match = text.match(/\b(\d{1,2}(?:\.\d)?|one|two|three|four|five|six|seven|eight|nine|ten)\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:professional\s+|total\s+)?experience\b/i);
    if (match) {
      const wordNumbers = {
        one: "1", two: "2", three: "3", four: "4", five: "5",
        six: "6", seven: "7", eight: "8", nine: "9", ten: "10"
      };
      add(
        "yearsExperience",
        wordNumbers[match[1].toLowerCase()] || match[1],
        0.96,
        "Explicit years-of-experience statement"
      );
    }
  }

  function extractLabelledValues(lines, add) {
    const labelledPatterns = [
      ["currentJobTitle", /^(?:current\s+)?(?:job\s+)?title\s*[:\-]\s*(.+)$/i],
      ["currentCompany", /^(?:current\s+)?(?:company|employer|organization)\s*[:\-]\s*(.+)$/i],
      ["addressLine1", /^(?:current\s+|residential\s+|mailing\s+)?address\s*[:\-]\s*(.+)$/i],
      ["city", /^(?:current\s+)?city\s*[:\-]\s*(.+)$/i],
      ["state", /^(?:state|province|region)\s*[:\-]\s*(.+)$/i],
      ["postalCode", /^(?:postal\s+code|postcode|zip\s+code|pin\s+code)\s*[:\-]\s*(.+)$/i],
      ["country", /^(?:country|country\s+of\s+residence)\s*[:\-]\s*(.+)$/i],
      ["noticePeriod", /^notice\s+period\s*[:\-]\s*(.+)$/i],
      ["visaStatus", /^(?:visa|work\s+permit)\s+status\s*[:\-]\s*(.+)$/i]
    ];

    lines.forEach((line) => {
      labelledPatterns.forEach(([fieldKey, pattern]) => {
        const match = line.match(pattern);
        if (match) add(fieldKey, match[1], 0.97, `Labelled résumé line: ${line.slice(0, 80)}`);
      });
    });
  }

  function extractSections(sections, wholeText, add) {
    const summary = sectionText(sections.professionalSummary);
    if (summary) add("professionalSummary", summary, 0.92, "Professional summary section");

    const skillsSection = sectionText(sections.skills);
    if (skillsSection) {
      add("skills", tidyList(skillsSection), 0.96, "Skills section");
    } else {
      const detectedSkills = KNOWN_SKILLS.filter((skill) =>
        containsTerm(wholeText, skill)
      );
      if (detectedSkills.length >= 2) {
        add("skills", detectedSkills.join(", "), 0.86, "Known skill terms found in résumé");
      }
    }

    const certifications = sectionText(sections.certifications);
    if (certifications) add("certifications", tidyList(certifications), 0.94, "Certifications section");

    const languages = sectionText(sections.languages);
    if (languages) add("languages", tidyList(languages), 0.94, "Languages section");

    const hobbies = sectionText(sections.hobbies);
    if (hobbies) add("hobbies", tidyList(hobbies), 0.9, "Hobbies or interests section");

    const employmentHistory = fullSectionText(sections.experience);
    if (employmentHistory) {
      add("employmentHistory", employmentHistory, 0.92, "Complete experience section");
    }

    const educationHistory = fullSectionText(sections.education);
    if (educationHistory) {
      add("educationHistory", educationHistory, 0.92, "Complete education section");
    }

    const internships = fullSectionText(sections.internships);
    if (internships) add("internships", internships, 0.92, "Internships section");

    const projects = fullSectionText(sections.projects);
    if (projects) add("projects", projects, 0.92, "Projects section");

    const achievements = fullSectionText(sections.achievements);
    if (achievements) add("achievements", achievements, 0.92, "Achievements section");
  }

  function extractEducation(educationLines, add) {
    if (!educationLines.length) return;

    const institution = educationLines.find((line) =>
      /\b(university|college|institute|school|academy|polytechnic)\b/i.test(line)
    );
    if (institution) {
      add("schoolName", cleanColumnValue(stripDateRange(institution)), 0.9, "Education institution line");
    }

    const degreeLine = educationLines.find((line) => {
      const normalized = normalize(line);
      return DEGREE_TERMS.some((term) => containsTerm(normalized, term));
    });
    if (degreeLine) {
      add(
        "degree",
        cleanColumnValue(stripSingleDate(stripDateRange(degreeLine))),
        0.88,
        "Degree or qualification line"
      );
      const studyMatch = degreeLine.match(/\b(?:in|of)\s+([A-Za-z][A-Za-z &/-]{2,60})(?=\s*(?:,|\||–|—|-|\d{4}|$))/i);
      if (studyMatch) add("fieldOfStudy", studyMatch[1].trim(), 0.82, "Field of study in degree line");
    }

    const gpaLine = educationLines.find((line) =>
      /\b(?:gpa|cgpa|grade\s+point\s+average)\s*[:\-]?\s*\d/i.test(line)
    );
    if (gpaLine) {
      const gpaMatch = gpaLine.match(/\b(?:gpa|cgpa|grade\s+point\s+average)\s*[:\-]?\s*([0-9.]+(?:\s*\/\s*[0-9.]+)?)/i);
      if (gpaMatch) add("gpa", gpaMatch[1].replace(/\s+/g, ""), 0.95, "Explicit GPA in education section");
    }

    const dateRange = educationLines.join(" ").match(/\b((?:19|20)\d{2})\s*(?:-|–|—|to)\s*((?:19|20)\d{2}|present|current)\b/i);
    if (dateRange) {
      add("educationStartDate", `${dateRange[1]}-01-01`, 0.68, "Education year range");
      if (!/present|current/i.test(dateRange[2])) {
        add("educationEndDate", `${dateRange[2]}-01-01`, 0.68, "Education year range");
      }
    } else {
      const completionDate = educationLines.join(" ").match(/\b(0?[1-9]|1[0-2])[/-]((?:19|20)\d{2})\b/);
      if (completionDate) {
        add(
          "educationEndDate",
          `${completionDate[2]}-${String(completionDate[1]).padStart(2, "0")}-01`,
          0.8,
          "Education completion month and year"
        );
      }
    }
  }

  function extractExperience(experienceLines, add) {
    if (!experienceLines.length) return;

    const currentIndex = experienceLines.findIndex((line) =>
      /\b(?:current|present)\b/i.test(line) && containsEmploymentDate(line)
    );
    if (currentIndex < 0) return;

    const currentLine = experienceLines[currentIndex];
    const dateMatch = currentLine.match(
      /\b(?:(0?[1-9]|1[0-2])[/-])?((?:19|20)\d{2})\s*(?:-|–|—|to)\s*(?:current|present)\b/i
    );
    const beforeDate = dateMatch ? currentLine.slice(0, dateMatch.index).trim() : "";
    const title = cleanColumnValue(beforeDate || experienceLines[currentIndex - 1] || "");
    if (title) add("currentJobTitle", title, 0.94, "Current role in experience section");

    if (dateMatch) {
      const month = dateMatch[1] ? String(dateMatch[1]).padStart(2, "0") : "01";
      add(
        "currentEmploymentStartDate",
        `${dateMatch[2]}-${month}-01`,
        0.9,
        "Current employment date range"
      );
    }

    const companyLine = experienceLines[currentIndex + 1];
    if (companyLine) {
      const company = cleanColumnValue(companyLine);
      if (company && !containsEmploymentDate(company)) {
        add("currentCompany", company, 0.88, "Employer below current role");
      }
      const workLocation = cleanColumnRemainder(companyLine);
      if (workLocation) {
        add("currentWorkLocation", workLocation, 0.88, "Location beside current employer");
      }
    }

    const responsibilityLines = [];
    for (let index = currentIndex + 2; index < experienceLines.length; index += 1) {
      const line = experienceLines[index];
      if (containsEmploymentDate(line) && responsibilityLines.length >= 2) break;
      responsibilityLines.push(line);
      if (responsibilityLines.join(" ").length >= 1800) break;
    }
    if (responsibilityLines.length) {
      add(
        "recentResponsibilities",
        responsibilityLines.join("\n").slice(0, 1800),
        0.82,
        "Current-role description in experience section"
      );
    }
  }

  function splitSections(lines) {
    const sections = {};
    let current = null;

    lines.forEach((line) => {
      const headingKey = identifyHeading(line);
      if (headingKey) {
        current = headingKey;
        if (!sections[current]) sections[current] = [];
      } else if (current) {
        sections[current].push(line);
      }
    });
    return sections;
  }

  function identifyHeading(line) {
    const normalized = normalize(line.replace(/:$/, ""));
    if (normalized.length > 40) return null;
    for (const [key, headings] of Object.entries(SECTION_HEADINGS)) {
      if (headings.includes(normalized)) return key;
    }
    return null;
  }

  function isHeading(line) {
    return Boolean(identifyHeading(line));
  }

  function sectionText(lines = []) {
    return lines.slice(0, 15).join("\n").trim().slice(0, 1800);
  }

  function fullSectionText(lines = []) {
    return lines.join("\n").trim().slice(0, 6000);
  }

  function tidyList(value) {
    return value
      .split(/\n|\t|[•·]/)
      .map((item) => item.replace(/^[-–—*]\s*/, "").trim())
      .filter(Boolean)
      .join(", ")
      .replace(/\s*,\s*/g, ", ")
      .slice(0, 1800);
  }

  function cleanupText(text) {
    return String(text || "")
      .replace(/\r\n?/g, "\n")
      .replace(/\u00a0/g, " ")
      .replace(/ {3,}/g, "\t")
      .replace(/ {2}/g, " ")
      .replace(/\t+/g, "\t")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function cleanSuggestion(value) {
    return String(value || "")
      .replace(/\t+/g, " ")
      .replace(/\s+\n/g, "\n")
      .replace(/\n\s+/g, "\n")
      .trim()
      .slice(0, 6000);
  }

  function cleanColumnValue(value) {
    return String(value || "")
      .split(/\t|\s{3,}/)[0]
      .replace(/[|,–—-]+\s*$/, "")
      .trim();
  }

  function cleanColumnRemainder(value) {
    const columns = String(value || "").split(/\t|\s{3,}/).map((part) => part.trim()).filter(Boolean);
    return columns.length > 1 ? columns.slice(1).join(" ") : "";
  }

  function containsEmploymentDate(value) {
    return /\b(?:(?:0?[1-9]|1[0-2])[/-])?(?:19|20)\d{2}\s*(?:-|–|—|to)\s*(?:(?:(?:0?[1-9]|1[0-2])[/-])?(?:19|20)\d{2}|current|present)\b/i.test(value);
  }

  function stripDateRange(value) {
    return value
      .replace(/\b(?:19|20)\d{2}\s*(?:-|–|—|to)\s*(?:(?:19|20)\d{2}|present|current)\b/gi, "")
      .replace(/[|,–—-]+\s*$/, "")
      .trim();
  }

  function stripSingleDate(value) {
    return value
      .replace(/\b(?:0?[1-9]|1[0-2])[/-](?:19|20)\d{2}\b/g, "")
      .replace(/\b(?:19|20)\d{2}\b/g, "")
      .trim();
  }

  function containsTerm(text, term) {
    const normalizedText = ` ${normalize(text)} `;
    const normalizedTerm = ` ${normalize(term)} `;
    return normalizedText.includes(normalizedTerm);
  }

  function normalize(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9+#.]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function countDigits(value) {
    return (String(value).match(/\d/g) || []).length;
  }

  function looksLikeDate(value) {
    return /^\s*\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}\s*$/.test(value);
  }

  function ensureProtocol(url) {
    return /^https?:\/\//i.test(url) ? url : `https://${url}`;
  }

  return { parse, splitSections, cleanupText };
});
