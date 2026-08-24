# Svara — Frontend

The Recording Session tool: shows a target word/sentence, records the
speaker's audio via the browser's `MediaRecorder` API, and uploads it to the
backend along with a take number.

## Stack

- React + Vite
- Plain CSS (mobile-first, responsive)
- No extra recording library — just the browser's built-in `MediaRecorder`

## Install

```bash
cd frontend
npm install
```

## Configure

Copy the example env file and point it at your backend:

```bash
cp .env.example .env.local
```

`.env.local` is gitignored — put real/local values there, never in
`.env.example`.

| Variable       | Description                     | Example                 |
| -------------- | -------------------------------- | ------------------------ |
| `VITE_API_URL` | Base URL of the FastAPI backend  | `http://localhost:8000` |

If the backend isn't running yet, the app still works: `getSentences()`
automatically falls back to the local mock list in `src/mock/sentences.json`
and shows a small banner noting it's using local data.

## Run the dev server

```bash
npm run dev
```

Open the printed `http://localhost:5173/` URL. Microphone access requires
either `localhost` or HTTPS — `localhost` is fine for local dev.

## Build for production

```bash
npm run build
```

Output goes to `dist/`.

## Project structure

```
src/
  App.jsx               orchestrates the session: fetch sentences, record, upload, advance
  index.css              all styling (mobile-first, responsive)
  lib/
    api.js                getSentences() + uploadRecording() — all backend calls live here
    useRecorder.js         MediaRecorder wrapper (start/stop/timer/reset)
  components/
    SentenceCard.jsx       shows the current prompt + completion badge
    ProgressBar.jsx        "n / total recorded" indicator
    Recorder.jsx            record/stop/re-record UI + mic-permission error state
  mock/
    sentences.json          placeholder data used until the backend is reachable
```

## API contract this frontend expects

**`GET /api/sentences`**
Returns an array of:
```json
{ "id": 1, "text": "Pig", "category": "single-word", "completed": false }
```

**`POST /api/recordings`** (multipart/form-data)

| field         | type   |
| ------------- | ------ |
| `sentence_id` | number |
| `take_number` | number |
| `audio`       | file   |

## Known limitations / next steps

- `src/mock/sentences.json` is placeholder data (15 sample items) — swap for
  the real target list once it's finalized.
- Retakes are tracked client-side per session; if the backend has its own
  authoritative `take_number`/`completed` state, `App.jsx`'s local state
  should be reconciled with whatever `GET /api/sentences` returns on load.
- No offline queueing yet — if an upload fails, the take is not retried
  automatically (there's a manual **Retry** button).
