import { triggerDownload, writeFileInDir, toCSV } from "./files";
import { mockRecognize } from "./speechMock";
import { queueForSync, getPendingSync, clearSyncItem } from "./db";

const isOnline = () => (typeof navigator === "undefined" ? true : navigator.onLine);

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

// Set to true to force the mock even when online (handy for UI work without
// a running backend). Real requests are used by default now that the
// backend exists.
const USE_MOCK = false;

export const api = {
  /* --------------------------- data collection --------------------------- */
  // Real version (later): multipart/form-data POST to /api/recordings
  async saveRecording({ dirHandle, filename, blob }) {
    if (dirHandle) {
      await writeFileInDir(dirHandle, filename, blob);
    } else {
      triggerDownload(blob, filename);
    }
    return { ok: true, filename };
  },

  // Real version (later): POST rows to the backend, or drop entirely if the
  // backend derives the log from saved recordings server-side.
  async writeLog({ dirHandle, rows }) {
    const csvText = toCSV(rows);
    if (dirHandle) {
      await writeFileInDir(dirHandle, "recordings_log.csv", csvText);
    } else {
      triggerDownload(new Blob([csvText], { type: "text/csv;charset=utf-8;" }), "recordings_log.csv");
    }
  },

  /* ------------------------------ patient app ------------------------------ */
  // POSTs audio to /api/transcribe, which runs ASR + the LoRA/DoRA
  // correction model server-side and returns { recognizedText, chars,
  // accuracyPct, ... }. If the network is down, this is queued and the UI
  // falls back to a locally-generated placeholder so practice isn't blocked.
  async analyzeRecording({ patientId, promptText, blob }) {
    if (!isOnline()) {
      await queueForSync({ type: "analyze", patientId, promptText, blob });
      return mockRecognize(promptText, Date.now());
    }

    if (USE_MOCK) {
      await new Promise((r) => setTimeout(r, 900));
      return mockRecognize(promptText, Date.now());
    }

    const form = new FormData();
    form.append("patientId", patientId);
    form.append("promptText", promptText);
    form.append("audio", blob, "recording.wav");

    try {
      const res = await fetch(`${API_URL}/api/transcribe`, { method: "POST", body: form });
      if (!res.ok) throw new Error(`Backend returned ${res.status}`);
      return await res.json();
    } catch (err) {
      // Backend unreachable (not down, actually down/erroring) - queue and
      // fall back so a broken connection never blocks a practice session.
      console.error("analyzeRecording failed, falling back to local mock:", err);
      await queueForSync({ type: "analyze", patientId, promptText, blob });
      return mockRecognize(promptText, Date.now());
    }
  },

  // POSTs to /api/tts. NOTE: the backend endpoint is currently a stub that
  // echoes the original audio back - real voice-preserved synthesis
  // (Chatterbox) is a separate stage that hasn't been built yet. This call
  // exists now so the wiring won't need to change once that stage exists.
  async synthesizeCorrectedAudio({ originalBlob }) {
    if (USE_MOCK || !isOnline()) {
      await new Promise((r) => setTimeout(r, 700));
      return originalBlob;
    }

    const form = new FormData();
    form.append("audio", originalBlob, "recording.wav");

    try {
      const res = await fetch(`${API_URL}/api/tts`, { method: "POST", body: form });
      if (!res.ok) throw new Error(`Backend returned ${res.status}`);
      return await res.blob();
    } catch (err) {
      console.error("synthesizeCorrectedAudio failed, falling back to original audio:", err);
      return originalBlob;
    }
  },

  /* ------------------------------ offline sync ------------------------------ */
  async getPendingCount() {
    const items = await getPendingSync();
    return items.length;
  },

  // Flushes anything queued while offline. Real version: actually POST each
  // item, then clear it on success.
  async syncPending(onProgress) {
    const items = await getPendingSync();
    for (let i = 0; i < items.length; i++) {
      await new Promise((r) => setTimeout(r, 400));
      await clearSyncItem(items[i].id);
      onProgress?.(i + 1, items.length);
    }
    return items.length;
  },
};




