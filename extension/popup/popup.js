"use strict";

(function () {
  const {
    CORE_FIELD_META,
    OPTIONAL_FIELD_META,
    ALL_STANDARD_FIELDS,
    DEFAULT_SETTINGS,
    normalizeProfile,
  } = window.FormFlashMatcher;

  const PROFILE_KEY = "formflash_profile_v1";
  const SETTINGS_KEY = "formflash_settings_v1";
  const PROOFS_KEY = "formflash_proofs_v1";

  let profile = normalizeProfile({});
  let settings = { ...DEFAULT_SETTINGS };
  let proofs = [];

  const statusEl = document.getElementById("ff-status");
  const fieldCountEl = document.getElementById("ff-field-count");
  const proofCountEl = document.getElementById("ff-proof-count");

  function setStatus(msg) {
    statusEl.textContent = msg;
    if (msg) {
      setTimeout(() => {
        if (statusEl.textContent === msg) statusEl.textContent = "";
      }, 2600);
    }
  }

  async function saveProfile(next) {
    profile = normalizeProfile(next);
    updateFieldCounter();
    try {
      await chrome.storage.sync.set({ [PROFILE_KEY]: profile });
    } catch {
      await chrome.storage.local.set({ [PROFILE_KEY]: profile });
    }
  }

  async function saveSettings(next) {
    settings = { ...DEFAULT_SETTINGS, ...next };
    try {
      await chrome.storage.sync.set({ [SETTINGS_KEY]: settings });
    } catch {
      await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
    }
  }

  function updateFieldCounter() {
    const filled = ALL_STANDARD_FIELDS.filter(
      (f) => String(profile[f.key] || "").trim().length > 0
    ).length;
    fieldCountEl.textContent = `${filled} / ${ALL_STANDARD_FIELDS.length} fields saved`;
  }

  function renderFieldGroup(containerId, fields) {
    const container = document.getElementById(containerId);
    container.innerHTML = "";
    for (const meta of fields) {
      const wrap = document.createElement("div");
      wrap.className = "ff-field";

      const label = document.createElement("label");
      label.textContent = meta.label;
      label.htmlFor = `ff-${meta.key}`;

      const input = document.createElement("input");
      input.id = `ff-${meta.key}`;
      input.className = "ff-input";
      input.type = meta.type;
      input.placeholder = meta.placeholder;
      input.value = profile[meta.key] || "";
      input.addEventListener("input", () => {
        saveProfile({ ...profile, [meta.key]: input.value });
      });

      wrap.appendChild(label);
      wrap.appendChild(input);
      container.appendChild(wrap);
    }
  }

  function renderRoleResumes() {
    const container = document.getElementById("ff-role-resumes");
    container.innerHTML = "";
    const resumes = (profile.documents || []).filter((d) => d.kind === "resume");

    if (resumes.length === 0) {
      const empty = document.createElement("p");
      empty.className = "ff-hint";
      empty.textContent =
        "No extra role resumes added. Uses Core Resume Link above by default.";
      container.appendChild(empty);
      return;
    }

    resumes.forEach((doc) => {
      const card = document.createElement("div");
      card.className = "ff-subcard";

      const roleInput = document.createElement("input");
      roleInput.className = "ff-input";
      roleInput.placeholder = "Role label (e.g. Frontend SDE)";
      roleInput.value = doc.roleLabel || "";
      roleInput.addEventListener("input", () => {
        const docs = (profile.documents || []).map((item) =>
          item.id === doc.id ? { ...item, roleLabel: roleInput.value } : item
        );
        saveProfile({ ...profile, documents: docs });
      });

      const linkRow = document.createElement("div");
      linkRow.className = "ff-row";

      const linkInput = document.createElement("input");
      linkInput.className = "ff-input";
      linkInput.type = "url";
      linkInput.placeholder = "Drive / Resume PDF URL for this role";
      linkInput.value = doc.driveLink || "";
      linkInput.addEventListener("input", () => {
        const docs = (profile.documents || []).map((item) =>
          item.id === doc.id ? { ...item, driveLink: linkInput.value } : item
        );
        saveProfile({ ...profile, documents: docs });
      });

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "ff-btn ff-btn-danger";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", async () => {
        const docs = (profile.documents || []).filter((item) => item.id !== doc.id);
        await saveProfile({ ...profile, documents: docs });
        renderRoleResumes();
      });

      linkRow.appendChild(linkInput);
      linkRow.appendChild(removeBtn);
      card.appendChild(roleInput);
      card.appendChild(linkRow);
      container.appendChild(card);
    });
  }

  function renderCustomFields() {
    const container = document.getElementById("ff-custom-fields");
    container.innerHTML = "";
    const items = profile.customFields || [];

    if (items.length === 0) {
      const empty = document.createElement("p");
      empty.className = "ff-hint";
      empty.textContent = "No custom fields yet. Click + Add Field to create one.";
      container.appendChild(empty);
      return;
    }

    items.forEach((item, index) => {
      const card = document.createElement("div");
      card.className = "ff-subcard";

      const labelInput = document.createElement("input");
      labelInput.className = "ff-input";
      labelInput.placeholder = "Label (e.g. Current City)";
      labelInput.value = item.label || "";
      labelInput.addEventListener("input", () => {
        const next = profile.customFields.map((c, i) =>
          i === index ? { ...c, label: labelInput.value } : c
        );
        saveProfile({ ...profile, customFields: next });
      });

      const kwInput = document.createElement("input");
      kwInput.className = "ff-input";
      kwInput.placeholder = "Keywords (city, location)";
      kwInput.value = Array.isArray(item.keywords) ? item.keywords.join(", ") : "";
      kwInput.addEventListener("input", () => {
        const kws = kwInput.value
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const next = profile.customFields.map((c, i) =>
          i === index ? { ...c, keywords: kws } : c
        );
        saveProfile({ ...profile, customFields: next });
      });

      const valRow = document.createElement("div");
      valRow.className = "ff-row";

      const valInput = document.createElement("input");
      valInput.className = "ff-input";
      valInput.placeholder = "Value";
      valInput.value = item.value || "";
      valInput.addEventListener("input", () => {
        const next = profile.customFields.map((c, i) =>
          i === index ? { ...c, value: valInput.value } : c
        );
        saveProfile({ ...profile, customFields: next });
      });

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "ff-btn ff-btn-danger";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", async () => {
        const next = profile.customFields.filter((_, i) => i !== index);
        await saveProfile({ ...profile, customFields: next });
        renderCustomFields();
      });

      valRow.appendChild(valInput);
      valRow.appendChild(removeBtn);
      card.appendChild(labelInput);
      card.appendChild(kwInput);
      card.appendChild(valRow);
      container.appendChild(card);
    });
  }

  function renderProofs() {
    proofCountEl.textContent = String(proofs.length);
    const container = document.getElementById("ff-proofs-list");
    container.innerHTML = "";

    if (proofs.length === 0) {
      const empty = document.createElement("p");
      empty.className = "ff-hint";
      empty.textContent =
        "No submission screenshots captured yet. Submit a Google Form to capture proof automatically.";
      container.appendChild(empty);
      return;
    }

    for (const proof of proofs) {
      const card = document.createElement("div");
      card.className = "ff-proof-card";

      if (proof.dataUrl) {
        const img = document.createElement("img");
        img.className = "ff-proof-thumb";
        img.src = proof.dataUrl;
        img.alt = proof.formTitle || "Submission Proof";
        card.appendChild(img);
      }

      const meta = document.createElement("div");
      meta.className = "ff-proof-meta";
      const title = document.createElement("strong");
      title.textContent = proof.formTitle || "Google Form Submission";
      const time = document.createElement("small");
      time.textContent = proof.submittedAt
        ? new Date(proof.submittedAt).toLocaleString()
        : "";
      meta.appendChild(title);
      meta.appendChild(time);
      card.appendChild(meta);

      const actions = document.createElement("div");
      actions.className = "ff-row";

      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "ff-btn ff-btn-mini";
      openBtn.textContent = "Open Image";
      openBtn.addEventListener("click", () => {
        if (proof.dataUrl) chrome.tabs.create({ url: proof.dataUrl });
      });

      const dlBtn = document.createElement("button");
      dlBtn.type = "button";
      dlBtn.className = "ff-btn ff-btn-mini";
      dlBtn.textContent = "Download PNG";
      dlBtn.addEventListener("click", () => {
        if (!proof.dataUrl) return;
        const a = document.createElement("a");
        a.href = proof.dataUrl;
        a.download = (proof.fileName || "formflash-proof.png").split("/").pop();
        a.click();
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "ff-btn ff-btn-danger";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", async () => {
        proofs = proofs.filter((p) => p.id !== proof.id);
        await chrome.storage.local.set({ [PROOFS_KEY]: proofs });
        renderProofs();
      });

      actions.appendChild(openBtn);
      actions.appendChild(dlBtn);
      actions.appendChild(delBtn);
      card.appendChild(actions);
      container.appendChild(card);
    }
  }

  function renderAllVault() {
    renderFieldGroup("ff-core-fields", CORE_FIELD_META);
    renderFieldGroup("ff-optional-fields", OPTIONAL_FIELD_META);
    renderRoleResumes();
    renderCustomFields();
    updateFieldCounter();
  }

  async function loadInitialState() {
    let syncData = {};
    try {
      syncData = await chrome.storage.sync.get([PROFILE_KEY, SETTINGS_KEY]);
    } catch {
      syncData = {};
    }
    const localData = await chrome.storage.local.get([
      PROFILE_KEY,
      SETTINGS_KEY,
      PROOFS_KEY,
    ]);

    profile = normalizeProfile(syncData[PROFILE_KEY] || localData[PROFILE_KEY] || {});
    settings = {
      ...DEFAULT_SETTINGS,
      ...(syncData[SETTINGS_KEY] || localData[SETTINGS_KEY] || {}),
    };
    proofs = Array.isArray(localData[PROOFS_KEY]) ? localData[PROOFS_KEY] : [];

    document.getElementById("toggle-autofill-open").checked = Boolean(
      settings.autoFillOnOpen
    );
    document.getElementById("toggle-auto-proof").checked = Boolean(
      settings.autoCaptureProof
    );
    document.getElementById("toggle-download-proof").checked = Boolean(
      settings.downloadProofToDevice
    );

    renderAllVault();
    renderProofs();
  }

  // Tab switching
  document.querySelectorAll(".ff-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-tab");
      document.querySelectorAll(".ff-tab").forEach((b) => {
        b.classList.toggle("is-active", b === btn);
      });
      document
        .getElementById("tab-vault")
        .classList.toggle("is-hidden", target !== "vault");
      document
        .getElementById("tab-proofs")
        .classList.toggle("is-hidden", target !== "proofs");
    });
  });

  // Toggles
  document
    .getElementById("toggle-autofill-open")
    .addEventListener("change", (e) => {
      saveSettings({ ...settings, autoFillOnOpen: e.target.checked });
      setStatus(
        e.target.checked
          ? "Auto-Fill on Form Open enabled."
          : "Manual 1-click mode enabled."
      );
    });

  document
    .getElementById("toggle-auto-proof")
    .addEventListener("change", (e) => {
      saveSettings({ ...settings, autoCaptureProof: e.target.checked });
      setStatus("Updated Auto-Screenshot setting.");
    });

  document
    .getElementById("toggle-download-proof")
    .addEventListener("change", (e) => {
      saveSettings({ ...settings, downloadProofToDevice: e.target.checked });
      setStatus("Updated device PNG download setting.");
    });

  // Add role resume & custom field
  document.getElementById("ff-add-role-resume").addEventListener("click", async () => {
    const nextDoc = {
      id: "resume-" + Date.now(),
      kind: "resume",
      roleLabel: "",
      fileName: "Resume Link",
      sizeBytes: 0,
      driveLink: "",
      updatedAt: new Date().toISOString(),
    };
    await saveProfile({
      ...profile,
      documents: [...(profile.documents || []), nextDoc],
    });
    renderRoleResumes();
  });

  document.getElementById("ff-add-custom").addEventListener("click", async () => {
    await saveProfile({
      ...profile,
      customFields: [
        ...(profile.customFields || []),
        { label: "", keywords: [], value: "" },
      ],
    });
    renderCustomFields();
  });

  // Export / Import JSON
  document.getElementById("ff-export-json").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(profile, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "formflash-profile.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setStatus("Exported formflash-profile.json!");
  });

  const importInput = document.getElementById("ff-import-file");
  document.getElementById("ff-import-json").addEventListener("click", () => {
    importInput.click();
  });

  importInput.addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    importInput.value = "";
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      await saveProfile(parsed);
      renderAllVault();
      setStatus("Imported Profile JSON!");
    } catch {
      setStatus("Invalid JSON file.");
    }
  });

  // Trigger Auto-Fill on active tab
  document.getElementById("ff-autofill-now").addEventListener("click", async () => {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab || !tab.id || !String(tab.url || "").includes("docs.google.com/forms")) {
        setStatus("Open a Google Form tab first.");
        return;
      }
      const response = await chrome.tabs.sendMessage(tab.id, {
        type: "RUN_AUTOFILL",
      });
      if (response && response.ok) {
        setStatus(
          `Filled ${response.filled} of ${response.total} fields!`
        );
      } else if (response && response.waitingForResumeChoice) {
        setStatus("Select your role resume on the form.");
      } else {
        setStatus("Could not scan form fields.");
      }
    } catch {
      setStatus("Reload the Google Form tab and try again.");
    }
  });

  loadInitialState();
})();
