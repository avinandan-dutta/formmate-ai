(function registerFieldSchema(root, factory) {
  const schema = factory();
  root.FormMateFieldSchema = schema;
  if (typeof module === "object" && module.exports) module.exports = schema;
})(typeof globalThis !== "undefined" ? globalThis : this, function createFieldSchema() {
  const field = (key, label, section, aliases, options = {}) => ({
    key,
    label,
    section,
    aliases,
    type: "text",
    autocomplete: [],
    excludes: [],
    sensitivity: "normal",
    ...options
  });

  return [
    field("honorificPrefix", "Title / prefix", "Identity", [
      "title", "prefix", "salutation", "honorific prefix"
    ], { autocomplete: ["honorific-prefix"] }),
    field("firstName", "First / given name", "Identity", [
      "first name", "firstname", "given name", "givenname", "forename", "legal first name",
      "preferred first name"
    ], {
      autocomplete: ["given-name"],
      excludes: ["last name", "family name", "surname", "middle name", "full name"]
    }),
    field("middleName", "Middle / additional name", "Identity", [
      "middle name", "middlename", "additional name", "second name", "middle initial"
    ], {
      autocomplete: ["additional-name"],
      excludes: ["first name", "last name", "family name", "full name"]
    }),
    field("lastName", "Last / family name", "Identity", [
      "last name", "lastname", "family name", "familyname", "surname", "legal last name"
    ], {
      autocomplete: ["family-name"],
      excludes: ["first name", "given name", "forename", "middle name", "full name"]
    }),
    field("fullName", "Full legal name", "Identity", [
      "full name", "legal name", "candidate name", "applicant name", "your name", "name"
    ], {
      autocomplete: ["name"],
      excludes: ["first name", "given name", "last name", "family name", "surname", "middle name"]
    }),
    field("preferredName", "Preferred name", "Identity", [
      "preferred name", "chosen name", "known as", "name you go by", "display name"
    ], { autocomplete: ["nickname"] }),
    field("honorificSuffix", "Name suffix", "Identity", [
      "suffix", "name suffix", "honorific suffix"
    ], { autocomplete: ["honorific-suffix"] }),
    field("pronouns", "Pronouns", "Identity", [
      "pronouns", "preferred pronouns", "personal pronouns"
    ], { sensitivity: "sensitive" }),

    field("email", "Primary email", "Contact", [
      "email", "email address", "email id", "e mail", "contact email", "primary email"
    ], { type: "email", autocomplete: ["email"] }),
    field("alternateEmail", "Alternate email", "Contact", [
      "alternate email", "alternative email", "secondary email", "other email"
    ], { type: "email", excludes: ["primary email"] }),
    field("phone", "Mobile / primary phone", "Contact", [
      "phone", "phone number", "mobile", "mobile number", "cell", "cell phone",
      "telephone", "contact number", "primary phone", "contact phone"
    ], { type: "tel", autocomplete: ["tel", "tel-national"] }),
    field("alternatePhone", "Alternate phone", "Contact", [
      "alternate phone", "alternative phone", "secondary phone", "home phone", "other phone"
    ], { type: "tel", excludes: ["primary phone"] }),
    field("phoneCountryCode", "Phone country code", "Contact", [
      "phone country code", "country calling code", "dialing code", "dial code"
    ], { type: "tel", autocomplete: ["tel-country-code"] }),

    field("addressLine1", "Address line 1", "Address", [
      "address", "street address", "address line 1", "address line one", "street", "current address",
      "residential address", "mailing address"
    ], {
      autocomplete: ["street-address", "address-line1"],
      excludes: ["address line 2", "address line two"]
    }),
    field("addressLine2", "Address line 2", "Address", [
      "address line 2", "address line two", "apartment", "apartment suite", "suite unit",
      "building floor", "flat number"
    ], { autocomplete: ["address-line2"] }),
    field("city", "City / town", "Address", [
      "city", "town", "city town", "locality", "municipality", "current city", "residence city"
    ], { autocomplete: ["address-level2"] }),
    field("district", "District / county", "Address", [
      "district", "county", "suburb", "administrative area level 3"
    ], { autocomplete: ["address-level3"] }),
    field("state", "State / province / region", "Address", [
      "state", "province", "region", "state province", "state or province", "county region",
      "administrative area"
    ], { autocomplete: ["address-level1"] }),
    field("postalCode", "Postal / ZIP / PIN code", "Address", [
      "postal code", "postcode", "post code", "zip", "zip code", "zipcode", "pin code", "pincode"
    ], { autocomplete: ["postal-code"] }),
    field("country", "Country of residence", "Address", [
      "country", "country name", "country of residence", "residence country", "current country",
      "country region"
    ], { autocomplete: ["country", "country-name"] }),
    field("timeZone", "Time zone", "Address", [
      "time zone", "timezone", "local time zone"
    ]),

    field("linkedin", "LinkedIn profile", "Online profiles", [
      "linkedin", "linkedin url", "linkedin profile", "linkedin profile url"
    ], { type: "url", excludes: ["github", "portfolio"] }),
    field("github", "GitHub profile", "Online profiles", [
      "github", "github url", "github profile", "github profile url"
    ], { type: "url", excludes: ["linkedin", "portfolio"] }),
    field("portfolio", "Portfolio", "Online profiles", [
      "portfolio", "portfolio url", "portfolio link", "work samples", "personal portfolio"
    ], { type: "url", excludes: ["linkedin", "github"] }),
    field("website", "Personal website", "Online profiles", [
      "website", "website url", "personal website", "personal url", "homepage"
    ], { type: "url", autocomplete: ["url"], excludes: ["company website"] }),
    field("otherProfile", "Other professional profile", "Online profiles", [
      "other profile", "other website", "other url", "professional profile", "social profile"
    ], { type: "url" }),

    field("currentJobTitle", "Current job title", "Current employment", [
      "current job title", "current title", "present job title", "present title", "job title",
      "position title", "current position", "occupation", "profession"
    ], { autocomplete: ["organization-title"], excludes: ["desired job title", "job applied"] }),
    field("currentCompany", "Current employer / company", "Current employment", [
      "current company", "current employer", "present company", "present employer",
      "employer", "company", "organization", "organisation"
    ], {
      autocomplete: ["organization"],
      excludes: ["previous employer", "former employer", "school", "university"]
    }),
    field("currentWorkLocation", "Current work location", "Current employment", [
      "current work location", "current job location", "current employer location",
      "present work location", "present job location"
    ], { excludes: ["preferred location"] }),
    field("currentEmploymentStartDate", "Current employment start date", "Current employment", [
      "current employment start date", "current job start date", "employment start date",
      "date joined current company", "current employer start date"
    ], { type: "date", excludes: ["end date"] }),
    field("yearsExperience", "Total years of experience", "Current employment", [
      "years of experience", "total experience", "total years experience",
      "professional experience", "overall experience", "work experience years"
    ], { type: "number", min: 0, max: 80, step: 0.1 }),
    field("noticePeriod", "Notice period", "Current employment", [
      "notice period", "required notice", "notice period days", "notice duration",
      "time to join", "joining time"
    ]),
    field("currentSalary", "Current salary / compensation", "Current employment", [
      "current salary", "current compensation", "present salary", "current ctc",
      "present ctc", "current pay", "current remuneration"
    ], {
      type: "number",
      min: 0,
      step: 0.01,
      sensitivity: "sensitive",
      excludes: ["expected salary", "desired salary"]
    }),
    field("currentSalaryCurrency", "Current salary currency", "Current employment", [
      "current salary currency", "current compensation currency", "current pay currency"
    ], { sensitivity: "sensitive" }),

    field("workAuthorization", "Authorized to work?", "Work authorization", [
      "authorized to work", "authorised to work", "legally authorized to work",
      "legally authorised to work", "eligible to work", "right to work", "work authorization",
      "work authorisation", "permission to work"
    ], { type: "boolean", sensitivity: "legal" }),
    field("sponsorshipRequired", "Require visa sponsorship?", "Work authorization", [
      "require sponsorship", "requires sponsorship", "need sponsorship", "visa sponsorship",
      "immigration sponsorship", "employment sponsorship", "sponsor now or in the future",
      "will you now or in the future require sponsorship"
    ], { type: "boolean", sensitivity: "legal" }),
    field("visaStatus", "Visa / immigration status", "Work authorization", [
      "visa status", "immigration status", "work permit status", "authorization type",
      "authorisation type", "type of visa"
    ], { sensitivity: "legal" }),
    field("visaExpiryDate", "Visa / permit expiry date", "Work authorization", [
      "visa expiry date", "visa expiration date", "work permit expiry", "permit expiration"
    ], { type: "date", sensitivity: "legal" }),
    field("citizenship", "Citizenship / nationality", "Work authorization", [
      "citizenship", "nationality", "country of citizenship", "citizenship country"
    ], { sensitivity: "sensitive", excludes: ["country of residence"] }),
    field("securityClearance", "Security clearance", "Work authorization", [
      "security clearance", "clearance level", "active clearance", "government clearance"
    ], { sensitivity: "legal" }),
    field("minimumWorkingAge", "Meet minimum working age?", "Work authorization", [
      "at least 18", "18 years of age", "minimum working age", "legally old enough to work",
      "age requirement"
    ], { type: "boolean", sensitivity: "legal" }),

    field("earliestStartDate", "Earliest available start date", "Job preferences", [
      "earliest start date", "available start date", "date available", "availability date",
      "when can you start", "available from", "joining date"
    ], { type: "date", excludes: ["employment start date"] }),
    field("desiredJobTitle", "Desired job title", "Job preferences", [
      "desired job title", "preferred job title", "target job title", "role sought",
      "position desired"
    ], { excludes: ["current job title"] }),
    field("desiredSalary", "Expected / desired salary", "Job preferences", [
      "desired salary", "expected salary", "salary expectation", "expected compensation",
      "desired compensation", "salary requirements", "expected ctc", "desired pay"
    ], {
      type: "number",
      min: 0,
      step: 0.01,
      sensitivity: "sensitive",
      excludes: ["current salary"]
    }),
    field("desiredSalaryCurrency", "Expected salary currency", "Job preferences", [
      "desired salary currency", "expected salary currency", "compensation currency",
      "salary currency"
    ], { sensitivity: "sensitive" }),
    field("desiredSalaryPeriod", "Salary period", "Job preferences", [
      "salary period", "pay period", "compensation period", "per hour year month"
    ], { sensitivity: "sensitive" }),
    field("employmentType", "Preferred employment type", "Job preferences", [
      "employment type", "job type", "position type", "preferred employment type",
      "full time part time", "contract type", "employment preference"
    ]),
    field("workplacePreference", "Remote / hybrid / onsite preference", "Job preferences", [
      "workplace preference", "work arrangement", "remote preference", "work mode",
      "remote hybrid onsite", "office preference"
    ]),
    field("willingToRelocate", "Willing to relocate?", "Job preferences", [
      "willing to relocate", "open to relocation", "relocate", "relocation willingness"
    ], { type: "boolean" }),
    field("preferredLocations", "Preferred work locations", "Job preferences", [
      "preferred location", "preferred locations", "desired location", "location preference",
      "work location preference"
    ]),
    field("willingToTravel", "Willing to travel?", "Job preferences", [
      "willing to travel", "travel willingness", "open to travel", "ability to travel"
    ], { type: "boolean" }),
    field("travelPercentage", "Maximum travel percentage", "Job preferences", [
      "travel percentage", "percentage travel", "amount of travel", "travel required percent"
    ], { type: "number", min: 0, max: 100, step: 1 }),

    field("referralSource", "How did you hear about this job?", "Application details", [
      "how did you hear", "how did you find", "source", "application source",
      "referral source", "source of application", "where did you hear about us"
    ]),
    field("referrerName", "Employee referrer name", "Application details", [
      "referrer name", "employee referral name", "referring employee", "who referred you",
      "employee who referred"
    ]),
    field("formerEmployee", "Previously employed here?", "Application details", [
      "former employee", "previously employed", "worked here before", "employed by us before",
      "previous employment with company"
    ], { type: "boolean", sensitivity: "legal" }),
    field("formerEmployeeId", "Former employee ID", "Application details", [
      "former employee id", "previous employee id", "past employee number"
    ], { sensitivity: "sensitive" }),
    field("previouslyApplied", "Previously applied here?", "Application details", [
      "previously applied", "applied before", "prior application", "have you applied here before"
    ], { type: "boolean" }),
    field("relativeAtCompany", "Relative employed here?", "Application details", [
      "relative employed", "family member employed", "relative at company", "related to employee"
    ], { type: "boolean", sensitivity: "legal" }),
    field("conflictOfInterest", "Potential conflict of interest?", "Application details", [
      "conflict of interest", "potential conflict", "business conflict", "personal conflict"
    ], { type: "boolean", sensitivity: "legal" }),
    field("additionalInformation", "Additional information", "Application details", [
      "additional information", "additional comments", "other information", "comments",
      "anything else", "supporting statement"
    ], { type: "textarea" }),

    field("highestEducation", "Highest level of education", "Education", [
      "highest education", "highest level of education", "education level",
      "highest qualification", "highest degree"
    ]),
    field("schoolName", "Most recent school / university", "Education", [
      "school", "school name", "university", "university name", "college", "college name",
      "institution", "institution name", "educational institution"
    ], { excludes: ["employer", "company"] }),
    field("degree", "Degree / qualification", "Education", [
      "degree", "degree type", "qualification", "academic qualification", "education degree"
    ]),
    field("fieldOfStudy", "Field / major of study", "Education", [
      "field of study", "major", "major subject", "area of study", "discipline",
      "specialization", "specialisation", "course of study"
    ]),
    field("educationStartDate", "Education start date", "Education", [
      "education start date", "school start date", "degree start date", "institution start date"
    ], { type: "date", excludes: ["end date", "graduation"] }),
    field("educationEndDate", "Education end / graduation date", "Education", [
      "education end date", "school end date", "degree end date", "graduation date",
      "graduated date", "year acquired", "completion date"
    ], { type: "date", excludes: ["start date"] }),
    field("gpa", "GPA / grade", "Education", [
      "gpa", "grade point average", "grade", "score", "percentage", "academic result"
    ], { excludes: ["assessment score", "test score"] }),
    field("currentlyStudying", "Currently studying?", "Education", [
      "currently studying", "currently enrolled", "education in progress", "still attending"
    ], { type: "boolean" }),
    field("educationHistory", "Complete education history", "Education", [
      "education history", "academic history", "education details", "educational background",
      "complete education"
    ], { type: "textarea" }),

    field("recentEmployer", "Previous / most recent employer", "Work experience", [
      "previous employer", "most recent employer", "former employer", "employer name",
      "company name", "organization name", "organisation name"
    ], { excludes: ["current employer", "school", "university"] }),
    field("recentJobTitle", "Previous / most recent job title", "Work experience", [
      "previous job title", "most recent job title", "former job title", "role title",
      "position held", "title at company"
    ], { excludes: ["current job title", "desired job title"] }),
    field("recentWorkLocation", "Previous job location", "Work experience", [
      "work location", "employment location", "job location", "employer location"
    ], { excludes: ["preferred location"] }),
    field("recentWorkStartDate", "Previous job start date", "Work experience", [
      "work start date", "job start date", "employment from", "start date at company",
      "employment start"
    ], { type: "date", excludes: ["end date"] }),
    field("recentWorkEndDate", "Previous job end date", "Work experience", [
      "work end date", "job end date", "employment to", "end date at company",
      "employment end"
    ], { type: "date", excludes: ["start date"] }),
    field("recentResponsibilities", "Responsibilities / achievements", "Work experience", [
      "responsibilities", "job responsibilities", "role description", "job description",
      "duties", "work achievements", "work summary", "experience description"
    ], { type: "textarea" }),
    field("reasonForLeaving", "Reason for leaving", "Work experience", [
      "reason for leaving", "reason for departure", "why did you leave"
    ], { sensitivity: "sensitive" }),
    field("employmentHistory", "Complete employment history", "Work experience", [
      "employment history", "work history", "experience details", "professional experience details",
      "complete work experience"
    ], { type: "textarea" }),
    field("internships", "Internships", "Work experience", [
      "internships", "internship experience", "internship details"
    ], { type: "textarea" }),

    field("skills", "Skills", "Qualifications", [
      "skills", "key skills", "technical skills", "professional skills", "areas of expertise",
      "competencies", "skill set"
    ], { type: "textarea" }),
    field("languages", "Languages", "Qualifications", [
      "languages", "language skills", "spoken languages", "languages known"
    ], { type: "textarea", autocomplete: ["language"] }),
    field("certifications", "Certifications / licenses", "Qualifications", [
      "certifications", "certificates", "licenses", "licences", "professional certifications",
      "certifications and licenses"
    ], { type: "textarea" }),
    field("professionalSummary", "Professional summary", "Qualifications", [
      "professional summary", "career summary", "profile summary", "about you",
      "about yourself", "candidate summary", "personal statement"
    ], { type: "textarea" }),
    field("hobbies", "Interests / hobbies", "Qualifications", [
      "hobbies", "interests", "hobbies and interests", "outside interests"
    ], { type: "textarea" }),
    field("projects", "Projects", "Qualifications", [
      "projects", "project experience", "personal projects", "academic projects",
      "relevant projects"
    ], { type: "textarea" }),
    field("achievements", "Achievements / awards", "Qualifications", [
      "achievements", "awards", "awards and achievements", "accomplishments",
      "honors and awards"
    ], { type: "textarea" }),

    field("dateOfBirth", "Date of birth", "Sensitive information", [
      "date of birth", "birth date", "birthday", "dob"
    ], { type: "date", autocomplete: ["bday"], sensitivity: "sensitive" }),
    field("gender", "Gender", "Sensitive information", [
      "gender", "sex", "gender identity"
    ], { autocomplete: ["sex"], sensitivity: "sensitive" }),
    field("race", "Race", "Sensitive information", [
      "race", "racial identity"
    ], { sensitivity: "sensitive" }),
    field("ethnicity", "Ethnicity", "Sensitive information", [
      "ethnicity", "ethnic origin", "ethnic background"
    ], { sensitivity: "sensitive" }),
    field("veteranStatus", "Veteran status", "Sensitive information", [
      "veteran status", "protected veteran", "military veteran", "veteran"
    ], { sensitivity: "sensitive" }),
    field("disabilityStatus", "Disability status", "Sensitive information", [
      "disability status", "disability", "self identify disability", "disabled"
    ], { sensitivity: "sensitive" }),

    field("referenceName", "Reference name", "References", [
      "reference name", "referee name", "professional reference"
    ]),
    field("referenceEmail", "Reference email", "References", [
      "reference email", "referee email"
    ], { type: "email" }),
    field("referencePhone", "Reference phone", "References", [
      "reference phone", "referee phone", "reference contact number"
    ], { type: "tel" }),
    field("referenceRelationship", "Relationship to reference", "References", [
      "reference relationship", "relationship to reference", "relationship to referee"
    ])
  ];
});
