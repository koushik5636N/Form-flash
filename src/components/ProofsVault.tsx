"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import {
  deleteProofImageBlob,
  getProofImageBlob,
  loadProofMetadataList,
  saveProofImageBlob,
  saveProofMetadataList,
  SubmissionProofRecord,
} from "@/lib/proofVault";

interface ProofsVaultProps {
  onNotify: (message: string, variant?: "success" | "error") => void;
}

export function ProofsVault({ onNotify }: ProofsVaultProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [proofs, setProofs] = useState<SubmissionProofRecord[]>(() =>
    loadProofMetadataList()
  );
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [formTitle, setFormTitle] = useState("");
  const [formUrl, setFormUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];

    async function loadThumbnails() {
      const nextMap: Record<string, string> = {};
      for (const item of proofs) {
        const blob = await getProofImageBlob(item.id);
        if (blob && !cancelled) {
          const url = URL.createObjectURL(blob);
          createdUrls.push(url);
          nextMap[item.id] = url;
        }
      }
      if (!cancelled) {
        setPreviewUrls(nextMap);
      }
    }

    loadThumbnails();
    return () => {
      cancelled = true;
      for (const u of createdUrls) URL.revokeObjectURL(u);
    };
  }, [proofs]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
  };

  const handleSaveProof = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedFile) {
      onNotify("Attach a confirmation screenshot image first.", "error");
      return;
    }

    const id = `proof-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    try {
      await saveProofImageBlob(id, selectedFile);
      const record: SubmissionProofRecord = {
        id,
        formTitle: formTitle.trim() || selectedFile.name.replace(/\.[^.]+$/, ""),
        formUrl: formUrl.trim(),
        submittedAt: new Date().toISOString(),
        fileName: selectedFile.name,
        mimeType: selectedFile.type || "image/png",
      };
      const updated = [record, ...proofs];
      setProofs(updated);
      saveProofMetadataList(updated);
      setFormTitle("");
      setFormUrl("");
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      onNotify("Submission proof saved locally!");
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Failed to save screenshot.",
        "error"
      );
    }
  };

  const handleDownloadProof = async (item: SubmissionProofRecord) => {
    const blob = await getProofImageBlob(item.id);
    if (!blob) {
      onNotify("Screenshot file not found on this device.", "error");
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = item.fileName || "submission-proof.png";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleDeleteProof = async (id: string) => {
    await deleteProofImageBlob(id);
    const updated = proofs.filter((p) => p.id !== id);
    setProofs(updated);
    saveProofMetadataList(updated);
    onNotify("Proof removed.");
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Submission Confirmation Proofs
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Save confirmation screenshots from your phone or desktop right inside FormFlash
          (on PC/Android with the Browser Extension, screenshots are captured automatically on submit).
        </p>

        <form onSubmit={handleSaveProof} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="Role / Company / Form Title"
              className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <input
              type="url"
              value={formUrl}
              onChange={(e) => setFormUrl(e.target.value)}
              placeholder="Form URL (optional)"
              className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="block w-full text-xs text-slate-600 file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-slate-800 hover:file:bg-slate-200 dark:text-slate-300 dark:file:bg-slate-800 dark:file:text-slate-200"
            />
            <button
              type="submit"
              className="shrink-0 cursor-pointer touch-manipulation rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
            >
              + Save Proof Screenshot
            </button>
          </div>
        </form>
      </section>

      {proofs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No submission proofs saved here yet.
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Attach a confirmation screenshot above after submitting an application.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {proofs.map((item) => {
            const thumb = previewUrls[item.id];
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  {thumb && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumb}
                      alt={item.formTitle}
                      className="mb-3 h-36 w-full rounded-xl border border-slate-200 object-cover dark:border-slate-800"
                    />
                  )}
                  <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                    {item.formTitle}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {new Date(item.submittedAt).toLocaleString()}
                  </p>
                  {item.formUrl && (
                    <a
                      href={item.formUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 block truncate text-[11px] text-indigo-600 underline dark:text-indigo-400"
                    >
                      {item.formUrl}
                    </a>
                  )}
                </div>

                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadProof(item)}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
                  >
                    Download PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProof(item.id)}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-400"
                  >
                    Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
