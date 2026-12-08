"use strict";

const PROOFS_STORAGE_KEY = "formflash_proofs_v1";
const MAX_STORED_PROOFS = 30;

function sanitizeFilename(name) {
  return String(name || "google-form")
    .replace(/[^a-z0-9\-_]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "google-form";
}

function formatTimestampForFile(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    date.getFullYear() +
    "-" +
    pad(date.getMonth() + 1) +
    "-" +
    pad(date.getDate()) +
    "_" +
    pad(date.getHours()) +
    "-" +
    pad(date.getMinutes()) +
    "-" +
    pad(date.getSeconds())
  );
}

async function saveProofToLocalStorage(entry) {
  const data = await chrome.storage.local.get(PROOFS_STORAGE_KEY);
  const existing = Array.isArray(data[PROOFS_STORAGE_KEY])
    ? data[PROOFS_STORAGE_KEY]
    : [];
  const next = [entry, ...existing].slice(0, MAX_STORED_PROOFS);
  await chrome.storage.local.set({ [PROOFS_STORAGE_KEY]: next });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.type !== "CAPTURE_PROOF") {
    return false;
  }

  (async () => {
    try {
      const windowId =
        sender.tab && typeof sender.tab.windowId === "number"
          ? sender.tab.windowId
          : chrome.windows.WINDOW_ID_CURRENT;

      const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
        format: "png",
      });

      const now = new Date();
      const formTitle = message.formTitle || "Google Form Submission";
      const formUrl =
        message.formUrl || (sender.tab && sender.tab.url) || "";
      const fileStamp = formatTimestampForFile(now);
      const fileName = `FormFlash-Proofs/${sanitizeFilename(formTitle)}_${fileStamp}.png`;

      const proofEntry = {
        id: "proof-" + now.getTime() + "-" + Math.random().toString(36).slice(2, 7),
        formTitle,
        formUrl,
        submittedAt: now.toISOString(),
        fileName,
        dataUrl,
      };

      await saveProofToLocalStorage(proofEntry);

      let downloaded = false;
      if (message.downloadToDevice !== false && chrome.downloads) {
        try {
          await chrome.downloads.download({
            url: dataUrl,
            filename: fileName,
            saveAs: false,
          });
          downloaded = true;
        } catch {
          downloaded = false;
        }
      }

      sendResponse({
        ok: true,
        downloaded,
        fileName,
        proofId: proofEntry.id,
      });
    } catch (err) {
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  })();

  return true;
});
