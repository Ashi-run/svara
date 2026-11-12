// Client for Svara's voice-preservation endpoints (XTTS). Standalone: does not touch lib/api.js.
// Reuse the backend URL used by the rest of the app. VITE_API_BASE remains
// supported for standalone deployments of this client.
const BASE = (import.meta.env.VITE_API_BASE || import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, '')
const SPEAKER_KEY = 'svara.speakerId'

export function getSpeakerId() {
  let id = localStorage.getItem(SPEAKER_KEY)
  if (!id) {
    id = 'spk_' + (crypto.randomUUID?.().replace(/-/g, '').slice(0, 16) ?? Date.now().toString(36))
    localStorage.setItem(SPEAKER_KEY, id)
  }
  return id
}

async function check(res) {
  if (res.ok) return res
  let detail = res.statusText
  try { detail = (await res.json()).detail ?? detail } catch { /* non-JSON body */ }
  const err = new Error(detail); err.status = res.status
  throw err
}

export async function isEnrolled(speakerId = getSpeakerId()) {
  const res = await check(await fetch(`${BASE}/api/voice/${encodeURIComponent(speakerId)}`))
  return (await res.json()).enrolled
}

export async function enrollVoice(blob, speakerId = getSpeakerId()) {
  const fd = new FormData()
  fd.append('speaker_id', speakerId)
  fd.append('audio', blob, 'enroll.webm')
  return (await check(await fetch(`${BASE}/api/voice/enroll`, { method: 'POST', body: fd }))).json()
}

// Returns { blob, url, backend } — backend is "xtts" (real cloning) or "echo" (demo passthrough).
export async function synthesizeInMyVoice(text, speakerId = getSpeakerId()) {
  const fd = new FormData()
  fd.append('text', text)
  fd.append('speaker_id', speakerId)
  const res = await check(await fetch(`${BASE}/api/tts`, { method: 'POST', body: fd }))
  const blob = await res.blob()
  return { blob, url: URL.createObjectURL(blob), backend: res.headers.get('X-Voice-Backend') }
}

// Recording -> ASR -> corrected text -> speech in the speaker's own voice.
export async function reconstructVoice(recording, targetText, speakerId = getSpeakerId(), { autocorrect = true } = {}) {
  const fd = new FormData()
  fd.append('speaker_id', speakerId)
  fd.append('audio', recording, 'recording.webm')
  if (targetText) fd.append('target_text', targetText)
  fd.append('autocorrect', autocorrect ? 'true' : 'false')
  const res = await check(await fetch(`${BASE}/api/reconstruct`, { method: 'POST', body: fd }))
  const blob = await res.blob()
  return {
    blob,
    url: URL.createObjectURL(blob),
    backend: res.headers.get('X-Voice-Backend'),
    transcript: decodeURIComponent(res.headers.get('X-Transcript') ?? ''),
    correctedText: decodeURIComponent(res.headers.get('X-Corrected-Text') ?? ''),
    matchScore: parseFloat(res.headers.get('X-Match-Score')) || null,
    matchedPrompt: decodeURIComponent(res.headers.get('X-Matched-Prompt') ?? ''),
    attemptMatched: res.headers.get('X-Attempt-Matched') === '1',
    edits: parseEdits(res.headers.get('X-Word-Edits')),
  }
}

function parseEdits(header) {
  if (!header) return []
  try { return JSON.parse(decodeURIComponent(header)) }
  catch { return [] }
}

export async function matchPrompt(text, targetText) {
  const fd = new FormData()
  fd.append('text', text)
  if (targetText) fd.append('target_text', targetText)
  return (await check(await fetch(`${BASE}/api/match`, { method: 'POST', body: fd }))).json()
}
