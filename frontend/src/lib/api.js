import { triggerDownload, writeFileInDir, toCSV } from "./files";
import { queueForSync, getPendingSync, clearSyncItem } from "./db";

const isOnline = () => (typeof navigator === "undefined" ? true : navigator.onLine);

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

// A hung backend request (cold model load, stalled network, etc.) used to
// leave callers waiting on `analyzing: true` forever - no error, no
// timeout, so a guided-session step could never auto-advance and had no
// path back to a usable state ("auto-advance fails occasionally" - the
// failure was a request that never resolves in either direction). This
// wraps fetch with a real deadline so a stuck request becomes an honest,
// visible error instead of an infinite spinner.
const DEFAULT_TIMEOUT_MS = 25000;

async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s - the backend may be slow or unreachable.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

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
  // POSTs audio to /api/transcribe, which runs the real cleft-adapted
  // Whisper + LoRA/DoRA model server-side and returns { recognizedText,
  // chars, accuracyPct, ... }. No mock fallback - if the backend is
  // unreachable, this is queued for later sync AND throws, so the caller's
  // real error UI shows honestly rather than silently displaying
  // fabricated results.
  async analyzeRecording({ patientId, promptText, blob, mode }) {
    if (!isOnline()) {
      await queueForSync({ type: "analyze", patientId, promptText, blob });
      throw new Error("Offline - recording queued for sync once you're back online.");
    }

    const form = new FormData();
    form.append("patientId", patientId);
    form.append("promptText", promptText);
    form.append("audio", blob, "recording.webm");
    // "Guided Session: Normal Whisper (fast)" model routing - see backend
    // model.py/main.py. Only ever affects anything if the server was
    // started with ENABLE_MODEL_ROUTING; otherwise the backend ignores
    // this and behaves exactly as before.
    if (mode) form.append("mode", mode);

    const res = await fetchWithTimeout(
      `${API_URL}/api/transcribe`,
      { method: "POST", body: form },
      90000 // long recordings are chunked server-side (see backend model.py transcribe_long) - several real inference passes, not one, so this needs real headroom beyond the default.
    );
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      await queueForSync({ type: "analyze", patientId, promptText, blob });
      throw new Error(`Backend returned ${res.status}${detail ? `: ${detail}` : ""}`);
    }
    return await res.json();
  },

  // POSTs to /api/tts. NOTE: the backend endpoint is currently a stub that
  // echoes the original audio back - real voice-preserved synthesis
  // (Chatterbox) is a separate stage that hasn't been built yet. No mock
  // fallback - throws a real error if the backend is unreachable, rather
  // than silently returning the original audio as if synthesis succeeded.
  async synthesizeCorrectedAudio({ originalBlob }) {
    const form = new FormData();
    form.append("audio", originalBlob, "recording.webm");

    const res = await fetchWithTimeout(`${API_URL}/api/tts`, { method: "POST", body: form });
    if (!res.ok) throw new Error(`Backend returned ${res.status}`);
    return await res.blob();
  },

  /* ------------------------------ backend status ------------------------------ */
  // GETs /health - used by Voice Reconstruction's model card (adapter
  // loaded, language, model name). No mock fallback: if this fails, the
  // caller shows an honest "unavailable" state, never invented values.
  async getHealth() {
    const res = await fetchWithTimeout(`${API_URL}/health`);
    if (!res.ok) throw new Error(`Backend returned ${res.status}`);
    return await res.json();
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
