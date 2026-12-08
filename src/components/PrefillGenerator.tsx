"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { downloadStoredPdf, formatBytes } from "@/lib/pdfVault";
import { StoredDocumentMeta, UserProfile } from "@/types/profile";

interface PrefillQuestionResult {
  title: string;
  entryId: string | null;
  matchedField: string | null;
  matchedKeyword: string | null;
  valuePreview: string | null;
  isFileUpload: boolean;
  uploadCategory?: "resume" | "coverLetter" | "other";
  status: "matched" | "file_upload" | "empty_in_vault" | "manual";
}

interface PrefillApiResponse {
  prefillUrl?: string;
  formTitle?: string;
  matchedCount?: number;
  manualCount?: number;
  totalQuestions?: number;
  questions?: PrefillQuestionResult[];
  requiresAuth?: boolean;
  error?: string;
}

interface PrefillGeneratorProps {
  profile: UserProfile;
  sharedFormUrl?: string | null;
  onClearSharedUrl?: () => void;
  onRequireAuth: (message: string) => void;
}

export function PrefillGenerator({
  profile,
  sharedFormUrl,
  onClearSharedUrl,
  onRequireAuth,
}: PrefillGeneratorProps) {
  const [formUrl, setFormUrl] = useState(sharedFormUrl ?? "");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<PrefillApiResponse | null>(null);
  const autoTriggeredUrlRef = useRef<string | null>(null);

  const documents = profile.documents ?? [];
  const resumes = documents.filter((d) => d.kind === "resume");
  const coverLetters = documents.filter((d) => d.kind === "coverLetter");

  const [selectedResumeId, setSelectedResumeId] = useState<string>("");
  const [selectedCoverId, setSelectedCoverId] = useState<string>("");

  const effectiveResume: StoredDocumentMeta | undefined =
    resumes.find((r) => r.id === selectedResumeId) ??
    (resumes.length === 1 ? resumes[0] : undefined);

  const effectiveCover: StoredDocumentMeta | undefined =
    coverLetters.find((c) => c.id === selectedCoverId) ??
    (coverLetters.length === 1 ? coverLetters[0] : undefined);

  const needsResumeChoice = resumes.length > 1 && !effectiveResume;

  const runPrefillScan = useCallback(
    async (targetUrl: string, overrideResume?: StoredDocumentMeta) => {
      const trimmed = targetUrl.trim();
      if (!trimmed) {
        setErrorMsg("Paste a Google Form link first.");
        return;
      }

      const chosenResume = overrideResume ?? effectiveResume;
      if (resumes.length > 1 && !chosenResume) {
        setErrorMsg(
          "You have multiple resumes stored. Please select which resume to use for this role above."
        );
        return;
      }

      setErrorMsg(null);
      setResult(null);
      setLoading(true);

      const effectiveProfile: UserProfile = {
        ...profile,
        resumeLink: chosenResume?.driveLink?.trim() || profile.resumeLink,
      };

      try {
        const response = await fetch("/api/prefill", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ formUrl: trimmed, profile: effectiveProfile }),
        });

        const data = (await response.json()) as PrefillApiResponse;

        if (response.status === 401 || data.requiresAuth) {
          onRequireAuth(
            data.error ||
              "This Google Form requires Google Sign-In, so server pre-fill is blocked. Use Quick-Copy cards below or the Browser Extension on PC/Android."
          );
          return;
        }

        if (!response.ok) {
          setErrorMsg(data.error || `Request failed (${response.status}).`);
          return;
        }

        setResult(data);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Network error generating link."
        );
      } finally {
        setLoading(false);
        onClearSharedUrl?.();
      }
    },
    [effectiveResume, onClearSharedUrl, onRequireAuth, profile, resumes.length]
  );

  useEffect(() => {
    if (!sharedFormUrl) return;
    if (autoTriggeredUrlRef.current === sharedFormUrl) return;
    if (needsResumeChoice) return;

    autoTriggeredUrlRef.current = sharedFormUrl;
    const timer = window.setTimeout(() => {
      setFormUrl(sharedFormUrl);
      void runPrefillScan(sharedFormUrl);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [needsResumeChoice, runPrefillScan, sharedFormUrl]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await runPrefillScan(formUrl);
  };

  const manualQuestions =
    result?.questions?.filter((q) => q.status !== "matched") ?? [];

  const handleQuickDownload = async (doc: StoredDocumentMeta | undefined) => {
    if (!doc) return;
    const ok = await downloadStoredPdf(doc.id, doc.fileName);
    if (!ok) {
      setErrorMsg(
        `Stored file "${doc.fileName}" was not found in this browser's PDF vault.`
      );
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Google Form Pre-Fill Link Generator
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Paste any public <code className="font-mono">docs.google.com/forms</code> or{" "}
          <code className="font-mono">forms.gle</code> link — or tap{" "}
          <strong>Share → FormFlash</strong> directly from Chrome/WhatsApp on Android.
        </p>

        {/* Multi-Resume Picker when > 1 Resume PDF is stored */}
        {resumes.length > 1 && (
          <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/30">
            <p className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
              Select which Resume to use for this role ({resumes.length} saved):
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {resumes.map((doc) => {
                const isSelected = effectiveResume?.id === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => {
                      setSelectedResumeId(doc.id);
                      setErrorMsg(null);
                      if (
                        sharedFormUrl &&
                        autoTriggeredUrlRef.current !== sharedFormUrl
                      ) {
                        autoTriggeredUrlRef.current = sharedFormUrl;
                        void runPrefillScan(sharedFormUrl, doc);
                      }
                    }}
                    className={`cursor-pointer touch-manipulation rounded-xl border p-2.5 text-left transition ${
                      isSelected
                        ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                        : "border-indigo-200 bg-white text-slate-800 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    }`}
                  >
                    <p className="truncate text-xs font-bold">
                      {doc.roleLabel || doc.fileName}
                    </p>
                    <p
                      className={`truncate text-[11px] ${
                        isSelected
                          ? "text-indigo-100"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {doc.fileName} • {formatBytes(doc.sizeBytes)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Multi-Cover Letter Picker when > 1 Cover Letter PDF is stored */}
        {coverLetters.length > 1 && (
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
              Select Cover Letter PDF ({coverLetters.length} saved):
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {coverLetters.map((doc) => {
                const isSelected = effectiveCover?.id === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setSelectedCoverId(doc.id)}
                    className={`cursor-pointer touch-manipulation rounded-xl border p-2.5 text-left transition ${
                      isSelected
                        ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-800 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    }`}
                  >
                    <p className="truncate text-xs font-bold">
                      {doc.roleLabel || doc.fileName}
                    </p>
                    <p
                      className={`truncate text-[11px] ${
                        isSelected
                          ? "text-indigo-100"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {doc.fileName} • {formatBytes(doc.sizeBytes)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <input
            type="url"
            value={formUrl}
            onChange={(e) => setFormUrl(e.target.value)}
            placeholder="https://docs.google.com/forms/d/e/.../viewform"
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
          />

          <button
            type="submit"
            disabled={loading}
            className="w-full cursor-pointer touch-manipulation rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
          >
            {loading ? "Scanning Form Fields..." : "Generate Pre-Filled Form"}
          </button>
        </form>

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            {errorMsg}
          </div>
        )}
      </section>

      {result && result.prefillUrl && (
        <section className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm dark:border-emerald-900/60 dark:bg-slate-900 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                Pre-Fill Ready
              </p>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {result.formTitle || "Google Form"}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Auto-filled {result.matchedCount ?? 0} of{" "}
                {result.totalQuestions ?? 0} questions
                {manualQuestions.length > 0
                  ? ` • ${manualQuestions.length} need manual input`
                  : ""}
              </p>
            </div>

            <a
              href={result.prefillUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
            >
              Open Pre-Filled Form ↗
            </a>
          </div>

          {manualQuestions.length > 0 && (
            <div
              role="status"
              className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <p className="text-xs font-bold">
                Heads up: {manualQuestions.length}{" "}
                {manualQuestions.length === 1 ? "field needs" : "fields need"} to
                be filled by yourself after opening the form
              </p>
              <p className="mt-1 text-xs leading-relaxed opacity-90">
                These questions are either not saved in your Profile Vault yet or
                require manual file upload:{" "}
                <span className="font-semibold">
                  {manualQuestions.map((q) => q.title).join(", ")}
                </span>
              </p>
            </div>
          )}

          {result.questions && result.questions.length > 0 && (
            <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {result.questions.map((q, idx) => {
                const targetDoc =
                  q.uploadCategory === "coverLetter"
                    ? effectiveCover
                    : q.uploadCategory === "resume"
                      ? effectiveResume
                      : undefined;

                return (
                  <div
                    key={`${q.entryId ?? "q"}-${idx}`}
                    className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs ${
                      q.status !== "matched"
                        ? "bg-amber-50/50 dark:bg-amber-950/15"
                        : ""
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-slate-800 dark:text-slate-200">
                        {q.title}
                      </p>
                      {q.entryId && (
                        <p className="font-mono text-[11px] text-slate-400">
                          entry.{q.entryId}
                        </p>
                      )}
                      {q.status === "file_upload" && targetDoc && (
                        <p className="mt-0.5 text-[11px] text-amber-800 dark:text-amber-300">
                          Ready to attach:{" "}
                          <span className="font-semibold">
                            {targetDoc.roleLabel || targetDoc.fileName}
                          </span>{" "}
                          ({targetDoc.fileName})
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {q.status === "file_upload" && targetDoc && (
                        <button
                          type="button"
                          onClick={() => handleQuickDownload(targetDoc)}
                          className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-amber-700"
                        >
                          Download PDF
                        </button>
                      )}
                      {q.status === "file_upload" ? (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          Upload Manually
                        </span>
                      ) : q.status === "empty_in_vault" ? (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          Empty in Vault — Fill Yourself
                        </span>
                      ) : q.status === "matched" && q.matchedField ? (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                          {q.matchedField}
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          Fill Yourself
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
