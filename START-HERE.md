# Start here — FormMate

You do not need programming experience to test FormMate.

## Where is the extension?

The folder named `formmate-extension` is the extension. Do not select one of
the smaller folders inside it when installing.

The most important files are:

- `manifest.json` — tells Chrome that this folder is an extension
- `popup` — the small window shown when you click FormMate
- `options` — your reusable profile screen
- `shared/field-schema.js` — the universal field dictionary
- `demo-form.html` — a safe form for testing

You do not need to open or edit these code files.

## Update the version already installed in Chrome

Do this whenever the FormMate folder is updated:

1. Open Chrome.
2. Type `chrome://extensions` in the address bar.
3. Press Enter.
4. Find the card named **FormMate AI**.
5. Click the circular **Reload** arrow on that card.
6. Close any old **FormMate — My profile** tab. It belongs to the previous
   extension version and cannot save after a reload.
7. Click FormMate AI and open **Edit my profile** again.
8. Refresh any job-application page that was already open.

You do not need to remove and reinstall the extension.

The version displayed on the card should now be `0.13.0`.

## Connect local AI

FormMate can now connect to Ollama running on this computer.

1. Open **Edit my profile**.
2. Click **+ Add AI**.
3. Open **Ollama connection help**.
4. Copy and run the one-time Windows setup command.
5. Restart Ollama.
6. Test the connection.
7. Choose `llama3.2:latest`.
8. Click **Save and enable AI**.

Full beginner instructions are in `docs/OLLAMA-SETUP.md`.

## Optional faster Ollama Cloud model

Use this only if you accept sending safe AI context to Ollama Cloud:

1. Open the Ollama application and sign in.
2. Select `minimax-m3:cloud` once in Ollama.
3. Open FormMate and select **Edit my profile**.
4. Open **AI connected** and click **Test connection**.
5. Choose **MiniMax M3 — Ollama Cloud**.
6. Read and tick the cloud data-sharing confirmation.
7. Click **Save and enable AI**.

FormMate tests the selected cloud model before saving. Deterministic matching
stays local, and sensitive/legal questions remain excluded from the automatic
AI second pass.

## Import your résumé

1. Click the FormMate icon.
2. Click **Edit my profile**.
3. At the top of the profile page, find **Import information from your résumé**.
4. Click **Choose File**.
5. Choose a PDF, DOCX, TXT, PNG, JPG, WEBP or BMP file.
6. Click **Read résumé**.
7. Wait while FormMate reads it. OCR can take one or two minutes.
8. Review every detected value and untick anything incorrect.
9. Click **Add selected details to profile**.
10. Check the profile fields and click **Save profile**.

PDF, Word and OCR extraction happens inside the extension. Sanitized résumé
chunks stay in local extension storage. If you enable semantic retrieval, those
chunks are processed by the optional local Ollama embedding model.

Version `0.13.0` also builds a sanitized local résumé knowledge index for the
grounded AI pass. If you imported your résumé in an older version, import it
once again after reloading `0.13.0`.

To test without using a personal document, choose the included
`demo-resume.txt` file.

## Correct your saved name

Your earlier test showed a full name in both name fields. Correct the stored
profile before testing again:

1. Click the puzzle-piece icon near the top-right of Chrome.
2. Click **FormMate AI**.
3. Click **Edit my profile**.
4. Enter only your given name in **First / given name**.
   Example: `Jordan`
5. Enter only your family name in **Last / family name**.
   Example: `Lee`
6. Check **Full legal name**. FormMate now builds it automatically from the
   connected name parts. Use **Use name parts** if you previously overrode it.
7. Click **Save profile**.

FormMate now blocks scanning if the saved first and last names are identical.

## Review the newly organized profile

After reloading version `0.13.0`:

1. Open **Edit my profile**.
2. Open **Identity** and check the automatically connected full legal name.
3. Open **Address** and check the combined address preview.
4. Open **Current employment** and enter experience such as `2.7`.
5. Keep salary as a numeric amount and put `INR`, `USD` or another 3-letter
   code in the connected currency field.
6. If a custom **CTC** field is shown as a duplicate, click **Merge**. FormMate
   keeps its value and removes only the duplicate field.
7. Correct any red validation message. Amber messages are review warnings and
   do not stop you from saving.
8. Click **Save profile**.

## Add information to your profile

The profile is divided into sections. Start with:

1. Identity
2. Contact
3. Address
4. Online profiles
5. Current employment
6. Education
7. Work experience
8. Qualifications

Leave anything unknown or unnecessary empty. You can return later.

Fields marked **Sensitive** or **Review every time** are optional. FormMate
does not select these fields automatically in the review screen.

## Add your own sections and fields

You can create information that is not included in the standard profile. For
example, create a family-member hierarchy:

1. Open **Edit my profile**.
2. Click **Customize fields**.
3. Type `Family members` under **New section header** and click **Add section**.
4. In the new section, type `Family member 1` and click **Add subheader**.
5. Add a `Name` field with **Short text**.
6. Add an `Age` field with **Number**.
7. Add more fields such as `Relationship` in the same way.
8. Click **Close**.
9. Enter the family-member information in the new profile section.
10. Click **Save profile**.

You can rename custom headers, subheaders and fields later without losing the
saved field value. Deleting a field, subheader or whole section removes its
saved values only after you confirm the warning.

To remove a standard field from your profile, open **Hide or restore standard
fields**, choose the field and click **Hide field**. This also removes its saved
value. Use **Restore** if you want the empty standard field back later.

