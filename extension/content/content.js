"use strict";

(function () {
  if (window.__formFlashInjected) return;
  window.__formFlashInjected = true;

  const { DEFAULT_SETTINGS, matchQuestionToProfile, normalizeProfile } =
    window.FormFlashMatcher;

  const PROFILE_KEY = "formflash_profile_v1";
  const SETTINGS_KEY = "formflash_settings_v1";

  let selectedResumeId = null;
  let hasCapturedForThisConfirmation = false;
  let hasAutoFilledThisPage = false;

  async function loadExtensionState() {
    let syncData = {};
    try {
      syncData = await chrome.storage.sync.get([PROFILE_KEY, SETTINGS_KEY]);
    } catch {
      syncData = {};
    }
    const localData = await chrome.storage.local.get([PROFILE_KEY, SETTINGS_KEY]);

    const profile = normalizeProfile(
      syncData[PROFILE_KEY] || localData[PROFILE_KEY] || {}
    );
    const settings = {
      ...DEFAULT_SETTINGS,
      ...(syncData[SETTINGS_KEY] || localData[SETTINGS_KEY] || {}),
    };
    return { profile, settings };
  }

  async function saveSettingsPatch(patch) {
    const { settings } = await loadExtensionState();
    const next = { ...settings, ...patch };
    try {
      await chrome.storage.sync.set({ [SETTINGS_KEY]: next });
    } catch {
      await chrome.storage.local.set({ [SETTINGS_KEY]: next });
    }
    return next;
  }

  function setNativeInputValue(element, value) {
    const isTextArea = element.tagName === "TEXTAREA";
    const proto = isTextArea
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
    if (descriptor && typeof descriptor.set === "function") {
      descriptor.set.call(element, value);
    } else {
      element.value = value;
    }
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
    element.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  function extractQuestionHeading(block) {
    const headingEl =
      block.querySelector('[role="heading"]') ||
      block.querySelector(".M7eMe") ||
      block.querySelector("span[dir='auto']");
    if (!headingEl) return "";
    return String(headingEl.textContent || "")
      .replace(/\s*\*\s*$/, "")
      .trim();
  }

  function isFileUploadQuestion(block) {
    if (block.querySelector('input[type="file"]')) return true;
    const text = String(block.textContent || "").toLowerCase();
    return (
      text.includes("add file") &&
      (block.querySelector('[role="button"]') !== null ||
        block.querySelector("button") !== null)
    );
  }

  function findTextInput(block) {
    const candidates = block.querySelectorAll("input, textarea");
    for (const el of candidates) {
      if (el.tagName === "TEXTAREA") return el;
      const t = (el.getAttribute("type") || "text").toLowerCase();
      if (["text", "email", "url", "tel", "number", "search"].includes(t)) {
        return el;
      }
    }
    return null;
  }

  function clearBlockHighlight(block) {
    block.classList.remove("ff-unfilled-highlight");
    const existingPill = block.querySelector(".ff-manual-pill");
    if (existingPill) existingPill.remove();
  }

  function markBlockManual(block, labelText) {
    block.classList.add("ff-unfilled-highlight");
    if (!block.querySelector(".ff-manual-pill")) {
      const pill = document.createElement("span");
      pill.className = "ff-manual-pill";
      pill.textContent = labelText;
      const heading = block.querySelector('[role="heading"]') || block;
      heading.insertAdjacentElement("afterend", pill);
    }
  }

  function showToast(message, isWarn) {
    const dock = ensureDock();
    const existing = dock.querySelector(".ff-toast");
    if (existing) existing.remove();

    const toast = document.createElement("div");
    toast.className = `ff-toast${isWarn ? " is-warn" : ""}`;
    toast.setAttribute("role", "status");
    toast.textContent = message;
    dock.prepend(toast);

    setTimeout(() => {
      if (toast.isConnected) toast.remove();
    }, 4200);
  }

  function showResumePicker(resumes, onPick) {
    const dock = ensureDock();
    const existing = dock.querySelector(".ff-popover-card");
    if (existing) existing.remove();

    const card = document.createElement("div");
    card.className = "ff-popover-card";

    const title = document.createElement("p");
    title.className = "ff-popover-title";
    title.textContent = "Select which Resume to use for this form:";
    card.appendChild(title);

    const list = document.createElement("div");
    list.className = "ff-resume-list";

    resumes.forEach((doc) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ff-resume-choice";

      const strong = document.createElement("strong");
      strong.textContent = doc.roleLabel || doc.fileName || "Role Resume";
      const small = document.createElement("small");
      small.textContent = doc.driveLink || doc.fileName || "Uses Core Resume Link";

      btn.appendChild(strong);
      btn.appendChild(small);
      btn.addEventListener("click", () => {
        selectedResumeId = doc.id;
        card.remove();
        onPick(doc);
      });
      list.appendChild(btn);
    });

    card.appendChild(list);
    dock.prepend(card);
  }

  async function runAutoFill(forceSkipPicker) {
    const { profile } = await loadExtensionState();
    const roleResumes = (profile.documents || []).filter(
      (d) => d.kind === "resume" && (d.driveLink || d.roleLabel || d.fileName)
    );

    let activeResume = roleResumes.find((r) => r.id === selectedResumeId) || null;
    if (!forceSkipPicker && roleResumes.length > 1 && !activeResume) {
      showResumePicker(roleResumes, () => {
        runAutoFill(true);
      });
      return { ok: false, waitingForResumeChoice: true, filled: 0, total: 0 };
    }

    if (!activeResume && roleResumes.length === 1) {
      activeResume = roleResumes[0];
    }

    const effectiveProfile = {
      ...profile,
      resumeLink:
        (activeResume && activeResume.driveLink && activeResume.driveLink.trim()) ||
        profile.resumeLink,
    };

    const blocks = Array.from(document.querySelectorAll('div[role="listitem"]'));
    if (blocks.length === 0) {
      showToast("No visible Google Form questions found.", true);
      return { ok: false, filled: 0, total: 0 };
    }

    let filledCount = 0;
    let totalQuestions = 0;

    for (const block of blocks) {
      const heading = extractQuestionHeading(block);
      if (!heading) continue;

      totalQuestions++;
      clearBlockHighlight(block);

      if (isFileUploadQuestion(block)) {
        markBlockManual(
          block,
          activeResume
            ? `Upload Manually (${activeResume.roleLabel || activeResume.fileName})`
            : "Upload File Manually"
        );
        continue;
      }

      const inputEl = findTextInput(block);
      if (!inputEl) {
        markBlockManual(block, "Fill Yourself");
        continue;
      }

      const match = matchQuestionToProfile(heading, effectiveProfile);
      if (match && match.value) {
        setNativeInputValue(inputEl, match.value);
        filledCount++;
      } else {
        const emptyMatch = matchQuestionToProfile(heading, effectiveProfile, {
          includeEmpty: true,
        });
        markBlockManual(
          block,
          emptyMatch ? "Empty in Vault — Fill Yourself" : "Fill Yourself"
        );
      }
    }

    const unfilled = totalQuestions - filledCount;
    const summary =
      unfilled > 0
        ? `Filled ${filledCount} of ${totalQuestions} fields — ${unfilled} need manual input`
        : `Filled ${filledCount} of ${totalQuestions} fields`;
    showToast(summary, unfilled > 0);

    return { ok: true, filled: filledCount, total: totalQuestions };
  }

  function isConfirmationPage() {
    if (window.location.pathname.endsWith("/formResponse")) {
      return true;
    }
    if (
      document.querySelector(".freebirdFormviewerViewResponseConfirmationMessage") ||
      document.querySelector(".vHW8K")
    ) {
      return document.querySelectorAll('div[role="listitem"]').length === 0;
    }
    return false;
  }

  function getFormTitle() {
    const titleEl =
      document.querySelector('[role="heading"][aria-level="1"]') ||
      document.querySelector(".F9yp7e") ||
      document.querySelector("title");
    return (
      (titleEl && String(titleEl.textContent || "").trim()) ||
      document.title ||
      "Google Form"
    );
  }

  async function captureSubmissionProof(manualTrigger) {
    const { settings } = await loadExtensionState();
    const dock = document.getElementById("ff-floating-dock");
    if (dock) dock.style.visibility = "hidden";

    await new Promise((r) => setTimeout(r, 120));

    let response = null;
    try {
      response = await chrome.runtime.sendMessage({
        type: "CAPTURE_PROOF",
        formTitle: getFormTitle(),
        formUrl: window.location.href,
        downloadToDevice: Boolean(settings.downloadProofToDevice),
      });
    } catch {
      response = { ok: false };
    }

    if (dock) dock.style.visibility = "visible";

    if (response && response.ok) {
      showToast(
        response.downloaded
          ? "Submission screenshot saved to Proofs & Downloads!"
          : "Submission screenshot saved to Extension Proofs!",
        false
      );
    } else if (manualTrigger) {
      showToast("Could not capture screenshot. Check extension permissions.", true);
    }
  }

  function ensureDock() {
    let dock = document.getElementById("ff-floating-dock");
    if (dock) return dock;

    dock = document.createElement("div");
    dock.id = "ff-floating-dock";
    dock.className = "ff-floating-dock";

    const bar = document.createElement("div");
    bar.className = "ff-floating-bar";

    const handle = document.createElement("span");
    handle.className = "ff-drag-handle";
    handle.title = "Drag";
    handle.textContent = "⋮⋮";

    const fillBtn = document.createElement("button");
    fillBtn.type = "button";
    fillBtn.className = "ff-fill-btn";
    fillBtn.id = "ff-floating-main-btn";
    fillBtn.textContent = "⚡ Auto-Fill";
    fillBtn.addEventListener("click", () => {
      if (isConfirmationPage()) {
        captureSubmissionProof(true);
      } else {
        runAutoFill(false);
      }
    });

    const autoChip = document.createElement("label");
    autoChip.className = "ff-auto-chip";
    autoChip.title = "Automatically start filling whenever you open a Google Form";
    const autoCheckbox = document.createElement("input");
    autoCheckbox.type = "checkbox";
    autoCheckbox.id = "ff-floating-auto-open";
    const autoText = document.createElement("span");
    autoText.textContent = "Auto";
    autoChip.appendChild(autoCheckbox);
    autoChip.appendChild(autoText);

    autoCheckbox.addEventListener("change", async () => {
      await saveSettingsPatch({ autoFillOnOpen: autoCheckbox.checked });
      showToast(
        autoCheckbox.checked
          ? "Auto-Fill on Open: ON"
          : "Auto-Fill on Open: OFF",
        false
      );
    });

    bar.appendChild(handle);
    bar.appendChild(fillBtn);
    bar.appendChild(autoChip);
    dock.appendChild(bar);
    document.body.appendChild(dock);

    enableDragging(dock, handle);
    return dock;
  }

  function enableDragging(dock, handle) {
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let origRight = 18;
    let origBottom = 18;

    const onStart = (clientX, clientY) => {
      dragging = true;
      startX = clientX;
      startY = clientY;
      const rect = dock.getBoundingClientRect();
      origRight = window.innerWidth - rect.right;
      origBottom = window.innerHeight - rect.bottom;
    };

    const onMove = (clientX, clientY) => {
      if (!dragging) return;
      const dx = clientX - startX;
      const dy = clientY - startY;
      const nextRight = Math.max(8, Math.min(window.innerWidth - 120, origRight - dx));
      const nextBottom = Math.max(8, Math.min(window.innerHeight - 60, origBottom - dy));
      dock.style.right = `${nextRight}px`;
      dock.style.bottom = `${nextBottom}px`;
    };

    const onEnd = () => {
      dragging = false;
    };

    handle.addEventListener("mousedown", (e) => {
      e.preventDefault();
      onStart(e.clientX, e.clientY);
    });
    window.addEventListener("mousemove", (e) => onMove(e.clientX, e.clientY));
    window.addEventListener("mouseup", onEnd);

    handle.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches[0]) onStart(e.touches[0].clientX, e.touches[0].clientY);
      },
      { passive: true }
    );
    window.addEventListener(
      "touchmove",
      (e) => {
        if (dragging && e.touches[0]) {
          onMove(e.touches[0].clientX, e.touches[0].clientY);
        }
      },
      { passive: true }
    );
    window.addEventListener("touchend", onEnd);
  }

  async function syncPageState() {
    const { settings } = await loadExtensionState();
    ensureDock();

    const mainBtn = document.getElementById("ff-floating-main-btn");
    const autoCheckbox = document.getElementById("ff-floating-auto-open");
    if (autoCheckbox) {
      autoCheckbox.checked = Boolean(settings.autoFillOnOpen);
    }

    if (isConfirmationPage()) {
      if (mainBtn) mainBtn.textContent = "📸 Save Proof Screenshot";
      if (!hasCapturedForThisConfirmation && settings.autoCaptureProof) {
        hasCapturedForThisConfirmation = true;
        setTimeout(() => {
          captureSubmissionProof(false);
        }, 550);
      }
      return;
    }

    if (mainBtn) mainBtn.textContent = "⚡ Auto-Fill";

    if (
      !hasAutoFilledThisPage &&
      settings.autoFillOnOpen &&
      document.querySelectorAll('div[role="listitem"]').length > 0
    ) {
      hasAutoFilledThisPage = true;
      setTimeout(() => {
        runAutoFill(false);
      }, 300);
    }
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message) return false;
    if (message.type === "RUN_AUTOFILL") {
      runAutoFill(false).then(sendResponse);
      return true;
    }
    return false;
  });

  // Watch for Google Forms SPA confirmation / multi-page transitions
  const observer = new MutationObserver(() => {
    if (isConfirmationPage() && !hasCapturedForThisConfirmation) {
      syncPageState();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  syncPageState();
})();
