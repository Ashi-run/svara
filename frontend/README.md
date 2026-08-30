# Svara — frontend

React + Vite. Four tabs, one shared design system, one FastAPI backend.

## Tabs (`App.jsx`)

1. **Practice / Reconstruction** (`practice/PracticeHub.jsx`) — dashboard header
   (greeting, streak, recent recordings, progress ring, today's exercise) plus
   the exercise picker. Exercises: Voice Reconstruction, Phoneme Error
   Breakdown, Sustained Vowel Timer, Target Phoneme Focus, Waveform
   Comparison, Hypernasality Indicator, Voice Balloon Game, Custom Practice
   Deck, Speech Mirror, SLP Progress Report.
2. **Data Collection** (`pages/DataCollection.jsx`) — structured recording
   session against a target sentence list, saved to a local directory handle
   + IndexedDB offline queue.
3. **Patient View** (`pages/PatientApp.jsx`) — record → review (real ASR
   transcription + phoneme highlighting) → playback → progress trend.
4. **Clinician Dashboard** (`pages/ClinicianView.jsx`) — clinician-facing view
   of patient session history.

## Backend

`lib/api.js` calls a FastAPI backend (see `../backend/`) at `VITE_API_URL`
(default `http://localhost:8000`):

- `POST /api/transcribe` — real Whisper LoRA/DoRA inference, used by Patient View
- `POST /api/reconstruct` — real transcription + placeholder audio, used by
  Voice Reconstruction (voice cloning/Chatterbox not built yet — clearly
  flagged via response headers and an in-app banner, never silently faked)
- `POST /api/tts` — placeholder synthesis for Patient View's playback screen

If the backend is unreachable, `api.js` falls back to `lib/speechMock.js`
automatically so the UI never hard-fails.

## Key libs

| File | What it does |
|---|---|
| `hooks/useRecorder.js` | MediaRecorder wrapper — start/pause/resume/stop/reset, timer, mic levels |
| `hooks/useRealtimeAudioAnalysis.ts` | Live waveform + FFT frequency data via `AnalyserNode`, for the recording UI |
| `lib/audioMetrics.js` | Real, locally-computed metrics from a recorded blob: duration, RMS, peak amplitude, pitch trend (autocorrelation) |
| `lib/waveform.js` | Decodes a blob into downsampled peak data, for the waveform-overlay canvas |
| `lib/customDeck.js` | User-added practice words (localStorage) |
| `lib/streaks.js` | Daily streak + badge tracking (localStorage) |
| `lib/db.js` | IndexedDB — session history, settings, offline sync queue |
| `data/practiceDecks.json` | Curated word/sentence bank across 8 categories, feeds Deck Builder |

No database — this is a faculty-demo MVP. All persistence is `localStorage`
(streaks, self-eval, custom deck) or IndexedDB (session history, offline
queue), entirely client-side.

## Run

```bash
cp .env.example .env.local   # set VITE_API_URL if not localhost:8000
npm install
npm run dev
```

Microphone/camera access requires `localhost` or HTTPS.

## Build

```bash
npm run build
```

## Honest status — what's real vs. placeholder

| Feature | Status |
|---|---|
| Cleft-adapted ASR transcription | **Real** — your fine-tuned LoRA/DoRA model, via `/api/transcribe` and `/api/reconstruct` |
| Voice reconstruction audio | **Placeholder** — echoes the original recording; Chatterbox voice cloning not built yet |
| Waveform / spectrogram (live) | **Real** — actual `AnalyserNode` FFT/time-domain data |
| Waveform Comparison metrics | **Real** — locally computed (duration, RMS, peak, pitch trend), not fabricated |
| Hypernasality indicator | **Estimated heuristic only** — not a diagnostic measurement, disclaimed in-app |
| Streaks / self-eval / custom deck | **Real**, persisted locally |
| SLP PDF report | **Real** PDF generation; only includes locally-tracked data until accuracy/WER trends are wired server-side |
