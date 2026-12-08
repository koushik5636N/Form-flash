import {
  ALL_STANDARD_FIELD_META,
  CustomField,
  EMPTY_PROFILE,
  StoredDocumentMeta,
  UserProfile,
} from "@/types/profile";

export const PROFILE_STORAGE_KEY = "formflash_profile_v1";
export const THEME_STORAGE_KEY = "formflash_theme";

const profileListeners = new Set<() => void>();
const themeListeners = new Set<() => void>();

let cachedProfileRaw: string | null | undefined;
let cachedProfileObj: UserProfile = EMPTY_PROFILE;
let memoryTheme: "light" | "dark" | null = null;

function emitProfileChange() {
  for (const listener of profileListeners) listener();
}

function emitThemeChange() {
  for (const listener of themeListeners) listener();
}

function safeGetStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Fallback to in-memory state when storage is restricted on mobile browsers
  }
}

function normalizeCustomField(item: unknown): CustomField | null {
  if (!item || typeof item !== "object") return null;
  const record = item as Record<string, unknown>;
  const label = typeof record.label === "string" ? record.label : "";
  const value = typeof record.value === "string" ? record.value : "";

  let keywords: string[] = [];
  if (Array.isArray(record.keywords)) {
    keywords = record.keywords
      .filter((kw): kw is string => typeof kw === "string")
      .map((kw) => kw.trim())
      .filter(Boolean);
  } else if (typeof record.keywords === "string") {
    keywords = record.keywords
      .split(",")
      .map((kw) => kw.trim())
      .filter(Boolean);
  }

  return { label, keywords, value };
}

function normalizeDocumentMeta(item: unknown): StoredDocumentMeta | null {
  if (!item || typeof item !== "object") return null;
  const record = item as Record<string, unknown>;
  const id = typeof record.id === "string" ? record.id : "";
  const fileName = typeof record.fileName === "string" ? record.fileName : "";
  if (!id || !fileName) return null;

  const kind = record.kind === "coverLetter" ? "coverLetter" : "resume";
  const roleLabel =
    typeof record.roleLabel === "string" ? record.roleLabel : "";
  const sizeBytes =
    typeof record.sizeBytes === "number" && Number.isFinite(record.sizeBytes)
      ? record.sizeBytes
      : 0;
  const driveLink =
    typeof record.driveLink === "string" ? record.driveLink : "";
  const updatedAt =
    typeof record.updatedAt === "string"
      ? record.updatedAt
      : new Date().toISOString();

  return { id, kind, roleLabel, fileName, sizeBytes, driveLink, updatedAt };
}

/**
 * Validates and normalizes imported or stored profile JSON to the shared FormFlash schema.
 */
export function normalizeProfile(raw: unknown): UserProfile {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid profile JSON: expected an object.");
  }

  const record = raw as Record<string, unknown>;
  const normalized: UserProfile = {
    ...EMPTY_PROFILE,
    customFields: [],
    documents: [],
  };

  for (const field of ALL_STANDARD_FIELD_META) {
    const val = record[field.key];
    normalized[field.key] = typeof val === "string" ? val : "";
  }

  if (Array.isArray(record.customFields)) {
    normalized.customFields = record.customFields
      .map(normalizeCustomField)
      .filter((item): item is CustomField => item !== null);
  }

  if (Array.isArray(record.documents)) {
    normalized.documents = record.documents
      .map(normalizeDocumentMeta)
      .filter((item): item is StoredDocumentMeta => item !== null);
  }

  return normalized;
}

export function getProfileSnapshot(): UserProfile {
  if (typeof window === "undefined") return EMPTY_PROFILE;
  const raw = safeGetStorage(PROFILE_STORAGE_KEY);
  if (raw === cachedProfileRaw) {
    return cachedProfileObj;
  }
  cachedProfileRaw = raw;
  if (!raw) {
    cachedProfileObj = EMPTY_PROFILE;
    return cachedProfileObj;
  }
  try {
    cachedProfileObj = normalizeProfile(JSON.parse(raw));
  } catch {
    cachedProfileObj = EMPTY_PROFILE;
  }
  return cachedProfileObj;
}

export function getServerProfileSnapshot(): UserProfile {
  return EMPTY_PROFILE;
}

export function subscribeProfile(listener: () => void): () => void {
  profileListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === PROFILE_STORAGE_KEY) listener();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    profileListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

export function saveProfileToStorage(profile: UserProfile): void {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(profile);
  cachedProfileRaw = serialized;
  cachedProfileObj = profile;
  safeSetStorage(PROFILE_STORAGE_KEY, serialized);
  emitProfileChange();
}

export function getThemeSnapshot(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  const saved = safeGetStorage(THEME_STORAGE_KEY);
  if (saved === "dark" || saved === "light") return saved;
  if (memoryTheme) return memoryTheme;
  try {
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  } catch {
    return "light";
  }
}

export function getServerThemeSnapshot(): "light" | "dark" {
  return "light";
}

export function subscribeTheme(listener: () => void): () => void {
  themeListeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === THEME_STORAGE_KEY) listener();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    themeListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

export function saveThemeToStorage(theme: "light" | "dark"): void {
  if (typeof window === "undefined") return;
  memoryTheme = theme;
  safeSetStorage(THEME_STORAGE_KEY, theme);
  emitThemeChange();
}

export function exportProfileToJsonFile(profile: UserProfile): void {
  const payload = JSON.stringify(profile, null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "formflash-profile.json";
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
