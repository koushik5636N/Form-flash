"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { ActiveTab, Header } from "@/components/Header";
import { PrefillGenerator } from "@/components/PrefillGenerator";
import { ProfileVault } from "@/components/ProfileVault";
import { ProofsVault } from "@/components/ProofsVault";
import { QuickCopyMode } from "@/components/QuickCopyMode";
import { extractSharedFormUrl } from "@/lib/shareTarget";
import {
  getProfileSnapshot,
  getServerProfileSnapshot,
  getServerThemeSnapshot,
  getThemeSnapshot,
  saveProfileToStorage,
  saveThemeToStorage,
  subscribeProfile,
  subscribeTheme,
} from "@/lib/storage";
import { ALL_STANDARD_FIELD_META, UserProfile } from "@/types/profile";

function getSharedUrlSnapshot(): string | null {
  if (typeof window === "undefined") return null;
  return extractSharedFormUrl(window.location.search);
}

function getServerSharedUrlSnapshot(): string | null {
  return null;
}

function subscribeNoop(): () => void {
  return () => {};
}

export default function HomePage() {
  const profile = useSyncExternalStore(
    subscribeProfile,
    getProfileSnapshot,
    getServerProfileSnapshot
  );
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    getServerThemeSnapshot
  );
  const initialSharedUrl = useSyncExternalStore(
    subscribeNoop,
    getSharedUrlSnapshot,
    getServerSharedUrlSnapshot
  );

  const [tabOverride, setTabOverride] = useState<ActiveTab | null>(null);
  const [sharedUrlCleared, setSharedUrlCleared] = useState(false);
  const [authFallbackBanner, setAuthFallbackBanner] = useState<string | null>(
    null
  );
  const [toast, setToast] = useState<{
    message: string;
    variant: "success" | "error";
  } | null>(null);

  const activeSharedUrl = sharedUrlCleared ? null : initialSharedUrl;
  const activeTab: ActiveTab =
    tabOverride ?? (activeSharedUrl ? "prefill" : "vault");

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const handleClearSharedUrl = useCallback(() => {
    setTabOverride("prefill");
    setSharedUrlCleared(true);
    if (typeof window !== "undefined" && window.location.search) {
      window.history.replaceState({}, "", "/");
    }
  }, []);

  const handleProfileChange = (updated: UserProfile) => {
    saveProfileToStorage(updated);
  };

  const handleToggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    saveThemeToStorage(next);
  };

  const handleNotify = (
    message: string,
    variant: "success" | "error" = "success"
  ) => {
    setToast({ message, variant });
    window.setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 2600);
  };

  const handleRequireAuth = (message: string) => {
    setAuthFallbackBanner(message);
    setTabOverride("quick-copy");
  };

  const filledCount = ALL_STANDARD_FIELD_META.filter(
    (f) => profile[f.key].trim().length > 0
  ).length;

  return (
    <div className="min-h-screen pb-14">
      <Header
        activeTab={activeTab}
        onTabChange={setTabOverride}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        filledCount={filledCount}
        totalStandardCount={ALL_STANDARD_FIELD_META.length}
      />

      <main className="mx-auto max-w-3xl px-4 pt-5">
        {activeTab === "vault" && (
          <ProfileVault
            profile={profile}
            onChange={handleProfileChange}
            onNotify={handleNotify}
          />
        )}

        {activeTab === "quick-copy" && (
          <QuickCopyMode
            profile={profile}
            authFallbackBanner={authFallbackBanner}
            onDismissBanner={() => setAuthFallbackBanner(null)}
            onGoToVault={() => setTabOverride("vault")}
          />
        )}

        {activeTab === "prefill" && (
          <PrefillGenerator
            profile={profile}
            sharedFormUrl={activeSharedUrl}
            onClearSharedUrl={handleClearSharedUrl}
            onRequireAuth={handleRequireAuth}
          />
        )}

        {activeTab === "proofs" && <ProofsVault onNotify={handleNotify} />}

        <footer className="mt-8 rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-600 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                100% Private Per-Browser Vault • Safe to Share
              </p>
              <p className="mt-0.5">
                Every visitor&apos;s details, PDFs, and proofs stay locally on their own device. Want 1-click auto-fill on login-required forms?
              </p>
            </div>
            <a
              href="/formflash-extension.zip"
              download="formflash-extension.zip"
              className="inline-flex shrink-0 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300"
            >
              Download Extension (.zip)
            </a>
          </div>
        </footer>
      </main>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 rounded-xl px-4 py-2.5 text-xs font-semibold text-white shadow-lg ${
            toast.variant === "error"
              ? "bg-rose-600"
              : "bg-slate-900 dark:bg-indigo-600"
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
