import { matchQuestionToProfile } from "@/lib/matcher";
import { UserProfile } from "@/types/profile";

export type QuestionFillStatus =
  | "matched"
  | "file_upload"
  | "empty_in_vault"
  | "manual";

export type UploadCategory = "resume" | "coverLetter" | "other";

export interface ParsedFormQuestion {
  title: string;
  entryId: string | null;
  matchedField: string | null;
  matchedKeyword: string | null;
  valuePreview: string | null;
  isFileUpload: boolean;
  uploadCategory?: UploadCategory;
  status: QuestionFillStatus;
}

export interface PrefillBuildResult {
  prefillUrl: string;
  formTitle: string;
  matchedCount: number;
  manualCount: number;
  totalQuestions: number;
  questions: ParsedFormQuestion[];
}

const ALLOWED_FORM_HOSTS = new Set(["docs.google.com", "forms.gle"]);

export function validateGoogleFormUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Invalid URL format. Paste a valid Google Form link.");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("URL must start with https:// or http://.");
  }

  if (!ALLOWED_FORM_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(
      "Only docs.google.com/forms and forms.gle URLs are supported."
    );
  }

  if (
    parsed.hostname.toLowerCase() === "docs.google.com" &&
    !parsed.pathname.startsWith("/forms/")
  ) {
    throw new Error("URL must point to a Google Form (/forms/...).");
  }

  return parsed;
}

/**
 * Extracts the embedded FB_PUBLIC_LOAD_DATA_ JS array from Google Forms HTML
 * using string-aware bracket matching so semicolons/brackets inside text do not break parsing.
 */
export function extractFbPublicLoadData(html: string): unknown[] | null {
  const markerMatch = /FB_PUBLIC_LOAD_DATA_\s*=\s*/.exec(html);
  if (!markerMatch) return null;

  const startSearchIdx = markerMatch.index + markerMatch[0].length;
  const openBracketIdx = html.indexOf("[", startSearchIdx);
  if (openBracketIdx === -1) return null;

  let depth = 0;
  let inString: '"' | "'" | null = null;
  let escaped = false;

  for (let i = openBracketIdx; i < html.length; i++) {
    const ch = html[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === inString) {
        inString = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      inString = ch;
    } else if (ch === "[") {
      depth++;
    } else if (ch === "]") {
      depth--;
      if (depth === 0) {
        const jsonSlice = html.slice(openBracketIdx, i + 1);
        try {
          const parsed = JSON.parse(jsonSlice);
          return Array.isArray(parsed) ? parsed : null;
        } catch {
          return null;
        }
      }
    }
  }

  return null;
}

export function isLoginRequiredResponse(
  finalUrl: string,
  status: number,
  html: string,
  parsedData: unknown[] | null
): boolean {
  const lowerUrl = finalUrl.toLowerCase();
  if (
    lowerUrl.includes("accounts.google.com") ||
    lowerUrl.includes("servicelogin") ||
    lowerUrl.includes("/v3/signin")
  ) {
    return true;
  }

  if (status === 401 || status === 403) {
    return true;
  }

  if (!parsedData) {
    const lowerHtml = html.toLowerCase();
    if (
      lowerHtml.includes("accounts.google.com") ||
      lowerHtml.includes("sign in to continue") ||
      lowerHtml.includes("you need permission") ||
      lowerHtml.includes("must be signed in")
    ) {
      return true;
    }
  }

  return false;
}

function normalizeViewformBaseUrl(rawUrl: string): URL {
  const url = new URL(rawUrl);
  url.search = "";
  url.hash = "";

  if (url.pathname.endsWith("/edit") || url.pathname.endsWith("/prefill")) {
    url.pathname = url.pathname.replace(/\/(edit|prefill)$/, "/viewform");
  } else if (
    url.hostname === "docs.google.com" &&
    url.pathname.startsWith("/forms/") &&
    !url.pathname.endsWith("/viewform")
  ) {
    url.pathname = `${url.pathname.replace(/\/+$/, "")}/viewform`;
  }

  return url;
}

