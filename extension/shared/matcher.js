(function (globalScope) {
  "use strict";

  const CORE_FIELD_META = [
    { key: "fullName", label: "Full Name", placeholder: "First Last", type: "text", group: "core" },
    { key: "phone", label: "Phone Number", placeholder: "10-digit mobile number", type: "tel", group: "core" },
    { key: "primaryEmail", label: "Primary / Official Email", placeholder: "name@gmail.com", type: "email", group: "core" },
    { key: "collegeEmail", label: "College Email", placeholder: "regno@college.edu", type: "email", group: "core" },
    { key: "regNumber", label: "Registration Number", placeholder: "University / Roll / USN ID", type: "text", group: "core" },
    { key: "resumeLink", label: "Resume Link", placeholder: "Google Drive / PDF URL", type: "url", group: "core" },
    { key: "githubLink", label: "GitHub Link", placeholder: "https://github.com/username", type: "url", group: "core" },
    { key: "linkedinLink", label: "LinkedIn Link", placeholder: "https://linkedin.com/in/username", type: "url", group: "core" },
  ];

  const OPTIONAL_FIELD_META = [
    { key: "portfolioLink", label: "Portfolio / Website", placeholder: "https://yourportfolio.dev", type: "url", group: "optional" },
    { key: "collegeName", label: "College / University Name", placeholder: "Institution name", type: "text", group: "optional" },
    { key: "branch", label: "Department / Branch", placeholder: "CSE / ECE / IT", type: "text", group: "optional" },
    { key: "cgpa", label: "CGPA / Percentage", placeholder: "8.5", type: "text", group: "optional" },
  ];

  const ALL_STANDARD_FIELDS = [...CORE_FIELD_META, ...OPTIONAL_FIELD_META];

  const EMPTY_PROFILE = {
    fullName: "",
    phone: "",
    primaryEmail: "",
    collegeEmail: "",
    regNumber: "",
    resumeLink: "",
    githubLink: "",
    linkedinLink: "",
    portfolioLink: "",
    collegeName: "",
    branch: "",
    cgpa: "",
    customFields: [],
    documents: [],
  };

  const DEFAULT_SETTINGS = {
    autoFillOnOpen: false,
    autoCaptureProof: true,
    downloadProofToDevice: true,
  };

  const KEYWORD_RULES = [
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
      keywords: ["github", "git hub", "git profile", "github url", "github link"],
    },
    {
      priority: 6,
      targetField: "linkedinLink",
      keywords: ["linkedin", "linked in", "linkedin url", "linkedin profile"],
    },
    {
      priority: 7,
      targetField: "portfolioLink",
      keywords: ["portfolio", "personal website", "website link", "coding profile"],
    },
    {
      priority: 8,
      targetField: "phone",
      keywords: ["phone", "mobile", "contact number", "whatsapp", "cell", "telephone", "ph no"],
    },
    {
      priority: 9,
      targetField: "fullName",
      keywords: ["full name", "candidate name", "student name", "applicant name", "your name", "name"],
    },
    {
      priority: 10,
      targetField: "collegeName",
      keywords: ["college name", "university", "institute", "institution", "campus name"],
    },
    {
      priority: 11,
      targetField: "branch",
      keywords: ["branch", "department", "stream", "specialization", "degree"],
    },
    {
      priority: 12,
      targetField: "cgpa",
      keywords: ["cgpa", "gpa", "percentage", "aggregate", "marks"],
    },
  ];

  const SHORT_BOUNDARY_KEYWORDS = new Set(["usn", "cell", "gpa", "name"]);

  function normalizeText(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeCompact(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[-.]/g, "")
      .replace(/[^\p{L}\p{N}\s]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function matchesKeyword(rawLower, normSpace, normCompact, keyword) {
    const rawKw = String(keyword || "").toLowerCase().trim();
    if (!rawKw) return false;

    if (rawKw === ".edu") {
      return rawLower.includes(".edu");
    }

    const kwSpace = normalizeText(rawKw);
    const kwCompact = normalizeCompact(rawKw);
    if (!kwSpace) return false;

    if (SHORT_BOUNDARY_KEYWORDS.has(kwSpace)) {
      const boundaryRe = new RegExp("\\b" + escapeRegex(kwSpace) + "\\b", "i");
      return boundaryRe.test(normSpace);
    }

    return (
      normSpace.includes(kwSpace) ||
      (kwCompact.length > 0 && normCompact.includes(kwCompact))
    );
  }

  function matchQuestionToProfile(questionTitle, profile, options) {
    const rawLower = String(questionTitle || "").toLowerCase();
    const normSpace = normalizeText(questionTitle);
    const normCompact = normalizeCompact(questionTitle);
    if (!normSpace) return null;

    const includeEmpty = Boolean(options && options.includeEmpty);
    let genericNameFallback = null;

    for (const rule of KEYWORD_RULES) {
      const fieldValue = typeof profile[rule.targetField] === "string"
        ? profile[rule.targetField].trim()
        : "";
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

    const customFields = Array.isArray(profile.customFields) ? profile.customFields : [];
    for (const custom of customFields) {
      if (!custom || typeof custom !== "object") continue;
      const val = typeof custom.value === "string" ? custom.value.trim() : "";
      if (!val && !includeEmpty) continue;

      const rawKeywords = Array.isArray(custom.keywords)
        ? custom.keywords
        : typeof custom.keywords === "string"
          ? custom.keywords.split(",").map((s) => s.trim()).filter(Boolean)
          : [];
      const candidates = rawKeywords.length > 0 ? rawKeywords : custom.label ? [custom.label] : [];

      for (const kw of candidates) {
        if (matchesKeyword(rawLower, normSpace, normCompact, kw)) {
          return {
            fieldKey: "custom:" + (custom.label || kw),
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

  function normalizeProfile(raw) {
    if (!raw || typeof raw !== "object") {
      return { ...EMPTY_PROFILE, customFields: [], documents: [] };
    }
    const out = { ...EMPTY_PROFILE, customFields: [], documents: [] };
    for (const f of ALL_STANDARD_FIELDS) {
      out[f.key] = typeof raw[f.key] === "string" ? raw[f.key] : "";
    }
    if (Array.isArray(raw.customFields)) {
      out.customFields = raw.customFields
        .filter((item) => item && typeof item === "object")
        .map((item) => ({
          label: typeof item.label === "string" ? item.label : "",
          keywords: Array.isArray(item.keywords)
            ? item.keywords.filter((k) => typeof k === "string").map((k) => k.trim()).filter(Boolean)
            : typeof item.keywords === "string"
              ? item.keywords.split(",").map((k) => k.trim()).filter(Boolean)
              : [],
          value: typeof item.value === "string" ? item.value : "",
        }));
    }
    if (Array.isArray(raw.documents)) {
      out.documents = raw.documents
        .filter((doc) => doc && typeof doc === "object")
        .map((doc) => ({
          id: typeof doc.id === "string" ? doc.id : "resume-" + Math.random().toString(36).slice(2, 8),
          kind: doc.kind === "coverLetter" ? "coverLetter" : "resume",
          roleLabel: typeof doc.roleLabel === "string" ? doc.roleLabel : "",
          fileName: typeof doc.fileName === "string" ? doc.fileName : "",
          sizeBytes: typeof doc.sizeBytes === "number" ? doc.sizeBytes : 0,
          driveLink: typeof doc.driveLink === "string" ? doc.driveLink : "",
          updatedAt: typeof doc.updatedAt === "string" ? doc.updatedAt : new Date().toISOString(),
        }));
    }
    return out;
  }

  const api = {
    CORE_FIELD_META,
    OPTIONAL_FIELD_META,
    ALL_STANDARD_FIELDS,
    EMPTY_PROFILE,
    DEFAULT_SETTINGS,
    KEYWORD_RULES,
    normalizeText,
    matchQuestionToProfile,
    normalizeProfile,
  };

  globalScope.FormFlashMatcher = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
