const PROFILE_KEY = "formMateProfile";
const knowledgeStore = globalThis.FormMateKnowledgeStore;
const profileState = document.querySelector("#profile-state");
const fillButton = document.querySelector("#scan-button");
const settingsButton = document.querySelector("#settings-button");
const message = document.querySelector("#message");

document.addEventListener("DOMContentLoaded", updateProfileState);
settingsButton.addEventListener("click", () => chrome.runtime.openOptionsPage());
fillButton.addEventListener("click", fillCurrentPage);

async function updateProfileState() {
  const stored = await chrome.storage.local.get([
    PROFILE_KEY,
    knowledgeStore.STORAGE_KEY
  ]);
  const profile = stored[PROFILE_KEY] || {};
  const populated = Object.values(profile).filter(hasProfileValue).length;
  const documentCount = knowledgeStore
    .normalize(stored[knowledgeStore.STORAGE_KEY]).documents.length;

  if (populated) {
    profileState.textContent = `${populated} saved detail${populated === 1 ? "" : "s"} ready${documentCount ? ` · ${documentCount} document${documentCount === 1 ? "" : "s"}` : ""}.`;
    fillButton.disabled = false;
  } else {
    profileState.textContent = "Add your profile details once, then reuse them on application forms.";
    fillButton.disabled = true;
  }
}

async function fillCurrentPage() {
  fillButton.disabled = true;
  setMessage("Opening FormMate on this page…");
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !isSupportedPage(tab.url)) {
      throw new Error("Open a normal website containing a form, then try again.");
    }

    try {
      await chrome.tabs.sendMessage(tab.id, {
        type: "FORMMATE_IN_PAGE_PING"
      });
    } catch {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: [
          "shared/field-schema.js",
          "shared/matcher.js",
          "shared/profile-intelligence.js",
          "shared/profile-layout.js",
          "content/content.js",
          "content/ai-field-assist.js",
          "content/in-page-assistant.js"
        ]
      });
      await chrome.tabs.sendMessage(tab.id, {
        type: "FORMMATE_IN_PAGE_PING"
      });
    }

    chrome.tabs.sendMessage(tab.id, {
      type: "FORMMATE_IN_PAGE_RUN"
    }).catch(() => {});
    window.close();
  } catch (error) {
    console.warn("FormMate could not start from the toolbar.", error);
    setMessage(friendlyStartError(error), true);
    fillButton.disabled = false;
  }
}

function friendlyStartError(error) {
  const message = String(error?.message || error || "").trim();
  const normalized = message.toLowerCase();
  if (message.startsWith("Open a normal website")) return message;
  if (/context invalidated|extension.*updated/.test(normalized)) {
    return "FormMate was updated. Refresh this page and try again.";
  }
  if (/cannot access|receiving end|could not establish|page changed/.test(normalized)) {
    return "FormMate isn’t ready on this page yet. Refresh the page and try again.";
  }
  return "FormMate couldn’t start here. Refresh the page and try again.";
}

function hasProfileValue(value) {
  return value === true || value === false || String(value ?? "").trim() !== "";
}

function isSupportedPage(url = "") {
  return url.startsWith("http://") || url.startsWith("https://") || url.startsWith("file://");
}

function setMessage(text, isError = false) {
  message.textContent = text;
  message.classList.toggle("error", isError);
}