function detectUploadCategory(title: string): UploadCategory {
  const lower = title.toLowerCase();
  if (
    lower.includes("cover letter") ||
    lower.includes("cover-letter") ||
    lower.includes("covering letter") ||
    lower.includes("motivation letter")
  ) {
    return "coverLetter";
  }
  if (
    lower.includes("resume") ||
    lower.includes("cv") ||
    lower.includes("curriculum vitae") ||
    lower.includes("bio-data") ||
    lower.includes("biodata")
  ) {
    return "resume";
  }
  return "other";
}

function resolveQuestionMatch(
  title: string,
  entryId: string | null,
  profile: UserProfile
): ParsedFormQuestion {
  const filledMatch = entryId ? matchQuestionToProfile(title, profile) : null;
  if (filledMatch && entryId) {
    return {
      title,
      entryId,
      matchedField: filledMatch.label,
      matchedKeyword: filledMatch.matchedKeyword,
      valuePreview: filledMatch.value,
      isFileUpload: false,
      status: "matched",
    };
  }

  const ruleMatchIgnoringEmpty = entryId
    ? matchQuestionToProfile(title, profile, { includeEmpty: true })
    : null;

  if (ruleMatchIgnoringEmpty) {
    return {
      title,
      entryId,
      matchedField: ruleMatchIgnoringEmpty.label,
      matchedKeyword: ruleMatchIgnoringEmpty.matchedKeyword,
      valuePreview: null,
      isFileUpload: false,
      status: "empty_in_vault",
    };
  }

  return {
    title,
    entryId,
    matchedField: null,
    matchedKeyword: null,
    valuePreview: null,
    isFileUpload: false,
    status: "manual",
  };
}

export function buildPrefillResult(
  finalUrl: string,
  parsedData: unknown[],
  profile: UserProfile
): PrefillBuildResult {
  const formBody = Array.isArray(parsedData[1]) ? parsedData[1] : [];
  const rawTitle =
    (typeof formBody[8] === "string" && formBody[8].trim()) ||
    (typeof parsedData[3] === "string" && parsedData[3].trim()) ||
    "Google Form";

  const rawItems = Array.isArray(formBody[1]) ? formBody[1] : [];

  const targetUrl = normalizeViewformBaseUrl(finalUrl);
  targetUrl.searchParams.set("usp", "pp_url");

  const questions: ParsedFormQuestion[] = [];
  let matchedCount = 0;

  for (const item of rawItems) {
    if (!Array.isArray(item)) continue;

    const title = typeof item[1] === "string" ? item[1].trim() : "";
    const questionType = typeof item[3] === "number" ? item[3] : -1;
    const subEntries = Array.isArray(item[4]) ? item[4] : [];

    if (!title || subEntries.length === 0) continue;

    const isFileUpload = questionType === 13;

    if (questionType === 7) {
      for (const sub of subEntries) {
        if (!Array.isArray(sub) || sub[0] == null) continue;
        const entryId = String(sub[0]);
        const rowLabel = typeof sub[3] === "string" ? sub[3].trim() : "";
        const combinedTitle = rowLabel ? `${title} - ${rowLabel}` : title;
        const resolved = resolveQuestionMatch(combinedTitle, entryId, profile);

        if (resolved.status === "matched" && resolved.valuePreview) {
          targetUrl.searchParams.append(`entry.${entryId}`, resolved.valuePreview);
          matchedCount++;
        }

        questions.push(resolved);
      }
      continue;
    }

    const firstSub = Array.isArray(subEntries[0]) ? subEntries[0] : null;
    const entryId =
      firstSub && firstSub[0] != null ? String(firstSub[0]) : null;

    if (isFileUpload) {
      questions.push({
        title,
        entryId,
        matchedField: null,
        matchedKeyword: null,
        valuePreview: null,
        isFileUpload: true,
        uploadCategory: detectUploadCategory(title),
        status: "file_upload",
      });
      continue;
    }

    const resolved = resolveQuestionMatch(title, entryId, profile);
    if (resolved.status === "matched" && entryId && resolved.valuePreview) {
      targetUrl.searchParams.append(`entry.${entryId}`, resolved.valuePreview);
      matchedCount++;
    }

    questions.push(resolved);
  }

  const manualCount = questions.filter((q) => q.status !== "matched").length;

  return {
    prefillUrl: targetUrl.toString(),
    formTitle: rawTitle,
    matchedCount,
    manualCount,
    totalQuestions: questions.length,
    questions,
  };
}
