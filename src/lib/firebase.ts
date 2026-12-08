import { normalizeProfile } from "@/lib/storage";
import { UserProfile } from "@/types/profile";

/**
 * Cleanly isolated Firebase configuration for optional Firestore cloud sync.
 * To enable cloud sync across devices, populate NEXT_PUBLIC_FIREBASE_* values
 * in `.env.local` and configure Firestore security rules for the `profiles` collection.
 */
export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "",
};

const FIRESTORE_COLLECTION = "formflash_profiles";

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

function buildDocumentUrl(syncId: string): string {
  const cleanId = encodeURIComponent(syncId.trim());
  const key = encodeURIComponent(firebaseConfig.apiKey);
  return `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/${FIRESTORE_COLLECTION}/${cleanId}?key=${key}`;
}

export async function saveProfileToCloud(
  syncId: string,
  profile: UserProfile
): Promise<void> {
  if (!isFirebaseConfigured()) {
    throw new Error(
      "Firebase is not configured. Add NEXT_PUBLIC_FIREBASE_API_KEY and NEXT_PUBLIC_FIREBASE_PROJECT_ID to .env.local."
    );
  }
  if (!syncId.trim()) {
    throw new Error("Enter a Sync Key / Profile ID before saving to cloud.");
  }

  const response = await fetch(buildDocumentUrl(syncId), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fields: {
        payload: { stringValue: JSON.stringify(profile) },
        updatedAt: { stringValue: new Date().toISOString() },
      },
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Cloud save failed (${response.status}): ${detail}`);
  }
}

export async function loadProfileFromCloud(syncId: string): Promise<UserProfile> {
  if (!isFirebaseConfigured()) {
    throw new Error(
      "Firebase is not configured. Add NEXT_PUBLIC_FIREBASE_API_KEY and NEXT_PUBLIC_FIREBASE_PROJECT_ID to .env.local."
    );
  }
  if (!syncId.trim()) {
    throw new Error("Enter a Sync Key / Profile ID to load from cloud.");
  }

  const response = await fetch(buildDocumentUrl(syncId), {
    method: "GET",
  });

  if (!response.ok) {
    if (response.status === 404) {
      throw new Error(`No cloud profile found for "${syncId}".`);
    }
    throw new Error(`Cloud load failed (${response.status}).`);
  }

  const doc = (await response.json()) as {
    fields?: { payload?: { stringValue?: string } };
  };
  const rawPayload = doc.fields?.payload?.stringValue;
  if (!rawPayload) {
    throw new Error("Cloud document is missing profile payload.");
  }

  return normalizeProfile(JSON.parse(rawPayload));
}
