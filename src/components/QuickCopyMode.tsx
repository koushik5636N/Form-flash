"use client";

import { useState } from "react";
import { downloadStoredPdf, formatBytes, openStoredPdf } from "@/lib/pdfVault";
import {
  ALL_STANDARD_FIELD_META,
  StoredDocumentMeta,
  UserProfile,
} from "@/types/profile";

interface QuickCopyModeProps {
  profile: UserProfile;
  authFallbackBanner: string | null;
  onDismissBanner: () => void;
  onGoToVault: () => void;
}

interface CopyItem {
  id: string;
  label: string;
  value: string;
  badge: string;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function QuickCopyMode({
  profile,
  authFallbackBanner,
  onDismissBanner,
  onGoToVault,
}: QuickCopyModeProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toastLabel, setToastLabel] = useState<string | null>(null);

  const documents = profile.documents ?? [];

  const items: CopyItem[] = [
    ...ALL_STANDARD_FIELD_META.filter(
      (field) => profile[field.key].trim().length > 0
    ).map((field) => ({
      id: field.key,
      label: field.label,
      value: profile[field.key],
      badge: field.group === "core" ? "Core" : "Optional",
    })),
    ...profile.customFields
      .filter((item) => item.value.trim().length > 0)
      .map((item, idx) => ({
        id: `custom-${idx}`,
        label: item.label || `Custom Field ${idx + 1}`,
        value: item.value,
        badge: "Custom",
      })),
  ];

  const handleCopy = async (item: CopyItem) => {
    const ok = await copyTextToClipboard(item.value);
    if (!ok) return;
    setCopiedId(item.id);
    setToastLabel(item.label);
    window.setTimeout(() => {
      setCopiedId((current) => (current === item.id ? null : current));
    }, 1500);
    window.setTimeout(() => {
      setToastLabel((current) => (current === item.label ? null : current));
    }, 1800);
  };

  const handlePdfAction = async (
    doc: StoredDocumentMeta,
    action: "download" | "open"
  ) => {
    const ok =
      action === "download"
        ? await downloadStoredPdf(doc.id, doc.fileName)
        : await openStoredPdf(doc.id);
    if (!ok) {
      setToastLabel(`PDF missing on this device (${doc.fileName})`);
      window.setTimeout(() => setToastLabel(null), 2000);
    }
  };

  return (
    <div className="space-y-6">
      {authFallbackBanner && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200"
        >
          <div className="space-y-1">
            <p className="text-sm font-bold">
              Login-Restricted Form Detected — Switched to Quick-Copy Mode
            </p>
            <p className="text-xs leading-relaxed">{authFallbackBanner}</p>
          </div>
          <button
            type="button"
            onClick={onDismissBanner}
            className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold hover:bg-amber-200/60 dark:hover:bg-amber-900/50"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="space-y-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Quick-Copy Cards
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tap any card below to copy instantly for login-restricted mobile forms.
          </p>
        </div>

        {items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Your Profile Vault is empty.
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Save your details in the Profile Vault tab to unlock one-tap copy cards.
            </p>
            <button
              type="button"
              onClick={onGoToVault}
              className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
            >
              Open Profile Vault
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {items.map((item) => {
              const isCopied = copiedId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleCopy(item)}
                  className={`group flex min-h-[84px] w-full cursor-pointer touch-manipulation flex-col justify-between rounded-2xl border p-4 text-left shadow-sm transition active:scale-[0.98] ${
                    isCopied
                      ? "border-emerald-500 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950/40"
                      : "border-slate-200 bg-white hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500 dark:hover:bg-slate-800/80"
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {item.label}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        isCopied
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {isCopied ? "Copied!" : item.badge}
                    </span>
                  </div>
                  <p className="mt-2 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.value}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {documents.length > 0 && (
        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Stored Resumes &amp; Cover Letters (PDFs)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Download the right PDF for your role before selecting a file in Google Forms.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                      {doc.kind === "resume" ? "Resume PDF" : "Cover Letter PDF"}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {formatBytes(doc.sizeBytes)}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                    {doc.roleLabel || doc.fileName}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {doc.fileName}
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handlePdfAction(doc, "download")}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
                  >
                    Download PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePdfAction(doc, "open")}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    Open
                  </button>
                  {doc.driveLink && (
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy({
                          id: `doc-link-${doc.id}`,
                          label: `${doc.roleLabel || "Resume"} Link`,
                          value: doc.driveLink || "",
                          badge: "Link",
                        })
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      Copy Link
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {toastLabel && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-lg dark:bg-emerald-500 dark:text-slate-950"
        >
          {toastLabel.startsWith("PDF missing") ? toastLabel : `Copied! (${toastLabel})`}
        </div>
      )}
    </div>
  );
}
