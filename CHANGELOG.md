# FormMate changes

## Version 0.13.0

- Added modular OpenAI and Anthropic connections alongside local and cloud
  Ollama.
- Added provider-specific endpoints, credentials, model discovery, consent and
  saved connection state.
- Added optional OpenAI embedding selection and a clear lexical-RAG fallback
  for Claude.
- Prevented provider switching from displaying stale models, credentials or
  connection badges from another provider.
- Added provider-state regression tests and anonymized all public demo/test
  fixtures.

## Version 0.11.10

- Replaced repeated red field-level Delete buttons with quiet, accessible
  trash-icon controls that retain a 40-pixel target and reveal their
  destructive styling only on interaction.
- Reworked Full legal name into a clean computed summary with a pencil action.
  FormMate still stores and synchronizes the same canonical value, while the
  manual editor and Reset to name parts action appear only when needed.
- Removed the Auto-connected label, permanent synchronization instructions and
  technical connected-address wording from the visible profile experience.
- Section headers now report saved details instead of exposing the number of
  fields in FormMate's schema, and the page-level count no longer pressures
  users to complete optional fields.
- Replaced the prominent Add field text button with a compact, accessible plus
  action and simplified nested subgroup cards into a calmer divider-based
  layout.

## Version 0.11.9

- Replaced the large AI pill on compact inputs with a 28-pixel circular
  sparkle control that docks outside the field whenever space is available.
- The control checks nearby interactive elements and automatically tries the
  opposite side, above or below before using a minimal inside fallback.
- Larger multi-line responses retain a labelled AI pill for discoverability.
- Added a quiet white-to-lavender finish, keyboard focus treatment, accessible
  label and a plain-language hover hint without changing any AI behaviour.

## Version 0.11.8

- Replaced conflicting provider and hidden-browser timeouts with one shared AI
  request policy. Local generation now has a consistent 300-second ceiling.
- Grounded motivation questions are generated independently, so one slow or
  invalid response cannot discard answers that already succeeded.
- Preserves successful partial results and records a per-field reason for
  timeout, missing evidence, invalid output or unsupported answers.
- Failed required or motivation questions receive one compact retry using the
  best two evidence sources, shorter page context and a smaller output budget.
- Each normal request now includes only evidence permitted for its question,
  reducing prompt size and preventing unrelated profile details from leaking
  into narrative answers.
- Local motivation answers are limited to a concise 60–100 word target, with
  separate response budgets for the normal and compact-retry paths.
- Motivation validation rejects unsupported personal-history language such as
  “I have seen” or “my passion” unless that claim exists in the permitted
  evidence.
- Timeout failures no longer retry the same request against the alternate
  localhost spelling before the compact field retry.
- The page summary now distinguishes slow AI, missing evidence and incomplete
  responses while keeping every successful direct or AI-filled value.

## Version 0.11.7

- Added strict signal priority: semantic HTML labels, accessibility labels,
  placeholders, field names and exact backend aliases are evaluated before any
  visual-position fallback.
- Prevented nearby labels from creating ambiguity for obvious fields such as
  First Name, Last Name, Address, City, Province and Postal Code.
- Portals that visibly show a label without technically connecting it to the
  input now test visual candidates in nearest-first order, so an adjacent First
  Name cannot make Last Name ambiguous.
- A meaningful question that does not match the private canonical dictionary is
  now sent to AI directly instead of borrowing another field's nearby meaning.
- Visual fallback remains available for portals that genuinely omit the field's
  technical label, including the previously fixed Cigna Skills layout.
- Strengthened the motivation prompt so professional summary, skills, projects,
  achievements or responsibilities make a required motivation question
  answerable instead of being silently omitted.
- Dropdown and radio direct matches are checked against their available options
  before they are accepted, so an incompatible profile value cannot silently
  consume the field.
- Safe minimum-experience questions are derived without AI; for example, a
  saved total of `2.7` deterministically answers `No` to a `3+ years` Yes/No
  question.

## Version 0.11.6

- Explicitly saved sensitive profile values such as desired salary now use the
  direct-match path; legal, consent and inferred sensitive answers remain
  blocked.
- AI questions are grouped into small motivation, narrative, choice and
  short-answer batches instead of sending every unanswered field to a small
  local model at once.
- Required or motivation questions omitted from an otherwise valid model
  response are retried individually and merged with accepted answers.
