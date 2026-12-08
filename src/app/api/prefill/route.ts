import { NextRequest, NextResponse } from "next/server";
import {
  buildPrefillResult,
  extractFbPublicLoadData,
  isLoginRequiredResponse,
  validateGoogleFormUrl,
} from "@/lib/prefillParser";
import { normalizeProfile } from "@/lib/storage";

interface PrefillRequestBody {
  formUrl?: unknown;
  profile?: unknown;
}

export async function POST(request: NextRequest) {
  let body: PrefillRequestBody;
  try {
    body = (await request.json()) as PrefillRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  if (typeof body.formUrl !== "string" || !body.formUrl.trim()) {
    return NextResponse.json(
      { error: "Missing required field: formUrl." },
      { status: 400 }
    );
  }

  let validatedUrl: URL;
  try {
    validatedUrl = validateGoogleFormUrl(body.formUrl);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid form URL." },
      { status: 400 }
    );
  }

  let profile;
  try {
    profile = normalizeProfile(body.profile ?? {});
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid profile JSON." },
      { status: 400 }
    );
  }

  try {
    const response = await fetch(validatedUrl.toString(), {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      cache: "no-store",
    });

    const html = await response.text();
    const parsedData = extractFbPublicLoadData(html);

    if (
      isLoginRequiredResponse(response.url, response.status, html, parsedData)
    ) {
      return NextResponse.json(
        {
          requiresAuth: true,
          error:
            "This Google Form requires Google Sign-In, so public pre-fill cannot read its fields. Switched to Quick-Copy Mode.",
        },
        { status: 401 }
      );
    }

    if (!response.ok) {
      return NextResponse.json(
        {
          error: `Google Forms returned HTTP ${response.status}. Verify the link is public and active.`,
        },
        { status: 502 }
      );
    }

    if (!parsedData) {
      return NextResponse.json(
        {
          error:
            "Could not extract form fields (FB_PUBLIC_LOAD_DATA_ not found). The form may be closed or restricted.",
        },
        { status: 422 }
      );
    }

    const result = buildPrefillResult(response.url, parsedData, profile);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Failed to fetch Google Form: ${err.message}`
            : "Failed to fetch Google Form.",
      },
      { status: 502 }
    );
  }
}
