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

import mockSentences from "../mock/sentences.json";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

export async function getSentences() {
  try {
    const res = await fetch(`${API_URL}/api/sentences`);
    if (!res.ok) throw new Error(`Request failed: ${res.status}`);
    return { data: await res.json(), source: "backend" };
  } catch (err) {
    // Backend not reachable yet — fall back to local mock data so the UI
    // still works during frontend-only development.
    return { data: mockSentences, source: "mock" };
  }
}

// Uploads the recorded audio blob for a given sentence. Returns
// { ok: true, ... } on success, or throws on failure so the caller can show
// a retry option.
export async function uploadRecording({ sentenceId, takeNumber, blob }) {
  const form = new FormData();
  form.append("sentence_id", sentenceId);
  form.append("take_number", takeNumber);
  form.append("audio", blob, `sentence_${sentenceId}_take${takeNumber}.webm`);

  const res = await fetch(`${API_URL}/api/recordings`, {
    method: "POST",
    body: form,
  });

  if (!res.ok) {
    throw new Error(`Upload failed: ${res.status}`);
  }

  return res.json();
}