- Added exhaustive deterministic coverage for every canonical field alias.
- Added a motivation retrieval matrix covering organization, mission, sector,
  role and contribution wording while verifying scalar evidence stays excluded.
- Expanded the browser scenario to verify Desired Pay, manual-value priority,
  Skills, education dropdowns, two motivation answers and no form submission in
  one run.
- Before applying a slow AI response, FormMate now safely rebinds unanswered
  fields by normalized question and control type when a dynamic portal such as
  BambooHR has replaced its form elements.

## Version 0.11.5

- Prevented labels from earlier questions from being reused as deterministic
  matches for a later textarea.
- Added motivation-aware RAG retrieval that prioritizes professional summaries,
  skills, projects, achievements and relevant document evidence.
- Excluded isolated numeric and control-like profile values such as total years
  of experience from motivation-question evidence.
- Added a dedicated grounded-motivation answer format and prompt guidance for
  organization, mission and nonprofit-sector questions.
- Motivation answers with fewer than 12 words, isolated numbers, booleans or
  similar profile fragments are now rejected before any form field is changed.
- Increased structured-output space according to field type so narrative
  answers are not cut off by the local model's short default response budget.
- If a multi-question response is incomplete, FormMate now retries those
  questions separately and keeps any answers that pass evidence validation.
- A timed-out local request no longer repeats the same slow generation against
  an alternate spelling of the same local endpoint.
- Motivation prompts now require a natural first-person answer and prohibit
  internal phrases such as saved profile, professional summary, evidence keys,
  page context, model or AI.
- Added Noora Health-style regression cases for adjacent experience and
  motivation questions.

## Version 0.11.4

- Added geometry-based label association for portals whose visible field title
  and actual input live in distant nested containers.
- Dropdown prompts such as **Please Select** and **Choose an option** are now
  treated as unanswered even when the website gives the prompt a non-empty
  internal value.
- Native dropdown values now use the browser's native setter before input and
  change events, improving compatibility with controlled application forms.
- Added conservative dropdown equivalence for education levels and strong
  token matching for values such as **Data Science** and
  **Data Science and Analytics**.
- Expanded the browser harness with a deeply nested Cigna-style Skills field
  and non-empty Degree and Field-of-study dropdown placeholders.

## Version 0.11.3

- Added safe visual-label detection for job portals that show headings such as
  **SKILLS:** without connecting them to the underlying form control.
- Skills saved in the reusable profile now fill those visually labelled fields
  through the fast direct-match path before AI is considered.
- Expanded RAG skill-question retrieval for wording such as tools,
  technologies, skill set and tech stack.
- Added regression coverage for the Cigna/Phenom-style skills layout and for
  retrieving the saved Skills evidence for an open-ended tools question.

## Version 0.11.2

- Replaced raw provider, JSON parsing, timeout and connection errors in the
  on-page assistant with short user-friendly explanations.
- Changed the empty-result title from **Nothing safe to fill** to contextual
  language such as **A few details need you**, **Everything is already filled**
  or **We couldn’t finish this time**.
- Technical details are now written only to developer logs and are never
  displayed in the form-filling card.
- Simplified the per-field AI editor’s progress, success, privacy and error
  messages so they describe what the person can do next.
- Added regression coverage for incomplete AI JSON responses.

## Version 0.11.1

- Replaced the permanently expanded **Fill this page** pill with a compact
  circular FormMate button.
- The label expands on hover and keyboard focus, then returns to the circle
  when the pointer leaves.
- Added pointer dragging with a movement threshold, nearest-edge snapping and
  viewport boundaries.
- The launcher keeps the F anchored while its label expands toward available
  page space.
- The vertical location and chosen edge are saved locally and restored on
  future application pages.
- The result card now opens on the same side and near the saved position.
- Replaced the dark solid surface with a white, glassy lavender gradient,
  purple-tinted border and softer layered shadow.
- Added grab/grabbing feedback, touch-safe pointer handling and reduced-motion
  behavior.

## Version 0.11.0

- Replaced the long popup review workflow with a compact assistant directly on
  application pages.
- Added a one-click **Fill this page** control that appears when a page contains
  a usable form.
- Safe deterministic matches now fill immediately; no separate **Fill approved
  fields** step is required.
- Added per-field three-dot progress indicators while the grounded RAG pass is
  preparing an answer, followed by short Profile or AI completion marks.
- Added a compact result card with Profile, AI and Kept counts.
- Added **Review**, **Undo**, **Stop** and **Done** controls.
- Undo is transactional: it removes only unchanged FormMate values and
  preserves any field the user edited afterward.
