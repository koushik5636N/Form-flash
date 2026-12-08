import { StandardFieldKey, UserProfile } from "@/types/profile";

export interface KeywordRule {
  priority: number;
  targetField: StandardFieldKey;
  keywords: string[];
}

/**
 * Strict priority-ordered keyword dictionary (1 -> 12) from the FormFlash specification.
 * Specific rules (such as collegeEmail) must always run before generic rules (such as primaryEmail).
 */
export const KEYWORD_RULES: KeywordRule[] = [
  {
    priority: 1,
    targetField: "collegeEmail",
    keywords: [
      "college email",
      "college mail",
      "institutional email",
      "student email",
      "university email",
      "campus mail",
      ".edu",
      "official college mail",
    ],
  },
  {
    priority: 2,
    targetField: "primaryEmail",
    keywords: [
      "personal email",
      "primary email",
      "official email",
      "email id",
      "mail id",
      "e-mail",
      "email address",
      "gmail",
    ],
  },
  {
    priority: 3,
    targetField: "regNumber",
    keywords: [
      "registration number",
      "reg no",
      "reg. no",
      "register number",
      "roll number",
      "roll no",
      "usn",
      "hall ticket",
      "student id",
      "enrollment",
    ],
  },
  {
    priority: 4,
    targetField: "resumeLink",
    keywords: [
      "resume link",
      "cv link",
      "resume url",
      "drive link",
      "resume",
      "curriculum vitae",
      "bio-data",
    ],
  },
  {
    priority: 5,
    targetField: "githubLink",
    keywords: [
      "github",
      "git hub",
      "git profile",
      "github url",
      "github link",
    ],
  },
  {
    priority: 6,
    targetField: "linkedinLink",
    keywords: [
      "linkedin",
      "linked in",
      "linkedin url",
      "linkedin profile",
    ],
  },
  {
    priority: 7,
    targetField: "portfolioLink",
    keywords: [
      "portfolio",
      "personal website",
      "website link",
      "coding profile",
    ],
  },
  {
    priority: 8,
    targetField: "phone",
    keywords: [
      "phone",
      "mobile",
      "contact number",
      "whatsapp",
      "cell",
      "telephone",
      "ph no",
    ],
  },
  {
    priority: 9,
    targetField: "fullName",
    keywords: [
      "full name",
      "candidate name",
      "student name",
      "applicant name",
      "your name",
      "name",
    ],
  },
  {
    priority: 10,
    targetField: "collegeName",
    keywords: [
      "college name",
      "university",
      "institute",
      "institution",
      "campus name",
    ],
  },
  {
    priority: 11,
    targetField: "branch",
    keywords: [
      "branch",
      "department",
      "stream",
      "specialization",
      "degree",
    ],
  },
  {
    priority: 12,
    targetField: "cgpa",
    keywords: [
      "cgpa",
      "gpa",
      "percentage",
      "aggregate",
      "marks",
    ],
  },
];

export interface MatchResult {
  fieldKey: string;
  label: string;
  value: string;
  matchedKeyword: string;
  priority: number | "custom";
}

/**
 * Normalizes text to lowercase with punctuation stripped into single spaces.
 */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Compact normalization removing hyphens/dots between characters (e.g., "e-mail" -> "email", "bio-data" -> "biodata").
 */
function normalizeCompact(text: string): string {
  return text
    .toLowerCase()
    .replace(/[-.]/g, "")
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const SHORT_BOUNDARY_KEYWORDS = new Set(["usn", "cell", "gpa", "name"]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesKeyword(
  rawLower: string,
  normSpace: string,
  normCompact: string,
  keyword: string
): boolean {
  const rawKw = keyword.toLowerCase().trim();
  if (!rawKw) return false;

  // Special handling for ".edu" so it never false-matches words like "education"
  if (rawKw === ".edu") {
    return rawLower.includes(".edu");
  }

  const kwSpace = normalizeText(rawKw);
  const kwCompact = normalizeCompact(rawKw);

  if (!kwSpace) return false;

  if (SHORT_BOUNDARY_KEYWORDS.has(kwSpace)) {
    const boundaryRe = new RegExp(`\\b${escapeRegex(kwSpace)}\\b`, "i");
    return boundaryRe.test(normSpace);
  }

  return (
    normSpace.includes(kwSpace) ||
    (kwCompact.length > 0 && normCompact.includes(kwCompact))
  );
}

/**
 * Matches a Google Form question title against the user's profile using the
 * strict priority-ordered keyword dictionary and custom fields.
 *
 * Generic bare "name" in Priority 9 is deferred until after more specific
 * rules (10-12 and customFields) are evaluated so "College Name" matches
 * collegeName instead of being shadowed by "name".
 */
export function matchQuestionToProfile(
  questionTitle: string,
  profile: UserProfile,
  options?: { includeEmpty?: boolean }
): MatchResult | null {
  const rawLower = questionTitle.toLowerCase();
  const normSpace = normalizeText(questionTitle);
  const normCompact = normalizeCompact(questionTitle);

  if (!normSpace) return null;

  const includeEmpty = options?.includeEmpty ?? false;
  let genericNameFallback: MatchResult | null = null;

  for (const rule of KEYWORD_RULES) {
    const fieldValue = profile[rule.targetField]?.trim() ?? "";
    if (!fieldValue && !includeEmpty) continue;

    for (const kw of rule.keywords) {
      if (kw === "name" && rule.targetField === "fullName") {
        if (matchesKeyword(rawLower, normSpace, normCompact, kw) && !genericNameFallback) {
          genericNameFallback = {
            fieldKey: rule.targetField,
            label: rule.targetField,
            value: fieldValue,
            matchedKeyword: kw,
            priority: rule.priority,
          };
        }
        continue;
      }

      if (matchesKeyword(rawLower, normSpace, normCompact, kw)) {
        return {
          fieldKey: rule.targetField,
          label: rule.targetField,
          value: fieldValue,
          matchedKeyword: kw,
          priority: rule.priority,
        };
      }
    }
  }

  for (const custom of profile.customFields || []) {
    const val = custom.value?.trim() ?? "";
    if (!val && !includeEmpty) continue;

    const candidates =
      custom.keywords && custom.keywords.length > 0
        ? custom.keywords
        : custom.label
          ? [custom.label]
          : [];

    for (const kw of candidates) {
      if (matchesKeyword(rawLower, normSpace, normCompact, kw)) {
        return {
          fieldKey: `custom:${custom.label}`,
          label: custom.label || kw,
          value: val,
          matchedKeyword: kw,
          priority: "custom",
        };
      }
    }
  }

  return genericNameFallback;
}
