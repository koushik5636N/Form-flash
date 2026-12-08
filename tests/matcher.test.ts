import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { matchQuestionToProfile } from "@/lib/matcher";
import { UserProfile } from "@/types/profile";

const requireFromHere = createRequire(__filename);
const extensionMatcher = requireFromHere(
  path.resolve(process.cwd(), "extension/shared/matcher.js")
) as {
  matchQuestionToProfile: typeof matchQuestionToProfile;
};

const FULL_PROFILE: UserProfile = {
  fullName: "Koushik Reddy",
  phone: "9876543210",
  primaryEmail: "koushik.personal@gmail.com",
  collegeEmail: "22cs101@college.edu",
  regNumber: "22CS101",
  resumeLink: "https://drive.google.com/file/d/resume123/view",
  githubLink: "https://github.com/koushik",
  linkedinLink: "https://linkedin.com/in/koushik",
  portfolioLink: "https://koushik.dev",
  collegeName: "ABC Institute of Technology",
  branch: "Computer Science and Engineering",
  cgpa: "8.9",
  customFields: [
    {
      label: "Current City",
      keywords: ["current city", "city", "location"],
      value: "Hyderabad",
    },
    {
      label: "Graduation Year",
      keywords: ["graduation year", "passing year", "batch"],
      value: "2026",
    },
  ],
  documents: [],
};

test("College Email never collides with Primary Email", () => {
  const collegeVariants = [
    "College Email",
    "College Mail ID",
    "Institutional Email *",
    "Student Email (.edu)",
    "University Email Address",
    "Campus Mail",
    "Official College Mail",
  ];

  for (const question of collegeVariants) {
    const webMatch = matchQuestionToProfile(question, FULL_PROFILE);
    const extMatch = extensionMatcher.matchQuestionToProfile(question, FULL_PROFILE);
    assert.equal(webMatch?.fieldKey, "collegeEmail", `Web failed on: ${question}`);
    assert.equal(webMatch?.value, FULL_PROFILE.collegeEmail);
    assert.equal(extMatch?.fieldKey, "collegeEmail", `Ext failed on: ${question}`);
  }

  const primaryVariants = [
    "Official Email ID",
    "Primary Email",
    "Personal Email",
    "Email ID",
    "Mail ID",
    "E-mail",
    "Email Address *",
    "Gmail ID",
  ];

  for (const question of primaryVariants) {
    const webMatch = matchQuestionToProfile(question, FULL_PROFILE);
    const extMatch = extensionMatcher.matchQuestionToProfile(question, FULL_PROFILE);
    assert.equal(webMatch?.fieldKey, "primaryEmail", `Web failed on: ${question}`);
    assert.equal(webMatch?.value, FULL_PROFILE.primaryEmail);
    assert.equal(extMatch?.fieldKey, "primaryEmail", `Ext failed on: ${question}`);
  }
});

test("Real-world variations map cleanly across priorities 3-12", () => {
  const expectations: Array<[string, string]> = [
    ["Reg No", "regNumber"],
    ["Reg. No.", "regNumber"],
    ["Roll Number", "regNumber"],
    ["Enter your USN", "regNumber"],
    ["Hall Ticket Number", "regNumber"],
    ["Resume Drive Link", "resumeLink"],
    ["CV Link", "resumeLink"],
    ["Upload Bio-data URL", "resumeLink"],
    ["GitHub Profile URL", "githubLink"],
    ["LinkedIn Profile", "linkedinLink"],
    ["Personal Website / Portfolio", "portfolioLink"],
    ["Contact Number", "phone"],
    ["WhatsApp Mobile", "phone"],
    ["Ph No", "phone"],
    ["Full Name *", "fullName"],
    ["Candidate Name", "fullName"],
    ["Your Name", "fullName"],
    ["College / University Name", "collegeName"],
    ["Campus Name", "collegeName"],
    ["Department / Branch", "branch"],
    ["Specialization", "branch"],
    ["CGPA / Percentage", "cgpa"],
    ["Aggregate Marks", "cgpa"],
  ];

  for (const [question, expectedField] of expectations) {
    const webMatch = matchQuestionToProfile(question, FULL_PROFILE);
    const extMatch = extensionMatcher.matchQuestionToProfile(question, FULL_PROFILE);
    assert.equal(webMatch?.fieldKey, expectedField, `Web failed on: ${question}`);
    assert.equal(extMatch?.fieldKey, expectedField, `Ext failed on: ${question}`);
  }
});

test("Guards against false positives (.edu vs education, College Name vs name)", () => {
  assert.equal(
    matchQuestionToProfile("Educational Qualification", FULL_PROFILE),
    null
  );
  assert.equal(
    extensionMatcher.matchQuestionToProfile("Educational Qualification", FULL_PROFILE),
    null
  );

  // "College Name" should match collegeName (Priority 10), not generic "name" (Priority 9)
  assert.equal(
    matchQuestionToProfile("College Name", FULL_PROFILE)?.fieldKey,
    "collegeName"
  );
  assert.equal(
    extensionMatcher.matchQuestionToProfile("College Name", FULL_PROFILE)?.fieldKey,
    "collegeName"
  );

  // "usn" should not match "business"
  assert.equal(
    matchQuestionToProfile("Business Strategy Experience", FULL_PROFILE),
    null
  );
});

test("Custom fields and empty-in-vault detection behave consistently", () => {
  const cityMatch = matchQuestionToProfile("Current City", FULL_PROFILE);
  assert.equal(cityMatch?.value, "Hyderabad");
  assert.equal(cityMatch?.priority, "custom");

  const extCityMatch = extensionMatcher.matchQuestionToProfile(
    "Current City",
    FULL_PROFILE
  );
  assert.equal(extCityMatch?.value, "Hyderabad");

  const partialProfile: UserProfile = {
    ...FULL_PROFILE,
    cgpa: "",
  };
  assert.equal(matchQuestionToProfile("Current CGPA", partialProfile), null);
  assert.equal(
    matchQuestionToProfile("Current CGPA", partialProfile, {
      includeEmpty: true,
    })?.fieldKey,
    "cgpa"
  );
});