- Existing page values remain the highest priority, including values entered
  before or during a FormMate run.
- Sensitive and legal fields remain excluded from automatic AI filling.
- Native dropdowns and radio options continue to use validated available
  choices.
- FormMate never clicks or invokes an application Submit button.
- Added reduced-motion support, keyboard focus styles, polite live status
  announcements and 42–46 px interaction targets.
- Simplified the toolbar popup into a compact fallback for starting the same
  on-page experience or opening the profile.
- Added a browser regression harness covering text fields, dropdowns, user
  priority, AI filling, no submission, Undo, and protection of post-fill edits.

## Version 0.10.1

- Fixed the **Save profile** button appearing unresponsive when an invalid
  field was inside a collapsed profile section.
- FormMate now takes control of profile validation before Chrome can block the
  submit event.
- Saving opens the correct section, scrolls to the first invalid field, focuses
  it and shows the exact problem both inline and in the Save status.
- Added explicit step validation for decimal experience, whole-number travel
  percentage and salary amounts with at most two decimal places.
- Added a visible Saving state and a timestamped success confirmation.
- Storage and stale-extension-tab errors are now caught and explained. If the
  extension was reloaded while the profile tab remained open, FormMate tells
  the user to close the old tab and reopen **Edit my profile**.
- Added Save-flow regression coverage for valid data, hidden invalid data and
  extension-context failure.

## Version 0.10.0

- Reorganized all 95 canonical profile fields into smaller connected groups
  without changing their stored keys or deterministic matching behavior.
- Added automatic Full legal name generation from first, middle, last name and
  suffix, with an explicit manual override/reset control.
- Added a connected formatted-address preview while retaining separate address
  components for accurate portal matching.
- Fixed Total years of experience so decimal values such as `2.7` are accepted.
- Converted current and expected salary amounts to decimal-capable numeric
  fields and visually linked them to currency and pay-period fields.
- Added field-specific limits and validation for experience, travel percentage,
  salaries, currency codes, calling codes, phone numbers, emails, URLs and
  country-aware postal codes.
- Audited all eight canonical date fields, added explicit roles, calendar
  limits, start/end checks and non-blocking expiry/availability warnings.
- Added connected consistency warnings for compensation, travel and education
  status.
- Detects custom fields such as `CTC` that duplicate canonical fields and
  offers a safe value-preserving Merge action.
- Prevents new duplicate field, section and subheader names in quick-add and
  Customize fields workflows while allowing repeated names in separate nested
  groups such as Family member 1 and Family member 2.
- Added section and connected-group context to saved-profile RAG evidence for
  more precise retrieval and clearer evidence labels.
- Added a modular `profile-intelligence` layer plus unit and real-browser
  regression coverage.

## Version 0.9.1

- Fixed repeated unsafe suggestions such as `Unlabelled field → Arts`.
- AI candidates now require a meaningful human-readable label, ARIA label,
  fieldset legend, nearby question or useful placeholder.
- Generic labels such as `Unlabelled field`, `Input`, `Field`, `Response` and
  `Unknown` are excluded before retrieval or model invocation.
- Controls whose apparent label consists only of their dropdown choices are
  also excluded.
- Equivalent controls inside the same logical question container are
  deduplicated before the RAG request.
- The grounding layer independently rejects low-information and duplicate
  questions even if a portal bypasses the content-script check.
- Added a real-browser regression reproducing four unlabelled controls and two
  duplicate question controls.

## Version 0.9.0

- Replaced the all-profile AI prompt with per-question retrieval-augmented
  generation (RAG).
- Added a bounded local knowledge store for sanitized résumé evidence chunks.
- Résumé import now creates or updates the local RAG index.
- Added BM25-style lexical retrieval with query expansion for common
  application questions.
- Added optional semantic retrieval through Ollama `/api/embed`.
- Added a separate optional embedding-model selector and persistent document
  embedding cache.
- Added the exact form question, nearby helper text, choices, page title,
  headings and bounded job-description context to the RAG request.
- Page/form content is marked as untrusted relevance context and cannot be used
  as applicant evidence.
- Each field receives its own permitted retrieved-evidence key list.
- Added exact evidence-quote validation and prevented a field from citing
  evidence retrieved for a different question.
- Added numeric hallucination rejection and validators for URLs, emails,
  telephone numbers, dates, numbers, maximum lengths and native choices.
