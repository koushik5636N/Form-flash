export interface SubmissionProofRecord {
  id: string;
  formTitle: string;
  formUrl: string;
  submittedAt: string;
  fileName: string;
  mimeType: string;
}

const PROOFS_META_KEY = "formflash_proofs_meta_v1";
const DB_NAME = "formflash_proof_images";
const STORE_NAME = "screenshots";
const DB_VERSION = 1;

function openProofDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("indexedDB" in window)) {
      reject(new Error("IndexedDB is not supported in this browser."));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error ?? new Error("Failed to open Proof storage."));
  });
}

export function loadProofMetadataList(): SubmissionProofRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PROOFS_META_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveProofMetadataList(list: SubmissionProofRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROOFS_META_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export async function saveProofImageBlob(id: string, file: Blob): Promise<void> {
  const db = await openProofDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(file, id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error("Failed to save screenshot."));
    };
  });
}

export async function getProofImageBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openProofDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        db.close();
        resolve(req.result instanceof Blob ? req.result : null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error ?? new Error("Failed to load screenshot."));
      };
    });
  } catch {
    return null;
  }
}

export async function deleteProofImageBlob(id: string): Promise<void> {
  try {
    const db = await openProofDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error("Failed to delete screenshot."));
      };
    });
  } catch {
    // Ignore
  }
}