Custom fields are used by FormMate in the same priority order as standard
fields: existing page value first, direct matching second, and AI only for a
remaining safe unanswered question.

### Faster controls inside each section

- Click **+ Add field** beside a section name to add a field directly to that
  section.
- Enter the field name, select its type, then click **Add**.
- Click **Delete** on the right side of any field to remove it and its saved
  value after confirmation.
- A deleted standard field can be brought back from **Customize fields** →
  **Hide or restore standard fields**. It returns empty.

## Test FormMate safely

### Option A — use a real form

1. Open a job application page.
2. Find the floating **Fill this page** button near the bottom-right corner.
3. Click it once.
4. FormMate immediately keeps anything already typed and fills safe direct
   profile matches.
5. Small three-dot indicators appear beside remaining fields while AI checks
   your saved profile and résumé evidence.
6. When it finishes, click **Review** to move through the fields FormMate
   changed.
7. Correct anything necessary, then submit the application yourself.

If the floating button is not visible, click the FormMate toolbar icon and then
click **Fill this page**. This opens the same small assistant on the webpage.

The floating FormMate button stays as a small **F** circle. Hover over it to
reveal **Fill this page**. To move it, drag the circle and release it anywhere;
it snaps to the nearest edge and remembers that position on future pages.

FormMate's priority order is:

1. Keep any value already present on the page.
2. Use a direct saved-profile match for an empty field.
3. Ask the selected AI only for remaining safe empty fields.
4. Fill only evidence-grounded, format-valid AI answers.
5. Let you review or undo FormMate's changes before you submit.

The AI step now uses RAG. For each unanswered safe field, FormMate retrieves
only relevant profile and résumé chunks. It sends the exact question, nearby
instructions, available choices and safe job-page context to the model. Page
context can guide relevance, but it is not allowed to become a fact about you.

Answers are rejected when they cite unrelated evidence, invent a number, use
the wrong field format, choose an option that does not exist, or have weak
confidence.

FormMate also excludes controls that have no meaningful visible question.
Generated portal controls labelled only “Unlabelled field”, “Input” or “Field”
are never sent to AI. Equivalent duplicated controls inside the same logical
question are scanned only once.

FormMate never changes a field that already has a value. If you edit a filled
field and then click **Undo**, your edited value is also preserved.

FormMate never presses the final Submit button.

### Option B — use the included test form

1. Open `chrome://extensions`.
2. Click **Details** on the FormMate card.
3. Enable **Allow access to file URLs** if Chrome shows that option.
4. Open `demo-form.html` from this folder.
5. Click **Fill this page** on the demo page.

## What the messages mean

### “Please correct your profile”

Open **Edit my profile** and correct the name fields. First name, last name and
full name have different meanings.

### “No safe matches yet”

FormMate did not find a sufficiently reliable match. This is intentional. An
empty field is safer than putting personal information into the wrong field.

### “The page changed while FormMate was working.”

Refresh the webpage and click **Fill this page** again.

### FormMate does not appear after an update

Open `chrome://extensions`, reload FormMate, and refresh the webpage.

## Privacy in the current version

- Profile data is stored locally in Chrome's extension storage.
- AI is optional and stays disabled until you connect a provider.
- Deterministic form filling and résumé text extraction do not require AI.
- If an optional local embedding model is selected, sanitized résumé chunks are
  sent to that local Ollama embedding model when the index is created.
- When you explicitly click **Generate preview**, only that field's current
  text, its label and your instruction are sent to your local Ollama process.
- When AI is enabled and you click **Fill this page**, only retrieved
  non-sensitive evidence, safe questions and bounded page context are sent to
  local Ollama for the RAG pass. Only evidence-grounded, format-valid answers
  are filled, and you can review or undo them before submitting.
- Nothing is sent to an online AI service unless you explicitly select OpenAI,
  Anthropic or an Ollama Cloud model and confirm the cloud-data notice. In
  cloud mode, only safe retrieved evidence, page context and form questions are
  sent; sensitive and legal fields stay excluded.
- FormMate does not submit applications.
- You can erase the saved profile with **Clear profile**.

## Current development status

Completed:

- Installable Chrome/Edge extension
- Locally saved profile
- 95 canonical application fields
- 494 deterministic field-name aliases
- Strict conflict protection
- Automatic safe filling with Review and Undo before submission
- Text, dropdown, radio and checkbox support
- Local PDF text extraction
- Local Word DOCX extraction
- Local OCR for scanned PDFs and résumé images
- Deterministic résumé section and contact-information parsing
- Modular Ollama, OpenAI and Anthropic providers
- AI connection and model-selection screen
- Per-field AI rewrite button with preview and approval
- Profile-grounded AI second pass for safe unanswered fields
- AI selection from real native dropdown and radio options
- Optional MiniMax Ollama Cloud mode with explicit consent
- Manual and existing page values protected before and during every fill run
- Editable profile sections, subheaders and custom fields
- Hide and restore controls for standard profile fields
- Custom fields included in deterministic matching and safe AI grounding
- Sanitized local résumé knowledge store and evidence chunking
- Hybrid lexical/optional semantic RAG retrieval
- Per-question prompt context and prompt-injection boundary
- Evidence quote, confidence and field-format validation

Next:

- Remember a new field after the user answers it once
- Validate the dictionary against a 100+ form test corpus
- Add more optional AI provider modules
- Add portal-specific support for custom ARIA dropdown widgets
