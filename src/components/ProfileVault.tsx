"use client";

import { ChangeEvent, useRef, useState } from "react";
import {
  isFirebaseConfigured,
  loadProfileFromCloud,
  saveProfileToCloud,
} from "@/lib/firebase";
import {
  deletePdfBlob,
  downloadStoredPdf,
  formatBytes,
  openStoredPdf,
  savePdfBlob,
} from "@/lib/pdfVault";
import { exportProfileToJsonFile, normalizeProfile } from "@/lib/storage";
import {
  CORE_FIELD_META,
  CustomField,
  DocumentKind,
  OPTIONAL_FIELD_META,
  StandardFieldKey,
  StoredDocumentMeta,
  UserProfile,
} from "@/types/profile";

interface ProfileVaultProps {
  profile: UserProfile;
  onChange: (updated: UserProfile) => void;
  onNotify: (message: string, variant?: "success" | "error") => void;
}

function createDocumentId(kind: DocumentKind): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${kind}-${crypto.randomUUID()}`;
  }
  return `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function ProfileVault({
  profile,
  onChange,
  onNotify,
}: ProfileVaultProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const pendingPdfAction = useRef<{
    kind: DocumentKind;
    replaceId?: string;
  }>({ kind: "resume" });

  const [syncKey, setSyncKey] = useState("");
  const [cloudBusy, setCloudBusy] = useState(false);
  const firebaseReady = isFirebaseConfigured();

  const documents = profile.documents ?? [];
  const resumes = documents.filter((doc) => doc.kind === "resume");
  const coverLetters = documents.filter((doc) => doc.kind === "coverLetter");

  const handleStandardChange = (key: StandardFieldKey, value: string) => {
    onChange({ ...profile, [key]: value });
  };

  const handleAddCustomField = () => {
    const next: CustomField = { label: "", keywords: [], value: "" };
    onChange({
      ...profile,
      customFields: [...profile.customFields, next],
    });
  };

  const handleCustomFieldChange = (
    index: number,
    patch: Partial<CustomField>
  ) => {
    const updated = profile.customFields.map((item, i) =>
      i === index ? { ...item, ...patch } : item
    );
    onChange({ ...profile, customFields: updated });
  };

  const handleRemoveCustomField = (index: number) => {
    onChange({
      ...profile,
      customFields: profile.customFields.filter((_, i) => i !== index),
    });
  };

  const handleTriggerPdfUpload = (kind: DocumentKind, replaceId?: string) => {
    pendingPdfAction.current = { kind, replaceId };
    pdfInputRef.current?.click();
  };

  const handlePdfSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const isPdf =
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      onNotify("Please select a valid PDF (.pdf) file.", "error");
      return;
    }

    const { kind, replaceId } = pendingPdfAction.current;
    const docId = replaceId || createDocumentId(kind);

    try {
      await savePdfBlob(docId, file);
      const baseLabel = file.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ");
      const now = new Date().toISOString();

      if (replaceId) {
        const updatedDocs = documents.map((doc) =>
          doc.id === replaceId
            ? {
                ...doc,
                fileName: file.name,
                sizeBytes: file.size,
                updatedAt: now,
              }
            : doc
        );
        onChange({ ...profile, documents: updatedDocs });
        onNotify(`Updated PDF: ${file.name}`);
      } else {
        const nextDoc: StoredDocumentMeta = {
          id: docId,
          kind,
          roleLabel:
            baseLabel ||
            (kind === "resume" ? "General Resume" : "Cover Letter"),
          fileName: file.name,
          sizeBytes: file.size,
          driveLink: "",
          updatedAt: now,
        };
        onChange({ ...profile, documents: [...documents, nextDoc] });
        onNotify(
          `Saved ${kind === "resume" ? "Resume" : "Cover Letter"} PDF: ${file.name}`
        );
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Failed to save PDF locally.",
        "error"
      );
    }
  };

  const handleDocumentPatch = (
    id: string,
    patch: Partial<StoredDocumentMeta>
  ) => {
    onChange({
      ...profile,
      documents: documents.map((doc) =>
        doc.id === id ? { ...doc, ...patch } : doc
      ),
    });
  };

  const handleRemoveDocument = async (id: string) => {
    await deletePdfBlob(id);
    onChange({
      ...profile,
      documents: documents.filter((doc) => doc.id !== id),
    });
    onNotify("Removed PDF from local vault.");
  };

  const handleOpenPdf = async (doc: StoredDocumentMeta) => {
    const ok = await openStoredPdf(doc.id);
    if (!ok) {
      onNotify(
        "PDF file not found on this device. Re-upload it here to preview.",
        "error"
      );
    }
  };

  const handleDownloadPdf = async (doc: StoredDocumentMeta) => {
    const ok = await downloadStoredPdf(doc.id, doc.fileName);
    if (!ok) {
      onNotify(
        "PDF file not found on this device. Re-upload it here to download.",
        "error"
      );
    }
  };

  const handleExport = () => {
    exportProfileToJsonFile(profile);
    onNotify("Profile JSON exported!");
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = normalizeProfile(JSON.parse(text));
      onChange(parsed);
      onNotify("Profile JSON imported successfully!");
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Failed to import JSON file.",
        "error"
      );
    } finally {
      event.target.value = "";
    }
  };

  const handleCloudSave = async () => {
    setCloudBusy(true);
    try {
      await saveProfileToCloud(syncKey, profile);
      onNotify("Profile synced to Firebase Firestore!");
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Cloud save failed.",
        "error"
      );
    } finally {
      setCloudBusy(false);
    }
  };

  const handleCloudLoad = async () => {
    setCloudBusy(true);
    try {
      const loaded = await loadProfileFromCloud(syncKey);
      onChange(loaded);
      onNotify("Profile loaded from Firebase Firestore!");
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Cloud load failed.",
        "error"
      );
    } finally {
      setCloudBusy(false);
    }
  };

  const renderDocumentList = (
    items: StoredDocumentMeta[],
    kind: DocumentKind,
    emptyLabel: string
  ) => {
    if (items.length === 0) {
      return (
        <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
          {emptyLabel}
        </p>
      );
    }

    return (
      <div className="space-y-3">
        {items.map((doc) => (
          <div
            key={doc.id}
            className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-200">
                  {doc.fileName}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {formatBytes(doc.sizeBytes)} • Stored locally in browser PDF vault
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => handleOpenPdf(doc)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Preview
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(doc)}
                  className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300"
                >
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => handleTriggerPdfUpload(kind, doc.id)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  Replace
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveDocument(doc.id)}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-400"
                >
                  Remove
                </button>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                value={doc.roleLabel}
                onChange={(e) =>
                  handleDocumentPatch(doc.id, { roleLabel: e.target.value })
                }
                placeholder={
                  kind === "resume"
                    ? "Role label (e.g. Frontend SDE, Data Science)"
                    : "Cover letter label (e.g. General / Startup)"
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              {kind === "resume" && (
                <input
                  type="url"
                  value={doc.driveLink ?? ""}
                  onChange={(e) =>
                    handleDocumentPatch(doc.id, { driveLink: e.target.value })
                  }
                  placeholder="Optional Drive/PDF URL for this role"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              )}
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Export / Import Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Portable Profile JSON
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Auto-saved locally. Export to sync with the FormFlash Browser Extension.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
            >
              Export Profile JSON
            </button>
            <button
              type="button"
              onClick={handleImportClick}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Import Profile JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileChange}
              className="hidden"
            />
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={handlePdfSelected}
              className="hidden"
            />
          </div>
        </div>
      </section>

      {/* Core Fields */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Core Applicant Details
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Essential fields matched across job and campus placement forms.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {CORE_FIELD_META.map((field) => (
            <label key={field.key} className="block space-y-1.5">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {field.label}
              </span>
              <input
                type={field.inputType}
                value={profile[field.key]}
                onChange={(e) => handleStandardChange(field.key, e.target.value)}
                placeholder={field.placeholder}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Resume & Cover Letter PDF Vault */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Resume &amp; Cover Letter PDFs
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Store multiple role-specific Resume PDFs and Cover Letter PDFs locally.
              When you have more than one, Pre-Fill asks which role resume to use.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleTriggerPdfUpload("resume")}
              className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
            >
              + Add Resume PDF
            </button>
            <button
              type="button"
              onClick={() => handleTriggerPdfUpload("coverLetter")}
              className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
            >
              + Add Cover Letter PDF
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Resumes ({resumes.length})
            </h3>
            {renderDocumentList(
              resumes,
              "resume",
              "No Resume PDFs stored yet. Add one or more role-specific resumes."
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Cover Letters ({coverLetters.length})
            </h3>
            {renderDocumentList(
              coverLetters,
              "coverLetter",
              "No Cover Letter PDFs stored yet. Optional — add one if applications request it."
            )}
          </div>
        </div>
      </section>

      {/* Optional Fields */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Academic &amp; Portfolio (Optional)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Filled whenever forms ask for institution, department, CGPA, or website.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {OPTIONAL_FIELD_META.map((field) => (
            <label key={field.key} className="block space-y-1.5">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {field.label}
              </span>
              <input
                type={field.inputType}
                value={profile[field.key]}
                onChange={(e) => handleStandardChange(field.key, e.target.value)}
                placeholder={field.placeholder}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Custom Key-Value Fields */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Custom Key-Value Fields
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add custom questions (e.g., City, Graduation Year, Backlog Status).
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddCustomField}
            className="shrink-0 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
          >
            + Add Field
          </button>
        </div>

        {profile.customFields.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            No custom fields added yet. Click &ldquo;+ Add Field&rdquo; to create one.
          </p>
        ) : (
          <div className="space-y-3">
            {profile.customFields.map((item, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) =>
                      handleCustomFieldChange(idx, { label: e.target.value })
                    }
                    placeholder="Label (e.g. Current City)"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={item.keywords.join(", ")}
                    onChange={(e) =>
                      handleCustomFieldChange(idx, {
                        keywords: e.target.value
                          .split(",")
                          .map((k) => k.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="Keywords (city, location)"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={item.value}
                      onChange={(e) =>
                        handleCustomFieldChange(idx, { value: e.target.value })
                      }
                      placeholder="Value"
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomField(idx)}
                      aria-label="Remove custom field"
                      className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-400"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Optional Firebase Cloud Sync */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Optional Cloud Sync (Firebase Firestore)
              </h2>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  firebaseReady
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                }`}
              >
                {firebaseReady ? "Configured" : "Local-Only Mode"}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {firebaseReady
                ? "Enter a personal Sync Key to push or pull your Profile Vault."
                : "Configure NEXT_PUBLIC_FIREBASE_* in .env.local to enable real-time cloud sync."}
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={syncKey}
            onChange={(e) => setSyncKey(e.target.value)}
            placeholder="Sync Key / Profile ID (e.g. koushik-job-profile)"
            disabled={!firebaseReady || cloudBusy}
            className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleCloudSave}
              disabled={!firebaseReady || cloudBusy}
              className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900"
            >
              Push
            </button>
            <button
              type="button"
              onClick={handleCloudLoad}
              disabled={!firebaseReady || cloudBusy}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              Pull
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
