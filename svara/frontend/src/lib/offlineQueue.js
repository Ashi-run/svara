/* ============================================================================
   offlineQueue.js
   ----------------------------------------------------------------------------
   If an upload fails (offline, backend unreachable), the recording is queued
   here in IndexedDB instead of being lost. When the browser comes back
   online, trySyncQueue() retries each queued item in order and removes it
   once it uploads successfully.
   ============================================================================ */

const DB_NAME = "svara-offline-queue";
const STORE = "recordings";

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueue({ sentenceId, takeNumber, blob }) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).add({ sentenceId, takeNumber, blob, queuedAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getQueued() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function remove(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Retries every queued item via uploadFn({ sentenceId, takeNumber, blob }).
// Successfully-uploaded items are removed; failures stay queued for the
// next attempt. Returns { synced, remaining }.
export async function trySyncQueue(uploadFn) {
  const items = await getQueued();
  let synced = 0;
  for (const item of items) {
    try {
      await uploadFn({
        sentenceId: item.sentenceId,
        takeNumber: item.takeNumber,
        blob: item.blob,
      });
      await remove(item.id);
      synced++;
    } catch {
      // leave it queued, try the rest
    }
  }
  const remaining = await getQueued();
  return { synced, remaining: remaining.length };
}
