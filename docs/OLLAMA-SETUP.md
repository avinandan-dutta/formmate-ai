# Connect FormMate to Ollama on Windows

FormMate version `0.9.1` supports local Ollama, optional semantic RAG embeddings
and optional Ollama Cloud models.
No API key is required when FormMate connects through the local Ollama app.

The computer used to build this version already has:

- Ollama running in the background
- Local API at `http://127.0.0.1:11434` (with automatic `localhost` fallback)
- Model `llama3.2:latest`

## Step 1 — reload FormMate

1. Open Chrome.
2. Enter `chrome://extensions` in the address bar.
3. Find **FormMate AI**.
4. Click the circular **Reload** arrow.
5. Confirm the version is `0.9.1`.

## Optional: use MiniMax M3 on Ollama Cloud

1. Open the Ollama application and sign in to an Ollama account.
2. Choose `minimax-m3:cloud` once so Ollama can prepare the cloud model.
3. Return to FormMate's AI settings and click **Test connection**.
4. Select **MiniMax M3 — Ollama Cloud**.
5. Read and tick the cloud data-sharing confirmation.
6. Click **Save and enable AI**.

The extension still calls `http://127.0.0.1:11434`; the signed-in Ollama app
authenticates and forwards cloud-model requests. FormMate does not store an
Ollama password or cloud API key.
6. Refresh any job-application tab that was already open.

Do not remove the extension.

## Step 2 — permit this extension in Ollama

Ollama requires browser-extension origins to be explicitly allowed.

1. Click the FormMate toolbar icon.
2. Click **Edit my profile**.
3. Click **+ Add AI**.
4. Open **Ollama connection help**.
5. Click **Copy setup command**.
6. Open the Windows Start menu.
7. Search for **Command Prompt** and open it.
8. Paste the copied command.
9. Press Enter.
10. Wait for the success message.
11. Close Command Prompt.
12. Find Ollama in the Windows system tray.
13. Quit Ollama.
14. Open Ollama again from the Windows Start menu.

The copied command uses the exact FormMate extension ID. It is safer than
allowing every installed browser extension.

## Step 3 — connect the model

1. Return to FormMate's **Add AI** panel.
2. Keep Provider set to **Ollama — local computer**.
3. Keep the endpoint as `http://127.0.0.1:11434`.
4. Click **Test connection**.
5. When Chrome asks for local-network access, click **Allow**.
6. Choose `llama3.2:latest`.
7. Click **Save and enable AI**.

The status should become **Connected · llama3.2:latest**.

## Optional: enable semantic RAG retrieval

FormMate already has fast lexical RAG and does not require another model. For
semantic similarity retrieval:

1. Open Command Prompt.
2. Run:

```text
ollama pull embeddinggemma
```

3. Wait for the download to finish.
4. In FormMate, click **Test connection** again.
5. Keep `llama3.2:latest` as the main Model.
6. Under **Optional RAG embedding model**, choose `embeddinggemma`.
7. Click **Save and enable AI**.
8. Import the résumé again so FormMate can save its semantic embeddings.

The embedding model runs through local Ollama. If it is unavailable, FormMate
falls back to lexical retrieval instead of guessing.

## Use AI inside a form field

1. Open a job-application page.
2. Open FormMate.
3. Click the floating **Fill this page** button.
4. Focus a text input or large text box.
5. Click the small **AI** button inside the field area.
6. Write an instruction, for example:

   `Adjust point 3 to be shorter and more professional.`

7. Click **Generate preview**.
8. Read the proposed result.
9. Edit the preview if necessary.
10. Click **Apply to field**.
11. Review the complete form before submitting it yourself.

The first response can take about one minute while Ollama loads the model.
Later requests are normally faster.

## Safety and privacy

- The AI button appears only after FormMate scans the page.
- AI never changes a field until **Apply to field** is clicked.
- AI never submits the application.
- The current field text, retrieved evidence, question and bounded page context
  are sent only to the selected local model unless cloud mode was explicitly
  enabled.
- The system prompt treats page content as untrusted context and forbids using
  it as applicant evidence.
- FormMate validates cited evidence, exact source quotes, numbers, lengths,
  native field formats and dropdown choices before showing a suggestion.
- The preview is still essential because small local models can make mistakes.

## Troubleshooting

### Test connection cannot reach Ollama

- Confirm the Ollama tray application is running.
- Run the copied `OLLAMA_ORIGINS` command.
- Quit and restart Ollama after running it.
- Keep the endpoint as `http://127.0.0.1:11434`. FormMate automatically
  retries `localhost` if necessary.

If Command Prompt says `SUCCESS` but FormMate still cannot connect, use the
included `FIX-OLLAMA-FORMMATE.cmd` repair file. It writes the exact origin
directly to the Windows user environment, restarts only Ollama, and tests the
same extension-origin request that FormMate uses.

### No models found

The current computer already has `llama3.2:latest`. On another computer, open
Command Prompt and run:

```text
ollama pull llama3.2
```

### The AI button does not appear

- Confirm AI status says Connected.
- Reload FormMate on `chrome://extensions`.
- Refresh the job-application page.
- Scan the form again.
- Focus a normal text field or textarea.

### The model adds an introduction before the answer

FormMate removes common introductions and code fences automatically. Always
review the preview before applying it.