- Kept temperature at zero, disabled thinking, reused model keep-alive and
  capped each field and request evidence budget for faster output.
- Semantic retrieval automatically falls back to lexical retrieval if the
  embedding model becomes unavailable.
- Clearing the profile now also removes imported résumé knowledge.
- Added unit and real-browser coverage for document sanitization, chunking,
  retrieval, embeddings, prompt context and evidence validation.

## Version 0.8.1

- Added a visible Delete button to the right of every standard and custom
  profile field.
- Deleting a field asks for confirmation and removes only that field's saved
  value.
- Deleted standard fields can still be restored from Customize fields.
- Added a **+ Add field** button to every profile section header.
- Added a compact inline editor for the new field's name and input type.
- Values already loaded or typed in other fields are preserved when the profile
  structure changes.
- Added real-browser regression coverage for direct add, delete and restore
  controls across standard and custom fields.

## Version 0.8.0

- Added a visual profile-structure builder for nontechnical users.
- Added custom section headers, optional subheaders and nested fields.
- Added short text, long text, number, date, yes/no, email, phone and URL
  custom field types.
- Custom headers, subheaders and field names can be renamed.
- Custom field identifiers remain stable after a rename, preserving their
  saved values.
- Added confirmed deletion for custom fields, subheaders and whole sections;
  saved values inside deleted items are removed.
- Standard profile fields can be hidden and restored.
- Custom fields now participate in deterministic form matching.
- Custom non-sensitive values are included in the safe AI knowledge base.
- Added responsive mobile layouts and browser regression coverage for the full
  add, rename, save, hide, restore and delete workflow.

## Version 0.7.0

- Added the priority order: existing page value, direct profile match, then
  profile-grounded AI suggestion.
- Fields containing text, a selected dropdown option, a selected radio option
  or a checked checkbox are excluded before deterministic and AI matching.
- Added a second existing-value check immediately before filling so FormMate
  never overwrites something entered after the scan.
- Added the count of preserved existing values to the review summary.
- The completion message reports values preserved between scan and fill.
- Reduced AI usage by excluding already answered fields before creating the AI
  request.
- Added browser regression coverage for manual text values, late edits and
  preselected radio choices.

## Version 0.6.1

- Fixed MiniMax M3 Cloud connection tests that incorrectly reported an empty
  response.
- MiniMax emits reasoning tokens even when `think: false`; the earlier eight
  token test budget ended before the visible `OK` answer.
- Increased the harmless connection-test budget to 64 tokens.
- Added a larger bounded cloud-generation budget so reasoning does not truncate
  the final profile-answer JSON.
- Verified a real MiniMax Cloud connection and a validated dropdown suggestion
  through the local Ollama API in about 2.3 seconds each.

## Version 0.6.0

- Added optional `minimax-m3:cloud` selection through the local Ollama app.
- Added an explicit cloud-data confirmation that is required before a cloud
  model can be saved or used.
- Added a small cloud-model connection test before enabling cloud mode.
- Kept deterministic matching local and continued excluding sensitive/legal
  questions from the automatic AI second pass.
- Added a prompt-only JSON fallback for cloud models because Ollama Cloud does
  not currently support enforced structured-output schemas.
- Kept confidence, evidence-key, dropdown-option and browser-side validation
  for cloud responses before suggestions enter the approval list.
- Preserved the existing structured-output schema for local Ollama models.

## Version 0.5.1

- Reduced local-AI scan latency by asking for only evidence-grounded answers
  instead of requiring a null response for every unanswered field.
- Combined up to 30 safe fields into one compact request instead of making
  several sequential model calls.
- Added a bounded output-token budget for faster structured responses.
- Marked the smallest installed Ollama model in the model selector.
- Reduced the two-field `llama3.2:latest` validation case from about 26 seconds
  to about 12 seconds on the current computer.

## Version 0.5.0

- Added a second pass to the existing **Scan this form** workflow.
- Direct deterministic matches still run first and remain the highest priority.
- Safe empty fields can now be sent to the connected local Ollama model together
  with non-sensitive information from the saved reusable profile.
- Added structured JSON responses with evidence keys, confidence validation and
  a strict no-invention prompt.
- AI returns no answer when the saved profile does not contain enough evidence.
- Added AI selection for native dropdown and radio options; only exact choices
  found on the page are accepted.
- Added a second browser-side validation before any AI suggestion is registered.
- AI suggestions appear separately in the existing review list, are unchecked
  by default and are filled only after the user selects them.
