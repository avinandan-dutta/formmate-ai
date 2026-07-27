# FormMate AI

FormMate is a human-reviewed form-filling browser extension. Version `0.13.0`
contains deterministic matching plus a grounded résumé/profile RAG second pass:

- A locally saved reusable profile
- 95 canonical job-application fields
- 494 known label aliases
- Strict conflict rules for similar fields
- Local PDF, DOCX, text and image résumé import
- Offline OCR for scanned résumés
- Modular Ollama, OpenAI and Anthropic integrations
- Per-field AI rewriting with preview and approval
- Per-question retrieval from relevant profile and résumé evidence chunks
- Safe page/form context for job relevance without treating it as applicant evidence
- Optional semantic retrieval using Ollama or OpenAI embeddings
- Strict evidence-key, evidence-quote, confidence and output-format validation
- Conservative rejection of unlabelled, generic and duplicated AI questions
- AI choice selection for native dropdown and radio fields
- Explicit data-sharing consent for every cloud AI provider
- Existing page values always take priority over profile and AI suggestions
- Editable profile sections, subheaders and custom fields
- Connected profile groups for names, addresses, dates and compensation
- Automatic full legal name generation with a manual override
- Decimal experience and salary values with field-specific validation
- Safe duplicate-custom-field detection and merging
- Section/group context attached to profile evidence for cleaner RAG retrieval
- A right-side Delete control for every profile field
- A quick **+ Add field** control in every profile section
- Custom profile fields participate in deterministic matching and AI grounding
- A one-click assistant directly on application pages
- A draggable circular launcher that expands on hover and remembers its edge
- Automatic safe profile and AI filling with per-field progress
- Review and safe Undo controls after filling
- No automatic submission

If you are not a developer, begin with **`START-HERE.md`**. It contains
click-by-click instructions and explanations in plain language.

## Install in Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode** in the top-right corner.
3. Select **Load unpacked**.
4. Choose this `formmate-extension` folder.
5. Pin **FormMate AI** from the browser's Extensions menu.

## Install in Microsoft Edge

1. Open `edge://extensions`.
2. Turn on **Developer mode**.
3. Select **Load unpacked**.
4. Choose this `formmate-extension` folder.

## First test

1. Select the FormMate toolbar icon.
2. Select **Edit my profile**, enter a few details, and save.
3. Refresh an open application page, or open a new one.
4. Select the floating **Fill this page** button.
5. Wait for the small dots beside fields that need AI.
6. Use **Review** to inspect the completed fields.
7. Correct anything necessary, then submit the application yourself.

## Updating an installed development version

1. Open `chrome://extensions`.
2. Find FormMate AI and select the circular **Reload** icon.
3. Open FormMate and select **Edit my profile**.
4. Save or import your profile information.

The browser popup remains as a compact fallback. Select **Fill this page** there
if the floating button is not visible.

## Connected and validated profile

Built-in fields are displayed in smaller connected groups without changing
their canonical keys, so deterministic matching and saved profiles remain
backward-compatible. For example:

- First, middle, last name and suffix build **Full legal name** automatically.
- Address parts produce a connected address preview.
- Current compensation is one numeric amount plus its 3-letter currency code.
- Expected compensation is amount plus currency plus yearly/monthly/hourly period.
- Total experience accepts decimals such as `2.7`.
- Travel percentage accepts only `0` through `100`.
- All eight date fields have an explicit date role, and related start/end dates
  are checked together.
- Email, URL, phone, country calling code, postal code and currency fields have
  format-aware validation.

If an existing custom field such as `CTC` represents a built-in field, FormMate
shows the duplicate and offers **Merge**. The value is moved into the canonical
field before the duplicate is removed. New duplicate names are blocked in both
the quick-add control and profile builder.

## Customize the profile structure

1. Open **Edit my profile** and select **Customize fields**.
2. Enter a section header such as `Family members`, then select **Add section**.
3. Inside it, add an optional subheader such as `Family member 1`.
4. Add fields such as `Name`, `Age` or `Relationship`, choosing the correct
   input type for each one.
5. Select **Close**, enter the values in the new profile fields, then select
   **Save profile**.

Custom section, subheader and field names can be edited at any time. A custom
field keeps the same saved value when its name changes. Deleting a field,
subheader or section asks for confirmation and removes the values inside it.
Standard fields can be hidden and restored from the same builder.

For faster editing, every profile field also has a **Delete** button on its
right side and every section header has **+ Add field**. A deleted standard
field can be restored later from **Customize fields**.

## Import a résumé

1. Open FormMate and select **Edit my profile**.
2. Choose a PDF, DOCX, TXT, PNG, JPG, WEBP or BMP résumé.
3. Select **Read résumé**.
4. Review the detected information and its confidence.
5. Select the correct suggestions.
6. Add them to the profile and select **Save profile**.

PDF.js, Mammoth and Tesseract.js are bundled with the extension. Document and
OCR processing runs locally. FormMate also saves sanitized, bounded résumé
evidence chunks in local extension storage for RAG. Re-import a résumé after
upgrading from an earlier version so this knowledge index can be created.

## How the grounded RAG pass works

1. FormMate keeps existing page values.
2. It fills exact deterministic matches from the reusable profile.
3. For each remaining safe empty question, it retrieves only the most relevant
   connected profile groups and résumé chunks.
4. The model receives the exact form question, nearby instructions, choices,
   safe job-page context and the retrieved evidence.
5. The response must cite allowed evidence keys and exact source quotes.
6. FormMate rejects unsupported numbers, invalid formats, unknown choices,
   weak confidence, unlabelled controls, duplicated logical questions and
   answers that cite unrelated evidence.
7. Valid grounded answers fill automatically, with Review and Undo available
   before the user submits the application.

Lexical retrieval works without an extra model. Semantic retrieval is optional
and can use Ollama's local `/api/embed` endpoint or an embedding model available
to an OpenAI API account. Claude uses the lexical retriever. Stored document
embeddings are reused on later scans.

## Connect Ollama

See `docs/OLLAMA-SETUP.md` for beginner-friendly Windows instructions.
Local Ollama does not need an API key, but Ollama must allow the exact Chrome
extension origin.

To test with `demo-form.html`, open the extension details page and enable
**Allow access to file URLs**, then open the demo file in Chrome or Edge.

## Privacy in this version

Profile data, sanitized résumé chunks and optional embeddings are stored using
the browser's local extension storage. FormMate sends retrieved non-sensitive
evidence, specific safe questions and bounded page context only to the AI
provider that the user explicitly connects. Ollama can remain fully local.
OpenAI, Anthropic and Ollama Cloud require an explicit data-sharing
confirmation. Clearing the profile also removes imported résumé knowledge.

## Planned milestones

1. Deterministic profile and safe form filling — complete
2. Universal field dictionary and strict conflict rules — complete
3. Resume upload and structured extraction — complete
4. Modular Ollama, OpenAI and Anthropic providers — complete
5. Editable profile hierarchy and custom deterministic fields — complete
6. Learned aliases from user corrections
7. Provider-specific credentials, model discovery and consent — complete
8. Profile-grounded AI suggestions for safe empty fields — complete
9. Additional document-grounded sources and portal-specific dropdown modules

## License

FormMate's original source code is available under the
[MIT License](LICENSE). Bundled third-party libraries and data files remain
under their respective licenses. See
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) and the license files inside
`vendor/`.
