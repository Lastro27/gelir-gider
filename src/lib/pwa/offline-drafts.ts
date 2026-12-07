export interface OfflineTransactionDraft {
  id: string;
  userId: string;
  idempotencyKey: string;
  mode: "income" | "expense" | "transfer";
  payload: Record<string, unknown>;
  createdAt: string;
}

const DB_NAME = "kasa-offline-drafts";
const STORE_NAME = "drafts";
const DB_VERSION = 1;

function openDraftDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB desteklenmiyor."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("by_user", "userId", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveOfflineDraft(draft: OfflineTransactionDraft): Promise<void> {
  const db = await openDraftDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(draft);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listOfflineDraftsForUser(
  userId: string,
): Promise<OfflineTransactionDraft[]> {
  if (typeof indexedDB === "undefined") return [];
  const db = await openDraftDb();
  const rows = await new Promise<OfflineTransactionDraft[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const index = tx.objectStore(STORE_NAME).index("by_user");
    const req = index.getAll(userId);
    req.onsuccess = () => resolve((req.result as OfflineTransactionDraft[]) ?? []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return rows;
}

export async function deleteOfflineDraft(id: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDraftDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function clearOfflineDraftsForUser(userId?: string): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      if (!userId) {
        store.clear();
      } else {
        const index = store.index("by_user");
        const cursorReq = index.openKeyCursor(userId);
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor) {
            store.delete(cursor.primaryKey);
            cursor.continue();
          }
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Çıkış akışı hiçbir zaman IndexedDB hatası yüzünden bloklanmamalıdır.
  }
}
