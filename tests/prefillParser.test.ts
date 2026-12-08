import assert from "node:assert/strict";
import test from "node:test";
import {
  buildPrefillResult,
  extractFbPublicLoadData,
  isLoginRequiredResponse,
  validateGoogleFormUrl,
} from "@/lib/prefillParser";
import { EMPTY_PROFILE, UserProfile } from "@/types/profile";

const SAMPLE_PROFILE: UserProfile = {
  ...EMPTY_PROFILE,
  fullName: "Koushik Reddy",
  phone: "9876543210",
  primaryEmail: "koushik@gmail.com",
  collegeEmail: "22cs101@college.edu",
  regNumber: "22CS101",
  resumeLink: "https://drive.google.com/file/d/resume123/view",
};

test("validateGoogleFormUrl accepts Google Forms and rejects non-form URLs", () => {
  const validLong = validateGoogleFormUrl(
    "https://docs.google.com/forms/d/e/1FAIpQLSdTest/viewform"
  );
  assert.equal(validLong.hostname, "docs.google.com");

  const validShort = validateGoogleFormUrl("https://forms.gle/abc123XYZ");
  assert.equal(validShort.hostname, "forms.gle");

  assert.throws(() => validateGoogleFormUrl("https://example.com/form"));
  assert.throws(() => validateGoogleFormUrl("https://docs.google.com/spreadsheets/d/1"));
});

test("extractFbPublicLoadData handles brackets and semicolons inside strings", () => {
  const html = `
    <html><body><script>
      var FB_PUBLIC_LOAD_DATA_ = [null, [null, [
        [1, "Full Name; e.g. [First Last]", null, 0, [[10001, null, 1]]],
        [2, "College Mail ID", null, 0, [[10002, null, 1]]],
        [3, "Official Email ID", null, 0, [[10003, null, 1]]],
        [4, "Resume Drive Link", null, 0, [[10004, null, 0]]],
        [5, "Upload Resume PDF", null, 13, [[10005, null, 0]]],
        [6, "Upload Cover Letter PDF", null, 13, [[10006, null, 0]]],
        [7, "CGPA", null, 0, [[10007, null, 0]]],
        [8, "Why do you want to join?", null, 1, [[10008, null, 1]]]
      ], null, null, null, null, null, null, "Backend Intern Application"]];
    </script></body></html>
  `;

  const parsed = extractFbPublicLoadData(html);
  assert.ok(parsed);

  const result = buildPrefillResult(
    "https://docs.google.com/forms/d/e/1FAIpQLSdTest/viewform",
    parsed,
    SAMPLE_PROFILE
  );

  assert.equal(result.formTitle, "Backend Intern Application");
  assert.equal(result.matchedCount, 4);
  assert.equal(result.manualCount, 4);
  assert.equal(result.totalQuestions, 8);

  const url = new URL(result.prefillUrl);
  assert.equal(url.searchParams.get("usp"), "pp_url");
  assert.equal(url.searchParams.get("entry.10001"), "Koushik Reddy");
  assert.equal(url.searchParams.get("entry.10002"), "22cs101@college.edu");
  assert.equal(url.searchParams.get("entry.10003"), "koushik@gmail.com");
  assert.equal(url.searchParams.get("entry.10004"), SAMPLE_PROFILE.resumeLink);
  assert.equal(url.searchParams.get("entry.10005"), null);
  assert.equal(url.searchParams.get("entry.10006"), null);
  assert.equal(url.searchParams.get("entry.10007"), null);
  assert.equal(url.searchParams.get("entry.10008"), null);

  assert.equal(result.questions[4].status, "file_upload");
  assert.equal(result.questions[4].uploadCategory, "resume");
  assert.equal(result.questions[5].status, "file_upload");
  assert.equal(result.questions[5].uploadCategory, "coverLetter");
  assert.equal(result.questions[6].status, "empty_in_vault");
  assert.equal(result.questions[7].status, "manual");
});

test("isLoginRequiredResponse detects sign-in redirects and gated HTML", () => {
  assert.equal(
    isLoginRequiredResponse(
      "https://accounts.google.com/v3/signin/identifier",
      200,
      "",
      null
    ),
    true
  );
  assert.equal(
    isLoginRequiredResponse(
      "https://docs.google.com/forms/d/e/123/viewform",
      401,
      "",
      null
    ),
    true
  );
  assert.equal(
    isLoginRequiredResponse(
      "https://docs.google.com/forms/d/e/123/viewform",
      200,
      "<html><body>Sign in to continue</body></html>",
      null
    ),
    true
  );
  assert.equal(
    isLoginRequiredResponse(
      "https://docs.google.com/forms/d/e/123/viewform",
      200,
      "<html></html>",
      [null, []]
    ),
    false
  );
});
