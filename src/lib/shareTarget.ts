const URL_IN_TEXT_RE = /https?:\/\/[^\s<>"{}|\\^`[\]]+/gi;

function isGoogleFormLink(candidate: string): boolean {
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    return (
      host === "forms.gle" ||
      (host === "docs.google.com" && parsed.pathname.startsWith("/forms/"))
    );
  } catch {
    return false;
  }
}

/**
 * Extracts a shared URL from Android/OS Web Share Target query parameters
 * (?url=..., ?text=..., ?title=...). Prefers Google Forms links when multiple URLs appear.
 */
export function extractSharedFormUrl(search: string): string | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const candidates: string[] = [];

  const rawUrl = params.get("url")?.trim();
  if (rawUrl) candidates.push(rawUrl);

  const rawText = params.get("text") ?? "";
  const matches = rawText.match(URL_IN_TEXT_RE) ?? [];
  for (const m of matches) {
    candidates.push(m.trim());
  }

  if (candidates.length === 0) return null;

  const googleFormMatch = candidates.find(isGoogleFormLink);
  return googleFormMatch ?? candidates[0];
}