- Sensitive, legal, consent, signature, upload, CAPTCHA and similar questions
  are excluded from AI inference.
- Profile values and form details are sent only to the configured local Ollama
  endpoint in this release.

## Version 0.4.4

- Fixed Chrome address-space classification for local Ollama.
- The foreground connection request now declares `loopback`, matching
  `127.0.0.1` and `localhost`, instead of the broader `local` address space.
- Background model and generation requests also declare the loopback address
  space.
- Background Ollama calls now run through a hidden extension document because
  current Chromium service workers cannot establish the first loopback
  connection reliably.
- Verified the original failure in a real Chromium extension session.
- Verified the corrected request against the installed `llama3.2:latest`
  endpoint in a real Chromium extension session.

## Version 0.4.3

- Moved the first Ollama connection test into the visible settings page.
- Added Chrome Local Network Access permission prompting with
  `targetAddressSpace: "local"`.
- Added clear instructions to choose **Allow** in Chrome's permission prompt.
- Kept AI generation in the background only after the extension origin has
  received local-network permission.
- Added a separately testable foreground local-network client module.

## Version 0.4.2

- Fixed Chrome host permission matching for Ollama.
- Replaced port-specific permission patterns with Chrome's documented
  `http://localhost/*` and `http://127.0.0.1/*` match patterns.
- This allows the extension service worker to call Ollama on port `11434`.

## Version 0.4.1

- Fixed local model discovery by automatically trying both `127.0.0.1` and
  `localhost`.
- Changed the default Ollama endpoint to the explicit IPv4 loopback address.
- Automatically tests Ollama and loads installed models when the AI panel opens.
- Added automated coverage for local-endpoint fallback.

## Version 0.4.0

- Added a modular AI provider architecture.
- Added a local Ollama provider using the official tags and chat APIs.
- Added a Manifest V3 background service for AI requests.
- Added **+ Add AI** configuration UI.
- Added endpoint connection testing and installed-model selection.
- Added exact Chrome-extension origin setup guidance for Ollama.
- Added a small AI button for focused text fields after form scanning.
- Added instruction, generated preview, editable preview and explicit Apply
  stages.
- Added strict prompts that preserve facts and prohibit invented experience.
- Added cleanup for common model introductions and markdown fences.
- Verified the real `llama3.2:latest` model through the local Ollama API.
- Added automated Ollama-provider tests.

## Version 0.3.1

- Fixed PDF extraction so page rows and columns are preserved.
- Added extraction of embedded PDF hyperlinks.
- Added deterministic location, current employer, current title, work location,
  current employment date, GPA and education completion-date extraction.
- Added complete employment history, education history, internships, projects
  and achievements profile fields.
- Increased the universal dictionary to 95 fields and 494 aliases.
- Verified extraction against the user's two-page résumé.

## Version 0.3.0

- Added local résumé import for PDF, DOCX, TXT, PNG, JPG, WEBP and BMP files.
- Added PDF.js for extracting text from normal PDF files.
- Added Mammoth for extracting text from Word DOCX documents.
- Added Tesseract.js and a bundled English model for offline OCR.
- Automatically uses OCR when a PDF page contains almost no selectable text.
- Added deterministic extraction for email, phone, professional URLs, likely
  name, experience duration, profile summary, skills, education,
  certifications, languages and labelled profile values.
- Added a review screen with confidence levels.
- Existing profile information is not overwritten automatically.
- Résumé data remains local and is not sent to a server or AI provider.
- Added automated tests for the résumé parser.

## Version 0.2.0

- Expanded the profile from 13 basic fields to 89 canonical fields.
- Added 466 deterministic aliases used by job-application systems.
- Added Identity, Contact, Address, Online Profiles, Current Employment, Work
  Authorization, Job Preferences, Application Details, Education, Work
  Experience, Qualifications, Sensitive Information and References sections.
- Added strict conflict rules for first/last/full name, current/desired salary,
  current/desired title, current/previous employer and start/end dates.
- Added support for standard HTML autocomplete field names.
- Added support for dropdowns, radio buttons and checkboxes.
- Sensitive and legal fields are unchecked by default during review.
- Added validation that blocks identical first and last names.
- Added automated tests for the deterministic matcher.
- Added a research and validation document.

## Version 0.1.0

- Created the first installable Chrome/Edge extension.
- Added local profile storage.
- Added basic deterministic matching.
- Added review before filling.
- Prevented automatic form submission.
