/* ============================================================================
   api.js
   ----------------------------------------------------------------------------
   All calls to the backend live here. The backend URL is currently hardcoded
   to localhost for early development — Step 7 moves this into an
   environment variable (VITE_API_URL) once the backend is deployed
   somewhere real.

   getSentences() tries the real backend first. If it's unreachable (backend
   teammate hasn't started their server yet, or it's still being built),
   this falls back to the local mock JSON so frontend work isn't blocked.
   ============================================================================ */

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

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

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

  const res = await fetch(`${API_URL}/api/recordings`, {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    throw new Error(`Upload failed: ${res.status}`);
  }

  return res.json();
}
